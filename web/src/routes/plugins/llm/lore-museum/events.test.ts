import { expect, it } from 'vitest';
import {
  currentEvents,
  eventOfTheDay,
  isAtEvents,
  plainText,
  whenOf,
  type DiscordEvent
} from './events';
import { isFurnitureAt } from './floors';
import { ARRIVAL, EVENT_BOARD } from './house';

const NOW = new Date(2027, 0, 10, 12).getTime() / 1000;
const [HOUR, DAY] = [3600, 86_400];
const event = (id: string, from: number, until: number | null = null): DiscordEvent => ({
  ...{ id, name: id, description: '', is_active: false, place: null, picture: null },
  ...{ interested: 0, url: '' },
  starts_at: NOW + from,
  ends_at: until === null ? null : NOW + until
});

it('has what is on first, and what has been on for days last', () => {
  const long = event('long', -8 * DAY, 6 * DAY);
  const [over, next, on] = [
    event('over', -3 * HOUR, -HOUR),
    event('next', 2 * HOUR),
    event('on', -HOUR, HOUR)
  ];
  const later = event('later', 3 * DAY);
  const events = [long, over, later, next, on];
  expect(currentEvents(events, NOW).map(({ id }) => id)).toEqual(['on', 'next', 'later', 'long']);
  expect(whenOf(on, NOW)).toBe('Now');
  expect(whenOf(long, NOW)).toMatch(/^Until .*16/);
  expect(whenOf(next, NOW)).toContain('10');
  expect(eventOfTheDay(events, NOW)).toBe('on');
  expect(eventOfTheDay([later, long], NOW)).toBeNull();
});

it('leaves out what only Discord can show', () => {
  expect(plainText('## Hi <@123>, **come** to <#5> <:yum:77>')).toBe('Hi , come to  :yum:');
});

it('has the board close to who arrives, with room to read it', () => {
  const { x, z, rotationY } = EVENT_BOARD;
  expect(Math.hypot(x - ARRIVAL.x, z - ARRIVAL.z)).toBeLessThan(10);
  const reader = { x: x + 1.75 * Math.sin(rotationY), z: z + 1.75 * Math.cos(rotationY) };
  expect(isAtEvents(reader) && !isFurnitureAt(reader.x, reader.z)).toBe(true);
  expect(isAtEvents(ARRIVAL)).toBe(false);
});
