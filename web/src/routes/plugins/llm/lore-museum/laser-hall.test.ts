import { expect, it } from 'vitest';
import { canStandInHall } from './city';
import { floorAt } from './floors';
import { groundOf, isInTheWay } from './ground';
import { advance, newRunner } from './movement';
import { GALLERY_SPOTS } from './starboard';
import {
  BRIEFING,
  briefingPlace,
  endOfShot,
  hitBy,
  hitsBase,
  isHome,
  LASER_BASES,
  HALF_HALL,
  isInSight,
  LASER_AREAS,
  LASER_Z,
  POSTER_SPOTS,
  solidsAt,
  UPSTAIRS
} from './laser-hall';

const at = (x: number, z: number, y = 1.6) => ({ x, y, z: LASER_Z + z });
const CELL = 0.5;

/** Everywhere people get to on foot, without a jump. By `x,z`, with the heights they can be at */
function walkFrom(x: number, z: number) {
  const reached = new Map<string, number[]>([[`${x},${z}`, [0]]]);
  const left: [number, number, number][] = [[x, z, 0]];
  for (let next = left.pop(); next; next = left.pop()) {
    const [x, z, feet] = next;
    for (const [dx, dz] of [
      [CELL, 0],
      [-CELL, 0],
      [0, CELL],
      [0, -CELL]
    ]) {
      const to = at(x + dx, z + dz);
      const solids = solidsAt(to);
      if (!canStandInHall(LASER_AREAS, to.x, to.z) || isInTheWay(solids, feet)) continue;
      const height = groundOf(solids, feet);
      const key = `${x + dx},${z + dz}`;
      const known = reached.get(key) ?? [];
      if (known.some((other) => Math.abs(other - height) < 0.2)) continue;
      reached.set(key, [...known, height]);
      left.push([x + dx, z + dz, height]);
    }
  }
  return reached;
}

it('can be walked everywhere, up the ramps, over and under the balconies', () => {
  expect(floorAt(at(0, 0))).toBe('laser');
  const reached = walkFrom(-32, 0);
  const heights = (x: number, z: number) =>
    (reached.get(`${x},${z}`) ?? []).map((height) => Math.round(height * 10) / 10).toSorted();
  // Both bases, and where people hide
  for (const way of [-1, 1]) {
    expect(heights(32 * way, 0)).toEqual([0]);
    // The corner balcony, the long one, the bridge, the tower and the platform
    for (const [x, z] of [
      [-35, 16],
      [-9, 22],
      [14, 22],
      [0, 9],
      [-2.5, 2],
      [-16.5, -11]
    ])
      expect(heights(-x * way, -z * way)).toEqual([0, UPSTAIRS]);
  }
  // Nowhere is out of reach: whoever falls down there would stay there
  const missed: string[] = [];
  for (let x = -36.5; x <= 36.5; x += CELL) {
    for (let z = -24.5; z <= 24.5; z += CELL) {
      const here = at(x, z);
      if (!canStandInHall(LASER_AREAS, here.x, here.z) || isInTheWay(solidsAt(here), 0)) continue;
      if (!reached.has(`${x},${z}`)) missed.push(`${x},${z}`);
    }
  }
  expect(missed).toEqual([]);
});

it('stops shots at floors, rails and ramps', () => {
  const upstairs = UPSTAIRS + 1.6;
  // From the ground up to the balcony, from below it and from further away
  expect(isInSight(at(12, 23), at(12, 23, upstairs))).toBe(false);
  expect(isInSight(at(3, 14), at(3, 21.2, upstairs))).toBe(true);
  // Over the ramp to the tower, and through it
  expect(isInSight(at(-6, -2.5, 3.5), at(-6, 2.5, 3.5))).toBe(true);
  expect(isInSight(at(-6, -2.5, 1.5), at(-6, 2.5, 1.5))).toBe(false);
  expect(isInSight(at(-12, -2.4, 1.5), at(-12, 2.4, 1.5))).toBe(true);
  expect(endOfShot(at(12, 23, 1), { x: 0, y: 1, z: 0 }).y).toBeCloseTo(UPSTAIRS - 0.2);
  expect(endOfShot(at(-8.75, 0, 5), { x: 0, y: -1, z: 0 }).y).toBeCloseTo(UPSTAIRS / 2);
  expect(endOfShot(at(-35, -12), { x: -1, y: 0, z: 0 }).x).toBeCloseTo(-HALF_HALL.x);
});

