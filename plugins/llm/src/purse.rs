//! The chips of the house, free ones every day, and what people do with them in its mall: a shop, a
//! machine with capsules, and a bank. The casino uses them too. They can't be bought with money,
//! nor given to anyone.
//!
//! The website has what things look like, by the same keys and indexes (`shop.ts`).

use std::collections::{BTreeMap, BTreeSet};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use rand::seq::IndexedRandom;
use serde::{Deserialize, Serialize};

use crate::outfits::Outfit;

/// For whoever comes to play or to shop, once a day
const CHIPS_PER_DAY: u32 = 100;
/// Out of these, for the bank, while they owe something
const PAID_BACK_PER_DAY: u32 = CHIPS_PER_DAY / 2;
/// At once, and only one loan at a time
const MAX_LOAN: u32 = 500;
/// In percents, a day
const INTEREST: u32 = 2;
const MAX_INTEREST_PER_DAY: u32 = 10;
/// For who comes back much later
const MAX_INTEREST_DAYS: u64 = 365;

const CAPSULE_PRICE: u32 = 25;
/// How often each comes, out of 100: common ones, rare ones, very rare ones
const CAPSULES: [u32; 12] = [13, 13, 13, 13, 13, 13, 5, 5, 5, 5, 1, 1];

/// Same key as when only the casino had chips
pub const PURSES_KEY: &str = "latest";

