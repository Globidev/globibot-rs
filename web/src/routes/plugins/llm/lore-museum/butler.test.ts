import { expect, it } from 'vitest';
import { bedroomAreas } from './bedrooms';
import { butlerAt, greeting, newsLines, ROUND_SECONDS } from './butler';
import { canStandOnFloors, floorAt, isFurnitureAt } from './floors';

it('walks the butler around the house and upstairs, without bumping into anything', () => {
  const floors = new Set<string | null>();
  let before = butlerAt(0);
  for (let seconds = 0; seconds <= 2 * ROUND_SECONDS; seconds += 0.1) {
    const at = butlerAt(seconds);
    // Only the elevator takes him further
    const isJump = Math.hypot(at.x - before.x, at.z - before.z) > 0.2;
    if (isJump) expect([floorAt(at), floorAt(before)]).toContain(null);
    expect([at, canStandOnFloors(bedroomAreas(12), at.x, at.z)]).toEqual([at, true]);
    expect([at, isFurnitureAt(at.x, at.z)]).toEqual([at, false]);
    floors.add(floorAt(at));
    before = at;
  }
  expect([...floors].toSorted()).toEqual(['bedrooms', 'house', null]);
});

it('knows what time it is, and what goes on', () => {
  expect(greeting('Zelda', 9, 0)).toBe('Good morning, Zelda. Do come in.');
  expect([13, 20, 2].map((hour) => greeting('Zelda', hour, 0).split(',')[0])).toEqual([
    'Good afternoon',
    'Good evening',
    'Good evening'
  ]);
  const nobody = { singer: null, asleep: null };
  const quiet = { ...nobody, channel: null, isRacing: false, film: null, event: null, plates: 0 };
  expect(newsLines(quiet)).toEqual([]);
  expect(newsLines({ ...quiet, singer: 'Zelda', isRacing: true })).toHaveLength(2);
});
