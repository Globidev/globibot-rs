import { expect, it } from 'vitest';
import { firstHit, HALF_LENGTH, RADIUS } from './billiards';
import { momentAt } from './foosball';

it('aims at the first ball, or at a cushion', () => {
  const cue = { x: 0, z: 0 };
  const right = { x: 1, z: 0 };
  const balls = [cue, { x: 0.9, z: 0 }, { x: 0.5, z: 0 }, { x: 0.3, z: 2.1 * RADIUS }, null];
  const hit = firstHit(cue, right, balls);
  expect(hit.ball).toBe(2);
  expect(hit.at.x).toBeCloseTo(0.5 - 2 * RADIUS);
  // Off its side: earlier than right behind it
  expect(firstHit(cue, right, [cue, { x: 0.5, z: RADIUS }]).at.x).toBeGreaterThan(hit.at.x);
  expect(firstHit(cue, { x: -1, z: 0 }, balls)).toEqual({
    at: { x: -HALF_LENGTH + RADIUS, z: 0 },
    ball: null
  });
});

it('shows the ball between two moments, but not on its way back after a goal', () => {
  const moment = (x: number) => ({
    ball: [x, 0] as [number, number],
    rods: [0, x] as [number, number],
    kicks: [false, true] as [boolean, boolean]
  });
  const moments = [100, 200, 600].map((x) => ({ at: x, moment: moment(x) }));
  expect(momentAt([], 0)).toBeNull();
  expect(momentAt(moments, 150)?.ball).toEqual([150, 0]);
  expect(momentAt(moments, 50)?.ball[0]).toBe(100);
  expect(momentAt(moments, 300)?.ball[0]).toBe(600);
  expect(momentAt(moments, 900)?.ball[0]).toBe(600);
});
