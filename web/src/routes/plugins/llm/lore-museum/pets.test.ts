import { expect, it } from 'vitest';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { createRounds, PETS, pigeonAt, squawk } from './pets';
import { createWalker } from './way';

it('never lets the pigeon out of his square metre', () => {
  for (let seconds = 0; seconds < 2000; seconds += 0.3) {
    const { x, z } = pigeonAt(1.8e9 + seconds);
    expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(0.17);
  }
});

it('lets the dog and the cat roam without bumping into anything', () => {
  for (const { at, roundSeconds } of Object.values(createRounds())) {
    const rests = new Set<string | null>();
    let before = at(0);
    for (let seconds = 0; seconds < 2 * roundSeconds; seconds += 0.1) {
      const { x, z, rest } = at(seconds);
      expect([x, z, isFurnitureAt(x, z)]).toEqual([x, z, false]);
      expect(canStandOnFloors([], x, z)).toBe(true);
      expect(Math.hypot(x - before.x, z - before.z)).toBeLessThan(0.3);
      rests.add(rest);
      before = { ...before, x, z };
    }
    expect(rests).toEqual(new Set(['asleep', 'sitting', null]));
  }
});

it('walks the dog to anyone and back home', () => {
  const [{ home }, , { home: patch }] = PETS;
  for (const { x, z } of [home, patch]) {
    expect(canStandOnFloors([], x, z) && !isFurnitureAt(x, z, 0.28)).toBe(true);
  }
  const walker = createWalker(4.5);
  let at: { x: number; z: number } = home;
  for (const goal of [patch, home]) {
    for (let i = 0; i < 400; i++) {
      at = walker.walk(0.05, at, goal);
      expect(isFurnitureAt(at.x, at.z)).toBe(false);
    }
    expect(Math.hypot(at.x - goal.x, at.z - goal.z)).toBeLessThan(0.6);
  }
});

it('repeats what people say, louder', () => {
  expect(squawk('hello')).toBe('HELLO! SQUAWK!');
  expect(squawk('a'.repeat(200)).length).toBeLessThan(80);
});
