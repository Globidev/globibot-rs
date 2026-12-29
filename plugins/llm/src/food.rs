//! The pictures of `LLM_FOOD_CHANNEL_ID`, for the cookbook of the kitchen of the Movie House, its
//! fridge and its dish of the day. Read, kept and served like the [Starboard](crate::starboard)'s.
//!
//! The ones of `LLM_SLOP_CHANNEL_ID` too, for the walls of the house on the day of the Slop-Off.
// ponytail: `slop` is only for January 2, 2027, delete it afterwards with the decor of the website

use std::sync::Arc;

use axum::{
    extract::{Query, State},
    response::{IntoResponse, Response},
};
use globibot_core::serenity::all::{GuildId, Message, MessageId};
use itertools::Itertools;

use crate::{
    LlmPlugin, images,
    museum::without_spoilers,
    starboard::{Post, WebImageQuery, picture, without_links},
};

/// One per picture, each with what was written with them. Its id is the picture's
pub fn read_photos(message: &Message, guild_id: GuildId) -> Vec<Post> {
    if message.author.bot {
        return vec![];
    }
    // Recipes are easier to read on several lines
    let text = without_spoilers(&message.content)
        .lines()
        .map(without_links)
        .join("\n")
        .trim()
        .to_string();
    message
        .attachments
        .iter()
        .filter(|attachment| images::is_image(attachment))
        .filter_map(|attachment| {
            let (width, height) = attachment.dimensions()?;
            Some(Post {
                id: MessageId::new(attachment.id.get()),
                message_id: message.id,
                author: message.author.display_name().to_string(),
                text: text.clone(),
                stars: 0,
                link: message.id.link(message.channel_id, Some(guild_id)),
                posted_at: message.timestamp.unix_timestamp(),
                image: Some(picture(
                    &attachment.filename,
                    &attachment.proxy_url,
                    width,
                    height,
                )?),
                reply_to: None,
            })
        })
        .collect()
}

pub async fn web_list(State(plugin): State<Arc<LlmPlugin>>) -> impl IntoResponse {
    plugin.food.list()
}

pub async fn web_image(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(query): Query<WebImageQuery>,
) -> Response {
    plugin.food.image(plugin.llm_client.http(), query).await
}

pub async fn web_slop_list(State(plugin): State<Arc<LlmPlugin>>) -> impl IntoResponse {
    plugin.slop.list()
}

pub async fn web_slop_image(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(query): Query<WebImageQuery>,
) -> Response {
    plugin.slop.image(plugin.llm_client.http(), query).await
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    fn read(content: &str, is_bot: bool, attachments: Value) -> Vec<Post> {
        let message: Message = serde_json::from_value(json!({
            "id": "9", "channel_id": "2", "content": content, "embeds": [],
            "attachments": attachments,
            "author": {
                "id": "3", "username": "zoe", "global_name": "Zoé", "discriminator": "0",
                "avatar": null, "bot": is_bot
            },
            "timestamp": "2026-12-01T12:00:00Z", "edited_timestamp": null, "tts": false,
            "mention_everyone": false, "mentions": [], "mention_roles": [], "pinned": false,
            "type": 0
        }))
        .unwrap();
        read_photos(&message, GuildId::new(1))
    }

    fn file(id: &str, name: &str, content_type: &str) -> Value {
        json!({
            "id": id, "filename": name, "size": 1, "content_type": content_type,
            "url": format!("https://cdn.discordapp.com/{name}"),
            "proxy_url": format!("https://media.discordapp.net/{name}"),
            "width": 800, "height": 600
        })
    }

    #[test]
    fn has_a_page_for_each_picture() {
        let files = json!([
            file("20", "soup.jpg", "image/jpeg"),
            file("21", "SPOILER_burnt.jpg", "image/jpeg"),
            file("22", "cooking.mp4", "video/mp4"),
            file("23", "cake.png", "image/png"),
        ]);
        let text = "Soup <:yum:12>\n- 2 leeks https://example.com\n||it was bad||";
        let posts = read(text, false, files.clone());
        assert_eq!(
            posts.iter().map(|post| post.id.get()).collect_vec(),
            [20, 23]
        );
        for post in posts {
            assert_eq!(post.author, "Zoé");
            assert_eq!(post.text, "Soup :yum:\n- 2 leeks\n[spoiler]");
            assert_eq!(post.link, "https://discord.com/channels/1/2/9");
        }
        assert!(read(text, true, files).is_empty());
        assert!(read("nice", false, json!([])).is_empty());
    }
}
