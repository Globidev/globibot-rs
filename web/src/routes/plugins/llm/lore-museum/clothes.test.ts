import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { ACCESSORIES } from './accessories';
import { buildBed, buildRug, buildThing } from './bedroom-furniture';
import { BED, BEDROOM, CHOICES, MATTRESS_HEIGHTS } from './bedrooms';
import { createCharacter, colorsOf } from './character';
import { buildClothes, heelHeight, paintIn } from './clothes';
import { DRESSES, SKIRTS } from './dresses';
import { mergeBoxes } from './furniture';
import { OUTFIT_CHOICES, outfitName, PLAIN_OUTFIT, withChoice, type OutfitKey } from './outfits';

const own = colorsOf('123456789');
const optionsOf = (key: OutfitKey) => OUTFIT_CHOICES.find((choice) => choice.key === key)!.options;
const wearing = (...worn: [OutfitKey, string][]) =>
  worn.reduce((outfit, [key, name]) => {
    const option = optionsOf(key).findIndex((option) => option.name === name);
    expect([name, option]).not.toEqual([name, -1]);
    return withChoice(outfit, key, option);
  }, PLAIN_OUTFIT);
// Drawn on a canvas, there's none in here
const HAS_EMBLEM = ['Happi coat', 'Sukajan'];

function partsOf(outfit = PLAIN_OUTFIT) {
  const pieces = buildClothes(outfit, own);
  for (const { clothes } of pieces) {
    const { position } = clothes.geometry.attributes;
    expect(position.count).toBeGreaterThan(0);
    expect(position.array.every(Number.isFinite)).toBe(true);
  }
  return pieces;
}
const shapeOf = (outfit = PLAIN_OUTFIT) =>
  partsOf(outfit).map(({ part, clothes }) => [
    part,
    [...clothes.geometry.attributes.position.array].map((at) => at.toFixed(3)).join()
  ]);

it('can sew everything there is, each different from the plain one', () => {
  const plain = shapeOf();
  // Changed by something else than shapes: colors, the phone, a picture
  const flat = ['skin', 'hair', 'print', 'phoneCase'];
  for (const { key, options } of OUTFIT_CHOICES) {
    if (flat.includes(key) || key.endsWith('Color')) continue;
    for (const [option, { name }] of options.entries()) {
      if (option === 0 || HAS_EMBLEM.includes(name)) continue;
      // Tights are for bare legs
      const base = key === 'tights' ? wearing(['trousers', 'Shorts']) : PLAIN_OUTFIT;
      const outfit = withChoice(base, key, option);
      const isSame = JSON.stringify(shapeOf(outfit)) === JSON.stringify(plain);
      expect([name, isSame]).toEqual([name, false]);
    }
  }
});

it('hides the shirt and the trousers under a dress, and keeps them for later', () => {
  for (const { name } of optionsOf('dress').slice(1)) {
    const dressed = wearing(['shirt', 'Kimono'], ['trousers', 'Hakama'], ['dress', name]);
    expect(shapeOf(dressed)).toEqual(shapeOf(wearing(['dress', name])));
    expect(outfitName(dressed, 'shirt')).toBe('Kimono');
    expect(DRESSES[name]).toBeDefined();
  }
  for (const name of SKIRTS)
    expect(partsOf(wearing(['trousers', name])).some(({ part }) => part === 'skirt')).toBe(true);
  expect(partsOf().some(({ part }) => part === 'skirt')).toBe(false);
  const suited = wearing(['dress', 'Evening gown'], ['jacket', 'Space suit']);
  expect(partsOf(suited).some(({ part }) => part === 'skirt')).toBe(false);
  // On bare legs only
  const tights: [OutfitKey, string] = ['tights', 'Black tights'];
  expect(paintIn(wearing(['trousers', 'Shorts'], tights), own).legs).not.toBe(own.skin);
  expect(paintIn(wearing(tights), own).legs).toBe(own.trousers);
  expect(paintIn(wearing(['trousers', 'Shorts']), own).legs).toBe(own.skin);
});

