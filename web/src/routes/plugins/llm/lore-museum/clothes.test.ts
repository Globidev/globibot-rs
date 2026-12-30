import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { ACCESSORIES } from './accessories';
import { buildBed, buildRug, buildThing } from './bedroom-furniture';
import { BED, BEDROOM, CHOICES, MATTRESS_HEIGHTS } from './bedrooms';
import { createCharacter, colorsOf } from './character';
import { buildClothes, heelHeight, paintIn } from './clothes';
import { drawFace, FACE_PARTS, CALM } from './faces';
import { DRESSES, SKIRTS } from './dresses';
import { mergeBoxes } from './furniture';
import {
  OUTFIT_CHOICES,
  outfitName,
  PLAIN_OUTFIT,
  withChoice,
  type Outfit,
  type OutfitKey
} from './outfits';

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
  const plain = {
    bare: JSON.stringify(shapeOf()),
    faced: JSON.stringify(shapeOf(wearing(['face', 'A face of your own'])))
  };
  // Changed by something else than shapes: colors, the phone, a picture
  const flat = ['skin', 'hair', 'print', 'phoneCase', 'face', ...Object.keys(FACE_PARTS)];
  for (const { key, options } of OUTFIT_CHOICES) {
    if (flat.includes(key) || key.endsWith('Color')) continue;
    for (const [option, { name }] of options.entries()) {
      if (option === 0 || HAS_EMBLEM.includes(name)) continue;
      // Tights are for bare legs
      const base =
        key === 'tights'
          ? wearing(['trousers', 'Shorts'])
          : key === 'nose'
            ? wearing(['face', 'A face of your own'])
            : PLAIN_OUTFIT;
      const outfit = withChoice(base, key, option);
      const isSame = JSON.stringify(shapeOf(outfit)) === plain[key === 'nose' ? 'faced' : 'bare'];
      expect([name, isSame]).toEqual([name, false]);
    }
  }
});

it('has a drawing of its own for each part of a face, calm or not', () => {
  const drawn = (outfit: Outfit, expression = CALM) => {
    const calls: unknown[] = [];
    const context = {
      fillStyle: '',
      setTransform: () => {},
      clearRect: () => {},
      fillRect(...at: number[]) {
        // Within the face
        expect(Math.min(...at)).toBeGreaterThanOrEqual(0);
        expect(Math.max(at[0] + at[2], at[1] + at[3])).toBeLessThanOrEqual(128);
        calls.push([this.fillStyle, ...at]);
      }
    };
    drawFace(context as unknown as CanvasRenderingContext2D, outfit, own, expression);
    return JSON.stringify(calls);
  };
  for (const [key, parts] of Object.entries(FACE_PARTS)) {
    const names = optionsOf(key as OutfitKey).map(({ name }) => name);
    expect(Object.keys(parts).sort()).toEqual([...names].sort());
    const faces = names.map((name) => drawn(wearing([key as OutfitKey, name])));
    expect(new Set(faces).size).toBe(names.length);
  }
  const talking = { areEyesClosed: true, isMouthOpen: true };
  expect(drawn(PLAIN_OUTFIT, talking)).not.toBe(drawn(PLAIN_OUTFIT));
  // The plugin refuses more
  expect(OUTFIT_CHOICES.length).toBeLessThanOrEqual(32);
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

/** Enough of a page for their name */
function stubPage() {
  const context = new Proxy({}, { get: () => () => ({ width: 10 }), set: () => true });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
}

it('dresses someone who walks, sits, rides and lies down, and undresses them', () => {
  stubPage();
  const avatar = new THREE.Texture();
  const { group, parts, dress, wear, ride, update, seeAsOurs, speak } = createCharacter(
    '123456789',
    'Alice',
    avatar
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
    ['earrings', 'Gold hoops'],
    ['face', 'A face of your own'],
    ['nose', 'Clown']
  );
  dress(outfit, null);
  expect(count()).toBeGreaterThan(plain);
  // Drawn again when it changes, not each time
  const face = parts.head.children[1] as THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshStandardMaterial
  >;
  const drawings = () => face.material.map!.version;
  const calm = drawings();
  update(0.1, still);
  expect(drawings()).toBe(calm);
  speak(true);
  update(0.1, still);
  update(0.1, still);
  expect(drawings()).toBe(calm + 1);
  speak(false);
  update(0.1, still);
  update(0.1, { ...still, rest: 'tucked_in' });
  expect(drawings()).toBe(calm + 3);
  update(0.1, still);
  const [hairTop, hairSides, locks] = parts.head.children.slice(2);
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
  expect(locks.rotation.x).toBeCloseTo(-0.8 * parts.head.rotation.x);
  seeAsOurs(true);
  expect(skirt.rotation.x).toBeLessThan(1.5);
  seeAsOurs(false);
  update(0.1, { ...still, rest: 'tucked_in' });
  expect(skirt.scale.z).toBeLessThan(0.6);
  update(0.1, still);
  expect(skirt.scale.z).toBe(1);
  wear(0);
  dress({ ...PLAIN_OUTFIT }, null);
  expect(face.material.map).toBe(avatar);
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

it('keeps hair out of the back of the couch and of the picture on it, wherever they look', () => {
  stubPage();
  // From who sits there: up to where the back of the couch goes, and how high. Same for the picture
  const [couchBack, couchTop, pictureTop] = [0.41, 0.975, 1.34];
  const at = new THREE.Vector3();
  for (const { name } of optionsOf('hairstyle')) {
    const { group, dress, watch, update } = createCharacter('123', 'Alice', new THREE.Texture());
    dress(wearing(['hairstyle', name]), null);
    const [badge] = group.children[0].children.filter(
      (part) => part instanceof THREE.Mesh && part.geometry instanceof THREE.CircleGeometry
    );
    for (const gaze of [-1, -0.5, 0.5, 1])
      for (const pitch of [0.5, 0, -1])
        for (const isAsleep of [false, true]) {
          watch({ gaze, cheer: 0, room: { left: -1, right: 1, top: 3 } });
          const still = { speed: 0, isWriting: false, isCrouching: false, isSitting: true };
          for (let i = 0; i < 8; i++) update(0.5, { ...still, pitch, isAsleep, point: null });
          group.updateMatrixWorld(true);
          let [low, any] = [0, 0];
          group.traverseVisible((part) => {
            if (!(part instanceof THREE.Mesh) || part === badge) return;
            const { position } = part.geometry.attributes;
            for (let i = 0; i < position.count; i++) {
              at.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
              if (at.y < pictureTop) any = Math.max(any, at.z);
              if (at.y < couchTop) low = Math.max(low, at.z);
            }
          });
          expect([name, low < couchBack, any < badge.position.z]).toEqual([name, true, true]);
        }
  }
});
