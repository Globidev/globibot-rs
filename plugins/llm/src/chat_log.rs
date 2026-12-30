//! What was said lately in the Movie House of the website, for who comes in later: by its visitors,
//! by its butler, and on Discord in the lounge's channel.

use std::{
    collections::VecDeque,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use globibot_core::{
    serenity::all::MessageId,
    storage::{self, DiscordProfile, StorageValue},
};
use serde::{Deserialize, Serialize};

use crate::museum::Emojis;

const MAX_LINES: usize = 200;
const KEEP_FOR: Duration = Duration::from_secs(7 * 24 * 60 * 60);

/// Instead of the text of a message that is only that
pub const PICTURE: &str = "[picture]";

/// Said by the butler
pub const RESTARTING: &str =
    "The house is getting an update: we restart in 10 seconds, and will be right back.";
pub const BACK: &str = "The update is done, we're back!";

pub const CHAT_LOG_KEY: &str = "latest";

/// The oldest first
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ChatLog(VecDeque<Line>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Line {
    /// In milliseconds since 1970. Later than the line before, even when the clock isn't: the
    /// website tells lines apart by it
    said_at: u64,
    /// Nobody for the butler
    member: Option<DiscordProfile>,
    text: String,
    /// The ones in the text that can be from other servers
    emojis: Emojis,
    /// When it's from Discord
    message_id: Option<MessageId>,
    /// How many it has, see [`chat_pictures`](crate::chat_pictures)
    #[serde(default)]
    pictures: usize,
    /// The name of who it answers, on Discord
    #[serde(default)]
    reply_to: Option<String>,
}

impl StorageValue for ChatLog {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_chat_log";
}

impl ChatLog {
    /// Returns when it was said, see [`Line::said_at`]
    pub fn add(
        &mut self,
        member: Option<DiscordProfile>,
        text: &str,
        emojis: &Emojis,
        message_id: Option<MessageId>,
        pictures: usize,
        reply_to: Option<&str>,
    ) -> u64 {
        let now = now_ms();
        let said_at = self.0.back().map_or(now, |last| now.max(last.said_at + 1));
        self.0.push_back(Line {
            said_at,
            member,
            text: text.to_string(),
            emojis: emojis.clone(),
            message_id,
            pictures,
            reply_to: reply_to.map(str::to_string),
        });
        if self.0.len() > MAX_LINES {
            self.0.pop_front();
        }
        self.forget_old(now);
        said_at
    }

    /// Whether it was there
    pub fn delete(&mut self, message_id: MessageId) -> bool {
        let count = self.0.len();
        self.0.retain(|line| line.message_id != Some(message_id));
        self.0.len() != count
    }

    pub fn has_pictures(&self, message_id: MessageId) -> bool {
        self.0.iter().any(|line| {
            // Older ones weren't counted
            line.message_id == Some(message_id) && (line.pictures > 0 || line.text == PICTURE)
        })
    }

    /// Whether the butler said so, and not yet that we're back
    pub fn is_restarting(&self) -> bool {
        let is_about_it =
            |line: &&Line| line.member.is_none() && (line.text == RESTARTING || line.text == BACK);
        let latest = self.0.iter().rev().find(is_about_it);
        latest.is_some_and(|line| line.text == RESTARTING)
    }

    pub fn lines(&mut self) -> &VecDeque<Line> {
        self.forget_old(now_ms());
        &self.0
    }

    fn forget_old(&mut self, now: u64) {
        let oldest = now.saturating_sub(KEEP_FOR.as_millis() as u64);
        self.0.retain(|line| line.said_at >= oldest);
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(log: &mut ChatLog) -> Vec<&str> {
        log.lines().iter().map(|line| line.text.as_str()).collect()
    }

    #[test]
    fn the_latest_lines_are_kept_each_with_its_own_time() {
        let mut log = ChatLog::default();
        for i in 0..MAX_LINES + 5 {
            log.add(None, &i.to_string(), &Emojis::new(), None, 0, None);
        }
        let lines = log.lines();
        assert_eq!(lines.len(), MAX_LINES);
        assert_eq!(lines[0].text, "5");
        assert!(lines.iter().is_sorted_by(|a, b| a.said_at < b.said_at));
    }

    #[test]
    fn old_and_deleted_lines_go() {
        let mut log = ChatLog::default();
        for (i, text) in ["old", "deleted", "kept"].iter().enumerate() {
            let message_id = MessageId::new(i as u64 + 1);
            log.add(None, text, &Emojis::new(), Some(message_id), i, Some("Bob"));
        }
        log.0[0].said_at -= KEEP_FOR.as_millis() as u64 + 1000;
        assert_eq!(texts(&mut log), ["deleted", "kept"]);
        assert!(log.delete(MessageId::new(2)));
        assert!(!log.delete(MessageId::new(2)));
        // Only of what's still there
        assert!(!log.has_pictures(MessageId::new(2)) && log.has_pictures(MessageId::new(3)));

        let saved = serde_json::to_string(&log).unwrap();
        let mut log: ChatLog = serde_json::from_str(&saved).unwrap();
        assert_eq!(texts(&mut log), ["kept"]);
        assert_eq!(log.0[0].reply_to.as_deref(), Some("Bob"));

        // Saved before pictures and replies were
        let old = r#"[{"said_at":1,"member":null,"text":"hi","emojis":{},"message_id":null}]"#;
        assert!(serde_json::from_str::<ChatLog>(old).is_ok());
    }
}
