//! Laser tag, in a hall of its own behind a door of the arena. The website moves people, and says
//! who they hit. This has the round, the points and whose vest is dark, and moves the bots, which
//! fill the empty places: they find their way around the same walls as on the website.
//!
//! With more than a few people there are two teams, else it's everyone for themselves. Nobody is ever
//! out: whoever is hit can't shoot for a moment, then can't be hit for another one.
// ponytail: what a shot hits is whatever the website says, within reason. It's among friends

use std::{collections::BTreeMap, f32::consts::PI, sync::LazyLock};

use globibot_core::{serenity::all::UserId, storage::DiscordProfile};
use itertools::Itertools;
use rand::{random_bool, random_range, seq::SliceRandom};
use serde::Serialize;

pub const STEPS_PER_SECOND: u32 = 20;
/// Of steps between two messages with where the bots are
pub const SENT_EVERY: u32 = 2;
const STEP: f32 = 1.0 / STEPS_PER_SECOND as f32;

/// The middle of the hall in the scene. Same on the website, like all the places below, which are
/// seen from there
pub const HALL_Z: f32 = -5500.0;
const HALF_WIDTH: f32 = 22.0;
const HALF_DEPTH: f32 = 16.0;

const HIGH: f32 = 3.2;
const LOW: f32 = 1.1;
/// From west to east, from north to south, and how high. The other half of the hall is the same,
/// turned around its middle. A test compares them with the ones of the website
#[rustfmt::skip]
const WALLS: [[f32; 5]; 18] = [
    [-17.2, -16.8, -3.5, 3.5, HIGH],
    [-17.0, -11.0, -8.2, -7.8, HIGH],
    [-11.2, -10.8, -12.5, -7.8, HIGH],
    [-17.0, -13.0, 7.8, 8.2, HIGH],
    [-13.2, -12.8, 3.5, 8.2, HIGH],
    [-12.7, -12.3, -4.5, 0.5, HIGH],
    [-8.2, -7.8, -5.0, -1.0, HIGH],
    [-8.2, -3.5, -5.2, -4.8, HIGH],
    [-8.5, -8.1, 3.0, 11.0, HIGH],
    [-4.8, -1.0, 8.8, 9.2, HIGH],
    [-6.0, -5.6, -13.0, -8.5, HIGH],
    [-1.2, 1.2, -1.2, 1.2, HIGH],
    [-15.2, -13.8, -12.7, -11.3, LOW],
    [-5.6, -3.2, 1.8, 2.4, LOW],
    [-2.4, -1.8, -9.0, -6.6, LOW],
    [-15.2, -13.8, 11.3, 12.7, LOW],
    [-19.6, -18.2, -9.6, -9.0, LOW],
    [-5.4, -3.4, 12.6, 13.2, LOW],
];
/// Of each team: a light on top of a column
const BASES: [[f32; 2]; 2] = [[-20.3, 0.0], [20.3, 0.0]];
const HALF_BASE: f32 = 0.5;
const BASE_LIGHT: f32 = 2.4;
/// Same on the website, a bit less far there
const BASE_REACH: f32 = 13.0;
const BASE_SECONDS: f32 = 3.0;
/// In front of the base in the west. The ones in the east are across from them
const TEAM_PLACES: [[f32; 2]; 5] = [
    [-20.0, -5.0],
    [-20.0, 5.0],
    [-18.6, -2.2],
    [-18.6, 2.2],
    [-20.0, 9.0],
];
/// All around
const SOLO_PLACES: [[f32; 2]; 6] = [
    [-20.0, -5.0],
    [20.0, 5.0],
    [0.0, -14.4],
    [0.0, 14.4],
    [-14.5, 14.4],
    [14.5, -14.4],
];

const MAX_PLAYERS: usize = 10;
/// With bots, when there are fewer
const MIN_PLAYERS: usize = 6;
/// Of people. With more there are teams
const MAX_SOLO: usize = 3;

const GATHER_SECONDS: f32 = 25.0;
/// Once someone doesn't want to wait
const START_SECONDS: f32 = 3.0;
const PLAY_SECONDS: f32 = 180.0;
const OVER_SECONDS: f32 = 20.0;
const DARK_SECONDS: f32 = 3.0;
/// After that
const SAFE_SECONDS: f32 = 2.0;
/// Between two shots of someone. The website makes them wait a bit more
const SHOT_SECONDS: f32 = 0.15;
const HIT_POINTS: u32 = 100;
const BASE_POINTS: u32 = 500;