/// What people can only pick once they own it. Same indexes on the website
enum Unlocks {
    /// Which choice of an outfit, and which option of it
    Outfit(usize, u8),
    /// A bit of the ones in poses
    Accessory(u32),
    /// Any of these choices of a bedroom, and which option of them
    Bedroom(&'static [usize], u8),
}
use Unlocks::{Accessory, Bedroom, Outfit as Wear};

/// The choices of a bedroom that are places against a wall
const WALLS: &[usize] = &[6, 7, 8, 9];

const ITEMS: [(&str, u32, Unlocks); 43] = [
    ("kimono", 500, Wear(2, 6)),
    ("golden_kimono", 3000, Wear(2, 7)),
    ("judo_gi", 350, Wear(2, 8)),
    ("happi_coat", 350, Wear(4, 7)),
    ("sukajan", 800, Wear(4, 8)),
    ("tuxedo", 700, Wear(4, 9)),
    ("space_suit", 1500, Wear(4, 10)),
    ("hakama", 350, Wear(6, 6)),
    ("leather_trousers", 300, Wear(6, 7)),
    ("geta", 300, Wear(8, 6)),
    ("light_sneakers", 500, Wear(8, 7)),
    ("golden_sneakers", 1200, Wear(8, 8)),
    ("straw_hat", 150, Accessory(22)),
    ("folding_fan", 150, Accessory(23)),
    ("paper_umbrella", 250, Accessory(24)),
    ("fox_mask", 300, Accessory(25)),
    ("cat_backpack", 300, Accessory(26)),
    ("halo", 2000, Accessory(27)),
    ("tatami", 300, Bedroom(&[1], 4)),
    ("futon", 250, Bedroom(&[3], 5)),
    ("capsule_bed", 900, Bedroom(&[3], 6)),
    ("kotatsu", 400, Bedroom(WALLS, 15)),
    ("zen_garden", 350, Bedroom(WALLS, 16)),
    ("vending_machine", 600, Bedroom(WALLS, 17)),
    ("samurai_armor", 1500, Bedroom(WALLS, 18)),
    ("case_sakura", 200, Wear(11, 5)),
    ("case_wave", 250, Wear(11, 6)),
    ("case_doner", 250, Wear(11, 7)),
    ("case_pigeon", 300, Wear(11, 8)),
    ("case_arcade", 350, Wear(11, 9)),
    ("case_transparent", 400, Wear(11, 10)),
    ("case_neon", 700, Wear(11, 11)),
    ("case_gold", 2500, Wear(11, 12)),
    ("evening_gown", 900, Wear(13, 6)),
    ("gothic_dress", 700, Wear(13, 7)),
    ("tulle_skirt", 400, Wear(6, 11)),
    ("fur_coat", 700, Wear(4, 12)),
    ("flower_crown", 200, Wear(15, 2)),
    ("tiara", 1200, Wear(15, 3)),
    ("quilted_bag", 500, Wear(19, 2)),
    ("mermaid_waves", 600, Wear(12, 9)),
    ("canopy_bed", 800, Bedroom(&[3], 7)),
    ("dollhouse", 450, Bedroom(WALLS, 23)),
];

/// Not sold: only for who finds enough of the [`secrets`](crate::secrets)
const REWARDS: [(&str, Unlocks); 2] =
    [("case_secret", Wear(11, 13)), ("secret_hat", Accessory(29))];

/// All that people have to own first
fn locks() -> impl Iterator<Item = (&'static str, &'static Unlocks)> {
    let sold = ITEMS.iter().map(|(key, _, unlocks)| (*key, unlocks));
    sold.chain(REWARDS.iter().map(|(key, unlocks)| (*key, unlocks)))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Purse {
    member: DiscordProfile,
    chips: u32,
    /// They got the ones of that day, since 1970 in UTC
    day: u64,
    /// By key in [`ITEMS`] or [`REWARDS`], or once there
    #[serde(default)]
    owned: BTreeSet<String>,
    /// How many of each, by index in [`CAPSULES`]
    #[serde(default)]
    capsules: BTreeMap<u8, u32>,
    #[serde(default)]
    savings: u32,
    /// They have the interest until that day
    #[serde(default)]
    savings_day: u64,
    /// To the bank, with its fee. It never grows
    #[serde(default)]
    owed: u32,
    /// They're fine with being on the poster of the bank
    #[serde(default)]
    is_wanted: bool,
}

impl Purse {
    fn new(member: &DiscordProfile) -> Self {
        Self {
            member: member.clone(),
            chips: 0,
            day: 0,
            owned: BTreeSet::new(),
            capsules: BTreeMap::new(),
            savings: 0,
            savings_day: 0,
            owed: 0,
            is_wanted: false,
        }
    }

    /// Has to come before any change to `savings` or `owed`: it's about the days until now. None
    /// while they owe something, or saving what's borrowed would pay
    fn add_interest(&mut self, day: u64) {
        let days = day.saturating_sub(self.savings_day).min(MAX_INTEREST_DAYS);
        if self.owed == 0 {
            for _ in 0..days {
                let interest = u64::from(self.savings) * u64::from(INTEREST) / 100;
                let interest = interest.min(u64::from(MAX_INTEREST_PER_DAY)) as u32;
                self.savings = self.savings.saturating_add(interest);
            }
        }
        self.savings_day = self.savings_day.max(day);
    }

    /// Without what's borrowed
    fn worth(&self) -> u32 {
        self.chips
            .saturating_add(self.savings)
            .saturating_sub(self.owed)
    }
}

/// What's saved
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Purses {
    purses: BTreeMap<UserId, Purse>,
    /// Whose purse did since the last [`Self::changes`]
    #[serde(skip)]
    changed: BTreeSet<UserId>,
    /// Who was on the poster then
    #[serde(skip)]
    was_wanted: Option<(UserId, u32)>,
}

impl StorageValue for Purses {
    type Format = storage::JsonFormat;

    /// From when only the casino had chips
    const REDIS_NS: &'static str = "llm_casino";
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Action {
    /// For the chips of the day
    Enter,
    Buy {
        item: String,
    },
    DrawCapsule,
    Borrow {
        chips: u32,
    },
    Repay {
        chips: u32,
    },
    Deposit {
        chips: u32,
    },
    Withdraw {
        chips: u32,
    },
    /// Whether they can be on the poster of the bank
    ShowWanted {
        is_shown: bool,
    },
}

/// What everyone is told about
#[derive(Debug, PartialEq)]
pub enum Done {
    Bought(&'static str),
    Drawn {
        capsule: u8,
        is_new: bool,
    },
    /// Only for them
    Quietly,
}

/// Only for its owner
#[derive(Debug, Default, Serialize)]
pub struct Wallet<'a> {
    chips: u32,
    owned: Vec<&'a str>,
    savings: u32,
    owed: u32,
    is_wanted: bool,
}

#[derive(Debug, Serialize)]
pub struct Wanted<'a> {
    member: &'a DiscordProfile,
    owed: u32,
}

/// For everyone
#[derive(Debug, Serialize)]
pub struct View<'a> {
    prices: BTreeMap<&'static str, u32>,
    capsule_price: u32,
    max_loan: u32,
    capsules: BTreeMap<UserId, &'a BTreeMap<u8, u32>>,
    wanted: Option<Wanted<'a>>,
}

impl Purses {
    /// With the chips of the day. The first half of them pays back what they owe
    pub fn open(&mut self, member: &DiscordProfile, day: u64) {
        let purse = self
            .purses
            .entry(member.user_id)
            .or_insert_with(|| Purse::new(member));
        purse.member = member.clone();
        if purse.day != day {
            purse.day = day;
            purse.add_interest(day);
            let paid_back = purse.owed.min(PAID_BACK_PER_DAY);
            purse.owed -= paid_back;
            purse.chips = purse.chips.saturating_add(CHIPS_PER_DAY - paid_back);
            self.changed.insert(member.user_id);
        }
    }

