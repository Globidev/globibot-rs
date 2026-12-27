//! The rooms upstairs in the gaming house of the website. Everyone can claim one, and decorate it
//! for all to see.
//!
//! What can be picked is up to the website: here, it's only numbers.

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::{MessageId, UserId},
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

/// Same limit on the website
pub const MAX_BEDROOMS: u16 = 40;
/// Same limit on the website
const MAX_NAME_CHARS: usize = 20;
/// More than the website has
const MAX_CHOICES: usize = 32;
/// As many as there are walls for posters on the website
const MAX_PICTURES: usize = 3;

pub const BEDROOMS_KEY: &str = "latest";

// ponytail: people who left the server keep their room, free it in Redis if they run out
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Bedrooms(BTreeMap<u16, Bedroom>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Bedroom {
    pub member: DiscordProfile,
    /// In neon letters above the bed. Empty for none
    pub name: String,
    /// By index in the website's list of things to choose, the index of what's chosen
    pub choices: Vec<u8>,
    /// Posts of the Starboard, by index in the website's list of walls for posters
    #[serde(default)]
    pub pictures: Vec<Option<MessageId>>,
}

impl StorageValue for Bedrooms {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_bedrooms";
}

/// Methods that change something return the numbers of the changed rooms
impl Bedrooms {
    pub fn all(&self) -> &BTreeMap<u16, Bedroom> {
        &self.0
    }

    pub fn get(&self, number: u16) -> Option<&Bedroom> {
        self.0.get(&number)
    }

    fn number_of(&self, user_id: UserId) -> Option<u16> {
        self.0
            .iter()
            .find(|(_, bedroom)| bedroom.member.user_id == user_id)
            .map(|(number, _)| *number)
    }

    /// Everyone has one at most: they move there with everything they have in the other
    pub fn claim(&mut self, member: &DiscordProfile, number: u16) -> Vec<u16> {
        if number >= MAX_BEDROOMS || self.0.contains_key(&number) {
            return Vec::new();
        }
        let old_number = self.number_of(member.user_id);
        let bedroom = old_number
            .and_then(|old_number| self.0.remove(&old_number))
            .unwrap_or_else(|| Bedroom {
                member: member.clone(),
                name: String::new(),
                choices: Vec::new(),
                pictures: Vec::new(),
            });
        self.0.insert(number, bedroom);
        old_number.into_iter().chain([number]).collect()
    }

    pub fn give_up(&mut self, user_id: UserId) -> Vec<u16> {
        let number = self.number_of(user_id);
        if let Some(number) = number {
            self.0.remove(&number);
        }
        number.into_iter().collect()
    }

    pub fn decorate(
        &mut self,
        user_id: UserId,
        name: &str,
        choices: Vec<u8>,
        pictures: Vec<Option<MessageId>>,
    ) -> Vec<u16> {
        // One line, whatever was sent
        let name = name.split_whitespace().join(" ");
        if name.chars().count() > MAX_NAME_CHARS
            || choices.len() > MAX_CHOICES
            || pictures.len() > MAX_PICTURES
        {
            return Vec::new();
        }
        self.change(user_id, |bedroom| {
            bedroom.name = name;
            bedroom.choices = choices;
            bedroom.pictures = pictures;
        })
    }

    /// People change their name and avatar
    pub fn update_member(&mut self, member: &DiscordProfile) -> Vec<u16> {
        let is_same = |bedroom: &Bedroom| {
            bedroom.member.username == member.username
                && bedroom.member.avatar_url == member.avatar_url
        };
        let number = self.number_of(member.user_id);
        if number
            .and_then(|number| self.get(number))
            .is_none_or(is_same)
        {
            return Vec::new();
        }
        self.change(member.user_id, |bedroom| bedroom.member = member.clone())
    }

    fn change(&mut self, user_id: UserId, change: impl FnOnce(&mut Bedroom)) -> Vec<u16> {
        let number = self.number_of(user_id);
        if let Some(bedroom) = number.and_then(|number| self.0.get_mut(&number)) {
            change(bedroom);
        }
        number.into_iter().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NONE: [u16; 0] = [];

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    #[test]
    fn everyone_has_one_room_at_most_and_moves_with_their_things() {
        let mut bedrooms = Bedrooms::default();
        assert_eq!(bedrooms.claim(&member(1), 3), [3]);
        // Taken, or not there
        assert_eq!(bedrooms.claim(&member(2), 3), NONE);
        assert_eq!(bedrooms.claim(&member(2), MAX_BEDROOMS), NONE);
        assert_eq!(
            bedrooms.decorate(UserId::new(1), " My\n den ", vec![1, 2], vec![]),
            [3]
        );

        assert_eq!(bedrooms.claim(&member(1), 5), [3, 5]);
        assert!(bedrooms.get(3).is_none());
        let moved = bedrooms.get(5).unwrap();
        assert_eq!(
            (moved.name.as_str(), &*moved.choices),
            ("My den", &[1, 2][..])
        );

        assert_eq!(bedrooms.give_up(UserId::new(1)), [5]);
        assert_eq!(bedrooms.give_up(UserId::new(1)), NONE);
        assert!(bedrooms.all().is_empty());
    }

    #[test]
    fn only_owners_decorate_within_limits() {
        let mut bedrooms = Bedrooms::default();
        bedrooms.claim(&member(1), 0);
        let long = "é".repeat(MAX_NAME_CHARS + 1);
        assert_eq!(
            bedrooms.decorate(UserId::new(2), "mine", vec![], vec![]),
            NONE
        );
        assert_eq!(
            bedrooms.decorate(UserId::new(1), &long, vec![], vec![]),
            NONE
        );
        assert_eq!(
            bedrooms.decorate(UserId::new(1), "", vec![0; MAX_CHOICES + 1], vec![]),
            NONE
        );

        assert_eq!(bedrooms.update_member(&member(1)), NONE);
        let renamed = DiscordProfile {
            username: "New name".to_string(),
            ..member(1)
        };
        assert_eq!(bedrooms.update_member(&renamed), [0]);
        assert_eq!(bedrooms.get(0).unwrap().member.username, "New name");

        let too_many = vec![None; MAX_PICTURES + 1];
        assert_eq!(
            bedrooms.decorate(UserId::new(1), "", vec![], too_many),
            NONE
        );
        let pictures = vec![None, Some(MessageId::new(7))];
        bedrooms.decorate(UserId::new(1), "", vec![], pictures.clone());

        // As it's saved
        let json = serde_json::to_string(&bedrooms).unwrap();
        let loaded: Bedrooms = serde_json::from_str(&json).unwrap();
        assert_eq!(loaded.get(0).unwrap().member.username, "New name");
        assert_eq!(loaded.get(0).unwrap().pictures, pictures);
        // Before there were pictures
        let old = json.replace(r#","pictures":[null,"7"]"#, "");
        assert_ne!(old, json);
        assert!(serde_json::from_str::<Bedrooms>(&old).is_ok());
    }
}
