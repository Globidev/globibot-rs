//! The board of resolutions of the Movie House, next to the door of the terrace: one per person,
//! signed. Writing another one replaces it.

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use serde::{Deserialize, Serialize};

use crate::ideas::{cleaned, now};

/// Same on the website. Messages have to stay below `MAX_MESSAGE_BYTES`
const MAX_CHARS: usize = 140;
/// Everyone who connects gets all of them
const MAX_RESOLUTIONS: usize = 200;

pub const RESOLUTIONS_KEY: &str = "latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Resolution {
    member: DiscordProfile,
    text: String,
    /// In seconds since 1970
    written_at: u64,
}

/// The oldest first. A new text keeps the place of the one before it
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Resolutions(Vec<Resolution>);

impl StorageValue for Resolutions {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_resolutions";
}

impl Resolutions {
    pub fn all(&self) -> &[Resolution] {
        &self.0
    }

    /// `None` when nothing changed
    pub fn write(&mut self, member: &DiscordProfile, text: &str) -> Option<&Resolution> {
        let text = cleaned(text, MAX_CHARS).filter(|text| !text.is_empty())?;
        let is_theirs = |other: &Resolution| other.member.user_id == member.user_id;
        let place = self.0.iter().position(is_theirs);
        if place.map_or(self.0.len() >= MAX_RESOLUTIONS, |i| self.0[i].text == text) {
            return None;
        }
        let resolution = Resolution {
            member: member.clone(),
            text,
            written_at: now(),
        };
        let place = place.unwrap_or(self.0.len());
        if place == self.0.len() {
            self.0.push(resolution);
        } else {
            self.0[place] = resolution;
        }
        self.0.get(place)
    }

    /// Returns whether it was there
    pub fn remove(&mut self, of: UserId) -> bool {
        let before = self.0.len();
        self.0.retain(|resolution| resolution.member.user_id != of);
        self.0.len() != before
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    #[test]
    fn everyone_has_one_resolution() {
        let mut resolutions = Resolutions::default();
        let (alice, bob) = (member(1), member(2));
        assert!(resolutions.write(&alice, " \n ").is_none());
        let too_long = "é".repeat(MAX_CHARS + 1);
        assert!(resolutions.write(&alice, &too_long).is_none());
        assert!(resolutions.write(&alice, " Fewer\n doners ").is_some());
        assert!(resolutions.write(&bob, "More doners").is_some());
        assert!(resolutions.write(&alice, "Fewer doners").is_none());
        assert!(resolutions.write(&alice, "Fewer pigeons").is_some());

        let json = serde_json::to_string(&resolutions).unwrap();
        let mut resolutions: Resolutions = serde_json::from_str(&json).unwrap();
        let texts = |resolutions: &Resolutions| {
            let all = resolutions.all().iter();
            all.map(|it| it.text.clone()).collect::<Vec<_>>()
        };
        assert_eq!(texts(&resolutions), ["Fewer pigeons", "More doners"]);
        assert!(resolutions.remove(alice.user_id) && !resolutions.remove(alice.user_id));
        assert_eq!(texts(&resolutions), ["More doners"]);

        for id in 3..500 {
            resolutions.write(&member(id), "Join everything");
        }
        assert_eq!(resolutions.all().len(), MAX_RESOLUTIONS);
        // Who has one can still change it
        assert!(resolutions.write(&bob, "Even more doners").is_some());
    }
}
