//! The darts of the Movie House: one board, one game at a time. The website says where a dart
//! lands, everything else is decided here.
//!
//! 301: down to exactly zero, with a double or the bullseye as the last dart. Going below, to zero
//! with anything else, or to 1 ends the turn and takes its points back.

use std::{
    collections::BTreeMap,
    f32::consts::PI,
    time::{Duration, Instant},
};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

const START: u16 = 301;
const DARTS_PER_TURN: usize = 3;
/// Same limit on the website
const MAX_PLAYERS: usize = 4;
/// Then the others can skip them. Same on the website
const SKIP_AFTER: Duration = Duration::from_secs(20);
/// On the wall next to the board
const SHOWN_RECORDS: usize = 5;

/// Clockwise from the top
const SECTORS: [u16; 20] = [
    20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];
// Where the rings end, with the outer edge of the doubles at 1. A bit wider than on a real board.
// Same on the website
const BULL: f32 = 0.05;
const OUTER_BULL: f32 = 0.115;
const TREBLE: (f32, f32) = (0.56, 0.64);
const DOUBLE: (f32, f32) = (0.92, 1.0);

pub const DARTS_KEY: &str = "latest";

/// Kept forever, by who finished a game at least once
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Records(BTreeMap<UserId, Record>);

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Record {
    member: DiscordProfile,
    /// Against someone
    wins: u32,
    /// The fewest darts they finished with, also alone
    best: u32,
}

impl StorageValue for Records {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_darts";
}

#[derive(Debug, Default)]
pub struct Darts {
    pub records: Records,
    // ponytail: not saved, a restart ends the game
    players: Vec<Player>,
    /// Whose turn it is, by index
    turn: usize,
    turn_since: Option<Instant>,
    /// In the board: the last turn's stay until the next one's first
    thrown: Vec<Dart>,
    thrown_by: Option<u64>,
    is_turn_over: bool,
    is_bust: bool,
    winner: Option<u64>,
    /// Since the plugin started, for the website to notice new ones
    throws: u32,
}

#[derive(Debug, Clone, Serialize)]
struct Player {
    /// Their connection, like visitors
    id: u64,
    member: DiscordProfile,
    left: u16,
    #[serde(skip)]
    left_before_turn: u16,
    #[serde(skip)]
    darts: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
struct Dart {
    /// From the middle of the board, to the right and up
    x: f32,
    y: f32,
    points: u16,
    /// Like "T20"
    field: String,
}

/// What everyone in the house sees
#[derive(Debug, Serialize)]
pub struct View<'a> {
    players: &'a [Player],
    /// The connection of whose turn it is
    turn: Option<u64>,
    thrown: &'a [Dart],
    thrown_by: Option<u64>,
    is_turn_over: bool,
    is_bust: bool,
    winner: Option<u64>,
    throws: u32,
    records: Vec<&'a Record>,
}

fn dart_at(x: f32, y: f32) -> Dart {
    let distance = x.hypot(y);
    let sector = (x.atan2(y) / (2.0 * PI) * 20.0).round().rem_euclid(20.0) as usize % 20;
    let number = SECTORS[sector];
    let is_in = |(from, to): (f32, f32)| (from..=to).contains(&distance);
    let (points, field) = if distance <= BULL {
        (50, "Bull".to_string())
    } else if distance <= OUTER_BULL {
        (25, "25".to_string())
    } else if is_in(TREBLE) {
        (3 * number, format!("T{number}"))
    } else if is_in(DOUBLE) {
        (2 * number, format!("D{number}"))
    } else if distance < DOUBLE.0 {
        (number, number.to_string())
    } else {
        (0, "Miss".to_string())
    };
    Dart {
        x,
        y,
        points,
        field,
    }
}

impl Dart {
    /// What a game can end with. The bullseye is the double of the 25
    fn is_double(&self) -> bool {
        self.field == "Bull" || self.field.starts_with('D')
    }
}

impl View<'_> {
    pub fn has_winner(&self) -> bool {
        self.winner.is_some()
    }
}

/// Methods return whether something changed
impl Darts {
    pub fn new(records: Records) -> Self {
        Self {
            records,
            ..Self::default()
        }
    }

