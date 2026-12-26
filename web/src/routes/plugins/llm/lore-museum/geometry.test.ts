import { describe, expect, it } from 'vitest';
import {
  canStandInDoorway,
  canStandInRoom,
  DESK_SPOT,
  edgeDistances,
  layoutRoom,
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
  it('leaves openings, with a wall above and below them', () => {
    const door = { from: 1, to: 2, bottom: 0, top: 2 };
    const window = { from: 3, to: 5, bottom: 1, top: 2 };
    expect(wallPieces(6, 4, [window, door])).toEqual([
      { from: 0, to: 1, bottom: 0, top: 4 },
      { from: 1, to: 2, bottom: 2, top: 4 },
      { from: 2, to: 3, bottom: 0, top: 4 },
      { from: 3, to: 5, bottom: 0, top: 1 },
      { from: 3, to: 5, bottom: 2, top: 4 },
      { from: 5, to: 6, bottom: 0, top: 4 }
    ]);
    expect(wallPieces(6, 4, [])).toEqual([{ from: 0, to: 6, bottom: 0, top: 4 }]);
  });
});

describe('where visitors can stand', () => {
  it('stops at the walls', () => {
    expect(canStandInRoom(0, -5, 10)).toBe(true);
    expect(canStandInRoom(0, -10, 10)).toBe(false);
    expect(canStandInRoom(ROOM_WIDTH / 2, -5, 10)).toBe(false);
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
