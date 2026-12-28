//! The bowling alley of the arena: every lane has its own game of ten frames. The ball rolls and
//! the pins fall here: the website gets where they are at every moment of a throw, and only plays
//! it back.

use std::time::{Duration, Instant};

use globibot_core::storage::DiscordProfile;
use serde::Serialize;

/// Same on the website
pub const LANES: usize = 8;
const MAX_PLAYERS: usize = 6;
const FRAMES: usize = 10;
const PINS: usize = 10;

// In meters. Across from the middle of the lane, and along from the foul line. Same on the website
const HALF_WIDTH: f64 = 0.53;
const GUTTER: f64 = 0.65;
const HEAD_PIN: f64 = 18.29;
const PIN_SPACING: f64 = 0.305;
/// What falls behind it is gone
const PIT: f64 = 19.4;
const MAX_FROM: f64 = 0.45;
const MAX_AIM: f64 = 0.9;
const MIN_SPEED: f64 = 4.5;
const MAX_SPEED: f64 = 10.0;
/// From there on the oil of the lane ends, and a ball that spins curves
const HOOK_FROM: f64 = 8.0;
/// How far aside it is at the pins
const HOOK: f64 = 0.7;

const BALL_RADIUS: f64 = 0.108;
const BALL_MASS: f64 = 6.5;
const PIN_RADIUS: f64 = 0.06;
/// They lie on their side. Larger ones give more strikes: about 40% now, straight into the pocket
const FALLEN_RADIUS: f64 = 0.075;
const PIN_MASS: f64 = 1.5;
const PIN_FRICTION: f64 = 3.0;
const BOUNCE: f64 = 0.65;
/// In radians
const WOBBLE: f64 = 0.3;
/// Of the boards on both sides of the pins
const WALL: f64 = 0.78;

const STEPS_PER_SECOND: usize = 500;
/// Same on the website
const FRAMES_PER_SECOND: usize = 20;
const MAX_THROW_SECONDS: usize = 8;
/// To take away the pins that fell. Same on the website
const SWEEP: Duration = Duration::from_millis(1500);
/// Then the others can skip them. Same on the website
const SKIP_AFTER: Duration = Duration::from_secs(40);

#[derive(Debug, Clone, Copy)]
struct Body {
    position: [f64; 2],
    velocity: [f64; 2],
    has_fallen: bool,
    is_gone: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct Aim {
    /// Where the ball leaves the hand, and where it would meet the pins without spin
    pub from: f64,
    pub to: f64,
    /// From 0 to 1
    pub power: f64,
    /// From -1 to 1, to the right
    pub spin: f64,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Throw {
    /// For each moment, what moved: number, across and along, again and again. In millimeters. The
    /// ball is 0, then there are the pins
    frames: Vec<Vec<i32>>,
    /// The frames when the pins are hit
    clacks: Vec<usize>,
}

#[derive(Debug)]
struct Player {
    /// Their connection, like visitors
    id: u64,
    member: DiscordProfile,
    /// How many pins fell, by throw. The last one may not be done
    frames: Vec<Vec<u8>>,
}

// ponytail: not saved, a restart ends the games
#[derive(Debug)]
pub struct Lane {
    players: Vec<Player>,
    standing: [bool; PINS],
    /// When the pins are set, for the website too
    ready_at: Option<Instant>,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    players: Vec<PlayerView<'a>>,
    /// `None` once it's over
    turn: Option<u64>,
    standing: [bool; PINS],
}

#[derive(Debug, Serialize)]
struct PlayerView<'a> {
    id: u64,
    member: &'a DiscordProfile,
    frames: &'a [Vec<u8>],
    /// After each frame that can be counted already
    totals: Vec<u16>,
}

impl Default for Lane {
    fn default() -> Self {
        Self {
            players: Vec::new(),
            standing: [true; PINS],
            ready_at: None,
        }
    }
}

fn is_done(index: usize, rolls: &[u8]) -> bool {
    let has_all = rolls.iter().sum::<u8>() >= PINS as u8;
    if index + 1 < FRAMES {
        rolls.len() == 2 || has_all
    } else {
        // A strike or a spare in the last one gives more throws
        rolls.len() == 3 || (rolls.len() == 2 && !has_all)
    }
}

fn totals(frames: &[Vec<u8>]) -> Vec<u16> {
    let rolls: Vec<u16> = frames.iter().flatten().map(|pins| (*pins).into()).collect();
    let mut first = 0;
    let mut total = 0;
    let mut totals = Vec::new();
    for (index, frame) in frames.iter().enumerate() {
        let has_all = frame.iter().sum::<u8>() >= PINS as u8;
        // Strikes and spares also count what comes next
        let counted = if has_all && index + 1 < FRAMES {
            3
        } else {
            frame.len()
        };
        let Some(counted) = rolls.get(first..first + counted) else {
            break;
        };
        if !is_done(index, frame) {
            break;
        }
        total += counted.iter().sum::<u16>();
        totals.push(total);
        first += frame.len();
    }
    totals
}

impl Player {
    fn frames_done(&self) -> usize {
        let done = |(index, rolls): (usize, &Vec<u8>)| is_done(index, rolls);
        self.frames.iter().enumerate().filter(|f| done(*f)).count()
    }

