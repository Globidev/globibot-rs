//! The claw machine of the gaming house. The website aims, and says which plushie is under the
//! claw: they're the emojis of people's lore. Whether it holds on is decided here.

use std::{
    collections::BTreeMap,
    time::{Duration, Instant, SystemTime},
};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, StorageValue},
};
use serde::{Deserialize, Serialize};

/// Same on the website
const TRIES_PER_DAY: u8 = 3;
/// For the claw to go down, back up and to the chute. Same on the website
const DROP_TIME: Duration = Duration::from_millis(5_000);
/// Of the shelf in a bedroom
const SHOWN_PLUSHIES: usize = 8;
const MAX_KEPT_PLUSHIES: usize = 200;
/// Some emojis are many characters
const MAX_EMOJI_BYTES: usize = 64;
/// From the edge of the claw to right in its middle
const CHANCES: (f64, f64) = (0.1, 0.75);

pub const CLAW_KEY: &str = "latest";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Plushie {
    emoji: String,
    /// Whose lore it's from
    from: UserId,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Player {
    /// Of their last try, since 1970 in UTC
    // ponytail: new tries come at 1am in Paris, 2am in summer. Follow its midnight if it matters
    day: u64,
    /// On that day
    tries: u8,
    /// The latest last
    plushies: Vec<Plushie>,
}

/// What's saved
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Players(BTreeMap<UserId, Player>);

impl StorageValue for Players {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_claw";
}

#[derive(Debug, Default)]
pub struct Claw {
    pub players: Players,
    busy_until: Option<Instant>,
}

#[derive(Debug, Serialize)]
pub struct PlayerView<'a> {
    day: u64,
    tries: u8,
    /// For their shelf
    plushies: &'a [Plushie],
}

/// Everyone who ever played
pub type View<'a> = BTreeMap<UserId, PlayerView<'a>>;

pub fn today() -> u64 {
    let since_1970 = SystemTime::UNIX_EPOCH.elapsed().unwrap_or_default();
    since_1970.as_secs() / (24 * 60 * 60)
}

impl Claw {
    pub fn new(players: Players) -> Self {
        Self {
            players,
            busy_until: None,
        }
    }

    pub fn view(&self) -> View<'_> {
        self.players
            .0
            .iter()
            .map(|(user_id, player)| {
                let hidden = player.plushies.len().saturating_sub(SHOWN_PLUSHIES);
                let view = PlayerView {
                    day: player.day,
                    tries: player.tries,
                    plushies: &player.plushies[hidden..],
                };
                (*user_id, view)
            })
            .collect()
    }

    /// `accuracy` goes from 0 to 1, for the plushie closest to the claw if there's one in reach.
    /// Returns whether they won it, or `None` when they can't play now
    pub fn drop(
        &mut self,
        user_id: UserId,
        prize: Option<&Plushie>,
        accuracy: f64,
        day: u64,
        now: Instant,
    ) -> Option<bool> {
        let is_valid = accuracy.is_finite()
            && prize.is_none_or(|p| !p.emoji.is_empty() && p.emoji.len() <= MAX_EMOJI_BYTES);
        if !is_valid || self.busy_until.is_some_and(|until| now < until) {
            return None;
        }
        let player = self.players.0.entry(user_id).or_default();
        if player.day != day {
            player.day = day;
            player.tries = 0;
        }
        if player.tries >= TRIES_PER_DAY {
            return None;
        }
        player.tries += 1;
        self.busy_until = Some(now + DROP_TIME);

        let (worst, best) = CHANCES;
        let chance = worst + (best - worst) * accuracy.clamp(0.0, 1.0);
        let won = prize.filter(|_| rand::random_bool(chance));
        if let Some(plushie) = won {
            player.plushies.push(plushie.clone());
            if player.plushies.len() > MAX_KEPT_PLUSHIES {
                player.plushies.remove(0);
            }
        }
        Some(won.is_some())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plushie(emoji: &str) -> Plushie {
        Plushie {
            emoji: emoji.to_owned(),
            from: UserId::new(7),
        }
    }

    #[test]
    fn three_tries_a_day_one_at_a_time() {
        let mut claw = Claw::default();
        let (user, other) = (UserId::new(1), UserId::new(2));
        let mut now = Instant::now();
        assert_eq!(claw.drop(user, None, 1.0, 5, now), Some(false));
        assert_eq!(claw.drop(other, None, 1.0, 5, now), None);
        for _ in 0..2 {
            now += DROP_TIME;
            assert!(claw.drop(user, None, 0.0, 5, now).is_some());
        }
        now += DROP_TIME;
        assert_eq!(claw.drop(user, None, 1.0, 5, now), None);
        assert_eq!(claw.view()[&user].tries, 3);
        // Someone else, then tomorrow
        assert!(claw.drop(other, None, 1.0, 5, now).is_some());
        now += DROP_TIME;
        assert!(claw.drop(user, None, 1.0, 6, now).is_some());
        assert_eq!(claw.view()[&user].tries, 1);
        // Not what the website sends
        now += DROP_TIME;
        let long = plushie(&"🐈".repeat(20));
        assert_eq!(claw.drop(user, Some(&long), 1.0, 6, now), None);
        assert_eq!(claw.drop(user, None, f64::NAN, 6, now), None);
        assert_eq!(claw.view()[&user].tries, 1);
    }

    #[test]
    fn aiming_well_wins_more_and_plushies_are_kept() {
        let mut claw = Claw::default();
        let mut now = Instant::now();
        let mut wins = |accuracy: f64, user: u64| {
            (0..600)
                .filter(|day| {
                    now += DROP_TIME;
                    let prize = plushie(&format!("{day}"));
                    claw.drop(UserId::new(user), Some(&prize), accuracy, *day, now) == Some(true)
                })
                .count()
        };
        assert!((380..520).contains(&wins(1.0, 1)));
        assert!((20..110).contains(&wins(0.0, 2)));

        // As it's saved
        let json = serde_json::to_string(&claw.players).unwrap();
        let claw = Claw::new(serde_json::from_str(&json).unwrap());
        assert_eq!(
            claw.players.0[&UserId::new(1)].plushies.len(),
            MAX_KEPT_PLUSHIES
        );
        let view = serde_json::to_value(claw.view()).unwrap();
        assert_eq!(
            view["1"]["plushies"].as_array().unwrap().len(),
            SHOWN_PLUSHIES
        );
        assert_eq!(view["1"]["plushies"][0]["from"], "7");
    }
}
