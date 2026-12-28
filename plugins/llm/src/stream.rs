//! Live streams of members on the main TV of the house. OBS sends them with WHIP and pages watch
//! them with WHEP, two web requests to agree on a WebRTC connection: they go through this plugin,
//! which knows who may, to MediaMTX. The video itself goes straight from and to MediaMTX, on a port
//! of its own.
//!
//! Each streamer has their own path there, their user id: that's how we know who streams, also after
//! a restart of this plugin.

use std::{collections::BTreeMap, sync::Arc, time::Duration};

use axum::{
    Extension, Json,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
use globibot_core::{
    rpc,
    serenity::all::UserId,
    storage::{DiscordProfile, JsonFormat, RedisStorage, StorageValue},
};

use crate::{LlmPlugin, museum::Museum};

const KEYS_KEY: &str = "keys";
/// Of MediaMTX, only within the server
const HANDSHAKE_PORT: u16 = 8889;
const API_PORT: u16 = 9997;
const CHECK_EVERY: Duration = Duration::from_secs(2);
const TIMEOUT: Duration = Duration::from_secs(10);
const SDP: &str = "application/sdp";
/// Where the bot serves [`publish`] to OBS
const PUBLIC_PATH: &str = "/plugin-api/llm/stream/whip";

/// Who each secret stream key belongs to
#[derive(Debug, Default, serde::Serialize, serde::Deserialize)]
#[serde(transparent)]
pub struct StreamKeys(BTreeMap<String, UserId>);

impl StorageValue for StreamKeys {
    type Format = JsonFormat;

    const REDIS_NS: &'static str = "llm_stream";
}

impl StreamKeys {
    /// The one they have, or a new one
    fn key_of(&mut self, user_id: UserId) -> String {
        if let Some((key, _)) = self.0.iter().find(|(_, owner)| **owner == user_id) {
            return key.clone();
        }
        let key = format!("{:032x}", rand::random::<u128>());
        self.0.insert(key.clone(), user_id);
        key
    }

    fn forget(&mut self, user_id: UserId) {
        self.0.retain(|_, owner| *owner != user_id);
    }

    fn owner(&self, headers: &HeaderMap) -> Option<UserId> {
        let sent = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
        self.0.get(sent.strip_prefix("Bearer ")?.trim()).copied()
    }
}

#[derive(Debug, serde::Deserialize)]
struct Paths {
    items: Vec<StreamPath>,
}

#[derive(Debug, serde::Deserialize)]
struct StreamPath {
    name: String,
    ready: bool,
    source: Option<Source>,
}

/// The connection of who streams
#[derive(Debug, serde::Deserialize)]
struct Source {
    id: String,
}

async fn list_paths(host: &str, http: &reqwest::Client) -> reqwest::Result<Paths> {
    let url = format!("http://{host}:{API_PORT}/v3/paths/list");
    let response = http.get(&url).timeout(TIMEOUT).send().await?;
    response.error_for_status()?.json().await
}

/// The one who's on, as long as they are. Someone else who streams has to wait
fn choose(paths: &Paths, current: Option<UserId>) -> Option<UserId> {
    let live = || {
        let ready = paths.items.iter().filter(|path| path.ready);
        ready.filter_map(|path| {
            let id = path.name.parse().ok().filter(|id| *id != 0)?;
            Some(UserId::new(id))
        })
    };
    live()
        .find(|id| Some(*id) == current)
        .or_else(|| live().next())
}

/// Tells the house who streams. `host` is where MediaMTX runs
pub async fn watch(host: &str, http: &reqwest::Client, plugin: &LlmPlugin, museum: &Museum) {
    let mut current = None;
    let mut is_working = true;
    loop {
        let live = match list_paths(host, http).await {
            Ok(paths) => {
                is_working = true;
                choose(&paths, current)
            }
            Err(err) => {
                // Not every time
                if std::mem::take(&mut is_working) {
                    tracing::warn!("Can't ask MediaMTX who streams: {err}");
                }
                None
            }
        };
        if live != current {
            current = live;
            museum.set_stream(live.map(|user_id| plugin.stream_profile(user_id)));
        }
        tokio::time::sleep(CHECK_EVERY).await;
    }
}

#[derive(Debug, serde::Serialize)]
struct WebKey {
    key: String,
}

// ponytail: only for the admin, while we try it out. Whoever has the key streams under their name
/// The key of who asks, for OBS
pub async fn web_key(
    State(storage): State<RedisStorage>,
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
) -> Response {
    answer_key(storage, &plugin, |keys| keys.key_of(profile.user_id)).await
}

/// Another one: the one they had doesn't work anymore
pub async fn web_new_key(
    State(storage): State<RedisStorage>,
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
) -> Response {
    answer_key(storage, &plugin, |keys| {
        keys.forget(profile.user_id);
        keys.key_of(profile.user_id)
    })
    .await
}

async fn answer_key(
    storage: RedisStorage,
    plugin: &LlmPlugin,
    change: impl FnOnce(&mut StreamKeys) -> String,
) -> Response {
    if plugin.media_host.is_none() {
        return (StatusCode::NOT_FOUND, "No live streams here").into_response();
    }
    match change_keys(storage, change).await {
        Ok(key) => ([(header::CACHE_CONTROL, "no-store")], Json(WebKey { key })).into_response(),
        Err(err) => {
            tracing::error!("Failed to get a stream key: {err:?}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

/// One at a time, or the key of someone else could get lost
async fn change_keys<T>(
    mut storage: RedisStorage,
    change: impl FnOnce(&mut StreamKeys) -> T,
) -> anyhow::Result<T> {
    static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = LOCK.lock().await;
    let mut keys: StreamKeys = storage.get_opt(KEYS_KEY).await?.unwrap_or_default();
    let result = change(&mut keys);
    storage.set(KEYS_KEY, &keys).await?;
    Ok(result)
}

/// From OBS, which has no session: only a key
pub async fn publish(
    State(rpc): State<rpc::ProtocolClient>,
    State(storage): State<RedisStorage>,
    State(plugin): State<Arc<LlmPlugin>>,
    headers: HeaderMap,
    offer: String,
) -> Response {
    let Some(user_id) = owner(storage, &headers).await else {
        return (StatusCode::UNAUTHORIZED, "Unknown stream key").into_response();
    };
    // Keys last longer than sessions
    if !plugin.is_member(&rpc, user_id).await {
        return (StatusCode::FORBIDDEN, "Only for members of the server").into_response();
    }
    tracing::info!("{user_id} starts streaming");
    answer(&plugin, &format!("{user_id}/whip"), offer).await
}

/// OBS stops
pub async fn unpublish(
    State(storage): State<RedisStorage>,
    State(plugin): State<Arc<LlmPlugin>>,
    Path(session): Path<String>,
    headers: HeaderMap,
) -> StatusCode {
    let (Some(user_id), Some(host)) = (owner(storage, &headers).await, &plugin.media_host) else {
        return StatusCode::UNAUTHORIZED;
    };
    if !session
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-')
    {
        return StatusCode::NOT_FOUND;
    }
    let url = format!("http://{host}:{HANDSHAKE_PORT}/{user_id}/whip/{session}");
    let request = plugin.llm_client.http().delete(url).timeout(TIMEOUT);
    match request.send().await {
        Ok(_) => StatusCode::OK,
        Err(err) => {
            tracing::warn!("Failed to end a stream: {err}");
            StatusCode::BAD_GATEWAY
        }
    }
}

/// Someone shares their screen from the website
pub async fn web_share(
    State(plugin): State<Arc<LlmPlugin>>,
    State(museum): State<Arc<Museum>>,
    Extension(profile): Extension<DiscordProfile>,
    offer: String,
) -> Response {
    if let Some(streamer) = museum.streamer()
        && streamer.user_id != profile.user_id
    {
        let problem = format!("{} is already live", streamer.username);
        return (StatusCode::CONFLICT, problem).into_response();
    }
    tracing::info!("{} shares their screen", profile.username);
    answer(&plugin, &format!("{}/whip", profile.user_id), offer).await
}

/// Ends the stream that's on. Only for who streams, and the admin: OBS connects again by itself, so
/// the key of who the admin stops doesn't work anymore. They can get another one
pub async fn web_stop(
    State(storage): State<RedisStorage>,
    State(plugin): State<Arc<LlmPlugin>>,
    State(museum): State<Arc<Museum>>,
    Extension(profile): Extension<DiscordProfile>,
) -> Response {
    let (Some(streamer), Some(host)) = (museum.streamer(), &plugin.media_host) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if ![streamer.user_id, plugin.admin_id].contains(&profile.user_id) {
        return (StatusCode::FORBIDDEN, "Only who streams can stop it").into_response();
    }
    if streamer.user_id != profile.user_id
        && let Err(err) = change_keys(storage, |keys| keys.forget(streamer.user_id)).await
    {
        tracing::error!("Failed to forget a stream key: {err:?}");
    }
    let http = plugin.llm_client.http();
    let result = async {
        let paths = list_paths(host, http).await?;
        let name = streamer.user_id.to_string();
        let path = paths.items.into_iter().find(|path| path.name == name);
        if let Some(Source { id }) = path.and_then(|path| path.source) {
            let url = format!("http://{host}:{API_PORT}/v3/webrtc/sessions/kick/{id}");
            let request = http.post(url).timeout(TIMEOUT);
            request.send().await?.error_for_status()?;
        }
        reqwest::Result::Ok(())
    };
    match result.await {
        Ok(()) => StatusCode::OK.into_response(),
        Err(err) => {
            tracing::warn!("Failed to end a stream: {err}");
            StatusCode::BAD_GATEWAY.into_response()
        }
    }
}

#[derive(Debug, serde::Deserialize)]
pub struct WatchQuery {
    user_id: UserId,
}

/// From the pages of logged-in people
pub async fn web_watch(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(WatchQuery { user_id }): Query<WatchQuery>,
    offer: String,
) -> Response {
    answer(&plugin, &format!("{user_id}/whep"), offer).await
}

async fn owner(mut storage: RedisStorage, headers: &HeaderMap) -> Option<UserId> {
    match storage.get_opt::<StreamKeys>(KEYS_KEY).await {
        Ok(keys) => keys?.owner(headers),
        Err(err) => {
            tracing::error!("Failed to load the stream keys: {err:?}");
            None
        }
    }
}

async fn answer(plugin: &LlmPlugin, path: &str, offer: String) -> Response {
    let Some(host) = &plugin.media_host else {
        return (StatusCode::NOT_FOUND, "No live streams here").into_response();
    };
    let url = format!("http://{host}:{HANDSHAKE_PORT}/{path}");
    shake_hands(plugin.llm_client.http(), &url, offer).await
}

/// Sends an offer to MediaMTX, and its answer back
async fn shake_hands(http: &reqwest::Client, url: &str, offer: String) -> Response {
    let request = http
        .post(url)
        .header("content-type", SDP)
        .timeout(TIMEOUT)
        .body(offer);
    let answer = async {
        let response = request.send().await?;
        let status = response.status().as_u16();
        // Like /1234/whip/<session>
        let location = response.headers().get("location");
        let session = location
            .and_then(|location| location.to_str().ok()?.rsplit('/').next())
            .map(|session| format!("{PUBLIC_PATH}/{session}"));
        reqwest::Result::Ok((status, session, response.text().await?))
    };
    match answer.await {
        Ok((201, session, answer)) => (
            StatusCode::CREATED,
            [
                (header::CONTENT_TYPE, SDP.to_string()),
                (header::LOCATION, session.unwrap_or_default()),
            ],
            answer,
        )
            .into_response(),
        Ok((404, ..)) => (StatusCode::NOT_FOUND, "They don't stream").into_response(),
        Ok((status, _, text)) => {
            tracing::warn!("MediaMTX refused a connection ({status}): {text}");
            StatusCode::BAD_GATEWAY.into_response()
        }
        Err(err) => {
            tracing::warn!("Failed to reach MediaMTX: {err}");
            StatusCode::BAD_GATEWAY.into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_belong_to_someone() {
        let mut keys = StreamKeys::default();
        let (own, other) = (keys.key_of(UserId::new(1)), keys.key_of(UserId::new(2)));
        assert_eq!(keys.key_of(UserId::new(1)), own);
        assert_ne!(own, other);
        let owner = |sent: &str| {
            let headers = HeaderMap::from_iter([(header::AUTHORIZATION, sent.parse().unwrap())]);
            keys.owner(&headers)
        };
        assert_eq!(owner(&format!("Bearer {other}")), Some(UserId::new(2)));
        for wrong in ["Bearer ", "Bearer nope", &own, &format!("Basic {own}")] {
            assert_eq!(owner(wrong), None);
        }
        assert_eq!(keys.owner(&HeaderMap::new()), None);
        keys.forget(UserId::new(2));
        assert_ne!(keys.key_of(UserId::new(2)), other);
        assert_eq!(keys.key_of(UserId::new(1)), own);
    }

    #[tokio::test]
    async fn passes_the_answer_on() {
        let media = axum::Router::new().route(
            "/7/whip",
            axum::routing::post(async |headers: HeaderMap, offer: String| {
                assert_eq!(headers["content-type"], SDP);
                let location = [("location", "/7/whip/12-ab")];
                (StatusCode::CREATED, location, format!("answer to {offer}"))
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(axum::serve(listener, media).into_future());
        let http = reqwest::Client::new();
        let answer = shake_hands(&http, &format!("{url}/7/whip"), "offer".to_string()).await;
        assert_eq!(answer.status(), StatusCode::CREATED);
        assert_eq!(
            answer.headers()["location"],
            "/plugin-api/llm/stream/whip/12-ab"
        );
        let body = axum::body::to_bytes(answer.into_body(), 100).await.unwrap();
        assert_eq!(body, "answer to offer");
        let nobody = shake_hands(&http, &format!("{url}/9/whep"), String::new()).await;
        assert_eq!(nobody.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn stays_on_who_streams() {
        let paths = |items: &[(&str, bool)]| {
            let items = items.iter().map(|&(name, ready)| StreamPath {
                name: name.to_string(),
                ready,
                source: None,
            });
            Paths {
                items: items.collect(),
            }
        };
        let two = paths(&[("7", true), ("9", true)]);
        assert_eq!(choose(&two, None), Some(UserId::new(7)));
        assert_eq!(choose(&two, Some(UserId::new(9))), Some(UserId::new(9)));
        assert_eq!(
            choose(&two, Some(UserId::new(5))),
            Some(UserId::new(7)),
            "that one is over"
        );
        let nobody = paths(&[("7", false), ("test", true), ("0", true)]);
        assert_eq!(choose(&nobody, Some(UserId::new(7))), None);
    }
}
