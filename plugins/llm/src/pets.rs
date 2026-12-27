//! The pets of the gaming house. They follow whoever petted them last for a bit: the website walks
//! them, this only knows who that is.

use std::{
    collections::BTreeMap,
    time::{Duration, Instant},
};

use serde::Serialize;

/// More than there are on the website
const MAX_PETS: u8 = 16;
/// Same on the website
const FOLLOW_FOR: Duration = Duration::from_secs(30);
/// Each of them
const PET_EVERY: Duration = Duration::from_secs(1);

// ponytail: not saved, they go home after a restart
/// By index in the website's list, with the connection of who petted them
#[derive(Debug, Default)]
pub struct Pets(BTreeMap<u8, (u64, Instant)>);

#[derive(Debug, Serialize)]
pub struct Follow {
    pet: u8,
    id: u64,
    for_ms: u64,
}

impl Pets {
    pub fn pet(&mut self, pet: u8, id: u64, now: Instant) -> bool {
        let is_ready = self
            .0
            .get(&pet)
            .is_none_or(|&(_, at)| now.saturating_duration_since(at) >= PET_EVERY);
        let is_petted = pet < MAX_PETS && is_ready;
        if is_petted {
            self.0.insert(pet, (id, now));
        }
        is_petted
    }

    pub fn view(&self, now: Instant) -> Vec<Follow> {
        self.0
            .iter()
            .map(|(&pet, &(id, at))| (pet, id, now.saturating_duration_since(at)))
            .filter(|&(_, _, since)| since < FOLLOW_FOR)
            .map(|(pet, id, since)| Follow {
                pet,
                id,
                for_ms: since.as_millis() as u64,
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_who_petted_it_last() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut pets = Pets::default();
        assert!(!pets.pet(MAX_PETS, 1, start));
        assert!(pets.pet(0, 1, start));
        assert!(!pets.pet(0, 2, at(500)));
        assert!(pets.pet(1, 2, at(500)));
        assert!(pets.pet(0, 2, at(1500)));
        let view = pets.view(at(30_600));
        assert_eq!(view.len(), 1);
        assert_eq!((view[0].pet, view[0].id, view[0].for_ms), (0, 2, 29_100));
    }
}
