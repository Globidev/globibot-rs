//! The secrets of the Movie House: who found which, what they get for it, and hints for the others.
//! The website has them in its scene and says when someone found one, by number (`secrets.ts`).
//!
//! This code is public: what a secret is about is a fact of the lore book, by its id, and is only
//! sent to who found it. A new one goes at the end of [`SECRETS`].

use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
    time::{Duration, SystemTime},
};

use axum::{Extension, Json, extract::State};
use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use rand::seq::IteratorRandom;
use serde::{Deserialize, Serialize};

use crate::LlmPlugin;

pub const SECRETS_KEY: &str = "latest";

/// The first time
pub const CHIPS: u32 = 50;
/// How many they need for each, by key in the rewards of [`purse`](crate::purse)
const REWARDS: [(usize, &str); 2] = [(5, "case_secret"), (10, "secret_hat")];
/// For their name to be on the plaque in the museum
const FOR_PLAQUE: usize = 10;

/// A bit less than on the website, whose clock starts earlier than ours
pub const STAND_STILL_FOR: Duration = Duration::from_secs(28);
/// By index in the website's menu
const TWO_DONERS: u8 = 4;
/// The first one gets the next number
const APPEALS_BEFORE: u32 = 4011;

const DAY: u64 = 24 * 60 * 60;
/// Without finding any, in days, for the butler to say more
const STUCK_FOR: [u64; 2] = [3, 7];

struct Secret {
    /// In the lore book
    fact: u64,
    riddle: &'static str,
    /// Of the butler: hardly one, a vague one, then almost the answer
    hints: [&'static str; 3],
}

/// Number 1 is the first
const SECRETS: [Secret; 10] = [
    Secret {
        fact: 265,
        riddle: "Something smells holy.",
        hints: [
            "I smell nothing. I have been asked to smell nothing.",
            "Someone keeps leaving a cupboard ajar. I keep not looking inside.",
            "The kitchen has a cupboard that is never quite shut. One bows, I am told.",
        ],
    },
    Secret {
        fact: 249,
        riddle: "It never leaves its square. Neither should you.",
        hints: [
            "I dust the terrace on Mondays. Not all of it needs dusting.",
            "One tile outside is cleaner than the others. I do not clean that one.",
            "Stand beside the pigeon, on the clean tile, and do nothing. For half a minute. You \
            are gifted at it.",
        ],
    },
    Secret {
        fact: 254,
        riddle: "Three digits away from lunch.",
        hints: [
            "There is no food upstairs. I wish to be very clear about that.",
            "The laundry room has a closet. It is full of laundry, says the padlock.",
            "The note on the closet of the laundry room wants three things counted. Two of them \
            are by the pool, one of them is far below it.",
        ],
    },
    Secret {
        fact: 445,
        riddle: "Somebody measured nothing.",
        hints: [
            "I own a tape measure. I believe I am the only one.",
            "The studio gets a little more sun than it paid for.",
            "Someone left a tape measure at the pub. One of the blinds of the studio could have \
            used it.",
        ],
    },
    Secret {
        fact: 30,
        riddle: "Nobody ever asks why.",
        hints: [
            "The bossman has a dish that he does not discuss.",
            "Something on the menu says not to ask. People are so obedient.",
            "Order the two large ones, stand by the bossman, and write: why two?",
        ],
    },
    Secret {
        fact: 302,
        riddle: "Just follow the signs. How far can it be?",
        hints: [
            "We have no indoor garden. The signs are a misunderstanding.",
            "A sign at the mall points to a garden. So does the next one. I gave up at the bank.",
            "The signs for the garden start in the clothes shop of the mall, and only count in \
            order. They end in the Arena. Bring water.",
        ],
    },
    Secret {
        fact: 219,
        riddle: "A perfect collection, minus one regret.",
        hints: [
            "I have alphabetised the library. It took a while, and one tear.",
            "There is one gap on the shelves of the library. Something is lying about in the cinema.",
            "Look on the floor of the cinema, behind the couches, then take what you find up to \
            the library.",
        ],
    },
    Secret {
        fact: 451,
        riddle: "It comes by every few minutes. Say hello to it.",
        hints: [
            "I hear lorries at night. I am told it is only the one.",
            "The view from the terrace includes the traffic. Do read the plates.",
            "Look down from the south edge of the terrace. When the brown truck goes by, wave.",
        ],
    },
    Secret {
        fact: 332,
        riddle: "One of them is not like the other stars.",
        hints: [
            "I count the stars every night. There is one too many.",
            "There is a telescope upstairs. One of the stars does not keep to its place.",
            "In the telescope of the stargazing room, find the star that moves on its own, and \
            keep it in the middle.",
        ],
    },
    Secret {
        fact: 38,
        riddle: "You may disagree. Take a number.",
        hints: [
            "Complaints are handled. I shall not say by whom, nor how tall they are.",
            "The museum has an office. You may have stepped over it.",
            "There is a very small door in the hall of the museum. Bend down, and knock three times.",
        ],
    },
];

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Explorer {
    member: DiscordProfile,
    /// When they first came to the house since it has secrets, in seconds
    since: u64,
    /// By number, and when
    #[serde(default)]
    found: BTreeMap<u8, u64>,
}

/// What's saved
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Secrets {
    explorers: BTreeMap<UserId, Explorer>,
    /// Who found each one first
    #[serde(default)]
    first: BTreeMap<u8, UserId>,
    /// Refused so far
    #[serde(default)]
    appeals: u32,
    /// Who ordered [`TWO_DONERS`]
    // ponytail: not saved, they order again after a restart
    #[serde(skip)]
    ordered_two: BTreeSet<UserId>,
}

impl StorageValue for Secrets {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_secrets";
}

/// What a secret is about
struct Fact {
    whose: String,
    text: String,
}

#[derive(Debug, Serialize)]
struct Stamp {
    /// In seconds
    at: u64,
    first: String,
    /// `None` when the fact isn't in the lore book anymore
    whose: Option<String>,
    fact: Option<String>,
}

#[derive(Debug, Serialize)]
struct SecretView {
    riddle: &'static str,
    found_by: usize,
    /// Only once they found it
    stamp: Option<Stamp>,
}

/// For one person
#[derive(Debug, Serialize)]
pub struct View {
    secrets: Vec<SecretView>,
    /// How many people could have found some
    explorers: usize,
    /// How many it takes for each
    rewards: [usize; REWARDS.len()],
    /// On the plaque
    honoured: Vec<String>,
    /// Another one each time, `None` when they have them all
    hint: Option<&'static str>,
}

pub fn now() -> u64 {
    let since_1970 = SystemTime::UNIX_EPOCH.elapsed();
    since_1970.unwrap_or_default().as_secs()
}

impl Secrets {
    /// They came to the house. Whether that's worth saving
    pub fn enter(&mut self, member: &DiscordProfile, now: u64) -> bool {
        let is_new = !self.explorers.contains_key(&member.user_id);
        let explorer = self
            .explorers
            .entry(member.user_id)
            .or_insert_with(|| Explorer {
                member: member.clone(),
                since: now,
                found: BTreeMap::new(),
            });
        explorer.member = member.clone();
        is_new
    }

