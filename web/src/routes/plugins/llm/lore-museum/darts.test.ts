import { expect, it } from 'vitest';
import { callOf, isNearDarts, standingSpot, sway, type DartsGame } from './darts';

const dart = (points: number) => ({ x: 0, y: 0, points, field: '' });
const game = (thrown: number[], more: Partial<DartsGame> = {}): DartsGame => ({
  players: [],
  turn: 1,
  thrown: thrown.map(dart),
  thrown_by: 1,
  is_turn_over: thrown.length === 3,
  is_bust: false,
  winner: null,
  throws: thrown.length,
  records: [],
  ...more
});

it('announces what matters', () => {
  expect(callOf(game([]))).toBeNull();
  expect(callOf(game([20]))).toBeNull();
  expect(callOf(game([50]))).toBe('Bullseye!');
  expect(callOf(game([60, 60, 60]))).toBe('One hundred and eighty!');
  expect(callOf(game([20, 1, 5]))).toBe('26');
  expect(callOf(game([60, 60], { is_bust: true, is_turn_over: true }))).toBe('Bust!');
  expect(callOf(game([1], { winner: 1, is_turn_over: true }))).toContain('match');
  // Skipped after one dart
  expect(callOf(game([20], { is_turn_over: true }))).toBeNull();
});

it('steadies the hand for a while', () => {
  const reach = (held: number | null) =>
    Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(sway(i / 10, held).x)));
  expect(reach(1.3)).toBeLessThan(reach(null) / 3);
  expect(reach(3)).toBeGreaterThan(reach(1.3) * 1.5);
  expect(reach(60)).toBeLessThanOrEqual(0.17);
});

it('keeps players near the board, each at their place', () => {
  const spots = [0, 1, 2, 3].flatMap((i) => [standingSpot(i, false), standingSpot(i, true)]);
  for (const { x, z } of spots) expect(isNearDarts(x, z)).toBe(true);
  expect(new Set(spots.map(({ x, z }) => `${x},${z}`)).size).toBe(5);
});
