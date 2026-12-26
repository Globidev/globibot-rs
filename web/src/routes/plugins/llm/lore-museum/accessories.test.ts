import { expect, it } from 'vitest';
import { ACCESSORIES, isWorn, toggleAccessory } from './accessories';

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
