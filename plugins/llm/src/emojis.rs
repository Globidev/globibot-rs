//! The custom emojis that people can write in the Movie House of the website: the ones of our
//! server, and the ones of other servers that were posted in ours. Discord doesn't say which ones
//! someone has, but messages have the name and the id of each.
//!
//! Read with Discord's search every hour, only from channels that everyone can read.

use std::{collections::BTreeMap, time::Duration};

use globibot_core::{
    rpc::{self, MessageSearch},
    serenity::all::{EmojiId, GuildId, Message, MessageId, UserId},
    storage::{self, StorageValue},
};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

use crate::museum::{Emoji, Emojis, discord_emojis};

pub const EMOJIS_KEY: &str = "latest";

pub const REFRESH_EVERY: Duration = Duration::from_secs(60 * 60);
/// Discord limits searches, and people do some too
const BETWEEN_SEARCHES: Duration = Duration::from_secs(2);
/// Discord's limit
const MESSAGES_PER_SEARCH: u8 = 25;
/// Each time and in each direction. The older messages are read over several hours
const MAX_SEARCHES: usize = 200;
// ponytail: only the last year of messages, raise it if some are missed
const READ_FOR: Duration = Duration::from_secs(365 * 24 * 60 * 60);
/// Of other servers, for pages to stay quick to open
const MAX_OTHERS: usize = 400;