/// Of ids: far from the ones of connections
const FIRST_BOT: u64 = 1 << 40;
const BOT_NAMES: [&str; MAX_PLAYERS] = [
    "Zappy",
    "Lil Photon",
    "Sir Beams",
    "Disco",
    "Blinky",
    "Pew Pew",
    "Neon",
    "Watt",
    "Lasagna",
    "Volt",
];
const BOT_SPEED: f32 = 3.7;
/// Before their first shot at someone they see
const BOT_REACTION: f32 = 0.55;
const BOT_SIGHT: f32 = 24.0;
const EYES: f32 = 1.55;

type Point = [f32; 2];

fn distance(a: Point, b: Point) -> f32 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}

/// Of who looks from `from` to `to`: characters look towards -z at 0
fn yaw_to(from: Point, to: Point) -> f32 {
    (from[0] - to[0]).atan2(from[1] - to[1])
}

fn turned(yaw: f32, to: f32, share: f32) -> f32 {
    yaw + ((to - yaw + PI).rem_euclid(2.0 * PI) - PI) * share
}

/// Both halves
fn walls() -> impl Iterator<Item = [f32; 5]> {
    WALLS
        .into_iter()
        .flat_map(|[west, east, north, south, height]| {
            [
                [west, east, north, south, height],
                [-east, -west, -south, -north, height],
            ]
        })
}

/// How far from the middle of a bot anything is. People can be closer
const BODY: f32 = 0.4;

/// Whether a bot can stand there
fn is_free(at: Point) -> bool {
    is_free_for(BODY, at)
}

fn is_free_for(body: f32, [x, z]: Point) -> bool {
    let is_in = |[west, east, north, south]: [f32; 4]| {
        x > west - body && x < east + body && z > north - body && z < south + body
    };
    x.abs() < HALF_WIDTH - body
        && z.abs() < HALF_DEPTH - body
        && !walls().any(|[west, east, north, south, _]| is_in([west, east, north, south]))
        && !BASES
            .iter()
            .any(|[x, z]| is_in([x - HALF_BASE, x + HALF_BASE, z - HALF_BASE, z + HALF_BASE]))
}

/// Whether nothing is between two points, each with its height
fn sees(from: Point, from_height: f32, to: Point, to_height: f32) -> bool {
    !walls().any(|[west, east, north, south, height]| {
        // The part of the way that's between each pair of sides
        let mut part = (0.0_f32, 1.0_f32);
        for (start, end, low, high) in [
            (from[0], to[0], west, east),
            (from[1], to[1], north, south),
            (from_height, to_height, 0.0, height),
        ] {
            let way = end - start;
            if way.abs() < 1e-6 {
                if start < low || start > high {
                    return false;
                }
                continue;
            }
            let (a, b) = ((low - start) / way, (high - start) / way);
            part = (part.0.max(a.min(b)), part.1.min(a.max(b)));
        }
        part.0 < part.1
    })
}

/// To find ways: from the north-west corner, row by row
const CELL: f32 = 0.5;
const COLUMNS: usize = (2.0 * HALF_WIDTH / CELL) as usize;
const ROWS: usize = (2.0 * HALF_DEPTH / CELL) as usize;
static FREE_CELLS: LazyLock<Vec<bool>> = LazyLock::new(|| {
    (0..COLUMNS * ROWS)
        .map(|cell| is_free(point_of(cell)))
        .collect()
});

fn point_of(cell: usize) -> Point {
    let [column, row] = [cell % COLUMNS, cell / COLUMNS].map(|i| (i as f32 + 0.5) * CELL);
    [column - HALF_WIDTH, row - HALF_DEPTH]
}

/// The closest one, without a wall in between when there can be
fn free_cell_at(point: Point) -> usize {
    let free = || (0..COLUMNS * ROWS).filter(|&cell| FREE_CELLS[cell]);
    let around =
        |&cell: &usize| distance(point_of(cell), point) < 1.5 && is_straight(point, point_of(cell));
    let mut cells = free().filter(around).collect_vec();
    if cells.is_empty() {
        cells = free().collect();
    }
    cells
        .into_iter()
        .min_by(|&a, &b| distance(point_of(a), point).total_cmp(&distance(point_of(b), point)))
        .expect("The hall isn't full")
}

fn is_straight(from: Point, to: Point) -> bool {
    let steps = (distance(from, to) / 0.2).ceil() as usize;
    (1..=steps).all(|i| {
        let share = i as f32 / steps as f32;
        is_free([
            from[0] + (to[0] - from[0]) * share,
            from[1] + (to[1] - from[1]) * share,
        ])
    })
}

