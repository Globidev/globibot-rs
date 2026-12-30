//! Laser tag, in a hall of its own behind a door of the arena: two teams of five on two levels, bots
//! in the empty places. The website moves people, and says who and what they hit. This has the
//! round, the points, who is down, and moves the bots, which find their way around the same pieces
//! as on the website.
//!
//! Whoever is hit is down until they're back at their base. Shots are limited, bases give new ones.
//! Points are for people hit, for a whole team down at once, and for shots at the other base.
// ponytail: what a shot hits is whatever the website says, within reason. It's among friends

use std::{cmp::Reverse, collections::BTreeMap, f32::consts::PI, sync::LazyLock};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use rand::{
    random_bool, random_range,
    seq::{IndexedRandom, SliceRandom},
};
use serde::{Deserialize, Serialize};

pub const STEPS_PER_SECOND: u32 = 20;
/// Of steps between two messages with where the bots are
pub const SENT_EVERY: u32 = 2;
const STEP: f32 = 1.0 / STEPS_PER_SECOND as f32;

/// The middle of the hall in the scene. Same on the website, like all the places below, which are
/// seen from there
pub const HALL_Z: f32 = -5700.0;
const HALF_WIDTH: f32 = 37.0;
const HALF_DEPTH: f32 = 25.0;
/// What people stand on upstairs
const UPSTAIRS: f32 = 3.2;
const SLAB: f32 = 0.2;
const RAIL: f32 = 0.9;
const TALL_WALL: f32 = 5.6;

/// From west to east, from north to south
type Sides = [f32; 4];

/// See `Piece` on the website
#[derive(Debug, Clone, Copy)]
struct Piece {
    sides: Sides,
    bottom: f32,
    top: f32,
    /// Ramps go up towards the east with 1, towards the west with -1
    rises: i8,
    /// Bots stand on it
    is_floor: bool,
}

const fn piece(sides: Sides, bottom: f32, top: f32) -> Piece {
    Piece {
        sides,
        bottom,
        top,
        rises: 0,
        is_floor: false,
    }
}
const fn slab(sides: Sides) -> Piece {
    Piece {
        is_floor: true,
        ..piece(sides, UPSTAIRS - SLAB, UPSTAIRS)
    }
}
const fn ramp_west(sides: Sides) -> Piece {
    Piece {
        rises: -1,
        is_floor: true,
        ..piece(sides, 0.0, UPSTAIRS)
    }
}
const fn ramp_east(sides: Sides) -> Piece {
    Piece {
        rises: 1,
        ..ramp_west(sides)
    }
}
const fn rail(sides: Sides) -> Piece {
    piece(sides, UPSTAIRS, UPSTAIRS + RAIL)
}
const fn high_wall(sides: Sides) -> Piece {
    piece(sides, UPSTAIRS, UPSTAIRS + 2.0)
}
const fn high_crate(sides: Sides) -> Piece {
    piece(sides, UPSTAIRS, UPSTAIRS + 1.0)
}
const fn wall(sides: Sides) -> Piece {
    piece(sides, 0.0, UPSTAIRS - SLAB)
}
const fn tall_wall(sides: Sides) -> Piece {
    piece(sides, 0.0, TALL_WALL)
}
const fn low_crate(sides: Sides) -> Piece {
    piece(sides, 0.0, 1.0)
}
const fn base(sides: Sides) -> Piece {
    piece(sides, 0.0, 2.0)
}

/// The other half of the hall is the same, turned around its middle. A test compares them with the
/// ones of the website
#[rustfmt::skip]
const HALF: [Piece; 103] = [
    slab([-37.0, -28.0, 13.0, 25.0]),
    slab([-28.0, 20.0, 20.5, 25.0]),
    slab([-1.75, 1.75, 5.0, 20.5]),
    slab([-21.0, -15.0, -14.0, -8.0]),
    slab([-19.5, -16.5, -20.5, -14.0]),
    ramp_west([-28.0, -20.5, 14.5, 17.5]),
    ramp_west([20.0, 27.5, 21.3, 24.3]),
    ramp_west([-15.0, -7.5, -12.5, -9.5]),
    ramp_east([-12.5, -5.0, -1.5, 1.5]),
    rail([-37.0, -28.0, 13.0, 13.12]),
    rail([-28.12, -28.0, 13.0, 14.5]),
    rail([-28.12, -28.0, 17.5, 20.5]),
    rail([-28.0, -1.75, 20.5, 20.62]),
    rail([1.75, 16.5, 20.5, 20.62]),
    rail([-1.75, -1.63, 5.0, 20.5]),
    rail([1.63, 1.75, 5.0, 20.5]),
    rail([-5.0, -1.75, 4.88, 5.0]),
    rail([1.75, 5.0, 4.88, 5.0]),
    rail([-5.0, -4.88, 1.5, 5.0]),
    rail([-5.0, -4.88, -5.0, -1.5]),
    rail([-21.0, -19.5, -14.0, -13.88]),
    rail([-16.5, -15.0, -14.0, -13.88]),
    rail([-21.0, -20.88, -14.0, -8.0]),
    rail([-21.0, -15.0, -8.12, -8.0]),
    rail([-15.12, -15.0, -14.0, -12.5]),
    rail([-15.12, -15.0, -9.5, -8.0]),
    rail([-19.5, -19.38, -20.5, -14.0]),
    rail([-16.62, -16.5, -20.5, -14.0]),
    high_wall([-33.0, -32.6, 17.0, 19.5]),
    high_wall([-16.2, -15.8, 20.5, 22.7]),
    high_wall([-6.2, -5.8, 22.8, 25.0]),
    high_wall([8.0, 8.4, 20.5, 22.7]),
    high_crate([-18.6, -17.4, -11.4, -10.6]),
    high_crate([-1.63, -0.3, 12.5, 12.9]),
    wall([-5.0, -4.4, -5.0, -4.4]),
    wall([-5.0, -4.4, 4.4, 5.0]),
    wall([-21.0, -20.4, -14.0, -13.4]),
    wall([-21.0, -20.4, -8.6, -8.0]),
    wall([-15.6, -15.0, -14.0, -13.4]),
    wall([-15.6, -15.0, -8.6, -8.0]),
    wall([-0.3, 0.3, 12.4, 13.0]),
    wall([-30.2, -29.8, -4.0, 4.0]),
    wall([-30.0, -24.0, -10.2, -9.8]),
    wall([-24.2, -23.8, -17.0, -9.8]),
    wall([-33.0, -28.0, -17.2, -16.8]),
    wall([-28.2, -27.8, -22.0, -16.8]),
    wall([-26.0, -25.6, 2.0, 10.0]),
    wall([-22.0, -18.0, -4.2, -3.8]),
    wall([-18.2, -17.8, -4.2, 1.0]),
    wall([-20.0, -14.0, 6.0, 6.4]),
    wall([-14.2, -13.8, 6.0, 12.0]),
    wall([-10.0, -6.0, -6.2, -5.8]),
    wall([-10.2, -9.8, -19.0, -14.5]),
    wall([-10.0, -5.0, -17.2, -16.8]),
    wall([-9.0, -8.6, 9.0, 15.0]),
    wall([-9.0, -4.5, 14.6, 15.0]),
    wall([-32.2, -31.8, 16.0, 21.0]),
    wall([-22.2, -21.8, 21.0, 25.0]),
    wall([-12.0, -11.6, 20.5, 23.0]),
    wall([-4.0, -3.6, 22.0, 25.0]),
    low_crate([-27.0, -25.6, -2.0, -0.6]),
    low_crate([-34.0, -32.4, -8.0, -7.4]),
    low_crate([-15.6, -15.0, -1.4, 1.4]),
    low_crate([-7.0, -5.4, 17.2, 17.8]),
    low_crate([-31.0, -30.4, 9.0, 11.0]),
    low_crate([-8.0, -6.6, -3.6, -3.0]),
    low_crate([-19.0, -17.6, 12.0, 12.6]),
    low_crate([-21.0, -19.6, -19.0, -18.4]),
    low_crate([-18.6, -17.4, -11.4, -10.6]),
    low_crate([-26.0, -24.6, 22.0, 22.6]),
    low_crate([-12.0, -10.8, 17.6, 18.2]),
    wall([-13.8, -11.0, 11.6, 12.0]),
    wall([-25.6, -22.6, 9.6, 10.0]),
    wall([-34.0, -30.0, 6.4, 6.8]),
    wall([-22.2, -21.8, 1.5, 6.4]),
    wall([-21.8, -20.0, 6.0, 6.4]),
    wall([-14.2, -13.8, -20.5, -15.6]),
    wall([-32.2, -31.8, -16.8, -12.8]),
    wall([-27.0, -22.6, -7.0, -6.6]),
    wall([2.0, 2.4, 20.5, 23.0]),
    wall([10.0, 10.4, 22.0, 25.0]),
    wall([15.4, 15.8, 20.5, 23.0]),
    wall([-5.6, -2.2, 8.0, 8.4]),
    wall([-21.0, -20.6, -13.4, -8.6]),
    tall_wall([-17.2, -16.8, 13.5, 20.4]),
    tall_wall([-2.2, -1.8, 8.0, 13.5]),
    tall_wall([1.8, 2.2, 14.5, 19.0]),
    tall_wall([-12.0, -7.0, 3.2, 3.6]),
    tall_wall([-12.2, -11.8, -7.6, -2.6]),
    tall_wall([-5.2, -4.8, -13.8, -8.6]),
    high_wall([-24.0, -23.6, 22.7, 25.0]),
    high_wall([-12.8, -12.4, 22.7, 25.0]),
    high_wall([3.4, 3.8, 22.7, 25.0]),
    high_wall([14.0, 14.4, 22.7, 25.0]),
    high_wall([-21.5, -18.0, 20.46, 20.7]),
    high_wall([-10.0, -7.0, 20.46, 20.7]),
    high_wall([3.5, 6.5, 20.46, 20.7]),
    high_wall([10.8, 13.6, 20.46, 20.7]),
    high_wall([0.3, 1.63, 8.6, 9.0]),
    high_wall([-4.86, -4.6, 2.2, 4.86]),
    high_wall([-4.86, -4.6, -4.86, -2.6]),
    high_wall([-19.5, -16.5, -8.3, -8.04]),
    base([-34.5, -33.5, -0.5, 0.5]),
];
#[rustfmt::skip]
const MIDDLE: [Piece; 3] = [
    slab([-5.0, 5.0, -5.0, 5.0]),
    wall([-0.8, 0.8, -0.8, 0.8]),
    piece([-0.8, 0.8, -0.8, 0.8], UPSTAIRS, UPSTAIRS + 2.4),
];