    pub fn view(&self) -> View<'_> {
        View {
            players: &self.players,
            turn: self.players.get(self.turn).map(|player| player.id),
            thrown: &self.thrown,
            thrown_by: self.thrown_by,
            is_turn_over: self.is_turn_over,
            is_bust: self.is_bust,
            winner: self.winner,
            throws: self.throws,
            records: self
                .records
                .0
                .values()
                .sorted_by_key(|record| (std::cmp::Reverse(record.wins), record.best))
                .take(SHOWN_RECORDS)
                .collect(),
        }
    }

    /// At any time: whoever comes late has everything left to score
    pub fn join(&mut self, id: u64, member: &DiscordProfile, now: Instant) -> bool {
        let is_playing =
            |player: &Player| player.id == id || player.member.user_id == member.user_id;
        if self.players.len() >= MAX_PLAYERS || self.players.iter().any(is_playing) {
            return false;
        }
        self.players.push(Player {
            id,
            member: member.clone(),
            left: START,
            left_before_turn: START,
            darts: 0,
        });
        if self.players.len() == 1 {
            self.restart(0, now);
        }
        true
    }

    /// Also when they leave the house
    pub fn leave(&mut self, id: u64, now: Instant) -> bool {
        let Some(index) = self.players.iter().position(|player| player.id == id) else {
            return false;
        };
        self.players.remove(index);
        if index < self.turn {
            self.turn -= 1;
        } else if index == self.turn {
            self.start_turn(index, now);
        }
        if self.winner == Some(id) {
            self.restart(self.turn, now);
        }
        true
    }

    /// By any player, also in the middle of a game. Another one starts
    pub fn new_game(&mut self, id: u64, now: Instant) -> bool {
        let is_playing = self.players.iter().any(|player| player.id == id);
        if is_playing {
            self.restart(self.turn + 1, now);
        }
        is_playing
    }

    /// The turn of who does nothing, by one of the others
    pub fn skip(&mut self, id: u64, now: Instant) -> bool {
        let is_other = self
            .players
            .iter()
            .enumerate()
            .any(|(i, player)| player.id == id && i != self.turn);
        let is_late = self
            .turn_since
            .is_some_and(|since| now.duration_since(since) >= SKIP_AFTER);
        let can_skip = is_other && is_late && self.winner.is_none();
        if can_skip {
            self.start_turn(self.turn + 1, now);
        }
        can_skip
    }

    pub fn throw(&mut self, id: u64, x: f32, y: f32, now: Instant) -> bool {
        let player_count = self.players.len();
        let Some(player) = self.players.get_mut(self.turn) else {
            return false;
        };
        // Whoever throws next to the board hits the wall around it
        let is_near = |at: f32| at.is_finite() && at.abs() <= 2.0;
        if player.id != id || self.winner.is_some() || !is_near(x) || !is_near(y) {
            return false;
        }
        if self.is_turn_over {
            self.thrown.clear();
            self.is_turn_over = false;
            self.is_bust = false;
        }
        let dart = dart_at(x, y);
        let points = dart.points;
        let is_double = dart.is_double();
        self.thrown.push(dart);
        self.thrown_by = Some(id);
        self.throws = self.throws.wrapping_add(1);
        self.turn_since = Some(now);
        player.darts += 1;

        match player.left.checked_sub(points) {
            Some(0) if is_double => player.left = 0,
            // No double is worth 1
            Some(0 | 1) | None => {
                player.left = player.left_before_turn;
                self.is_bust = true;
            }
            Some(left) => player.left = left,
        }
        if player.left == 0 {
            self.winner = Some(id);
            self.is_turn_over = true;
            let record = self
                .records
                .0
                .entry(player.member.user_id)
                .or_insert_with(|| Record {
                    member: player.member.clone(),
                    wins: 0,
                    best: player.darts,
                });
            record.member = player.member.clone();
            record.best = record.best.min(player.darts);
            record.wins += u32::from(player_count > 1);
        } else if self.is_bust || self.thrown.len() == DARTS_PER_TURN {
            self.start_turn(self.turn + 1, now);
        }
        true
    }

    /// `turn` can be one too far: then it's the first one's
    fn start_turn(&mut self, turn: usize, now: Instant) {
        self.turn = turn.checked_rem(self.players.len()).unwrap_or(0);
        self.turn_since = Some(now);
        self.is_turn_over = true;
        if let Some(player) = self.players.get_mut(self.turn) {
            player.left_before_turn = player.left;
        }
    }

    fn restart(&mut self, turn: usize, now: Instant) {
        for player in &mut self.players {
            player.left = START;
            player.darts = 0;
        }
        self.thrown.clear();
        self.thrown_by = None;
        self.is_bust = false;
        self.winner = None;
        self.start_turn(turn, now);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    const T20: (f32, f32) = (0.0, 0.6);
    const MISS: (f32, f32) = (1.5, 0.0);

    fn game(players: u64) -> (Darts, Instant) {
        let now = Instant::now();
        let mut darts = Darts::default();
        for id in 1..=players {
            assert!(darts.join(id, &member(id), now));
        }
        (darts, now)
    }

    fn left(darts: &Darts) -> Vec<u16> {
        darts.players.iter().map(|player| player.left).collect()
    }

    #[test]
    fn fields_are_where_they_are_on_a_board() {
        let field = |x: f32, y: f32| dart_at(x, y).field;
        assert_eq!(field(0.0, 0.0), "Bull");
        assert_eq!(field(0.08, 0.0), "25");
        assert_eq!(field(0.0, 0.6), "T20");
        assert_eq!(field(0.0, 0.95), "D20");
        assert_eq!(field(0.0, -0.3), "3");
        // On the right and on the left
        assert_eq!(field(0.6, 0.0), "T6");
        assert_eq!(field(-0.95, 0.0), "D11");
        // Right next to the 20, on both sides
        assert_eq!(field(0.1, 0.3), "1");
        assert_eq!(field(-0.1, 0.3), "5");
        assert_eq!(field(0.0, 1.01), "Miss");
        assert_eq!(dart_at(0.0, 0.6).points, 60);
    }

    #[test]
    fn turns_have_three_darts_and_busts_take_them_back() {
        let (mut darts, now) = game(2);
        let mut throw = |id, (x, y): (f32, f32)| darts.throw(id, x, y, now);
        assert!(!throw(2, T20));
        assert!(!throw(1, (f32::NAN, 0.0)));
        for _ in 0..3 {
            assert!(throw(1, T20));
        }
        assert!(!throw(1, T20));
        for _ in 0..3 {
            throw(2, MISS);
        }
        // 121, 61, then 1: too little for a double
        throw(1, T20);
        assert_eq!(left(&darts), [61, 301]);
        darts.throw(1, 0.0, 0.6, now);
        assert_eq!(left(&darts), [121, 301]);
        assert!(darts.is_bust && darts.view().turn == Some(2));
        // They stay in the board until the next one
        assert_eq!(darts.thrown.len(), 2);
        darts.throw(2, 0.0, 0.6, now);
        assert_eq!((darts.thrown.len(), darts.is_bust), (1, false));
    }

    #[test]
    fn games_end_on_a_double_or_the_bullseye() {
        let after = |left, (x, y): (f32, f32)| {
            let (mut darts, now) = game(2);
            darts.players[0].left = left;
            darts.players[0].left_before_turn = left;
            darts.throw(1, x, y, now);
            (darts.players[0].left, darts.is_bust, darts.winner)
        };
        let (d20, single_20, bull, outer_bull) = ((0.0, 0.95), (0.0, 0.3), (0.0, 0.0), (0.08, 0.0));
        assert_eq!(after(40, d20), (0, false, Some(1)));
        assert_eq!(after(50, bull), (0, false, Some(1)));
        for (left, at) in [
            (20, single_20),
            (60, T20),
            (25, outer_bull),
            (21, single_20),
            (39, d20),
        ] {
            assert_eq!(after(left, at), (left, true, None));
        }
        assert_eq!(after(22, single_20), (2, false, None));
    }

    #[test]
    fn whoever_gets_to_zero_wins_and_is_remembered() {
        for (players, wins) in [(1, 0), (2, 1)] {
            let (mut darts, now) = game(players);
            darts.players[0].left = 100;
            darts.throw(1, 0.0, 0.0, now);
            assert!(darts.winner.is_none());
            darts.throw(1, 0.0, 0.0, now);
            assert_eq!(darts.winner, Some(1));
            assert!(!darts.throw(1, 0.0, 0.0, now));
            let record = &darts.records.0[&UserId::new(1)];
            assert_eq!((record.wins, record.best), (wins, 2));

            // As it's saved
            let json = serde_json::to_string(&darts.records).unwrap();
            let records: Records = serde_json::from_str(&json).unwrap();
            assert_eq!(records.0.len(), 1);

            assert!(!darts.new_game(9, now));
            assert!(darts.new_game(1, now));
            assert!(left(&darts).iter().all(|left| *left == START));
            assert_eq!(darts.view().turn, Some(players));
            assert!(darts.winner.is_none() && darts.thrown.is_empty());
        }
    }

    #[test]
    fn people_come_and_go() {
        let (mut darts, now) = game(4);
        assert!(!darts.join(5, &member(5), now));
        assert!(darts.leave(4, now));
        // Already there, in another tab
        assert!(!darts.join(5, &member(1), now));

        darts.throw(1, 0.0, 0.6, now);
        assert!(!darts.skip(2, now));
        let later = now + SKIP_AFTER;
        assert!(!darts.skip(1, later));
        assert!(darts.skip(2, later));
        assert_eq!((left(&darts)[0], darts.view().turn), (241, Some(2)));

        // Whoever comes after them is next
        assert!(darts.leave(2, now));
        assert_eq!(darts.view().turn, Some(3));
        assert!(darts.leave(1, now));
        assert_eq!(darts.view().turn, Some(3));
        assert!(darts.leave(3, now) && !darts.leave(3, now));
        assert_eq!(darts.view().turn, None);
        assert!(darts.join(6, &member(6), now) && darts.throw(6, 0.0, 0.6, now));
    }
}
