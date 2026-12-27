import * as THREE from 'three';
import { box } from './furniture';

const GOLD = 0xe0b03c;
const BLACK = 0x16161a;

/** Where accessories are attached. Characters look towards -z */
type Parts = {
  // Its center is the center of the head, `HEAD_SIZE` wide
  head: THREE.Object3D;
  // From the ground, up to the shoulders
  body: THREE.Object3D;
  // From the shoulder down
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
};

type Accessory = {
  name: string;
  // Only one of them at a time
  place: 'eyes' | 'hat' | 'ears' | 'mouth' | 'neck' | 'wrist' | 'back' | 'hand' | 'other hand';
  on: keyof Parts;
  build: () => THREE.Object3D[];
};

/** What the pub has on tap. Held like accessories */
export const DRINKS = [
  { name: 'Pint', color: 0xe0a020, foam: 0xfff7e6, isStrong: true },
  { name: 'Stout', color: 0x24140e, foam: 0xe8d3ae, isStrong: true },
  { name: 'Cider', color: 0xc8551f, foam: 0xf7d9a8, isStrong: true },
  { name: 'Tea', color: 0x9a5a2c, foam: 0xb9784a, isStrong: false }
];

/** Sent as bits, by index: add new ones at the end */
export const ACCESSORIES: Accessory[] = [
  {
    name: 'Glasses',
    place: 'eyes',
    on: 'head',
    build: () => [
      ...[-0.1, 0.1].map((x) =>
        mesh(new THREE.TorusGeometry(0.075, 0.013, 6, 20), BLACK, [x, 0.05, -0.24])
      ),
      box([0.05, 0.02, 0.02], [0, 0.06, -0.24], BLACK),
      ...temples()
    ]
  },
  {
    name: 'Sunglasses',
    place: 'eyes',
    on: 'head',
    build: () => [
      ...[-0.105, 0.105].map((x) => box([0.18, 0.11, 0.03], [x, 0.045, -0.24], BLACK)),
      box([0.42, 0.03, 0.03], [0, 0.09, -0.24], BLACK),
      ...temples()
    ]
  },
  {
    name: 'Top hat',
    place: 'hat',
    on: 'head',
    build: () => [
      mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.025, 28), BLACK, [0, 0.235, 0]),
      mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.3, 28), BLACK, [0, 0.39, 0]),
      mesh(new THREE.CylinderGeometry(0.187, 0.184, 0.05, 28), 0x9f1d2d, [0, 0.275, 0])
    ]
  },
  {
    name: 'Party hat',
    place: 'hat',
    on: 'head',
    build: () => [
      mesh(new THREE.ConeGeometry(0.16, 0.32, 24), 0xe0488b, [0, 0.38, 0]),
      mesh(new THREE.SphereGeometry(0.045, 12, 8), 0xfde047, [0, 0.55, 0])
    ]
  },
  {
    name: 'Crown',
    place: 'hat',
    on: 'head',
    build: () => [
      mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.1, 24), GOLD, [0, 0.27, 0]),
      ...Array.from({ length: 6 }, (_, i) => {
        const angle = (i * Math.PI) / 3;
        const position = [Math.sin(angle) * 0.165, 0.37, Math.cos(angle) * 0.165] as const;
        return mesh(new THREE.ConeGeometry(0.045, 0.12, 8), GOLD, [...position]);
      })
    ]
  },
  {
    name: 'Headphones',
    place: 'ears',
    on: 'head',
    build: () => [
      box([0.5, 0.03, 0.06], [0, 0.235, 0], BLACK),
      ...[-0.235, 0.235].map((x) => box([0.03, 0.24, 0.06], [x, 0.115, 0], BLACK)),
      ...[-0.25, 0.25].map((x) => {
        const cup = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 20), 0xdc2626, [x, 0, 0]);
        cup.rotation.z = Math.PI / 2;
        return cup;
      })
    ]
  },
  {
    name: 'Moustache',
    place: 'mouth',
    on: 'head',
    build: () =>
      [-1, 1].map((side) => {
        const half = box([0.13, 0.045, 0.03], [side * 0.06, -0.085, -0.235], 0x2b1a10);
        half.rotation.z = -side * 0.3;
        return half;
      })
  },
  {
    name: 'Bow tie',
    place: 'neck',
    on: 'body',
    build: () => [
      ...[-1, 1].map((side) => {
        const wing = mesh(new THREE.ConeGeometry(0.055, 0.1, 4), 0xb91c1c, [
          side * 0.05,
          1.31,
          -0.145
        ]);
        // Their tips meet in the middle
        wing.rotation.z = (side * Math.PI) / 2;
        return wing;
      }),
      box([0.035, 0.045, 0.05], [0, 1.31, -0.15], 0x7f1d1d)
    ]
  },
  {
    name: 'Watch',
    place: 'wrist',
    on: 'leftArm',
    build: () => [
      box([0.145, 0.05, 0.175], [0, -0.46, 0], BLACK),
      box([0.02, 0.085, 0.085], [-0.08, -0.46, 0], GOLD),
      box([0.01, 0.06, 0.06], [-0.091, -0.46, 0], 0xf5f5f4)
    ]
  },
  {
    name: 'Cape',
    place: 'back',
    on: 'body',
    build: () => {
      const cape = box([0.5, 0.95, 0.03], [0, 0.84, 0.2], 0x991b1b);
      cape.rotation.x = -0.12;
      return [cape];
    }
  },
  {
    name: 'Doner',
    place: 'hand',
    on: 'rightArm',
    build: () => {
      const doner = buildDoner();
      doner.position.set(0, -0.56, 0);
      // Upright in a raised arm
      doner.rotation.x = -HOLDING_ANGLE;
      return [doner];
    }
  },
  {
    name: 'Second doner',
    place: 'other hand',
    on: 'leftArm',
    build: () => {
      const doner = buildDoner();
      doner.position.set(0, -0.56, 0);
      doner.rotation.x = -HOLDING_ANGLE;
      return [doner];
    }
  },
  ...DRINKS.map(
    ({ name }, i): Accessory => ({
      name,
      place: 'hand',
      on: 'rightArm',
      build: () => {
        const { glass } = buildDrink(i);
        glass.position.set(0, -0.56, 0);
        glass.rotation.x = -HOLDING_ANGLE;
        return [glass];
      }
    })
  )
];

