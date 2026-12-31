import { expect, it } from 'vitest';
import { rowsOf } from './slop-prompt';
import { cardsFor, SLOP_BOARD, slopSign, spotOnBoard } from './slop-board';
import {
  awaitedRule,
  ceremonySeconds,
  gameOf,
  nextStep,
  oddsOf,
  type SlopLine,
  type SlopOff,
  type SlopPrompt,
  typedPart,
  withLine
} from './slop-live.svelte';
import {
  callsSwarm,
  checkInOf,
  isSlopOff,
  isVoteOpen,
  SLOP_STEPS,
  shiftTo,
  slopStep,
  withPreview
} from './slop-off';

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
  expect(now + shiftTo('18:59:50', now)).toBe((ELEMENT - 10) * 1000);
  expect([shiftTo('', now), shiftTo('soon', now)]).toEqual([0, 0]);
});

it('only knows the real time from half an hour before the start', () => {
  const [before, after] = [ELEMENT - 1801, ELEMENT - 1800].map((at) => at * 1000);
  expect(withPreview(5000, before)).toBe(before + 5000);
  expect(withPreview(5000, after)).toBe(after);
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

it('waits for the admin to announce what games must have', () => {
  const banana = { text: 'A banana', at: 5 };
  const told = (...rules: SlopOff['rules'] & object): SlopOff => ({ ...slop(), rules });
  // Older plugins can't
  expect(awaitedRule(slop(), ELEMENT + 5)).toBeNull();
  expect(slopSign(told(null, null), ELEMENT + 5)).toEqual([
    '★ SLOP-OFF ★',
    'THE KEY ELEMENT',
    'ANY MOMENT NOW'
  ]);
  expect(slopSign(told(null, null), ELEMENT + 1000)[1]).toMatch(/^CHECK-IN 1 IN/);
  expect(slopSign(told(banana, null), ELEMENT + 5)[2]).toBe('MUST HAVE: A BANANA');
  // Before its time
  expect(nextStep(told(banana, null), ELEMENT - 5)?.name).toBe('Check-in 1');
  expect(nextStep(told(banana, null), SLOP_STEPS[2].at)?.name).toBe('The curveball');
  expect(awaitedRule(told(banana, null), SLOP_STEPS[3].at)?.name).toBe('The curveball');
  expect(awaitedRule(told(banana, banana), SLOP_STEPS[3].at)).toBeNull();
});

it('hears who calls the swarm', () => {
  const texts = ['Swarm it!', 'just SWARM', 'swarming time', 'warm it', 'a doner please'];
  expect(texts.map(callsSwarm)).toEqual([true, true, true, false, false]);
});

it('knows where a game can be played', () => {
  const post = (...links: string[]) => ({
    ...{ id: '1', at: 1, text: '', media: [], has_file: false, link: '' },
    links
  });
  const [entry] = slop().entries;
  const old = post('https://old.example/');
  expect(gameOf(entry)).toBeNull();
  // Theirs only
  const local = post('http://localhost:3000/', 'http://127.0.0.1:8080/');
  expect(gameOf({ ...entry, posts: [local] })).toBeNull();
  const latest = post('http://localhost:5173/', 'https://www.example.com/game');
  expect(gameOf({ ...entry, posts: [old, latest, post()] })).toBe('https://www.example.com/game');
  expect(gameOf({ ...entry, posts: [old, local] })).toBe('https://old.example/');
});

it('says what a bet would pay', () => {
  const [entry] = slop().entries;
  const entries = [30, 60, 0].map((bets) => ({ ...entry, bets }));
  const odds = entries.map((one) => oddsOf({ ...slop(), entries }, one));
  expect(odds).toEqual([3, 1.5, null]);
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

it('types the answers of the terminal, and counts what is left', () => {
  const line = (id: number, answer: string | null): SlopLine => ({
    id,
    member: { user_id: '1', username: 'Alice', avatar_url: null },
    text: 'hello',
    answer
  });
  const start: SlopPrompt = { lines: [line(1, 'Hi.')], own_left: 50, left: 1000, is_open: true };
  expect(typedPart(start.lines[0], 0)).toBe('Hi.');
  const asked = withLine(start, line(2, null), 0);
  expect([asked.lines.length, asked.left]).toEqual([2, 999]);
  expect(typedPart(asked.lines[1], 0)).toBe('.');
  const answered = withLine(asked, line(2, 'A visionary idea.'), 1000);
  expect([answered.lines.length, answered.left]).toEqual([2, 999]);
  expect(typedPart(answered.lines[1], 1000)).toBe('');
  expect(typedPart(answered.lines[1], 1100)).toBe('A visio');
  expect(typedPart(answered.lines[1], 2000)).toBe('A visionary idea.');
  // The last rows are the ones that stay
  const rows = rowsOf(
    answered.lines,
    ({ answer }) => answer!,
    (text) => text.length * 24,
    3
  );
  expect(rows.map(({ text }) => text)).toEqual(['Alice> hello', 'A visionary idea.', '']);
});
