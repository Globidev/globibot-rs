import { expect, it } from 'vitest';
import {
  ACTIVITIES,
  ARENA_AREAS,
  ARENA_ZONES,
  directionOf,
  EXIT,
  fromExit,
  fromRange,
  isInFrontOfRange,
  isInUnit,
  RING,
  SHARE,
  UNIT,
  STAND_COUNT,
  standAt,
  UNITS
} from './arena';
import { canStandInHall } from './city';
import { inFrontOfCabin, isFurnitureAt } from './floors';

const seenAt = ({ x, z }: { x: number; z: number }) => Math.atan2(x - EXIT.x, z - EXIT.z);
const isFree = ({ x, z }: { x: number; z: number }) =>
  canStandInHall(ARENA_AREAS, x, z) && !isFurnitureAt(x, z);

it('has each activity in its share of what is seen from the elevator', () => {
  const places = [...ARENA_ZONES, ...UNITS.map(({ name, at }) => ({ name, ...at }))];
  ACTIVITIES.forEach(({ name }, i) => {
    const place = places.find((other) => other.name === name)!;
    expect(Math.abs(seenAt(place) - directionOf(i))).toBeLessThan(SHARE / 2);
  });
  expect(Math.abs(seenAt(RING) - directionOf(4))).toBeLessThan(SHARE / 2);
  expect(ACTIVITIES.length * SHARE).toBeLessThan(Math.PI);
});

it('can be walked to, straight from the elevator', () => {
  expect(isFree(inFrontOfCabin('arena'))).toBe(true);
  for (const zone of ARENA_ZONES) expect([zone.name, isFree(zone)]).toEqual([zone.name, true]);
  for (let stand = 0; stand < STAND_COUNT; stand++) {
    const { x, z } = standAt(stand);
    const at = fromRange(x, z);
    expect(isFree(at) && isInFrontOfRange(at.x, at.z)).toBe(true);
  }
  ACTIVITIES.forEach((_, i) => {
    for (let far = 3; far < 20; far++) expect(isFree(fromExit(directionOf(i), far))).toBe(true);
  });
});

it('has something solid where nothing is open yet', () => {
  for (const i of [1, 3]) {
    expect(isInUnit(...pair(fromExit(directionOf(i), 36 + UNIT.depth / 2)))).toBe(true);
    expect(isInUnit(...pair(fromExit(directionOf(i), 35)))).toBe(false);
    expect(isInUnit(...pair(fromExit(directionOf(i), 37 + UNIT.depth)))).toBe(false);
  }
});
const pair = ({ x, z }: { x: number; z: number }) => [x, z] as const;
