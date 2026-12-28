import { expect, test } from 'vitest';
import { MAX_PITCH, turnView } from './mouse-look';

test('turns like in most games, never upside down, and ignores jumps of the mouse', () => {
  const ahead = { yaw: 0, pitch: 0 };
  const turned = turnView(ahead, 100, 50, 1);
  // To the right, and down
  expect(turned.yaw).toBeLessThan(0);
  expect(turned.pitch).toBeLessThan(0);
  expect(turnView(ahead, 100, 50, 2).yaw).toBeCloseTo(2 * turned.yaw);
  expect(turnView({ yaw: 0, pitch: -1.1 }, 0, 250, 3).pitch).toBe(-MAX_PITCH);
  expect(turnView({ yaw: 0, pitch: 1.1 }, 0, -250, 3).pitch).toBe(MAX_PITCH);
  expect(turnView(ahead, 900, 0, 1)).toEqual(ahead);
});
