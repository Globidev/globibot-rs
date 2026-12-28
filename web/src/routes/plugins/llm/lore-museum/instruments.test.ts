import { expect, it } from 'vitest';
import {
  createRhythm,
  HIGHER_KEY,
  INSTRUMENTS,
  keysOf,
  LOWER_KEY,
  MAX_OCTAVES
} from './instruments';

it('has a key of its own for each note', () => {
  INSTRUMENTS.forEach((_, instrument) => {
    for (let octaves = -MAX_OCTAVES; octaves <= MAX_OCTAVES; octaves++) {
      const keys = keysOf(instrument, octaves);
      expect(keys.every(({ code }) => code)).toBe(true);
      const codes = [LOWER_KEY, HIGHER_KEY, ...keys.map(({ code }) => code)];
      expect(new Set(codes).size).toBe(codes.length);
      expect(new Set(keys.map(({ pitch }) => pitch)).size).toBe(keys.length);
      // What the plugin passes on
      expect(keys.every(({ pitch }) => pitch >= 0 && pitch <= 127)).toBe(true);
    }
  });
});

it('keeps the rhythm of notes that come together', () => {
  const at = createRhythm();
  // Eight notes a second, sent every 80 ms, after 30 to 70 ms on the way
  const heard = Array.from({ length: 160 }, (_, i) => {
    const played = 5000 + i * 125;
    const sent = Math.ceil(played / 80) * 80;
    return at(played, sent - 4000 + 30 + ((i * 17) % 40));
  });
  // Once the quickest note came
  const gaps = heard.slice(41).map((time, i) => time - heard[i + 40]);
  for (const gap of gaps) expect(Math.abs(gap - 125)).toBeLessThan(3);
});

it('plays late notes right away, and gets used to another clock', () => {
  const at = createRhythm();
  at(1000, 1000);
  expect(at(1100, 1900)).toBe(1900);
  // They opened the page again
  at(10, 60_000);
  expect(at(110, 60_100)).toBeLessThan(60_300);
});