    /// Returns whether their frame is over
    fn add(&mut self, pins: u8) -> bool {
        if self.frames_done() == self.frames.len() {
            self.frames.push(Vec::new());
        }
        let index = self.frames.len() - 1;
        self.frames[index].push(pins);
        is_done(index, &self.frames[index])
    }
}

fn pin_spot(pin: usize) -> [f64; 2] {
    // The rows start with 0, 1, 3 and 6
    let row = [6, 3, 1, 0].iter().rposition(|first| pin < *first);
    let row = 3 - row.map_or(0, |index| index + 1);
    let place = pin - row * (row + 1) / 2;
    [
        (place as f64 - row as f64 / 2.0) * PIN_SPACING,
        HEAD_PIN + row as f64 * PIN_SPACING * 0.866,
    ]
}

fn millimeters([x, y]: [f64; 2]) -> [i32; 2] {
    [x, y].map(|value| (value * 1000.0).round() as i32)
}

/// Until the ball is gone and the pins lie still. `standing` is what's left after
fn roll(standing: &mut [bool; PINS], aim: Aim) -> Throw {
    let step = 1.0 / STEPS_PER_SECOND as f64;
    let speed = MIN_SPEED + aim.power * (MAX_SPEED - MIN_SPEED);
    let slope = (aim.to - aim.from) / HEAD_PIN;
    // The same curve at any speed
    let hook = 2.0 * HOOK * (speed / (HEAD_PIN - HOOK_FROM)).powi(2);
    // The ball, then the pins
    let mut bodies = vec![Body {
        position: [aim.from, 0.0],
        velocity: [slope * speed, speed],
        has_fallen: false,
        is_gone: false,
    }];
    bodies.extend(standing.iter().enumerate().map(|(pin, is_standing)| Body {
        // Never set quite the same
        position: pin_spot(pin).map(|at| at + rand::random_range(-0.004..0.004)),
        velocity: [0.0; 2],
        has_fallen: false,
        is_gone: !is_standing,
    }));
    let mut is_in_gutter = false;
    let mut throw = Throw::default();
    let mut shown: Vec<[i32; 2]> = bodies.iter().map(|b| millimeters(b.position)).collect();

    for frame in 0..MAX_THROW_SECONDS * FRAMES_PER_SECOND {
        for _ in 0..STEPS_PER_SECOND / FRAMES_PER_SECOND {
            let ball = &mut bodies[0];
            if is_in_gutter {
                ball.velocity[0] = 0.0;
            } else if ball.position[1] > HOOK_FROM && ball.position[1] < HEAD_PIN {
                ball.velocity[0] += aim.spin * hook * step;
            }
            if !is_in_gutter && ball.position[0].abs() > HALF_WIDTH {
                is_in_gutter = true;
                ball.position[0] = GUTTER * ball.position[0].signum();
            }
            for (number, body) in bodies.iter_mut().enumerate() {
                if body.is_gone {
                    continue;
                }
                let speed = body.velocity[0].hypot(body.velocity[1]);
                if number > 0 && speed > 0.0 {
                    let slower = (speed - PIN_FRICTION * step).max(0.0) / speed;
                    body.velocity = body.velocity.map(|value| value * slower);
                }
                for axis in 0..2 {
                    body.position[axis] += body.velocity[axis] * step;
                }
                if number > 0 && body.position[0].abs() > WALL {
                    body.position[0] = body.position[0].clamp(-WALL, WALL);
                    body.velocity[0] *= -0.5;
                }
                body.is_gone = body.position[1] > PIT;
            }
            for a in 0..bodies.len() {
                if a == 0 && is_in_gutter {
                    continue;
                }
                for b in a + 1..bodies.len() {
                    if collide(&mut bodies, a, b) && throw.clacks.last() != Some(&frame) {
                        throw.clacks.push(frame);
                    }
                }
            }
        }
        let mut moved = Vec::new();
        for (number, body) in bodies.iter().enumerate() {
            let now = millimeters(body.position);
            let is_pin_standing = number > 0 && !body.has_fallen;
            if now != shown[number] && !is_pin_standing {
                moved.extend([number as i32, now[0], now[1]]);
                shown[number] = now;
            }
        }
        throw.frames.push(moved);
        let is_still = |body: &Body| body.is_gone || body.velocity == [0.0; 2];
        if bodies.iter().all(is_still) {
            break;
        }
    }
    for (is_standing, body) in standing.iter_mut().zip(&bodies[1..]) {
        *is_standing &= !body.has_fallen;
    }
    throw
}

/// Returns whether they hit each other
fn collide(bodies: &mut [Body], a: usize, b: usize) -> bool {
    let (from, to) = (bodies[a], bodies[b]);
    if from.is_gone || to.is_gone {
        return false;
    }
    let radius = |number: usize, body: &Body| match number {
        0 => BALL_RADIUS,
        _ if body.has_fallen => FALLEN_RADIUS,
        _ => PIN_RADIUS,
    };
    let mass = |number: usize| if number == 0 { BALL_MASS } else { PIN_MASS };
    let apart = [0, 1].map(|axis| to.position[axis] - from.position[axis]);
    let distance = apart[0].hypot(apart[1]);
    if distance == 0.0 || distance >= radius(a, &from) + radius(b, &to) {
        return false;
    }
    // Pins are round, heavier at the bottom, and tumble: they never leave quite straight
    let (sin, cos) = rand::random_range(-WOBBLE..WOBBLE).sin_cos();
    let [x, y] = apart.map(|value| value / distance);
    let normal = [x * cos - y * sin, x * sin + y * cos];
    let closing: f64 = (0..2)
        .map(|axis| (from.velocity[axis] - to.velocity[axis]) * normal[axis])
        .sum();
    // Fallen pins are larger all of a sudden: they aren't pushed out of each other
    if closing <= 0.05 {
        return false;
    }
    let push = closing * (1.0 + BOUNCE) / (1.0 / mass(a) + 1.0 / mass(b));
    for axis in 0..2 {
        bodies[a].velocity[axis] -= push / mass(a) * normal[axis];
        bodies[b].velocity[axis] += push / mass(b) * normal[axis];
    }
    for number in [a, b] {
        bodies[number].has_fallen |= number > 0;
    }
    true
}

/// Methods return whether something changed
impl Lane {
    pub fn view(&self) -> View<'_> {
        View {
            players: self
                .players
                .iter()
                .map(|player| PlayerView {
                    id: player.id,
                    member: &player.member,
                    frames: &player.frames,
                    totals: totals(&player.frames),
                })
                .collect(),
            turn: self.turn().map(|index| self.players[index].id),
            standing: self.standing,
        }
    }