impl Piece {
    fn turned(self) -> Self {
        let [west, east, north, south] = self.sides;
        Self {
            sides: [-east, -west, -south, -north],
            rises: -self.rises,
            ..self
        }
    }

    fn has(&self, margin: f32, [x, z]: Point) -> bool {
        let [west, east, north, south] = self.sides;
        x > west - margin && x < east + margin && z > north - margin && z < south + margin
    }

    fn top_at(&self, x: f32) -> f32 {
        let [west, east, ..] = self.sides;
        let share = match self.rises {
            0 => return self.top,
            1 => (x - west) / (east - west),
            _ => (east - x) / (east - west),
        };
        self.bottom + (self.top - self.bottom) * share.clamp(0.0, 1.0)
    }

    /// Whether a line goes through it
    fn is_between(&self, from: Point3, to: Point3) -> bool {
        let [west, east, north, south] = self.sides;
        let slope = f32::from(self.rises) * (self.top - self.bottom) / (east - west);
        let lowest = if self.rises < 0 { east } else { west };
        let top = |[x, ..]: Point3| match self.rises {
            0 => self.top,
            _ => self.bottom + slope * (x - lowest),
        };
        // The part of the way that's inside: above 0 at its start and at its end
        let (mut enters, mut leaves) = (0.0_f32, 1.0_f32);
        for (start, end) in [
            (from[0] - west, to[0] - west),
            (east - from[0], east - to[0]),
            (from[2] - north, to[2] - north),
            (south - from[2], south - to[2]),
            (from[1] - self.bottom, to[1] - self.bottom),
            (top(from) - from[1], top(to) - to[1]),
        ] {
            if start < 0.0 && end < 0.0 {
                return false;
            } else if start < 0.0 {
                enters = enters.max(start / (start - end));
            } else if end < 0.0 {
                leaves = leaves.min(start / (start - end));
            }
        }
        enters < leaves
    }
}

static PIECES: LazyLock<Vec<Piece>> = LazyLock::new(|| {
    MIDDLE
        .into_iter()
        .chain(HALF.into_iter().flat_map(|piece| [piece, piece.turned()]))
        .collect()
});

/// Of each team: a light on top of a column
const BASES: [Point; 2] = [[-34.0, 0.0], [34.0, 0.0]];
const BASE_LIGHT: f32 = 2.4;
/// Where whoever is down gets up again, and gets new shots. Same on the website, like the rest here
const HOME_REACH: f32 = 3.5;
const MAX_SHOTS: f32 = 20.0;
/// That a hit at the other base takes, for nobody to stay in front of it. With fewer it doesn't count
const BASE_SHOTS: f32 = 8.0;
/// At their base
const SHOTS_PER_SECOND: f32 = 10.0;
/// In front of the base in the west. The ones in the east are across from them
const TEAM_PLACES: [Point; TEAM_SIZE] = [
    [-32.0, -2.6],
    [-32.0, 2.6],
    [-35.4, -3.0],
    [-35.4, 3.0],
    [-32.0, -5.6],
];
const TEAM_SIZE: usize = 5;
const MAX_PLAYERS: usize = 2 * TEAM_SIZE;

const GATHER_SECONDS: f32 = 25.0;
/// Once someone doesn't want to wait
const START_SECONDS: f32 = 3.0;
const PLAY_SECONDS: f32 = 600.0;
const OVER_SECONDS: f32 = 20.0;
/// Once they're up again, or until they shoot
const SAFE_SECONDS: f32 = 3.0;
/// Between two shots of someone. The website makes them wait a bit more
const SHOT_SECONDS: f32 = 0.15;
/// The first team that has them wins
const GOAL_POINTS: u32 = 300;
const HIT_POINTS: u32 = 5;
const WIPE_POINTS: u32 = 30;
const BASE_POINTS: u32 = 10;
/// Of a base that was hit, until it can be hit again
const BASE_DARK_SECONDS: f32 = 10.0;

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
const BOT_SPEED: f32 = 4.4;
/// On their way home
const BOT_RUN_SPEED: f32 = 5.6;
/// Of whoever is down, to be back sooner. Same on the website
const DOWN_SPEED: f32 = 1.6;
/// Before their first shot at someone they see
const BOT_REACTION: f32 = 0.55;
const BOT_SIGHT: f32 = 28.0;
/// At bases, which don't move
const BASE_SIGHT: f32 = 34.0;
const EYES: f32 = 1.55;

/// `x` and `z`
type Point = [f32; 2];
/// With how high in the middle
type Point3 = [f32; 3];

const fn flat([x, _, z]: Point3) -> Point {
    [x, z]
}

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

