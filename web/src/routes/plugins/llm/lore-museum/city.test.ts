import { describe, expect, it } from 'vitest';
import {
  canStandInHall,
  citySigns,
  distanceAlong,
  goAroundFountain,
  layoutCity,
  MUSEUM_Z,
  streetCells,
  streetWalls,
  type Rect
} from './city';
import { inFrontOfCabin, isFurnitureAt } from './floors';
import { canStandInDoorway, canStandInRoom, type Spot } from './geometry';

const COUNTS = [0, 1, 2, 7, 13, 32, 60, 200];
const doorsOf = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ factCount: (i * 7) % 30, pendingCount: i % 4 }));
const overlap = (a: Rect, b: Rect) =>
  a.left < b.right - 0.01 &&
  b.left < a.right - 0.01 &&
  a.north < b.south - 0.01 &&
  b.north < a.south - 0.01;

/** From the coordinates of a door to the ones of the hall */
function fromDoor({ x, z, rotationY }: Spot, distance: number) {
  return { x: x + distance * Math.sin(rotationY), z: z + distance * Math.cos(rotationY) };
}

describe('layoutCity', () => {
  it.each(COUNTS)('gives %i rooms their own place, off the streets', (count) => {
    const { rooms, streets, doors } = layoutCity(doorsOf(count));
    expect(doors).toHaveLength(count);
    rooms.forEach((room, i) => {
      expect(rooms.slice(i + 1).some((other) => overlap(room, other))).toBe(false);
      expect(streets.some((street) => overlap(room, street))).toBe(false);
    });
  });

  it.each(COUNTS.slice(1))('has each of %i doors on exactly one wall', (count) => {
    const { streets, doors } = layoutCity(doorsOf(count));
    const walls = streetWalls(streets);
    for (const door of doors) {
      const distances = walls.map((wall) => distanceAlong(wall, door)).filter((d) => d !== null);
      expect(distances).toHaveLength(1);
    }
  });

  it('has no gap from the hall to a room, through the doorway', () => {
    const { streets, doors } = layoutCity(doorsOf(20));
    for (const door of doors) {
      for (let distance = 3; distance >= -5; distance -= 0.01) {
        const { x, z } = fromDoor(door, distance);
        const isInHall = canStandInHall(streets, x, z);
        const isInRoom = canStandInRoom(0, distance, 10);
        expect(isInHall && isInRoom).toBe(false);
        expect(isInHall || isInRoom || canStandInDoorway(0, distance)).toBe(true);
      }
    }
  });
});

describe('the streets', () => {
  const { streets } = layoutCity(doorsOf(60));

  it('are walked from the arrival, up to the walls', () => {
    const { x, z } = inFrontOfCabin('museum');
    expect(canStandInHall(streets, x, z)).toBe(true);
    // Out of the hub, both ways
    expect(canStandInHall(streets, 0, MUSEUM_Z - 12)).toBe(true);
    expect(canStandInHall(streets, 12, MUSEUM_Z)).toBe(true);
    expect(canStandInHall(streets, 11.5, MUSEUM_Z + 8)).toBe(false);
  });

  it('are surrounded by walls, with cells that cover them once', () => {
    const size = ({ left, right, north, south }: Rect) => (right - left) * (south - north);
    const cells = streetCells(streets);
    cells.forEach((cell, i) => {
      expect(cells.slice(i + 1).some((other) => overlap(cell, other))).toBe(false);
    });
    const covered = cells.reduce((sum, cell) => sum + size(cell), 0);
    expect(covered).toBeGreaterThan(size(streets[1]));
    // Every wall has a street right in front of it, and none right behind
    for (const { spot, length } of streetWalls(streets)) {
      const middle = {
        ...spot,
        x: spot.x + (length / 2) * Math.cos(spot.rotationY),
        z: spot.z - (length / 2) * Math.sin(spot.rotationY)
      };
      const isStreet = ({ x, z }: { x: number; z: number }) =>
        cells.some((c) => x > c.left && x < c.right && z > c.north && z < c.south);
      expect(isStreet(fromDoor(middle, 0.1))).toBe(true);
      expect(isStreet(fromDoor(middle, -0.1))).toBe(false);
    }
  });
});

describe('citySigns', () => {
  it('points to the names in each section', () => {
    const names = Array.from('ABCDEFGHIJKL');
    const signs = citySigns(layoutCity(doorsOf(12)), names);
    const fronts = signs.map(({ front }) => front.map(({ text }) => text).join(' | '));
    // North sections are A – B, C – D and E – F from west to east. Then south, G – H to K – L
    expect(fronts).toContain('C – D | 2 rooms');
    // Out of the hub to the west: north is on the right
    expect(fronts).toContain('← G – H | A – B →');
    expect(fronts).toContain('← E – F | K – L →');
    // At the north end of the middle avenue, then of the south one
    expect(fronts).toContain('← A – B | E – F →');
    expect(fronts).toContain('← K – L | G – H →');
    // Everyone's face is next to their name
    const lines = signs.flatMap(({ front }) => front);
    expect(lines.find(({ text }) => text === 'C – D')?.doors).toEqual([2, 3]);
  });

  it('skips empty sections', () => {
    expect(citySigns(layoutCity([]), []).flatMap(({ front }) => front)).toEqual([]);
  });
});

describe('the furniture of the hub', () => {
  it('leaves the ways to the avenues free', () => {
    for (let along = -12; along <= 12; along += 0.25) {
      for (let across = -4; across <= 4; across += 0.25) {
        expect(isFurnitureAt(across, MUSEUM_Z + along)).toBe(false);
        expect(isFurnitureAt(along, MUSEUM_Z + across)).toBe(false);
      }
    }
  });

  it('goes around the fountain, even straight at it', () => {
    for (const start of [0, 0.5, -1.2]) {
      let at = { x: start, z: MUSEUM_Z + 6 };
      for (let step = 0; step < 300; step++) {
        at = goAroundFountain(at, 0, -0.05);
        expect(Math.hypot(at.x, at.z - MUSEUM_Z)).toBeGreaterThan(1.8);
      }
      expect(at.z).toBeLessThan(MUSEUM_Z - 3);
    }
  });
});
