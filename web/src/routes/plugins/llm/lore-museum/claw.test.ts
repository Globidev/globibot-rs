import { expect, it } from 'vitest';
import { clawAt, plushiesOf, today, triesLeft, underClaw } from './claw';

it('has other plushies every day, the same for everyone', () => {
  const doors = Array.from({ length: 12 }, (_, i) => ({
    userId: `${i}`,
    emojis: ['🐈', '🍕', '🐈', `${i}`]
  }));
  const plushies = plushiesOf(doors, 100);
  expect(plushies).toHaveLength(16);
  expect(new Set(plushies.map((p) => p.emoji + p.from)).size).toBe(16);
  expect(plushiesOf(doors.toReversed(), 100)).toEqual(plushies);
  expect(plushiesOf(doors, 101)).not.toEqual(plushies);
});

it('only catches what is under the claw', () => {
  expect(underClaw(0.4, -0.27, 16)?.accuracy).toBeGreaterThan(0.6);
  expect(underClaw(-0.4, 0.3, 16)).toBeNull();
  expect(underClaw(0.4, -0.27, 0)).toBeNull();
});

it('goes down where it was sent, then to the chute', () => {
  const [from, drop] = [
    { x: 0.1, z: 0 },
    { x: 0.2, z: -0.1 }
  ];
  expect(clawAt(0, from, drop)).toMatchObject({ x: 0.1, closed: 0 });
  const bottom = clawAt(1.85, from, drop);
  expect(bottom).toMatchObject({ x: 0.2, z: -0.1, closed: 1 });
  expect(bottom.y).toBeLessThan(clawAt(3, from, drop).y);
  expect(clawAt(5, from, drop)).toMatchObject({ x: -0.38, z: 0.3, closed: 0 });
});

it('gives new tries every day', () => {
  const players = {
    a: { day: today(), tries: 2, plushies: [] },
    b: { day: today() - 1, tries: 3, plushies: [] }
  };
  expect(['a', 'b', 'c'].map((userId) => triesLeft(players, userId))).toEqual([1, 3, 3]);
});
