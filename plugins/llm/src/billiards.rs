//! The billiards of the gaming house: 8-ball for two, with friendly rules. The balls roll here: the
//! website gets where they are at every moment of a shot, and only plays it back.
//!
//! Whoever pots one of theirs goes on. The first one potted decides who has which. The 8 comes
//! last, and too early it loses the game. There are no fouls: potting the cue ball ends the turn.

use std::time::{Duration, Instant};

use globibot_core::storage::DiscordProfile;
use serde::Serialize;

// In meters from the middle of the table. Same on the website
const HALF_LENGTH: f64 = 1.2;
const HALF_WIDTH: f64 = 0.6;
const RADIUS: f64 = 0.035;
/// Their middle, and how close to it the middle of a ball falls
const POCKETS: [(f64, f64, f64); 6] = [
    (-HALF_LENGTH, -HALF_WIDTH, 0.085),
    (0.0, -HALF_WIDTH - 0.035, 0.078),
    (HALF_LENGTH, -HALF_WIDTH, 0.085),
    (-HALF_LENGTH, HALF_WIDTH, 0.085),
    (0.0, HALF_WIDTH + 0.035, 0.078),
    (HALF_LENGTH, HALF_WIDTH, 0.085),
];
const MAX_SPEED: f64 = 5.5;
const MIN_SPEED: f64 = 0.3;
const FRICTION: f64 = 0.22;
const DRAG: f64 = 0.25;
const CUSHION_BOUNCE: f64 = 0.75;
const BALL_BOUNCE: f64 = 0.95;

const STEPS_PER_SECOND: usize = 400;
/// Same on the website
const FRAMES_PER_SECOND: usize = 20;
const MAX_SHOT_SECONDS: usize = 20;
/// Then the other one can skip them. Same on the website
const SKIP_AFTER: Duration = Duration::from_secs(40);

const CUE: usize = 0;
const EIGHT: usize = 8;
const BALLS: usize = 16;
const CUE_SPOT: [f64; 2] = [-0.6, 0.0];
/// From the closest to the cue ball, row by row
const RACK: [usize; 15] = [1, 9, 2, 10, 8, 3, 11, 4, 12, 6, 5, 13, 14, 7, 15];

type Balls = [Option<[f64; 2]>; BALLS];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Group {
    Solids,
    Stripes,
}

impl Group {
    fn of(ball: usize) -> Option<Self> {
        match ball {
            1..=7 => Some(Self::Solids),
            9..BALLS => Some(Self::Stripes),
            _ => None,
        }
    }

