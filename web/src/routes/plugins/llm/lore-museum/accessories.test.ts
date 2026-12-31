import { expect, it } from 'vitest';
import {
  ACCESSORIES,
  DONER,
  heldSnack,
  holdSnack,
  isWorn,
  POPCORN,
  SNACKS,
  toggleAccessory
} from './accessories';

it('wears one accessory per place', () => {
  const indexOf = (name: string) => ACCESSORIES.findIndex((accessory) => accessory.name === name);
  const wear = (...names: string[]) =>
    names.reduce((worn, name) => toggleAccessory(worn, indexOf(name)), 0);
  const worn = wear('Watch', 'Top hat', 'Glasses', 'Crown');
  expect(ACCESSORIES.filter((_, i) => isWorn(worn, i)).map(({ name }) => name)).toEqual([
    'Glasses',
    'Crown',
    'Watch'
  ]);
  expect(wear('Watch', 'Crown', 'Watch', 'Crown')).toBe(0);
});

it('holds one snack at a time, also the popcorn without a bit of its own', () => {
  const glasses = toggleAccessory(0, 0);
  let worn = toggleAccessory(glasses, DONER);
  for (const snack of [...SNACKS.keys(), POPCORN, 0]) {
    worn = holdSnack(worn, snack);
    expect(heldSnack(worn)).toBe(snack);
    expect(isWorn(worn, DONER)).toBe(false);
  }
  expect(holdSnack(worn, null)).toBe(glasses);
  worn = toggleAccessory(holdSnack(glasses, POPCORN), DONER);
  expect(heldSnack(worn)).toBeNull();
  expect(isWorn(worn, DONER)).toBe(true);
});
