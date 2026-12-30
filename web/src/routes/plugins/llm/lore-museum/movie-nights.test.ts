import { expect, it } from 'vitest';
import { ARRIVAL } from './house';
import {
  countdown,
  currentNights,
  filmOf,
  filmUrl,
  fromField,
  hasTicket,
  isAtMarquee,
  MIN_AHEAD_SECS,
  nextEvening,
  nightOnSign,
  signLines,
  toField,
  type MovieNight
} from './movie-nights';

const NOW = 1_800_000_000;
const alice = { user_id: '1', username: 'Alice', avatar_url: null };
const night = (id: number, starts_at: number): MovieNight => ({
  id,
  host: alice,
  title: `Film ${id}`,
  note: '',
  starts_at,
  tickets: [alice]
});

it('knows what the TV can play', () => {
  const links = ['https://youtu.be/dQw4w9WgXcQ', 'https://www.twitch.tv/somebody'];
  for (const link of links) expect(filmUrl(filmOf(link)!)).toBe(link);
  expect(filmOf('https://www.youtube.com/live/dQw4w9WgXcQ?si=a')).toEqual(filmOf(links[0]));
  for (const text of ['soon', 'https://twitch.tv/videos/12', 'https://youtube.com/@a/live', ''])
    expect(filmOf(text)).toBeNull();
});

it('counts down', () => {
  const left = (seconds: number) => countdown(night(1, NOW + seconds), NOW);
  expect([3 * 86_400, 90_000, 3600, 3599.5, 61, 0.4, 0, -60].map(left)).toEqual([
    'In 3 days',
    'In 25 h 00',
    'In 1 h 00',
    'In 1 h 00',
    'In 1:01',
    'In 0:01',
    'Now showing',
    'Now showing'
  ]);
});

it('shows what is on, else what is next', () => {
  const nights = [night(1, NOW - 4 * 3600), night(2, NOW - 3600), night(3, NOW + 60)];
  expect(currentNights(nights, NOW).map(({ id }) => id)).toEqual([2, 3]);
  expect(nightOnSign(nights, NOW)?.id).toBe(2);
  expect(nightOnSign(nights, NOW + 60)?.id).toBe(3);
  expect(nightOnSign(nights, NOW + 86_400)).toBe(null);
  expect(signLines(nights[2], NOW).slice(1)).toEqual(['FILM 3', 'IN 1:00  ·  1 TICKET TAKEN']);
  expect(hasTicket(nights[0], '1') && !hasTicket(nights[0], undefined)).toBe(true);
});

it('keeps the time through its field', () => {
  // In summer and in winter
  for (const at of [NOW, NOW + 180 * 86_400]) {
    expect(fromField(toField(at))).toBe(at - (at % 60));
    const evening = nextEvening(at);
    expect(evening).toBeGreaterThanOrEqual(at + MIN_AHEAD_SECS);
    expect(evening).toBeLessThan(at + 86_400 * 1.1);
    expect(toField(evening)).toMatch(/T21:00$/);
  }
});

it('is not where people arrive', () => {
  expect(isAtMarquee(ARRIVAL)).toBe(false);
  for (const z of [-1.5, 1.2, 8.5]) expect(isAtMarquee({ x: 0, z })).toBe(true);
});
