import { expect, it } from 'vitest';
import { bedroomAreas, bedroomRect, CHOICES, isAtBedroomTv } from './bedrooms';
import { bedroomChairs, CHAIRS, chairAt, chairNear } from './chairs';
import { MUSEUM_Z } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { isInPool } from './pool';

it('can sit down on every chair from next to it', () => {
  // The hub of the museum has benches
  const areas = [
    ...bedroomAreas(0),
    { left: -12, right: 12, north: MUSEUM_Z - 12, south: MUSEUM_Z + 12 }
  ];
  for (const chair of CHAIRS) {
    const around = Array.from({ length: 64 }, (_, i) => {
      const distance = 0.6 + 0.45 * (i % 2);
      const angle = (i * Math.PI) / 32;
      return { x: chair.x + distance * Math.cos(angle), z: chair.z + distance * Math.sin(angle) };
    }).filter(
      ({ x, z }) => canStandOnFloors(areas, x, z) && (!isFurnitureAt(x, z) || isInPool({ x, z }))
    );
    expect(around.some((from) => chairNear(from, []) === chair)).toBe(true);
    // As it's sent
    const sent = { x: Math.round(chair.x * 100) / 100, z: Math.round(chair.z * 100) / 100 };
    expect(chairAt(sent)).toBe(chair);
    expect(chairNear(chair, [sent])).not.toBe(chair);
  }
});

it('has seats in the bedrooms, for who has something to sit on', () => {
  const member = { user_id: '1', username: 'Alice', avatar_url: null };
  const spots = ['window', 'middle', 'entrance', 'bedside'];
  // By index in what can be there
  for (const [thing, count] of [
    [0, 0],
    [1, 4],
    // Only one TV is watched
    [4, 4],
    [7, 4],
    [9, 4],
    // A kotatsu
    [15, 8],
    // A vanity table, an armchair
    [19, 4],
    [20, 4]
  ]) {
    const choices = CHOICES.map(({ key }) => (spots.includes(key) ? thing : 0));
    for (const number of [0, 1, 6]) {
      const bedroom = { member, name: '', choices };
      const chairs = bedroomChairs({ [number]: bedroom });
      expect(chairs).toHaveLength(count);
      const { left, right, north, south } = bedroomRect(number);
      for (const { x, z, seat } of chairs) {
        expect(x > left && x < right && z > north && z < south).toBe(true);
        if (thing === 4) expect(seat).toBeGreaterThanOrEqual((10 + number) * 100);
        expect(isAtBedroomTv(number, bedroom, { x, z })).toBe(thing === 4);
      }
    }
  }
});
