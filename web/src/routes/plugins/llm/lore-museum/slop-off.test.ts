import { expect, it } from 'vitest';
import { cardsFor, SLOP_BOARD, slopSign, spotOnBoard } from './slop-board';
import { ceremonySeconds, type SlopOff } from './slop-live.svelte';
import { checkInOf, isSlopOff, isVoteOpen, SLOP_STEPS, shiftTo, slopStep } from './slop-off';

const [ELEMENT, , , , , , VOTE, WINNER] = SLOP_STEPS.map(({ at }) => at);
const slop = (winner: SlopOff['winner'] = null): SlopOff => ({
  entries: [
    {
      member: { user_id: '1', username: 'Alice', avatar_url: null },
      posts: [],
      thrown: [0, 0],
      is_hidden: false,
      votes: null
    }
  ],
  votes: 1,
  own_vote: null,
  winner,
  is_admin: false
});

it('goes from a step to the next one', () => {
  expect(new Date(ELEMENT * 1000).toISOString()).toBe('2027-01-02T18:00:00.000Z');
  expect(SLOP_STEPS.every(({ at }, i) => i === 0 || at > SLOP_STEPS[i - 1].at)).toBe(true);
  // All of it with its decor
  expect(SLOP_STEPS.every(({ at }) => isSlopOff(at * 1000))).toBe(true);
  expect([ELEMENT - 1, ELEMENT, WINNER].map(slopStep)).toEqual([-1, 0, 7]);
  expect([VOTE - 1, VOTE, WINNER - 1, WINNER].map(isVoteOpen)).toEqual([false, true, true, false]);
  const minutes = [-5, 58, 80, 125, 170, 185, 230].map((after) => checkInOf(ELEMENT + after * 60));
  expect(minutes).toEqual([
    'Warm-up',
    'Check-in 1',
    'Check-in 1',
    'Check-in 2',
    'Final check-in',
    'Final check-in',
    'The game'
  ]);
});

it('shows any time of the evening', () => {
  const now = 1_700_000_000_000;
  expect(now + shiftTo('19:00', now)).toBe(ELEMENT * 1000);
  expect(now + shiftTo('00:15', now)).toBe(WINNER * 1000);
  expect([shiftTo('', now), shiftTo('soon', now)]).toEqual([0, 0]);
});

it('says what comes next on the marquee', () => {
  expect(slopSign(null, ELEMENT - 90)[1]).toBe('THE KEY ELEMENT IN 1:30');
  expect(slopSign(slop(), VOTE + 60)).toEqual([
    '★ SLOP-OFF: VOTE NOW ★',
    'CLOSES IN 59:00',
    '1 VOTE SO FAR'
  ]);
  expect(slopSign(slop(), WINNER)[1]).toBe('AND THE WINNER IS…');
  const over = slop({ user_id: '1', at: WINNER + 60 });
  expect(slopSign(over, WINNER + 90)[1]).toBe('ALICE');
  const seconds = [59, 61, 400].map((after) => ceremonySeconds(over, WINNER + after));
  expect(seconds).toEqual([0, 1, null]);
});

it('has a place for every game, apart from the others', () => {
  for (let count = 1; count <= 15; count++) {
    const cards = cardsFor(count);
    expect(cards).toHaveLength(count);
    for (const [i, a] of cards.entries()) {
      expect(a.x >= 0 && a.x + a.width <= 2520 && a.y >= 0 && a.y + a.height <= 1032).toBe(true);
      expect(Math.min(a.width, a.height)).toBeGreaterThan(200);
      for (const b of cards.slice(i + 1)) {
        const isApart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y;
        expect(isApart).toBe(true);
      }
    }
  }
  expect(cardsFor(0)).toEqual([]);
});

it('knows where on the board someone looks', () => {
  const { x, y, z, width } = SLOP_BOARD;
  const eyes = { x: x + 5, y: 1.6, z };
  const towards = (at: { y: number; z: number }) => ({ x: -5, y: at.y - 1.6, z: at.z - z });
  const middle = spotOnBoard(eyes, towards({ y, z }))!;
  expect([middle.x, middle.y].map(Math.round)).toEqual([1260, 516]);
  // North is on the right
  expect(spotOnBoard(eyes, towards({ y, z: z - width / 2 + 0.1 }))!.x).toBeGreaterThan(2400);
  expect(spotOnBoard(eyes, towards({ y, z: z - width }))).toBeNull();
  expect(spotOnBoard(eyes, { x: 1, y: 0, z: 0 })).toBeNull();
  expect(spotOnBoard({ ...eyes, x: x + 12 }, { x: -1, y: 0.1, z: 0 })).toBeNull();
});