it('hits who is first, on their level, not above who crouches', () => {
  const [near, far] = [5, 9].map((z, id) => ({ id, ...at(14, z, 0), isCrouching: id === 0 }));
  const shoot = (y: number, help = 0) =>
    hitBy(at(14, 0, y), at(14.3, 14, y), [far, near], help)?.id ?? null;
  expect(shoot(1.2)).toBe(0);
  expect(shoot(1.6)).toBe(1);
  expect(shoot(2)).toBe(null);
  expect(shoot(2, 0.3)).toBe(1);
  expect(shoot(UPSTAIRS + 1.2)).toBe(null);
  expect(hitBy(at(14, 0), at(14, -14), [near, far])).toBe(null);
});

it('hits the light of a base where it is, not its column', () => {
  const light = { ...LASER_BASES[1], y: 2, z: LASER_Z + 1.3 };
  const shoot = (from: { x: number; y: number; z: number }, to: typeof light) => {
    const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const length = Math.hypot(way.x, way.y, way.z);
    const direction = { x: way.x / length, y: way.y / length, z: way.z / length };
    return hitsBase(light, from, endOfShot(from, direction));
  };
  expect(shoot(at(31, 6), light)).toBe(true);
  expect(shoot(at(31, 6), { ...light, z: light.z - 1.3 })).toBe(false);
  expect(shoot(at(31, 6), { ...light, y: 3.2 })).toBe(false);
  // Behind its column, or the wall in front of it, but not from the balcony
  expect(shoot(at(34, -6), light)).toBe(false);
  expect(shoot(at(20, 1), light)).toBe(false);
  expect(shoot(at(18, 21.5, UPSTAIRS + 1.6), light)).toBe(true);
  expect(isHome(1, at(32, 1), 0)).toBe(true);
  expect(isHome(0, at(32, 1), 0)).toBe(false);
});

it('has a briefing room to wait in, which nobody shoots out of', () => {
  const places = [-6, -3, 0, 3, 6].flatMap((z) => [-32, 32].map((x) => briefingPlace([x, z, 0])));
  for (const { x, z } of places) {
    expect(canStandInHall(LASER_AREAS, x, z) && solidsAt({ x, z }).length === 0).toBe(true);
    const end = endOfShot({ x, y: 1.6, z }, { x: 0, y: 0, z: -1 });
    expect(end.z - LASER_Z).toBeCloseTo(BRIEFING.north);
  }
  expect(canStandInHall(LASER_AREAS, 0, LASER_Z + 28)).toBe(false);
});

it('hangs posts of the starboard where nothing is in front of them', () => {
  expect(POSTER_SPOTS).toHaveLength(GALLERY_SPOTS.length);
  for (const { x, y, z, rotationY } of POSTER_SPOTS) {
    const [dx, dz] = [Math.sin(rotationY), Math.cos(rotationY)];
    for (const aside of [-1.1, 0, 1.1]) {
      const from = (away: number) => at(x + dx * away + dz * aside, z + dz * away - dx * aside, y);
      expect(isInSight(from(0.05), from(2)), `${x} ${z}`).toBe(true);
    }
  }
});

it('is run up by its ramps, not jumped up to', () => {
  const run = (x: number, z: number, isJumping: boolean) => {
    let runner = newRunner({ ...at(x, z), height: 0 });
    let highest = 0;
    for (let i = 0; i < 240; i++) {
      const world = {
        hasTricks: false,
        mostAt: () => Infinity,
        under: () => undefined,
        solidsAt,
        move(from: { x: number; z: number; height: number }, dx: number, dz: number) {
          const to = { x: from.x + dx, z: from.z + dz };
          return isInTheWay(solidsAt(to), from.height) ? from : to;
        }
      };
      runner = advance(runner, { x: -6.5, z: 0 }, isJumping, 1 / 60, 0, world).runner;
      if (runner.speed === 0) highest = Math.max(highest, runner.height);
    }
    return highest;
  };
  expect(run(-19.5, 16, false)).toBeCloseTo(UPSTAIRS);
  // Next to the ramp, below the balcony
  expect(run(-19.5, 19, true)).toBeLessThan(1.5);
});