    /// Whether they had enough
    pub fn take(&mut self, user_id: UserId, chips: u32) -> bool {
        let purse = self.purses.get_mut(&user_id);
        let left = purse.and_then(|p| Some((p.chips.checked_sub(chips)?, p)));
        let is_taken = left.map(|(left, purse)| purse.chips = left).is_some();
        if is_taken {
            self.changed.insert(user_id);
        }
        is_taken
    }

    pub fn give(&mut self, user_id: UserId, chips: u32) {
        if let Some(purse) = self.purses.get_mut(&user_id).filter(|_| chips > 0) {
            purse.chips = purse.chips.saturating_add(chips);
            self.changed.insert(user_id);
        }
    }

    /// One of [`REWARDS`], by key
    pub fn reward(&mut self, user_id: UserId, key: &str) {
        if let Some(purse) = self.purses.get_mut(&user_id)
            && purse.owned.insert(key.to_string())
        {
            self.changed.insert(user_id);
        }
    }

    pub fn chips(&self, user_id: UserId) -> Option<u32> {
        self.purses.get(&user_id).map(|purse| purse.chips)
    }

    /// The best first
    pub fn richest(&self, count: usize) -> Vec<(&DiscordProfile, u32)> {
        self.purses
            .values()
            .map(|purse| (&purse.member, purse.worth()))
            .sorted_by_key(|(_, chips)| std::cmp::Reverse(*chips))
            .take(count)
            .collect()
    }

    /// Whose purse changed since the last time, and whether the poster did
    pub fn changes(&mut self) -> (BTreeSet<UserId>, bool) {
        let wanted = self.wanted().map(|w| (w.member.user_id, w.owed));
        let has_poster_changed = wanted != self.was_wanted;
        self.was_wanted = wanted;
        (std::mem::take(&mut self.changed), has_poster_changed)
    }

    /// The one who owes the most, of those who agreed
    pub fn wanted(&self) -> Option<Wanted<'_>> {
        self.purses
            .values()
            .filter(|purse| purse.is_wanted && purse.owed > 0)
            .max_by_key(|purse| purse.owed)
            .map(|Purse { member, owed, .. }| Wanted {
                member,
                owed: *owed,
            })
    }

