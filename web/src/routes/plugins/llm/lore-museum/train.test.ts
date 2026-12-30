import { expect, it } from 'vitest';
import { CAR, carried, canStandInTrain, isInside, isInTrain, isOnRide } from './train';
import {
  announcementAt,
  canCall,
  distanceFrom,
  platformAt,
  skipFor,
  STOP_SECONDS,
  timetable,
  TRAIN_SEATS,
  TRAIN_STOPS,
  waitAt,
  type Stop
} from './train';
import { canStandOnFloors, floorAt, isFurnitureAt } from './floors';

type Point = { x: number; z: number };
const CYCLE = 80;
const canStand = (point: Point, clock: number) =>
  (canStandOnFloors([], point.x, point.z) && !isFurnitureAt(point.x, point.z)) ||
  canStandInTrain(point, timetable(clock));

/** Tries to walk by a step, like people do, then the train takes them along */
function live(own: Point, clock: number, dx: number, dz: number) {
  const to = { x: own.x + dx, z: own.z + dz };
  if (canStand(to, clock)) Object.assign(own, to);
  const moved = carried(own, timetable(clock));
  if (moved) Object.assign(own, moved);
}

it('comes to both stops, for long enough, and never makes anyone wait for more than about a minute', () => {
  for (const stop of ['house', 'mall'] as Stop[]) {
    let open = 0;
    for (let clock = 0; clock < CYCLE; clock += 0.5) {
      const now = timetable(1e9 + clock);
      const wait = waitAt(stop, now);
      expect(wait.seconds).toBeGreaterThan(0);
      if (!wait.isThere) expect(wait.seconds).toBeLessThanOrEqual(65);
      // What the board says is what happens
      const then = waitAt(stop, timetable(1e9 + clock + wait.seconds + 0.01));
      expect(then.isThere).toBe(!wait.isThere);
      if (wait.isThere) expect(distanceFrom(stop, now)).toBe(0);
      if (now.place === TRAIN_STOPS[stop] && now.openness > 0.5) open += 0.5;
    }
    expect(open).toBeGreaterThan(STOP_SECONDS - 2);
  }
});

it('takes who walks in it to the other stop, both ways, and lets them out', () => {
  for (const [start, from, to] of [
    [0, 'house', 'mall'],
    [40, 'mall', 'house']
  ] as const) {
    const { x, z } = TRAIN_STOPS[from];
    const own = { x: x + 4, z: z - 2.6 };
    for (let clock = start + 5; clock < start + 10; clock += 0.05) live(own, clock, 0, 0.1);
    expect(isInTrain(own)).toBe(true);
    const offset = own.x - x;
    for (let clock = start + 15; clock < start + 40; clock += 0.05) {
      live(own, clock, 0, -0.1);
      expect(isOnRide(own)).toBe(true);
      expect(floorAt(own)).toBeNull();
    }
    for (let clock = start + 40; clock < start + 46; clock += 0.05) live(own, clock, 0, -0.05);
    expect(floorAt(own)).toBe(to);
    expect(isInTrain(own)).toBe(false);
    expect(own.x - TRAIN_STOPS[to].x).toBeCloseTo(offset);
  }
});

it('leaves nobody between its doors, nor on the tracks', () => {
  const { x, z } = TRAIN_STOPS.house;
  // While it's away
  expect(canStand({ x: x + 4, z: z - 2 }, 30)).toBe(false);
  expect(canStand({ x: x + 4, z: z - 2 }, 5)).toBe(true);
  for (let dz = -2.29; dz < -1; dz += 0.05) {
    const own = { x: x + 4, z: z + dz };
    live(own, 14.9, 0, 0);
    expect(canStand(own, 14.9)).toBe(true);
    live(own, 15.1, 0, 0);
    expect(canStand(own, 15.1)).toBe(true);
    expect(isOnRide(own) || canStandOnFloors([], own.x, own.z)).toBe(true);
  }
});

it('has seats only for who is inside, not through its wall', () => {
  const { x, z } = TRAIN_STOPS.house;
  expect(isInside({ x, z: z - 2.3 })).toBe(false);
  expect(isInside({ x: x + 4, z: z - 1.5 })).toBe(false);
  expect(isInside({ x, z: z - 0.5 })).toBe(true);
  expect(TRAIN_SEATS.every(isInside)).toBe(true);
});

/** From the call to its doors. `others` move with it */
function waitAfterCall(stop: Stop, start: number, others: Point[]) {
  let [skipped, clock] = [0, start];
  for (; clock < start + 100; clock += 0.05) {
    const now = timetable(clock + skipped);
    if (waitAt(stop, now).isThere) return clock - start;
    for (const other of others) Object.assign(other, carried(other, now) ?? other);
    const before = distanceFrom(stop, now);
    const skip = skipFor(stop, now, others);
    skipped += skip;
    // Nobody who waits sees it jump
    const after = distanceFrom(stop, timetable(clock + skipped));
    if (skip > 0 && before) expect(after).toBeCloseTo(before);
  }
  return Infinity;
}

it('comes earlier when it is called, not at the cost of who is in it or waits at the other stop', () => {
  const [house, mall] = [TRAIN_STOPS.house, TRAIN_STOPS.mall];
  for (let start = 0; start < CYCLE; start += 0.7) {
    for (const stop of ['house', 'mall'] as Stop[]) {
      const usual = waitAt(stop, timetable(start));
      if (usual.isThere) continue;
      const wait = waitAfterCall(stop, start, []);
      expect(wait).toBeLessThan(Math.min(usual.seconds, 19.1) + 0.1);
      const seat = { ...TRAIN_SEATS[0] };
      expect(waitAfterCall(stop, start, [seat])).toBeLessThan(Math.min(usual.seconds, 55.1) + 0.1);
    }
  }
  // Riding to the mall, for the house
  const now = timetable(25);
  const rider = carried(TRAIN_SEATS[0], now)!;
  expect(skipFor('house', now, [rider])).toBe(0);
  expect(skipFor('house', now, [{ x: mall.x, z: mall.z - 4 }])).toBe(0);
  expect(skipFor('house', now, [{ x: house.x, z: house.z - 4 }])).toBeGreaterThan(0);
  expect(canCall('mall', timetable(30))).toBe(false);
  expect(platformAt({ x: house.x, z: house.z - 4 })).toBe('house');
  expect(platformAt(house)).toBeNull();
});

it('announces three things on each ride, and nothing in between', () => {
  for (const start of [0, 40]) {
    const said = new Set<string | null>();
    for (let clock = start; clock < start + 40; clock += 0.1) {
      const line = announcementAt(timetable(clock));
      if (line !== null) expect(line.length).toBeGreaterThan(10);
      said.add(line);
    }
    expect(said.size).toBe(4);
    expect(announcementAt(timetable(start + 15.5))).toBeNull();
  }
});

it('is always around who is in it, whatever their page missed', () => {
  for (const at of TRAIN_SEATS) {
    for (let clock = 0; clock < CYCLE; clock += 3.3) {
      const { x, z } = carried(at, timetable(clock)) ?? at;
      expect(carried({ x, z }, timetable(clock))).toBeNull();
      const { place } = timetable(clock);
      expect(Math.abs(x - place.x)).toBeLessThan(CAR.length / 2);
      // Another seat, for who sits
      expect(TRAIN_SEATS.some((seat) => Math.hypot(seat.x - x, seat.z - z) < 0.001)).toBe(true);
    }
  }
});