    pub fn ordered(&mut self, user_id: UserId, dish: u8) {
        if dish == TWO_DONERS {
            self.ordered_two.insert(user_id);
        }
    }

    /// Their rewards, by key: `None` when they had it already, or can't have it.
    /// `still_for` is how long they've been standing still
    // ponytail: the others are on trust, their pages could say anything
    pub fn find(
        &mut self,
        user_id: UserId,
        secret: u8,
        still_for: Duration,
        now: u64,
    ) -> Option<Vec<&'static str>> {
        let is_done = match secret {
            2 => still_for >= STAND_STILL_FOR,
            5 => self.ordered_two.contains(&user_id),
            _ => (1..=SECRETS.len()).contains(&secret.into()),
        };
        let explorer = self.explorers.get_mut(&user_id).filter(|_| is_done)?;
        if explorer.found.contains_key(&secret) {
            return None;
        }
        explorer.found.insert(secret, now);
        self.first.entry(secret).or_insert(user_id);
        let count = explorer.found.len();
        let rewards = REWARDS.iter().filter(|(needed, _)| count >= *needed);
        Some(rewards.map(|(_, key)| *key).collect())
    }

    /// The number of someone's appeal. It's denied
    pub fn appeal(&mut self) -> u32 {
        self.appeals = self.appeals.saturating_add(1);
        APPEALS_BEFORE.saturating_add(self.appeals)
    }

    fn view(&self, user_id: UserId, now: u64, fact: impl Fn(u64) -> Option<Fact>) -> View {
        let own = self.explorers.get(&user_id);
        let found_at = |number| own.and_then(|explorer| explorer.found.get(&number).copied());
        let name_of = |user_id: &UserId| {
            let explorer = self.explorers.get(user_id);
            explorer.map_or_else(String::new, |explorer| explorer.member.username.clone())
        };
        let secrets = (1u8..).zip(&SECRETS).map(|(number, secret)| {
            let who = self.explorers.values();
            SecretView {
                riddle: secret.riddle,
                found_by: who.filter(|e| e.found.contains_key(&number)).count(),
                stamp: found_at(number).map(|at| {
                    let (whose, fact) = fact(secret.fact).map(|f| (f.whose, f.text)).unzip();
                    let first = self.first.get(&number).map(name_of).unwrap_or_default();
                    Stamp {
                        at,
                        first,
                        whose,
                        fact,
                    }
                }),
            }
        });
        let honoured = self.explorers.values();
        let honoured = honoured.filter(|explorer| explorer.found.len() >= FOR_PLAQUE);
        View {
            secrets: secrets.collect(),
            explorers: self.explorers.len(),
            rewards: REWARDS.map(|(needed, _)| needed),
            honoured: honoured.map(|e| e.member.username.clone()).collect(),
            hint: self.hint(own, now),
        }
    }