/// How far from the middle of a bot anything is where they go. They're a bit closer on their way
/// there, and even closer when they walk, or they'd get stuck at corners
const BODY: f32 = 0.4;
const BODY_ON_WAY: f32 = 0.35;
const BODY_WALKING: f32 = 0.3;
const TALL: f32 = 1.9;
/// What they walk up without a jump, which they never do
const CLIMB: f32 = 0.25;
/// Down, else it's an edge
const DROP: f32 = 0.35;

/// By square meter, what's in it or closer to it than `BODY`: finding a way asks thousands of times
static PIECES_AT: LazyLock<Vec<Vec<Piece>>> = LazyLock::new(|| {
    let squares = (0..2 * HALF_DEPTH as usize).cartesian_product(0..2 * HALF_WIDTH as usize);
    squares
        .map(|(row, column)| {
            let middle = [
                column as f32 + 0.5 - HALF_WIDTH,
                row as f32 + 0.5 - HALF_DEPTH,
            ];
            let pieces = PIECES.iter().copied();
            pieces.filter(|it| it.has(0.5 + BODY, middle)).collect()
        })
        .collect()
});

/// How high a bot is there when it was at `height` right before. `None` when it can't be there
fn stand(body: f32, at: Point, height: f32) -> Option<f32> {
    let [x, z] = at;
    if x.abs() >= HALF_WIDTH - body || z.abs() >= HALF_DEPTH - body {
        return None;
    }
    let square = (z + HALF_DEPTH) as usize * 2 * HALF_WIDTH as usize + (x + HALF_WIDTH) as usize;
    let pieces = &PIECES_AT[square];
    let floors = pieces.iter().filter(|it| it.is_floor && it.has(0.01, at));
    let ground = floors
        .map(|floor| floor.top_at(x))
        .filter(|&top| top <= height + CLIMB)
        .fold(0.0, f32::max);
    let is_in_the_way =
        |it: &Piece| it.bottom < ground + TALL && it.top_at(x) > ground + CLIMB && it.has(body, at);
    (ground >= height - DROP && !pieces.iter().any(is_in_the_way)).then_some(ground)
}

/// Whether nothing is between two points
fn sees(from: Point3, to: Point3) -> bool {
    !PIECES.iter().any(|piece| piece.is_between(from, to))
}

fn eyes_of([x, y, z]: Point3) -> Point3 {
    [x, y + EYES, z]
}

fn light_of(team: usize) -> Point3 {
    let [x, z] = BASES[team];
    [x, BASE_LIGHT, z]
}

/// To find ways: from the north-west corner, row by row. Each has two spots, the second one is
/// upstairs
const CELL: f32 = 0.5;
const COLUMNS: usize = (2.0 * HALF_WIDTH / CELL) as usize;
const ROWS: usize = (2.0 * HALF_DEPTH / CELL) as usize;
const SPOTS: usize = 2 * COLUMNS * ROWS;

fn middle_of(spot: usize) -> Point {
    let cell = spot / 2;
    let [column, row] = [cell % COLUMNS, cell / COLUMNS].map(|i| (i as f32 + 0.5) * CELL);
    [column - HALF_WIDTH, row - HALF_DEPTH]
}

/// How high each one is, `None` where no bot gets to
static HEIGHTS: LazyLock<Vec<Option<f32>>> = LazyLock::new(|| {
    let mut heights = vec![None; SPOTS];
    for spot in (0..SPOTS).step_by(2) {
        let at = middle_of(spot);
        let floors = PIECES.iter().filter(|it| it.is_floor && it.has(0.01, at));
        let highest = floors.map(|it| it.top_at(at[0])).fold(0.0, f32::max);
        let below = stand(BODY, at, 0.0);
        heights[spot] = below;
        heights[spot + 1] = stand(BODY, at, highest).filter(|&high| Some(high) != below);
    }
    let start = TEAM_PLACES[0];
    let start = closest_spot(&heights, [start[0], 0.0, start[1]]);
    let reached = flood(&heights, start, None);
    for (height, after) in heights.iter_mut().zip(reached) {
        height.take_if(|_| after == usize::MAX);
    }
    heights
});

/// By spot, the one after it on the way to `goal`. Until `until` is found, else everywhere
fn flood(heights: &[Option<f32>], goal: usize, until: Option<usize>) -> Vec<usize> {
    let mut after = vec![usize::MAX; SPOTS];
    after[goal] = goal;
    let mut next = vec![goal];
    let mut read = 0;
    while let Some(&spot) = next.get(read) {
        read += 1;
        if Some(spot) == until {
            break;
        }
        let Some(height) = heights[spot] else {
            continue;
        };
        let cell = spot / 2;
        let column = cell % COLUMNS;
        let neighbors = [
            (column > 0).then(|| cell - 1),
            (column + 1 < COLUMNS).then_some(cell + 1),
            cell.checked_sub(COLUMNS),
            Some(cell + COLUMNS).filter(|&cell| cell < COLUMNS * ROWS),
        ];
        for neighbor in neighbors
            .into_iter()
            .flatten()
            .flat_map(|c| [2 * c, 2 * c + 1])
        {
            let is_next = heights[neighbor].is_some_and(|other| (other - height).abs() <= CLIMB);
            if is_next && after[neighbor] == usize::MAX {
                after[neighbor] = spot;
                next.push(neighbor);
            }
        }
    }
    after
}

/// On the same level, without a wall in between when there can be
fn closest_spot(heights: &[Option<f32>], at: Point3) -> usize {
    let spots = heights.iter().enumerate().filter_map(|(spot, height)| {
        let [x, z] = middle_of(spot);
        let height = (*height)?;
        let far = distance([x, z], flat(at)) + 3.0 * (height - at[1]).abs();
        Some((spot, [x, height, z], far))
    });
    let spots = spots
        .k_smallest_by(16, |(.., a), (.., b)| a.total_cmp(b))
        .collect_vec();
    let straight = spots.iter().find(|(_, to, _)| is_straight(at, *to));
    straight.or(spots.first()).expect("The hall isn't full").0
}

fn is_straight(from: Point3, to: Point3) -> bool {
    let steps = (distance(flat(from), flat(to)) / 0.2).ceil() as usize;
    let mut height = from[1];
    for i in 1..=steps {
        let share = i as f32 / steps as f32;
        let at = [
            from[0] + (to[0] - from[0]) * share,
            from[2] + (to[2] - from[2]) * share,
        ];
        let Some(next) = stand(BODY_ON_WAY, at, height) else {
            return false;
        };
        height = next;
    }
    (height - to[1]).abs() < CLIMB
}

/// From corner to corner, the last one first. Without `from`
fn find_way(from: Point3, goal: usize) -> Vec<Point3> {
    let start = closest_spot(&HEIGHTS, from);
    let after = flood(&HEIGHTS, goal, Some(start));
    if after[start] == usize::MAX {
        return Vec::new();
    }
    let spots = std::iter::successors(Some(start), |&spot| {
        Some(after[spot]).filter(|&next| next != spot)
    });
    let points = spots
        .map(|spot| {
            let [x, z] = middle_of(spot);
            [x, HEIGHTS[spot].unwrap_or_default(), z]
        })
        .collect_vec();
    // Straight for as long as it's possible
    let mut way = Vec::new();
    let mut at = from;
    let mut i = 0;
    while i < points.len() {
        let straight = (i..points.len()).take_while(|&far| is_straight(at, points[far]));
        let far = straight.last().unwrap_or(i);
        at = points[far];
        way.push(at);
        i = far + 1;
    }
    way.reverse();
    way
}

