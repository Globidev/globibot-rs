//! The boxing ring of the arena. The website moves the boxers and sends what they do, the punches
//! land here: whoever is hit is the same for everyone. Without someone to fight, people can fight
//! the bot, which is moved here too.
//!
//! A jab stops a heavy punch before it lands, a guard stops jabs, a heavy punch goes through a
//! guard, and ducking makes it miss.

use std::ops::Range;

use globibot_core::storage::DiscordProfile;
use rand::{random_bool, random_range};
use serde::{Deserialize, Serialize};

pub const STEPS_PER_SECOND: u32 = 30;
/// Of steps between two messages
pub const SENT_EVERY: u32 = 3;
const STEP: f32 = 1.0 / STEPS_PER_SECOND as f32;

/// The middle of the ring in the scene. Same on the website, like `HALF_RING`
const RING: [f32; 2] = [27.0, -2519.0];
/// How far from the middle boxers get
const HALF_RING: f32 = 2.9;
const CORNER: f32 = 2.2;

const ROUNDS: u8 = 3;
const READY_SECONDS: f32 = 4.0;
const ROUND_SECONDS: f32 = 60.0;
const BREAK_SECONDS: f32 = 8.0;
const COUNT_SECONDS: f32 = 10.0;
const OVER_SECONDS: f32 = 10.0;
/// The last one ends the fight
const MAX_DOWNS: u8 = 3;
/// How many times they press to get up, by how many times they were down
const PRESSES_PER_DOWN: u8 = 14;
/// Per second. Fingers aren't faster
const MAX_PRESSES: f32 = 14.0;

const MAX_HEALTH: f32 = 100.0;
const MAX_STAMINA: f32 = 100.0;
const STAMINA_PER_SECOND: f32 = 17.0;
const GUARDING_STAMINA_PER_SECOND: f32 = 5.0;
const DOWN_POINTS: u32 = 25;

const BOT_SPEED: f32 = 1.7;
/// How often it sees a heavy punch coming
const BOT_DUCKS: f64 = 0.35;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Stance {
    Open,
    Guard,
    Duck,
}

/// What happened, for the website to show it
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Move {
    Jab,
    Heavy,
    /// The other one was too far, or ducked
    Missed,
    Blocked,
    Hit,
    HitHard,
    /// The other one fell
    KnockedDown,
}

/// `side` is who did it
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Event {
    side: usize,
    #[serde(rename = "move")]
    what: Move,
}

struct Punch {
    /// Until it lands. Long enough to be seen for the heavy one
    seconds: f32,
    /// From when it starts to the next one
    rest: f32,
    reach: f32,
    stamina: f32,
    damage: f32,
    blocked: f32,
}
/// People see each other a bit late: the reach is longer than an arm
const JAB: Punch = Punch {
    seconds: 0.13,
    rest: 0.38,
    reach: 1.75,
    stamina: 9.0,
    damage: 6.0,
    blocked: 1.0,
};
const HEAVY: Punch = Punch {
    seconds: 0.55,
    rest: 1.15,
    reach: 1.85,
    stamina: 24.0,
    damage: 19.0,
    blocked: 7.0,
};
const fn punch(is_heavy: bool) -> &'static Punch {
    if is_heavy { &HEAVY } else { &JAB }
}

#[derive(Debug, Clone, Serialize)]
struct Boxer {
    /// Their connection, like visitors. `None` for the bot
    id: Option<u64>,
    member: DiscordProfile,
    /// From the middle of the ring
    at: [f32; 2],
    stance: Stance,
    health: f32,
    stamina: f32,
    downs: u8,
    /// How often they still have to press to get up
    presses_left: u8,
    points: u32,
    #[serde(skip)]
    thrown: Option<Thrown>,
    #[serde(skip)]
    rest: f32,
    /// Since they last pressed
    #[serde(skip)]
    pressed_for: f32,
    /// Of the bot, until it does something else
    #[serde(skip)]
    decides_in: f32,
    /// Of the bot: how far it wants to be
    #[serde(skip)]
    distance: f32,
}

