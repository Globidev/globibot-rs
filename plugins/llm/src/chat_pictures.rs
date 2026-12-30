//! The pictures of what people post on Discord in the lounge's channel, for the chat of the Movie House.
//! Discord's links expire after a day: the ones we have are kept in memory for less than that, then the
//! message is looked up again when someone wants to see it. Pages only get the pictures of messages that
//! are still in the chat.

use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant},
};

use anyhow::Context;
use axum::{
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use globibot_core::{
    rpc::{self, MessageSearch},
    serenity::all::{ChannelId, Message, MessageId},
};
use parking_lot::Mutex;
use serde::Deserialize;

use crate::{LlmPlugin, images, museum::Museum};

const MAX_SIDE: u32 = 1600;
/// Bigger GIFs don't move
const MAX_GIF_BYTES: u32 = 8 * 1024 * 1024;
const KEEP_LINKS_FOR: Duration = Duration::from_secs(20 * 60 * 60);

/// Links to the pictures of each message
#[derive(Debug, Default)]
pub struct ChatPictures(Mutex<HashMap<MessageId, (Instant, Vec<String>)>>);

/// Without the spoilers
pub fn links(message: &Message) -> Vec<String> {
    let pictures = message
        .attachments
        .iter()
        .filter(|file| images::is_image(file) && !images::is_spoiler(&file.filename));
    pictures
        .filter_map(|file| {
            if file.content_type.as_deref() == Some("image/gif") && file.size <= MAX_GIF_BYTES {
                return Some(file.proxy_url.clone());
            }
            let (width, height) = file.dimensions()?;
            images::proxied_url(&file.proxy_url, width, height, MAX_SIDE)
        })
        .collect()
}

impl ChatPictures {
    pub fn keep(&self, message_id: MessageId, links: Vec<String>) {
        let mut known = self.0.lock();
        known.retain(|_, (since, _)| since.elapsed() < KEEP_LINKS_FOR);
        known.insert(message_id, (Instant::now(), links));
    }

    fn get(&self, message_id: MessageId) -> Option<Vec<String>> {
        let known = self.0.lock();
        let (since, links) = known.get(&message_id)?;
        (since.elapsed() < KEEP_LINKS_FOR).then(|| links.clone())
    }
}

/// There's no way to ask the bot for one message, but searches can be this narrow
async fn look_up(
    plugin: &LlmPlugin,
    rpc: &rpc::ProtocolClient,
    channel_id: ChannelId,
    message_id: MessageId,
) -> anyhow::Result<Vec<String>> {
    let search = MessageSearch {
        channel_ids: vec![channel_id],
        min_id: Some(MessageId::new(message_id.get() - 1)),
        max_id: Some(MessageId::new(message_id.get() + 1)),
        limit: 1,
        ..Default::default()
    };
    let context = rpc::context::current();
    let found = rpc
        .search_guild_messages(context, plugin.guild_id, plugin.bot_id, true, search)
        .await??;
    let message = found.messages.iter().find(|found| found.id == message_id);
    message.map(links).context("Discord doesn't find it")
}

#[derive(Debug, Deserialize)]
pub struct WebPictureQuery {
    message: MessageId,
    index: usize,
}

pub async fn web_picture(
    State(plugin): State<Arc<LlmPlugin>>,
    State(museum): State<Arc<Museum>>,
    State(rpc): State<rpc::ProtocolClient>,
    Query(WebPictureQuery { message, index }): Query<WebPictureQuery>,
) -> Response {
    let not_found = (StatusCode::NOT_FOUND, "No such picture");
    let Some(channel_id) = plugin.lounge_channel_id else {
        return not_found.into_response();
    };
    if !museum.has_pictures(message) {
        return not_found.into_response();
    }
    let known = museum.pictures.get(message);
    let links = match known {
        Some(links) => links,
        None => match look_up(&plugin, &rpc, channel_id, message).await {
            Ok(links) => {
                museum.pictures.keep(message, links.clone());
                links
            }
            Err(err) => {
                tracing::warn!("Failed to look up the pictures of a message: {err:#}");
                return (StatusCode::BAD_GATEWAY, "Couldn't get it from Discord").into_response();
            }
        },
    };
    let Some(link) = links.get(index) else {
        return not_found.into_response();
    };
    match images::download(plugin.llm_client.http(), link).await {
        Ok((mime, bytes)) => (
            [
                (header::CONTENT_TYPE, mime.as_str()),
                (header::CACHE_CONTROL, "private, max-age=86400"),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            ],
            bytes,
        )
            .into_response(),
        Err(err) => {
            tracing::warn!("Failed to download a picture of the chat: {err:#}");
            (StatusCode::BAD_GATEWAY, "Couldn't get it from Discord").into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn links_to_what_can_be_shown() {
        let file = |name: &str, kind: &str, size: u32| {
            json!({
                "id": "1", "filename": name, "size": size, "content_type": kind,
                "width": 3200, "height": 1600, "url": "https://cdn.example/a",
                "proxy_url": format!("https://media.example/{name}?ex=a")
            })
        };
        let message: Message = serde_json::from_value(json!({
            "id": "1", "channel_id": "2", "type": 0, "content": "look", "tts": false,
            "timestamp": "2026-10-31T00:00:00Z", "mention_everyone": false, "mentions": [],
            "mention_roles": [], "pinned": false, "embeds": [],
            "author": { "id": "3", "username": "a", "discriminator": "0", "avatar": null },
            "attachments": [
                file("a.png", "image/png", 10),
                file("SPOILER_b.png", "image/png", 10),
                file("c.gif", "image/gif", 10),
                file("d.gif", "image/gif", MAX_GIF_BYTES + 1),
                file("e.mp4", "video/mp4", 10),
            ]
        }))
        .unwrap();
        assert_eq!(
            links(&message),
            [
                "https://media.example/a.png?ex=a&width=1600&height=800&format=webp",
                "https://media.example/c.gif?ex=a",
                "https://media.example/d.gif?ex=a&width=1600&height=800&format=webp",
            ]
        );
    }
}
