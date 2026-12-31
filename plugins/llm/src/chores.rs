//! The chores of the Movie House, for a few chips: the dishes, the beds of others, and what the
//! pigeons leave on the terrace. They pile up by the clock. The website has the small game of each,
//! this decides what there is to do, and what it pays: at most [`CHIPS_PER_DAY`] a day.

use std::{
    collections::{BTreeMap, BTreeSet},
    time::{Duration, Instant},
};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use rand::seq::IteratorRandom;
use serde::{Deserialize, Serialize};

/// For one person, all chores together. Same on the website
pub const CHIPS_PER_DAY: u32 = 50;
/// In the sink. Same on the website
const MAX_PLATES: u8 = 12;
/// How many places pigeons have on the terrace. Same on the website
const DROPPING_SPOTS: u8 = 10;
const BEDS_PER_DAY: usize = 4;
/// In seconds
const PLATE_EVERY: u64 = 15 * 60;
const DROPPING_EVERY: u64 = 20 * 60;
/// Someone who doesn't finish leaves it to others
const GIVEN_UP_AFTER: Duration = Duration::from_secs(60);

pub const CHORES_KEY: &str = "latest";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Chore {
    Plate,
    /// By index in the website's list
    Dropping {
        spot: u8,
    },
    /// Of the bedroom with this number
    Bed {
        number: u16,
    },
}

impl Chore {
    /// Same on the website
    fn pay(self) -> u32 {
        match self {
            Chore::Plate => 3,
            Chore::Dropping { .. } => 5,
            Chore::Bed { .. } => 10,
        }
    }

