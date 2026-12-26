import { describe, expect, it } from 'vitest';
import {
  canStandInDoorway,
  canStandInHall,
  canStandInRoom,
  DESK_SPOT,
  DOOR_HEIGHT,
  DOOR_WIDTH,
  edgeDistances,
  layoutHall,
  layoutRoom,
  loungeSeat,
  revealLines,
  ROOM_WIDTH,
  wallPieces,
  wrapText
} from './geometry';

const length = (text: string) => text.length;

describe('wrapText', () => {
  it('wraps words and keeps line breaks', () => {
    expect(wrapText('loves cats a lot\nand dogs', 10, length)).toEqual([
      'loves cats',
      'a lot',
      'and dogs'
    ]);
  });

  it('cuts words wider than a line', () => {
    expect(wrapText('a abcdefgh', 3, length)).toEqual(['a', 'abc', 'def', 'gh']);
  });

  it('ends even when a single character is too wide', () => {
    expect(wrapText('ab', 0, length)).toEqual(['a', 'b']);
  });
});

describe('edgeDistances', () => {
  it('counts from the closest edge, holes and borders included', () => {
    const picture = ['#####', '#####', '#####', '####.', '#####'];
    const isSolid = [...picture.join('')].map((char) => char === '#');
    const distances = edgeDistances(isSolid, 5);
    expect(picture.map((_, y) => distances.slice(y * 5, y * 5 + 5).join(''))).toEqual([
      '11111',
      '12221',
      '12321',
      '12210',
      '11111'
    ]);
  });
});

describe('loungeSeat', () => {
  it('gives everyone their own seat before the first doors, then runs out', () => {
    const seats = Array.from({ length: 19 }, (_, i) => loungeSeat(i));
    expect(seats[18]).toBeNull();
    const taken = seats.slice(0, 18).map((spot) => spot!);
    expect(new Set(taken.map(({ x, z }) => `${x},${z}`)).size).toBe(18);
    const firstDoor = layoutHall(1).doors[0].z + DOOR_WIDTH / 2;
    for (const { z } of taken) {
      expect(z).toBeLessThan(-0.8);
      expect(z).toBeGreaterThan(firstDoor + 0.8);
    }
  });
});

describe('layoutHall', () => {
  it.each([0, 1, 7, 60])('gives each of %i doors its own spot inside', (count) => {
    const { depth, doors } = layoutHall(count);
    expect(doors).toHaveLength(count);
    expect(new Set(doors.map(({ x, z }) => `${x},${z}`)).size).toBe(count);
    for (const { z } of doors) {
      expect(z).toBeLessThanOrEqual(-1.3);
      expect(z).toBeGreaterThanOrEqual(1.3 - depth);
    }
  });
});

describe('layoutRoom', () => {
  it.each([
    [0, 0],
    [1, 0],
    [12, 3],
    [13, 0],
    [75, 2],
    [2, 30]
  ])('keeps %i facts and %i suggestions inside, each in its own spot', (facts, suggestions) => {
    const room = layoutRoom(facts, suggestions);
    const spots = [DESK_SPOT, ...room.facts, ...room.statues, ...room.suggestions];
    expect(spots).toHaveLength(1 + 2 * facts + suggestions);
    expect(new Set(spots.map(({ x, y, z }) => `${x},${y},${z}`)).size).toBe(spots.length);
    for (const { x, z } of spots) {
      expect(Math.abs(x)).toBeLessThanOrEqual(ROOM_WIDTH / 2);
      expect(z).toBeLessThanOrEqual(-1.5);
      expect(z).toBeGreaterThanOrEqual(1.5 - room.depth);
    }
  });
});

describe('wallPieces', () => {
  it('leaves doorways with a wall above them', () => {
    expect(wallPieces(10, [7, 2])).toEqual([
      { from: 0, to: 1.4, bottom: 0 },
      { from: 1.4, to: 2.6, bottom: DOOR_HEIGHT },
      { from: 2.6, to: 6.4, bottom: 0 },
      { from: 6.4, to: 7.6, bottom: DOOR_HEIGHT },
      { from: 7.6, to: 10, bottom: 0 }
    ]);
    expect(wallPieces(10, [])).toEqual([{ from: 0, to: 10, bottom: 0 }]);
  });
});

describe('where visitors can stand', () => {
  it('has no gap from the hall to a room, through the doorway', () => {
    // The door is on the right wall of a hall: walking in is +x there, -z from the door
    for (let z = 3; z >= -5; z -= 0.01) {
      const isInHall = canStandInHall(ROOM_WIDTH / 2 - z, -8, 20);
      const isInRoom = canStandInRoom(0, z, 10);
      expect(isInHall && isInRoom).toBe(false);
      expect(isInHall || isInRoom || canStandInDoorway(0, z)).toBe(true);
    }
  });

  it('stops at the walls', () => {
    expect(canStandInHall(ROOM_WIDTH / 2, -5, 10)).toBe(false);
    expect(canStandInHall(0, 0, 10)).toBe(false);
    expect(canStandInHall(0, -10, 10)).toBe(false);
    expect(canStandInRoom(0, -10, 10)).toBe(false);
    expect(canStandInDoorway(0.6, 0)).toBe(false);
  });
});

describe('revealLines', () => {
  it('counts characters across lines, emojis as one', () => {
    expect(revealLines(['ab🐈', 'cd'], 3)).toEqual(['ab🐈']);
    expect(revealLines(['ab🐈', 'cd'], 4)).toEqual(['ab🐈', 'c']);
    expect(revealLines(['ab🐈', 'cd'], 99)).toEqual(['ab🐈', 'cd']);
    expect(revealLines(['ab'], 0)).toEqual([]);
  });
});