    /// Whoever is in the middle of a frame, or has played the fewest: who comes later catches up
    fn turn(&self) -> Option<usize> {
        let is_throwing = |player: &Player| player.frames_done() < player.frames.len();
        self.players.iter().position(is_throwing).or_else(|| {
            (0..self.players.len())
                .filter(|index| self.players[*index].frames_done() < FRAMES)
                .min_by_key(|index| self.players[*index].frames_done())
        })
    }

    pub fn is_playing(&self) -> bool {
        !self.players.is_empty() && self.turn().is_some()
    }

    pub fn has(&self, id: u64) -> bool {
        self.players.iter().any(|player| player.id == id)
    }

    pub fn join(&mut self, id: u64, member: &DiscordProfile, now: Instant) -> bool {
        let is_playing = |player: &Player| player.member.user_id == member.user_id;
        if self.players.len() >= MAX_PLAYERS || self.has(id) || self.players.iter().any(is_playing)
        {
            return false;
        }
        self.players.push(Player {
            id,
            member: member.clone(),
            frames: Vec::new(),
        });
        self.wait_from(now);
        true
    }

    pub fn leave(&mut self, id: u64, now: Instant) -> bool {
        let Some(index) = self.players.iter().position(|player| player.id == id) else {
            return false;
        };
        if self.turn() == Some(index) {
            self.standing = [true; PINS];
        }
        self.players.remove(index);
        self.wait_from(now);
        true
    }

