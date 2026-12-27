//! Group photos in the gaming house: someone starts the timer of a camera, and everyone gets ready
//! in front of it. The page of whoever started it draws the picture and sends it here, to be posted
//! in the general channel (`LLM_LOUNGE_CHANNEL_ID`).

use std::{
    collections::VecDeque,
    sync::Arc,
    time::{Duration, Instant},
};

use axum::{
    Extension,
    body::Bytes,
    extract::{Query, State},
    http::StatusCode,
};
use globibot_core::{
    rpc::{self, FileAttachment},
    serenity::all::UserId,
    storage::DiscordProfile,
};
use itertools::Itertools;
use serde::Serialize;

use crate::{LlmPlugin, museum::Museum, nightly_lore::HOUSE_URL};

/// More than the website has
const MAX_TRIPODS: u8 = 16;
const TIMER: Duration = Duration::from_secs(15);
/// To draw the picture and send it
const DEVELOP_FOR: Duration = Duration::from_secs(20);
/// The clocks of pages are a bit off
const EARLY: Duration = Duration::from_secs(1);
/// So that nobody floods the channel
const MAX_AN_HOUR: usize = 6;
const HOUR: Duration = Duration::from_secs(3600);
/// nginx lets a bit more through
pub const MAX_BYTES: usize = 4 * 1024 * 1024;
const JPEG_START: &[u8] = &[0xff, 0xd8, 0xff];

// ponytail: not saved, a restart gives a new film
#[derive(Debug, Default)]
pub struct Photos {
    latest: Option<Shot>,
    /// During the last hour
    posted: VecDeque<Instant>,
}

#[derive(Debug)]
struct Shot {
    /// Of their connection
    by: u64,
    member: DiscordProfile,
    /// Which one, by index in the website's list
    tripod: u8,
    at: Instant,
    is_taken: bool,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    /// Until it's taken
    timer: Option<Timer<'a>>,
    /// Until the next one can be, when there were too many
    wait_ms: u64,
}

#[derive(Debug, Serialize)]
struct Timer<'a> {
    by: u64,
    member: &'a DiscordProfile,
    tripod: u8,
    left_ms: u64,
}

impl Photos {
    pub fn view(&self, now: Instant) -> View<'_> {
        View {
            timer: self
                .latest
                .as_ref()
                .filter(|shot| !shot.is_taken && shot.at > now)
                .map(|shot| Timer {
                    by: shot.by,
                    member: &shot.member,
                    tripod: shot.tripod,
                    left_ms: (shot.at - now).as_millis() as u64,
                }),
            wait_ms: self.wait(now).as_millis() as u64,
        }
    }

    fn wait(&self, now: Instant) -> Duration {
        self.posted
            .iter()
            .rev()
            .nth(MAX_AN_HOUR - 1)
            .map_or(Duration::ZERO, |oldest| {
                (*oldest + HOUR).saturating_duration_since(now)
            })
    }

    /// Whether the timer runs now. One at a time
    pub fn start(&mut self, by: u64, member: &DiscordProfile, tripod: u8, now: Instant) -> bool {
        let is_busy = self
            .latest
            .as_ref()
            .is_some_and(|shot| !shot.is_taken && now < shot.at + DEVELOP_FOR);
        if is_busy || tripod >= MAX_TRIPODS || !self.wait(now).is_zero() {
            return false;
        }
        self.latest = Some(Shot {
            by,
            member: member.clone(),
            tripod,
            at: now + TIMER,
            is_taken: false,
        });
        true
    }

    /// They walked out: the camera is free again
    pub fn leave(&mut self, id: u64) -> bool {
        let is_theirs = |shot: &Shot| shot.by == id && !shot.is_taken;
        self.latest.take_if(|shot| is_theirs(shot)).is_some()
    }

    /// Whether the picture they send is the one they started the timer for. Only once
    pub fn take(&mut self, user_id: UserId, now: Instant) -> bool {
        let Some(shot) = self.latest.as_mut().filter(|shot| {
            !shot.is_taken
                && shot.member.user_id == user_id
                && now + EARLY >= shot.at
                && now < shot.at + DEVELOP_FOR
        }) else {
            return false;
        };
        shot.is_taken = true;
        self.posted.push_back(now);
        if self.posted.len() > MAX_AN_HOUR {
            self.posted.pop_front();
        }
        true
    }
}

/// Without what Discord makes something of: nobody is pinged, whatever their name is
fn plain(name: &str) -> String {
    name.chars()
        .filter(|c| !matches!(c, '@' | '<' | '>' | '\n'))
        .flat_map(|c| {
            let is_markdown = matches!(
                c,
                '*' | '_' | '~' | '`' | '|' | '\\' | '[' | ']' | '(' | ')' | '#'
            );
            is_markdown.then_some('\\').into_iter().chain([c])
        })
        .collect()
}

