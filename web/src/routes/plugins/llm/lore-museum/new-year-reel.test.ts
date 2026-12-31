import { expect, it } from 'vitest';
import type { FoodPost } from './food';
import { PER_SPIN, reelAt, reelOf, stripOf } from './new-year-reel';

const post = (id: string, stars: number) =>
  ({ id, stars, author: 'Alice', image: { width: 4, height: 3 } }) as FoodPost;
const posts = (kind: string, count: number) =>
  Array.from({ length: count }, (_, i) => post(`${kind}${i}`, i));

it('mixes both kinds, and lets each of them win', () => {
  for (const [starred, food] of [
    [50, 50],
    [10, 8],
    [28, 0],
    [20, 8]
  ]) {
    const slots = reelOf(posts('s', starred), posts('f', food), 2027);
    const winners = new Set(slots.map((_, spin) => (spin * PER_SPIN) % slots.length));
    expect(winners.size).toBe(slots.length);
  }
  const boards = reelOf(posts('s', 50), posts('f', 50), 2027).map((slot) =>
    'emoji' in slot ? 'joke' : slot.board
  );
  expect(new Set(boards)).toEqual(new Set(['starboard', 'food', 'joke']));
  expect(reelOf(posts('s', 3), [], 2027)).toEqual([]);
});

it('goes on from where it stopped, and stops on a picture', () => {
  const start = 1798700000;
  let before = reelAt(start).position;
  for (let seconds = start; seconds < start + 40; seconds += 1 / 60) {
    const { spin, position, stopped } = reelAt(seconds);
    // Fast, but never back nor suddenly somewhere else
    expect(position).toBeGreaterThanOrEqual(before - 1e-6);
    expect(position - before).toBeLessThan(0.5);
    if (stopped !== null) expect(Math.round(position)).toBe(spin * PER_SPIN);
    before = position;
  }
});

it('puts pictures of any width next to each other, also after the last one', () => {
  const widths = [170, 480, 200];
  const middleOf = stripOf(widths);
  for (let n = -7; n < 7; n++) {
    const [own, next] = [n, n + 1].map((i) => widths[((i % 3) + 3) % 3]);
    expect(middleOf(n + 1) - middleOf(n)).toBeCloseTo((own + next) / 2 + 12);
    // No jump from one to the next
    expect(middleOf(n + 0.501) - middleOf(n + 0.499)).toBeLessThan(1);
  }
});
