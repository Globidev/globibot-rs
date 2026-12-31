//! The chores of the Movie House, for a few chips: the dishes, the beds of others, what the pigeons
//! leave on the terrace, what floats in the pool, the walk of the dog, doners to bring to someone,
//! the pins of the bowling alley and what's lost. They pile up by the clock. The website has the small game of each,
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
/// Where things float in the pool. Same on the website
const RUBBISH_SPOTS: u8 = 8;
/// For the bossman's customers who can't come. Same on the website
const MAX_DONERS: u8 = 3;
/// What can be lost, and where it can be found. Same on the website
const LOST_ITEMS: u8 = 7;
const LOST_PLACES: u8 = 10;
/// In seconds
const PLATE_EVERY: u64 = 15 * 60;
const DROPPING_EVERY: u64 = 20 * 60;
const RUBBISH_EVERY: u64 = 20 * 60;
const DONER_EVERY: u64 = 10 * 60;
const WALK_EVERY: u64 = 60 * 60;
const PINS_EVERY: u64 = 60 * 60;
const LOST_EVERY: u64 = 30 * 60;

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
    /// By index in the website's list
    Rubbish {
        spot: u8,
    },
    /// Of the dog
    Walk,
    /// To a visitor, or to someone who lives there when it's `None`. The website picks who
    Doner {
        to: Option<u64>,
    },
    /// Of the bowling alley
    Pins,
    /// Back to where it belongs
    Lost,
}

impl Chore {
    /// Same on the website
    fn pay(self) -> u32 {
        match self {
            Chore::Plate | Chore::Dropping { .. } => 1,
            Chore::Rubbish { .. } => 2,
            Chore::Walk | Chore::Pins | Chore::Lost => 5,
            Chore::Doner { .. } => 7,
            Chore::Bed { .. } => 10,
        }
    }

    /// Whoever isn't done by then leaves it to others. A bit more than on the website
    fn given_up_after(self) -> Duration {
        Duration::from_secs(match self {
            Chore::Walk => 190,
            Chore::Lost | Chore::Bed { .. } => 250,
            _ => 60,
        })
    }

    /// There can be many of these, but one of any other
    fn is_same_as(self, other: Chore) -> bool {
        self == other || matches!((self, other), (Chore::Doner { .. }, Chore::Doner { .. }))
    }