fn caption(by: &DiscordProfile, others: &[DiscordProfile]) -> String {
    let names = others
        .iter()
        .filter(|member| member.user_id != by.user_id)
        .unique_by(|member| member.user_id)
        .map(|member| plain(&member.username))
        .collect_vec();
    let with = match names.as_slice() {
        [] => String::new(),
        [name] => format!(" with {name}"),
        [names @ .., last] => format!(" with {} and {last}", names.join(", ")),
    };
    format!(
        "📸 **{}** took a photo{with} in the [Movie Night Gaming House](<{HOUSE_URL}>)",
        plain(&by.username)
    )
}

#[derive(Debug, serde::Deserialize)]
pub struct WebPhotoQuery {
    /// The visitors in it, by connection, separated by commas
    #[serde(default)]
    people: String,
}

pub async fn web_post(
    State(plugin): State<Arc<LlmPlugin>>,
    State(museum): State<Arc<Museum>>,
    State(rpc): State<rpc::ProtocolClient>,
    Extension(member): Extension<DiscordProfile>,
    Query(WebPhotoQuery { people }): Query<WebPhotoQuery>,
    picture: Bytes,
) -> (StatusCode, &'static str) {
    if picture.len() > MAX_BYTES || !picture.starts_with(JPEG_START) {
        return (StatusCode::BAD_REQUEST, "That's not a photo");
    }
    let Some(channel_id) = plugin.lounge_channel_id else {
        return (StatusCode::SERVICE_UNAVAILABLE, "No channel to post it in");
    };
    if !museum.take_photo(member.user_id) {
        return (StatusCode::CONFLICT, "Nobody is waiting for this photo");
    }
    let ids = people.split(',').filter_map(|id| id.parse().ok());
    let text = caption(&member, &museum.members(&ids.collect_vec()));
    let file = FileAttachment {
        name: "photo.jpg".to_string(),
        data: picture.to_vec(),
    };
    let sent = rpc
        .send_message_with_files(rpc::context::current(), channel_id, text, None, vec![file])
        .await;
    match sent {
        Ok(Ok(_)) => (StatusCode::OK, "Posted"),
        Ok(Err(err)) => {
            tracing::error!("Failed to post a photo of the house: {err:?}");
            (StatusCode::BAD_GATEWAY, "Discord didn't take it")
        }
        Err(err) => {
            tracing::error!("Failed to post a photo of the house: {err:?}");
            (StatusCode::BAD_GATEWAY, "Discord didn't take it")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64, name: &str) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: name.to_string(),
            avatar_url: None,
        }
    }

    #[test]
    fn photos_wait_for_their_timer() {
        let start = Instant::now();
        let mut photos = Photos::default();
        let (alice, bob) = (member(1, "Alice"), member(2, "Bob"));
        assert!(!photos.take(alice.user_id, start));
        assert!(photos.start(10, &alice, 1, start));
        assert!(!photos.start(20, &bob, 0, start));
        assert_eq!(photos.view(start).timer.unwrap().left_ms, 15_000);
        assert!(!photos.take(alice.user_id, start + TIMER / 2));
        assert!(!photos.take(bob.user_id, start + TIMER));
        assert!(photos.take(alice.user_id, start + TIMER));
        assert!(!photos.take(alice.user_id, start + TIMER));

        // Forgotten, or their page is gone
        assert!(photos.start(20, &bob, 0, start + TIMER));
        assert!(!photos.leave(10));
        assert!(photos.leave(20));
        assert!(photos.start(10, &alice, 0, start + TIMER));
        let late = start + TIMER * 2 + DEVELOP_FOR;
        assert!(!photos.take(alice.user_id, late));
        assert!(photos.start(20, &bob, 0, late));
    }

    #[test]
    fn films_end() {
        let start = Instant::now();
        let mut photos = Photos::default();
        let alice = member(1, "Alice");
        for i in 0..MAX_AN_HOUR as u32 {
            assert!(photos.start(1, &alice, 0, start + TIMER * i));
            assert!(photos.take(alice.user_id, start + TIMER * (i + 1)));
        }
        let now = start + HOUR / 2;
        assert!(!photos.start(1, &alice, 0, now));
        assert!(photos.view(now).wait_ms > 0);
        assert!(photos.start(1, &alice, 0, start + TIMER + HOUR));
    }

    #[test]
    fn captions_ping_nobody() {
        let alice = member(1, "Alice");
        assert!(caption(&alice, &[]).starts_with("📸 **Alice** took a photo in the ["));
        let others = [
            alice.clone(),
            member(2, "@everyone"),
            member(2, "@everyone"),
            member(3, "<@4>"),
            member(5, "a_b*"),
        ];
        let text = caption(&alice, &others);
        assert!(
            text.contains("with everyone, 4 and a\\_b\\* in the"),
            "{text}"
        );
        assert!(!text.contains('@'));
    }
}
