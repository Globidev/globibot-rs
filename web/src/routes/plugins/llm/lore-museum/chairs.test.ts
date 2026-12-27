import { expect, it } from 'vitest';
import { bedroomAreas } from './bedrooms';
import { CHAIRS, chairAt, chairNear } from './chairs';
import { MUSEUM_Z } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';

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
    }).filter(({ x, z }) => canStandOnFloors(areas, x, z) && !isFurnitureAt(x, z));
    expect(around.some((from) => chairNear(from, []) === chair)).toBe(true);
    // As it's sent
    const sent = { x: Math.round(chair.x * 100) / 100, z: Math.round(chair.z * 100) / 100 };
    expect(chairAt(sent)).toBe(chair);
    expect(chairNear(chair, [sent])).not.toBe(chair);
  }
});
