import { expect, it } from 'vitest';
import { canStandInHall } from './city';
import { floorAt } from './floors';
import { groundOf, isInTheWay } from './ground';
import {
  endOfShot,
  hitBy,
  hitsBase,
  isHome,
  LASER_BASES,
  HALF_HALL,
  isInSight,
  LASER_AREAS,
  LASER_Z,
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
  expect(isInSight(at(-12, -3, 1.5), at(-12, 3, 1.5))).toBe(true);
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

it('hits bases at their light and their column, from where they are seen', () => {
  const [, base] = LASER_BASES;
  const shoot = (from: { x: number; y: number; z: number }, y: number) => {
    const way = { x: base.x - from.x, y: y - from.y, z: base.z - from.z };
    const length = Math.hypot(way.x, way.y, way.z);
    const direction = { x: way.x / length, y: way.y / length, z: way.z / length };
    return hitsBase(1, from, endOfShot(from, direction));
  };
  expect(shoot(at(31, 6), 2.4)).toBe(true);
  expect(shoot(at(31, 6), 1)).toBe(true);
  expect(shoot(at(31, 6), 3.6)).toBe(false);
  // Behind its screen, but not from the balcony
  expect(shoot(at(20, 1), 2.4)).toBe(false);
  expect(shoot(at(18, 21.5, UPSTAIRS + 1.6), 2.4)).toBe(true);
  expect(isHome(1, at(32, 1), 0)).toBe(true);
  expect(isHome(0, at(32, 1), 0)).toBe(false);
});
