import { expect, it } from 'vitest';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { inFrontOf } from './bedrooms';
import { HOUSE_ZONES, PIZZERIA, PIZZERIA_SPOT } from './house';
import { isAtPizzeria } from './pizzeria';

it('has room in front of its counter, but not behind', () => {
  const zone = HOUSE_ZONES.find(({ name }) => name === 'Pizzeria')!;
  const inFront = inFrontOf(PIZZERIA_SPOT, 0, PIZZERIA.depth + 0.5);
  for (const { x, z } of [zone, inFront]) {
    expect(isAtPizzeria({ x, z })).toBe(true);
    expect(canStandOnFloors([], x, z) && !isFurnitureAt(x, z)).toBe(true);
  }
  const behind = inFrontOf(PIZZERIA_SPOT, 0, 1);
  expect(isFurnitureAt(behind.x, behind.z)).toBe(true);
});
