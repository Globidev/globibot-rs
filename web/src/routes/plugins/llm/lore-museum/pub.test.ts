import { expect, it } from 'vitest';
import { DRINKS } from './accessories';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { HOUSE_ZONES } from './house';
import { createDrinking, isAtBar, isInPub, pour } from './pub';
import { findWay } from './way';

it('can be walked to from the house, up to the bar', () => {
  const pub = HOUSE_ZONES.find(({ name }) => name === 'Pub')!;
  expect(isInPub(pub)).toBe(true);
  const way = findWay({ x: 0, z: 10 }, { x: -26.5, z: 22 });
  const end = way.at(-1)!;
  expect(isAtBar(end)).toBe(true);
  expect(canStandOnFloors([], end.x, end.z) && !isFurnitureAt(end.x, end.z)).toBe(true);
  // Through the door only
  expect(canStandOnFloors([], -20, 18.5)).toBe(false);
});

it('pours something else now and then', () => {
  const lucks = Array.from({ length: 100 }, (_, i) => i / 100);
  for (const asked of DRINKS.keys()) {
    const given = lucks.map((luck) => pour(asked, luck));
    expect(given.filter((drink) => drink === asked)).toHaveLength(65);
    expect(new Set(given)).toEqual(new Set(DRINKS.keys()));
  }
});

it('empties the glass, and wears off', () => {
  const drinking = createDrinking();
  const strong = DRINKS.findIndex(({ isStrong }) => isStrong);
  const tea = DRINKS.findIndex(({ isStrong }) => !isStrong);
  drinking.fill();
  expect(Array.from({ length: 5 }, () => drinking.sip(tea))).toEqual([
    ...[false, false, false, false],
    true
  ]);
  expect(drinking.tipsiness).toBe(0);
  drinking.fill();
  drinking.sip(strong);
  expect(drinking.level).toBe(0.8);
  expect(drinking.tipsiness).toBeGreaterThan(0);
  for (let i = 0; i < 50; i++) drinking.sip(strong);
  expect(drinking.tipsiness).toBe(1);
  drinking.update(1000);
  expect(drinking.tipsiness).toBe(0);
});