#[derive(Debug, Clone, Copy)]
struct Thrown {
    is_heavy: bool,
    lands_in: f32,
}

impl Boxer {
    fn new(id: Option<u64>, member: DiscordProfile) -> Self {
        Self {
            id,
            member,
            at: [0.0; 2],
            stance: Stance::Open,
            health: MAX_HEALTH,
            stamina: MAX_STAMINA,
            downs: 0,
            presses_left: 0,
            points: 0,
            thrown: None,
            rest: 0.0,
            pressed_for: 1.0,
            decides_in: 0.0,
            distance: 1.4,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    /// For someone else
    #[default]
    Waiting,
    Ready,
    Fighting,
    /// The count
    Down,
    Break,
    Over,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Ending {
    Knockout,
    Points,
    /// The other one left
    Left,
}

/// The first boxer is in the red corner, in the west
// ponytail: not saved, a restart ends the fight
#[derive(Debug, Default)]
pub struct Boxing {
    boxers: [Option<Boxer>; 2],
    phase: Phase,
    left: f32,
    round: u8,
    /// What's left of the round while someone is down
    round_left: f32,
    /// `None` too when nobody won
    winner: Option<usize>,
    ending: Option<Ending>,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    boxers: &'a [Option<Boxer>; 2],
    phase: Phase,
    /// Until the next phase
    left: f32,
    round: u8,
    rounds: u8,
    winner: Option<usize>,
    ending: Option<Ending>,
}

impl Boxing {
    pub fn view(&self) -> View<'_> {
        View {
            boxers: &self.boxers,
            phase: self.phase,
            left: self.left,
            round: self.round,
            rounds: ROUNDS,
            winner: self.winner,
            ending: self.ending,
        }
    }

    pub fn is_running(&self) -> bool {
        self.phase != Phase::Waiting
    }

    /// Of both, while they fight
    pub fn names(&self) -> Option<[&str; 2]> {
        let [Some(a), Some(b)] = &self.boxers else {
            return None;
        };
        let is_fight = !matches!(self.phase, Phase::Waiting | Phase::Over);
        is_fight.then_some([&a.member.username, &b.member.username])
    }

    fn side_of(&self, id: u64) -> Option<usize> {
        self.boxers
            .iter()
            .position(|boxer| boxer.as_ref().is_some_and(|boxer| boxer.id == Some(id)))
    }

    /// Returns whether the view changed, like the ones below. The fight starts with the second one
    pub fn join(&mut self, id: u64, member: &DiscordProfile) -> bool {
        let is_there = self
            .boxers
            .iter()
            .flatten()
            .any(|boxer| boxer.member.user_id == member.user_id);
        let free = self.boxers.iter().position(Option::is_none);
        let Some(side) = free.filter(|_| self.phase == Phase::Waiting && !is_there) else {
            return false;
        };
        self.boxers[side] = Some(Boxer::new(Some(id), member.clone()));
        self.start_if_ready();
        true
    }

    /// Instead of waiting for someone
    pub fn fight_bot(&mut self, id: u64, bot: &DiscordProfile) -> bool {
        let is_waiting = self.phase == Phase::Waiting && self.side_of(id).is_some();
        let Some(free) = self
            .boxers
            .iter()
            .position(Option::is_none)
            .filter(|_| is_waiting)
        else {
            return false;
        };
        self.boxers[free] = Some(Boxer::new(None, bot.clone()));
        self.start_if_ready();
        true
    }

    fn start_if_ready(&mut self) {
        if self.boxers.iter().any(Option::is_none) {
            return;
        }
        self.round = 1;
        self.winner = None;
        self.ending = None;
        self.go_to(Phase::Ready, READY_SECONDS);
        self.send_to_corners();
    }

    fn go_to(&mut self, phase: Phase, seconds: f32) {
        self.phase = phase;
        self.left = seconds;
        for boxer in self.boxers.iter_mut().flatten() {
            boxer.thrown = None;
            boxer.rest = 0.0;
        }
    }

    fn send_to_corners(&mut self) {
        for (boxer, corner) in self.boxers.iter_mut().zip([-CORNER, CORNER]) {
            if let Some(boxer) = boxer {
                boxer.at = [corner, corner];
                boxer.stance = Stance::Open;
            }
        }
    }

    /// The other one wins, if they were fighting
    pub fn leave(&mut self, id: u64) -> bool {
        let Some(side) = self.side_of(id) else {
            return false;
        };
        match self.phase {
            Phase::Waiting => self.boxers[side] = None,
            // The result stays up until it's over, unless nobody is left to see it
            Phase::Over => {
                if let Some(boxer) = &mut self.boxers[side] {
                    boxer.id = None;
                }
                if self.boxers.iter().flatten().all(|boxer| boxer.id.is_none()) {
                    *self = Self::default();
                }
            }
            _ => {
                let is_against_bot = self.boxers[1 - side]
                    .as_ref()
                    .is_none_or(|boxer| boxer.id.is_none());
                if is_against_bot {
                    *self = Self::default();
                } else {
                    self.end(Some(1 - side), Ending::Left);
                    if let Some(boxer) = &mut self.boxers[side] {
                        boxer.id = None;
                    }
                }
            }
        }
        true
    }

    fn end(&mut self, winner: Option<usize>, ending: Ending) {
        self.winner = winner;
        self.ending = Some(ending);
        self.go_to(Phase::Over, OVER_SECONDS);
    }

    pub fn stand(&mut self, id: u64, stance: Stance) {
        if let Some(side) = self.side_of(id)
            && let Some(boxer) = &mut self.boxers[side]
        {
            boxer.stance = stance;
        }
    }

    pub fn punch(&mut self, id: u64, is_heavy: bool) -> Option<Event> {
        self.start_punch(self.side_of(id)?, is_heavy)
    }

    fn start_punch(&mut self, side: usize, is_heavy: bool) -> Option<Event> {
        let is_fighting = self.phase == Phase::Fighting;
        let boxer = self.boxers[side].as_mut()?;
        let punch = punch(is_heavy);
        let can_punch = is_fighting && boxer.rest <= 0.0 && boxer.stamina >= punch.stamina;
        can_punch.then(|| {
            boxer.stamina -= punch.stamina;
            boxer.rest = punch.rest;
            boxer.thrown = Some(Thrown {
                is_heavy,
                lands_in: punch.seconds,
            });
            Event {
                side,
                what: if is_heavy { Move::Heavy } else { Move::Jab },
            }
        })
    }

    /// Again and again, to get up
    pub fn get_up(&mut self, id: u64) {
        let is_down = self.phase == Phase::Down;
        let Some(side) = self.side_of(id).filter(|_| is_down) else {
            return;
        };
        if let Some(boxer) = &mut self.boxers[side]
            && boxer.pressed_for >= 1.0 / MAX_PRESSES
        {
            boxer.pressed_for = 0.0;
            boxer.presses_left = boxer.presses_left.saturating_sub(1);
        }
    }

    /// `place_of` is where someone is in the scene
    pub fn step(&mut self, place_of: impl Fn(u64) -> Option<[f32; 2]>) -> Vec<Event> {
        let mut events = Vec::new();
        for boxer in self.boxers.iter_mut().flatten() {
            boxer.rest -= STEP;
            boxer.pressed_for += STEP;
            // They may still be on their way to the ring
            if let Some([x, z]) = boxer.id.and_then(&place_of) {
                boxer.at = [x - RING[0], z - RING[1]].map(|at| at.clamp(-HALF_RING, HALF_RING));
            }
        }
        self.left -= STEP;
        match self.phase {
            Phase::Waiting => {}
            Phase::Ready => {
                if self.left <= 0.0 {
                    self.go_to(Phase::Fighting, ROUND_SECONDS);
                }
            }
            Phase::Fighting => {
                for side in 0..2 {
                    events.extend(self.think(side));
                }
                for side in 0..2 {
                    events.extend(self.land(side));
                }
                if self.phase == Phase::Fighting && self.left <= 0.0 {
                    self.end_round();
                }
            }
            Phase::Down => self.count(),
            Phase::Break => {
                if self.left <= 0.0 {
                    self.round += 1;
                    self.send_to_corners();
                    self.go_to(Phase::Fighting, ROUND_SECONDS);
                }
            }
            Phase::Over => {
                if self.left <= 0.0 {
                    *self = Self::default();
                }
            }
        }
        events
    }

    fn end_round(&mut self) {
        if self.round < ROUNDS {
            for boxer in self.boxers.iter_mut().flatten() {
                boxer.health = (boxer.health + 25.0).min(MAX_HEALTH);
                boxer.stamina = MAX_STAMINA;
                boxer.stance = Stance::Open;
            }
            return self.go_to(Phase::Break, BREAK_SECONDS);
        }
        let points = [0, 1].map(|side| self.boxers[side].as_ref().map_or(0, |boxer| boxer.points));
        let winner = match points[0].cmp(&points[1]) {
            std::cmp::Ordering::Greater => Some(0),
            std::cmp::Ordering::Less => Some(1),
            std::cmp::Ordering::Equal => None,
        };
        self.end(winner, Ending::Points);
    }

    /// Moves their punch on
    fn land(&mut self, side: usize) -> Option<Event> {
        let [first, second] = &mut self.boxers;
        let (own, other) = match side {
            0 => (first.as_mut()?, second.as_mut()?),
            _ => (second.as_mut()?, first.as_mut()?),
        };
        // The round may have been stopped by the other one's punch
        if self.phase != Phase::Fighting {
            return None;
        }
        let slowly = match own.stance {
            Stance::Guard => GUARDING_STAMINA_PER_SECOND,
            _ => STAMINA_PER_SECOND,
        };
        own.stamina = (own.stamina + slowly * STEP).min(MAX_STAMINA);
        let thrown = own.thrown.as_mut()?;
        thrown.lands_in -= STEP;
        if thrown.lands_in > 0.0 {
            return None;
        }
        let is_heavy = thrown.is_heavy;
        own.thrown = None;
        let punch = punch(is_heavy);
        let distance = (own.at[0] - other.at[0]).hypot(own.at[1] - other.at[1]);
        let is_ducked = is_heavy && other.stance == Stance::Duck;
        let what = if distance > punch.reach || is_ducked {
            Move::Missed
        } else if other.stance == Stance::Guard {
            if is_heavy {
                other.stamina = (other.stamina - 30.0).max(0.0);
            }
            other.health -= punch.blocked;
            Move::Blocked
        } else {
            other.health -= punch.damage;
            own.points += punch.damage as u32;
            // Out of their heavy punch, and of breath for a moment
            other.thrown = None;
            other.rest = other.rest.max(if is_heavy { 0.6 } else { 0.18 });
            if is_heavy { Move::HitHard } else { Move::Hit }
        };
        if other.health > 0.0 {
            return Some(Event { side, what });
        }
        other.health = 0.0;
        other.downs += 1;
        other.stance = Stance::Open;
        other.presses_left = PRESSES_PER_DOWN * other.downs;
        // How long the bot stays there
        other.decides_in = random_range(3.0..7.5) + f32::from(other.downs) * 1.5;
        own.points += DOWN_POINTS;
        own.stance = Stance::Open;
        let is_knocked_out = other.downs >= MAX_DOWNS;
        self.round_left = self.left.max(5.0);
        if is_knocked_out {
            self.end(Some(side), Ending::Knockout);
        } else {
            self.go_to(Phase::Down, COUNT_SECONDS);
        }
        Some(Event {
            side,
            what: Move::KnockedDown,
        })
    }

    fn count(&mut self) {
        let is_down = |boxer: &Option<Boxer>| boxer.as_ref().is_some_and(|b| b.health <= 0.0);
        let Some(side) = self.boxers.iter().position(is_down) else {
            return;
        };
        let Some(boxer) = &mut self.boxers[side] else {
            return;
        };
        if boxer.id.is_none() && COUNT_SECONDS - self.left > boxer.decides_in {
            boxer.presses_left = 0;
        }
        if boxer.presses_left == 0 {
            boxer.health = if boxer.downs == 1 { 60.0 } else { 45.0 };
            boxer.stamina = MAX_STAMINA;
            boxer.decides_in = 0.5;
            let left = self.round_left;
            self.go_to(Phase::Fighting, left);
        } else if self.left <= 0.0 {
            self.end(Some(1 - side), Ending::Knockout);
        }
    }

    /// Only the bot does it here
    fn think(&mut self, side: usize) -> Option<Event> {
        let other = self.boxers[1 - side].as_ref()?;
        let (target, is_other_open) = (other.at, other.stance == Stance::Open);
        // Seen once, right after it starts
        let is_heavy_coming = other
            .thrown
            .is_some_and(|thrown| thrown.is_heavy && HEAVY.seconds - thrown.lands_in < STEP * 1.5);
        let boxer = self.boxers[side].as_mut().filter(|b| b.id.is_none())?;

        let [dx, dz] = [target[0] - boxer.at[0], target[1] - boxer.at[1]];
        let distance = dx.hypot(dz).max(0.01);
        let ahead = (distance - boxer.distance).clamp(-1.0, 1.0);
        if ahead.abs() > 0.08 && boxer.stance != Stance::Duck {
            let step = ahead.signum() * BOT_SPEED * STEP / distance;
            boxer.at = [boxer.at[0] + dx * step, boxer.at[1] + dz * step]
                .map(|at| at.clamp(-HALF_RING, HALF_RING));
        }
        boxer.decides_in -= STEP;
        if is_heavy_coming && random_bool(BOT_DUCKS) {
            boxer.stance = Stance::Duck;
            boxer.decides_in = 0.75;
            return None;
        }
        if boxer.decides_in > 0.0 {
            return None;
        }
        boxer.stance = Stance::Open;
        let wait = |seconds: Range<f32>| random_range(seconds);
        boxer.decides_in = wait(0.35..0.9);
        if distance > HEAVY.reach {
            boxer.distance = 1.35;
            return None;
        }
        match random_range(0..100) {
            0..45 => return self.start_punch(side, false),
            // Against a guard, or whoever waits
            45..65 => return self.start_punch(side, !is_other_open || random_bool(0.6)),
            65..85 => {
                boxer.stance = Stance::Guard;
                boxer.decides_in = wait(0.6..1.3);
            }
            _ => {
                boxer.distance = wait(1.2..2.6);
                boxer.decides_in = wait(0.5..1.0);
            }
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use globibot_core::serenity::all::UserId;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    /// Close to each other, in the first round
    fn fight() -> Boxing {
        let mut boxing = Boxing::default();
        assert!(boxing.join(1, &member(1)));
        assert!(!boxing.join(9, &member(1)) && !boxing.is_running());
        assert!(boxing.join(2, &member(2)) && boxing.is_running());
        assert!(!boxing.join(3, &member(3)));
        assert!(boxing.punch(1, false).is_none());
        run(&mut boxing, READY_SECONDS + 0.1);
        assert_eq!(boxing.phase, Phase::Fighting);
        boxing
    }

    fn close(id: u64) -> Option<[f32; 2]> {
        Some([RING[0] + id as f32, RING[1]])
    }

    fn run(boxing: &mut Boxing, seconds: f32) -> Vec<Move> {
        (0..(seconds / STEP) as u32)
            .flat_map(|_| boxing.step(close))
            .map(|event| event.what)
            .collect()
    }

    fn health(boxing: &Boxing, side: usize) -> f32 {
        boxing.boxers[side].as_ref().unwrap().health
    }

    #[test]
    fn every_move_has_an_answer() {
        let mut boxing = fight();
        // A jab stops a heavy punch
        assert!(boxing.punch(1, true).is_some() && boxing.punch(1, false).is_none());
        run(&mut boxing, 0.2);
        boxing.punch(2, false).unwrap();
        assert_eq!(run(&mut boxing, 1.5), [Move::Hit]);
        assert_eq!([0, 1].map(|side| health(&boxing, side)), [94.0, 100.0]);
        // Ducking makes it miss, a guard doesn't
        for (stance, is_heavy, expected, left) in [
            (Stance::Duck, true, Move::Missed, 100.0),
            (Stance::Duck, false, Move::Hit, 94.0),
            (Stance::Guard, false, Move::Blocked, 93.0),
            (Stance::Guard, true, Move::Blocked, 86.0),
            (Stance::Open, true, Move::HitHard, 67.0),
        ] {
            boxing.stand(2, stance);
            boxing.punch(1, is_heavy).unwrap();
            assert_eq!(run(&mut boxing, 2.0), [expected]);
            assert_eq!(health(&boxing, 1), left);
        }
        // Too far
        boxing.punch(1, false).unwrap();
        let far = |id| Some([RING[0] + id as f32 * 2.5 - 4.0, RING[1]]);
        let events = (0..10).flat_map(|_| boxing.step(far)).collect::<Vec<_>>();
        assert_eq!(events[0].what, Move::Missed);
    }

    #[test]
    fn whoever_is_down_gets_up_or_loses() {
        let mut boxing = fight();
        let knock_down = |boxing: &mut Boxing| {
            for _ in 0..200 {
                boxing.punch(1, true);
                if run(boxing, 0.2).contains(&Move::KnockedDown) {
                    return;
                }
            }
            panic!("still standing");
        };
        knock_down(&mut boxing);
        assert_eq!(boxing.phase, Phase::Down);
        for _ in 0..PRESSES_PER_DOWN {
            // The second one is too fast
            boxing.get_up(2);
            boxing.get_up(2);
            boxing.get_up(1);
            run(&mut boxing, 0.1);
        }
        assert_eq!(boxing.phase, Phase::Fighting);
        assert_eq!(health(&boxing, 1), 60.0);
        knock_down(&mut boxing);
        run(&mut boxing, COUNT_SECONDS + 0.1);
        assert_eq!(
            (boxing.winner, boxing.ending),
            (Some(0), Some(Ending::Knockout))
        );
        assert!(boxing.leave(1) && boxing.leave(2));
        assert!(!boxing.is_running() && boxing.boxers.iter().all(Option::is_none));
    }

    #[test]
    fn points_decide_after_three_rounds() {
        let mut boxing = fight();
        boxing.punch(2, false).unwrap();
        run(&mut boxing, 3.0 * ROUND_SECONDS + 2.0 * BREAK_SECONDS + 1.0);
        assert_eq!(
            (boxing.winner, boxing.ending),
            (Some(1), Some(Ending::Points))
        );

        let mut boxing = fight();
        assert!(boxing.leave(1));
        assert_eq!(
            (boxing.winner, boxing.ending),
            (Some(1), Some(Ending::Left))
        );
        run(&mut boxing, OVER_SECONDS + 0.1);
        assert!(!boxing.is_running());
    }

    #[test]
    fn the_bot_beats_who_does_nothing_and_stays_in_the_ring() {
        let mut wins = 0;
        for _ in 0..20 {
            let mut boxing = Boxing::default();
            assert!(!boxing.fight_bot(1, &member(7)));
            boxing.join(1, &member(1));
            assert!(boxing.fight_bot(1, &member(7)) && boxing.names().is_some());
            while boxing.ending.is_none() {
                boxing.step(close);
                let bot = boxing.boxers[1].as_ref().unwrap();
                assert!(bot.at.iter().all(|at| at.abs() <= HALF_RING));
            }
            wins += usize::from(boxing.winner == Some(1));
        }
        assert_eq!(wins, 20);

        let mut boxing = Boxing::default();
        boxing.join(1, &member(1));
        boxing.fight_bot(1, &member(7));
        assert!(boxing.leave(1) && !boxing.is_running());
    }
}
