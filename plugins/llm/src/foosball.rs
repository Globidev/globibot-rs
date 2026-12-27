//! The foosball of the gaming house. The ball moves here, for both players to see the same: the
//! website sends where their hands are, and gets where everything is 30 times a second.
//!
//! A side without a player belongs to the house, which plays well enough to train.

use globibot_core::storage::DiscordProfile;
use rand::random_range;
use serde::Serialize;

pub const STEPS_PER_SECOND: u32 = 60;
/// Of steps between two messages
pub const SENT_EVERY: u32 = 2;

// In meters from the middle of the table. Same on the website
const HALF_LENGTH: f32 = 0.65;
const HALF_WIDTH: f32 = 0.33;
const HALF_GOAL: f32 = 0.11;
const BALL_RADIUS: f32 = 0.022;
/// How far rods slide, both ways
const REACH: f32 = 0.1;
/// Their place, their side and how many men they have
const RODS: [(f32, usize, usize); 6] = [
    (-0.5, 0, 1),
    (-0.3, 0, 3),
    (-0.1, 1, 3),
    (0.1, 0, 3),
    (0.3, 1, 3),
    (0.5, 1, 1),
];
const BETWEEN_MEN: f32 = 0.2;

const GOALS_TO_WIN: u8 = 5;
const HAND_SPEED: f32 = 2.5;
const HOUSE_SPEED: f32 = 0.08;
const KICK_SECONDS: f32 = 0.14;
const KICK_AGAIN_SECONDS: f32 = 0.32;
const SERVE_SECONDS: f32 = 1.2;
/// Where nobody reaches it
const STUCK_SECONDS: f32 = 2.5;

#[derive(Debug, Clone, Serialize)]
struct Player {
    /// Their connection, like visitors
    id: u64,
    member: DiscordProfile,
}

#[derive(Debug, Clone, Default)]
struct Side {
    wanted: f32,
    at: f32,
    /// Since the last one started
    kicked_for: f32,
    wants_kick: bool,
}

impl Side {
    fn is_kicking(&self) -> bool {
        self.kicked_for < KICK_SECONDS
    }
}

/// The first side is on the left and plays to the right
#[derive(Debug, Default)]
pub struct Foosball {
    // ponytail: not saved, a restart ends the game
    players: [Option<Player>; 2],
    score: [u8; 2],
    winner: Option<usize>,
    sides: [Side; 2],
    ball: [f32; 2],
    velocity: [f32; 2],
    serve_in: f32,
    slow_for: f32,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    players: &'a [Option<Player>; 2],
    score: [u8; 2],
    winner: Option<usize>,
}

/// In millimeters
#[derive(Debug, Serialize)]
pub struct Moment {
    ball: [i32; 2],
    rods: [i32; 2],
    kicks: [bool; 2],
}

