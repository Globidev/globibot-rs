import { expect, test } from 'vitest';
import { MUSEUM_Z } from './city';
import { JUKEBOX_SPOT } from './house';
import { loudnessAt } from './radio';

test('is heard on the whole ground floor, and nowhere else', () => {
  const { x, z } = JUKEBOX_SPOT;
  expect(loudnessAt({ x: x + 2, z })).toBe(1);
  expect(loudnessAt({ x: x + 20, z })).toBeLessThan(loudnessAt({ x: x + 10, z }));
  expect(loudnessAt({ x: x + 35, z })).toBeGreaterThan(0);
  expect(loudnessAt({ x, z: MUSEUM_Z })).toBe(0);
});
