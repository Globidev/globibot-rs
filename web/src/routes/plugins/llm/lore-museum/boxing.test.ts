import { expect, it } from 'vitest';
import { ARENA_AREAS, ARENA_ZONES, HALF_RING, RING, RING_BENCHES } from './arena';
import { cornerOf, isNearRing, keepInRing, PUNCHES, reachOf, sideOf, stepAround } from './boxing';
import type { BoxingNow } from './boxing';
import { canStandInHall } from './city';
import { isFurnitureAt } from './floors';

it('keeps boxers between the ropes, and in front of each other', () => {
  expect(keepInRing({ x: 9, z: -9 }, null)).toEqual({ x: HALF_RING, z: -HALF_RING });
  const other = { x: 0.5, z: 0 };
  let at = { x: -2, z: 0 };
  for (let i = 0; i < 100; i++) at = stepAround(at, other, [0, 1], 'open', 0.05);
  expect(Math.hypot(at.x - other.x, at.z - other.z)).toBeCloseTo(1);
  // To the right of who looks at +x is +z
  const right = stepAround({ x: -2, z: 0 }, other, [1, 0], 'open', 0.1);
  expect(right.z).toBeGreaterThan(0.2);
  // At the very same place
  expect(keepInRing({ ...other }, other)).toEqual({ x: 1.5, z: 0 });
});

it('looks at the middle from the corners', () => {
  for (const side of [0, 1]) {
    const { x, z, yaw } = cornerOf(side);
    expect(Math.sin(yaw) * x).toBeGreaterThan(0);
    expect(Math.cos(yaw) * z).toBeGreaterThan(0);
  }
});

it('shows heavy punches coming', () => {
  const at = (isHeavy: boolean, age: number) => reachOf({ isHeavy, age });
  expect(at(true, 0.3)).toBeLessThan(-0.9);
  expect(at(true, PUNCHES.heavy.seconds)).toBeCloseTo(1);
  expect(at(false, PUNCHES.jab.seconds)).toBeCloseTo(1);
  expect(at(false, 1)).toBe(0);
});

it('has room around the ring', () => {
  const zone = ARENA_ZONES.find(({ name }) => name === 'Boxing')!;
  const leaving = { x: RING.x, z: RING.z + 5.1 };
  for (const { x, z } of [zone, leaving]) {
    expect(canStandInHall(ARENA_AREAS, x, z) && !isFurnitureAt(x, z)).toBe(true);
  }
  expect(isNearRing(leaving) && !isNearRing(RING_BENCHES[0])).toBe(true);
});

it('finds who fights', () => {
  const boxing = { boxers: [null, { id: 4 }] } as unknown as BoxingNow;
  expect([sideOf(boxing, 4), sideOf(boxing, 5), sideOf(boxing, null)]).toEqual([1, null, null]);
});
