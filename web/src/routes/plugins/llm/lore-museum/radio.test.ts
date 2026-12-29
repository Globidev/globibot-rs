import { expect, test } from 'vitest';
import { ARENA_Z, CIRCUIT } from './arena';
import { doorOf } from './bedrooms';
import { MUSEUM_Z } from './city';
import { canStandOnFloors, floorAt, heardFloor, isFurnitureAt, OPEN_FLOORS, RIDES } from './floors';
import { POOLS } from './house';
import { isNearJukebox, JUKEBOXES } from './jukebox-spots';
import { inFrontOf } from './bedrooms';
import { loudnessAt } from './radio';
import { SPEAKERS } from './speakers';

test('is as loud as it gets next to the jukebox and to every speaker', () => {
  for (const { x, z } of [...Object.values(JUKEBOXES), ...SPEAKERS])
    expect(loudnessAt({ x: x + 2, z })).toBe(1);
});

test('is heard everywhere, quieter away from the speakers', () => {
  const pool = loudnessAt({ x: 6, z: POOLS[1].north });
  const track = loudnessAt(CIRCUIT);
  const bedroom = loudnessAt(doorOf(8));
  for (const loudness of [pool, track, bedroom]) {
    expect(loudness).toBeGreaterThanOrEqual(0.5);
    expect(loudness).toBeLessThan(0.9);
  }
  // At the far end of the streets of the museum
  expect(loudnessAt({ x: 60, z: MUSEUM_Z })).toBe(0.5);
  expect(loudnessAt({ x: 0, z: ARENA_Z })).toBeGreaterThan(0.8);
});

test('never jumps from one step to the next', () => {
  for (const middle of [0, MUSEUM_Z, ARENA_Z])
    for (let x = -40; x < 40; x += 0.5) {
      const [before, after] = [x, x + 0.5].map((x) => loudnessAt({ x, z: middle + x / 2 }));
      expect(Math.abs(after - before)).toBeLessThan(0.03);
    }
});

test('has a jukebox on each floor, which people can get to', () => {
  for (const floor of OPEN_FLOORS) {
    const at = inFrontOf(JUKEBOXES[floor], 0, 1.8);
    expect([floor, floorAt(at)]).toEqual([floor, floor]);
    expect([floor, isNearJukebox(at.x, at.z)]).toEqual([floor, true]);
    // The streets of the museum depend on how many people there are
    if (floor !== 'museum' && floor !== 'bedrooms')
      expect([floor, canStandOnFloors([], at.x, at.z)]).toEqual([floor, true]);
    expect([floor, isFurnitureAt(at.x, at.z)]).toEqual([floor, false]);
  }
});

test('changes jukeboxes with the elevator, and keeps it in the train', () => {
  const { to, x, z } = RIDES[0];
  expect(heardFloor({ place: null, x, z }, 'house')).toBe(to);
  expect(heardFloor({ place: null, x: 5000, z: 0 }, 'mall')).toBe('mall');
  expect(heardFloor({ place: '1', x: 0, z: 0 }, 'house')).toBe('museum');
});
