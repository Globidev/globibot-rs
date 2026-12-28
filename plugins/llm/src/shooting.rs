//! The shooting range of the arena: a fairground gallery, where up to six people shoot at the same
//! targets for a while. This has the round, where and when targets come, who hit each one first, and
//! the records. The website moves the targets, all from when they come, and aims.
// ponytail: what a shot hit is whatever the website says, within reason. It's among friends

use std::{
    cmp::Reverse,
    collections::BTreeMap,
    time::{Duration, Instant},
};

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use itertools::Itertools;
use rand::{random_bool, random_range};
use serde::{Deserialize, Serialize};

/// Same on the website
const STANDS: usize = 6;
const GATHER_FOR: Duration = Duration::from_secs(20);
/// Once everyone is there
const START_IN: Duration = Duration::from_secs(3);
const SHOOT_FOR: Duration = Duration::from_secs(45);
const OVER_FOR: Duration = Duration::from_secs(20);
/// Between the clock of the website and ours
const TOLERANCE_MS: u32 = 1_500;
/// Between two shots of someone. The website makes them wait a bit more
const SHOT_EVERY_MS: u32 = 180;
/// Nobody is faster
const FASTEST_REACTION_MS: u32 = 100;
/// Each hit in a row gives one more point than the last one, up to this
const MAX_STREAK_BONUS: u32 = 10;
const SHOWN_RECORDS: usize = 5;

pub const SHOOTING_KEY: &str = "latest";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Kind {
    /// Slides along a rail
    Duck,
    /// Pops up: the faster it's hit, the better
    Bullseye,
    /// Flies through, once in a while
    Doner,
    /// On the rail with the ducks. Not a target
    Pigeon,
}

impl Kind {
    fn for_ms(self) -> u32 {
        match self {
            Self::Duck | Self::Pigeon => 4_200,
            Self::Bullseye => 1_700,
            Self::Doner => 1_900,
        }
    }

    fn points(self, reaction_ms: u32) -> i32 {
        match self {
            Self::Duck => 10,
            // Up to twice as many
            Self::Bullseye => 15 + (15 * 1_000_u32.saturating_sub(reaction_ms) / 1_000) as i32,
            Self::Doner => 50,
            Self::Pigeon => -25,
        }
    }
}

#[derive(Debug, Serialize)]
struct Target {
    kind: Kind,
    /// Since the start of the round
    at_ms: u32,
    for_ms: u32,
    /// The rail, or the place where it pops up. The website has where they are
    slot: u8,
    /// The connection of who hit it first
    hit_by: Option<u64>,
}

/// Same on the website
const RAILS: u8 = 2;
const POPUPS: u8 = 10;

