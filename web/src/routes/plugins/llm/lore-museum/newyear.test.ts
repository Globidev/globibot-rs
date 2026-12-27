import { expect, it } from 'vitest';
import { clockText, isCelebrating, isNewYearSoon, newYearAt, previewShift } from './newyear';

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
