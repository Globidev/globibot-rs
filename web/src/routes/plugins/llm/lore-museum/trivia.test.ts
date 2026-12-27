import { expect, it } from 'vitest';
import { hasFallen, laneAt, laneX, LANES, type Trivia } from './trivia';

it('has a lane for each answer on the dance floor', () => {
  LANES.forEach((_, lane) => expect(laneAt(laneX(lane), 4)).toBe(lane));
  expect([laneAt(-3.7, 4), laneAt(3.7, 4), laneAt(0, 7)]).toEqual([null, null, null]);
});

it('knows who falls', () => {
  const trivia = { right: 2, stood: { 1: 2, 5: 0 } } as unknown as Trivia;
  expect([1, 5, 7, null].map((id) => hasFallen(trivia, id))).toEqual([false, true, null, null]);
  expect(hasFallen({ ...trivia, right: null }, 5)).toBeNull();
});