    /// By a player, also in the middle of a game
    pub fn new_game(&mut self, id: u64, now: Instant) -> bool {
        // Not while the pins of the last throw still fall on the website
        let can_start = self.has(id) && self.is_ready(now);
        if can_start {
            for player in &mut self.players {
                player.frames.clear();
            }
            self.standing = [true; PINS];
            self.ready_at = Some(now);
        }
        can_start
    }

    /// The frame of who does nothing, by someone else
    pub fn skip(&mut self, id: u64, now: Instant) -> bool {
        let is_late = self
            .ready_at
            .is_some_and(|ready_at| now.saturating_duration_since(ready_at) >= SKIP_AFTER);
        let Some(turn) = self.turn() else {
            return false;
        };
        let can_skip = is_late && self.has(id) && self.players[turn].id != id;
        if can_skip {
            while !self.players[turn].add(0) {}
            self.standing = [true; PINS];
            self.ready_at = Some(now);
        }
        can_skip
    }

    pub fn throw(&mut self, id: u64, aim: Aim, now: Instant) -> Option<Throw> {
        let turn = self.turn()?;
        let Aim {
            from,
            to,
            power,
            spin,
        } = aim;
        let is_valid = [from, to, power, spin]
            .iter()
            .all(|value| value.is_finite());
        if self.players[turn].id != id || !is_valid || !self.is_ready(now) {
            return None;
        }
        let power = power.clamp(0.0, 1.0);
        // Nobody throws the same twice, the less so the harder they throw
        let miss = 0.015 + 0.035 * power * power;
        let miss = rand::random_range(-miss..miss) + rand::random_range(-miss..miss);
        let aim = Aim {
            from: from.clamp(-MAX_FROM, MAX_FROM),
            to: to.clamp(-MAX_AIM, MAX_AIM) + miss,
            power,
            spin: spin.clamp(-1.0, 1.0),
        };
        let before = self.count_standing();
        let throw = roll(&mut self.standing, aim);
        let took = Duration::from_secs_f64(throw.frames.len() as f64 / FRAMES_PER_SECOND as f64);
        self.ready_at = Some(now + took + SWEEP);
        let fell = before - self.count_standing();
        if self.players[turn].add(fell) || self.count_standing() == 0 {
            self.standing = [true; PINS];
        }
        Some(throw)
    }

    fn count_standing(&self) -> u8 {
        self.standing
            .iter()
            .filter(|is_standing| **is_standing)
            .count() as u8
    }

    fn is_ready(&self, now: Instant) -> bool {
        self.ready_at.is_none_or(|ready_at| now >= ready_at)
    }

