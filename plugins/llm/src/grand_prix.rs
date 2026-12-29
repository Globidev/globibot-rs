//! The go-kart races of the arena: a few laps of its circuit, all on the same vehicle. The website
//! drives and times, this has the race and the best laps.
// ponytail: laps are whatever the website says, within reason. It's among friends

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
use serde::{Deserialize, Serialize};

const LAPS: usize = 3;
/// More than there are on the website
const MAX_VEHICLES: u8 = 16;
/// The circuit is 287 m long, and karts do 21 m/s, more after a boost pad
const LAP_MS: std::ops::RangeInclusive<u32> = 9_000..=600_000;
/// x and z of each point of a lap, in centimeters from the middle of the circuit
const PATH_LEN: usize = 128;
const MAX_CENTIMETERS: u16 = 5_000;
const SHOWN_LAPS: usize = 5;

const GATHER_FOR: Duration = Duration::from_secs(30);
/// Once everyone is there
const START_IN: Duration = Duration::from_secs(5);
const RACE_FOR: Duration = Duration::from_secs(5 * 60);
/// After the first one is there
const FINISH_FOR: Duration = Duration::from_secs(45);
const OVER_FOR: Duration = Duration::from_secs(15);
/// Between the clock of the website and ours
const TOLERANCE: Duration = Duration::from_secs(2);

/// Same as on the website, with the line
const GATES_PER_LAP: u16 = 14;
/// Where everyone gets a banana and a shell, each lap: the same for the first and the last one, and
/// what wasn't thrown doesn't add up
const ITEM_GATE: u16 = 2;
/// On the website, `SHELL_MS`
const SHELL_FOR: Duration = Duration::from_secs(3);

pub const BEST_LAPS_KEY: &str = "latest";

/// Everyone's, by index in the website's list of vehicles
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct BestLaps(BTreeMap<u8, BTreeMap<UserId, Lap>>);

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Lap {
    member: DiscordProfile,
    ms: u32,
    /// Evenly over the time of the lap: the ghost of the best one is on the course
    path: Vec<i16>,
}

impl StorageValue for BestLaps {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_grand_prix";
}

#[derive(Debug, Serialize)]
pub struct VehicleLaps<'a> {
    /// The fastest first
    best: Vec<ShownLap<'a>>,
    /// The path of the fastest
    ghost: &'a [i16],
}

#[derive(Debug, Serialize)]
pub struct OwnLap<'a> {
    ms: u32,
    path: &'a [i16],
}

#[derive(Debug, Serialize)]
struct ShownLap<'a> {
    member: &'a DiscordProfile,
    ms: u32,
}

impl BestLaps {
    pub fn view(&self) -> BTreeMap<u8, VehicleLaps<'_>> {
        self.0
            .iter()
            .map(|(vehicle, laps)| {
                let sorted = laps.values().sorted_by_key(|lap| lap.ms).collect_vec();
                let ghost = sorted.first().map_or(&[][..], |lap| &lap.path);
                let best = sorted
                    .iter()
                    .take(SHOWN_LAPS)
                    .map(|lap| ShownLap {
                        member: &lap.member,
                        ms: lap.ms,
                    })
                    .collect();
                (*vehicle, VehicleLaps { best, ghost })
            })
            .collect()
    }

    /// The best of one racer by vehicle, for their page to compare while they drive
    pub fn of(&self, user_id: UserId) -> BTreeMap<u8, OwnLap<'_>> {
        self.0
            .iter()
            .filter_map(|(vehicle, laps)| {
                let Lap { ms, path, .. } = laps.get(&user_id)?;
                Some((*vehicle, OwnLap { ms: *ms, path }))
            })
            .collect()
    }

    /// Returns whether it's their best
    fn add(&mut self, vehicle: u8, lap: Lap) -> bool {
        let laps = self.0.entry(vehicle).or_default();
        let is_best = laps
            .get(&lap.member.user_id)
            .is_none_or(|before| lap.ms < before.ms);
        if is_best {
            laps.insert(lap.member.user_id, lap);
        }
        is_best
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    /// On the grid
    Ready,
    Racing,
    Over,
}

