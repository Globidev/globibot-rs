import { expect, it } from 'vitest';
import { fitOnTv, loudnessAt } from './stream';

it('fits any picture on the TV, and is quieter from further away', () => {
  expect(fitOnTv(1920, 1080)).toEqual({ x: 1, y: 1 });
  expect(fitOnTv(1080, 1080).x).toBeCloseTo(9 / 16);
  expect(fitOnTv(2560, 1080).y).toBeCloseTo(0.75);
  expect([0, 13, 26, 90].map(loudnessAt)).toEqual([1, 1, 0, 0]);
  expect(loudnessAt(16)).toBeGreaterThan(loudnessAt(20));
});