    /// Nobody is that fast. A bit less than on the website
    // ponytail: pages aren't asked where they are, the most to win by lying is a day's 50 chips
    fn takes(self) -> Duration {
        Duration::from_millis(match self {
            Chore::Plate => 1_000,
            Chore::Dropping { .. } | Chore::Bed { .. } => 1_200,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Helper {
    member: DiscordProfile,
    /// Of today
    chips: u32,
    done: u32,
}

/// What's saved. Times are in seconds since 1970, days too, in UTC
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Saved {
    plates: u8,
    plated_at: u64,
    /// By index in the website's list
    droppings: BTreeSet<u8>,
    dropped_at: u64,
    /// By number of the bedroom
    beds: BTreeSet<u16>,
    day: u64,
    helpers: BTreeMap<UserId, Helper>,
}

impl StorageValue for Saved {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_chores";
}

#[derive(Debug, Clone, Default)]
pub struct Chores {
    pub saved: Saved,
    /// By visitor
    doing: BTreeMap<u64, (Chore, Instant)>,
}

#[derive(Debug, Serialize)]
struct Doing {
    id: u64,
    #[serde(flatten)]
    chore: Chore,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    plates: u8,
    droppings: &'a BTreeSet<u8>,
    beds: &'a BTreeSet<u16>,
    /// Nobody else can do these
    doing: Vec<Doing>,
    /// Today's, the best first
    helpers: Vec<&'a Helper>,
}

/// How many times something happened since `since`, which moves on by as much
fn due(since: &mut u64, now: u64, every: u64) -> u64 {
    let times = now.saturating_sub(*since) / every;
    *since += times * every;
    times
}

impl Chores {
    pub fn new(saved: Saved) -> Self {
        Self {
            saved,
            doing: BTreeMap::new(),
        }
    }

    pub fn view(&self) -> View<'_> {
        View {
            plates: self.saved.plates,
            droppings: &self.saved.droppings,
            beds: &self.saved.beds,
            doing: (self.doing.iter())
                .map(|(&id, &(chore, _))| Doing { id, chore })
                .collect(),
            helpers: (self.saved.helpers.values())
                .sorted_by_key(|helper| std::cmp::Reverse((helper.chips, helper.done)))
                .collect(),
        }
    }

    /// What piled up meanwhile. `rooms` are the claimed bedrooms. Returns whether anything changed
    pub fn pile_up(
        &mut self,
        rooms: impl Iterator<Item = u16>,
        (seconds, now): (u64, Instant),
    ) -> bool {
        let was_doing = self.doing.len();
        self.doing
            .retain(|_, (_, since)| now.saturating_duration_since(*since) < GIVEN_UP_AFTER);

        let Saved {
            plates,
            plated_at,
            droppings,
            dropped_at,
            beds,
            day,
            helpers,
        } = &mut self.saved;
        let before = (*plates, droppings.len(), beds.clone(), *day);
        let new_plates = due(plated_at, seconds, PLATE_EVERY);
        *plates = new_plates
            .saturating_add((*plates).into())
            .min(MAX_PLATES.into()) as u8;

        let new_droppings = due(dropped_at, seconds, DROPPING_EVERY);
        let new_droppings = new_droppings.min(DROPPING_SPOTS.into()) as usize;
        let clean = (0..DROPPING_SPOTS).filter(|spot| !droppings.contains(spot));
        let spots = clean.choose_multiple(&mut rand::rng(), new_droppings);
        droppings.extend(spots);

        let rooms: BTreeSet<u16> = rooms.collect();
        beds.retain(|number| rooms.contains(number));
        let today = seconds / (24 * 60 * 60);
        if *day != today {
            *day = today;
            helpers.clear();
            let made = rooms.into_iter().filter(|number| !beds.contains(number));
            let messy = made.choose_multiple(&mut rand::rng(), BEDS_PER_DAY);
            beds.extend(messy);
        }
        self.doing.len() != was_doing || before != (*plates, droppings.len(), beds.clone(), *day)
    }

    /// Someone ate from it
    pub fn add_plate(&mut self) -> bool {
        let has_room = self.saved.plates < MAX_PLATES;
        if has_room {
            self.saved.plates += 1;
        }
        has_room
    }

    /// Someone got up from it. Only for claimed bedrooms
    pub fn mess_up(&mut self, number: u16) -> bool {
        self.saved.beds.insert(number)
    }

    /// One at a time. Returns whether they can
    pub fn start(&mut self, id: u64, chore: Chore, now: Instant) -> bool {
        let others =
            |chore| (self.doing.iter()).filter(move |&(&by, &(c, _))| by != id && c == chore);
        let is_there = match chore {
            Chore::Plate => others(chore).count() < self.saved.plates.into(),
            Chore::Dropping { spot } => {
                self.saved.droppings.contains(&spot) && others(chore).next().is_none()
            }
            Chore::Bed { number } => {
                self.saved.beds.contains(&number) && others(chore).next().is_none()
            }
        };
        if is_there {
            self.doing.insert(id, (chore, now));
        }
        is_there
    }

    pub fn stop(&mut self, id: u64) -> bool {
        self.doing.remove(&id).is_some()
    }

    /// The one they started. Returns what it pays, or `None` when it isn't done. `is_own` is for
    /// one's own bed, which nobody pays for
    pub fn finish(
        &mut self,
        id: u64,
        member: &DiscordProfile,
        is_own: impl FnOnce(u16) -> bool,
        now: Instant,
    ) -> Option<(Chore, u32)> {
        let (chore, since) = self.doing.remove(&id)?;
        if now.saturating_duration_since(since) < chore.takes() {
            return None;
        }
        let was_there = match chore {
            Chore::Plate => {
                let left = self.saved.plates.checked_sub(1);
                self.saved.plates = left.unwrap_or(0);
                left.is_some()
            }
            Chore::Dropping { spot } => self.saved.droppings.remove(&spot),
            Chore::Bed { number } => self.saved.beds.remove(&number),
        };
        if !was_there {
            return None;
        }
        let is_paid = !matches!(chore, Chore::Bed { number } if is_own(number));
        let helper = (self.saved.helpers)
            .entry(member.user_id)
            .or_insert_with(|| Helper {
                member: member.clone(),
                chips: 0,
                done: 0,
            });
        let left = CHIPS_PER_DAY.saturating_sub(helper.chips);
        let chips = if is_paid { chore.pay().min(left) } else { 0 };
        helper.member = member.clone();
        helper.chips += chips;
        helper.done += 1;
        Some((chore, chips))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: u64 = 24 * 60 * 60;
    const START: u64 = 20_000 * DAY;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    #[test]
    fn piles_up_by_the_clock_within_limits() {
        let now = Instant::now();
        let mut chores = Chores::default();
        assert!(chores.pile_up(0..6, (START, now)));
        // Nobody was there for a while
        assert_eq!(chores.saved.plates, MAX_PLATES);
        assert_eq!(chores.saved.droppings.len(), DROPPING_SPOTS as usize);
        assert_eq!(chores.saved.beds.len(), BEDS_PER_DAY);
        assert!(!chores.pile_up(0..6, (START + 60, now)));
        assert!(!chores.add_plate());

        chores.saved.plates = 0;
        chores.saved.droppings.clear();
        chores.saved.beds.clear();
        assert!(chores.pile_up(0..6, (START + PLATE_EVERY, now)));
        assert_eq!((chores.saved.plates, chores.saved.droppings.len()), (1, 0));
        assert!(chores.pile_up(0..6, (START + DROPPING_EVERY, now)));
        assert_eq!((chores.saved.plates, chores.saved.droppings.len()), (1, 1));
        assert!(chores.saved.beds.is_empty(), "only once a day");
        chores.pile_up(0..2, (START + DAY, now));
        assert_eq!(chores.saved.beds, BTreeSet::from([0, 1]));
        // One was given up
        assert!(chores.pile_up(1..2, (START + DAY, now)));
        assert_eq!(chores.saved.beds, BTreeSet::from([1]));
    }

    #[test]
    fn pays_for_what_was_really_done_up_to_a_limit() {
        let mut now = Instant::now();
        let mut chores = Chores::default();
        chores.pile_up(0..4, (START, now));
        let (alice, bob) = (member(1), member(2));
        let nobody = |_| false;

        let bed = Chore::Bed { number: 2 };
        assert!(chores.start(1, bed, now));
        assert!(!chores.start(2, bed, now), "Alice is at it");
        assert_eq!(chores.finish(1, &alice, nobody, now), None, "too fast");
        assert!(chores.saved.beds.contains(&2));
        assert!(chores.start(1, bed, now));
        now += bed.takes();
        assert_eq!(chores.finish(1, &alice, nobody, now), Some((bed, 10)));
        assert_eq!(chores.finish(1, &alice, nobody, now), None, "only once");
        assert!(!chores.start(1, bed, now), "it's made");
        // One's own
        let own = Chore::Bed { number: 3 };
        assert!(chores.start(2, own, now));
        now += own.takes();
        assert_eq!(chores.finish(2, &bob, |n| n == 3, now), Some((own, 0)));

        let mut earned = 10;
        for spot in 0..DROPPING_SPOTS {
            let chore = Chore::Dropping { spot };
            assert!(chores.start(1, chore, now));
            now += chore.takes();
            earned += chores.finish(1, &alice, nobody, now).unwrap().1;
        }
        assert_eq!(earned, CHIPS_PER_DAY);
        assert_eq!(chores.view().helpers[0].done, 11);
        // Until tomorrow
        chores.pile_up(0..4, (START + DAY, now));
        assert!(chores.view().helpers.is_empty());
        assert!(chores.start(1, Chore::Plate, now));
        now += Chore::Plate.takes();
        assert_eq!(
            chores.finish(1, &alice, nobody, now),
            Some((Chore::Plate, 3))
        );
    }

    #[test]
    fn who_gives_up_leaves_it_to_others() {
        let now = Instant::now();
        let mut chores = Chores::default();
        chores.pile_up(0..0, (START, now));
        chores.saved.plates = 1;
        assert!(chores.start(1, Chore::Plate, now));
        assert!(!chores.start(2, Chore::Plate, now), "there's only one");
        assert!(chores.pile_up(0..0, (START, now + GIVEN_UP_AFTER)));
        assert!(chores.start(2, Chore::Plate, now));
        assert!(chores.stop(2) && !chores.stop(2));
        assert!(!chores.start(
            2,
            Chore::Dropping {
                spot: DROPPING_SPOTS
            },
            now
        ));
    }
}
