import { expect, it } from 'vitest';
import { ACCESSORIES, isWorn, toggleAccessory } from './accessories';
import { CHOICES, MATTRESS_HEIGHTS, THING_SPOTS } from './bedrooms';
import { CAPSULES } from './capsules';
import { OUTFIT_CHOICES, outfitName, PLAIN_OUTFIT, withChoice } from './outfits';
import {
  accessoryGood,
  bedroomGood,
  COUNTERS,
  FREE_CASES,
  GOODS,
  lockOf,
  outfitGood,
  tryOn,
  withFee
} from './shop';

const good = (key: string) => GOODS.find((sold) => sold.key === key)!;

it('sells what it says, as the plugin knows it by index', () => {
  for (const { name, counter, unlocks } of GOODS) {
    expect(COUNTERS).toContain(counter);
    if ('accessory' in unlocks) expect(ACCESSORIES[unlocks.accessory].name).toBe(name);
    else if ('outfit' in unlocks) {
      const { options } = OUTFIT_CHOICES.find(({ key }) => key === unlocks.outfit)!;
      expect(options[unlocks.option].name).toBe(name);
    } else {
      const keys = unlocks.bedroom === 'window' ? Object.keys(THING_SPOTS) : [unlocks.bedroom];
      for (const wanted of keys) {
        const { options } = CHOICES.find(({ key }) => key === wanted)!;
        expect(options[unlocks.option].name).toBe(name);
      }
    }
  }
  expect(MATTRESS_HEIGHTS).toHaveLength(CHOICES.find(({ key }) => key === 'bed')!.options.length);
  // The plugin knows it by that index
  expect(OUTFIT_CHOICES[11].key).toBe('phoneCase');
  expect(OUTFIT_CHOICES.map(({ key }) => key).slice(12)).toEqual([
    'hairstyle',
    'dress',
    'dressColor',
    'inHair',
    'inHairColor',
    'earrings',
    'necklace',
    'bag',
    'bagColor',
    'tights',
    'face',
    'brows',
    'eyes',
    'eyeColor',
    'nose',
    'mouth',
    'beard',
    'faceDetail'
  ]);
  // The plugin has as many
  expect(CAPSULES).toHaveLength(12);
});

it('locks what is sold until we own it, and hides what the plugin does not sell', () => {
  const mall = { prices: { kimono: 500, kotatsu: 400 } };
  const kimono = outfitGood('shirt', 6);
  expect(kimono).toBe(good('kimono'));
  expect(lockOf(kimono, mall, { owned: [] })).toEqual({ price: 500 });
  expect(lockOf(kimono, mall, null)).toEqual({ price: 500 });
  expect(lockOf(kimono, mall, { owned: ['kimono'] })).toBe('open');
  expect(lockOf(kimono, null, null)).toBe('hidden');
  expect(lockOf(accessoryGood(22), mall, { owned: [] })).toBe('hidden');
  // Without a price, but someone has it
  expect(lockOf(good('case_secret'), mall, { owned: [] })).toBe('hidden');
  expect(lockOf(good('case_secret'), mall, { owned: ['case_secret'] })).toBe('open');
  // Everything else is as free as before
  expect(lockOf(outfitGood('shirt', 1), null, null)).toBe('open');
  expect(lockOf(accessoryGood(0), null, null)).toBe('open');
  // Against any wall, but only what's sold
  for (const key of ['window', 'middle', 'entrance', 'bedside'] as const) {
    expect(bedroomGood(key, 15)).toBe(good('kotatsu'));
    expect(bedroomGood(key, 5)).toBeUndefined();
  }
  expect(bedroomGood('bed', 5)).toBe(good('futon'));
  // Everyone has a black phone, and a few other cases for free
  expect(outfitName(PLAIN_OUTFIT, 'phoneCase')).toBe('Black');
  expect(FREE_CASES.map(({ name }) => name)).toEqual(['Black', 'White', 'Blue', 'Red', 'Pink']);
  const [, white] = FREE_CASES;
  const { outfit } = tryOn(white, { outfit: PLAIN_OUTFIT, accessories: 0 });
  expect(outfitName(outfit, 'phoneCase')).toBe('White');
});

it('tries things on without changing what we wear', () => {
  const suited = withChoice(PLAIN_OUTFIT, 'jacket', 10);
  const worn = { outfit: suited, accessories: toggleAccessory(0, 21) };
  const before = JSON.stringify(worn);

  const inHalo = tryOn(good('halo'), worn);
  expect(isWorn(inHalo.accessories, 27)).toBe(true);
  // Instead of the Santa hat
  expect(isWorn(inHalo.accessories, 21)).toBe(false);
  expect(tryOn(good('halo'), inHalo)).toEqual(inHalo);
  expect(inHalo.outfit).toBe(suited);

  // Not under a jacket, nor under a space suit
  const inKimono = tryOn(good('kimono'), worn);
  expect(outfitName(inKimono.outfit, 'shirt')).toBe('Kimono');
  expect(outfitName(inKimono.outfit, 'jacket')).toBe('No jacket');
  expect(outfitName(tryOn(good('hakama'), inKimono).outfit, 'shirt')).toBe('Kimono');
  expect(outfitName(tryOn(good('leather_trousers'), inKimono).outfit, 'shirt')).not.toBe('Kimono');
  expect(tryOn(good('futon'), worn)).toBe(worn);
  expect(JSON.stringify(worn)).toBe(before);
});

it('shows what was picked: without a dress over it, or a hat', () => {
  const gown = tryOn(good('evening_gown'), {
    outfit: withChoice(PLAIN_OUTFIT, 'jacket', 10),
    accessories: toggleAccessory(0, 21) | (1 << 0)
  });
  expect(outfitName(gown.outfit, 'jacket')).toBe('No jacket');
  expect(isWorn(gown.accessories, 21)).toBe(true);
  const crowned = tryOn(good('tiara'), gown);
  expect(outfitName(crowned.outfit, 'dress')).toBe('Evening gown');
  // The Santa hat comes off, not the glasses
  expect(crowned.accessories).toBe(1);
  expect(outfitName(tryOn(good('kimono'), gown).outfit, 'dress')).toBe('No dress');
  expect(outfitName(tryOn(good('tulle_skirt'), gown).outfit, 'dress')).toBe('No dress');
});

it('says what a loan costs', () => {
  expect(withFee(100)).toBe(110);
  expect(withFee(1)).toBe(2);
});
