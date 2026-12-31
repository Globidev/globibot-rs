//! The board of ideas of the Movie House: what people would like to have in it, who else wants it,
//! and what the admin says about it. Which ones are built is in the code of the website, by id, for
//! them to be shown as done once it's released: the page of the admin then tells it here.

use std::{
    collections::BTreeSet,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use serde::{Deserialize, Serialize};

/// Same on the website. Messages have to stay below `MAX_MESSAGE_BYTES`
const MAX_CHARS: usize = 200;
/// Without an answer yet, by the same person. Same on the website
const MAX_NEW_EACH: usize = 3;
/// Everyone who connects gets all of them
const MAX_IDEAS: usize = 100;
/// The ones that are done or declined, for people to have seen the answer
const KEEP_ANSWERED_FOR: Duration = Duration::from_secs(30 * 24 * 60 * 60);

pub const IDEAS_KEY: &str = "latest";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    New,
    Planned,
    Declined,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Idea {
    pub id: u32,
    member: DiscordProfile,
    text: String,
    /// Of others than its author
    votes: BTreeSet<UserId>,
    status: Status,
    /// What the admin has to say about it, or the version it came with once it's done. Can be empty
    note: String,
    /// When it got its status, in seconds since 1970
    since: u64,
}

impl Idea {
    fn is_gone(&self, now: u64) -> bool {
        let is_over = matches!(self.status, Status::Declined | Status::Done);
        is_over && now > self.since + KEEP_ANSWERED_FOR.as_secs()
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Ideas {
    /// The oldest first
    ideas: Vec<Idea>,
    /// Never used again: the website knows by it what's done
    last_id: u32,
}

impl StorageValue for Ideas {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_ideas";
}

/// In seconds since 1970
pub fn now() -> u64 {
    let since_1970 = SystemTime::now().duration_since(UNIX_EPOCH);
    since_1970.unwrap_or_default().as_secs()
}

/// On one line
pub fn cleaned(text: &str, max_chars: usize) -> Option<String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let is_text = text.chars().count() <= max_chars && !text.chars().any(char::is_control);
    is_text.then_some(text)
}

impl Ideas {
    pub fn all(&self, now: u64) -> Vec<&Idea> {
        let ideas = self.ideas.iter();
        ideas.filter(|idea| !idea.is_gone(now)).collect()
    }

    pub fn suggest(&mut self, member: &DiscordProfile, text: &str, now: u64) -> Option<&Idea> {
        let text = cleaned(text, MAX_CHARS).filter(|text| !text.is_empty())?;
        self.ideas.retain(|idea| !idea.is_gone(now));
        let is_waiting =
            |idea: &&Idea| idea.status == Status::New && idea.member.user_id == member.user_id;
        if self.ideas.len() >= MAX_IDEAS
            || self.ideas.iter().filter(is_waiting).count() >= MAX_NEW_EACH
        {
            return None;
        }
        self.last_id += 1;
        self.ideas.push(Idea {
            id: self.last_id,
            member: member.clone(),
            text,
            votes: BTreeSet::new(),
            status: Status::New,
            note: String::new(),
            since: now,
        });
        self.ideas.last()
    }

    /// Only their own, or any for the admin. Returns whether it was there
    pub fn remove(&mut self, by: UserId, is_admin: bool, id: u32) -> bool {
        let before = self.ideas.len();
        self.ideas
            .retain(|idea| idea.id != id || !(is_admin || idea.member.user_id == by));
        self.ideas.len() != before
    }

    /// `None` when nothing changed
    pub fn vote(&mut self, by: UserId, id: u32, is_wanted: bool) -> Option<&Idea> {
        let idea = self.ideas.iter_mut().find(|idea| idea.id == id)?;
        let is_open = matches!(idea.status, Status::New | Status::Planned);
        if !is_open || idea.member.user_id == by {
            return None;
        }
        let has_changed = if is_wanted {
            idea.votes.insert(by)
        } else {
            idea.votes.remove(&by)
        };
        has_changed.then_some(idea)
    }

    /// By the admin. `None` when nothing changed
    pub fn answer(&mut self, id: u32, status: Status, note: &str, now: u64) -> Option<&Idea> {
        let note = cleaned(note, MAX_CHARS)?;
        let idea = self.ideas.iter_mut().find(|idea| idea.id == id)?;
        if idea.status == status && idea.note == note {
            return None;
        }
        if idea.status != status {
            idea.since = now;
        }
        idea.status = status;
        idea.note = note;
        Some(idea)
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
    fn ideas_are_wanted_answered_then_gone() {
        let mut ideas = Ideas::default();
        let (alice, bob) = (member(1), member(2));
        assert!(ideas.suggest(&alice, " \n ", 0).is_none());
        let too_long = "é".repeat(MAX_CHARS + 1);
        assert!(ideas.suggest(&alice, &too_long, 0).is_none());
        let first = ideas.suggest(&alice, " A  bigger\npigeon ", 0).unwrap();
        assert_eq!((first.id, first.text.as_str()), (1, "A bigger pigeon"));
        for _ in 1..MAX_NEW_EACH {
            assert!(ideas.suggest(&alice, "More pigeons", 0).is_some());
        }
        assert!(ideas.suggest(&alice, "Even more", 0).is_none());

        // Once each, and not for our own
        assert!(ideas.vote(alice.user_id, 1, true).is_none());
        assert!(ideas.vote(bob.user_id, 1, true).is_some());
        assert!(ideas.vote(bob.user_id, 1, true).is_none());
        assert!(ideas.vote(bob.user_id, 1, false).is_some());

        // An answer makes space for another idea
        assert!(ideas.answer(1, Status::Done, "1.57.0", 100).is_some());
        assert!(ideas.answer(1, Status::Done, "1.57.0", 200).is_none());
        assert!(ideas.vote(bob.user_id, 1, true).is_none());
        assert_eq!(ideas.suggest(&alice, "A goose", 100).unwrap().id, 4);

        assert!(!ideas.remove(bob.user_id, false, 2));
        assert!(ideas.remove(bob.user_id, true, 2) && ideas.remove(alice.user_id, false, 3));
        let json = serde_json::to_string(&ideas).unwrap();
        let ideas: Ideas = serde_json::from_str(&json).unwrap();
        assert_eq!(ideas.all(100).len(), 2);
        let much_later = 101 + KEEP_ANSWERED_FOR.as_secs();
        assert_eq!(ideas.all(much_later).len(), 1);
    }
}
