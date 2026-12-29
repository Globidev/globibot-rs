import { expect, it } from 'vitest';
import { floorAt } from './floors';
import {
  endOfShot,
  HALF_HALL,
  hitBy,
  isFreeInHall,
  isInSight,
  LASER_BASES,
  LASER_WALLS,
  LASER_Z
} from './laser-hall';
import { cooled, heated, winnerOf, type LaserPlayer, type LaserTag } from './laser-tag';

const at = (x: number, z: number, y = 1.6) => ({ x, y, z: LASER_Z + z });

it('has the same walls for both teams', () => {
  for (const { left, right, south } of LASER_WALLS) {
    const across = { left: -right, right: -left, north: 2 * LASER_Z - south };
    expect(
      LASER_WALLS.some(
        (other) =>
          Math.abs(other.left - across.left) < 0.001 &&
          Math.abs(other.right - across.right) < 0.001 &&
          Math.abs(other.north - across.north) < 0.001
      )
    ).toBe(true);
  }
  expect(floorAt(at(0, 5))).toBe('laser');
  expect(isFreeInHall(at(-20, -5))).toBe(true);
  expect(isFreeInHall(at(-17, 0))).toBe(false);
});

it('stops shots at walls, over low ones only when they are high enough', () => {
  // The screen in front of the base in the west
  expect(isInSight(at(-15, 0), { ...LASER_BASES[0], y: 2.4 })).toBe(false);
  expect(isInSight(at(-19, 6), { ...LASER_BASES[0], y: 2.4 })).toBe(true);
  expect(endOfShot(at(-14, 0), { x: -1, y: 0, z: 0 }).x).toBeCloseTo(-16.8);
  expect(endOfShot(at(-20, -15), { x: 1, y: 0, z: 0 }).x).toBeCloseTo(HALF_HALL.x);
  expect(endOfShot(at(-14.5, -9), { x: 0, y: 0, z: -1 }).z).toBeCloseTo(LASER_Z - HALF_HALL.z);
  expect(endOfShot(at(-14.5, -9, 0.8), { x: 0, y: 0, z: -1 }).z).toBeCloseTo(LASER_Z - 11.3);
  // Down to the ground
  expect(endOfShot(at(0, 5), { x: 0, y: -1, z: 0 }).y).toBeCloseTo(0);
});

it('hits who is first, not above who crouches', () => {
  const [near, far] = [5, 9].map((z, id) => ({ id, ...at(0, z, 0), isCrouching: id === 0 }));
  const shoot = (y: number, help = 0) =>
    hitBy(at(0, 0, y), at(0.3, 14, y), [far, near], help)?.id ?? null;
  expect(shoot(1.2)).toBe(0);
  expect(shoot(1.6)).toBe(1);
  expect(shoot(2)).toBe(null);
  expect(shoot(2, 0.3)).toBe(1);
  expect(hitBy(at(0, 0), at(0, -14), [near, far])).toBe(null);
});

it('overheats, then has to cool down', () => {
  let barrel = { heat: 0, isTooHot: false };
  let shots = 0;
  for (; !barrel.isTooHot; shots++) barrel = heated(barrel);
  expect(shots).toBeGreaterThan(5);
  expect(cooled(barrel, 1).isTooHot).toBe(true);
  expect(cooled(barrel, 2.5).isTooHot).toBe(false);
});

it('knows who won', () => {
  const player = (id: number, team: number, score: number) => ({ id, team, score }) as LaserPlayer;
  const game = {
    has_teams: true,
    team_scores: [300, 500],
    players: [player(1, 0, 300), player(2, 1, 500)]
  } as LaserTag;
  expect(winnerOf(game)?.ids).toEqual([2]);
  expect(winnerOf({ ...game, team_scores: [300, 300] })).toBe(null);
  expect(winnerOf({ ...game, has_teams: false })?.ids).toEqual([2]);
});
