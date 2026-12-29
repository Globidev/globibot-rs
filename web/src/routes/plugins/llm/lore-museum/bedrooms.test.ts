import { describe, expect, it } from 'vitest';
import {
  bedroomAreas,
  bedroomAt,
  bedroomCount,
  bedroomFurniture,
  bedPlaces,
  bedroomRect,
  CHOICES,
  choiceOf,
  corridorsOf,
  doorOf,
  inBedroom,
  inFrontOf,
  isNearBed,
  LANDING,
  MAX_BEDROOMS,
  ownersOn,
  roomRect,
  SHARED_WIDTH,
  WINGS,
  type Bedroom
} from './bedrooms';
import { canStandOnFloors, floorAt, inFrontOfCabin, isFurnitureAt } from './floors';
import { closestMirror, distanceBefore, TRY_ON_DISTANCE } from './mirrors';
import { SHARED_MIRRORS, SHARED_ROOMS, SHARED_ZONES, sharedDoorOf } from './shared-rooms';

const bedroom = (choices: number[]): Bedroom => ({
  member: { user_id: '1', username: 'Alice', avatar_url: null },
  name: '',
  choices,
  guestbook: []
});
const taken = (numbers: number[]) =>
  Object.fromEntries(numbers.map((number) => [number, bedroom([])]));

describe('bedroomCount', () => {
  it('always leaves some free, without moving anyone', () => {
    expect(bedroomCount({})).toBe(12);
    expect(bedroomCount(taken([0, 1, 2]))).toBe(12);
    expect(bedroomCount(taken([0, 1, 2, 3, 4, 5, 6, 7, 8]))).toBe(14);
    expect(bedroomCount(taken([20]))).toBe(22);
    const all = Array.from({ length: MAX_BEDROOMS }, (_, number) => number);
    expect(bedroomCount(taken(all))).toBe(MAX_BEDROOMS);
  });
});

describe('the bedrooms', () => {
  it('can all be walked to and around, full of furniture', () => {
    const count = 14;
    const areas = bedroomAreas(count);
    // The second option of everything: nothing is missing
    const full = bedroom(CHOICES.map(() => 1));
    const furniture = Array.from({ length: count }, (_, i) => bedroomFurniture(i, full)).flat();
    const isFree = (x: number, z: number) =>
      canStandOnFloors(areas, x, z) &&
      !isFurnitureAt(x, z) &&
      !furniture.some((r) => x > r.left && x < r.right && z > r.north && z < r.south);

    const start = inFrontOfCabin('bedrooms');
    expect(floorAt(start)).toBe('bedrooms');
    const key = (x: number, z: number) => `${x.toFixed(2)},${z.toFixed(2)}`;
    const reached = new Set([key(start.x, start.z)]);
    const next = [start];
    for (let at = next.pop(); at; at = next.pop()) {
      for (const [dx, dz] of [
        [0.2, 0],
        [-0.2, 0],
        [0, 0.2],
        [0, -0.2]
      ]) {
        const to = { x: at.x + dx, z: at.z + dz };
        if (reached.has(key(to.x, to.z)) || !isFree(to.x, to.z)) continue;
        reached.add(key(to.x, to.z));
        next.push(to);
      }
    }
    const points = [...reached].map((point) => point.split(',').map(Number));
    for (let number = 0; number < count; number++) {
      const middle = inBedroom(number, { x: 0, y: 0, z: -3.5, rotationY: 0 });
      expect(bedroomAt(middle, count)).toBe(number);
      const window = inBedroom(number, { x: -0.4, y: 0, z: -6.2, rotationY: 0 });
      for (const { x, z } of [middle, window]) {
        expect(points.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.3)).toBe(true);
      }
    }
    // So can the ones for everyone
    for (const zone of SHARED_ZONES) {
      expect(points.some(([x, z]) => Math.hypot(x - zone.x, z - zone.z) < 0.3)).toBe(true);
      expect(bedroomAt(zone, count)).toBeNull();
    }
    // Close enough to see oneself in every mirror
    for (const mirror of SHARED_MIRRORS) {
      const isClose = ([x, z]: number[]) =>
        (distanceBefore(mirror, { x, z }) ?? Infinity) < TRY_ON_DISTANCE;
      expect(points.some(isClose)).toBe(true);
    }
    expect(bedroomAt(start, count)).toBeNull();
    // Through the wall next to a door
    const { x, z } = inBedroom(0, { x: 1.2, y: 0, z: 0, rotationY: 0 });
    expect(isFree(x, z)).toBe(false);
  });

  it("don't overlap, nor with the other rooms and the corridors", () => {
    const rects = [
      LANDING,
      ...corridorsOf(MAX_BEDROOMS),
      ...SHARED_ROOMS.map((room) => roomRect(sharedDoorOf(room), SHARED_WIDTH)),
      ...Array.from({ length: MAX_BEDROOMS }, (_, number) => bedroomRect(number))
    ];
    rects.forEach((a, i) => {
      for (const b of rects.slice(i + 1)) {
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const depth = Math.min(a.south, b.south) - Math.max(a.north, b.north);
        expect(Math.min(width, depth)).toBeLessThan(0.001);
      }
    });
  });

  it('understand choices from other versions of the website', () => {
    expect(choiceOf(bedroom([]), 'window')).toBe(1);
    expect(choiceOf(bedroom([3]), 'walls')).toBe(3);
    expect(choiceOf(bedroom([200]), 'walls')).toBe(0);
  });
});