/** From the bossman's shop, or the menu */
export const DONER = ACCESSORIES.findIndex(({ name }) => name === 'Doner');
/** For who ordered two */
export const SECOND_DONER = ACCESSORIES.findIndex(({ name }) => name === 'Second doner');
/** Only from the pub, not in the menu */
export const FIRST_DRINK = ACCESSORIES.findIndex(({ name }) => name === DRINKS[0].name);
/** By index in `DRINKS` */
export function heldDrink(worn: number): number | null {
  const drink = DRINKS.findIndex((_, i) => isWorn(worn, FIRST_DRINK + i));
  return drink < 0 ? null : drink;
}
/** Of the arm that holds something up */
export const HOLDING_ANGLE = 1.15;

/** Held from around its middle */
export function buildDoner(): THREE.Group {
  const doner = new THREE.Group();
  const filling = [0x7a3f1d, 0x5f9e3a, 0x8f4a22, 0xc93a2b, 0x5f9e3a, 0x7a3f1d, 0xf2ead8].map(
    (color, i) => {
      const angle = i * 2.4;
      const piece = box(
        [0.05, 0.05, 0.03],
        [Math.cos(angle) * 0.032, 0.2 + (i % 3) * 0.012, Math.sin(angle) * 0.032],
        color
      );
      piece.rotation.set(angle, angle * 2, 0.4);
      return piece;
    }
  );
  doner.add(
    mesh(new THREE.CylinderGeometry(0.068, 0.045, 0.22, 14), 0xf5f5f4, [0, 0.02, 0]),
    mesh(new THREE.CylinderGeometry(0.069, 0.066, 0.03, 14), 0xdc2626, [0, 0.07, 0]),
    mesh(new THREE.CylinderGeometry(0.074, 0.062, 0.1, 14), 0xd9a860, [0, 0.15, 0]),
    ...filling
  );
  return doner;
}

/** Held from around its middle. `fill` goes from 0 to 1 */
export function buildDrink(drink: number) {
  const { color, foam } = DRINKS[drink];
  const glass = new THREE.Group();
  const HEIGHT = 0.22;
  const content = new THREE.Group();
  content.position.y = -HEIGHT / 2 + 0.015;
  content.add(
    mesh(new THREE.CylinderGeometry(0.06, 0.05, HEIGHT * 0.8, 16), color, [0, HEIGHT * 0.4, 0]),
    mesh(new THREE.CylinderGeometry(0.063, 0.06, HEIGHT * 0.13, 16), foam, [0, HEIGHT * 0.86, 0])
  );
  const side = mesh(
    new THREE.CylinderGeometry(0.07, 0.056, HEIGHT, 16, 1, true),
    0xdfe7ee,
    [0, 0, 0]
  );
  side.material.transparent = true;
  side.material.opacity = 0.28;
  side.material.side = THREE.DoubleSide;
  side.material.depthWrite = false;
  const handle = mesh(
    new THREE.TorusGeometry(0.05, 0.011, 6, 14, Math.PI),
    0xdfe7ee,
    [0.062, 0, 0]
  );
  handle.rotation.z = -Math.PI / 2;
  glass.add(
    content,
    side,
    handle,
    mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.015, 16), 0xdfe7ee, [0, -HEIGHT / 2, 0])
  );
  return {
    glass,
    fill(level: number) {
      content.visible = level > 0;
      content.scale.y = Math.max(level, 0.01);
    }
  };
}

export const isWorn = (worn: number, index: number) => (worn & (1 << index)) !== 0;

/** Puts one on, taking off what's in the same place, or takes it off */
export function toggleAccessory(worn: number, index: number): number {
  if (isWorn(worn, index)) return worn & ~(1 << index);
  return (
    ACCESSORIES.reduce(
      (kept, { place }, i) => (place === ACCESSORIES[index].place ? kept & ~(1 << i) : kept),
      worn | 0
    ) |
    (1 << index)
  );
}

export const wearsHat = (worn: number) =>
  ACCESSORIES.some(({ place }, i) => place === 'hat' && isWorn(worn, i));

/** Attaches them, and returns them by what they hang on */
export function putOn(worn: number, parts: Parts): THREE.Group[] {
  return ACCESSORIES.flatMap(({ on, build }, i) => {
    if (!isWorn(worn, i)) return [];
    const accessory = new THREE.Group();
    accessory.add(...build());
    parts[on].add(accessory);
    return [accessory];
  });
}

/** From the glasses to the ears */
function temples(): THREE.Mesh[] {
  return [-0.228, 0.228].map((x) => box([0.012, 0.02, 0.24], [x, 0.07, -0.12], BLACK));
}

export function mesh(
  geometry: THREE.BufferGeometry,
  color: number,
  position: [number, number, number]
) {
  const result = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  );
  result.position.set(...position);
  return result;
}