/// From corner to corner, the last one first. Without `from`
fn find_way(from: Point, to: Point) -> Vec<Point> {
    let (start, goal) = (free_cell_at(from), free_cell_at(to));
    // By cell, the one after it. From the goal, for the way to be in order
    let mut after = vec![usize::MAX; COLUMNS * ROWS];
    after[goal] = goal;
    let mut next = vec![goal];
    let mut read = 0;
    while let Some(&cell) = next.get(read) {
        read += 1;
        if cell == start {
            break;
        }
        let column = cell % COLUMNS;
        let neighbors = [
            (column > 0).then(|| cell - 1),
            (column + 1 < COLUMNS).then_some(cell + 1),
            cell.checked_sub(COLUMNS),
            Some(cell + COLUMNS).filter(|&cell| cell < COLUMNS * ROWS),
        ];
        for neighbor in neighbors.into_iter().flatten() {
            if FREE_CELLS[neighbor] && after[neighbor] == usize::MAX {
                after[neighbor] = cell;
                next.push(neighbor);
            }
        }
    }
    if after[start] == usize::MAX {
        return Vec::new();
    }
    let cells = std::iter::successors(Some(start), |&cell| {
        Some(after[cell]).filter(|&next| next != cell)
    });
    let points = cells.map(point_of).collect_vec();
    // Straight wherever it's possible
    let mut way = Vec::new();
    let mut at = from;
    let mut i = 0;
    while i < points.len() {
        let far = (i..points.len())
            .rev()
            .find(|&far| is_straight(at, points[far]))
            .unwrap_or(i);
        at = points[far];
        way.push(at);
        i = far + 1;
    }
    way.reverse();
    way
}

/// Of someone in the hall, seen from its middle
#[derive(Debug, Clone, Copy)]
pub struct Place {
    pub x: f32,
    pub z: f32,
    pub is_crouching: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    /// Nobody is there
    Waiting,
    /// They look around, and can already try their blaster
    Ready,
    Playing,
    Over,
}

#[derive(Debug)]
struct Bot {
    at: Point,
    yaw: f32,
    /// The next corner is the last one
    way: Vec<Point>,
    /// Who they shoot at, and for how long they've seen them
    enemy: Option<(u64, f32)>,
    /// When they shoot next
    shoots_at: f32,
    /// To the left or to the right, while they shoot
    side: f32,
    /// How long they've aimed at a base
    base_for: f32,
}

impl Bot {
    fn at([x, z, yaw]: [f32; 3]) -> Self {
        Self {
            at: [x, z],
            yaw,
            way: Vec::new(),
            enemy: None,
            shoots_at: 0.0,
            side: 1.0,
            base_for: 0.0,
        }
    }
}

#[derive(Debug)]
struct Player {
    /// Of their connection
    id: u64,
    name: String,
    /// `None` for bots, which have `bot` instead
    user_id: Option<UserId>,
    bot: Option<Bot>,
    /// When everyone is for themselves each has their own
    team: usize,
    /// Where they start, and how they're turned
    place: [f32; 3],
    score: u32,
    shots: u32,
    hits: u32,
    /// How often they were hit
    tagged: u32,
    bases: u32,
    /// How often they hit each one
    victims: BTreeMap<u64, u32>,
    last_shot: f32,
    /// Since when they've been on
    lit_at: f32,
    /// They took a base since then
    has_base: bool,
}

impl Player {
    fn new(id: u64, name: String, user_id: Option<UserId>) -> Self {
        Self {
            id,
            name,
            user_id,
            bot: None,
            team: 0,
            place: [0.0; 3],
            score: 0,
            shots: 0,
            hits: 0,
            tagged: 0,
            bases: 0,
            victims: BTreeMap::new(),
            last_shot: 0.0,
            // Nobody is safe from the start
            lit_at: -SAFE_SECONDS,
            has_base: false,
        }
    }

    fn is_dark(&self, clock: f32) -> bool {
        clock < self.lit_at
    }

    fn can_be_hit(&self, clock: f32) -> bool {
        clock >= self.lit_at + SAFE_SECONDS
    }
}

#[derive(Debug, Serialize)]
struct PlayerView<'a> {
    id: u64,
    name: &'a str,
    user_id: Option<UserId>,
    team: usize,
    place: [f32; 3],
    score: u32,
    shots: u32,
    hits: u32,
    tagged: u32,
    bases: u32,
    /// Until their vest is on again, and until they can be hit
    dark_ms: u32,
    safe_ms: u32,
    has_base: bool,
    /// Who they hit the most, and how often
    favorite: Option<(u64, u32)>,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    phase: Phase,
    /// Another one is another start: everyone goes to their place
    round: u32,
    left_ms: u32,
    has_teams: bool,
    team_scores: [u32; 2],
    players: Vec<PlayerView<'a>>,
}