    /// Nobody is that fast. A bit less than on the website. Much less for beds: older pages don't know
    /// that their sheets go through the laundry room
    // ponytail: pages aren't asked where they are, the most to win by lying is a day's 50 chips
    fn takes(self) -> Duration {
        Duration::from_millis(match self {
            Chore::Plate => 1_000,
            Chore::Dropping { .. } | Chore::Bed { .. } | Chore::Rubbish { .. } => 1_200,
            Chore::Doner { .. } | Chore::Lost | Chore::Pins => 2_500,
            Chore::Walk => 6_000,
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
struct LostItem {
    /// Both by index in the website's lists
    item: u8,
    place: u8,
}

/// What's saved. Times are in seconds since 1970, days too, in UTC
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Saved {
    plates: u8,
    plated_at: u64,
    /// By index in the website's list
    droppings: BTreeSet<u8>,
    dropped_at: u64,
    /// By number of the bedroom
    beds: BTreeSet<u16>,
    /// By index in the website's list
    rubbish: BTreeSet<u8>,
    littered_at: u64,
    doners: u8,
    grilled_at: u64,
    is_dog_bored: bool,
    walked_at: u64,
    has_pins: bool,
    pins_at: u64,
    lost: Option<LostItem>,
    lost_at: u64,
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
    rubbish: &'a BTreeSet<u8>,
    doners: u8,
    is_dog_bored: bool,
    has_pins: bool,
    lost: Option<LostItem>,
    /// Nobody else can do these
    doing: Vec<Doing>,
    /// Today's, the best first
    helpers: Vec<&'a Helper>,
}

/// In places by index, of which there are `count`, at random. Returns whether there are more
fn scatter(taken: &mut BTreeSet<u8>, count: u8, more: u64) -> bool {
    let free = (0..count).filter(|spot| !taken.contains(spot));
    let spots = free.choose_multiple(&mut rand::rng(), more.min(count.into()) as usize);
    let is_more = !spots.is_empty();
    taken.extend(spots);
    is_more
}

/// Same for what only has a number
fn add(count: &mut u8, max: u8, more: u64) -> bool {
    let before = *count;
    *count = more.saturating_add(before.into()).min(max.into()) as u8;
    *count != before
}

/// Whether there was one
fn take_one(count: &mut u8) -> bool {
    let left = count.checked_sub(1);
    *count = left.unwrap_or(0);
    left.is_some()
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
            rubbish: &self.saved.rubbish,
            doners: self.saved.doners,
            is_dog_bored: self.saved.is_dog_bored,
            has_pins: self.saved.has_pins,
            lost: self.saved.lost,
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
        self.doing.retain(|_, (chore, since)| {
            now.saturating_duration_since(*since) < chore.given_up_after()
        });
        let mut has_changed = self.doing.len() != was_doing;

        let saved = &mut self.saved;
        let new = due(&mut saved.plated_at, seconds, PLATE_EVERY);
        has_changed |= add(&mut saved.plates, MAX_PLATES, new);
        let new = due(&mut saved.grilled_at, seconds, DONER_EVERY);
        has_changed |= add(&mut saved.doners, MAX_DONERS, new);
        let new = due(&mut saved.dropped_at, seconds, DROPPING_EVERY);
        has_changed |= scatter(&mut saved.droppings, DROPPING_SPOTS, new);
        let new = due(&mut saved.littered_at, seconds, RUBBISH_EVERY);
        has_changed |= scatter(&mut saved.rubbish, RUBBISH_SPOTS, new);
        for (is_there, since, every) in [
            (&mut saved.is_dog_bored, &mut saved.walked_at, WALK_EVERY),
            (&mut saved.has_pins, &mut saved.pins_at, PINS_EVERY),
        ] {
            if due(since, seconds, every) > 0 && !*is_there {
                *is_there = true;
                has_changed = true;
            }
        }
        if due(&mut saved.lost_at, seconds, LOST_EVERY) > 0 && saved.lost.is_none() {
            saved.lost = Some(LostItem {
                item: rand::random_range(0..LOST_ITEMS),
                place: rand::random_range(0..LOST_PLACES),
            });
            has_changed = true;
        }

        let rooms: BTreeSet<u16> = rooms.collect();
        let beds = saved.beds.len();
        saved.beds.retain(|number| rooms.contains(number));
        has_changed |= saved.beds.len() != beds;
        let today = seconds / (24 * 60 * 60);
        if saved.day != today {
            saved.day = today;
            saved.helpers.clear();
            let made = (rooms.into_iter()).filter(|number| !saved.beds.contains(number));
            let messy = made.choose_multiple(&mut rand::rng(), BEDS_PER_DAY);
            saved.beds.extend(messy);
            has_changed = true;
        }
        has_changed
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
        let others = (self.doing.iter())
            .filter(|&(&by, &(other, _))| by != id && other.is_same_as(chore))
            .count();
        let count = match chore {
            Chore::Plate => self.saved.plates.into(),
            Chore::Doner { .. } => self.saved.doners.into(),
            Chore::Dropping { spot } => self.saved.droppings.contains(&spot).into(),
            Chore::Rubbish { spot } => self.saved.rubbish.contains(&spot).into(),
            Chore::Bed { number } => self.saved.beds.contains(&number).into(),
            Chore::Walk => self.saved.is_dog_bored.into(),
            Chore::Pins => self.saved.has_pins.into(),
            Chore::Lost => self.saved.lost.is_some().into(),
        };
        let is_there = others < count;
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
            Chore::Plate => take_one(&mut self.saved.plates),
            Chore::Doner { .. } => take_one(&mut self.saved.doners),
            Chore::Rubbish { spot } => self.saved.rubbish.remove(&spot),
            Chore::Walk => std::mem::take(&mut self.saved.is_dog_bored),
            Chore::Pins => std::mem::take(&mut self.saved.has_pins),
            Chore::Lost => self.saved.lost.take().is_some(),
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
        // Saved by the first version
        let saved = r#"{"plates":2,"plated_at":0,"droppings":[1],"dropped_at":0,"beds":[],"day":0,"helpers":{}}"#;
        chores.saved = serde_json::from_str(saved).unwrap();
        assert!(chores.pile_up(0..6, (START, now)));
        assert_eq!(chores.saved.rubbish.len(), RUBBISH_SPOTS as usize);
        assert_eq!(chores.saved.doners, MAX_DONERS);
        assert!(chores.saved.is_dog_bored && chores.saved.has_pins);
        let lost = chores.saved.lost.unwrap();
        assert!(lost.item < LOST_ITEMS && lost.place < LOST_PLACES);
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

        // Nearly all of them for today
        let mut earned = CHIPS_PER_DAY - 4;
        for helper in chores.saved.helpers.values_mut() {
            helper.chips = earned;
        }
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
            Some((Chore::Plate, 1))
        );
    }

    #[test]
    fn errands_take_longer_and_there_can_be_several_doners() {
        let now = Instant::now();
        let mut chores = Chores::default();
        chores.pile_up(0..0, (START, now));
        let nobody = |_| false;
        // Whoever they're for
        for (id, to) in [(1, Some(9)), (2, None), (3, Some(9))] {
            assert!(chores.start(id, Chore::Doner { to }, now));
        }
        assert!(!chores.start(4, Chore::Doner { to: Some(1) }, now));
        assert!(chores.start(4, Chore::Walk, now) && !chores.start(5, Chore::Walk, now));
        assert!(chores.start(5, Chore::Lost, now) && chores.start(6, Chore::Pins, now));
        let later = now + Duration::from_secs(100);
        assert!(chores.pile_up(0..0, (START, later)));
        assert_eq!(chores.doing.keys().copied().collect_vec(), [4, 5]);
        for (id, chore) in [(4, Chore::Walk), (5, Chore::Lost)] {
            assert_eq!(
                chores.finish(id, &member(id), nobody, later),
                Some((chore, 5))
            );
            assert!(!chores.start(id, chore, later), "it's done");
        }
        assert!(chores.start(1, Chore::Doner { to: None }, later));
        let later = later + Duration::from_secs(5);
        let done = chores.finish(1, &member(1), nobody, later);
        assert_eq!(done, Some((Chore::Doner { to: None }, 7)));
        assert_eq!(chores.saved.doners, MAX_DONERS - 1);
        // The dog wants to go out again, an hour later
        assert!(chores.pile_up(0..0, (START + WALK_EVERY, later)));
        assert!(chores.start(4, Chore::Walk, later));
    }

    #[test]
    fn who_gives_up_leaves_it_to_others() {
        let now = Instant::now();
        let mut chores = Chores::default();
        chores.pile_up(0..0, (START, now));
        chores.saved.plates = 1;
        assert!(chores.start(1, Chore::Plate, now));
        assert!(!chores.start(2, Chore::Plate, now), "there's only one");
        assert!(chores.pile_up(0..0, (START, now + Chore::Plate.given_up_after())));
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
