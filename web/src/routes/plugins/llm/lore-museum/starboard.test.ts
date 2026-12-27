import { expect, it } from 'vitest';
import { HOUSE } from './house';
import { fitIn, GALLERY_RECT, GALLERY_SPOTS, picksOfTheDay, type StarboardPost } from './starboard';

const post = (id: number, stars: number, hasImage = true): StarboardPost => ({
  id: `${id}`,
  author: 'Bob',
  text: 'hi',
  stars,
  link: '',
  posted_at: 0,
  image: hasImage ? { width: 4, height: 3 } : null,
  reply_to: null
});

it('picks the latest and different good ones every day', () => {
  const posts = Array.from({ length: 80 }, (_, i) => post(i, i, i % 4 !== 3));
  const ids = (day: number) => picksOfTheDay(posts, day).map(({ id }) => id);

  expect(ids(1)).toHaveLength(GALLERY_SPOTS.length);
  expect(new Set(ids(1)).size).toBe(GALLERY_SPOTS.length);
  expect(ids(1)).toEqual(ids(1));
  expect(ids(1)).not.toEqual(ids(2));
  expect(ids(1).slice(0, 4)).toEqual(['0', '1', '2', '4']);
  // Not enough stars, and not among the latest
  expect(ids(1)).not.toContain('5');
  expect(picksOfTheDay(posts, 1).filter(({ image }) => !image)).toHaveLength(2);
});

it('hangs what there is', () => {
  expect(picksOfTheDay([], 1)).toEqual([]);
  expect(picksOfTheDay([post(1, 1), post(2, 1, false)], 1)).toHaveLength(2);
});

it('fits in the frames and on the wall', () => {
  expect(fitIn({ width: 400, height: 100 }, 2, 2)).toEqual({ width: 2, height: 0.5 });
  expect(fitIn({ width: 100, height: 400 }, 2, 2)).toEqual({ width: 0.5, height: 2 });
  // Next to the elevator
  expect(GALLERY_RECT.left).toBeGreaterThan(10.9);
  expect(GALLERY_RECT.right).toBeLessThan(HOUSE.right);
});
