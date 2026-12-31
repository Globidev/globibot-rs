import { expect, it } from 'vitest';
import { launchOf, newestAt, PICTURE_SECONDS, PICTURES } from './fireworks';
import { dropAt } from './new-year-party';
import {
  butlerLine,
  cityNewsOf,
  clockText,
  FIREWORKS_SECONDS,
  isCelebrating,
  isNewYearSoon,
  newYearAt,
  previewShift,
  shoutOf
} from './newyear';

const at = (iso: string) => Date.parse(iso);

it('counts down to each midnight in turn', () => {
  expect(newYearAt(at('2026-12-31T10:59:59Z'))).toBeNull();
  const evening = newYearAt(at('2026-12-31T22:59:50Z'))!;
  expect(evening).toEqual({ year: 2027, next: { city: 'Paris', seconds: 10 }, latest: null });
  expect(isCelebrating(evening)).toBe(false);

  const paris = newYearAt(at('2026-12-31T23:00:00Z'))!;
  expect(paris.latest).toEqual({ city: 'Paris', seconds: 0 });
  expect(paris.next).toEqual({ city: 'London', seconds: 3600 });
  expect(isCelebrating(paris)).toBe(true);
  expect(isCelebrating(newYearAt(at('2026-12-31T23:05:00Z'))!)).toBe(false);

  // Still the same year on the other side of midnight
  const morning = newYearAt(at('2027-01-01T08:00:01Z'))!;
  expect(morning).toMatchObject({ year: 2027, next: null, latest: { city: 'Los Angeles' } });
  expect(newYearAt(at('2027-01-01T09:00:00Z'))).toBeNull();
});

it('can be seen before, and is announced', () => {
  const now = at('2026-12-27T12:00:00Z');
  expect(newYearAt(now)).toBeNull();
  expect(newYearAt(now + previewShift(now, 30))!.next).toEqual({ city: 'Paris', seconds: 30 });
  expect(isNewYearSoon(now)).toBe(true);
  expect(isNewYearSoon(at('2026-12-20T12:00:00Z'))).toBe(false);
  expect(isNewYearSoon(at('2027-01-02T12:00:00Z'))).toBe(false);
});

it('writes the time left', () => {
  expect(clockText(3 * 3600 + 7 * 60 + 8.2)).toBe('03:07:09');
  expect(clockText(59.5)).toBe('01:00');
  expect(clockText(0.1)).toBe('00:01');
});

it('drops the doner in the last minute of each city, and brings it back up for the next', () => {
  const drop = (date: string) => dropAt(newYearAt(at(date))!);
  expect(drop('2026-12-31T20:00:00Z')).toBe(0);
  expect(drop('2026-12-31T22:59:30Z')).toBeCloseTo(0.5);
  expect(drop('2026-12-31T23:00:00Z')).toBe(1);
  expect(drop('2026-12-31T23:02:29Z')).toBe(1);
  expect(drop('2026-12-31T23:02:36Z')).toBeCloseTo(0.5);
  expect(drop('2026-12-31T23:30:00Z')).toBe(0);
  expect(drop('2026-12-31T23:59:30Z')).toBeCloseTo(0.5);
  // The last one stays
  expect(drop('2027-01-01T08:30:00Z')).toBe(1);
});

it('has more fireworks at the end, all gone in time', () => {
  for (let seconds = 0; seconds < FIREWORKS_SECONDS - 4; seconds += 0.37) {
    const newest = newestAt(seconds);
    expect(launchOf(newest)).toBeLessThanOrEqual(seconds + 1e-6);
    expect(launchOf(newest + 1)).toBeGreaterThan(seconds - 1e-6);
  }
  const during = (from: number, to: number) => newestAt(to) - newestAt(from);
  expect(during(130, 140)).toBeGreaterThan(2 * during(80, 90));
  expect(launchOf(newestAt(FIREWORKS_SECONDS)) + 3.7).toBeLessThanOrEqual(FIREWORKS_SECONDS);
  expect(PICTURES.at(-1)!.at + PICTURE_SECONDS).toBeLessThanOrEqual(FIREWORKS_SECONDS);
});

it('has a voice for each midnight, another one than the city before', () => {
  const shouts = ['Paris', 'London', 'New York', 'Chicago', 'Los Angeles'].map(shoutOf);
  expect(shouts.every(Boolean)).toBe(true);
  expect(shouts.slice(1).every((shout, i) => shout !== shouts[i])).toBe(true);
});

it('always has something for the butler to say, and news of the city', () => {
  for (let now = at('2026-12-31T11:00:00Z'); now < at('2027-01-01T09:00:00Z'); now += 7000) {
    const newYear = newYearAt(now)!;
    expect(butlerLine(newYear)).toBeTruthy();
    expect(cityNewsOf(newYear)).toHaveLength(5);
  }
  expect(cityNewsOf(null)).toEqual([]);
  // Right after the finale
  expect(butlerLine(newYearAt(at('2026-12-31T23:03:00Z'))!)).toContain('/lantern');
});