/// What was posted so far
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PostedEmojis {
    emojis: BTreeMap<EmojiId, Posted>,
    /// Everything between these two was read
    newest: Option<MessageId>,
    oldest: Option<MessageId>,
    /// Nothing before `oldest` is of interest
    has_all: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Posted {
    name: String,
    is_animated: bool,
    /// In how many messages
    uses: u32,
    /// Whether Discord still has its picture. `None` until we asked
    exists: Option<bool>,
}

impl StorageValue for PostedEmojis {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_emojis";
}

/// Older or newer than all that was read
#[derive(Debug, Clone, Copy, PartialEq)]
enum Direction {
    Older,
    Newer,
}

impl PostedEmojis {
    /// All that can be written: `ours`, then the others by how much they're used. By name, so the
    /// first of those wins
    pub fn with(&self, ours: &Emojis) -> Emojis {
        let is_ours = |id: &EmojiId| ours.values().any(|emoji| emoji.id == *id);
        let others = self
            .emojis
            .iter()
            .filter(|(id, posted)| posted.exists == Some(true) && !is_ours(id))
            .sorted_by_key(|(_, posted)| std::cmp::Reverse(posted.uses));
        let mut all = ours.clone();
        for (id, posted) in others {
            if all.len() >= ours.len() + MAX_OTHERS {
                break;
            }
            all.entry(posted.name.clone()).or_insert(Emoji {
                id: *id,
                is_animated: posted.is_animated,
                uses: Some(posted.uses),
            });
        }
        all
    }

    fn search(&self, direction: Direction) -> MessageSearch {
        MessageSearch {
            max_id: self.oldest.filter(|_| direction == Direction::Older),
            min_id: self.newest.filter(|_| direction == Direction::Newer),
            oldest_first: direction == Direction::Newer,
            limit: MESSAGES_PER_SEARCH,
            ..Default::default()
        }
    }

    /// Whether there may be more in that direction
    fn read(&mut self, messages: &[Message], direction: Direction, now: i64) -> bool {
        let mut has_new = false;
        for message in messages {
            let id = message.id;
            let is_known = match direction {
                Direction::Older => self.oldest.is_some_and(|oldest| id >= oldest),
                Direction::Newer => self.newest.is_some_and(|newest| id <= newest),
            };
            if is_known {
                continue;
            }
            has_new = true;
            self.oldest = Some(self.oldest.map_or(id, |oldest| oldest.min(id)));
            self.newest = Some(self.newest.map_or(id, |newest| newest.max(id)));
            if message.author.bot {
                continue;
            }
            for (
                name,
                Emoji {
                    id, is_animated, ..
                },
            ) in discord_emojis(&message.content)
            {
                // Anyone can write `<:anything:1>`
                if !is_name(&name) {
                    continue;
                }
                let posted = self.emojis.entry(id).or_insert_with(|| Posted {
                    name: name.clone(),
                    is_animated,
                    uses: 0,
                    exists: None,
                });
                posted.uses = posted.uses.saturating_add(1);
                if direction == Direction::Newer {
                    posted.name = name;
                }
            }
        }
        if direction == Direction::Older {
            let since = now - READ_FOR.as_secs().cast_signed();
            let is_old = |id: MessageId| id.created_at().unix_timestamp() < since;
            self.has_all = !has_new || self.oldest.is_some_and(is_old);
            return !self.has_all;
        }
        has_new
    }

    /// Reads what was posted since the last time, then some of what's older.
    /// What was read before an error is kept
    pub async fn learn(
        &mut self,
        rpc: &rpc::ProtocolClient,
        http: &reqwest::Client,
        guild_id: GuildId,
        bot_id: UserId,
    ) -> anyhow::Result<()> {
        for direction in [Direction::Newer, Direction::Older] {
            // The first time there's nothing it could be newer than
            let is_done = match direction {
                Direction::Newer => self.newest.is_none(),
                Direction::Older => self.has_all,
            };
            if is_done {
                continue;
            }
            for _ in 0..MAX_SEARCHES {
                let search = self.search(direction);
                let context = rpc::context::current();
                // Only in channels everyone in the server can read
                let found = rpc
                    .search_guild_messages(context, guild_id, bot_id, true, search)
                    .await??;
                let now = globibot_core::serenity::all::Timestamp::now().unix_timestamp();
                let has_more = self.read(&found.messages, direction, now);
                self.check_pictures(http).await;
                tokio::time::sleep(BETWEEN_SEARCHES).await;
                if !has_more {
                    break;
                }
            }
        }
        Ok(())
    }

    /// Once for each emoji: some were deleted since they were posted
    // ponytail: the ones deleted later stay, their names are shown instead of a picture
    async fn check_pictures(&mut self, http: &reqwest::Client) {
        for (id, posted) in &mut self.emojis {
            if posted.exists.is_some() {
                continue;
            }
            let url = format!("https://cdn.discordapp.com/emojis/{id}.webp?size=48");
            match http.head(url).send().await {
                Ok(response) if response.status().is_success() => posted.exists = Some(true),
                Ok(response) if response.status() == reqwest::StatusCode::NOT_FOUND => {
                    posted.exists = Some(false);
                }
                // Asked again after the next search
                Ok(_) | Err(_) => return,
            }
        }
    }
}

/// What Discord allows, and what the website looks for between `:`
fn is_name(name: &str) -> bool {
    (2..=32).contains(&name.len())
        && name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    const DAY: i64 = 24 * 60 * 60;
    const NOW: i64 = 1_798_000_000;

    /// `at` is in days before now
    fn id_at(at: i64) -> u64 {
        ((NOW - at * DAY) * 1000 - 1_420_070_400_000).cast_unsigned() << 22
    }

    fn message(at: i64, content: &str, is_bot: bool) -> Message {
        serde_json::from_value(json!({
            "id": id_at(at).to_string(), "channel_id": "2", "content": content, "embeds": [],
            "attachments": [],
            "author": {
                "id": "3", "username": "zoe", "global_name": "Zoé", "discriminator": "0",
                "avatar": null, "bot": is_bot
            },
            "timestamp": "2026-12-01T12:00:00Z", "edited_timestamp": null, "tts": false,
            "mention_everyone": false, "mentions": [], "mention_roles": [], "pinned": false,
            "type": 0
        }))
        .unwrap()
    }

    fn uses(posted: &PostedEmojis) -> Vec<(u64, &str, u32)> {
        let uses = |(id, posted): (&EmojiId, &'_ Posted)| (id.get(), posted.uses);
        posted
            .emojis
            .iter()
            .map(|entry| (uses(entry).0, entry.1.name.as_str(), uses(entry).1))
            .collect()
    }

    #[test]
    fn each_message_counts_once_in_both_directions() {
        use Direction::{Newer, Older};
        let mut posted = PostedEmojis::default();
        assert_eq!(posted.search(Older).max_id, None);
        let first = [
            message(2, "<:cat:10> <:cat:10> hi", false),
            message(3, "<a:dance:11> <:no spaces:12> <:x:13>", false),
            message(4, "<:bot:14>", true),
        ];
        assert!(posted.read(&first, Older, NOW));
        assert_eq!(uses(&posted), [(10, "cat", 1), (11, "dance", 1)]);
        assert_eq!(posted.search(Older).max_id, Some(first[2].id));
        assert_eq!(posted.search(Newer).min_id, Some(first[0].id));

        // Renamed since, but the older name doesn't come back
        assert!(posted.read(&[message(1, "<:kitty:10>", false)], Newer, NOW));
        assert!(!posted.read(&[message(1, "<:kitty:10>", false)], Newer, NOW));
        assert!(posted.read(&[message(5, "<:cat:10>", false)], Older, NOW));
        assert_eq!(uses(&posted), [(10, "kitty", 3), (11, "dance", 1)]);

        // Until a year ago, or the first message
        assert!(!posted.read(&[message(400, "old", false)], Older, NOW));
        assert!(posted.has_all);
        let mut empty = PostedEmojis::default();
        assert!(!empty.read(&[], Older, NOW));
        assert!(empty.has_all);
    }

    #[test]
    fn ours_come_first_then_the_most_used() {
        let mut posted = PostedEmojis::default();
        let text = "<:yum:1> <:wave:2> <:gone:4> <:unchecked:5>";
        posted.read(&[message(2, text, false)], Direction::Older, NOW);
        posted.read(&[message(3, "<:wave:3>", false)], Direction::Older, NOW);
        posted.read(&[message(4, "<:wave:3>", false)], Direction::Older, NOW);
        for (id, exists) in [(1, true), (2, true), (3, true), (4, false)] {
            posted.emojis.get_mut(&EmojiId::new(id)).unwrap().exists = Some(exists);
        }
        let ours = Emojis::from([(
            "yum".to_string(),
            Emoji {
                id: EmojiId::new(9),
                is_animated: false,
                uses: None,
            },
        )]);
        let all = posted.with(&ours);
        let all = all
            .iter()
            .map(|(name, e)| (name.as_str(), e.id.get(), e.uses));
        assert_eq!(all.collect_vec(), [("wave", 3, Some(2)), ("yum", 9, None)]);
        // What's saved
        let saved = serde_json::to_string(&posted).unwrap();
        let saved: PostedEmojis = serde_json::from_str(&saved).unwrap();
        assert_eq!(uses(&saved), uses(&posted));
    }
}