/// Where bots go, by what they do there
struct Goals {
    /// By team: around its base, and from where it's seen from afar
    around: [Vec<usize>; 2],
    facing: [Vec<usize>; 2],
    /// In the middle of the hall, on the ground and upstairs
    middle: [Vec<usize>; 2],
}
static GOALS: LazyLock<Goals> = LazyLock::new(|| {
    let spots = |is_wanted: &dyn Fn(Point3) -> bool| {
        let places = HEIGHTS.iter().enumerate().filter_map(|(spot, height)| {
            let [x, z] = middle_of(spot);
            Some((spot, [x, (*height)?, z]))
        });
        places
            .filter(|(_, place)| is_wanted(*place))
            .map(|(spot, _)| spot)
            .collect_vec()
    };
    let far = |team: usize, at: Point3| distance(flat(at), BASES[team]);
    Goals {
        around: [0, 1].map(|team| spots(&|at| (4.0..14.0).contains(&far(team, at)))),
        facing: [0, 1].map(|team| {
            spots(&|at| {
                (9.0..BASE_SIGHT - 2.0).contains(&far(team, at))
                    && sees(eyes_of(at), light_of(team))
            })
        }),
        middle: [false, true]
            .map(|is_high| spots(&|at| at[0].abs() < 18.0 && (at[1] > 1.0) == is_high)),
    }
});

/// Of someone in the hall, seen from its middle
#[derive(Debug, Clone, Copy)]
pub struct Place {
    pub x: f32,
    /// Of their feet
    pub y: f32,
    pub z: f32,
    pub is_crouching: bool,
}

impl Place {
    fn feet(&self) -> Point3 {
        [self.x, self.y, self.z]
    }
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

/// What bots do when nobody is in front of them
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Role {
    Attack,
    Defend,
    Roam,
}
/// By place in the team: people take the first ones
const ROLES: [Role; TEAM_SIZE] = [
    Role::Attack,
    Role::Defend,
    Role::Roam,
    Role::Attack,
    Role::Roam,
];

#[derive(Debug)]
struct Bot {
    role: Role,
    at: Point3,
    yaw: f32,
    /// Up is above 0
    pitch: f32,
    /// The next corner is the last one
    way: Vec<Point3>,
    /// Who they shoot at, and for how long they've seen them
    enemy: Option<(u64, f32)>,
    /// When they shoot next
    shoots_at: f32,
    /// To the left or to the right, while they shoot
    side: f32,
    /// How long they've aimed at a base
    base_for: f32,
    /// They look around where they are until then
    rests_until: f32,
    /// To get up, or for new shots
    goes_home: bool,
}

impl Bot {
    fn at([x, z, yaw]: [f32; 3], role: Role) -> Self {
        Self {
            role,
            at: [x, 0.0, z],
            yaw,
            pitch: 0.0,
            way: Vec::new(),
            enemy: None,
            shoots_at: 0.0,
            side: 1.0,
            base_for: 0.0,
            rests_until: 0.0,
            goes_home: false,
        }
    }

    fn aim_at(&mut self, to: Point3, share: f32) {
        let far = distance(flat(self.at), flat(to));
        self.yaw = turned(self.yaw, yaw_to(flat(self.at), flat(to)), share);
        self.pitch += ((to[1] - self.at[1] - EYES).atan2(far) - self.pitch) * share;
    }

    /// False when something is there
    fn move_to(&mut self, to: Point) -> bool {
        let height = stand(BODY_WALKING, to, self.at[1]);
        if let Some(height) = height {
            self.at = [to[0], height, to[1]];
        }
        height.is_some()
    }

    fn goal(&self, team: usize) -> usize {
        let goals = match self.role {
            _ if random_bool(0.2) => &GOALS.middle[usize::from(random_bool(0.6))],
            Role::Attack => &GOALS.facing[1 - team],
            Role::Defend => &GOALS.around[team],
            Role::Roam => &GOALS.middle[usize::from(random_bool(0.6))],
        };
        *goals.choose(&mut rand::rng()).expect("There are some")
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
    team: usize,
    /// Where they start, and how they're turned
    place: [f32; 3],
    score: u32,
    shots: u32,
    hits: u32,
    /// How often they were hit
    tagged: u32,
    /// How often they hit the other base
    bases: u32,
    /// How often they hit each one
    victims: BTreeMap<u64, u32>,
    last_shot: f32,
    /// How many they can still shoot
    energy: f32,
    /// Hit, and not back at their base yet
    is_down: bool,
    /// They were hit since their whole team was last down: nobody counts twice for the next time
    has_fallen: bool,
    safe_until: f32,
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
            energy: MAX_SHOTS,
            is_down: false,
            has_fallen: false,
            safe_until: 0.0,
        }
    }

    fn can_be_hit(&self, clock: f32) -> bool {
        !self.is_down && clock >= self.safe_until
    }
}

pub const LASER_RECORDS_KEY: &str = "latest";
/// Of each list
const SHOWN_RECORDS: usize = 5;

/// Of everyone who stayed until the end of a round
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Records(BTreeMap<UserId, Record>);

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Record {
    name: String,
    rounds: u32,
    wins: u32,
    /// Points in one round
    best: u32,
}

impl StorageValue for Records {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_laser_tag";
}

