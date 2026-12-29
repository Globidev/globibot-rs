import { expect, it } from 'vitest';
import { fall, groundOf, isInTheWay, JUMP_SPEED, MAX_CLIMB, STEP, type Height } from './ground';
import { furnitureTops } from './floors';
import { ARCADE_SPOTS, SEAT_HEIGHT, TABLE_SPOT, TVS } from './house';
import { inFrontOf } from './bedrooms';
import { PIECES } from './shared-rooms';

const FRAME = 1 / 60;
function jumpOnto(top: number): Height {
  let at: Height = { height: 0, speed: JUMP_SPEED };
  // Next to it, then on it as soon as it isn't in the way
  for (let i = 0; i < 90; i++) {
    const tops = isInTheWay([top], at.height) && at.height < top ? [] : [top];
    at = fall(at, groundOf(tops, at.height), FRAME);
  }
  return at;
}

it('gets people on what they can jump on, and nothing higher', () => {
  expect(jumpOnto(0.45)).toEqual({ height: 0.45, speed: 0 });
  expect(jumpOnto(0.9)).toEqual({ height: 0.9, speed: 0 });
  expect(jumpOnto(1.3)).toEqual({ height: 0, speed: 0 });
  expect(jumpOnto(Infinity)).toEqual({ height: 0, speed: 0 });
});

it('climbs steps, and falls off edges', () => {
  expect(fall({ height: 0, speed: 0 }, STEP, FRAME)).toEqual({ height: STEP, speed: 0 });
  let at: Height = fall({ height: 0.8, speed: 0 }, 0, FRAME);
  expect(at.height).toBeCloseTo(0.8);
  for (let i = 0; i < 60; i++) at = fall(at, 0, FRAME);
  expect(at).toEqual({ height: 0, speed: 0 });
});

it('knows what can be stood on', () => {
  const couch = inFrontOf(TVS[0].couches[0], 0, 0.5);
  expect(furnitureTops(couch.x, couch.z)).toEqual([SEAT_HEIGHT]);
  expect(furnitureTops(ARCADE_SPOTS[0].x, ARCADE_SPOTS[0].z)).toContain(Infinity);
  const [table] = furnitureTops(TABLE_SPOT.x, TABLE_SPOT.z);
  for (const piece of Object.values(PIECES)) {
    if ('top' in piece) expect(piece.top).toBeLessThan(MAX_CLIMB);
  }
  expect(table).toBeLessThan(MAX_CLIMB);
});