it('has room for hats and helmets over hair, for steps in skirts, and no shoes in the floor', () => {
  const boundsOf = (outfit = PLAIN_OUTFIT) =>
    partsOf(outfit).map(({ part, clothes }) => ({
      part,
      ...new THREE.Box3().setFromObject(clothes)
    }));
  for (const { name } of optionsOf('hairstyle'))
    for (const { part, min, max } of boundsOf(wearing(['hairstyle', name]))) {
      // Inside of the helmet, open in the front
      if (part !== 'head') continue;
      expect([name, max.y < 0.235, max.z < 0.285]).toEqual([name, true, true]);
      expect([name, min.x > -0.285, max.x < 0.285]).toEqual([name, true, true]);
    }
  for (const [key, options] of (['dress', 'trousers'] as const).map(
    (key) => [key, optionsOf(key)] as const
  ))
    for (const { name } of options) {
      const pieces = boundsOf(wearing([key, name])).filter(({ part }) => part === 'skirt');
      if (pieces.length === 0) continue;
      // All of it, whatever it's made of
      const whole = pieces.reduce(
        (all, piece) => all.union(new THREE.Box3(piece.min, piece.max)),
        new THREE.Box3()
      );
      const { min, max } = whole;
      // The back of a leg at the end of a step, see `SKIRT_STEPS`
      const leg = -min.y * Math.sin(0.35) + 0.105 * Math.cos(0.35);
      expect([name, max.z > leg - 0.01, -min.z > leg - 0.01]).toEqual([name, true, true]);
      expect([name, min.y >= -0.68]).toEqual([name, true]);
    }
  for (const { name } of optionsOf('shoes'))
    for (const { part, min } of boundsOf(wearing(['shoes', name])))
      if (part === 'leftLeg') expect([name, min.y > -0.69]).toEqual([name, true]);
  expect(heelHeight(PLAIN_OUTFIT)).toBe(0);
});

it('dresses someone who walks, sits, rides and lies down, and undresses them', () => {
  // Enough of a page for their name
  const context = new Proxy({}, { get: () => () => ({ width: 10 }), set: () => true });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  const { group, parts, dress, wear, ride, update, seeAsOurs } = createCharacter(
    '123456789',
    'Alice',
    new THREE.Texture()
  );
  const count = () => {
    let meshes = 0;
    group.traverse((part) => (meshes += Number(part instanceof THREE.Mesh)));
    return meshes;
  };
  const still = {
    speed: 0,
    pitch: 0,
    isWriting: false,
    isCrouching: false,
    isSitting: false,
    point: null
  };
  dress(PLAIN_OUTFIT, null);
  const plain = count();
  const outfit = wearing(
    ['hairstyle', 'Space buns'],
    ['dress', 'Evening gown'],
    ['earrings', 'Gold hoops']
  );
  dress(outfit, null);
  expect(count()).toBeGreaterThan(plain);
  const [hairTop, hairSides, tress] = parts.head.children.slice(2);
  expect([hairTop.visible, hairSides.visible]).toEqual([true, true]);
  wear(1 << ACCESSORIES.findIndex(({ name }) => name === 'Top hat'));
  expect([hairTop.visible, hairSides.visible]).toEqual([false, true]);
  wear(1 << ACCESSORIES.findIndex(({ name }) => name === 'Halo'));
  expect(hairTop.visible).toBe(true);
  ride(0, null);
  update(0.1, still);
  ride(null, null);

  const skirt = group.children[3];
  update(0.1, { ...still, isSitting: true, pitch: -0.5 });
  expect(skirt.rotation.x).toBeCloseTo(Math.PI / 2);
  expect(tress.rotation.x).toBeCloseTo(-0.8 * parts.head.rotation.x);
  seeAsOurs(true);
  expect(skirt.rotation.x).toBeLessThan(1.5);
  seeAsOurs(false);
  update(0.1, { ...still, rest: 'tucked_in' });
  expect(skirt.scale.z).toBeLessThan(0.6);
  update(0.1, still);
  expect(skirt.scale.z).toBe(1);
  wear(0);
  dress({ ...PLAIN_OUTFIT }, null);
  expect(count()).toBe(plain);
  vi.unstubAllGlobals();
});

it('can build the furniture, within its place', () => {
  const FIRST_NEW_THING = 19;
  const things = CHOICES.find(({ key }) => key === 'window')!.options;
  things.slice(FIRST_NEW_THING).forEach(({ name }, i) => {
    const { solid = [], apart = [] } = buildThing(FIRST_NEW_THING + i, 0xd96a9f);
    const merged = mergeBoxes(solid);
    const { min, max } = new THREE.Box3().setFromObject(merged);
    // Things are 2.1 m from each other, at least
    expect([name, min.x > -0.95, max.x < 0.95]).toEqual([name, true, true]);
    // The stool of the table is in front of its place, like the one of the piano
    expect([name, min.y > -0.01, max.y < 2.4, min.z > -0.02, max.z < 1.25]).toEqual([
      name,
      true,
      true,
      true,
      true
    ]);
    expect(apart.every((part) => part instanceof THREE.Mesh)).toBe(true);
  });
  MATTRESS_HEIGHTS.forEach((height, bed) => {
    const { max } = new THREE.Box3().setFromObject(mergeBoxes(buildBed(bed, 0xd96a9f)));
    expect(max.y).toBeGreaterThan(height);
    expect(max.y).toBeLessThan(BEDROOM.height - 0.5);
    expect(max.z).toBeLessThan(BED.length + 0.6);
  });
  for (const [rug] of CHOICES.find(({ key }) => key === 'rug')!.options.entries())
    if (rug > 0)
      expect(
        mergeBoxes(buildRug(rug, 0xd96a9f)).geometry.attributes.position.count
      ).toBeGreaterThan(0);
});
