import { expect, it } from 'vitest';
import {
  fall,
  groundOf,
  isInTheWay,
  JUMP_SPEED,
  roofOf,
  MAX_CLIMB,
  STEP,
  type Height
} from './ground';
import { furnitureTops } from './floors';
import { ARCADE_SPOTS, SEAT_HEIGHT, TABLE_SPOT, TVS } from './house';
import { inFrontOf } from './bedrooms';
import { PIECES } from './shared-rooms';

const FRAME = 1 / 60;
function jumpOnto(top: number): Height {
  const solid = { bottom: 0, top };
  let at: Height = { height: 0, speed: JUMP_SPEED };
  // Next to it, then on it as soon as it isn't in the way
  for (let i = 0; i < 90; i++) {
    const tops = isInTheWay([solid], at.height) && at.height < top ? [] : [solid];
    at = fall(at, groundOf(tops, at.height), FRAME);
  }
  return at;
}

it('gets people on what they can jump on, and nothing higher', () => {
  expect(jumpOnto(0.45)).toEqual({ height: 0.45, speed: 0 });
  expect(jumpOnto(0.9)).toEqual({ height: 0.9, speed: 0 });
  expect(jumpOnto(1.6)).toEqual({ height: 0, speed: 0 });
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
  expect(furnitureTops(couch.x, couch.z)).toEqual([{ bottom: 0, top: SEAT_HEIGHT }]);
  expect(furnitureTops(ARCADE_SPOTS[0].x, ARCADE_SPOTS[0].z)).toContainEqual({
    bottom: 0,
    top: Infinity
  });
  const [table] = furnitureTops(TABLE_SPOT.x, TABLE_SPOT.z);
  for (const piece of Object.values(PIECES)) {
    if ('top' in piece) expect(piece.top).toBeLessThan(MAX_CLIMB);
  }
  expect(table.top).toBeLessThan(MAX_CLIMB);
});

it('goes under what is high enough, without a head in it', () => {
  const balcony = [{ bottom: 2.6, top: 2.8 }];
  expect(isInTheWay(balcony, 0)).toBe(false);
  expect(isInTheWay(balcony, 1)).toBe(true);
  expect(groundOf(balcony, 0)).toBe(0);
  expect(groundOf(balcony, 2.6)).toBe(2.8);
  let at: Height = { height: 0, speed: JUMP_SPEED };
  for (let i = 0; i < 60; i++) {
    at = fall(at, 0, FRAME, roofOf(balcony, at.height));
    expect(at.height).toBeLessThanOrEqual(0.7 + 1e-6);
  }
  expect(at).toEqual({ height: 0, speed: 0 });
});
