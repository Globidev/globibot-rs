//! The best times on the parkour of the Arena in the Movie House. Climbing it is up to the website.
// ponytail: times are whatever the website says, like the scores of the arcade. It's among friends

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

/// Nobody is faster, by course: the practice one, and the tower. In the website's order, where a new
/// route takes a new place at the end, for its times not to be compared with the old ones
const LEAST_MS: [u32; 2] = [4_000, 15_000];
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
    /// They got up there once without going back to a ledge, maybe slower than that
    is_clean: bool,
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

    /// Returns whether it's better than what they had
    pub fn add(&mut self, member: &DiscordProfile, course: u8, ms: u32, is_clean: bool) -> bool {
        let Some(&least) = LEAST_MS.get(course as usize) else {
            return false;
        };
        if !(least..=MOST_MS).contains(&ms) {
            return false;
        }
        let climbs = self.0.entry(course).or_default();
        let before = climbs.get(&member.user_id);
        let climb = Climb {
            member: member.clone(),
            ms: before.map_or(ms, |before| before.ms.min(ms)),
            is_clean: is_clean || before.is_some_and(|before| before.is_clean),
        };
        let is_better =
            before.is_none_or(|before| climb.ms < before.ms || climb.is_clean != before.is_clean);
        if is_better {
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
        assert!(climbs.add(&member(1), 1, 90_000, false));
        assert!(!climbs.add(&member(1), 1, 95_000, false));
        assert!(climbs.add(&member(2), 1, 80_000, false));
        // Slower, but without going back: both are kept
        assert!(climbs.add(&member(1), 1, 99_000, true));
        assert!(climbs.add(&member(1), 1, 70_000, false));
        assert!(!climbs.add(&member(1), 1, 71_000, true));
        // Not possible, or not there
        assert!(!climbs.add(&member(1), 1, 1_000, true));
        assert!(!climbs.add(&member(1), 1, u32::MAX, true));
        assert!(!climbs.add(&member(1), 2, 90_000, true));

        // As it's saved
        let json = serde_json::to_string(&climbs).unwrap();
        let climbs: Climbs = serde_json::from_str(&json).unwrap();
        let view = climbs.view();
        let tower = view[1].iter().map(|climb| (climb.ms, climb.is_clean));
        assert_eq!(tower.collect_vec(), [(70_000, true), (80_000, false)]);
        assert!(view[0].is_empty());
    }
}