    fn other(self) -> Self {
        match self {
            Self::Solids => Self::Stripes,
            Self::Stripes => Self::Solids,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
struct Player {
    /// Their connection, like visitors
    id: u64,
    member: DiscordProfile,
    group: Option<Group>,
}

#[derive(Debug)]
pub struct Billiards {
    // ponytail: not saved, a restart ends the game
    players: Vec<Player>,
    turn: usize,
    balls: Balls,
    is_over: bool,
    winner: Option<u64>,
    /// When the balls lie still, for the website too
    ready_at: Option<Instant>,
}

/// What everyone in the house sees between shots
#[derive(Debug, Serialize)]
pub struct View<'a> {
    players: &'a [Player],
    turn: Option<u64>,
    /// By number, the cue ball first. In millimeters
    balls: Vec<Option<[i32; 2]>>,
    is_over: bool,
    winner: Option<u64>,
}

/// From where the balls were before
#[derive(Debug, Default, Serialize)]
pub struct Shot {
    /// For each moment, the ones that moved: number, x and y, again and again
    frames: Vec<Vec<i32>>,
    /// The frame, the number and the pocket
    potted: Vec<(usize, usize, usize)>,
    /// The frames when balls hit each other
    clacks: Vec<usize>,
}

impl Default for Billiards {
    fn default() -> Self {
        Self {
            players: Vec::new(),
            turn: 0,
            balls: rack(),
            is_over: false,
            winner: None,
            ready_at: None,
        }
    }
}

fn millimeters([x, y]: [f64; 2]) -> [i32; 2] {
    [x, y].map(|value| (value * 1000.0).round() as i32)
}

fn rack() -> Balls {
    let mut balls = [None; BALLS];
    balls[CUE] = Some(CUE_SPOT);
    let mut rest = RACK.iter();
    for row in 0..5 {
        for place in 0..=row {
            // Never quite the same break
            let nudge = || rand::random_range(-0.0004..0.0004);
            let x = 0.5 + row as f64 * 0.0625 + nudge();
            let y = (place as f64 - row as f64 / 2.0) * 0.072 + nudge();
            let ball = *rest.next().expect("5 rows have 15 balls");
            balls[ball] = Some([x, y]);
        }
    }
    balls
}

/// Until they all lie still
fn roll(balls: &mut Balls, cue_velocity: [f64; 2]) -> Shot {
    let step = 1.0 / STEPS_PER_SECOND as f64;
    let mut velocities = [[0.0; 2]; BALLS];
    velocities[CUE] = cue_velocity;
    let mut shot = Shot::default();
    let mut shown = balls.map(|ball| ball.map(millimeters));

    for frame in 0..MAX_SHOT_SECONDS * FRAMES_PER_SECOND {
        for _ in 0..STEPS_PER_SECOND / FRAMES_PER_SECOND {
            for (ball, velocity) in balls.iter_mut().zip(&mut velocities) {
                let Some(position) = ball else { continue };
                let speed = velocity[0].hypot(velocity[1]);
                if speed == 0.0 {
                    continue;
                }
                let slower = (speed - (FRICTION + DRAG * speed) * step).max(0.0) / speed;
                for axis in 0..2 {
                    velocity[axis] *= slower;
                    position[axis] += velocity[axis] * step;
                }
            }
            for (number, ball) in balls.iter_mut().enumerate() {
                let Some([x, y]) = *ball else { continue };
                let pocket = POCKETS
                    .iter()
                    .position(|(px, py, reach)| (x - px).hypot(y - py) < *reach);
                if let Some(pocket) = pocket {
                    *ball = None;
                    velocities[number] = [0.0; 2];
                    shot.potted.push((frame, number, pocket));
                    continue;
                }
                let position = ball.as_mut().expect("it's still there");
                for (axis, half) in [HALF_LENGTH, HALF_WIDTH].into_iter().enumerate() {
                    let limit = half - RADIUS;
                    if position[axis].abs() > limit {
                        position[axis] = position[axis].clamp(-limit, limit);
                        // Always back to the middle
                        velocities[number][axis] = -position[axis].signum()
                            * velocities[number][axis].abs()
                            * CUSHION_BOUNCE;
                    }
                }
            }
            for a in 0..BALLS {
                for b in a + 1..BALLS {
                    let (Some(from), Some(to)) = (balls[a], balls[b]) else {
                        continue;
                    };
                    let (dx, dy) = (to[0] - from[0], to[1] - from[1]);
                    let distance = dx.hypot(dy);
                    if distance >= 2.0 * RADIUS || distance == 0.0 {
                        continue;
                    }
                    let normal = [dx / distance, dy / distance];
                    let overlap = 2.0 * RADIUS - distance;
                    let closing: f64 = (0..2)
                        .map(|axis| (velocities[a][axis] - velocities[b][axis]) * normal[axis])
                        .sum();
                    let push = closing.max(0.0) * (1.0 + BALL_BOUNCE) / 2.0;
                    for axis in 0..2 {
                        velocities[a][axis] -= push * normal[axis];
                        velocities[b][axis] += push * normal[axis];
                        let apart = normal[axis] * overlap / 2.0;
                        balls[a].as_mut().expect("just seen")[axis] -= apart;
                        balls[b].as_mut().expect("just seen")[axis] += apart;
                    }
                    if closing > 0.15 && shot.clacks.last() != Some(&frame) {
                        shot.clacks.push(frame);
                    }
                }
            }
        }
        let mut moved = Vec::new();
        for (number, ball) in balls.iter().enumerate() {
            let now = ball.map(millimeters);
            if let Some([x, y]) = now
                && now != shown[number]
            {
                moved.extend([number as i32, x, y]);
            }
            shown[number] = now;
        }
        shot.frames.push(moved);
        if velocities.iter().all(|velocity| *velocity == [0.0; 2]) {
            break;
        }
    }
    shot
}

/// Methods return whether something changed
impl Billiards {
    pub fn view(&self) -> View<'_> {
        View {
            players: &self.players,
            turn: self.players.get(self.turn).map(|player| player.id),
            balls: self
                .balls
                .iter()
                .map(|ball| ball.map(millimeters))
                .collect(),
            is_over: self.is_over,
            winner: self.winner,
        }
    }

    pub fn join(&mut self, id: u64, member: &DiscordProfile, now: Instant) -> bool {
        let is_playing =
            |player: &Player| player.id == id || player.member.user_id == member.user_id;
        if self.players.len() >= 2 || self.players.iter().any(is_playing) {
            return false;
        }
        let group = self.players.first().and_then(|other| other.group);
        self.players.push(Player {
            id,
            member: member.clone(),
            group: group.map(Group::other),
        });
        if self.players.len() == 1 {
            self.restart(0, now);
        }
        true
    }

    pub fn leave(&mut self, id: u64, now: Instant) -> bool {
        let Some(index) = self.players.iter().position(|player| player.id == id) else {
            return false;
        };
        self.players.remove(index);
        self.turn = 0;
        self.wait_from(now);
        true
    }

    /// By a player, also in the middle of a game. The other one breaks
    pub fn new_game(&mut self, id: u64, now: Instant) -> bool {
        let is_playing = self.players.iter().any(|player| player.id == id);
        // Not while the balls of the last shot are still rolling on the website
        let can_start = is_playing && self.is_ready(now);
        if can_start {
            self.restart(self.turn + 1, now);
        }
        can_start
    }

    /// The turn of who does nothing, by the other one
    pub fn skip(&mut self, id: u64, now: Instant) -> bool {
        let is_late = self
            .ready_at
            .is_some_and(|ready_at| now.saturating_duration_since(ready_at) >= SKIP_AFTER);
        let is_other = |(i, player): (usize, &Player)| player.id == id && i != self.turn;
        let can_skip = is_late && !self.is_over && self.players.iter().enumerate().any(is_other);
        if can_skip {
            self.pass_turn();
            self.ready_at = Some(now);
        }
        can_skip
    }

    /// Towards `direction`, with a `power` from 0 to 1
    pub fn shoot(
        &mut self,
        id: u64,
        direction: [f64; 2],
        power: f64,
        now: Instant,
    ) -> Option<Shot> {
        let is_theirs = self.players.get(self.turn).is_some_and(|p| p.id == id);
        let length = direction[0].hypot(direction[1]);
        let is_valid = length.is_finite() && length > 0.001 && power.is_finite();
        if !is_theirs || !is_valid || self.is_over || !self.is_ready(now) {
            return None;
        }
        let speed = MIN_SPEED + power.clamp(0.0, 1.0) * (MAX_SPEED - MIN_SPEED);
        let velocity = direction.map(|value| value / length * speed);
        let shot = roll(&mut self.balls, velocity);
        let rolled = Duration::from_secs_f64(shot.frames.len() as f64 / FRAMES_PER_SECOND as f64);
        self.ready_at = Some(now + rolled);
        let potted: Vec<usize> = shot.potted.iter().map(|(_, ball, _)| *ball).collect();
        self.settle(&potted);
        Some(shot)
    }

    /// The rules
    fn settle(&mut self, potted: &[usize]) {
        let lost_cue = potted.contains(&CUE);
        if self.players[self.turn].group.is_none()
            && let Some(group) = potted.iter().find_map(|ball| Group::of(*ball))
        {
            let turn = self.turn;
            for (i, player) in self.players.iter_mut().enumerate() {
                player.group = Some(if i == turn { group } else { group.other() });
            }
        }
        let group = self.players[self.turn].group;
        if potted.contains(&EIGHT) {
            let is_done = group.is_some()
                && !(0..BALLS).any(|ball| Group::of(ball) == group && self.balls[ball].is_some());
            let other = self.players.get(1 - self.turn).map(|player| player.id);
            self.is_over = true;
            self.winner = if is_done && !lost_cue {
                Some(self.players[self.turn].id)
            } else {
                other
            };
            return;
        }
        if lost_cue {
            self.balls[CUE] = Some(self.free_spot());
        }
        let has_own = potted
            .iter()
            .any(|ball| group.is_some() && Group::of(*ball) == group);
        if !has_own || lost_cue {
            self.pass_turn();
        }
    }

    /// For the cue ball, on its spot or as close as possible
    fn free_spot(&self) -> [f64; 2] {
        let is_free = |spot: &[f64; 2]| {
            let mut others = self.balls.iter().flatten();
            others.all(|ball| (ball[0] - spot[0]).hypot(ball[1] - spot[1]) > 2.0 * RADIUS)
        };
        (0..)
            .map(|i| {
                [
                    CUE_SPOT[0],
                    (i as f64 / 2.0).ceil() * 0.04 * if i % 2 == 0 { 1.0 } else { -1.0 },
                ]
            })
            .find(is_free)
            .expect("16 balls can't fill a table")
    }

    fn is_ready(&self, now: Instant) -> bool {
        self.ready_at.is_none_or(|ready_at| now >= ready_at)
    }

    /// For [`SKIP_AFTER`], and not before the end of a shot
    fn wait_from(&mut self, now: Instant) {
        self.ready_at = Some(self.ready_at.map_or(now, |ready_at| ready_at.max(now)));
    }

    fn pass_turn(&mut self) {
        self.turn = (self.turn + 1) % self.players.len().max(1);
    }

    fn restart(&mut self, turn: usize, now: Instant) {
        self.balls = rack();
        for player in &mut self.players {
            player.group = None;
        }
        self.is_over = false;
        self.winner = None;
        self.turn = turn % self.players.len().max(1);
        self.wait_from(now);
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

    fn game(players: u64) -> (Billiards, Instant) {
        let now = Instant::now();
        let mut game = Billiards::default();
        for id in 1..=players {
            assert!(game.join(id, &member(id), now));
        }
        (game, now)
    }

    /// Only these, and the cue ball in the middle
    fn put(game: &mut Billiards, balls: &[(usize, [f64; 2])]) {
        game.balls = [None; BALLS];
        game.balls[CUE] = Some([0.0, 0.0]);
        for (ball, position) in balls {
            game.balls[*ball] = Some(*position);
        }
    }

    // In line with the pocket in the corner, from the middle of the table
    const CORNER: [f64; 2] = [1.0, 0.5];

    #[test]
    fn a_break_ends_with_everything_on_the_table_or_in_a_pocket() {
        for i in 0..20 {
            let (mut game, now) = game(1);
            let shot = game
                .shoot(1, [1.0, 0.004 * f64::from(i)], 1.0, now)
                .unwrap();
            assert!(
                (20..400).contains(&shot.frames.len()),
                "{}",
                shot.frames.len()
            );
            assert!(!shot.clacks.is_empty());
            let left = game.balls.iter().flatten().collect::<Vec<_>>();
            assert!(left.len() + shot.potted.len() >= BALLS);
            for (a, [x, y]) in left.iter().enumerate() {
                assert!(x.abs() < HALF_LENGTH && y.abs() < HALF_WIDTH);
                for [other_x, other_y] in &left[a + 1..] {
                    assert!((x - other_x).hypot(y - other_y) > 1.9 * RADIUS);
                }
            }
            // It's sent to everyone
            let size = serde_json::to_string(&shot).unwrap().len();
            assert!(size < 60_000, "{size}");
        }
    }

    #[test]
    fn potting_decides_the_groups_and_goes_on() {
        let (mut game, now) = game(2);
        put(
            &mut game,
            &[
                (9, CORNER),
                (10, [-1.0, 0.3]),
                (1, [-1.0, -0.3]),
                (8, [-0.5, 0.4]),
            ],
        );
        assert!(game.shoot(2, CORNER, 0.3, now).is_none());
        assert!(game.shoot(1, [0.0, 0.0], 0.3, now).is_none());
        assert!(game.shoot(1, [f64::NAN, 0.0], 0.3, now).is_none());
        let shot = game.shoot(1, CORNER, 0.35, now).unwrap();
        assert_eq!((shot.potted[0].1, shot.potted[0].2), (9, 5));
        assert_eq!(game.players[0].group, Some(Group::Stripes));
        assert_eq!(game.players[1].group, Some(Group::Solids));
        // The cue ball stopped before the pocket, or was put back and ended the turn
        let kept_turn = shot.potted.len() == 1;
        assert_eq!(game.view().turn, Some(if kept_turn { 1 } else { 2 }));
        // They're still rolling
        assert!(game.shoot(1, CORNER, 0.3, now).is_none());
        assert!(!game.new_game(1, now));

        // Nothing potted: the next one's turn
        let later = now + Duration::from_secs(60);
        game.turn = 0;
        put(&mut game, &[(1, [-1.0, 0.3]), (8, [-0.5, 0.4])]);
        game.shoot(1, [0.0, 1.0], 0.0, later).unwrap();
        assert_eq!(game.view().turn, Some(2));
    }

    #[test]
    fn the_eight_comes_last() {
        for (stripes_left, winner) in [(vec![], 1), (vec![(9, [-1.0, 0.3])], 2)] {
            let (mut game, now) = game(2);
            game.players[0].group = Some(Group::Stripes);
            game.players[1].group = Some(Group::Solids);
            let mut balls = stripes_left;
            balls.extend([(8, [0.0, -0.4]), (1, [-1.0, -0.3])]);
            put(&mut game, &balls);
            // Softly, for the cue ball not to follow it
            game.settle(&[EIGHT]);
            assert!(game.is_over);
            assert_eq!(game.winner, Some(winner));
            assert!(game.shoot(1, CORNER, 0.5, now).is_none());
            assert!(game.new_game(2, now + Duration::from_secs(1)));
            assert!(!game.is_over && game.players[0].group.is_none());
            assert_eq!(game.view().turn, Some(2));
        }
    }

    #[test]
    fn the_cue_ball_comes_back_where_there_is_room() {
        let (mut game, _) = game(2);
        put(&mut game, &[(1, CUE_SPOT), (8, [0.5, 0.0])]);
        game.balls[CUE] = None;
        game.settle(&[CUE]);
        let [x, y] = game.balls[CUE].unwrap();
        assert!(x == CUE_SPOT[0] && y.abs() > 2.0 * RADIUS);
        assert_eq!(game.view().turn, Some(2));
    }

    #[test]
    fn people_come_go_and_fall_asleep() {
        let (mut game, now) = game(2);
        assert!(!game.join(3, &member(3), now));
        assert!(!game.skip(2, now));
        let later = now + SKIP_AFTER;
        assert!(!game.skip(1, later) && game.skip(2, later));
        assert_eq!(game.view().turn, Some(2));
        game.players[1].group = Some(Group::Solids);
        assert!(game.leave(1, now) && !game.leave(1, now));
        assert_eq!(game.view().turn, Some(2));
        assert!(game.join(3, &member(3), now));
        assert_eq!(game.players[1].group, Some(Group::Stripes));
        assert!(game.leave(2, now) && game.leave(3, now));
        assert_eq!(game.view().turn, None);
        assert!(!game.skip(3, later) && game.shoot(3, CORNER, 0.5, later).is_none());
    }
}
