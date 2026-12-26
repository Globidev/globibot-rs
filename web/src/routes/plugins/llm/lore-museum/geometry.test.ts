import { describe, expect, it } from 'vitest';
import { edgeDistances, layoutHall, layoutRoom, ROOM_WIDTH, wrapText } from './geometry';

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

describe('layoutHall', () => {
  it.each([0, 1, 7, 60])('gives each of %i doors its own spot inside', (count) => {
    const { depth, doors } = layoutHall(count);
    expect(doors).toHaveLength(count);
    expect(new Set(doors.map(({ x, z }) => `${x},${z}`)).size).toBe(count);
    for (const { z } of doors) expect(Math.abs(z)).toBeLessThanOrEqual(depth / 2 - 1.3);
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
    const spots = [...room.facts, ...room.statues, ...room.suggestions];
    expect(spots).toHaveLength(2 * facts + suggestions);
    expect(new Set(spots.map(({ x, y, z }) => `${x},${y},${z}`)).size).toBe(spots.length);
    for (const { x, z } of spots) {
      expect(Math.abs(x)).toBeLessThanOrEqual(ROOM_WIDTH / 2);
      expect(Math.abs(z)).toBeLessThanOrEqual(room.depth / 2 - 1.5);
    }
  });
});