/// More people get more of them
fn lay_out(shooters: usize) -> Vec<Target> {
    let end = SHOOT_FOR.as_millis() as u32;
    let share = 1.0 + 0.35 * shooters.saturating_sub(1) as f64;
    let mut targets = Vec::<Target>::new();
    let mut at_ms = 500;
    loop {
        // More and more of them
        let pace = 1.0 - 0.4 * f64::from(at_ms) / f64::from(end);
        let kind = match random_range(0..100) {
            0..45 => Kind::Duck,
            45..82 => Kind::Bullseye,
            82..88 => Kind::Doner,
            _ => Kind::Pigeon,
        };
        if at_ms + kind.for_ms() > end {
            break targets;
        }
        let slots = match kind {
            Kind::Duck | Kind::Pigeon => RAILS,
            Kind::Bullseye => POPUPS,
            Kind::Doner => 2,
        };
        // Not over another one
        let is_free = |slot: &u8| {
            !targets.iter().any(|other| {
                let is_rail = |kind| matches!(kind, Kind::Duck | Kind::Pigeon);
                let is_same = other.slot == *slot
                    && (other.kind == kind || is_rail(other.kind) && is_rail(kind));
                let gap = if is_rail(kind) {
                    450
                } else {
                    other.for_ms + 200
                };
                is_same && at_ms < other.at_ms + gap
            })
        };
        let first = random_range(0..slots);
        if let Some(slot) = (0..slots).map(|i| (first + i) % slots).find(is_free) {
            targets.push(Target {
                kind,
                at_ms,
                for_ms: kind.for_ms(),
                slot,
                hit_by: None,
            });
        }
        let wait = f64::from(random_range(420..900)) * pace / share;
        // Two at once, sometimes
        at_ms += if random_bool(0.15) { 60 } else { wait as u32 };
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Records(BTreeMap<UserId, Record>);

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Record {
    member: DiscordProfile,
    score: i32,
    /// Of the fastest hit of a bullseye
    reaction_ms: Option<u32>,
}

impl StorageValue for Records {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_shooting";
}

/// Best first
#[derive(Debug, Serialize)]
pub struct RecordsView<'a> {
    scores: Vec<(&'a DiscordProfile, i32)>,
    reactions: Vec<(&'a DiscordProfile, u32)>,
}

impl Records {
    fn view(&self) -> RecordsView<'_> {
        let records = self.0.values();
        RecordsView {
            scores: records
                .clone()
                .filter(|record| record.score > 0)
                .map(|record| (&record.member, record.score))
                .sorted_by_key(|(_, score)| Reverse(*score))
                .take(SHOWN_RECORDS)
                .collect(),
            reactions: records
                .filter_map(|record| Some((&record.member, record.reaction_ms?)))
                .sorted_by_key(|(_, ms)| *ms)
                .take(SHOWN_RECORDS)
                .collect(),
        }
    }

    fn add(&mut self, shooter: &Shooter) {
        let member = &shooter.member;
        let record = self.0.entry(member.user_id).or_insert_with(|| Record {
            member: member.clone(),
            score: 0,
            reaction_ms: None,
        });
        record.member = member.clone();
        record.score = record.score.max(shooter.score);
        record.reaction_ms = [record.reaction_ms, shooter.reaction_ms]
            .into_iter()
            .flatten()
            .min();
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    /// Nobody is there
    Waiting,
    Ready,
    Shooting,
    Over,
}

#[derive(Debug, Clone, Serialize)]
struct Shooter {
    /// Of their connection
    id: u64,
    member: DiscordProfile,
    stand: usize,
    score: i32,
    shots: u32,
    hits: u32,
    /// In a row
    streak: u32,
    /// Their fastest of the round
    reaction_ms: Option<u32>,
    #[serde(skip)]
    last_shot_ms: Option<u32>,
}

impl Shooter {
    fn reset(&mut self) {
        *self = Self {
            id: self.id,
            member: self.member.clone(),
            stand: self.stand,
            score: 0,
            shots: 0,
            hits: 0,
            streak: 0,
            reaction_ms: None,
            last_shot_ms: None,
        };
    }
}

// ponytail: rounds aren't saved, a restart ends them
#[derive(Debug)]
pub struct Shooting {
    phase: Phase,
    until: Option<Instant>,
    started_at: Instant,
    shooters: Vec<Shooter>,
    targets: Vec<Target>,
    pub records: Records,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    phase: Phase,
    /// Until the next phase
    left_ms: u64,
    /// Since the first target could come
    elapsed_ms: u64,
    shooters: &'a [Shooter],
    targets: &'a [Target],
    records: RecordsView<'a>,
}

/// What everyone sees of a shot
#[derive(Debug, Serialize)]
pub struct Shot {
    /// How they do after it
    shooter: Shooter,
    /// What they hit first, by index
    target: Option<usize>,
    points: i32,
    /// Where it went, on the plane that the website aims on
    at: [f32; 2],
}

impl Shooting {
    pub fn new(records: Records) -> Self {
        Self {
            phase: Phase::Waiting,
            until: None,
            started_at: Instant::now(),
            shooters: Vec::new(),
            targets: Vec::new(),
            records,
        }
    }

    /// `None` while nothing goes on
    pub fn until(&self) -> Option<Instant> {
        self.until
    }

    pub fn is_shooting(&self) -> bool {
        self.phase == Phase::Shooting
    }

    pub fn view(&self, now: Instant) -> View<'_> {
        let left = self
            .until
            .map(|until| until.saturating_duration_since(now))
            .unwrap_or_default();
        View {
            phase: self.phase,
            left_ms: left.as_millis() as u64,
            elapsed_ms: self.elapsed_ms(now).into(),
            shooters: &self.shooters,
            targets: &self.targets,
            records: self.records.view(),
        }
    }

    fn elapsed_ms(&self, now: Instant) -> u32 {
        now.saturating_duration_since(self.started_at).as_millis() as u32
    }

    /// Before it starts, or for the next round once it's over
    pub fn join(&mut self, id: u64, member: &DiscordProfile, now: Instant) -> bool {
        let is_in = self.shooters.iter().any(|shooter| shooter.id == id);
        if self.phase == Phase::Shooting || (is_in && self.phase == Phase::Ready) {
            return false;
        }
        if !is_in {
            let is_taken = |stand: &usize| self.shooters.iter().any(|s| s.stand == *stand);
            // From the middle
            let Some(stand) = [2, 3, 1, 4, 0, 5]
                .into_iter()
                .find(|stand| !is_taken(stand))
            else {
                return false;
            };
            self.shooters.push(Shooter {
                id,
                member: member.clone(),
                stand,
                score: 0,
                shots: 0,
                hits: 0,
                streak: 0,
                reaction_ms: None,
                last_shot_ms: None,
            });
        }
        if self.phase != Phase::Ready {
            self.phase = Phase::Ready;
            self.until = Some(now + GATHER_FOR);
            self.targets.clear();
            self.shooters.iter_mut().for_each(Shooter::reset);
        }
        debug_assert!(self.shooters.len() <= STANDS);
        true
    }

    /// Someone doesn't want to wait for more people
    pub fn start(&mut self, id: u64, now: Instant) -> bool {
        let is_in = self.shooters.iter().any(|shooter| shooter.id == id);
        let starts_at = Some(now + START_IN);
        let can_start = self.phase == Phase::Ready && is_in && self.until > starts_at;
        if can_start {
            self.until = starts_at;
        }
        can_start
    }

    /// `at_ms` is when they shot, since the start on their page, and `target` what they hit there
    pub fn shoot(
        &mut self,
        id: u64,
        (at_ms, target): (u32, Option<usize>),
        at: [f32; 2],
        now: Instant,
    ) -> Option<Shot> {
        let elapsed_ms = self.elapsed_ms(now);
        let is_valid = self.phase == Phase::Shooting
            && at_ms.abs_diff(elapsed_ms) <= TOLERANCE_MS
            && at.iter().all(|at| at.is_finite());
        let shooter = self.shooters.iter_mut().find(|s| is_valid && s.id == id)?;
        let is_too_soon = shooter
            .last_shot_ms
            .is_some_and(|last_ms| at_ms < last_ms + SHOT_EVERY_MS);
        if is_too_soon {
            return None;
        }
        shooter.last_shot_ms = Some(at_ms);
        shooter.shots += 1;

        let hit = target.and_then(|index| {
            let target = self.targets.get_mut(index)?;
            let is_there = (target.at_ms..=target.at_ms + target.for_ms).contains(&at_ms);
            Some((index, target)).filter(|(_, target)| is_there && target.hit_by.is_none())
        });
        let mut points = 0;
        let target = hit.map(|(index, target)| {
            target.hit_by = Some(id);
            let reaction_ms = at_ms - target.at_ms;
            points = target.kind.points(reaction_ms);
            if target.kind == Kind::Pigeon {
                shooter.streak = 0;
            } else {
                points += shooter.streak.min(MAX_STREAK_BONUS) as i32;
                shooter.streak += 1;
                shooter.hits += 1;
            }
            if target.kind == Kind::Bullseye && reaction_ms >= FASTEST_REACTION_MS {
                let fastest = shooter.reaction_ms.unwrap_or(reaction_ms);
                shooter.reaction_ms = Some(fastest.min(reaction_ms));
            }
            index
        });
        if target.is_none() {
            shooter.streak = 0;
        }
        shooter.score = (shooter.score + points).max(0);
        Some(Shot {
            shooter: shooter.clone(),
            target,
            points,
            at,
        })
    }

    pub fn leave(&mut self, id: u64) -> bool {
        let before = self.shooters.len();
        self.shooters.retain(|shooter| shooter.id != id);
        let has_left = self.shooters.len() != before;
        if has_left && self.shooters.is_empty() {
            self.close();
        }
        has_left
    }

    fn close(&mut self) {
        self.phase = Phase::Waiting;
        self.until = None;
        self.shooters.clear();
        self.targets.clear();
    }

    /// The time is up. Returns whether there may be new records
    pub fn next(&mut self, now: Instant) -> bool {
        match self.phase {
            Phase::Ready => {
                self.phase = Phase::Shooting;
                self.started_at = now;
                self.until = Some(now + SHOOT_FOR);
                self.targets = lay_out(self.shooters.len());
            }
            Phase::Shooting => {
                self.phase = Phase::Over;
                self.until = Some(now + OVER_FOR);
                self.targets.clear();
                self.shooters
                    .sort_by_key(|shooter| (Reverse(shooter.score), Reverse(shooter.hits)));
                for shooter in &self.shooters {
                    self.records.add(shooter);
                }
                return true;
            }
            Phase::Over | Phase::Waiting => self.close(),
        }
        false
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

    fn target(kind: Kind, at_ms: u32) -> Target {
        Target {
            kind,
            at_ms,
            for_ms: kind.for_ms(),
            slot: 0,
            hit_by: None,
        }
    }

    const MIDDLE: [f32; 2] = [0.0, 2.0];

    #[test]
    fn targets_come_all_along_and_never_on_each_other() {
        for shooters in [1, 6] {
            for _ in 0..50 {
                let targets = lay_out(shooters);
                assert!((40..260).contains(&targets.len()), "{}", targets.len());
                let last = targets.last().unwrap();
                assert!(last.at_ms + last.for_ms <= SHOOT_FOR.as_millis() as u32);
                assert!(last.at_ms > 38_000);
                assert!(targets.is_sorted_by_key(|target| target.at_ms));
                for (a, b) in targets.iter().tuple_combinations() {
                    let is_same = a.kind == Kind::Bullseye && b.kind == a.kind && a.slot == b.slot;
                    assert!(!is_same || b.at_ms > a.at_ms + a.for_ms);
                }
            }
        }
    }

    #[test]
    fn the_first_to_hit_gets_the_points() {
        let start = Instant::now();
        let mut range = Shooting::new(Records::default());
        assert!(range.join(1, &member(1), start) && !range.join(1, &member(1), start));
        assert!(range.join(2, &member(2), start) && range.start(2, start));
        assert!(range.shoot(1, (0, None), MIDDLE, start).is_none());
        assert!(!range.next(start) && range.is_shooting());
        assert!(!range.join(3, &member(3), start));
        range.targets = vec![
            target(Kind::Bullseye, 1_000),
            target(Kind::Duck, 1_000),
            target(Kind::Pigeon, 1_000),
        ];
        let mut shoot = |id: u64, at_ms: u32, target: Option<usize>| {
            let now = start + Duration::from_millis(at_ms.into());
            range.shoot(id, (at_ms, target), MIDDLE, now)
        };
        // Not there yet
        assert_eq!(shoot(1, 900, Some(0)).unwrap().target, None);
        let shot = shoot(1, 1_500, Some(0)).unwrap();
        assert_eq!((shot.points, shot.shooter.reaction_ms), (22, Some(500)));
        // Too late, and it's a miss
        let late = shoot(2, 1_501, Some(0)).unwrap();
        assert_eq!((late.points, late.target), (0, None));
        assert!(shoot(1, 1_550, Some(1)).is_none());
        // One more point for the second one in a row
        assert_eq!(shoot(1, 1_800, Some(1)).unwrap().points, 11);
        let pigeon = shoot(1, 2_100, Some(2)).unwrap();
        assert_eq!((pigeon.points, pigeon.shooter.streak), (-25, 0));
        assert_eq!(pigeon.shooter.score, 8);
        assert_eq!((pigeon.shooter.hits, pigeon.shooter.shots), (2, 4));
        // From another time
        let now = start + Duration::from_secs(20);
        assert!(range.shoot(1, (2_500, None), MIDDLE, now).is_none());
    }

    #[test]
    fn records_are_kept_and_rounds_follow_each_other() {
        let now = Instant::now();
        let mut range = Shooting::new(Records::default());
        range.join(1, &member(1), now);
        range.join(2, &member(2), now);
        range.next(now);
        range.targets = vec![target(Kind::Bullseye, 0)];
        let later = now + Duration::from_millis(300);
        range.shoot(2, (300, Some(0)), MIDDLE, later).unwrap();
        assert!(range.next(now) && range.view(now).phase == Phase::Over);
        assert_eq!(range.shooters[0].id, 2);
        let records = range.records.view();
        assert_eq!((records.scores[0].1, records.reactions[0].1), (25, 300));
        assert_eq!(records.scores.len(), 1);
        // Both stay for the next one
        assert!(range.join(1, &member(1), now) && !range.join(2, &member(2), now));
        assert_eq!((range.shooters.len(), range.shooters[0].score), (2, 0));
        assert!(range.leave(1) && range.leave(2) && !range.leave(2));
        assert!(range.until().is_none());
        for id in 0..STANDS as u64 {
            assert!(range.join(id, &member(id + 1), now));
        }
        assert!(!range.join(9, &member(9), now));
    }
}
