import { expect, it } from 'vitest';
import { layoutCity } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';
import {
  createDrive,
  formatTime,
  GATES,
  GATES_PER_LAP,
  ghostAt,
  gridSpot,
  isNearStart,
  START
} from './grand-prix';
import { FIRE_SPOT, HOUSE_ZONES } from './house';

const { streets } = layoutCity([]);
const isFree = (x: number, z: number) => canStandOnFloors(streets, x, z) && !isFurnitureAt(x, z);
const course = [gridSpot(0), START, ...GATES, START, { x: 8, z: START.z }];

/** Points every 20 cm between them */
const drive = (points: { x: number; z: number }[]) =>
  points.slice(1).flatMap((to, i) => {
    const from = points[i];
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.2);
    return Array.from({ length: steps }, (_, step) => ({
      x: from.x + ((to.x - from.x) * step) / steps,
      z: from.z + ((to.z - from.z) * step) / steps
    }));
  });

it('has nothing in the way, from gate to gate', () => {
  const blocked = drive(course).filter(({ x, z }) =>
    // With some room on both sides
    [-0.5, 0, 0.5].some((side) => !isFree(x + side, z) || !isFree(x, z + side))
  );
  expect(blocked).toEqual([]);
  for (let i = 0; i < 10; i++) expect(isFree(gridSpot(i).x, gridSpot(i).z)).toBe(true);
  const { x, z } = HOUSE_ZONES.find(({ name }) => name === 'Grand Prix')!;
  expect(isNearStart(x, z)).toBe(true);
});

it('counts a lap once every gate is passed, and has its path', () => {
  const race = createDrive(1000);
  const events = drive(course).flatMap((at, i) => race.update(at, 1000 + i * 20) ?? []);
  expect(events.map(({ gates }) => gates)).toEqual(
    Array.from({ length: GATES_PER_LAP }, (_, i) => i + 1)
  );
  const { lap } = events.at(-1)!;
  expect(race.next).toBe(0);
  expect(lap!.hasBonus).toBe(false);
  expect(lap!.path).toHaveLength(128);
  // The limit of the plugin's messages
  expect(JSON.stringify({ type: 'finish_lap', ...lap }).length).toBeLessThan(1000);
  const start = ghostAt(lap!.path, 0)!;
  expect(Math.hypot(start.x - course[0].x, start.z - course[0].z)).toBeLessThan(0.1);
  // To the east
  expect(ghostAt(lap!.path, 0.03)!.heading).toBeCloseTo(-Math.PI / 2, 0);
  expect(ghostAt(lap!.path, 1)).toBeNull();
  // Not straight to the line
  expect(createDrive(0).update({ x: 7, z: START.z }, 5)).toBeNull();
});

it('gives the bonus for a whole circle around the fire', () => {
  const around = (share: number) => {
    const race = createDrive(0);
    for (let i = 0; i <= 100; i++) {
      const angle = 1 + (i / 100) * share * 2 * Math.PI;
      const { x, z } = FIRE_SPOT;
      race.update({ x: x + 2.2 * Math.cos(angle), z: z + 2.2 * Math.sin(angle) }, i);
    }
    return race.hasBonus;
  };
  expect([around(0.9), around(1.02), around(-1.02)]).toEqual([false, true, true]);
});

it('writes times', () => {
  expect([9_990, 61_250, 125_000].map(formatTime)).toEqual(['9.9', '1:01.2', '2:05.0']);
});
