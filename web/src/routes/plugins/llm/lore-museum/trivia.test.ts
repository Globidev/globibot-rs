import { expect, it } from 'vitest';
import { hasFallen, laneAt, laneX, seesDanceFloor, LANES, type Trivia } from './trivia';

it('has a lane for each answer on the dance floor', () => {
  LANES.forEach((_, lane) => expect(laneAt(laneX(lane), 4)).toBe(lane));
  expect([laneAt(-3.7, 4), laneAt(3.7, 4), laneAt(0, 7)]).toEqual([null, null, null]);
});

it('knows who falls', () => {
  const trivia = { right: 2, stood: { 1: 2, 5: 0 } } as unknown as Trivia;
  expect([1, 5, 7, null].map((id) => hasFallen(trivia, id))).toEqual([false, true, null, null]);
  expect(hasFallen({ ...trivia, right: null }, 5)).toBeNull();
});

it('knows when we look at the dance floor', () => {
  const at = { x: 0, y: 1.65, z: 5 };
  // To the north, where the marquee is: straight ahead, up, then down
  expect([0, 0.3, -0.6].map((pitch) => seesDanceFloor(at, 0, pitch))).toEqual([false, false, true]);
  // Off it, towards the south, then from next to it
  expect(seesDanceFloor(at, Math.PI, -0.6)).toBe(false);
  expect(seesDanceFloor({ ...at, z: 8.5 }, 0, -0.5)).toBe(true);
  expect(seesDanceFloor({ ...at, z: 14 }, 0, -0.18)).toBe(false);
});