/// What everyone sees of a shot. Where it went is in the scene
#[derive(Debug, Serialize)]
pub struct Shot {
    by: u64,
    to: [f32; 3],
    pub hit: Option<u64>,
}

/// Of a bot: its id, where it is in the scene, how it's turned
pub type BotView = (u64, f32, f32, f32);

#[derive(Debug, Default)]
pub struct Step {
    pub shots: Vec<Shot>,
    /// More than where the bots are
    pub has_changed: bool,
}

// ponytail: rounds aren't saved, a restart ends them
#[derive(Debug)]
pub struct LaserTag {
    phase: Phase,
    round: u32,
    /// In seconds, since the first one came in
    clock: f32,
    until: f32,
    has_teams: bool,
    team_scores: [u32; 2],
    players: Vec<Player>,
}

impl Default for LaserTag {
    fn default() -> Self {
        Self {
            phase: Phase::Waiting,
            round: 0,
            clock: 0.0,
            until: 0.0,
            has_teams: false,
            team_scores: [0; 2],
            players: Vec::new(),
        }
    }
}

fn team_place(team: usize, index: usize) -> [f32; 3] {
    let [x, z] = TEAM_PLACES[index % TEAM_PLACES.len()];
    // Towards the other base
    match team {
        0 => [x, z, -PI / 2.0],
        _ => [-x, -z, PI / 2.0],
    }
}

fn solo_place(index: usize) -> [f32; 3] {
    let at = SOLO_PLACES[index % SOLO_PLACES.len()];
    [at[0], at[1], yaw_to(at, [0.0, 0.0])]
}

impl LaserTag {
    pub fn is_running(&self) -> bool {
        self.phase != Phase::Waiting
    }

    pub fn is_playing(&self) -> bool {
        self.phase == Phase::Playing
    }

