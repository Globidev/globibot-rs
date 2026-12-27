import { expect, it } from 'vitest';
import { placeOnWheel, WHEEL, wheelIndexAt } from './touches';

it('picks what the mouse points at on the wheel', () => {
  for (const count of [2, 5, WHEEL.length]) {
    for (let i = 0; i < count; i++) {
      const { x, y } = placeOnWheel(i, count);
      expect(wheelIndexAt(x, y, count)).toBe(i);
      // Far out, and a bit to the side
      expect(wheelIndexAt(3 * x + 20, 3 * y - 20, count)).toBe(i);
    }
  }
  expect(wheelIndexAt(5, -5, WHEEL.length)).toBeNull();
});
