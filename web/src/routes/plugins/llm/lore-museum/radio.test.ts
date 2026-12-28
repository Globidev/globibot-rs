import { expect, test } from 'vitest';
import { ARENA_Z, CIRCUIT } from './arena';
import { doorOf } from './bedrooms';
import { MUSEUM_Z } from './city';
import { JUKEBOX_SPOT, POOLS } from './house';
import { loudnessAt } from './radio';
import { SPEAKERS } from './speakers';

test('is as loud as it gets next to the jukebox and to every speaker', () => {
  for (const { x, z } of [JUKEBOX_SPOT, ...SPEAKERS]) expect(loudnessAt({ x: x + 2, z })).toBe(1);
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