    pub fn view(&self) -> View<'_> {
        View {
            prices: ITEMS.iter().map(|(key, price, _)| (*key, *price)).collect(),
            capsule_price: CAPSULE_PRICE,
            max_loan: MAX_LOAN,
            capsules: self
                .purses
                .iter()
                .filter(|(_, purse)| !purse.capsules.is_empty())
                .map(|(user_id, purse)| (*user_id, &purse.capsules))
                .collect(),
            wanted: self.wanted(),
        }
    }

    pub fn capsules(&self, user_id: UserId) -> Option<&BTreeMap<u8, u32>> {
        self.purses.get(&user_id).map(|purse| &purse.capsules)
    }

    /// Empty for who never came
    pub fn wallet(&self, user_id: UserId) -> Wallet<'_> {
        let Some(purse) = self.purses.get(&user_id) else {
            return Wallet::default();
        };
        Wallet {
            chips: purse.chips,
            owned: purse.owned.iter().map(String::as_str).collect(),
            savings: purse.savings,
            owed: purse.owed,
            is_wanted: purse.is_wanted,
        }
    }

    fn owns(&self, user_id: UserId, key: &str) -> bool {
        let purse = self.purses.get(&user_id);
        purse.is_some_and(|purse| purse.owned.contains(key))
    }

    /// Whether none of these is something they'd have to buy first
    pub fn can_wear(&self, user_id: UserId, outfit: &Outfit) -> bool {
        locks().all(|(key, unlocks)| match unlocks {
            Wear(choice, option) => {
                outfit.choices.get(*choice) != Some(option) || self.owns(user_id, key)
            }
            _ => true,
        })
    }

    /// Same for the choices of their bedroom
    pub fn can_decorate(&self, user_id: UserId, choices: &[u8]) -> bool {
        locks().all(|(key, unlocks)| match unlocks {
            Bedroom(places, option) => {
                let is_picked = |place: &usize| choices.get(*place) == Some(option);
                !places.iter().any(is_picked) || self.owns(user_id, key)
            }
            _ => true,
        })
    }

    /// Without the ones they'd have to buy first
    pub fn allowed_accessories(&self, user_id: UserId, accessories: u32) -> u32 {
        locks()
            .filter_map(|(key, unlocks)| match unlocks {
                Accessory(bit) if !self.owns(user_id, key) => Some(1 << bit),
                _ => None,
            })
            .fold(accessories, |allowed, bit: u32| allowed & !bit)
    }

    /// `None` when they can't do that
    pub fn act(&mut self, member: &DiscordProfile, action: Action, day: u64) -> Option<Done> {
        let user_id = member.user_id;
        match action {
            Action::Enter => self.open(member, day),
            Action::Buy { item } => {
                let (key, price, _) = ITEMS.iter().find(|(key, ..)| *key == item)?;
                if self.owns(user_id, key) || !self.take(user_id, *price) {
                    return None;
                }
                self.purses.get_mut(&user_id)?.owned.insert(item);
                return Some(Done::Bought(key));
            }
            Action::DrawCapsule => {
                if !self.take(user_id, CAPSULE_PRICE) {
                    return None;
                }
                let capsule = draw_capsule();
                let count = self
                    .purses
                    .get_mut(&user_id)?
                    .capsules
                    .entry(capsule)
                    .or_default();
                *count = count.saturating_add(1);
                return Some(Done::Drawn {
                    capsule,
                    is_new: *count == 1,
                });
            }
            Action::ShowWanted { is_shown } => {
                self.purses.get_mut(&user_id)?.is_wanted = is_shown;
            }
            Action::Borrow { .. }
            | Action::Repay { .. }
            | Action::Deposit { .. }
            | Action::Withdraw { .. } => self.bank(user_id, &action, day)?,
        }
        if !matches!(action, Action::Enter) {
            self.changed.insert(user_id);
        }
        Some(Done::Quietly)
    }

    fn bank(&mut self, user_id: UserId, action: &Action, day: u64) -> Option<()> {
        let purse = self.purses.get_mut(&user_id)?;
        purse.add_interest(day);
        // All or nothing: what's worked out first can't be done when it's `None`
        match *action {
            Action::Borrow { chips } if purse.owed == 0 && (1..=MAX_LOAN).contains(&chips) => {
                purse.chips = purse.chips.checked_add(chips)?;
                purse.owed = (chips * 11).div_ceil(10);
            }
            Action::Repay { chips } if chips > 0 => {
                let owed = purse.owed.checked_sub(chips)?;
                purse.chips = purse.chips.checked_sub(chips)?;
                purse.owed = owed;
            }
            Action::Deposit { chips } if chips > 0 => {
                let savings = purse.savings.checked_add(chips)?;
                purse.chips = purse.chips.checked_sub(chips)?;
                purse.savings = savings;
            }
            Action::Withdraw { chips } if chips > 0 => {
                let savings = purse.savings.checked_sub(chips)?;
                purse.chips = purse.chips.checked_add(chips)?;
                purse.savings = savings;
            }
            _ => return None,
        }
        Some(())
    }
}

fn draw_capsule() -> u8 {
    let capsules = (0u8..).zip(CAPSULES).collect_vec();
    let drawn = capsules.choose_weighted(&mut rand::rng(), |(_, weight)| *weight);
    drawn.map_or(0, |(capsule, _)| *capsule)
}

#[cfg(test)]
mod tests {
    use super::*;

    const USER: UserId = UserId::new(1);

    fn member() -> DiscordProfile {
        DiscordProfile {
            user_id: USER,
            username: "Alice".to_string(),
            avatar_url: None,
        }
    }

    fn with_chips(chips: u32) -> Purses {
        let mut purses = Purses::default();
        purses.open(&member(), 1);
        purses.purses.get_mut(&USER).unwrap().chips = chips;
        purses
    }

    /// Whether they could
    fn act(purses: &mut Purses, action: Action, day: u64) -> bool {
        purses.act(&member(), action, day).is_some()
    }
    /// Chips, savings and what's owed
    fn amounts(purses: &Purses) -> [u32; 3] {
        let purse = &purses.purses[&USER];
        [purse.chips, purse.savings, purse.owed]
    }

