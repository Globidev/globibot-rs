import { expect, it } from 'vitest';
import { inFrontOf } from './bedrooms';
import { canStandOnFloors, floorAt, FLOORS, isFurnitureAt, RIDES } from './floors';
import {
  counterAt,
  MALL_ARRIVAL,
  MALL_FURNITURE,
  MALL_MIRROR,
  MALL_ZONES,
  SHOPS,
  WANTED_SPOT
} from './mall';
import { distanceBefore, TRY_ON_DISTANCE } from './mirrors';
import { COUNTERS } from './shop';
import { TRAIN_STOPS } from './train';

const isFree = (x: number, z: number) => canStandOnFloors([], x, z) && !isFurnitureAt(x, z);

// Everywhere that can be reached from the train, in steps of 25 cm
const reached: { x: number; z: number }[] = [];
const seen = new Set<string>();
const next = [{ x: TRAIN_STOPS.mall.x + 4, z: TRAIN_STOPS.mall.z - 2.5 }];
for (let at = next.pop(); at; at = next.pop()) {
  const key = `${at.x},${at.z}`;
  if (seen.has(key) || !isFree(at.x, at.z)) continue;
  seen.add(key);
  reached.push(at);
  for (const [dx, dz] of [
    [0.25, 0],
    [-0.25, 0],
    [0, 0.25],
    [0, -0.25]
  ])
    next.push({ x: at.x + dx, z: at.z + dz });
}

it('lets people walk from the train to every counter', () => {
  for (const counter of COUNTERS) {
    const there = reached.filter((point) => counterAt(point) === counter);
    // With room for a few
    expect([counter, there.length > 20]).toEqual([counter, true]);
    const { name, back } = SHOPS[counter];
    expect([name, floorAt(back)]).toEqual([name, 'mall']);
  }
  for (const { x, z } of [...MALL_ZONES, MALL_ARRIVAL, inFrontOf(WANTED_SPOT, 0, 1.2)])
    expect(reached.some((point) => Math.hypot(point.x - x, point.z - z) < 0.5)).toBe(true);
  // In front of a counter for who travels to its shop
  expect(MALL_ZONES.map(counterAt).filter((counter) => counter !== null)).toEqual([...COUNTERS]);
  expect(isFree(MALL_ARRIVAL.x, MALL_ARRIVAL.z)).toBe(true);
  expect(reached.some((point) => (distanceBefore(MALL_MIRROR, point) ?? 9) < 1)).toBe(true);
  // It's not in the way of the counter
  const { x, z } = MALL_ZONES[1];
  expect(TRY_ON_DISTANCE).toBeLessThan(distanceBefore(MALL_MIRROR, { x, z })!);
});

it('has nothing in something else', () => {
  MALL_FURNITURE.forEach((a, i) => {
    for (const b of MALL_FURNITURE.slice(i + 1)) {
      // Each is larger by the size of people
      const isOver =
        a.left + 0.28 < b.right - 0.28 &&
        a.right - 0.28 > b.left + 0.28 &&
        a.north + 0.28 < b.south - 0.28 &&
        a.south - 0.28 > b.north + 0.28;
      expect([a, b, isOver]).toEqual([a, b, false]);
    }
  });
});

it('keeps the floors and the rides of older pages', () => {
  expect(FLOORS).toEqual(['bedrooms', 'house', 'museum', 'arena', 'mall', 'laser']);
  expect(RIDES).toHaveLength(12);
  expect(RIDES.slice(0, 6).some(({ from, to }) => from === 'arena' || to === 'arena')).toBe(false);
});

it('has a light for each lamp of the house', async () => {
  // three.js compiles every material again when their number changes
  const [{ MALL_LAMPS, mallLamps }, { createLamps }] = [
    await import('./mall-shell'),
    await import('./house-shell')
  ];
  expect(MALL_LAMPS).toHaveLength(createLamps().length);
  expect(mallLamps(-50)).toHaveLength(MALL_LAMPS.length);
});
