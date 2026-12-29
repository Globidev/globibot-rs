import { expect, it } from 'vitest';
import { canStandOnFloors, floorAt } from './floors';
import { groundOf, isInTheWay } from './ground';
import {
  endOfShotInLevels,
  HALF_LEVELS,
  isInSightInLevels,
  LEVELS_Z,
  solidsAt,
  UPSTAIRS
} from './laser-levels';

const at = (x: number, z: number, y = 1.6) => ({ x, y, z: LEVELS_Z + z });
const CELL = 0.25;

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
      if (!canStandOnFloors([], to.x, to.z) || isInTheWay(solids, feet)) continue;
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
  const reached = walkFrom(-21.5, 0);
  const heights = (x: number, z: number) =>
    (reached.get(`${x},${z}`) ?? []).map((height) => Math.round(height * 10) / 10).toSorted();
  // Both bases, and where people hide
  for (const way of [-1, 1]) {
    expect(heights(21.5 * way, 0)).toEqual([0]);
    // The corner balcony, the long one, the bridge and the tower
    for (const [x, z] of [
      [-23, 16],
      [-6, 16],
      [8, 15],
      [0, 9],
      [-2.5, 2]
    ])
      expect(heights(-x * way, -z * way)).toEqual([0, UPSTAIRS]);
  }
  // Nowhere is out of reach: whoever falls down there would stay there
  for (let x = -25.5; x <= 25.5; x += CELL) {
    for (let z = -17.5; z <= 17.5; z += CELL) {
      const here = at(x, z);
      if (canStandOnFloors([], here.x, here.z) && !isInTheWay(solidsAt(here), 0))
        expect(reached.has(`${x},${z}`)).toBe(true);
    }
  }
});

it('stops shots at floors, rails and ramps', () => {
  const upstairs = UPSTAIRS + 1.6;
  // From the ground up to the balcony, from below it and from further away
  expect(isInSightInLevels(at(8, 16), at(8, 16, upstairs))).toBe(false);
  expect(isInSightInLevels(at(8, 9), at(8, 14.6, upstairs))).toBe(true);
  // Over the ramp to the tower, and through it
  expect(isInSightInLevels(at(-5, -3, 3.5), at(-5, 3, 3.5))).toBe(true);
  expect(isInSightInLevels(at(-5, -3, 1.5), at(-5, 3, 1.5))).toBe(false);
  expect(isInSightInLevels(at(-10, -3, 1.5), at(-10, 3, 1.5))).toBe(true);
  expect(endOfShotInLevels(at(8, 15, 1), { x: 0, y: 1, z: 0 }).y).toBeCloseTo(UPSTAIRS - 0.2);
  expect(endOfShotInLevels(at(-7.25, 0, 5), { x: 0, y: -1, z: 0 }).y).toBeCloseTo(UPSTAIRS / 2);
  expect(endOfShotInLevels(at(-25, -12), { x: -1, y: 0, z: 0 }).x).toBeCloseTo(-HALF_LEVELS.x);
});