    #[test]
    fn everything_is_sold_once() {
        assert!(locks().map(|(key, _)| key).all_unique());
        let options = locks().flat_map(|(_, unlocks)| match unlocks {
            Wear(choice, option) => vec![(0, *choice, u32::from(*option))],
            Accessory(bit) => vec![(1, 0, *bit)],
            Bedroom(places, option) => places
                .iter()
                .map(|place| (2, *place, u32::from(*option)))
                .collect(),
        });
        assert!(options.into_iter().all_unique());
        assert_eq!(CAPSULES.iter().sum::<u32>(), 100);
    }

    #[test]
    fn what_is_sold_has_to_be_bought_first() {
        let mut purses = with_chips(1000);
        let outfit = |choices: &[u8]| {
            let mut outfit = Outfit::default();
            outfit.choices = choices.to_vec();
            outfit
        };
        let kimono = outfit(&[0, 0, 6]);
        // 200 isn't sold: it's allowed like before
        assert!(purses.can_wear(USER, &outfit(&[6, 6, 5, 6, 200])));
        assert!(!purses.can_wear(USER, &kimono));
        assert!(!purses.can_wear(UserId::new(2), &kimono));
        let phone_case = |option| outfit(&[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, option]);
        assert!(purses.can_wear(USER, &phone_case(4)));
        assert!(!purses.can_wear(USER, &phone_case(5)));
        let buy = |item: &str| Action::Buy {
            item: item.to_string(),
        };
        let bought = purses.act(&member(), buy("kimono"), 1);
        assert_eq!(bought, Some(Done::Bought("kimono")));
        assert!(purses.can_wear(USER, &kimono));
        assert!(!purses.can_wear(USER, &outfit(&[0, 0, 7])));
        // They have it, there's no such thing, and it's too much
        for item in ["kimono", "yacht", "golden_kimono"] {
            assert!(!act(&mut purses, buy(item), 1));
        }
        assert_eq!(amounts(&purses), [500, 0, 0]);

        let in_a_corner = [0, 0, 0, 0, 0, 0, 0, 0, 0, 15];
        assert!(!purses.can_decorate(USER, &in_a_corner));
        assert!(purses.can_decorate(USER, &[0, 3, 0, 4, 0, 0, 14]));
        assert!(act(&mut purses, buy("kotatsu"), 1));
        assert!(purses.can_decorate(USER, &in_a_corner));

        assert_eq!(
            purses.allowed_accessories(USER, u32::MAX),
            !(0b11_1111 << 22 | 1 << 29)
        );
        purses.give(USER, 50);
        assert!(act(&mut purses, buy("straw_hat"), 1));
        assert_eq!(
            purses.allowed_accessories(USER, 0b11 << 22 | 5),
            1 << 22 | 5
        );
    }

    #[test]
    fn rewards_cannot_be_bought() {
        let mut purses = with_chips(u32::MAX);
        let mut outfit = Outfit::default();
        outfit.choices = vec![0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 13];
        for (key, _) in &REWARDS {
            let item = key.to_string();
            assert!(!act(&mut purses, Action::Buy { item }, 1));
            assert!(!purses.view().prices.contains_key(key));
        }
        assert!(!purses.can_wear(USER, &outfit));
        purses.reward(USER, "case_secret");
        assert!(purses.can_wear(USER, &outfit));
        assert_eq!(purses.allowed_accessories(USER, 1 << 29), 0);
        purses.reward(USER, "secret_hat");
        assert_eq!(purses.allowed_accessories(USER, 1 << 29), 1 << 29);
    }

    #[test]
    fn a_loan_is_paid_back_and_never_grows() {
        let mut purses = with_chips(0);
        for chips in [0, MAX_LOAN + 1, u32::MAX] {
            assert!(!act(&mut purses, Action::Borrow { chips }, 1));
        }
        assert!(act(&mut purses, Action::Borrow { chips: 101 }, 1));
        assert_eq!(amounts(&purses), [101, 0, 112]);
        assert_eq!(purses.richest(1)[0].1, 0);
        // One at a time
        assert!(!act(&mut purses, Action::Borrow { chips: 1 }, 1));
        for (day, expected) in [(1, [101, 0, 112]), (2, [151, 0, 62]), (30, [201, 0, 12])] {
            assert!(act(&mut purses, Action::Enter, day));
            assert_eq!(amounts(&purses), expected);
        }
        // Not more than what's owed
        assert!(!act(&mut purses, Action::Repay { chips: 13 }, 30));
        assert!(act(&mut purses, Action::Repay { chips: 2 }, 30));
        assert!(act(&mut purses, Action::Enter, 31));
        assert_eq!(amounts(&purses), [289, 0, 0]);
        assert!(!act(&mut purses, Action::Repay { chips: 1 }, 31));
        // Not more than they have
        assert!(act(&mut purses, Action::Borrow { chips: 500 }, 31));
        assert!(act(&mut purses, Action::Deposit { chips: 789 }, 31));
        assert!(!act(&mut purses, Action::Repay { chips: 1 }, 31));
    }