// ponytail: not saved, a restart ends the race
#[derive(Debug)]
pub struct Race {
    vehicle: u8,
    phase: Phase,
    until: Instant,
    /// When it turned green
    started_at: Instant,
    /// In the order they came to the grid
    racers: Vec<Racer>,
    /// On the track. Every page moves the shells by itself
    items: Vec<Item>,
    next_item: u32,
    last_hit: Option<(Hit, Instant)>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ItemKind {
    /// Stays where it's dropped
    Banana,
    /// Goes along the track, for a while
    Shell,
}

#[derive(Debug)]
struct Item {
    id: u32,
    kind: ItemKind,
    /// Of the connection of who threw it
    by: u64,
    /// In centimeters from the middle of the circuit
    x: i16,
    z: i16,
    thrown_at: Instant,
}

#[derive(Debug, Clone, Copy, Serialize)]
struct Hit {
    kind: ItemKind,
    by: u64,
    racer: u64,
}

#[derive(Debug, Serialize)]
struct ItemView {
    id: u32,
    kind: ItemKind,
    by: u64,
    x: i16,
    z: i16,
    age_ms: u64,
}

#[derive(Debug, Serialize)]
struct HitView {
    #[serde(flatten)]
    hit: Hit,
    age_ms: u64,
}

#[derive(Debug, Serialize)]
struct Racer {
    /// Of their connection
    id: u64,
    member: DiscordProfile,
    laps_ms: Vec<u32>,
    /// How many they went through, over all laps
    gates: u16,
    #[serde(skip)]
    last_gate_at: Instant,
    /// Once they're there
    total_ms: Option<u32>,
    /// Whether they still have theirs
    banana: bool,
    shell: bool,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    vehicle: u8,
    phase: Phase,
    /// Until the next phase
    left_ms: u64,
    /// Since it turned green
    elapsed_ms: u64,
    laps: usize,
    /// The first one first. On the grid, in the order they came
    racers: Vec<&'a Racer>,
    items: Vec<ItemView>,
    last_hit: Option<HitView>,
}

impl Race {
    pub fn new(vehicle: u8, now: Instant) -> Option<Self> {
        (vehicle < MAX_VEHICLES).then(|| Self {
            vehicle,
            phase: Phase::Ready,
            until: now + GATHER_FOR,
            started_at: now,
            racers: Vec::new(),
            items: Vec::new(),
            next_item: 0,
            last_hit: None,
        })
    }

    pub fn until(&self) -> Instant {
        self.until
    }

    pub fn is_racing(&self) -> bool {
        self.phase == Phase::Racing
    }

    pub fn is_over(&self) -> bool {
        self.phase == Phase::Over
    }

    pub fn view(&self, now: Instant) -> View<'_> {
        let age_ms = |since| now.saturating_duration_since(since).as_millis() as u64;
        View {
            vehicle: self.vehicle,
            phase: self.phase,
            left_ms: self.until.saturating_duration_since(now).as_millis() as u64,
            elapsed_ms: age_ms(self.started_at),
            laps: LAPS,
            racers: self
                .racers
                .iter()
                .sorted_by_key(|racer| {
                    let total = racer.total_ms.unwrap_or(u32::MAX);
                    (total, Reverse(racer.gates), racer.last_gate_at)
                })
                .collect(),
            items: self
                .items
                .iter()
                .filter(|item| !item.is_gone(now))
                .map(|item| ItemView {
                    id: item.id,
                    kind: item.kind,
                    by: item.by,
                    x: item.x,
                    z: item.z,
                    age_ms: age_ms(item.thrown_at),
                })
                .collect(),
            last_hit: self.last_hit.map(|(hit, at)| HitView {
                hit,
                age_ms: age_ms(at),
            }),
        }
    }

