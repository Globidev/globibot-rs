//! The rooms upstairs in the Movie House of the website. Everyone can claim one, and decorate it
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
/// Same limit on the website
const MAX_NOTE_CHARS: usize = 200;
/// The oldest go first
// ponytail: the whole room is sent to everyone after each change, notes included
const MAX_NOTES: usize = 24;
/// For nobody to fill a guestbook alone
const MAX_NOTES_EACH: usize = 3;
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
    /// The oldest first
    #[serde(default)]
    pub guestbook: Vec<Note>,
    /// The last note its owner has read, by id
    #[serde(default)]
    pub read_until: u32,
}

/// What a guest left, for everyone to read
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    /// Goes up from 1 in each room
    pub id: u32,
    pub by: DiscordProfile,
    /// Can be empty with a present
    pub text: String,
    /// By index in the website's list
    pub present: Option<u8>,
    /// In seconds since 1970
    pub at: u64,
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
                guestbook: Vec::new(),
                read_until: 0,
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

    /// `at` is in seconds since 1970
    pub fn write_note(
        &mut self,
        by: &DiscordProfile,
        number: u16,
        text: &str,
        present: Option<u8>,
        at: u64,
    ) -> Vec<u16> {
        // One line, whatever was sent
        let text = text.split_whitespace().join(" ");
        let is_valid =
            text.chars().count() <= MAX_NOTE_CHARS && (!text.is_empty() || present.is_some());
        let Some(bedroom) = self.0.get_mut(&number).filter(|_| is_valid) else {
            return Vec::new();
        };
        let guestbook = &mut bedroom.guestbook;
        let is_theirs = |note: &Note| note.by.user_id == by.user_id;
        // Also above what was read: the last note may have been taken back
        let last_id = guestbook.last().map_or(0, |note| note.id);
        let id = last_id.max(bedroom.read_until) + 1;
        if guestbook.iter().filter(|note| is_theirs(note)).count() >= MAX_NOTES_EACH
            && let Some(oldest) = guestbook.iter().position(is_theirs)
        {
            guestbook.remove(oldest);
        }
        if guestbook.len() >= MAX_NOTES {
            guestbook.remove(0);
        }
        guestbook.push(Note {
            id,
            by: by.clone(),
            text,
            present,
            at,
        });
        vec![number]
    }

    /// Tells the owner who made their bed. The latest time only, and never instead of another note
    pub fn note_made_bed(&mut self, by: &DiscordProfile, number: u16, at: u64) -> Vec<u16> {
        const MADE: &str = "Made your bed 🛏️";
        let Some(bedroom) = self.0.get_mut(&number) else {
            return Vec::new();
        };
        let guestbook = &mut bedroom.guestbook;
        let is_theirs = |note: &Note| note.by.user_id == by.user_id;
        guestbook.retain(|note| !is_theirs(note) || note.text != MADE || note.present.is_some());
        let theirs = guestbook.iter().filter(|note| is_theirs(note)).count();
        if theirs >= MAX_NOTES_EACH || guestbook.len() >= MAX_NOTES {
            return vec![number];
        }
        self.write_note(by, number, MADE, None, at)
    }

    /// Whoever wrote it can, and the owner of the room
    pub fn remove_note(&mut self, user_id: UserId, number: u16, id: u32) -> Vec<u16> {
        let Some(bedroom) = self.0.get_mut(&number) else {
            return Vec::new();
        };
        let is_owner = bedroom.member.user_id == user_id;
        let before = bedroom.guestbook.len();
        bedroom
            .guestbook
            .retain(|note| note.id != id || !(is_owner || note.by.user_id == user_id));
        if bedroom.guestbook.len() == before {
            return Vec::new();
        }
        vec![number]
    }

    /// Its owner has seen everything in it
    pub fn read_guestbook(&mut self, user_id: UserId) -> Vec<u16> {
        let has_news = |bedroom: &Bedroom| {
            let last = bedroom.guestbook.last();
            last.is_some_and(|note| note.id > bedroom.read_until)
        };
        let number = self.number_of(user_id);
        if !number
            .and_then(|number| self.get(number))
            .is_some_and(has_news)
        {
            return Vec::new();
        }
        self.change(user_id, |bedroom| {
            bedroom.read_until = bedroom.guestbook.last().map_or(0, |note| note.id);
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
        // Before there were pictures, and guestbooks
        let old = json.replace(
            r#","pictures":[null,"7"],"guestbook":[],"read_until":0"#,
            "",
        );
        assert_ne!(old, json);
        assert!(serde_json::from_str::<Bedrooms>(&old).is_ok());
    }

    #[test]
    fn who_makes_a_bed_says_so_without_taking_the_place_of_a_note() {
        let mut bedrooms = Bedrooms::default();
        bedrooms.claim(&member(1), 4);
        let guest = member(2);
        let texts = |bedrooms: &Bedrooms| {
            let guestbook = &bedrooms.get(4).unwrap().guestbook;
            guestbook.iter().map(|note| note.text.clone()).collect_vec()
        };
        assert_eq!(bedrooms.note_made_bed(&guest, 3, 0), [0u16; 0], "nobody's");
        bedrooms.write_note(&guest, 4, "a", None, 0);
        bedrooms.note_made_bed(&guest, 4, 1);
        bedrooms.note_made_bed(&guest, 4, 2);
        assert_eq!(texts(&bedrooms).len(), 2);
        assert_eq!(bedrooms.get(4).unwrap().guestbook[1].at, 2);
        bedrooms.write_note(&guest, 4, "b", None, 3);
        bedrooms.note_made_bed(&guest, 4, 4);
        bedrooms.remove_note(guest.user_id, 4, 4);
        bedrooms.write_note(&guest, 4, "c", None, 5);
        bedrooms.note_made_bed(&guest, 4, 6);
        assert_eq!(texts(&bedrooms), ["a", "b", "c"]);
    }

    #[test]
    fn guests_leave_notes_which_their_owner_reads() {
        let mut bedrooms = Bedrooms::default();
        bedrooms.claim(&member(1), 4);
        let ids = |bedrooms: &Bedrooms| {
            let guestbook = &bedrooms.get(4).unwrap().guestbook;
            guestbook.iter().map(|note| note.id).collect_vec()
        };
        let owner = UserId::new(1);

        // Nothing in it, too long, or nobody's room
        assert_eq!(bedrooms.write_note(&member(2), 4, " \n", None, 0), NONE);
        let long = "é".repeat(MAX_NOTE_CHARS + 1);
        assert_eq!(bedrooms.write_note(&member(2), 4, &long, None, 0), NONE);
        assert_eq!(bedrooms.write_note(&member(2), 5, "hi", None, 0), NONE);
        assert_eq!(bedrooms.read_guestbook(owner), NONE);

        assert_eq!(bedrooms.write_note(&member(2), 4, "", Some(3), 0), [4]);
        assert_eq!(
            bedrooms.write_note(&member(3), 4, "nice\nbed", None, 9),
            [4]
        );
        assert_eq!(bedrooms.get(4).unwrap().guestbook[1].text, "nice bed");
        assert_eq!(bedrooms.read_guestbook(UserId::new(2)), NONE);
        assert_eq!(bedrooms.read_guestbook(owner), [4]);
        assert_eq!(bedrooms.read_guestbook(owner), NONE);

        // Only by who wrote it, or the owner
        assert_eq!(bedrooms.remove_note(UserId::new(2), 4, 2), NONE);
        assert_eq!(bedrooms.remove_note(UserId::new(3), 4, 2), [4]);
        // Still new for the owner
        bedrooms.write_note(&member(3), 4, "again", None, 0);
        assert_eq!(ids(&bedrooms), [1, 3]);
        assert_eq!(bedrooms.read_guestbook(owner), [4]);
        assert_eq!(bedrooms.remove_note(owner, 4, 1), [4]);

        for _ in 0..MAX_NOTES_EACH {
            bedrooms.write_note(&member(3), 4, "me", None, 0);
        }
        assert_eq!(ids(&bedrooms), [4, 5, 6]);
        for id in 10..10 + MAX_NOTES as u64 {
            bedrooms.write_note(&member(id), 4, "hello", None, 0);
        }
        assert_eq!(ids(&bedrooms).len(), MAX_NOTES);
        assert_eq!(ids(&bedrooms)[0], 7);

        // They come along
        bedrooms.claim(&member(1), 0);
        assert_eq!(bedrooms.get(0).unwrap().guestbook.len(), MAX_NOTES);
    }
}
