import { expect, test } from 'vitest';
import { ARRIVAL, HOUSE_ZONES } from './house';
import { HOUSE_AREAS_ON_MAP, isInArea, PLACES, zonesOf } from './map-areas';

test('every place of the ground floor is in exactly one area of the map', () => {
  for (const zone of [...HOUSE_ZONES, ARRIVAL])
    expect(HOUSE_AREAS_ON_MAP.filter((area) => isInArea(area, zone))).toHaveLength(1);
  for (const area of HOUSE_AREAS_ON_MAP) expect(zonesOf(area)).not.toHaveLength(0);
});

test('every place of the ground floor can be searched, once', () => {
  const names = PLACES.filter(({ floor }) => floor === 'house').map(({ name }) => name);
  expect(new Set(names).size).toBe(names.length);
  for (const { name } of HOUSE_ZONES) expect(names).toContain(name);
});