    fn hint(&self, own: Option<&Explorer>, now: u64) -> Option<&'static str> {
        let since = own.map_or(now, |own| {
            own.found.values().copied().fold(own.since, u64::max)
        });
        let stuck_for = now.saturating_sub(since) / DAY;
        let level = STUCK_FOR.iter().filter(|days| stuck_for >= **days).count();
        let left = (1u8..)
            .zip(&SECRETS)
            .filter(|(number, _)| own.is_none_or(|own| !own.found.contains_key(number)));
        let (_, secret) = left.choose(&mut rand::rng())?;
        Some(secret.hints[level])
    }
}

/// What someone found, and what's left to find
pub async fn web_show(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(member): Extension<DiscordProfile>,
) -> Json<View> {
    let secrets = plugin.museum.secrets();
    let lore_book = plugin.lore_book.read();
    let fact = |id| {
        lore_book.lore_by_user.values().find_map(|lore| {
            let fact = lore.facts.iter().find(|fact| fact.id == id)?;
            Some(Fact {
                whose: lore.member.username.clone(),
                text: fact.text.clone(),
            })
        })
    };
    Json(secrets.view(member.user_id, now(), fact))
}

#[cfg(test)]
mod tests {
    use super::*;

    const STILL: Duration = STAND_STILL_FOR;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Visitor {id}"),
            avatar_url: None,
        }
    }

    #[test]
    fn each_one_counts_once_and_only_for_who_did_it() {
        let mut secrets = Secrets::default();
        let user = UserId::new(1);
        assert_eq!(secrets.find(user, 1, STILL, 5), None, "not in the house");
        assert!(secrets.enter(&member(1), 1));
        assert!(!secrets.enter(&member(1), 2));
        for impossible in [0, 11, 255] {
            assert_eq!(secrets.find(user, impossible, STILL, 5), None);
        }
        assert_eq!(secrets.find(user, 2, STILL / 2, 5), None);
        assert_eq!(secrets.find(user, 5, STILL, 5), None);
        secrets.ordered(user, 0);
        assert_eq!(secrets.find(user, 5, STILL, 5), None);
        secrets.ordered(user, TWO_DONERS);

        for number in 1..=10u8 {
            let rewards = secrets.find(user, number, STILL, 5).unwrap();
            assert_eq!(rewards.contains(&"case_secret"), number >= 5);
            assert_eq!(rewards.contains(&"secret_hat"), number == 10);
            assert_eq!(secrets.find(user, number, STILL, 6), None);
        }
        assert_eq!([secrets.appeal(), secrets.appeal()], [4012, 4013]);
    }

    #[test]
    fn what_it_is_about_is_only_for_who_found_it() {
        let mut secrets = Secrets::default();
        for id in [1, 2, 3] {
            secrets.enter(&member(id), 1);
        }
        secrets.find(UserId::new(2), 1, STILL, 50);
        secrets.find(UserId::new(1), 1, STILL, 60);
        // What's saved
        let secrets: Secrets =
            serde_json::from_value(serde_json::to_value(&secrets).unwrap()).unwrap();
        let fact = |id: u64| {
            (id == SECRETS[0].fact).then(|| Fact {
                whose: "Alice".to_string(),
                text: "Likes tests".to_string(),
            })
        };
        let view = |id| serde_json::to_value(secrets.view(UserId::new(id), 100, fact)).unwrap();
        let found = view(1);
        assert_eq!(found["explorers"], 3);
        assert_eq!(found["secrets"][0]["found_by"], 2);
        assert_eq!(
            found["secrets"][0]["stamp"],
            serde_json::json!({ "at": 60, "first": "Visitor 2", "whose": "Alice", "fact": "Likes tests" })
        );
        for id in [3, 99] {
            let other = view(id);
            assert_eq!(other["secrets"][0]["found_by"], 2);
            assert!(other["secrets"][0]["stamp"].is_null());
            assert!(!other.to_string().contains("Alice"));
            assert!(!other.to_string().contains("Visitor"));
        }
        assert_eq!(found["honoured"], serde_json::json!([]));
    }

    #[test]
    fn hints_get_better_and_stop_at_the_end() {
        let mut secrets = Secrets::default();
        let user = UserId::new(1);
        secrets.enter(&member(1), 0);
        secrets.ordered(user, TWO_DONERS);
        for number in 1..=9 {
            secrets.find(user, number, STILL, DAY);
        }
        let hint = |days: u64| secrets.view(user, days * DAY, |_| None).hint;
        for (days, level) in [(0, 0), (3, 0), (4, 1), (8, 2), (900, 2)] {
            assert_eq!(hint(days), Some(SECRETS[9].hints[level]));
        }
        secrets.find(user, 10, STILL, DAY);
        let view = secrets.view(user, DAY, |_| None);
        assert_eq!(view.hint, None);
        assert_eq!(view.honoured, ["Visitor 1"]);
    }
}
