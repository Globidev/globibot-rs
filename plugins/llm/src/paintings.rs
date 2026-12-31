//! The drawings of the easel, next to the whiteboard of the Movie House: everyone has their own,
//! which nobody else can change. The website picks which one is on the easel.

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use serde::{Deserialize, Serialize};

use crate::whiteboard::{Drawn, Line, View as Board, Whiteboard};

/// Same on the website
const MAX_PER_PERSON: usize = 5;
/// Of everyone, for what's saved not to get too big
const MAX_PAINTINGS: usize = 200;
/// Of each. The oldest strokes make space for new ones, like on the whiteboard
const MAX_POINTS: usize = 20_000;

pub const PAINTINGS_KEY: &str = "latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Painting {
    id: u32,
    artist: DiscordProfile,
    board: Whiteboard,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Paintings {
    /// The latest last
    paintings: Vec<Painting>,
    last_id: u32,
    /// By visitor, the one they're at
    #[serde(skip)]
    open: BTreeMap<u64, u32>,
}

impl StorageValue for Paintings {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_paintings";
}

#[derive(Debug, Serialize)]
struct Info<'a> {
    id: u32,
    artist: &'a DiscordProfile,
    is_empty: bool,
}

/// Without the strokes: pages ask for the ones they show
#[derive(Debug, Serialize)]
pub struct View<'a> {
    list: Vec<Info<'a>>,
    /// Being drawn
    open: Vec<u32>,
}

impl Paintings {
    pub fn view(&self) -> View<'_> {
        View {
            list: (self.paintings.iter())
                .map(|Painting { id, artist, board }| Info {
                    id: *id,
                    artist,
                    is_empty: board.is_empty(),
                })
                .collect(),
            open: self.open.values().copied().collect(),
        }
    }

    pub fn board(&self, id: u32) -> Option<Board<'_>> {
        let painting = self.paintings.iter().find(|painting| painting.id == id)?;
        Some(painting.board.view())
    }

    /// Only of who drew it
    fn own(&mut self, id: u32, user_id: UserId) -> Option<&mut Whiteboard> {
        (self.paintings.iter_mut())
            .find(|painting| painting.id == id && painting.artist.user_id == user_id)
            .map(|painting| &mut painting.board)
    }

    /// An empty one, unless they already have one. Returns whether there's a new one
    pub fn add(&mut self, member: &DiscordProfile) -> bool {
        let own = (self.paintings.iter())
            .filter(|painting| painting.artist.user_id == member.user_id)
            .collect::<Vec<_>>();
        if own.len() >= MAX_PER_PERSON
            || own.iter().any(|painting| painting.board.is_empty())
            || self.paintings.len() >= MAX_PAINTINGS
        {
            return false;
        }
        self.last_id += 1;
        self.paintings.push(Painting {
            id: self.last_id,
            artist: member.clone(),
            board: Whiteboard::default(),
        });
        true
    }

    pub fn remove(&mut self, id: u32, user_id: UserId) -> bool {
        let count = self.paintings.len();
        self.paintings
            .retain(|painting| painting.id != id || painting.artist.user_id != user_id);
        self.open
            .retain(|_, open| self.paintings.iter().any(|painting| painting.id == *open));
        self.paintings.len() != count
    }

    /// For others to see what they draw. `None` when they're done
    pub fn open(&mut self, visitor: u64, user_id: UserId, id: Option<u32>) -> bool {
        let id = id.filter(|id| self.own(*id, user_id).is_some());
        match id {
            Some(id) => self.open.insert(visitor, id) != Some(id),
            None => self.open.remove(&visitor).is_some(),
        }
    }

    /// Like on the whiteboard, with whether it's the first stroke on it
    pub fn draw(
        &mut self,
        visitor: u64,
        member: &DiscordProfile,
        id: u32,
        line: &Line,
    ) -> Option<(Drawn, Vec<u64>, bool)> {
        let board = self.own(id, member.user_id)?;
        let was_empty = board.is_empty();
        let (drawn, gone) = board.draw_up_to(MAX_POINTS, visitor, member, line)?;
        Some((drawn, gone, was_empty))
    }

    /// Returns their last stroke, and whether there's nothing left
    pub fn undo(&mut self, user_id: UserId, id: u32) -> Option<(u64, bool)> {
        let board = self.own(id, user_id)?;
        Some((board.undo(user_id)?, board.is_empty()))
    }

    /// All of it. Returns whether something changed
    pub fn wipe(&mut self, user_id: UserId, id: u32) -> bool {
        (self.own(id, user_id)).is_some_and(|board| board.wipe(None))
    }

    pub fn bring_back(&mut self, user_id: UserId, id: u32) -> bool {
        (self.own(id, user_id)).is_some_and(|board| board.bring_back())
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
    fn nobody_else_can_change_them() {
        let mut paintings = Paintings::default();
        let (alice, bob) = (member(1), member(2));
        let line = serde_json::from_str::<Line>(
            r#"{"is_new":true,"color":1,"width":5,"points":[1,2,3,4]}"#,
        )
        .unwrap();
        assert!(paintings.add(&alice));
        assert!(!paintings.add(&alice), "that one is still empty");
        assert!(paintings.draw(10, &bob, 1, &line).is_none());
        let (_, _, is_first) = paintings.draw(10, &alice, 1, &line).unwrap();
        assert!(is_first && !paintings.draw(10, &alice, 1, &line).unwrap().2);
        assert!(!paintings.wipe(bob.user_id, 1) && paintings.undo(bob.user_id, 1).is_none());
        assert!(!paintings.open(20, bob.user_id, Some(1)));
        assert!(paintings.open(10, alice.user_id, Some(1)));
        assert!(
            !paintings.open(10, alice.user_id, Some(1)),
            "nothing changed"
        );
        assert_eq!(paintings.view().open, [1]);
        assert_eq!(paintings.undo(alice.user_id, 1), Some((2, false)));
        assert_eq!(paintings.undo(alice.user_id, 1), Some((1, true)));
        assert!(paintings.draw(10, &alice, 1, &line).is_some());
        assert!(paintings.wipe(alice.user_id, 1) && !paintings.bring_back(bob.user_id, 1));
        assert!(paintings.bring_back(alice.user_id, 1));

        // Up to a few each
        for id in 2..=MAX_PER_PERSON as u32 {
            assert!(paintings.add(&alice));
            assert!(paintings.draw(10, &alice, id, &line).is_some());
        }
        assert!(!paintings.add(&alice) && paintings.add(&bob));
        assert!(!paintings.remove(1, bob.user_id));
        assert!(paintings.remove(1, alice.user_id));
        assert!(paintings.view().open.is_empty());
        // Who drew what is saved, who's drawing isn't
        paintings.open(10, alice.user_id, Some(3));
        let json = serde_json::to_string(&paintings).unwrap();
        let saved: Paintings = serde_json::from_str(&json).unwrap();
        assert_eq!(saved.view().list.len(), 5);
        assert!(saved.view().open.is_empty() && saved.board(3).is_some());
    }
}
