import { expect, it } from 'vitest';
import { marksOf, pathOf, praise } from './bowling';

it('writes strikes, spares and the last frame like on a score sheet', () => {
  expect(
    [[10], [3, 7], [0, 10], [4, 0], [10, 10, 10], [10, 4, 6], [5, 5, 10]].map(marksOf)
  ).toEqual([
    ['X'],
    ['3', '/'],
    ['–', '/'],
    ['4', '–'],
    ['X', 'X', 'X'],
    ['X', '4', '/'],
    ['5', '/', 'X']
  ]);
  const member = { user_id: '1', username: 'Alice', avatar_url: null };
  const after = (frames: number[][]) => praise({ id: 1, member, frames, totals: [] });
  expect(after([[3, 4], [10]])).toBe('Strike!');
  expect(after([[3, 4], [10], [10]])).toBe('Double strike!');
  expect(after([[10], [10], [10]])).toBe('Turkey!');
  expect([after([[3, 7]]), after([[3, 4]]), after([])]).toEqual(['Spare!', null, null]);
});

it('curves at the end of the lane', () => {
  const aim = { from: 0.4, to: 0.6, power: 1, spin: -1 };
  expect(pathOf(aim, 0)).toBe(0.4);
  expect(pathOf(aim, 8)).toBeGreaterThan(0.45);
  expect(pathOf(aim, 18.29)).toBeCloseTo(-0.1);
});
