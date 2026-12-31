import { expect, it } from 'vitest';
import { flightOf } from './lanterns';

it('leaves from the hands, only goes up, and away from the house', () => {
  for (const seed of [0, 3.7, 9.9]) {
    const start = flightOf(0, seed);
    expect(Math.hypot(start.x, start.y, start.z)).toBeCloseTo(0);
    let before = start;
    for (let seconds = 0.1; seconds < 150; seconds += 0.1) {
      const now = flightOf(seconds, seed);
      expect(now.y).toBeGreaterThan(before.y);
      expect(now.z).toBeGreaterThanOrEqual(before.z);
      expect(Math.abs(now.x - before.x)).toBeLessThan(0.1);
      before = now;
    }
    expect(before.y).toBeGreaterThan(100);
  }
});
