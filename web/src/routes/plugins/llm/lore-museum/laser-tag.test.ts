import { expect, it } from 'vitest';
import { turnTo, winnerOf, type LaserPlayer, type LaserTag } from './laser-tag';

it('knows who won', () => {
  const player = (id: number, team: number) => ({ id, team }) as LaserPlayer;
  const game = {
    team_scores: [95, 200],
    players: [player(1, 0), player(2, 1)]
  } as LaserTag;
  expect(winnerOf(game)).toMatchObject({ name: 'The red team', ids: [2] });
  expect(winnerOf({ ...game, team_scores: [95, 95] })).toBe(null);
});

it('points to the base', () => {
  const at = { x: 0, z: 0 };
  // Looking towards -z
  expect(turnTo(at, 0, { x: 0, z: -5 })).toBeCloseTo(0);
  expect(turnTo(at, 0, { x: 5, z: 0 })).toBeCloseTo(Math.PI / 2);
  expect(turnTo(at, 0, { x: -5, z: 0 })).toBeCloseTo(-Math.PI / 2);
  expect(turnTo(at, Math.PI / 2, { x: -5, z: 0 })).toBeCloseTo(0);
});