    pub fn view(&self) -> View<'_> {
        let ms = |until: f32| ((until - self.clock).max(0.0) * 1000.0) as u32;
        View {
            phase: self.phase,
            round: self.round,
            left_ms: ms(self.until),
            has_teams: self.has_teams,
            team_scores: self.team_scores,
            players: self
                .players
                .iter()
                .map(|player| PlayerView {
                    id: player.id,
                    name: &player.name,
                    user_id: player.user_id,
                    team: player.team,
                    place: player.place,
                    score: player.score,
                    shots: player.shots,
                    hits: player.hits,
                    tagged: player.tagged,
                    bases: player.bases,
                    dark_ms: ms(player.lit_at),
                    safe_ms: ms(player.lit_at + SAFE_SECONDS),
                    has_base: player.has_base,
                    favorite: player
                        .victims
                        .iter()
                        .max_by_key(|(_, times)| **times)
                        .map(|(id, times)| (*id, *times)),
                })
                .collect(),
        }
    }

    pub fn bots(&self) -> Vec<BotView> {
        let bots = self.players.iter();
        bots.filter_map(|player| {
            let Bot { at, yaw, .. } = player.bot.as_ref()?;
            let round = |value: f32| (value * 100.0).round() / 100.0;
            Some((player.id, round(at[0]), round(at[1] + HALL_Z), round(*yaw)))
        })
        .collect()
    }

    fn people(&self) -> usize {
        self.players.iter().filter(|p| p.bot.is_none()).count()
    }

    fn index_of(&self, id: u64) -> Option<usize> {
        self.players.iter().position(|player| player.id == id)
    }

    /// Before a round, for the next one once it's over, or instead of a bot
    pub fn join(&mut self, id: u64, member: &DiscordProfile) -> bool {
        let is_in = self.index_of(id).is_some();
        if is_in && self.phase != Phase::Over || !is_in && self.people() >= MAX_PLAYERS {
            return false;
        }
        let person = Player::new(id, member.username.clone(), Some(member.user_id));
        match self.phase {
            Phase::Playing => return self.take_place(person),
            Phase::Waiting => {
                self.clock = 0.0;
                self.gather();
            }
            // Whoever is still there plays again
            Phase::Over => self.gather(),
            Phase::Ready => {}
        }
        if !is_in {
            self.players.push(person);
        }
        self.line_up();
        true
    }

    fn gather(&mut self) {
        self.phase = Phase::Ready;
        self.until = self.clock + GATHER_SECONDS;
        self.round += 1;
        self.has_teams = false;
        self.team_scores = [0; 2];
        self.players.retain(|player| player.bot.is_none());
        for player in &mut self.players {
            *player = Player::new(player.id, player.name.clone(), player.user_id);
        }
    }

    /// While they wait for the others
    fn line_up(&mut self) {
        for (i, player) in self.players.iter_mut().enumerate() {
            player.team = i;
            player.place = team_place(i % 2, i / 2);
        }
    }

    /// Of a bot, in a round that goes on
    fn take_place(&mut self, mut person: Player) -> bool {
        let people_in = |team: usize| {
            let players = self.players.iter();
            players
                .filter(|p| p.bot.is_none() && p.team == team)
                .count()
        };
        let bots = self.players.iter().positions(|p| p.bot.is_some());
        let Some(index) = bots.min_by_key(|&i| people_in(self.players[i].team)) else {
            return false;
        };
        let bot = &self.players[index];
        person.team = bot.team;
        person.place = bot.place;
        // They have to see where they are first
        person.lit_at = self.clock;
        person.last_shot = self.clock;
        self.players[index] = person;
        true
    }

    pub fn start(&mut self, id: u64) -> bool {
        let can_start = self.phase == Phase::Ready
            && self.index_of(id).is_some()
            && self.until > self.clock + START_SECONDS;
        if can_start {
            self.until = self.clock + START_SECONDS;
        }
        can_start
    }

    pub fn leave(&mut self, id: u64) -> bool {
        let Some(index) = self.index_of(id) else {
            return false;
        };
        if self.people() == 1 {
            // The bots don't play alone
            *self = Self {
                round: self.round,
                ..Self::default()
            };
        } else if self.is_playing() {
            let left = &self.players[index];
            let (team, place) = (left.team, left.place);
            self.players[index] = self.new_bot(team, place);
        } else {
            self.players.remove(index);
            if self.phase == Phase::Ready {
                self.line_up();
            }
        }
        true
    }

    fn new_bot(&self, team: usize, place: [f32; 3]) -> Player {
        let mut free = (0..MAX_PLAYERS)
            .filter(|&i| self.index_of(FIRST_BOT + i as u64).is_none())
            .collect_vec();
        free.shuffle(&mut rand::rng());
        // There are as many as places
        let i = free.first().copied().unwrap_or_default();
        Player {
            team,
            place,
            bot: Some(Bot::at(place)),
            ..Player::new(FIRST_BOT + i as u64, BOT_NAMES[i].to_string(), None)
        }
    }

    fn begin(&mut self) {
        self.phase = Phase::Playing;
        self.until = self.clock + PLAY_SECONDS;
        self.round += 1;
        let people = self.players.len();
        self.has_teams = people > MAX_SOLO;
        let count = people.max(MIN_PLAYERS).next_multiple_of(2);
        // Not always with the same people
        self.players.shuffle(&mut rand::rng());
        for i in 0..count {
            let (team, place) = if self.has_teams {
                (i % 2, team_place(i % 2, i / 2))
            } else {
                (i, solo_place(i))
            };
            if i < people {
                let player = &mut self.players[i];
                (player.team, player.place) = (team, place);
            } else {
                let bot = self.new_bot(team, place);
                self.players.push(bot);
            }
        }
    }

    /// Where it went, and who it hit there according to the website
    pub fn shoot(&mut self, id: u64, to: [f32; 3], target: Option<u64>) -> Option<Shot> {
        let clock = self.clock;
        let index = self.index_of(id)?;
        let player = &mut self.players[index];
        let can_shoot = matches!(self.phase, Phase::Ready | Phase::Playing)
            && !player.is_dark(clock)
            && clock >= player.last_shot + SHOT_SECONDS
            && to.iter().all(|at| at.is_finite());
        if !can_shoot {
            return None;
        }
        player.last_shot = clock;
        let hit = target.filter(|&target| self.tag(index, target));
        if self.is_playing() {
            self.players[index].shots += 1;
        }
        Some(Shot { by: id, to, hit })
    }

    /// False when they can't be hit
    fn tag(&mut self, by: usize, target: u64) -> bool {
        let clock = self.clock;
        let team = self.players[by].team;
        let is_playing = self.is_playing();
        let found = self.players.iter_mut().find(|player| player.id == target);
        let Some(target) = found.filter(|it| is_playing && it.team != team && it.can_be_hit(clock))
        else {
            return false;
        };
        target.lit_at = clock + DARK_SECONDS;
        target.tagged += 1;
        target.has_base = false;
        let id = target.id;
        let player = &mut self.players[by];
        player.hits += 1;
        *player.victims.entry(id).or_default() += 1;
        self.add_points(by, HIT_POINTS);
        true
    }

    fn add_points(&mut self, by: usize, points: u32) {
        let player = &mut self.players[by];
        player.score += points;
        if self.has_teams {
            self.team_scores[player.team] += points;
        }
    }

    /// The one of the other team, once until they're hit
    pub fn take_base(&mut self, id: u64, at: Option<Place>) -> bool {
        let clock = self.clock;
        let Some(index) = self.index_of(id) else {
            return false;
        };
        let player = &self.players[index];
        let is_close = at.is_some_and(|Place { x, z, .. }| {
            self.has_teams && distance([x, z], BASES[1 - player.team]) < BASE_REACH + 1.0
        });
        let can_take = self.is_playing()
            && is_close
            && !player.has_base
            // Our clock may be a bit behind theirs
            && clock >= player.lit_at + BASE_SECONDS - 0.3;
        if can_take {
            self.players[index].has_base = true;
            self.players[index].bases += 1;
            self.add_points(index, BASE_POINTS);
        }
        can_take
    }

    /// `place_of` people. `None` when they aren't in the hall
    pub fn step(&mut self, place_of: impl Fn(u64) -> Option<Place>) -> Step {
        self.clock += STEP;
        let mut step = Step::default();
        if self.clock >= self.until {
            step.has_changed = true;
            match self.phase {
                Phase::Ready => self.begin(),
                Phase::Playing => {
                    self.phase = Phase::Over;
                    self.until = self.clock + OVER_SECONDS;
                }
                Phase::Over | Phase::Waiting => {
                    *self = Self {
                        round: self.round,
                        ..Self::default()
                    }
                }
            }
        }
        if self.is_playing() {
            for index in 0..self.players.len() {
                // Out of `self`, for the rest to be read meanwhile
                if let Some(mut bot) = self.players[index].bot.take() {
                    self.move_bot(index, &mut bot, &place_of, &mut step);
                    self.players[index].bot = Some(bot);
                }
            }
        }
        step
    }

    fn move_bot(
        &mut self,
        index: usize,
        bot: &mut Bot,
        place_of: &impl Fn(u64) -> Option<Place>,
        step: &mut Step,
    ) {
        let clock = self.clock;
        let me = &self.players[index];
        let is_dark = me.is_dark(clock);
        let mut seen = None::<(f32, u64, Point, bool)>;
        for other in self.players.iter().filter(|_| !is_dark) {
            if other.team == me.team || !other.can_be_hit(clock) {
                continue;
            }
            let place = match &other.bot {
                Some(Bot { at: [x, z], .. }) => Some(Place {
                    x: *x,
                    z: *z,
                    is_crouching: false,
                }),
                None => place_of(other.id),
            };
            let Some(Place { x, z, is_crouching }) = place else {
                continue;
            };
            let far = distance(bot.at, [x, z]);
            let aside = turned(0.0, yaw_to(bot.at, [x, z]) - bot.yaw, 1.0).abs();
            let height = if is_crouching { 0.8 } else { 1.25 };
            let is_seen = far < BOT_SIGHT
                && seen.is_none_or(|(closest, ..)| far < closest)
                // Behind them they only hear who is close
                && (aside < 1.2 || far < 3.0)
                && sees(bot.at, EYES, [x, z], height);
            if is_seen {
                seen = Some((far, other.id, [x, z], is_crouching));
            }
        }

        if let Some((far, id, at, is_crouching)) = seen {
            bot.base_for = 0.0;
            // From somewhere else, once they don't see anyone anymore
            bot.way.clear();
            let seen_for = match bot.enemy {
                Some((enemy, seen_for)) if enemy == id => seen_for + STEP,
                _ => 0.0,
            };
            bot.enemy = Some((id, seen_for));
            bot.yaw = turned(bot.yaw, yaw_to(bot.at, at), 0.35);
            // Around them, one way then the other
            if random_bool(f64::from(STEP) * 0.9) {
                bot.side = -bot.side;
            }
            let (sin, cos) = bot.yaw.sin_cos();
            let ahead = if far > 9.0 { 0.6 } else { 0.0 };
            let pace = BOT_SPEED * 0.55 * STEP;
            let next = [
                bot.at[0] + (cos * bot.side - sin * ahead) * pace,
                bot.at[1] + (-sin * bot.side - cos * ahead) * pace,
            ];
            if is_free(next) {
                bot.at = next;
            } else {
                bot.side = -bot.side;
            }
            if seen_for < BOT_REACTION || clock < bot.shoots_at {
                return;
            }
            bot.shoots_at = clock + random_range(0.6..1.25);
            let chance = (0.6 - 0.018 * far).max(0.15) * if is_crouching { 0.7 } else { 1.0 };
            let is_hit = random_bool(f64::from(chance)) && self.tag(index, id);
            self.players[index].shots += 1;
            // Else right next to them, and further
            let height = if is_crouching { 0.8 } else { 1.25 };
            let to = if is_hit {
                [at[0], height, at[1]]
            } else {
                let miss = random_range(0.5..1.1) * if random_bool(0.5) { 1.0 } else { -1.0 };
                [at[0] + cos * miss, height + 0.2, at[1] - sin * miss]
            };
            step.shots.push(Shot {
                by: self.players[index].id,
                to: [to[0], to[1], to[2] + HALL_Z],
                hit: is_hit.then_some(id),
            });
            step.has_changed |= is_hit;
            return;
        }
        bot.enemy = None;

        let base = BASES[1 - me.team.min(1)];
        let aims_at_base = self.has_teams
            && !is_dark
            && !me.has_base
            && distance(bot.at, base) < BASE_REACH - 3.0
            && sees(bot.at, EYES, base, BASE_LIGHT);
        if aims_at_base {
            bot.yaw = turned(bot.yaw, yaw_to(bot.at, base), 0.3);
            bot.base_for += STEP;
            if bot.base_for >= BASE_SECONDS {
                bot.base_for = 0.0;
                let [x, z] = bot.at;
                let at = Place {
                    x,
                    z,
                    is_crouching: false,
                };
                step.has_changed |= self.take_base(self.players[index].id, Some(at));
                step.shots.push(Shot {
                    by: self.players[index].id,
                    to: [base[0], BASE_LIGHT, base[1] + HALL_Z],
                    hit: None,
                });
            }
            return;
        }
        bot.base_for = 0.0;

        if bot.way.is_empty() {
            let wants_base = self.has_teams && !me.has_base && random_bool(0.12);
            let goal = if wants_base {
                base
            } else {
                // Rather where people meet
                let wide = if random_bool(0.6) { 0.55 } else { 0.95 };
                [
                    random_range(-HALF_WIDTH..HALF_WIDTH) * wide,
                    random_range(-HALF_DEPTH..HALF_DEPTH) * 0.95,
                ]
            };
            bot.way = find_way(bot.at, goal);
        }
        let mut left = BOT_SPEED * STEP;
        while let Some(&next) = bot.way.last() {
            let far = distance(bot.at, next);
            if far > 0.01 {
                bot.yaw = turned(bot.yaw, yaw_to(bot.at, next), 0.2);
            }
            if far > left {
                bot.at[0] += (next[0] - bot.at[0]) * left / far;
                bot.at[1] += (next[1] - bot.at[1]) * left / far;
                break;
            }
            bot.at = next;
            left -= far;
            bot.way.pop();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64) -> DiscordProfile {
        serde_json::from_value(serde_json::json!({
            "user_id": id.to_string(),
            "username": format!("Person {id}"),
            "avatar_url": null,
        }))
        .unwrap()
    }

    fn started(people: u64) -> LaserTag {
        let mut game = LaserTag::default();
        for id in 1..=people {
            assert!(game.join(id, &member(id)));
        }
        assert!(game.start(1));
        while !game.is_playing() {
            game.step(|_| None);
        }
        game
    }

    fn wait(game: &mut LaserTag, seconds: f32) {
        for _ in 0..(seconds / STEP).ceil() as u32 {
            game.clock += STEP;
        }
    }

    #[test]
    fn walls_are_the_ones_of_the_website() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../web/src/routes/plugins/llm/lore-museum/laser-hall.ts"
        );
        // Not where only the plugin is built
        let Ok(text) = std::fs::read_to_string(path) else {
            return;
        };
        let walls = text.split("const WALLS").nth(1).unwrap();
        let walls = &walls[walls.find("= [").unwrap() + 3..walls.find("\n];").unwrap()];
        let numbers = walls
            .replace("HIGH", &HIGH.to_string())
            .replace("LOW", &LOW.to_string())
            .split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-'))
            .filter_map(|number| number.parse::<f32>().ok())
            .collect_vec();
        assert_eq!(numbers, WALLS.concat());
    }

    #[test]
    fn everywhere_can_be_reached() {
        let start = team_place(0, 0);
        let places = [0, 1]
            .into_iter()
            .flat_map(|team| (0..5).map(move |i| team_place(team, i)))
            .chain((0..6).map(solo_place));
        for [x, z, _] in places {
            assert!(is_free([x, z]), "{x} {z}");
        }
        for cell in (0..COLUMNS * ROWS).step_by(7).filter(|&c| FREE_CELLS[c]) {
            let goal = point_of(cell);
            let way = find_way([start[0], start[1]], goal);
            assert!(way.first().is_some_and(|&end| distance(end, goal) < 0.01));
        }
        // Nobody is seen from the other base
        let across = team_place(1, 0);
        assert!(!sees(
            [start[0], start[1]],
            EYES,
            [across[0], across[1]],
            1.25
        ));
        // Low walls hide who crouches behind them
        assert!(sees([-14.5, -10.0], EYES, [-14.5, -14.0], 1.25));
        assert!(!sees([-14.5, -10.0], EYES, [-14.5, -13.2], 0.8));
    }

    #[test]
    fn few_people_play_for_themselves_and_more_in_teams() {
        let game = started(2);
        assert!(!game.has_teams);
        assert_eq!(game.players.len(), 6);
        assert!(game.players.iter().map(|p| p.team).all_unique());

        let game = started(5);
        assert!(game.has_teams);
        assert_eq!(game.players.len(), 6);
        assert_eq!(game.players.iter().filter(|p| p.team == 0).count(), 3);

        let mut game = started(1);
        assert!(game.join(9, &member(9)));
        assert_eq!((game.players.len(), game.people()), (6, 2));
        assert!(game.leave(9));
        assert_eq!((game.players.len(), game.people()), (6, 1));
        assert!(game.leave(1));
        assert!(!game.is_running());
    }

    #[test]
    fn whoever_is_hit_goes_dark_then_is_safe() {
        let mut game = started(4);
        let team = |game: &LaserTag, id| game.players[game.index_of(id).unwrap()].team;
        let enemy = (2..=4).find(|&id| team(&game, id) != team(&game, 1));
        let enemy = enemy.expect("Four people are two against two");
        let friend = (2..=4).find(|&id| team(&game, id) == team(&game, 1));
        let to = [0.0; 3];
        wait(&mut game, 1.0);
        assert_eq!(game.shoot(1, to, friend).unwrap().hit, None);
        // Too soon
        assert!(game.shoot(1, to, Some(enemy)).is_none());
        wait(&mut game, 0.3);
        assert_eq!(game.shoot(1, to, Some(enemy)).unwrap().hit, Some(enemy));
        assert!(game.shoot(enemy, to, Some(1)).is_none());
        wait(&mut game, DARK_SECONDS);
        // They can shoot again before they can be hit
        assert_eq!(game.shoot(1, to, Some(enemy)).unwrap().hit, None);
        assert_eq!(game.shoot(enemy, to, Some(1)).unwrap().hit, Some(1));
        let view = serde_json::to_value(game.view()).unwrap();
        assert_eq!(view["team_scores"], serde_json::json!([100, 100]));

        // Not from the other side of the hall, and once
        wait(&mut game, DARK_SECONDS + BASE_SECONDS);
        let [x, z] = BASES[1 - team(&game, 1)];
        let near = |far: f32| {
            Some(Place {
                x: x - x.signum() * far,
                z,
                is_crouching: false,
            })
        };
        assert!(!game.take_base(1, near(30.0)));
        assert!(game.take_base(1, near(8.0)));
        assert!(!game.take_base(1, near(8.0)));
    }

    #[test]
    fn bots_play_by_themselves() {
        for people in [1, 4] {
            let mut game = started(people);
            let mut shots = 0;
            while game.is_playing() {
                shots += game.step(|_| None).shots.len();
                for bot in game.players.iter().filter_map(|p| p.bot.as_ref()) {
                    // Around corners they cut a bit
                    assert!(is_free_for(BODY - 0.1, bot.at), "{:?}", bot.at);
                }
            }
            let hits: u32 = game.players.iter().map(|p| p.hits).sum();
            println!(
                "{people}: {shots} shots, {hits} hits, {:?}",
                game.team_scores
            );
            assert!(hits > 3);
            assert!(hits < shots as u32);
            assert_eq!(game.phase, Phase::Over);
            // Then everyone goes, or plays again
            assert!(game.join(1, &member(1)));
            assert_eq!(game.phase, Phase::Ready);
            assert_eq!(game.players.len(), people as usize);
        }
    }

    /// Someone who stands still in the open gets hit, but not all the time
    #[test]
    fn bots_are_beatable() {
        let mut game = started(1);
        while game.is_playing() {
            game.step(|_| {
                Some(Place {
                    x: 0.0,
                    z: 5.0,
                    is_crouching: false,
                })
            });
        }
        let tagged = game.players[game.index_of(1).unwrap()].tagged;
        println!("tagged {tagged} times");
        assert!((3..34).contains(&tagged));
    }
}
