import { expect, it } from 'vitest';
import { ARENA_AREAS, CIRCUIT } from './arena';
import {
  alongBarrier,
  BOOST_PADS,
  isBarrierAt,
  isOnTrack,
  isWrongWay,
  nearestOnTrack,
  onTrack,
  PIT_GATE,
  START,
  TRACK
} from './circuit';
import { canStandInHall } from './city';
import { isFurnitureAt } from './floors';
import {
  createDrive,
  createPace,
  formatDiff,
  formatTime,
  GATES_PER_LAP,
  ghostAt,
  gridSpot,
  isNearStart
} from './grand-prix';

const isFree = ({ x, z }: { x: number; z: number }) => {
  const at = { x: CIRCUIT.x + x, z: CIRCUIT.z + z };
  return canStandInHall(ARENA_AREAS, at.x, at.z) && !isFurnitureAt(at.x, at.z);
};
/** A bit more than a lap, from the grid */
const lap = [gridSpot(0), ...Array.from({ length: 1500 }, (_, i) => onTrack((i / 1470) % 1))];

it('has a closed track with nothing on it, and sections that are apart', () => {
  // Compared once: `expect` is slow, and there are many pairs
  let closest = Infinity;
  TRACK.forEach((point, i) => {
    const next = TRACK[(i + 1) % TRACK.length];
    expect(Math.hypot(next.x - point.x, next.z - point.z)).toBeLessThan(0.8);
    expect(isFree(point)).toBe(true);
    // Further along the track, it's further than two halves of it and their barriers
    TRACK.forEach((other, k) => {
      const steps = Math.min(Math.abs(i - k), TRACK.length - Math.abs(i - k));
      if (steps < 45) return;
      closest = Math.min(closest, Math.hypot(other.x - point.x, other.z - point.z));
    });
  });
  expect(closest).toBeGreaterThan(10.2);
  for (let i = 0; i < 12; i++) expect(isFree(gridSpot(i)) && isNearStart(gridSpot(i))).toBe(true);
  for (const pad of BOOST_PADS) expect(isOnTrack(pad)).toBe(true);
  // Straight ahead from the last one to the line
  expect(onTrack(0.99).heading).toBeCloseTo(BOOST_PADS.at(-1)!.heading);
  expect(BOOST_PADS.at(-1)!.z).toBeCloseTo(START.z);
});

it('says when karts go the wrong way, not across the track', () => {
  for (let i = 0; i < 100; i++) {
    const { heading, ...at } = onTrack(i / 100);
    expect(isWrongWay(at, heading)).toBe(false);
    expect(isWrongWay(at, heading + Math.PI / 2)).toBe(false);
    expect(isWrongWay(at, heading + Math.PI)).toBe(true);
  }
  // In the paddock
  expect(isWrongWay({ x: -6, z: -28 }, Math.PI / 2)).toBe(false);
});

it('keeps karts between the barriers, however fast, and lets them out at the gate', () => {
  for (let i = 0; i < 40; i++) {
    const { x, z } = onTrack(i / 40);
    for (const angle of [0, 1, 2, 3, 4, 5, 6]) {
      let at = { x, z };
      // 28 m/s at 10 frames per second
      for (let step = 0; step < 12; step++) {
        const to = { x: at.x + 2.8 * Math.cos(angle), z: at.z + 2.8 * Math.sin(angle) };
        at = alongBarrier(at, to);
        if (at.x > PIT_GATE.left && at.x < PIT_GATE.right && at.z < START.z) break;
        expect(nearestOnTrack(at).distance).toBeLessThan(4);
      }
    }
  }
  const gate = { x: (PIT_GATE.left + PIT_GATE.right) / 2, z: START.z };
  const outside = { ...gate, z: START.z - 5.8 };
  expect(alongBarrier({ ...gate, z: START.z - 3.5 }, outside)).toEqual(outside);
  expect(isBarrierAt({ x: 10, z: START.z - 4.8 })).toBe(true);
  // From the paddock, next to the gate
  expect(alongBarrier({ x: 10, z: START.z - 6 }, { x: 10, z: START.z - 5 }).z).toBeCloseTo(
    START.z - 5.45,
    1
  );
});

it('counts a lap once every gate is passed, and has its path', () => {
  const race = createDrive(1000);
  const events = lap.flatMap((at, i) => race.update(at, 1000 + i * 12) ?? []);
  expect(events.map(({ gates }) => gates)).toEqual(
    Array.from({ length: GATES_PER_LAP }, (_, i) => i + 1)
  );
  const finished = events.at(-1)!.lap;
  expect(race.next).toBe(0);
  expect(finished!.path).toHaveLength(128);
  // The limit of the plugin
  expect(Math.max(...finished!.path.map(Math.abs))).toBeLessThan(5000);
  // The limit of the plugin's messages
  expect(JSON.stringify({ type: 'finish_lap', ...finished }).length).toBeLessThan(1000);
  const start = ghostAt(finished!.path, 0)!;
  expect(Math.hypot(start.x - lap[0].x, start.z - lap[0].z)).toBeLessThan(0.1);
  // To the east
  expect(ghostAt(finished!.path, 0.05)!.heading).toBeCloseTo(-Math.PI / 2, 0);
  expect(ghostAt(finished!.path, 1)).toBeNull();
  // Not straight to the line
  expect(createDrive(0).update({ x: 5, z: START.z }, 5)).toBeNull();
});

it('compares laps where they are on the track', () => {
  const drive = (msPerPoint: number) => {
    const race = createDrive(0);
    const at = lap.map((point, i) => {
      const { lap: finished } = race.update(point, i * msPerPoint) ?? { lap: null };
      return { meters: race.meters, ms: i * msPerPoint, finished };
    });
    return at.slice(0, at.findIndex(({ finished }) => finished) + 1);
  };
  const [fast, slow] = [drive(12), drive(15)];
  const pace = createPace(fast.at(-1)!.finished!);
  // From behind the line, which is not the end of a lap
  expect(fast[0].meters).toBeLessThan(0);
  // A quarter slower, all the way around
  for (const { meters, ms } of slow.slice(300, -1)) {
    expect(Math.abs(ms - pace(meters) - ms / 5)).toBeLessThan(250);
  }
  for (const { meters, ms } of fast.slice(0, -1)) {
    expect(Math.abs(ms - pace(meters))).toBeLessThan(250);
  }
  expect([-40, 1250].map(formatDiff)).toEqual(['−0.04', '+1.25']);
});

it('writes times', () => {
  expect([9_990, 61_250, 125_000].map(formatTime)).toEqual(['9.9', '1:01.2', '2:05.0']);
});
