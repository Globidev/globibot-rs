import { describe, expect, it } from 'vitest';
import {
  bedroomAreas,
  bedroomAt,
  bedroomCount,
  bedroomFurniture,
  bedroomRect,
  CHOICES,
  choiceOf,
  doorOf,
  inBedroom,
  MAX_BEDROOMS,
  type Bedroom
} from './bedrooms';
import { canStandOnFloors, floorAt, inFrontOfCabin, isFurnitureAt } from './floors';

const bedroom = (choices: number[]): Bedroom => ({
  member: { user_id: '1', username: 'Alice', avatar_url: null },
  name: '',
  choices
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
    expect(bedroomAt(start, count)).toBeNull();
    // Through the wall next to a door
    const { x, z } = doorOf(0);
    expect(isFree(x, z + 1.2)).toBe(false);
  });

  it("don't overlap", () => {
    const [first, across, second] = [0, 1, 2].map(bedroomRect);
    expect(first.south).toBeLessThan(second.north);
    expect(first.right).toBeLessThan(across.left);
  });

  it('understand choices from other versions of the website', () => {
    expect(choiceOf(bedroom([]), 'window')).toBe(1);
    expect(choiceOf(bedroom([3]), 'walls')).toBe(3);
    expect(choiceOf(bedroom([200]), 'walls')).toBe(0);
  });
});