    pub fn join(&mut self, id: u64, member: &DiscordProfile, now: Instant) -> bool {
        let is_in = self.racers.iter().any(|racer| racer.id == id);
        if self.phase != Phase::Ready || is_in {
            return false;
        }
        self.racers.push(Racer {
            id,
            member: member.clone(),
            laps_ms: Vec::new(),
            gates: 0,
            last_gate_at: now,
            total_ms: None,
            banana: false,
            shell: false,
        });
        true
    }

    /// Someone on the grid doesn't want to wait for more people
    pub fn start(&mut self, id: u64, now: Instant) -> bool {
        let is_in = self.racers.iter().any(|racer| racer.id == id);
        let can_start = self.phase == Phase::Ready && is_in && self.until > now + START_IN;
        if can_start {
            self.until = now + START_IN;
        }
        can_start
    }

    fn racing(&mut self, id: u64) -> Option<&mut Racer> {
        let is_racing = self.phase == Phase::Racing;
        self.racers
            .iter_mut()
            .find(|racer| is_racing && racer.id == id && racer.total_ms.is_none())
    }

    pub fn pass_gate(&mut self, id: u64, gates: u16, now: Instant) -> bool {
        // One at a time
        let next = self.racing(id).filter(|racer| gates == racer.gates + 1);
        next.map(|racer| {
            racer.gates = gates;
            racer.last_gate_at = now;
            if gates % GATES_PER_LAP == ITEM_GATE {
                racer.banana = true;
                racer.shell = true;
            }
        })
        .is_some()
    }

    /// From where they are, in centimeters
    pub fn throw(&mut self, id: u64, kind: ItemKind, (x, z): (i16, i16), now: Instant) -> bool {
        let is_place = [x, z].iter().all(|at| at.unsigned_abs() <= MAX_CENTIMETERS);
        let Some(racer) = self.racing(id).filter(|_| is_place) else {
            return false;
        };
        let held = match kind {
            ItemKind::Banana => &mut racer.banana,
            ItemKind::Shell => &mut racer.shell,
        };
        if !std::mem::take(held) {
            return false;
        }
        // One banana each on the track, or it would be full of them in the last lap
        let is_replaced = |item: &Item| item.by == id && item.kind == kind;
        self.items
            .retain(|item| !item.is_gone(now) && !is_replaced(item));
        self.items.push(Item {
            id: self.next_item,
            kind,
            by: id,
            x,
            z,
            thrown_at: now,
        });
        self.next_item += 1;
        true
    }

    /// Whoever is hit says so: only their page knows where they really are
    pub fn hit(&mut self, id: u64, item: u32, now: Instant) -> bool {
        if self.racing(id).is_none() {
            return false;
        }
        let is_it = |other: &Item| {
            let is_own_shell = other.kind == ItemKind::Shell && other.by == id;
            other.id == item && !other.is_gone(now) && !is_own_shell
        };
        let Some(index) = self.items.iter().position(is_it) else {
            return false;
        };
        let Item { kind, by, .. } = self.items.remove(index);
        let hit = Hit {
            kind,
            by,
            racer: id,
        };
        self.last_hit = Some((hit, now));
        true
    }

    /// A banana was in the way of a shell, says who threw it: both are gone
    pub fn stop_shell(&mut self, id: u64, shell: u32, banana: u32) -> bool {
        let is_there = |id: u32, kind| move |item: &Item| item.id == id && item.kind == kind;
        let is_shell = is_there(shell, ItemKind::Shell);
        let is_banana = is_there(banana, ItemKind::Banana);
        let can_stop = self
            .items
            .iter()
            .any(|item| is_shell(item) && item.by == id)
            && self.items.iter().any(is_banana);
        if can_stop {
            self.items
                .retain(|item| !is_shell(item) && !is_banana(item));
        }
        can_stop
    }

