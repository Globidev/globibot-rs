import { expect, it } from 'vitest';
import { createCrowd, neededFor } from './crowd';

it('takes a few different people, at about the same time', () => {
  expect([1, 2, 6, 9, 40].map(neededFor)).toEqual([2, 2, 2, 3, 5]);

  const crowd = createCrowd();
  expect(crowd.react('🎉', 'a', 2, 0)).toBe(false);
  // Alone, however often
  expect(crowd.react('🎉', 'a', 2, 1000)).toBe(false);
  expect(crowd.react('👏', 'b', 2, 1500)).toBe(false);
  // Too late
  expect(crowd.react('🎉', 'b', 2, 6000)).toBe(false);
  expect(crowd.react('🎉', 'a', 2, 7000)).toBe(true);
  // Not again right away
  expect(crowd.react('🎉', 'a', 2, 8000)).toBe(false);
  expect(crowd.react('🎉', 'b', 2, 9000)).toBe(false);
  expect(crowd.react('🎉', 'a', 2, 13500)).toBe(false);
  expect(crowd.react('🎉', 'b', 2, 13600)).toBe(true);
});