/// Most methods return whether the view changed
impl Foosball {
    pub fn view(&self) -> View<'_> {
        View {
            players: &self.players,
            score: self.score,
            winner: self.winner,
        }
    }

    pub fn moment(&self) -> Moment {
        let millimeters = |meters: f32| (meters * 1000.0).round() as i32;
        Moment {
            ball: self.ball.map(millimeters),
            rods: [0, 1].map(|side| millimeters(self.sides[side].at)),
            kicks: [0, 1].map(|side| self.sides[side].is_kicking()),
        }
    }

    pub fn is_running(&self) -> bool {
        self.winner.is_none() && self.players.iter().any(Option::is_some)
    }

    fn side_of(&self, id: u64) -> Option<usize> {
        let is_theirs = |player: &Option<Player>| player.as_ref().is_some_and(|p| p.id == id);
        self.players.iter().position(is_theirs)
    }

    /// A new game starts with whoever comes
    pub fn join(&mut self, id: u64, member: &DiscordProfile) -> bool {
        let is_playing =
            |player: &Player| player.id == id || player.member.user_id == member.user_id;
        let free = self.players.iter().position(Option::is_none);
        let Some(side) = free.filter(|_| !self.players.iter().flatten().any(is_playing)) else {
            return false;
        };
        self.players[side] = Some(Player {
            id,
            member: member.clone(),
        });
        self.restart();
        true
    }

    /// The house takes over
    pub fn leave(&mut self, id: u64) -> bool {
        let side = self.side_of(id);
        if let Some(side) = side {
            self.players[side] = None;
        }
        side.is_some()
    }

    pub fn new_game(&mut self, id: u64) -> bool {
        let is_playing = self.side_of(id).is_some();
        if is_playing {
            self.restart();
        }
        is_playing
    }

    /// `at` goes from -1 to 1
    pub fn play(&mut self, id: u64, at: f32, kicks: bool) {
        if let Some(side) = self.side_of(id)
            && at.is_finite()
        {
            let side = &mut self.sides[side];
            side.wanted = at.clamp(-1.0, 1.0) * REACH;
            side.wants_kick |= kicks;
        }
    }

    fn restart(&mut self) {
        self.score = [0, 0];
        self.winner = None;
        self.serve();
    }

    fn serve(&mut self) {
        self.ball = [0.0, random_range(-0.2..0.2)];
        self.velocity = [0.0; 2];
        self.serve_in = SERVE_SECONDS;
        self.slow_for = 0.0;
    }

    /// Returns whether someone scored
    pub fn step(&mut self) -> bool {
        let seconds = 1.0 / STEPS_PER_SECOND as f32;
        for side in 0..2 {
            if self.players[side].is_none() {
                self.play_for_the_house(side);
            }
            let is_house = self.players[side].is_none();
            let side = &mut self.sides[side];
            let step = if is_house { HOUSE_SPEED } else { HAND_SPEED } * seconds;
            side.at += (side.wanted - side.at).clamp(-step, step);
            side.kicked_for += seconds;
            if side.wants_kick && side.kicked_for > KICK_AGAIN_SECONDS {
                side.kicked_for = 0.0;
            }
            side.wants_kick = false;
        }
        if self.serve_in > 0.0 {
            self.serve_in -= seconds;
            if self.serve_in <= 0.0 {
                let direction = if rand::random() { 1.0 } else { -1.0 };
                self.velocity = [direction * random_range(0.4..0.6), random_range(-0.4..0.4)];
            }
            return false;
        }
        // Twice: a fast ball could go through a man otherwise
        for _ in 0..2 {
            if let Some(scorer) = self.move_ball(seconds / 2.0) {
                self.score[scorer] += 1;
                if self.score[scorer] >= GOALS_TO_WIN {
                    self.winner = Some(scorer);
                }
                self.serve();
                return true;
            }
        }
        let speed = self.velocity[0].hypot(self.velocity[1]);
        self.slow_for = if speed < 0.12 {
            self.slow_for + seconds
        } else {
            0.0
        };
        if self.slow_for > STUCK_SECONDS {
            self.serve();
        }
        false
    }

    /// Returns the side that scored
    fn move_ball(&mut self, seconds: f32) -> Option<usize> {
        let slower = (-0.45 * seconds).exp();
        for axis in 0..2 {
            self.velocity[axis] *= slower;
            self.ball[axis] += self.velocity[axis] * seconds;
        }
        let limit = HALF_WIDTH - BALL_RADIUS;
        if self.ball[1].abs() > limit {
            self.ball[1] = self.ball[1].clamp(-limit, limit);
            self.velocity[1] = -self.ball[1].signum() * self.velocity[1].abs() * 0.8;
        }
        if self.ball[0].abs() > HALF_LENGTH - BALL_RADIUS {
            if self.ball[1].abs() < HALF_GOAL {
                return Some(if self.ball[0] > 0.0 { 0 } else { 1 });
            }
            let limit = HALF_LENGTH - BALL_RADIUS;
            self.ball[0] = self.ball[0].clamp(-limit, limit);
            self.velocity[0] = -self.ball[0].signum() * self.velocity[0].abs() * 0.8;
        }

        for (rod, side, men) in RODS {
            let forward = if side == 0 { 1.0 } else { -1.0 };
            let Side { at, .. } = self.sides[side];
            // From the closest of its men
            let across = (0..men)
                .map(|man| self.ball[1] - at - (man as f32 - (men - 1) as f32 / 2.0) * BETWEEN_MEN)
                .min_by(|a, b| a.abs().total_cmp(&b.abs()))
                .expect("every rod has men");
            let ahead = (self.ball[0] - rod) * forward;
            if self.sides[side].is_kicking() {
                if (-0.05..0.1).contains(&ahead) && across.abs() < 0.05 {
                    let speed = random_range(2.4..3.2);
                    self.velocity = [
                        forward * speed,
                        across / 0.05 * 1.4 + random_range(-0.1..0.1),
                    ];
                }
            } else if ahead.abs() < 0.04
                && across.abs() < 0.047
                // They let their own shots through
                && self.velocity[0] * forward < 0.0
            {
                self.velocity[0] *= -0.35;
                self.velocity[1] = self.velocity[1] * 0.6 + across * 4.0;
                self.ball[0] = rod + forward * 0.041;
            }
        }
        None
    }

    fn play_for_the_house(&mut self, side: usize) {
        let forward = if side == 0 { 1.0 } else { -1.0 };
        // Its first rod with the ball in front of it
        let ahead = |rod: f32| (self.ball[0] - rod) * forward;
        let own = RODS.iter().filter(|(_, of, _)| *of == side);
        let Some((rod, _, men)) = own
            .filter(|(rod, ..)| ahead(*rod) > -0.05)
            .min_by(|a, b| ahead(a.0).total_cmp(&ahead(b.0)))
        else {
            return;
        };
        let wanted = (0..*men)
            .map(|man| self.ball[1] - (man as f32 - (men - 1) as f32 / 2.0) * BETWEEN_MEN)
            .min_by(|a, b| a.abs().total_cmp(&b.abs()))
            .expect("every rod has men")
            .clamp(-REACH, REACH);
        let is_close = ahead(*rod) < 0.08 && (wanted - self.sides[side].at).abs() < 0.04;
        let kicks = is_close && random_range(0.0..1.0) < 0.12;
        let side = &mut self.sides[side];
        side.wanted = wanted;
        side.wants_kick = kicks;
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

    #[test]
    fn the_house_wins_against_who_does_nothing() {
        let mut lost = 0;
        for _ in 0..10 {
            let mut game = Foosball::default();
            assert!(!game.is_running());
            assert!(game.join(1, &member(1)) && game.is_running());
            game.play(1, 1.0, false);
            // Within 10 minutes
            for _ in 0..STEPS_PER_SECOND * 600 {
                game.step();
                let [x, y] = game.ball;
                assert!(x.abs() <= HALF_LENGTH && y.abs() <= HALF_WIDTH);
                if !game.is_running() {
                    break;
                }
            }
            assert_eq!(game.score[game.winner.unwrap()], GOALS_TO_WIN);
            lost += usize::from(game.winner == Some(1));
        }
        assert!(lost >= 7, "{lost}");
    }

    #[test]
    fn kicks_send_the_ball_away() {
        let mut game = Foosball::default();
        game.join(1, &member(1));
        game.serve_in = 0.0;
        game.sides[0].kicked_for = 1.0;
        game.ball = [0.12, 0.0];
        game.play(1, 0.0, true);
        game.step();
        assert!(game.velocity[0] > 1.0);
        assert!(game.moment().kicks[0]);
        // Not again right away
        game.sides[0].kicked_for = 0.2;
        game.play(1, 0.0, true);
        game.step();
        assert!(!game.moment().kicks[0]);
    }

    #[test]
    fn people_come_and_go() {
        let mut game = Foosball::default();
        assert!(game.join(1, &member(1)));
        assert!(!game.join(2, &member(1)));
        game.score = [3, 2];
        assert!(game.join(2, &member(2)) && game.score == [0, 0]);
        assert!(!game.join(3, &member(3)));
        game.play(2, 5.0, false);
        game.play(3, -1.0, false);
        game.play(2, f32::NAN, false);
        assert_eq!(game.sides[1].wanted, REACH);
        assert!(game.leave(1) && !game.leave(1) && !game.new_game(1));
        assert!(game.is_running() && game.new_game(2));
        assert!(game.join(4, &member(4)) && game.side_of(4) == Some(0));
        assert!(game.leave(4) && game.leave(2) && !game.is_running());
    }
}
