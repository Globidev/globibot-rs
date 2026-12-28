import { expect, test } from 'vitest';
import { MUSEUM_Z } from './city';
import { JUKEBOX_SPOT } from './house';
import { loudnessAt } from './radio';

test('is heard everywhere, louder next to the jukebox', () => {
  const { x, z } = JUKEBOX_SPOT;
  expect(loudnessAt({ x: x + 2, z })).toBe(1);
  expect(loudnessAt({ x: x + 20, z })).toBeLessThan(loudnessAt({ x: x + 12, z }));
  expect(loudnessAt({ x, z: MUSEUM_Z })).toBe(0.5);
});