    /// `None` if it can't be, otherwise whether it's their best one
    pub fn finish_lap(
        &mut self,
        id: u64,
        (ms, path): (u32, &[i16]),
        best_laps: &mut BestLaps,
        now: Instant,
    ) -> Option<bool> {
        let elapsed = now.saturating_duration_since(self.started_at) + TOLERANCE;
        let is_path =
            path.len() == PATH_LEN && path.iter().all(|at| at.unsigned_abs() <= MAX_CENTIMETERS);
        let vehicle = self.vehicle;
        let racer = self
            .racing(id)
            .filter(|_| is_path && LAP_MS.contains(&ms))?;
        let raced_ms = racer.laps_ms.iter().sum::<u32>() + ms;
        if Duration::from_millis(raced_ms.into()) > elapsed {
            return None;
        }
        racer.laps_ms.push(ms);
        let lap = Lap {
            member: racer.member.clone(),
            ms,
            path: path.to_vec(),
        };
        if racer.laps_ms.len() == LAPS {
            racer.total_ms = Some(raced_ms);
            self.until = self.until.min(now + FINISH_FOR);
            self.end_if_all_there(now);
        }
        Some(best_laps.add(vehicle, lap))
    }

    /// Whoever is already there stays in the results
    pub fn leave(&mut self, id: u64, now: Instant) -> bool {
        let before = self.racers.len();
        self.racers
            .retain(|racer| racer.id != id || racer.total_ms.is_some());
        let has_left = self.racers.len() != before;
        if has_left {
            self.end_if_all_there(now);
        }
        has_left
    }

    fn end_if_all_there(&mut self, now: Instant) {
        if self.racers.iter().all(|racer| racer.total_ms.is_some()) {
            self.until = now;
        }
    }

    /// The time is up. Returns whether it goes on
    pub fn next(&mut self, now: Instant) -> bool {
        if self.racers.is_empty() {
            return false;
        }
        let duration = match self.phase {
            Phase::Ready => {
                self.phase = Phase::Racing;
                self.started_at = now;
                RACE_FOR
            }
            Phase::Racing => {
                self.phase = Phase::Over;
                self.items.clear();
                self.last_hit = None;
                OVER_FOR
            }
            Phase::Over => return false,
        };
        self.until = now + duration;
        true
    }
}

