//! What people wear in the Movie House of the website, for everyone to see.
//!
//! What can be picked is up to the website: here, it's only numbers.

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::{MessageId, UserId},
    storage::{self, StorageValue},
};
use serde::{Deserialize, Serialize};

/// More than the website has
const MAX_CHOICES: usize = 32;
/// Same limits on the website
const MAX_EMOJIS: usize = 4;
/// Families and flags are made of several
const MAX_EMOJI_CHARS: usize = 16;

pub const OUTFITS_KEY: &str = "latest";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Outfit {
    /// By index in the website's list of things to choose, the index of what's chosen
    pub choices: Vec<u8>,
    /// Pinned on their chest
    emojis: Vec<String>,
    /// A post of the Starboard, printed on their clothes
    picture: Option<MessageId>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Outfits(BTreeMap<UserId, Outfit>);

impl StorageValue for Outfits {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_outfits";
}

impl Outfits {
    /// Whether it changed
    pub fn wear(&mut self, user_id: UserId, outfit: &Outfit) -> bool {
        let is_emoji = |text: &String| {
            !text.is_empty()
                && text.chars().count() <= MAX_EMOJI_CHARS
                && !text.chars().any(|c| c.is_whitespace() || c.is_control())
        };
        let is_valid = outfit.choices.len() <= MAX_CHOICES
            && outfit.emojis.len() <= MAX_EMOJIS
            && outfit.emojis.iter().all(is_emoji);
        if !is_valid || self.0.get(&user_id) == Some(outfit) {
            return false;
        }
        self.0.insert(user_id, outfit.clone());
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn people_wear_what_is_within_limits() {
        let mut outfits = Outfits::default();
        let outfit = |choices: usize, emojis: &[&str]| Outfit {
            choices: vec![1; choices],
            emojis: emojis.iter().map(ToString::to_string).collect(),
            picture: Some(MessageId::new(7)),
        };
        let mut wear = |outfit: &Outfit| outfits.wear(UserId::new(1), outfit);
        assert!(!wear(&outfit(MAX_CHOICES + 1, &[])));
        assert!(!wear(&outfit(2, &["🐈"; MAX_EMOJIS + 1])));
        assert!(!wear(&outfit(2, &[""])));
        assert!(!wear(&outfit(2, &["two words"])));
        assert!(!wear(&outfit(2, &[&"a".repeat(MAX_EMOJI_CHARS + 1)])));

        let worn = outfit(2, &["🐈", "👨‍👩‍👧‍👦", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"]);
        assert!(wear(&worn));
        // Nothing to tell anyone
        assert!(!wear(&worn));

        // As it's saved
        let json = serde_json::to_string(&outfits).unwrap();
        let loaded: Outfits = serde_json::from_str(&json).unwrap();
        assert_eq!(loaded.0[&UserId::new(1)], worn);
    }
}
