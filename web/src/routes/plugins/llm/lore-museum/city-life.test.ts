import { expect, it } from 'vitest';
import { cityLines, isPigeonOut, isUfoOut } from './city-life';

it('is mostly quiet, and denied when it is not', () => {
  const day = Array.from({ length: 24 * 3600 }, (_, i) => 1.8e9 + i);
  expect(day.filter(isPigeonOut).length).toBe(8 * 600);
  expect(Math.abs(day.filter(isUfoOut).length - 28.8 * 40)).toBeLessThanOrEqual(40);
  expect(day.every((at) => cityLines(at).length > 0 === (isPigeonOut(at) || isUfoOut(at)))).toBe(
    true
  );
  // Where the clock stays for who wants less motion
  expect(cityLines(0)).toEqual([]);
});