    /// For [`SKIP_AFTER`], and not before the end of a throw
    fn wait_from(&mut self, now: Instant) {
        self.ready_at = Some(self.ready_at.map_or(now, |ready_at| ready_at.max(now)));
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

    const AIM: Aim = Aim {
        from: 0.0,
        to: 0.0,
        power: 0.6,
        spin: 0.0,
    };

    fn player(frames: &[&[u8]]) -> Vec<Vec<u8>> {
        frames.iter().map(|rolls| rolls.to_vec()).collect()
    }

    #[test]
    fn strikes_and_spares_count_what_comes_next() {
        assert_eq!(totals(&player(&[&[3, 4], &[5]])), [7]);
        assert_eq!(totals(&player(&[&[10], &[3, 4], &[6, 4]])), [17, 24]);
        assert!(totals(&player(&[&[10], &[10]])).is_empty());
        let mut perfect = vec![vec![10]; 9];
        perfect.push(vec![10, 10, 10]);
        assert_eq!(totals(&perfect).last(), Some(&300));
        let mut spares = vec![vec![5, 5]; 9];
        spares.push(vec![5, 5, 5]);
        assert_eq!(totals(&spares).last(), Some(&150));
        assert!(is_done(9, &[3, 4]) && !is_done(9, &[3, 7]) && !is_done(9, &[10, 2]));
        assert!(is_done(0, &[10]) && !is_done(0, &[3]));
    }

    #[test]
    fn the_ball_knocks_pins_over_and_ends_in_the_pit() {
        let pins = |to: f64, spin: f64| {
            let counts = (0..15).map(|_| {
                let mut standing = [true; PINS];
                let throw = roll(&mut standing, Aim { to, spin, ..AIM });
                let last = throw.frames.iter().flat_map(|moved| moved.chunks(3));
                let ball = last.filter(|moved| moved[0] == 0).last().unwrap();
                assert!(ball[2] > 19_000, "{ball:?}");
                standing.iter().filter(|standing| !**standing).count()
            });
            counts.sum::<usize>() as f64 / 15.0
        };
        assert_eq!(pin_spot(0), [0.0, HEAD_PIN]);
        assert!(pin_spot(9)[0] > 0.45 && pin_spot(6)[0] < -0.45);
        assert!(pins(0.06, 0.0) > 7.0);
        // Two pins stand at the edge. Then there's the gutter
        assert!((0.5..5.0).contains(&pins(0.45, 0.0)));
        assert_eq!(pins(0.8, 0.0), 0.0);
        // Towards the gutter, and back to the middle
        assert!(pins(0.06 + HOOK * 0.5, -0.5) > 6.0);
    }

    #[test]
    fn people_take_turns_and_late_ones_catch_up() {
        let mut now = Instant::now();
        let mut lane = Lane::default();
        assert!(lane.join(1, &member(1), now) && !lane.join(1, &member(1), now));
        assert!(lane.join(2, &member(2), now) && !lane.join(3, &member(2), now));
        assert!(lane.throw(2, AIM, now).is_none());
        let invalid = Aim {
            power: f64::NAN,
            ..AIM
        };
        assert!(lane.throw(1, invalid, now).is_none());
        let gutter = Aim { to: 0.9, ..AIM };
        assert!(lane.throw(1, gutter, now).is_some());
        // The ball still rolls
        assert!(lane.throw(1, gutter, now).is_none());
        let mut throw = |lane: &mut Lane, id| {
            now += Duration::from_secs(12);
            lane.throw(id, gutter, now).is_some()
        };
        assert!(!throw(&mut lane, 2) && throw(&mut lane, 1));
        assert!(!throw(&mut lane, 1) && throw(&mut lane, 2));
        // Someone comes in the middle of a frame, and has one to catch up with
        assert!(lane.join(3, &member(3), Instant::now()));
        assert!(throw(&mut lane, 2) && throw(&mut lane, 3) && throw(&mut lane, 3));
        assert_eq!(lane.view().turn, Some(1));

        let late = Instant::now() + Duration::from_secs(600);
        assert!(!lane.skip(1, late) && lane.skip(2, late));
        assert_eq!(lane.view().turn, Some(2));
        assert!(lane.leave(2, late) && !lane.leave(2, late));
        assert_eq!(lane.view().turn, Some(3));
        for player in &mut lane.players {
            player.frames = vec![vec![0, 0]; FRAMES];
        }
        assert_eq!(lane.view().turn, None);
        assert!(lane.throw(3, AIM, late + SKIP_AFTER).is_none());
        assert!(lane.new_game(3, late + SKIP_AFTER));
        assert_eq!(lane.view().turn, Some(1));
        assert_eq!(
            serde_json::to_value(lane.view()).unwrap()["players"][0]["totals"],
            serde_json::json!([])
        );
    }
}
