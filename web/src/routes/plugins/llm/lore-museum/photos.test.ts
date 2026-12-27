import { expect, it } from 'vitest';
import { layoutCity } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { TRIPODS } from './house';
import { closestTripod, freePlaceInPhoto, placesInPhoto } from './photos';

it('has room for people in front of the cameras, who look at them', () => {
  const { streets } = layoutCity([]);
  TRIPODS.forEach((tripod, i) => {
    for (const { x, z, yaw } of placesInPhoto(i)) {
      expect(canStandOnFloors(streets, x, z) && !isFurnitureAt(x, z)).toBe(true);
      // Straight ahead, or almost: from the sides they look past it
      const [dx, dz] = [tripod.x - x, tripod.z - z];
      const ahead = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz);
      expect(ahead).toBeGreaterThan(0.85);
    }
    expect(closestTripod(tripod)).toBe(i);
  });
  expect(closestTripod({ x: 0, z: 10.4 })).toBeNull();
});

it('gives everyone their own place, until there are none left', () => {
  const places = placesInPhoto(0);
  const [last, ...taken] = places;
  expect(freePlaceInPhoto(0, taken)).toEqual(last);
  expect(places).toContainEqual(freePlaceInPhoto(0, places));
});