/// Best first
#[derive(Debug, Serialize)]
struct RecordsView<'a> {
    /// How many of how many rounds
    wins: Vec<(&'a str, u32, u32)>,
    scores: Vec<(&'a str, u32)>,
}

impl Records {
    fn view(&self) -> RecordsView<'_> {
        let records = self.0.values();
        RecordsView {
            wins: records
                .clone()
                .filter(|it| it.wins > 0)
                // With as many, whoever needed fewer rounds
                .sorted_by_key(|it| (Reverse(it.wins), it.rounds))
                .take(SHOWN_RECORDS)
                .map(|it| (it.name.as_str(), it.wins, it.rounds))
                .collect(),
            scores: records
                .filter(|it| it.best > 0)
                .sorted_by_key(|it| Reverse(it.best))
                .take(SHOWN_RECORDS)
                .map(|it| (it.name.as_str(), it.best))
                .collect(),
        }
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
    energy: u32,
    is_down: bool,
    /// Until they can be hit
    safe_ms: u32,
    /// Who they hit the most, and how often
    favorite: Option<(u64, u32)>,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    phase: Phase,
    /// Another one is another start: everyone goes to their place
    round: u32,
    left_ms: u32,
    team_scores: [u32; 2],
    /// Of each team's base, until it can be hit again
    bases_dark_ms: [u32; 2],
    /// How often each team was down as a whole
    wipes: [u32; 2],
    players: Vec<PlayerView<'a>>,
    records: RecordsView<'a>,
}

/// What everyone sees of a shot. Where it went is in the scene
#[derive(Debug, Serialize)]
pub struct Shot {
    by: u64,
    to: [f32; 3],
    hit: Option<u64>,
    /// Points, or whoever shot isn't safe anymore
    #[serde(skip)]
    pub has_changed: bool,
}

/// Of a bot: its id, where it is in the scene, how it's turned, how high it is, and how high it aims
pub type BotView = (u64, f32, f32, f32, f32, f32);

#[derive(Debug, Default)]
pub struct Step {
    pub shots: Vec<Shot>,
    /// More than where the bots are
    pub has_changed: bool,
    pub has_new_records: bool,
}

// ponytail: rounds aren't saved, a restart ends them
/// What to shoot at each base: it flies around the column, nobody knows where to
#[derive(Debug, Clone, Copy)]
struct Light {
    /// Around the column, in radians
    angle: f32,
    height: f32,
    /// Where it goes next, the same way
    goal: [f32; 2],
    /// In radians per second
    speed: f32,
}

/// How far from the middle of the column. It never goes through it
const LIGHT_ORBIT: f32 = 1.3;

impl Light {
    const START: Self = Self {
        angle: 0.0,
        height: BASE_LIGHT,
        goal: [0.0, BASE_LIGHT],
        speed: 1.0,
    };

    fn step(&mut self) {
        let left = self.goal[0] - self.angle;
        let moved = self.speed * STEP;
        if left.abs() > moved {
            self.angle += moved * left.signum();
            self.height += (self.goal[1] - self.height) * moved / left.abs();
            return;
        }
        let way = if random_bool(0.5) { 1.0 } else { -1.0 };
        self.goal = [
            self.angle + way * random_range(0.7..3.2),
            random_range(0.9..2.9),
        ];
        self.speed = random_range(1.4..4.4);
    }

    fn at(&self, team: usize) -> [f32; 3] {
        let [x, z] = BASES[team];
        let (sin, cos) = self.angle.sin_cos();
        [x + LIGHT_ORBIT * cos, self.height, z + LIGHT_ORBIT * sin]
    }
}

#[derive(Debug)]
pub struct LaserTag {
    phase: Phase,
    round: u32,
    /// In seconds, since the first one came in
    clock: f32,
    until: f32,
    team_scores: [u32; 2],
    bases_lit_at: [f32; 2],
    lights: [Light; 2],
    wipes: [u32; 2],
    players: Vec<Player>,
    pub records: Records,
}

impl Default for LaserTag {
    fn default() -> Self {
        Self {
            phase: Phase::Waiting,
            round: 0,
            clock: 0.0,
            until: 0.0,
            team_scores: [0; 2],
            bases_lit_at: [0.0; 2],
            lights: [Light::START; 2],
            wipes: [0; 2],
            players: Vec::new(),
            records: Records::default(),
        }
    }
}

fn place_of_team(team: usize, index: usize) -> [f32; 3] {
    let [x, z] = TEAM_PLACES[index % TEAM_SIZE];
    // Past the wall in front of the base, on their side of it
    let yaw = yaw_to([x, z], [-24.0, 7.0 * z.signum()]);
    match team {
        0 => [x, z, yaw],
        _ => [-x, -z, yaw + PI],
    }
}

impl LaserTag {
    pub fn new(records: Records) -> Self {
        Self {
            records,
            ..Self::default()
        }
    }

    fn reset(&mut self) {
        *self = Self {
            round: self.round,
            ..Self::new(std::mem::take(&mut self.records))
        };
    }

    fn keep_records(&mut self) {
        let [blue, red] = self.team_scores;
        for player in &self.players {
            let Some(user_id) = player.user_id else {
                continue;
            };
            let has_won = if player.team == 0 {
                blue > red
            } else {
                red > blue
            };
            let record = self.records.0.entry(user_id).or_default();
            record.name.clone_from(&player.name);
            record.rounds += 1;
            record.wins += u32::from(has_won);
            record.best = record.best.max(player.score);
        }
    }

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
            team_scores: self.team_scores,
            bases_dark_ms: self.bases_lit_at.map(ms),
            wipes: self.wipes,
            records: self.records.view(),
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
                    energy: player.energy as u32,
                    is_down: player.is_down,
                    safe_ms: ms(player.safe_until),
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
            let bot = player.bot.as_ref()?;
            let [x, y, z] = bot.at;
            let [x, z, yaw, y, pitch] =
                [x, z + HALL_Z, bot.yaw, y, bot.pitch].map(|value| (value * 100.0).round() / 100.0);
            Some((player.id, x, z, yaw, y, pitch))
        })
        .collect()
    }

    /// Of both bases, sent with the bots
    pub fn lights(&self) -> [[f32; 3]; 2] {
        [0, 1].map(|team| {
            let [x, y, z] = self.lights[team].at(team);
            [x, y, z + HALL_Z].map(|value| (value * 100.0).round() / 100.0)
        })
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
        self.team_scores = [0; 2];
        self.bases_lit_at = [0.0; 2];
        self.wipes = [0; 2];
        self.players.retain(|player| player.bot.is_none());
        for player in &mut self.players {
            *player = Player::new(player.id, player.name.clone(), player.user_id);
        }
    }

    fn line_up(&mut self) {
        for (i, player) in self.players.iter_mut().enumerate() {
            player.team = i % 2;
            player.place = place_of_team(i % 2, i / 2);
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
        person.safe_until = self.clock + SAFE_SECONDS;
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
            self.reset();
        } else if self.is_playing() {
            let left = &self.players[index];
            let (team, place) = (left.team, left.place);
            self.players[index] = self.new_bot(team, place, Role::Roam);
        } else {
            self.players.remove(index);
            if self.phase == Phase::Ready {
                self.line_up();
            }
        }
        true
    }

    fn new_bot(&self, team: usize, place: [f32; 3], role: Role) -> Player {
        let mut free = (0..MAX_PLAYERS)
            .filter(|&i| self.index_of(FIRST_BOT + i as u64).is_none())
            .collect_vec();
        free.shuffle(&mut rand::rng());
        // There are as many as places
        let i = free.first().copied().unwrap_or_default();
        Player {
            team,
            place,
            bot: Some(Bot::at(place, role)),
            ..Player::new(FIRST_BOT + i as u64, BOT_NAMES[i].to_string(), None)
        }
    }

    fn begin(&mut self) {
        self.phase = Phase::Playing;
        self.until = self.clock + PLAY_SECONDS;
        self.round += 1;
        // Not always with the same people
        self.players.shuffle(&mut rand::rng());
        self.line_up();
        for i in self.players.len()..MAX_PLAYERS {
            let bot = self.new_bot(i % 2, place_of_team(i % 2, i / 2), ROLES[i / 2]);
            self.players.push(bot);
        }
    }

    /// Where it went, and what it hit there according to the website: someone, or the other base.
    /// `at` is where they are, `None` when they aren't in the hall
    pub fn shoot(
        &mut self,
        id: u64,
        at: Option<Place>,
        to: [f32; 3],
        target: Option<u64>,
        hits_base: bool,
    ) -> Option<Shot> {
        let clock = self.clock;
        let index = self.index_of(id)?;
        let is_playing = self.is_playing();
        let player = &mut self.players[index];
        let can_shoot = matches!(self.phase, Phase::Ready | Phase::Playing)
            && !player.is_down
            && player.energy >= 1.0
            && clock >= player.last_shot + SHOT_SECONDS
            && to.iter().all(|at| at.is_finite());
        if !can_shoot {
            return None;
        }
        player.last_shot = clock;
        let was_safe = clock < player.safe_until;
        player.safe_until = player.safe_until.min(clock);
        if is_playing {
            player.energy -= 1.0;
            player.shots += 1;
        }
        let base = BASES[1 - player.team];
        let is_close =
            at.is_some_and(|at| distance(flat(at.feet()), base) < HALF_WIDTH + HALF_DEPTH);
        let hit = target.filter(|&target| self.tag(index, target));
        let hits_base = hits_base && is_close && self.hit_base(index);
        Some(Shot {
            by: id,
            to,
            hit,
            has_changed: hit.is_some() || hits_base || was_safe,
        })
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
        target.is_down = true;
        target.has_fallen = true;
        target.tagged += 1;
        let id = target.id;
        let player = &mut self.players[by];
        player.hits += 1;
        *player.victims.entry(id).or_default() += 1;
        self.add_points(by, HIT_POINTS);

        let mut others = self.players.iter().filter(|it| it.team != team);
        if others.all(|it| it.is_down && it.has_fallen) {
            self.wipes[1 - team] += 1;
            self.add_points(by, WIPE_POINTS);
            for player in self.players.iter_mut().filter(|it| it.team != team) {
                player.has_fallen = false;
            }
        }
        true
    }

    /// The one of the other team. False while it's dark, or without enough shots: the first one is
    /// already gone
    fn hit_base(&mut self, by: usize) -> bool {
        let other = 1 - self.players[by].team;
        let can_hit = self.is_playing()
            && self.clock >= self.bases_lit_at[other]
            && self.players[by].energy >= BASE_SHOTS - 1.0;
        if can_hit {
            self.players[by].energy -= BASE_SHOTS - 1.0;
            self.bases_lit_at[other] = self.clock + BASE_DARK_SECONDS;
            self.players[by].bases += 1;
            self.add_points(by, BASE_POINTS);
        }
        can_hit
    }

    fn add_points(&mut self, by: usize, points: u32) {
        let player = &mut self.players[by];
        player.score += points;
        self.team_scores[player.team] += points;
    }

    /// `place_of` people. `None` when they aren't in the hall
    pub fn step(&mut self, place_of: impl Fn(u64) -> Option<Place>) -> Step {
        self.clock += STEP;
        let mut step = Step::default();
        let has_winner = self.is_playing() && self.team_scores.iter().any(|&it| it >= GOAL_POINTS);
        if self.clock >= self.until || has_winner {
            step.has_changed = true;
            match self.phase {
                Phase::Ready => self.begin(),
                Phase::Playing => {
                    self.phase = Phase::Over;
                    self.until = self.clock + OVER_SECONDS;
                    self.keep_records();
                    step.has_new_records = true;
                }
                Phase::Over | Phase::Waiting => {
                    self.reset();
                }
            }
        }
        if !self.is_playing() {
            return step;
        }
        self.lights.iter_mut().for_each(Light::step);
        let places = self.players.iter().map(|player| match &player.bot {
            Some(Bot { at: [x, y, z], .. }) => Some(Place {
                x: *x,
                y: *y,
                z: *z,
                is_crouching: false,
            }),
            None => place_of(player.id),
        });
        let places = places.collect_vec();
        for (player, place) in self.players.iter_mut().zip(&places) {
            let is_home = place.is_some_and(|it| {
                it.y < 1.5 && distance(flat(it.feet()), BASES[player.team]) < HOME_REACH
            });
            if !is_home {
                continue;
            }
            player.energy = (player.energy + SHOTS_PER_SECOND * STEP).min(MAX_SHOTS);
            if player.is_down {
                player.is_down = false;
                player.safe_until = self.clock + SAFE_SECONDS;
                step.has_changed = true;
            }
        }
        for index in 0..self.players.len() {
            // Out of `self`, for the rest to be read meanwhile
            if let Some(mut bot) = self.players[index].bot.take() {
                self.move_bot(index, &mut bot, &places, &mut step);
                self.players[index].bot = Some(bot);
            }
        }
        step
    }

    fn move_bot(&mut self, index: usize, bot: &mut Bot, places: &[Option<Place>], step: &mut Step) {
        let clock = self.clock;
        let me = &self.players[index];
        let (id, team) = (me.id, me.team);
        let can_shoot = !me.is_down && me.energy >= 1.0;
        if bot.goes_home {
            bot.goes_home = me.is_down || me.energy < MAX_SHOTS;
            if !bot.goes_home {
                bot.way.clear();
            }
        } else if !can_shoot {
            bot.goes_home = true;
            bot.way.clear();
            bot.rests_until = 0.0;
        }

        if can_shoot && self.fight(index, bot, places, step) {
            return;
        }

        let light = self.lights[1 - team].at(1 - team);
        let aims_at_base = can_shoot
            && self.players[index].energy >= BASE_SHOTS
            && clock >= self.bases_lit_at[1 - team]
            && distance(flat(bot.at), flat(light)) < BASE_SIGHT
            && sees(eyes_of(bot.at), light);
        if aims_at_base {
            bot.aim_at(light, 0.25);
            bot.base_for += STEP;
            if bot.base_for >= 1.4 {
                bot.base_for = 0.0;
                let far = distance(flat(bot.at), flat(light));
                // It moves
                let is_hit = random_bool(f64::from((0.65 - 0.015 * far).max(0.15)));
                let [x, y, z] = light;
                let to = [x, if is_hit { y } else { y + 0.9 }, z + HALL_Z];
                let shot = self.shoot(id, places[index], to, None, is_hit);
                step.has_changed |= shot.as_ref().is_some_and(|shot| shot.has_changed);
                step.shots.extend(shot);
            }
            return;
        }
        bot.base_for = 0.0;
        bot.pitch *= 0.8;

        if bot.way.is_empty() {
            if bot.goes_home {
                let [x, z] = BASES[team];
                if distance(flat(bot.at), [x, z]) < HOME_REACH - 0.5 {
                    // Until they have all their shots
                    return;
                }
                let side = if random_bool(0.5) { 1.6 } else { -1.6 };
                let home = closest_spot(&HEIGHTS, [x, 0.0, z + side]);
                bot.way = find_way(bot.at, home);
            } else if clock < bot.rests_until {
                // Left and right
                bot.yaw += 0.035 * (clock * 1.3 + index as f32).sin();
                return;
            } else {
                bot.way = find_way(bot.at, bot.goal(team));
                bot.rests_until = 0.0;
            }
        }
        let speed = if self.players[index].is_down {
            BOT_RUN_SPEED * DOWN_SPEED
        } else if bot.goes_home {
            BOT_RUN_SPEED
        } else {
            BOT_SPEED
        };
        let mut left = speed * STEP;
        while let Some(&next) = bot.way.last() {
            let far = distance(flat(bot.at), flat(next));
            if far > 0.01 {
                bot.yaw = turned(bot.yaw, yaw_to(flat(bot.at), flat(next)), 0.2);
            }
            let share = if far > left { left / far } else { 1.0 };
            let to = [
                bot.at[0] + (next[0] - bot.at[0]) * share,
                bot.at[2] + (next[2] - bot.at[2]) * share,
            ];
            // Along what's in the way when there's something
            let [x, _, z] = bot.at;
            if !bot.move_to(to) && !bot.move_to([to[0], z]) && !bot.move_to([x, to[1]]) {
                // From here again
                bot.way.clear();
                return;
            }
            if far > left {
                return;
            }
            left -= far;
            bot.way.pop();
        }
        bot.rests_until = clock
            + match bot.role {
                Role::Attack => random_range(1.0..4.0),
                Role::Defend => random_range(4.0..9.0),
                Role::Roam => random_range(0.0..1.5),
            };
    }

    /// The closest one they see. False when they see nobody
    fn fight(
        &mut self,
        index: usize,
        bot: &mut Bot,
        places: &[Option<Place>],
        step: &mut Step,
    ) -> bool {
        let clock = self.clock;
        let me = &self.players[index];
        let eyes = eyes_of(bot.at);
        let mut seen = None::<(f32, u64, Point3, bool)>;
        for (other, place) in self.players.iter().zip(places) {
            let Some(place) = place else {
                continue;
            };
            if other.team == me.team || !other.can_be_hit(clock) {
                continue;
            }
            let feet = place.feet();
            let far = distance(flat(bot.at), flat(feet));
            let aside = turned(0.0, yaw_to(flat(bot.at), flat(feet)) - bot.yaw, 1.0).abs();
            let chest = [
                feet[0],
                feet[1] + if place.is_crouching { 0.8 } else { 1.25 },
                feet[2],
            ];
            let is_seen = far < BOT_SIGHT
                && seen.is_none_or(|(closest, ..)| far < closest)
                // Behind them they only hear who is close
                && (aside < 1.2 || far < 3.0)
                && sees(eyes, chest);
            if is_seen {
                seen = Some((far, other.id, chest, place.is_crouching));
            }
        }
        let Some((far, id, chest, is_crouching)) = seen else {
            bot.enemy = None;
            return false;
        };

        bot.base_for = 0.0;
        // From somewhere else, once they don't see anyone anymore
        bot.way.clear();
        let seen_for = match bot.enemy {
            Some((enemy, seen_for)) if enemy == id => seen_for + STEP,
            _ => 0.0,
        };
        bot.enemy = Some((id, seen_for));
        bot.aim_at(chest, 0.35);
        // Around them, one way then the other
        if random_bool(f64::from(STEP) * 0.9) {
            bot.side = -bot.side;
        }
        let (sin, cos) = bot.yaw.sin_cos();
        let ahead = if far > 9.0 { 0.6 } else { 0.0 };
        let pace = BOT_SPEED * 0.5 * STEP;
        let next = [
            bot.at[0] + (cos * bot.side - sin * ahead) * pace,
            bot.at[2] + (-sin * bot.side - cos * ahead) * pace,
        ];
        if !bot.move_to(next) {
            bot.side = -bot.side;
        }
        if seen_for < BOT_REACTION || clock < bot.shoots_at {
            return true;
        }
        bot.shoots_at = clock + random_range(0.6..1.25);
        let chance = (0.55 - 0.016 * far).max(0.12) * if is_crouching { 0.7 } else { 1.0 };
        let is_hit = random_bool(f64::from(chance));
        // Else right next to them, and further
        let miss = match is_hit {
            true => 0.0,
            false => random_range(0.5..1.1) * if random_bool(0.5) { 1.0 } else { -1.0 },
        };
        let to = [
            chest[0] + cos * miss,
            chest[1] + 0.2 * miss.abs(),
            chest[2] - sin * miss + HALL_Z,
        ];
        let me = self.players[index].id;
        let shot = self.shoot(me, places[index], to, is_hit.then_some(id), false);
        step.has_changed |= shot.as_ref().is_some_and(|shot| shot.has_changed);
        step.shots.extend(shot);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TO: [f32; 3] = [0.0; 3];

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

    /// Ten people, for nothing to happen by itself: the ones of each team
    fn full() -> (LaserTag, [Vec<u64>; 2]) {
        let game = started(10);
        let teams = [0, 1].map(|team| {
            let players = game.players.iter().filter(|p| p.team == team);
            players.map(|p| p.id).collect_vec()
        });
        (game, teams)
    }

    fn wait(game: &mut LaserTag, seconds: f32, place_of: impl Fn(u64) -> Option<Place>) {
        for _ in 0..(seconds / STEP).ceil() as u32 {
            game.step(&place_of);
        }
    }

    fn near(team: usize, far: f32) -> Option<Place> {
        let [x, z] = BASES[team];
        Some(Place {
            x: x - x.signum() * far,
            y: 0.0,
            z,
            is_crouching: false,
        })
    }

    fn player(game: &LaserTag, id: u64) -> &Player {
        &game.players[game.index_of(id).unwrap()]
    }

    #[test]
    fn pieces_are_the_ones_of_the_website() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../web/src/routes/plugins/llm/lore-museum/laser-hall.ts"
        );
        // Not where only the plugin is built
        let Ok(text) = std::fs::read_to_string(path) else {
            return;
        };
        let pieces = text.split("const HALF: Piece[]").nth(1).unwrap();
        let pieces = pieces.split("const turned").next().unwrap();
        // Only what's between brackets are the sides of one
        let sides = pieces
            .split('[')
            .filter_map(|part| part.split_once(']'))
            .filter_map(|(sides, _)| {
                let numbers = sides.split(',').map(|n| n.trim().parse::<f32>());
                numbers.collect::<Result<Vec<_>, _>>().ok()
            })
            .filter(|sides| sides.len() == 4)
            .collect_vec();
        let ours = HALF.iter().chain(&MIDDLE).map(|p| p.sides.to_vec());
        assert_eq!(sides, ours.collect_vec());
        for (name, value) in [
            ("UPSTAIRS", UPSTAIRS),
            ("SLAB", SLAB),
            ("RAIL", RAIL),
            ("TALL", TALL_WALL),
            ("BASE_LIGHT", BASE_LIGHT),
            ("HOME_REACH", HOME_REACH),
            ("MAX_SHOTS", MAX_SHOTS),
            ("BASE_SHOTS", BASE_SHOTS),
            ("GOAL_POINTS", GOAL_POINTS as f32),
            ("PLAY_MINUTES", PLAY_SECONDS / 60.0),
        ] {
            let line = format!("const {name} = {value};");
            assert!(text.contains(&line), "{line}");
        }
    }

    #[test]
    fn bots_get_everywhere_on_both_levels() {
        for (team, i) in (0..2).cartesian_product(0..TEAM_SIZE) {
            let [x, z, _] = place_of_team(team, i);
            assert_eq!(stand(BODY, [x, z], 0.0), Some(0.0), "{x} {z}");
        }
        let [x, z] = TEAM_PLACES[0];
        let start = [x, 0.0, z];
        let spots = (0..SPOTS).filter(|&spot| HEIGHTS[spot].is_some());
        let is_high = |spot: usize| HEIGHTS[spot].is_some_and(|height| height > 3.0);
        assert!(spots.clone().filter(|&spot| is_high(spot)).count() > 1000);
        for goal in spots.step_by(97) {
            let way = find_way(start, goal);
            let end = way.first().expect("There's a way");
            assert!(distance(flat(*end), middle_of(goal)) < 0.01);
            assert_eq!(end[1] > 3.0, is_high(goal));
        }
        // From the platform, the long balcony or the ramp to it, but not from the other base
        for team in [0, 1] {
            assert!(GOALS.facing[team].iter().any(|&spot| is_high(spot)));
            assert!(GOALS.around[team].len() > 100);
        }
        let across = place_of_team(1, 0);
        assert!(!sees(eyes_of(start), [across[0], 1.25, across[1]]));
        // Through no floor, and over ramps but not through them
        assert!(!sees([12.0, 1.6, 23.0], [12.0, 4.8, 23.0]));
        assert!(sees([-6.0, 3.5, -2.5], [-6.0, 3.5, 2.5]));
        assert!(!sees([-6.0, 1.5, -2.5], [-6.0, 1.5, 2.5]));
    }

    #[test]
    fn lights_fly_around_their_column() {
        let mut light = Light::START;
        let mut before = light.at(0);
        let mut quarters = [0; 4];
        for _ in 0..20_000 {
            light.step();
            let at = light.at(0);
            let moved = (0..3).map(|i| (at[i] - before[i]).powi(2)).sum::<f32>();
            // Not so fast that nobody hits it
            assert!(moved.sqrt() < 14.0 * STEP, "{moved}");
            assert!((0.8..3.0).contains(&at[1]));
            assert!(distance(flat(at), BASES[0]) > 1.2);
            quarters[usize::from(at[0] > BASES[0][0]) + 2 * usize::from(at[2] > BASES[0][1])] += 1;
            before = at;
        }
        assert!(quarters.iter().all(|&count| count > 2_000), "{quarters:?}");
    }

    #[test]
    fn bots_fill_both_teams() {
        for people in [1, 3, 10] {
            let game = started(people);
            for team in [0, 1] {
                assert_eq!(game.players.iter().filter(|p| p.team == team).count(), 5);
            }
        }
        let mut game = started(1);
        assert!(game.join(9, &member(9)));
        assert_eq!((game.players.len(), game.people()), (10, 2));
        assert_ne!(player(&game, 1).team, player(&game, 9).team);
        assert!(game.leave(9));
        assert_eq!((game.players.len(), game.people()), (10, 1));
        assert!(game.leave(1));
        assert!(!game.is_running());
    }

    #[test]
    fn whoever_is_hit_is_down_until_their_base() {
        let (mut game, [ours, theirs]) = full();
        let (me, friend, enemy) = (ours[0], ours[1], theirs[0]);
        wait(&mut game, 1.0, |_| None);
        assert_eq!(
            game.shoot(me, None, TO, Some(friend), false).unwrap().hit,
            None
        );
        // Too soon
        assert!(game.shoot(me, None, TO, Some(enemy), false).is_none());
        wait(&mut game, 0.3, |_| None);
        assert_eq!(
            game.shoot(me, None, TO, Some(enemy), false).unwrap().hit,
            Some(enemy)
        );
        assert_eq!(game.team_scores, [5, 0]);
        // For as long as they aren't back, and not at the base of the others
        wait(&mut game, 20.0, |_| near(0, 2.0));
        assert!(player(&game, enemy).is_down);
        assert!(game.shoot(enemy, None, TO, Some(me), false).is_none());
        assert_eq!(
            game.shoot(me, None, TO, Some(enemy), false).unwrap().hit,
            None
        );
        wait(&mut game, 0.2, |_| near(1, 2.0));
        assert!(!player(&game, enemy).is_down);
        // Safe, until they shoot
        assert_eq!(
            game.shoot(me, None, TO, Some(enemy), false).unwrap().hit,
            None
        );
        wait(&mut game, 0.3, |_| None);
        let shot = game.shoot(enemy, None, TO, None, false).unwrap();
        assert!(shot.has_changed);
        assert_eq!(
            game.shoot(me, None, TO, Some(enemy), false).unwrap().hit,
            Some(enemy)
        );
    }

    #[test]
    fn shots_run_out_and_come_back_at_the_base() {
        let (mut game, [ours, _]) = full();
        let mut shots = 0;
        for _ in 0..60 {
            wait(&mut game, 0.2, |_| near(0, 10.0));
            shots += u32::from(game.shoot(ours[0], None, TO, None, false).is_some());
        }
        assert_eq!(shots, MAX_SHOTS as u32);
        wait(&mut game, 1.0, |_| near(0, 3.0));
        let energy = player(&game, ours[0]).energy;
        assert!((9.0..12.0).contains(&energy), "{energy}");
    }

    #[test]
    fn a_whole_team_down_and_its_base_give_points() {
        let (mut game, [ours, theirs]) = full();
        wait(&mut game, 0.5, |_| None);
        for (by, target) in ours.iter().zip(&theirs) {
            assert!(game.shoot(*by, None, TO, Some(*target), false).is_some());
        }
        assert_eq!(game.team_scores, [5 * 5 + 30, 0]);
        assert_eq!(game.wipes, [0, 1]);
        // One of them comes back and falls again: the others only counted once
        let up = theirs[0];
        wait(&mut game, 0.1, |id| {
            near(1, if id == up { 1.0 } else { 20.0 })
        });
        wait(&mut game, SAFE_SECONDS + 0.2, |_| None);
        assert!(game.shoot(ours[0], None, TO, Some(up), false).is_some());
        assert_eq!((game.team_scores, game.wipes), ([60, 0], [0, 1]));

        // Not from outside of the hall, and not while it's dark
        let hit = |game: &mut LaserTag, by: usize, at| {
            wait(game, 0.3, |_| None);
            let shot = game.shoot(ours[by], at, TO, None, true).unwrap();
            shot.has_changed
        };
        assert!(!hit(&mut game, 1, None));
        assert!(hit(&mut game, 1, near(1, 30.0)));
        assert!(!hit(&mut game, 1, near(1, 30.0)));
        wait(&mut game, BASE_DARK_SECONDS, |_| None);
        assert!(hit(&mut game, 2, near(1, 30.0)));
        assert_eq!(game.team_scores, [80, 0]);
        // It takes many shots, or doesn't count
        assert_eq!(player(&game, ours[2]).energy, MAX_SHOTS - 1.0 - BASE_SHOTS);
        game.players
            .iter_mut()
            .for_each(|p| p.energy = p.energy.min(BASE_SHOTS - 1.0));
        wait(&mut game, BASE_DARK_SECONDS, |_| None);
        assert!(!hit(&mut game, 2, near(1, 30.0)));
        game.players.iter_mut().for_each(|p| p.energy = BASE_SHOTS);
        // Until one has enough
        game.team_scores[0] = GOAL_POINTS - BASE_POINTS;
        wait(&mut game, BASE_DARK_SECONDS, |_| None);
        assert!(hit(&mut game, 3, near(1, 30.0)));
        assert!(game.step(|_| None).has_new_records);
        assert_eq!(game.phase, Phase::Over);
        // Best first, only of who won. They stay once everyone has left
        for id in 1..=10 {
            game.leave(id);
        }
        assert!(!game.is_running());
        let RecordsView { wins, scores } = game.records.view();
        assert_eq!(wins.len(), TEAM_SIZE);
        assert!(wins.iter().all(|(_, won, of)| (*won, *of) == (1, 1)));
        assert!(scores.is_sorted_by(|a, b| a.1 >= b.1) && scores[0].1 == 35);
    }

    /// With people who aren't there, for the bots to play by themselves
    #[test]
    fn bots_play_by_themselves() {
        let mut spent = std::time::Duration::ZERO;
        let mut steps = 0;
        for round in 0..6 {
            let mut game = started(1);
            let (mut shots, mut upstairs) = (0, 0);
            let begun = game.clock;
            while game.is_playing() {
                let before = std::time::Instant::now();
                shots += game.step(|_| None).shots.len();
                spent += before.elapsed();
                steps += 1;
                for bot in game.players.iter().filter_map(|p| p.bot.as_ref()) {
                    assert!(
                        stand(BODY_WALKING - 0.01, flat(bot.at), bot.at[1]).is_some(),
                        "{:?}",
                        bot.at
                    );
                    upstairs += u32::from(bot.at[1] > 3.0);
                }
            }
            let sum = |count: fn(&Player) -> u32| game.players.iter().map(count).sum::<u32>();
            let (hits, bases) = (sum(|p| p.hits), sum(|p| p.bases));
            println!(
                "{round}: {:?} in {:.0} s, {shots} shots, {hits} hits, {bases} bases, {:?} wipes, \
                 upstairs {:.0}%",
                game.team_scores,
                game.clock - begun,
                game.wipes,
                100.0 * upstairs as f32 / ((game.clock - begun) * STEPS_PER_SECOND as f32 * 9.0),
            );
            assert!(hits > 10 && bases > 0 && upstairs > 0);
            assert!(hits < shots as u32);
            assert_eq!(game.phase, Phase::Over);
            // Then everyone goes, or plays again
            assert!(game.join(1, &member(1)));
            assert_eq!(game.phase, Phase::Ready);
            assert_eq!(game.players.len(), 1);
        }
        println!("{:?} per step", spent / steps);
    }

    /// Someone who stands still in the open gets hit, but not all the time
    #[test]
    fn bots_are_beatable() {
        let mut game = started(1);
        let team = player(&game, 1).team;
        while game.is_playing() {
            let is_down = player(&game, 1).is_down;
            game.step(|_| {
                let still = Place {
                    x: 0.0,
                    y: 0.0,
                    z: 8.0,
                    is_crouching: false,
                };
                if is_down {
                    near(team, 1.0)
                } else {
                    Some(still)
                }
            });
        }
        let tagged = player(&game, 1).tagged;
        println!("tagged {tagged} times");
        assert!((2..60).contains(&tagged));
    }
}
