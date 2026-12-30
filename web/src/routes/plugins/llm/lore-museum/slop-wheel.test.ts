import { expect, it } from 'vitest';
import { isCovered, optionAt, restAngle, spinAngle, twoLines, WHEEL_SHOWN_AT } from './slop-wheel';

it('stops on what the plugin picked', () => {
  for (const count of [2, 10, 16]) {
    for (let index = 0; index < count; index++) {
      for (const at of [1_000, 1_500, 1_999]) {
        const to = restAngle({ index, at }, count);
        expect(optionAt(to, count)).toBe(index);
        // It goes on from where it was, always to the right
        for (const from of [0, 5, 40]) {
          expect(Math.cos(spinAngle(from, to, 0) - from)).toBeCloseTo(1);
          expect(spinAngle(from, to, 1)).toBeCloseTo(to);
          const way = [0, 0.2, 0.5, 0.9, 1].map((part) => spinAngle(from, to, part));
          expect(way).toEqual(way.toSorted((a, b) => b - a));
        }
      }
    }
  }
});

it('is covered until 3 minutes before the curveball, or until it is spun', () => {
  const wheel = { options: [], spin: null };
  expect(isCovered(undefined, WHEEL_SHOWN_AT - 1)).toBe(true);
  expect(isCovered(wheel, WHEEL_SHOWN_AT)).toBe(false);
  expect(isCovered({ ...wheel, is_covered: false }, WHEEL_SHOWN_AT - 1)).toBe(false);
  expect(new Date(WHEEL_SHOWN_AT * 1000).toISOString()).toBe('2027-01-02T20:12:00.000Z');
});

it('cuts long ones in two', () => {
  expect(twoLines('Lava')).toEqual(['Lava']);
  expect(twoLines('You were the villain all along')).toEqual(['You were the', 'villain all along']);
  expect(twoLines('Supercalifragilistic')).toEqual(['Supercalifragilistic']);
});
