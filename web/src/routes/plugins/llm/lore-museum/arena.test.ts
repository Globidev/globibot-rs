import { expect, it } from 'vitest';
import {
  ACTIVITIES,
  ARENA_AREAS,
  ARENA_ZONES,
  EXIT,
  fromExit,
  fromRange,
  isInFrontOfRange,
  isInUnit,
  LASER_DOOR,
  RING,
  UNIT,
  STAND_COUNT,
  standAt,
  blackjackSeatAt,
  fromCasino,
  MACHINE_COUNT,
  machineAt,
  rouletteStandAt
} from './arena';
import { canStandInHall } from './city';
import { inFrontOfCabin, isFurnitureAt } from './floors';

const seenAt = ({ x, z }: { x: number; z: number }) => Math.atan2(x - EXIT.x, z - EXIT.z);
const isFree = ({ x, z }: { x: number; z: number }) =>
  canStandInHall(ARENA_AREAS, x, z) && !isFurnitureAt(x, z);

it('has each activity in its share of what is seen from the elevator', () => {
  ACTIVITIES.forEach(({ name, from, to, towards }, i) => {
    const place = ARENA_ZONES.find((other) => other.name === name)!;
    for (const angle of [towards, seenAt(name === 'Boxing' ? RING : place)]) {
      expect([name, angle > from && angle < to]).toEqual([name, true]);
    }
    // One after the other
    if (i > 0) expect(from).toBeCloseTo(ACTIVITIES[i - 1].to);
  });
  expect(ACTIVITIES.at(-1)!.to - ACTIVITIES[0].from).toBeLessThan(Math.PI);
  expect(isInUnit(LASER_DOOR.x, LASER_DOOR.z + 1)).toBe(true);
});

it('can be walked to, straight from the elevator', () => {
  expect(isFree(inFrontOfCabin('arena'))).toBe(true);
  for (const zone of ARENA_ZONES) expect([zone.name, isFree(zone)]).toEqual([zone.name, true]);
  for (let stand = 0; stand < STAND_COUNT; stand++) {
    const { x, z } = standAt(stand);
    const at = fromRange(x, z);
    expect(isFree(at) && isInFrontOfRange(at.x, at.z)).toBe(true);
  }
  ACTIVITIES.forEach(({ towards }) => {
    for (let far = 3; far < 20; far++) expect(isFree(fromExit(towards, far))).toBe(true);
  });
});

it('has a solid shooting range, and a casino to walk into', () => {
  expect(isInUnit(...pair(fromRange(0, -UNIT.depth / 2)))).toBe(true);
  expect(isInUnit(...pair(fromRange(0, 1)))).toBe(false);
  expect(isInUnit(...pair(fromRange(0, -UNIT.depth - 1)))).toBe(false);
  // Along the machines, to the back
  for (let z = 1; z > -11; z -= 0.5) expect(isFree(fromCasino(-3.5, z))).toBe(true);
  expect(isFree(fromCasino(-7.1, -5))).toBe(false);
  expect(isFree(fromCasino(0, -12.2))).toBe(false);
  const spots = [
    ...Array.from({ length: MACHINE_COUNT }, (_, i) => machineAt(i)).map(({ x, z }) => ({
      x: x + 1.35,
      z
    })),
    ...[0, 1, 2, 3, 4, 5].map(rouletteStandAt),
    ...[0, 1, 2, 3].map(blackjackSeatAt)
  ];
  for (const { x, z } of spots) expect(isFree(fromCasino(x, z))).toBe(true);
});
const pair = ({ x, z }: { x: number; z: number }) => [x, z] as const;