it('has two places in each bed, with room for whoever tucks them in', () => {
  const bedroom = { choices: [] } as unknown as Bedroom;
  for (const number of [0, 1, 6]) {
    const [bed] = bedroomFurniture(number, bedroom);
    const places = bedPlaces(number, bedroom);
    expect(places).toHaveLength(2);
    for (const { x, z, yaw } of places) {
      // Their feet, then their head: they look from it towards their feet
      for (const from of [0, 1.8]) {
        const at = { x: x + from * Math.sin(yaw), z: z + from * Math.cos(yaw) };
        expect(at.x > bed.left && at.x < bed.right).toBe(true);
        expect(at.z > bed.north && at.z < bed.south).toBe(true);
      }
      expect(isNearBed(number, { x, z })).toBe(true);
    }
    const { x, z } = doorOf(number);
    expect(isNearBed(number, { x, z })).toBe(false);
  }
});

it('finds the closest mirror, from its front only', () => {
  const mirror = { x: 2, y: 1, z: 0, rotationY: Math.PI / 2, width: 2, height: 2 };
  expect(distanceBefore(mirror, { x: 5, z: 1 })).toBeCloseTo(3);
  expect(distanceBefore(mirror, { x: 5, z: 5 })).toBeCloseTo(5);
  expect(distanceBefore(mirror, { x: 1, z: 0 })).toBeNull();
  const further = { ...mirror, x: 1 };
  expect(closestMirror([further, mirror], { x: 4, z: 0 }, 5)?.mirror).toBe(mirror);
  expect(closestMirror([mirror], { x: 9, z: 0 }, 5)).toBeUndefined();
});

it('lists who has a bedroom next to the way in, on the side of their door, the closest first', () => {
  const taken = Object.fromEntries(
    [0, 1, 4, 6, 7, 12, 13, 39].map((number) => [
      number,
      { ...bedroom([]), member: { user_id: `${number}`, username: '', avatar_url: null } }
    ])
  );
  const listed = WINGS.flatMap(({ spot }, wing) =>
    ([-1, 1] as const).flatMap((side) => {
      const numbers = ownersOn(taken, wing, side).map(({ user_id }) => Number(user_id));
      const from = ({ x, z }: { x: number; z: number }) => Math.hypot(x - spot.x, z - spot.z);
      const wall = inFrontOf(spot, side * 3, 0);
      const other = inFrontOf(spot, side * -3, 0);
      for (const number of numbers) {
        const door = doorOf(number);
        const to = (at: typeof wall) => Math.hypot(at.x - door.x, at.z - door.z);
        expect(to(wall)).toBeLessThan(to(other));
      }
      expect(numbers).toEqual(numbers.toSorted((a, b) => from(doorOf(a)) - from(doorOf(b))));
      return numbers;
    })
  );
  expect(listed.toSorted((a, b) => a - b)).toEqual([0, 1, 4, 6, 7, 12, 13, 39]);
});