impl Item {
    fn is_gone(&self, now: Instant) -> bool {
        // A bit more: who it hits may only say so now
        let shell_until = self.thrown_at + SHELL_FOR + TOLERANCE;
        self.kind == ItemKind::Shell && now > shell_until
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PATH: [i16; PATH_LEN] = [100; PATH_LEN];

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    fn order(race: &Race) -> Vec<u64> {
        let view = race.view(Instant::now());
        view.racers.iter().map(|racer| racer.id).collect()
    }

    #[test]
    fn the_fastest_wins() {
        let start = Instant::now();
        let at = |seconds: u64| start + Duration::from_secs(seconds);
        let mut best = BestLaps::default();
        assert!(Race::new(MAX_VEHICLES, start).is_none());
        let mut race = Race::new(1, start).unwrap();
        for id in [1, 2, 3] {
            assert!(race.join(id, &member(id), at(id)));
        }
        assert!(!race.join(1, &member(1), start));
        assert!(!race.pass_gate(1, 1, start) && !race.start(4, start));
        assert!(race.start(2, at(4)) && !race.start(3, at(5)));
        assert_eq!(race.until(), at(9));

        assert!(race.next(at(10)));
        assert!(!race.join(4, &member(4), at(10)));
        assert!(race.pass_gate(2, 1, at(12)) && race.pass_gate(1, 1, at(13)));
        assert!(!race.pass_gate(1, 3, at(13)));
        assert_eq!(order(&race), [2, 1, 3]);

        let mut lap =
            |race: &mut Race, id, ms, now| race.finish_lap(id, (ms, &PATH), &mut best, now);
        // Too fast, or longer than they've been racing
        assert_eq!(lap(&mut race, 1, 5_000, at(40)), None);
        assert_eq!(lap(&mut race, 1, 40_000, at(40)), None);
        assert_eq!(lap(&mut race, 1, 20_000, at(30)), Some(true));
        assert_eq!(lap(&mut race, 1, 21_000, at(51)), Some(false));
        assert_eq!(lap(&mut race, 2, 22_000, at(32)), Some(true));
        assert_eq!(lap(&mut race, 2, 22_000, at(54)), Some(false));
        assert_eq!(lap(&mut race, 1, 20_000, at(71)), Some(false));
        assert_eq!(lap(&mut race, 1, 20_000, at(90)), None);
        assert_eq!(race.until(), at(71) + FINISH_FOR);
        assert_eq!(lap(&mut race, 2, 22_000, at(76)), Some(false));
        assert_eq!(order(&race), [1, 2, 3]);
        assert!(!race.leave(2, at(77)));

        // The last one gives up
        assert!(race.leave(3, at(80)));
        assert_eq!(race.until(), at(80));
        assert!(race.next(at(80)) && race.is_over());
        assert!(!race.next(at(95)));

        let view = best.view();
        let times = view[&1].best.iter().map(|lap| lap.ms).collect_vec();
        assert_eq!(times, [20_000, 22_000]);
        assert_eq!(view[&1].ghost, PATH);
        assert_eq!(best.of(member(1).user_id)[&1].path, PATH);
        assert!(best.of(member(3).user_id).is_empty());
    }

    #[test]
    fn everyone_gets_one_of_each_per_lap() {
        let start = Instant::now();
        let at = |seconds: u64| start + Duration::from_secs(seconds);
        let mut race = Race::new(4, start).unwrap();
        for id in [1, 2] {
            race.join(id, &member(id), start);
        }
        race.next(start);
        let (banana, shell) = (ItemKind::Banana, ItemKind::Shell);
        let mut gates = [0; 2];
        let mut pass_gates = |race: &mut Race, id: u64, count: u16| {
            for _ in 0..count {
                gates[id as usize - 1] += 1;
                assert!(race.pass_gate(id, gates[id as usize - 1], start));
            }
        };
        // Not before the boxes
        pass_gates(&mut race, 1, 1);
        assert!(!race.throw(1, shell, (0, 0), at(3)));
        pass_gates(&mut race, 1, 1);
        assert!(!race.throw(1, shell, (0, 9_000), at(3)));
        assert!(race.throw(1, shell, (0, 0), at(3)) && !race.throw(1, shell, (0, 0), at(3)));
        assert!(race.throw(1, banana, (100, 0), at(3)));

        // Not by our own shell, and only once
        assert!(!race.hit(1, 0, at(4)) && race.hit(2, 0, at(4)) && !race.hit(2, 0, at(4)));
        let view = serde_json::to_value(race.view(at(5))).unwrap();
        assert_eq!(
            view["last_hit"],
            serde_json::json!({ "kind": "shell", "by": 1, "racer": 2, "age_ms": 1000 })
        );
        assert_eq!(view["items"].as_array().unwrap().len(), 1);

        // One banana each on the track, the shells of others don't stop for us
        pass_gates(&mut race, 1, GATES_PER_LAP);
        assert!(race.throw(1, banana, (0, 100), at(20)) && !race.hit(2, 1, at(20)));
        pass_gates(&mut race, 2, 2);
        assert!(race.throw(2, shell, (0, 0), at(21)));
        assert!(!race.stop_shell(1, 3, 2) && !race.stop_shell(2, 2, 3));
        assert!(race.stop_shell(2, 3, 2) && race.items.is_empty());

        // Gone by itself
        assert!(race.throw(1, shell, (0, 0), at(30)) && !race.hit(2, 4, at(36)));
        assert!(race.view(at(36)).items.is_empty());
    }

    #[test]
    fn best_laps_are_saved_and_races_without_anyone_end() {
        let mut best = BestLaps::default();
        let (member, path) = (member(1), PATH.to_vec());
        let ms = 20_000;
        assert!(best.add(3, Lap { member, ms, path }));
        let json = serde_json::to_string(&best).unwrap();
        let best: BestLaps = serde_json::from_str(&json).unwrap();
        assert_eq!(best.view()[&3].best[0].ms, 20_000);

        let now = Instant::now();
        let mut race = Race::new(0, now).unwrap();
        race.join(1, &super::tests::member(1), now);
        assert!(race.leave(1, now));
        assert_eq!(race.until(), now);
        assert!(!race.next(now));
    }
}
