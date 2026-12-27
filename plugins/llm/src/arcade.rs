//! The high scores of the arcade cabinets in the gaming house. The games run on the website.
// ponytail: scores are whatever the website says, anyone could make theirs up. It's among friends

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

/// More than there are cabinets on the website
const MAX_GAMES: u8 = 16;
/// Better than anyone gets
const MAX_SCORE: u32 = 99_999;
const SHOWN_SCORES: usize = 5;

pub const ARCADE_KEY: &str = "latest";

/// The best of everyone, by index in the website's list of games
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Arcade(BTreeMap<u8, BTreeMap<UserId, Score>>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Score {
    member: DiscordProfile,
    score: u32,
}

impl StorageValue for Arcade {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_arcade";
}

/// The best first, by game
pub type HighScores<'a> = BTreeMap<u8, Vec<&'a Score>>;

impl Arcade {
    pub fn high_scores(&self) -> HighScores<'_> {
        self.0
            .iter()
            .map(|(game, scores)| {
                let sorted = scores
                    .values()
                    .sorted_by_key(|score| std::cmp::Reverse(score.score))
                    .take(SHOWN_SCORES)
                    .collect();
                (*game, sorted)
            })
            .collect()
    }

    /// Returns whether it's their best
    pub fn add(&mut self, member: &DiscordProfile, game: u8, score: u32) -> bool {
        if game >= MAX_GAMES || score == 0 || score > MAX_SCORE {
            return false;
        }
        let scores = self.0.entry(game).or_default();
        let is_best = scores
            .get(&member.user_id)
            .is_none_or(|before| before.score < score);
        if is_best {
            let member = member.clone();
            scores.insert(member.user_id, Score { member, score });
        }
        is_best
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_best_of_everyone() {
        let member = |id: u64| DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        };
        let mut arcade = Arcade::default();
        assert!(arcade.add(&member(1), 0, 50));
        assert!(!arcade.add(&member(1), 0, 40));
        assert!(!arcade.add(&member(1), 0, 0) && !arcade.add(&member(1), 0, MAX_SCORE + 1));
        assert!(!arcade.add(&member(1), MAX_GAMES, 50));
        for id in 2..=7 {
            assert!(arcade.add(&member(id), 0, 50 + id as u32));
        }
        assert!(arcade.add(&member(1), 2, 7));

        // As it's saved
        let json = serde_json::to_string(&arcade).unwrap();
        let arcade: Arcade = serde_json::from_str(&json).unwrap();
        let high_scores = arcade.high_scores();
        let scores = |game: u8| high_scores[&game].iter().map(|s| s.score).collect_vec();
        assert_eq!(scores(0), [57, 56, 55, 54, 53]);
        assert_eq!(scores(2), [7]);
    }
}
