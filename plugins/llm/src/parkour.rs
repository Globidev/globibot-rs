//! The best times on the parkour of the Arena in the Movie House. Climbing it is up to the website.
// ponytail: times are whatever the website says, like the scores of the arcade. It's among friends

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

/// Nobody is faster, by course: the practice one, the tower, and the tower without going back to a
/// ledge. In the website's order, where a new route takes a new place at the end, for its times not to
/// be compared with the old ones
const LEAST_MS: [u32; 3] = [4_000, 15_000, 15_000];
const TOWER: u8 = 1;
const NO_RESETS: u8 = 2;
const MOST_MS: u32 = 6 * 60 * 60 * 1000;
const SHOWN: usize = 20;

pub const PARKOUR_KEY: &str = "latest";

/// The best of everyone, by course
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Climbs(BTreeMap<u8, BTreeMap<UserId, Climb>>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Climb {
    member: DiscordProfile,
    ms: u32,
    /// How many times they went back to a ledge that time. Not known for the first ones
    #[serde(default)]
    resets: Option<u32>,
}

impl StorageValue for Climbs {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_parkour";
}

/// The fastest first, by course
pub type View<'a> = Vec<Vec<&'a Climb>>;

impl Climbs {
    pub fn view(&self) -> View<'_> {
        (0..LEAST_MS.len() as u8)
            .map(|course| {
                (self.0.get(&course).into_iter().flat_map(BTreeMap::values))
                    .sorted_by_key(|climb| climb.ms)
                    .take(SHOWN)
                    .collect()
            })
            .collect()
    }

    /// Returns whether it's better than what they had. The tower without going back counts twice
    pub fn add(&mut self, member: &DiscordProfile, course: u8, ms: u32, resets: u32) -> bool {
        // Not by itself
        if course >= NO_RESETS {
            return false;
        }
        let is_better = self.keep(member, course, ms, resets);
        let is_best_clean =
            course == TOWER && resets == 0 && self.keep(member, NO_RESETS, ms, resets);
        is_better || is_best_clean
    }

    fn keep(&mut self, member: &DiscordProfile, course: u8, ms: u32, resets: u32) -> bool {
        if !(LEAST_MS[course as usize]..=MOST_MS).contains(&ms) {
            return false;
        }
        let climbs = self.0.entry(course).or_default();
        let is_better = climbs
            .get(&member.user_id)
            .is_none_or(|before| ms < before.ms);
        if is_better {
            let climb = Climb {
                member: member.clone(),
                ms,
                resets: Some(resets),
            };
            climbs.insert(member.user_id, climb);
        }
        is_better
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
        let mut climbs = Climbs::default();
        assert!(climbs.add(&member(1), 1, 90_000, 4));
        assert!(!climbs.add(&member(1), 1, 95_000, 2));
        assert!(climbs.add(&member(2), 1, 80_000, 1));
        // Slower, but without going back: that's another list
        assert!(climbs.add(&member(1), 1, 99_000, 0));
        assert!(!climbs.add(&member(1), 1, 99_500, 0));
        assert!(climbs.add(&member(1), 1, 70_000, 3));
        // The practice course has no ledge to go back to
        assert!(climbs.add(&member(1), 0, 20_000, 0));
        // Not possible, or not there
        assert!(!climbs.add(&member(1), 1, 1_000, 0));
        assert!(!climbs.add(&member(1), 1, u32::MAX, 0));
        assert!(!climbs.add(&member(1), 2, 60_000, 0));
        assert!(!climbs.add(&member(1), 3, 60_000, 0));

        // As it's saved
        let json = serde_json::to_string(&climbs).unwrap();
        let climbs: Climbs = serde_json::from_str(&json).unwrap();
        let times = climbs
            .view()
            .into_iter()
            .map(|course| (course.iter().map(|climb| (climb.ms, climb.resets))).collect_vec());
        let expected = [
            vec![(20_000, Some(0))],
            vec![(70_000, Some(3)), (80_000, Some(1))],
            vec![(99_000, Some(0))],
        ];
        assert_eq!(times.collect_vec(), expected);
    }

    #[test]
    fn reads_the_first_ones() {
        let json = r#"{"1":{"1":{"member":{"user_id":"1","username":"Alice","avatar_url":null},"ms":90000,"is_clean":true}}}"#;
        let climbs: Climbs = serde_json::from_str(json).unwrap();
        assert_eq!(climbs.view()[1][0].resets, None);
        assert!(climbs.view()[2].is_empty());
    }
}