    #[test]
    fn savings_give_a_bit_every_day_but_not_the_ones_that_were_borrowed() {
        let mut purses = with_chips(1000);
        for chips in [0, 1001, u32::MAX] {
            assert!(!act(&mut purses, Action::Deposit { chips }, 10));
        }
        assert!(act(&mut purses, Action::Deposit { chips: 100 }, 10));
        assert!(!act(&mut purses, Action::Withdraw { chips: 101 }, 10));
        // Nothing for the days before, 2 for each day since, once
        assert!(act(&mut purses, Action::Deposit { chips: 48 }, 11));
        assert_eq!(amounts(&purses), [852, 150, 0]);
        assert!(act(&mut purses, Action::Withdraw { chips: 50 }, 13));
        // 3 and 3
        assert_eq!(amounts(&purses), [902, 106, 0]);
        // At most 10 a day
        assert!(act(&mut purses, Action::Deposit { chips: 894 }, 13));
        assert!(act(&mut purses, Action::Enter, 15));
        assert_eq!(amounts(&purses), [108, 1020, 0]);

        // Not while they owe something, also when they pay it back at the end
        assert!(act(&mut purses, Action::Borrow { chips: 100 }, 15));
        assert!(act(&mut purses, Action::Repay { chips: 110 }, 90));
        assert_eq!(amounts(&purses), [98, 1020, 0]);
        assert!(act(&mut purses, Action::Withdraw { chips: 30 }, 91));
        assert_eq!(amounts(&purses), [128, 1000, 0]);

        // Much later
        assert!(act(&mut purses, Action::Enter, 100_000));
        assert_eq!(amounts(&purses), [228, 1000 + 10 * 365, 0]);
    }

    #[test]
    fn capsules_are_counted() {
        let mut purses = with_chips(CAPSULE_PRICE * 500);
        let mut new = 0;
        for _ in 0..500 {
            match purses.act(&member(), Action::DrawCapsule, 1) {
                Some(Done::Drawn { is_new, .. }) => new += usize::from(is_new),
                other => panic!("{other:?}"),
            }
        }
        assert!(!act(&mut purses, Action::DrawCapsule, 1));
        let capsules = purses.capsules(USER).unwrap();
        assert_eq!(capsules.len(), new);
        assert_eq!(capsules.values().sum::<u32>(), 500);
        assert!(capsules.keys().all(|c| usize::from(*c) < CAPSULES.len()));
    }

    #[test]
    fn only_who_agrees_is_wanted() {
        let mut purses = with_chips(0);
        assert!(act(&mut purses, Action::Borrow { chips: 10 }, 1));
        purses.changes();
        assert!(act(&mut purses, Action::ShowWanted { is_shown: true }, 1));
        assert_eq!(purses.changes(), (BTreeSet::from([USER]), true));
        assert_eq!(purses.wanted().unwrap().owed, 11);
        assert_eq!(purses.changes(), (BTreeSet::new(), false));
        assert!(act(&mut purses, Action::Repay { chips: 10 }, 1));
        assert!(purses.changes().1);
        assert!(act(&mut purses, Action::ShowWanted { is_shown: false }, 1));
        assert!(purses.wanted().is_none());
    }

    #[test]
    fn purses_from_before_the_mall_and_after_it_load() {
        let member = serde_json::to_value(member()).unwrap();
        let saved = serde_json::json!({ "1": { "member": member, "chips": 70, "day": 5 } });
        let mut purses: Purses = serde_json::from_value(saved).unwrap();
        purses.open(&self::member(), 6);
        assert_eq!(amounts(&purses), [170, 0, 0]);

        assert!(act(&mut purses, Action::DrawCapsule, 6));
        let mut saved = serde_json::to_value(&purses).unwrap();
        // Not sold anymore
        saved["1"]["owned"] = serde_json::json!(["yacht"]);
        let purses: Purses = serde_json::from_value(saved).unwrap();
        assert_eq!(purses.wallet(USER).owned, ["yacht"]);
        assert_eq!(purses.capsules(USER).unwrap().len(), 1);
    }
}
