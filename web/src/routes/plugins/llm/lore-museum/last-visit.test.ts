import { expect, test } from 'vitest';
import { isLongAgo } from './last-visit';

test('only a long absence starts in the bedroom', () => {
  const now = Date.UTC(2026, 11, 28, 12);
  const minutesAgo = (minutes: number) => String(now - minutes * 60_000);
  expect(isLongAgo(minutesAgo(1), now)).toBe(false);
  expect(isLongAgo(minutesAgo(29), now)).toBe(false);
  expect(isLongAgo(minutesAgo(31), now)).toBe(true);
  expect(isLongAgo(null, now)).toBe(true);
  expect(isLongAgo('?', now)).toBe(true);
});
