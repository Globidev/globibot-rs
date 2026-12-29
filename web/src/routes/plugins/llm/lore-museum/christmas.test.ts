import { expect, it } from 'vitest';
import { bossmanAt, ROUND_SECONDS as BOSSMAN_ROUND } from './bossman';
import { butlerAt, ROUND_SECONDS as BUTLER_ROUND } from './butler';
import { CHRISTMAS_FURNITURE, DANCE_FLOOR, HOUSE_ZONES, isChristmas } from './house';
import { isSlopOff, slopPicks } from './slop-off';
import type { StarboardPost } from './starboard';

it('is Christmas from the first of December to the Epiphany', () => {
  const days = [
    [2026, 10, 30],
    [2026, 11, 1],
    [2026, 11, 31],
    [2027, 0, 6],
    [2027, 0, 7]
  ];
  expect(days.map(([year, month, day]) => isChristmas(+new Date(year, month, day, 12)))).toEqual([
    false,
    true,
    true,
    true,
    false
  ]);
});

it('is the Slop-Off instead of Christmas on January 2, 2027, from midnight in Paris', () => {
  const at = (time: string) => +new Date(`2027-01-${time}+01:00`);
  const times = ['01T23:59', '02T00:00', '02T23:59', '03T05:59', '03T06:00'].map(at);
  expect(times.map(isSlopOff)).toEqual([false, true, true, true, false]);
  expect(times.map(isChristmas)).toEqual([true, false, false, false, true]);
});

it('hangs wide pictures on the day of the Slop-Off, the ones with reactions first', () => {
  const post = (id: string, width: number, height: number, stars = 0): StarboardPost => ({
    ...{ id, author: 'Zoé', text: '', stars, link: '', posted_at: Number(id), reply_to: null },
    image: { width, height }
  });
  const posts = [
    post('1', 1920, 1080),
    post('2', 1576, 62),
    post('3', 1600, 900, 2),
    post('4', 974, 1009, 5),
    post('5', 2407, 1624)
  ];
  expect(slopPicks(posts).map(({ id }) => id)).toEqual(['3', '5', '1']);
});

it('puts the tree and the snowman in the way of nobody, whatever the season of the test', () => {
  const isIn = ({ x, z }: { x: number; z: number }) =>
    CHRISTMAS_FURNITURE.some(
      ({ left, right, north, south }) =>
        x > left - 0.3 && x < right + 0.3 && z > north - 0.3 && z < south + 0.3
    );
  for (let seconds = 0; seconds <= Math.max(BOSSMAN_ROUND, BUTLER_ROUND); seconds += 0.1) {
    expect(isIn(bossmanAt(seconds))).toBe(false);
    expect(isIn(butlerAt(seconds))).toBe(false);
  }
  expect(HOUSE_ZONES.filter(isIn)).toEqual([]);
  const west = DANCE_FLOOR.x - (DANCE_FLOOR.columns * DANCE_FLOOR.tile) / 2;
  expect(CHRISTMAS_FURNITURE[0].right).toBeLessThan(west);
});
