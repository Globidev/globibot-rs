import { expect, it } from 'vitest';
import {
  casinoNow,
  type CasinoState,
  CELLS,
  currentHand,
  nameOfSpot,
  pointsOf,
  type Seat,
  shownByDealer,
  shownNumbers,
  spotAt,
  stakeOf,
  wonBy
} from './casino';
import { POCKETS } from './casino-hall';

it('has a place on the table for everything there is to bet on', () => {
  CELLS.forEach(({ x, z }, spot) => expect(spotAt(x, z)).toBe(spot));
  const area = CELLS.reduce((sum, { width, depth }) => sum + width * depth, 0);
  // Nothing over something else, and a hole on both sides of the last two rows
  const [across, along] = [2.45, 3 * 0.29 + 2 * 0.22];
  expect(area).toBeCloseTo(across * along - (2 * across * 2 * 0.22) / 14);
  expect([37, 42, 43, 48].map(nameOfSpot)).toEqual(['Red', '19-36', '1st 12', 'Column 3']);
  expect(CELLS[1].z).toBeGreaterThan(CELLS[3].z);
});

it('has every number once on the wheel', () => {
  expect(POCKETS.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
});

it('counts cards like the plugin', () => {
  expect(
    [
      [0, 8],
      [0, 8, 12],
      [0, 13, 8],
      [9, 10, 5]
    ].map(pointsOf)
  ).toEqual([20, 20, 21, 26]);
});

it('keeps what comes next a secret', () => {
  const state = {
    machines: [null],
    roulette: { phase: 'playing', left_ms: 7000, numbers: [4, 17] },
    blackjack: { phase: 'over', left_ms: 8000, dealer: [9, 5, 9], seats: [], turn: null }
  } as unknown as CasinoState;
  const casino = casinoNow(state, null, null, 1000);
  expect([1000, 6500, 6700].map((now) => shownNumbers(casino, now).length)).toEqual([1, 1, 2]);
  expect([1000, 1800, 9000].map((now) => shownByDealer(casino, now))).toEqual([1, 2, 3]);
  // Someone else plays meanwhile: the dealer goes on
  const spin = { machine: 0, id: 1, reels: [0, 0, 0], chips: 5, won: 25 };
  const later = casinoNow(state, spin, casino, 1800);
  expect(shownByDealer(later, 1800)).toBe(2);
  expect(later.spins[0]?.at).toBe(1800);
});

it('adds up both hands of a split', () => {
  const hand = { chips: 10, cards: [7, 2], is_done: true, won: null };
  // From an older plugin
  const one = { ...hand, is_done: false } as Seat;
  expect([currentHand(one), stakeOf(one), wonBy(one)]).toEqual([0, 10, null]);
  const two = { ...hand, split: { ...hand, chips: 20, is_done: false } } as Seat;
  expect([currentHand(two), stakeOf(two), wonBy(two)]).toEqual([1, 30, null]);
  const over = { ...hand, won: 0, split: { ...hand, won: 20 } } as Seat;
  expect([currentHand(over), wonBy(over)]).toEqual([-1, 20]);
});
