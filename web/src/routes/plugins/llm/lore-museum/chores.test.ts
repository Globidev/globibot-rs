import { expect, it } from 'vitest';
import {
  CHORE_BOARD,
  choreAt,
  choreLine,
  createStains,
  DROPPING_SPOTS,
  isAtChoreBoard,
  isClean,
  LEAST_CHORE_MS,
  markerAt,
  scrub,
  SINK,
  zoneOf,
  type Chores
} from './chores';
import { layoutCity } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { COOKBOOK } from './house';

const { streets } = layoutCity([]);
const isFree = ({ x, z }: { x: number; z: number }) =>
  canStandOnFloors(streets, x, z) && !isFurnitureAt(x, z);
const chores: Chores = { plates: 1, droppings: [0, 3], beds: [4], doing: [], helpers: [] };

it('leaves chores only where people can stand', () => {
  DROPPING_SPOTS.forEach((spot, i) => expect([i, isFree(spot)]).toEqual([i, true]));
  const washer = { x: SINK.x, z: SINK.z + 0.95 };
  expect(isFree(washer)).toBe(true);
  expect(choreAt(chores, 1, washer, null, true)).toEqual({ kind: 'plate' });
  const reader = { x: CHORE_BOARD.x + 1.2, z: CHORE_BOARD.z };
  expect(isFree(reader) && isAtChoreBoard(reader)).toBe(true);
  // It's read from the north of the island
  expect(choreAt(chores, 1, { x: COOKBOOK.x, z: COOKBOOK.z - 0.9 }, null, true)).toBeNull();
});

it("doesn't offer what someone else is doing", () => {
  const at = DROPPING_SPOTS[3];
  const chore = { kind: 'dropping', spot: 3 } as const;
  expect(choreAt(chores, 1, at, null, true)).toEqual(chore);
  const doing = [{ id: 2, ...chore }];
  expect(choreAt({ ...chores, doing }, 1, at, null, true)).toBeNull();
  expect(choreAt({ ...chores, doing }, 2, at, null, true)).toEqual(chore);
  expect(choreAt(chores, 1, DROPPING_SPOTS[1], null, true)).toBeNull();
});

it('gets a plate clean by scrubbing all of it', () => {
  const stains = createStains(() => 0.5);
  const here = { x: stains[0].x, y: stains[0].y };
  scrub(stains, here, here);
  expect(stains[0].left).toBe(1);
  let strokes = 0;
  // From side to side, then again
  for (let at = here; !isClean(stains) && strokes < 1000; strokes++) {
    const row = Math.floor(strokes / 10) % 11;
    const next = { x: -1 + 0.2 * (strokes % 10), y: -1 + 0.2 * row };
    scrub(stains, at, next);
    at = next;
  }
  expect(strokes).toBeGreaterThan(60);
  expect(strokes).toBeLessThan(500);
});

it('lets the marker cross each zone, not too early', () => {
  for (const random of [0, 0.5, 0.999]) {
    const total = [0, 1, 2].reduce((ms, step) => {
      const { from, width } = zoneOf(step, () => random);
      expect(from + width).toBeLessThanOrEqual(0.96);
      const times = Array.from({ length: 200 }, (_, i) => i * 10);
      const hit = times.find((at) => markerAt(at) >= from && markerAt(at) <= from + width)!;
      return ms + hit;
    }, 0);
    expect(total).toBeGreaterThan(LEAST_CHORE_MS * 0.8);
  }
});

it('says why there are no chips', () => {
  expect(choreLine({ kind: 'plate' }, 3, 12)).toContain('+3 chips (12 of 50');
  expect(choreLine({ kind: 'plate' }, 0, 50)).toContain('for today');
  expect(choreLine({ kind: 'bed', number: 1 }, 0, 10)).toContain('own bed');
});
