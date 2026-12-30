//! What's on the Starboard (`LLM_STARBOARD_CHANNEL_ID`), hung on the walls of the Movie House of
//! the website.
//!
//! Only for who is logged in, so members of the server. Pictures go through here instead of being
//! linked: Discord's links expire, and WebGL can't use them.
//!
//! The food channel is read the same way, see [`food`](crate::food).

use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
    time::Duration,
};

use axum::{
    Json,
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use globibot_core::{
    rpc::{self, MessageSearch, MessageSearchResults},
    serenity::all::{ChannelId, Embed, GuildId, Message, MessageId, UserId},
};
use itertools::Itertools;
use parking_lot::RwLock;
use tokio::sync::Notify;

use crate::{LlmPlugin, images, museum::discord_text};

/// Also when nothing was posted: stars are added, and Discord's links expire after a day
const REFRESH_EVERY: Duration = Duration::from_secs(3600);
const RETRY_AFTER: Duration = Duration::from_secs(60);
/// For Discord's search to know about a new post, and its pictures to be ready
const SETTLE: Duration = Duration::from_secs(30);
/// Discord's limit
const POSTS_PER_PAGE: u8 = 25;
// ponytail: the latest 500, older ones leave the walls when there are more
const MAX_PAGES: u32 = 20;
/// Of 100 messages, to count reactions.
// ponytail: the latest 2000 messages, older pictures count as having none
const MAX_HISTORY_PAGES: usize = 20;
/// On the walls. The full ones are for when they're looked at up close
const SMALL_SIDE: u32 = 512;

#[derive(Debug)]
pub struct Starboard {
    pub channel_id: Option<ChannelId>,
    /// Only messages with this are read, see [`MessageSearch::has`]. Then their stars are the
    /// reactions they got
    has: Option<&'static str>,
    read: fn(&Message, GuildId) -> Vec<Post>,
    /// By their id
    posts: RwLock<BTreeMap<MessageId, Post>>,
    changed: Notify,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Post {
    pub id: MessageId,
    /// The message it's from
    #[serde(skip)]
    pub message_id: MessageId,
    pub author: String,
    /// Empty for only a picture
    pub text: String,
    pub stars: u32,
    /// To the starred message on Discord
    pub link: String,
    /// In seconds
    pub posted_at: i64,
    pub image: Option<Picture>,
    pub reply_to: Option<ReplyTo>,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Picture {
    #[serde(skip)]
    proxy_url: String,
    width: u32,
    height: u32,
}

/// The message that the starred one answers
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct ReplyTo {
    author: String,
    text: String,
}

impl Starboard {
    pub fn new(
        channel_id: Option<ChannelId>,
        has: Option<&'static str>,
        read: fn(&Message, GuildId) -> Vec<Post>,
    ) -> Self {
        Self {
            channel_id,
            has,
            read,
            posts: RwLock::default(),
            changed: Notify::new(),
        }
    }

    /// Something was posted or deleted there
    pub fn changed(&self) {
        self.changed.notify_one();
    }
}

/// Keeps the posts up to date, forever. Never returns, even with no channel set.
pub async fn keep_fresh(
    plugin: Arc<LlmPlugin>,
    rpc: rpc::ProtocolClient,
    board: fn(&LlmPlugin) -> &Starboard,
) {
    let starboard = board(&plugin);
    let Some(channel_id) = starboard.channel_id else {
        return std::future::pending().await;
    };
    loop {
        let wait = match plugin.load_posts(&rpc, starboard, channel_id).await {
            Ok(posts) => {
                tracing::info!("{} posts from channel {channel_id}", posts.len());
                *starboard.posts.write() = posts;
                REFRESH_EVERY
            }
            Err(err) => {
                tracing::warn!("Failed to load the posts of channel {channel_id}: {err:?}");
                RETRY_AFTER
            }
        };
        if tokio::time::timeout(wait, starboard.changed.notified())
            .await
            .is_ok()
        {
            tokio::time::sleep(SETTLE).await;
        }
    }
}

impl LlmPlugin {
    async fn load_posts(
        &self,
        rpc: &rpc::ProtocolClient,
        board: &Starboard,
        channel_id: ChannelId,
    ) -> anyhow::Result<BTreeMap<MessageId, Post>> {
        let mut posts = BTreeMap::new();
        for page in 0..MAX_PAGES {
            let search = MessageSearch {
                channel_ids: vec![channel_id],
                has: board.has.iter().map(ToString::to_string).collect(),
                limit: POSTS_PER_PAGE,
                offset: page * u32::from(POSTS_PER_PAGE),
                ..Default::default()
            };
            // Only if everyone in the server can read that channel
            let found = search_patiently(rpc, self.guild_id, self.bot_id, search).await?;
            let is_last = found.messages.len() < usize::from(POSTS_PER_PAGE);
            let read = |message: &Message| (board.read)(message, self.guild_id);
            for mut post in found.messages.iter().flat_map(read) {
                let reply_text = post.reply_to.as_mut().map(|reply_to| &mut reply_to.text);
                for text in [&mut post.text].into_iter().chain(reply_text) {
                    // Mentions, by name instead of id
                    if text.contains("<@") || text.contains("<#") {
                        *text = rpc
                            .content_safe(
                                rpc::context::current(),
                                std::mem::take(text),
                                Some(self.guild_id),
                            )
                            .await??;
                    }
                }
                posts.insert(post.id, post);
            }
            if is_last {
                break;
            }
            // Not in a hurry, and Discord limits searches
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
        if board.has.is_some()
            && let Some(oldest) = posts.values().map(|post: &Post| post.message_id).min()
        {
            // Better without stars than not at all
            let reactions = count_reactions(rpc, channel_id, oldest).await;
            let reactions = reactions.unwrap_or_else(|err| {
                tracing::warn!("Failed to count the reactions of channel {channel_id}: {err:?}");
                HashMap::new()
            });
            for post in posts.values_mut() {
                post.stars = reactions.get(&post.message_id).copied().unwrap_or(0);
            }
        }
        Ok(posts)
    }
}

/// Only in channels everyone in the server can read. For what nobody waits for: one after the other,
/// and again after a pause. Discord counts the searches of all bots of the server together, so some
/// are refused, and starting over from the first page would make it worse
pub async fn search_patiently(
    rpc: &rpc::ProtocolClient,
    guild_id: GuildId,
    bot_id: UserId,
    search: MessageSearch,
) -> anyhow::Result<MessageSearchResults> {
    static TURN: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    const TRIES: u32 = 6;
    const PAUSE: Duration = Duration::from_secs(8);

    let _turn = TURN.lock().await;
    let mut tries = 1;
    loop {
        let context = rpc::context::current();
        let found = rpc
            .search_guild_messages(context, guild_id, bot_id, true, search.clone())
            .await;
        let err = match found {
            Ok(Ok(found)) => return Ok(found),
            Ok(Err(err)) => anyhow::Error::from(err),
            Err(err) => err.into(),
        };
        if tries == TRIES {
            return Err(err);
        }
        tracing::debug!("Search {tries} of {TRIES} failed: {err:?}");
        tries += 1;
        tokio::time::sleep(PAUSE).await;
    }
}

/// Of the messages of a channel, up to `oldest`. Searches don't give them
async fn count_reactions(
    rpc: &rpc::ProtocolClient,
    channel_id: ChannelId,
    oldest: MessageId,
) -> anyhow::Result<HashMap<MessageId, u32>> {
    let mut counts = HashMap::new();
    let mut before = None;
    for _ in 0..MAX_HISTORY_PAGES {
        let page = rpc
            .count_reactions(rpc::context::current(), channel_id, before)
            .await??;
        before = page.last().map(|(id, _)| *id);
        let count = |count| u32::try_from(count).unwrap_or(u32::MAX);
        counts.extend(
            page.into_iter()
                .map(|(id, reactions)| (id, count(reactions))),
        );
        if before.is_none_or(|before| before <= oldest) {
            break;
        }
    }
    Ok(counts)
}

pub fn read_post(message: &Message, guild_id: GuildId) -> Vec<Post> {
    starred_post(message, guild_id).into_iter().collect()
}

/// `None` when there's nothing to hang: only a video, a spoiler or a link
fn starred_post(message: &Message, guild_id: GuildId) -> Option<Post> {
    let is_video = |content_type: &String| content_type.starts_with("video/");
    if message
        .attachments
        .iter()
        .any(|attachment| attachment.content_type.as_ref().is_some_and(is_video))
    {
        return None;
    }

    // The answered message comes first. After the starred one, there can be previews of its links
    let (replied, starred): (Vec<_>, Vec<_>) = message
        .embeds
        .iter()
        .partition(|embed| replied_author(embed).is_some());
    let main = starred.first()?;
    let author = main.author.as_ref()?;
    let text = text_of(main);
    let image = starred
        .iter()
        .find_map(|embed| {
            let image = embed.image.as_ref()?;
            picture(
                &image.url,
                image.proxy_url.as_deref()?,
                image.width?,
                image.height?,
            )
        })
        .or_else(|| {
            message.attachments.iter().find_map(|attachment| {
                let (width, height) = attachment.dimensions()?;
                picture(&attachment.filename, &attachment.proxy_url, width, height)
            })
        });
    if text.is_empty() && image.is_none() {
        return None;
    }

    let to_message = |url: &&str| url.starts_with("https://discord.com/channels/");
    let link = message
        .content
        .split_whitespace()
        .chain(author.url.as_deref())
        .find(to_message)
        .map_or_else(
            || {
                let channel_id = message.channel_id;
                format!(
                    "https://discord.com/channels/{guild_id}/{channel_id}/{}",
                    message.id
                )
            },
            str::to_string,
        );
    Some(Post {
        id: message.id,
        message_id: message.id,
        author: author.name.clone(),
        text,
        stars: stars(&message.content),
        link,
        posted_at: message.timestamp.unix_timestamp(),
        image,
        reply_to: replied.first().and_then(|embed| {
            let text = text_of(embed);
            let author = replied_author(embed)?.to_string();
            (!text.is_empty()).then_some(ReplyTo { author, text })
        }),
    })
}

fn replied_author(embed: &Embed) -> Option<&str> {
    embed.author.as_ref()?.name.strip_prefix("Replying to ")
}

/// Without its links: they can't be clicked on a wall
fn text_of(embed: &Embed) -> String {
    let text = without_links(embed.description.as_deref().unwrap_or_default());
    discord_text(&text).unwrap_or_default()
}

pub fn without_links(text: &str) -> String {
    text.split_whitespace()
        .filter(|word| !word.starts_with("https://") && !word.starts_with("http://"))
        .join(" ")
}

/// Posts start with "⭐ **3** | "
fn stars(content: &str) -> u32 {
    content
        .split("**")
        .nth(1)
        .and_then(|stars| stars.parse().ok())
        .unwrap_or(0)
}

/// `name` is a file name or a link to the file
pub fn picture(name: &str, proxy_url: &str, width: u32, height: u32) -> Option<Picture> {
    let is_usable = !images::is_spoiler(name) && width > 0 && height > 0;
    is_usable.then(|| Picture {
        proxy_url: proxy_url.to_string(),
        width,
        height,
    })
}

pub async fn web_list(State(plugin): State<Arc<LlmPlugin>>) -> impl IntoResponse {
    plugin.starboard.list()
}

#[derive(Debug, serde::Deserialize)]
pub struct WebImageQuery {
    id: MessageId,
    #[serde(default)]
    small: bool,
}

pub async fn web_image(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(query): Query<WebImageQuery>,
) -> Response {
    plugin
        .starboard
        .image(plugin.llm_client.http(), query)
        .await
}

impl Starboard {
    /// The latest first
    pub fn list(&self) -> Json<Vec<Post>> {
        Json(self.posts.read().values().rev().cloned().collect_vec())
    }

    pub async fn image(
        &self,
        http: &reqwest::Client,
        WebImageQuery { id, small }: WebImageQuery,
    ) -> Response {
        let max_side = if small {
            SMALL_SIDE
        } else {
            images::MAX_IMAGE_SIDE
        };
        let url = self.posts.read().get(&id).and_then(|post| {
            let image = post.image.as_ref()?;
            images::proxied_url(&image.proxy_url, image.width, image.height, max_side)
        });
        let Some(url) = url else {
            return (StatusCode::NOT_FOUND, "No such picture").into_response();
        };
        match images::download(http, &url).await {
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
                tracing::warn!("Failed to download a picture of a post: {err:#}");
                (StatusCode::BAD_GATEWAY, "Couldn't get it from Discord").into_response()
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    fn read(content: &str, embeds: Value, attachments: Value) -> Option<Post> {
        let message: Message = serde_json::from_value(json!({
            "id": "9", "channel_id": "2", "content": content, "embeds": embeds,
            "attachments": attachments,
            "author": { "id": "3", "username": "Starboard", "discriminator": "0", "avatar": null },
            "timestamp": "2026-12-01T12:00:00Z", "edited_timestamp": null, "tts": false,
            "mention_everyone": false, "mentions": [], "mention_roles": [], "pinned": false,
            "type": 0
        }))
        .unwrap();
        starred_post(&message, GuildId::new(1))
    }

    fn embed(author: &str, text: Option<&str>, image: Option<&str>) -> Value {
        json!({
            "type": "rich", "description": text, "author": { "name": author },
            "image": image.map(|name| json!({
                "url": format!("https://cdn.discordapp.com/attachments/1/2/{name}"),
                "proxy_url": format!("https://media.discordapp.net/attachments/1/2/{name}"),
                "width": 800, "height": 600
            }))
        })
    }

    #[test]
    fn reads_the_starred_message_and_what_it_answers() {
        let link = "https://discord.com/channels/1/5/6";
        let post = read(
            &format!("🌟 **16** | {link}"),
            json!([
                embed("Replying to Zoé", Some("who ate it?"), Some("question.png")),
                embed("Bob", Some("me <:lul:12> https://example.com/a"), None),
                embed("Some website", None, Some("cat.png")),
            ]),
            json!([]),
        )
        .unwrap();
        assert_eq!((post.author.as_str(), post.stars), ("Bob", 16));
        assert_eq!(post.text, "me :lul:");
        assert_eq!(post.link, link);
        assert!(post.image.unwrap().proxy_url.ends_with("cat.png"));
        let reply_to = post.reply_to.unwrap();
        assert_eq!(
            (reply_to.author.as_str(), reply_to.text.as_str()),
            ("Zoé", "who ate it?")
        );

        // Older ones only have the channel
        let old = read(
            "⭐ **3** | <#5>",
            json!([embed("Bob", Some("hi"), None)]),
            json!([]),
        );
        assert_eq!(old.unwrap().link, "https://discord.com/channels/1/2/9");
    }

    #[test]
    fn leaves_out_spoilers_videos_and_empty_posts() {
        let content = "⭐ **3** | <#5>";
        let hidden = embed("Bob", None, Some("SPOILER_end.png?ex=1"));
        assert_eq!(read(content, json!([hidden]), json!([])), None);
        let link = embed("Bob", Some("https://example.com"), None);
        assert_eq!(read(content, json!([link]), json!([])), None);
        let video = json!([{
            "id": "7", "filename": "a.mp4", "size": 1, "content_type": "video/mp4",
            "url": "https://cdn.discordapp.com/a.mp4",
            "proxy_url": "https://media.discordapp.net/a.mp4"
        }]);
        let text = embed("Bob", Some("look"), None);
        assert_eq!(read(content, json!([text]), video), None);
        assert_eq!(read("hello", json!([]), json!([])), None);
    }
}
