import { expect, it } from 'vitest';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { BRIDGE, DECKS, POOLS, TERRACE } from './house';
import {
  ATTRACTIONS,
  attractionNear,
  canSwimTo,
  FLOAT_HEIGHT,
  isInPool,
  isSwimmingAt,
  POOL_DEPTH,
  rideAttraction,
  swim,
  type Attraction,
  type Height
} from './pool';

const FRAME = 1 / 60;
const swimFor = (seconds: number, from: Height, at: { x: number; z: number }, isDiving = false) => {
  let now = from;
  for (let i = 0; i < seconds / FRAME; i++) {
    now = swim(now, at, isDiving, FRAME);
    expect(now.height).toBeGreaterThanOrEqual(-POOL_DEPTH);
  }
  return now;
};
const middle = { x: 6, z: 35 };
const below = { x: 10, z: (BRIDGE.north + BRIDGE.south) / 2 };

it('has a deck everywhere on the terrace but over the pools', () => {
  const area = ({ left, right, north, south }: typeof TERRACE) => (right - left) * (south - north);
  const sum = [...DECKS, ...POOLS].reduce((total, rect) => total + area(rect), 0);
  expect(sum).toBeCloseTo(area(TERRACE));
});

it('lets people fall in, float, dive under the bridge and climb out', () => {
  const floating = swimFor(5, { height: 3, speed: 6 }, middle);
  expect(floating.height).toBeCloseTo(FLOAT_HEIGHT, 1);
  // From the surface: out of the pool, or onto the bridge
  expect(canSwimTo({ x: -7, z: 35 }, floating)).toBe(true);
  expect(isSwimmingAt(below, true, floating)).toBe(false);

  const deep = swimFor(2, floating, middle, true);
  expect(deep.height).toBeCloseTo(-POOL_DEPTH);
  expect(canSwimTo({ x: -7, z: 35 }, deep)).toBe(false);
  expect(canSwimTo(below, deep)).toBe(true);
  // Below it they stay under water, without having to dive
  const under = swimFor(5, deep, below);
  expect(under.height).toBeLessThan(-2.2);
  expect(isSwimmingAt(below, true, under)).toBe(true);
  expect(isSwimmingAt(below, false, { height: 0, speed: 0 })).toBe(false);
});

it.each(Object.keys(ATTRACTIONS) as Attraction[])(
  'takes people from the deck into it: %s',
  (name) => {
    const { start, leap } = ATTRACTIONS[name];
    expect(canStandOnFloors([], start.x, start.z) && !isFurnitureAt(start.x, start.z)).toBe(true);
    expect(attractionNear(start)).toBe(name);
    let last = rideAttraction(name, 0)!;
    for (let age = FRAME; ; age += FRAME) {
      const at = rideAttraction(name, age);
      if (!at) break;
      // Without jumping from one place to another
      expect(Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z)).toBeLessThan(0.3);
      last = at;
    }
    expect(isInPool(last)).toBe(true);
    // In the air for a second at most
    expect(isInPool({ x: last.x + leap.x, z: last.z + leap.z })).toBe(true);
  }
);
