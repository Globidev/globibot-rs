import * as THREE from 'three';
import { box, canvasTexture, newCanvas } from './furniture';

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
  // From the hip down
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
};

type Accessory = {
  name: string;
  // Only one of them at a time
  place:
    | 'eyes'
    | 'hat'
    | 'ears'
    | 'mouth'
    | 'neck'
    | 'wrist'
    | 'back'
    | 'hand'
    | 'other hand'
    | 'top'
    | 'feet';
  on: keyof Parts | (keyof Parts)[];
  build: (on: keyof Parts) => THREE.Object3D[];
};

/** What the pub has on tap. Held like accessories */
export const DRINKS = [
  { name: 'Pint', color: 0xe0a020, foam: 0xfff7e6, isStrong: true },
  { name: 'Stout', color: 0x24140e, foam: 0xe8d3ae, isStrong: true },
  { name: 'Cider', color: 0xc8551f, foam: 0xf7d9a8, isStrong: true },
  { name: 'Tea', color: 0x9a5a2c, foam: 0xb9784a, isStrong: false }
];

/** From the dining table, after the drinks in `SNACKS` */
export const PIZZA = DRINKS.length;
/** What gets less with every sip or bite */
export const SNACKS = [...DRINKS, { name: 'Pizza slice', isStrong: false }];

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
  ...SNACKS.map(
    ({ name }, i): Accessory => ({
      name,
      place: 'hand',
      on: 'rightArm',
      build: () => {
        const { group } = buildSnack(i);
        group.position.set(0, -0.56, 0);
        group.rotation.x = -HOLDING_ANGLE;
        return [group];
      }
    })
  ),
  {
    name: 'Quarter-zip',
    place: 'top',
    on: ['body', 'leftArm', 'rightArm'],
    build: (part) => {
      const NAVY = 0x1e2a4a;
      if (part !== 'body') return [box([0.15, 0.5, 0.18], [0, -0.25, 0], NAVY)];
      return [
        ...shirt(NAVY),
        box([0.3, 0.09, 0.27], [0, 1.34, 0], NAVY),
        box([0.018, 0.2, 0.01], [0, 1.24, -0.128], 0xd5d9e0),
        box([0.03, 0.04, 0.02], [0, 1.14, -0.13], 0xd5d9e0)
      ];
    }
  },
  {
    name: 'Holiday shirt',
    place: 'top',
    on: ['body', 'leftArm', 'rightArm'],
    build: (part) => {
      const parts =
        part === 'body' ? shirt(0xffffff) : [box([0.16, 0.24, 0.19], [0, -0.12, 0], 0xffffff)];
      const map = flowers();
      for (const { material } of parts) material.map = map;
      return parts;
    }
  },
  {
    name: 'Green clogs',
    place: 'feet',
    on: ['leftLeg', 'rightLeg'],
    build: () => {
      const GREEN = 0x65a30d;
      return [
        box([0.23, 0.05, 0.36], [0, -0.655, -0.05], 0x4d7c0f),
        box([0.23, 0.1, 0.2], [0, -0.59, -0.13], GREEN),
        // Fur
        box([0.25, 0.05, 0.25], [0, -0.53, 0], 0xa3e635),
        ...[-0.05, 0.05].map((x) => box([0.03, 0.012, 0.03], [x, -0.535, -0.18], 0x365314))
      ];
    }
  },
  {
    name: 'Cat ears',
    place: 'hat',
    on: 'head',
    build: () => [
      box([0.47, 0.03, 0.05], [0, 0.235, 0], BLACK),
      ...[-0.14, 0.14].flatMap((x) =>
        [
          { size: 0.09, color: BLACK, z: 0 },
          { size: 0.05, color: 0xf9a8d4, z: -0.035 }
        ].map(({ size, color, z }) => {
          const ear = mesh(new THREE.ConeGeometry(size, size * 1.9, 4), color, [
            x,
            0.24 + size * 0.95,
            z
          ]);
          ear.rotation.y = Math.PI / 4;
          return ear;
        })
      )
    ]
  },
  { name: 'Santa hat', place: 'hat', on: 'head', build: () => buildSantaHat() }
];

/** From the bossman's shop, or the menu */
export const DONER = ACCESSORIES.findIndex(({ name }) => name === 'Doner');
/** For who ordered two */
export const SECOND_DONER = ACCESSORIES.findIndex(({ name }) => name === 'Second doner');
/** Only from the pub and the dining table, not in the menu */
export const FIRST_SNACK = ACCESSORIES.findIndex(({ name }) => name === SNACKS[0].name);
export const isSnack = (index: number) =>
  index >= FIRST_SNACK && index < FIRST_SNACK + SNACKS.length;
/** Whatever people hold in their hands, as bits */
export const IN_HANDS = [DONER, SECOND_DONER, ...SNACKS.map((_, i) => FIRST_SNACK + i)].reduce(
  (bits, index) => bits | (1 << index),
  0
);
/** By index in `SNACKS` */
export function heldSnack(worn: number): number | null {
  const snack = SNACKS.findIndex((_, i) => isWorn(worn, FIRST_SNACK + i));
  return snack < 0 ? null : snack;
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

/** By index in `SNACKS`, held from around its middle. `fill` goes from 0 to 1 */
export const buildSnack = (snack: number) => (snack === PIZZA ? buildSlice() : buildDrink(snack));

/** Eaten crust first, as it should be. Its tip is up */
function buildSlice() {
  const group = new THREE.Group();
  const slice = new THREE.Group();
  const LENGTH = 0.26;
  // Cut into pieces from the crust to the tip
  const PIECES = 4;
  const width = (share: number) => 0.2 * (1 - share) + 0.015;
  const pieces = Array.from({ length: PIECES }, (_, i) => {
    const piece = new THREE.Group();
    const [bottom, top] = [i / PIECES, (i + 1) / PIECES];
    const y = ((bottom + top) / 2 - 0.5) * LENGTH;
    const part = (depth: number, z: number, color: number, narrower: number) => {
      const shape = new THREE.CylinderGeometry(
        (width(top) * narrower) / Math.SQRT2,
        (width(bottom) * narrower) / Math.SQRT2,
        LENGTH / PIECES,
        4,
        1
      ).rotateY(Math.PI / 4);
      const result = mesh(shape, color, [0, y, z]);
      result.scale.z = depth / width(bottom);
      return result;
    };
    piece.add(part(0.02, 0, 0xd9a860, 1), part(0.016, 0.01, 0xf0b840, 0.86));
    if (i === 0) piece.add(box([0.23, 0.045, 0.045], [0, y - 0.03, 0], 0xb9783a));
    else if (i < 3) {
      const pepperoni = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.008, 12), 0xb91c1c, [
        (i % 2 ? 1 : -1) * 0.025,
        y,
        0.02
      ]);
      pepperoni.rotation.x = Math.PI / 2;
      piece.add(pepperoni);
    }
    return piece;
  });
  slice.add(...pieces);
  slice.rotation.x = -0.35;
  group.add(slice);
  return {
    group,
    fill(level: number) {
      pieces.forEach((piece, i) => (piece.visible = i >= Math.round((1 - level) * PIECES)));
    }
  };
}

function buildDrink(drink: number) {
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
    group: glass,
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
    return [on].flat().map((part) => {
      const accessory = new THREE.Group();
      accessory.add(...build(part));
      parts[part].add(accessory);
      return accessory;
    });
  });
}

/** On a head, its tip falls to the side */
export function buildSantaHat(): THREE.Object3D[] {
  const RED = 0xb91c2c;
  const lower = mesh(new THREE.CylinderGeometry(0.15, 0.235, 0.2, 20), RED, [0, 0.35, 0.01]);
  const upper = mesh(new THREE.CylinderGeometry(0.085, 0.15, 0.17, 16), RED, [0.05, 0.5, 0.02]);
  upper.rotation.z = -0.5;
  const tip = mesh(new THREE.CylinderGeometry(0.03, 0.085, 0.2, 14), RED, [0.17, 0.555, 0.03]);
  tip.rotation.z = -1.55;
  return [
    box([0.49, 0.1, 0.49], [0, 0.25, 0], 0xf5f5f0),
    lower,
    upper,
    tip,
    mesh(new THREE.SphereGeometry(0.06, 14, 10), 0xf5f5f0, [0.29, 0.54, 0.03])
  ];
}

/** Around the body */
const shirt = (color: number) => [box([0.455, 0.65, 0.25], [0, 1, 0], color)];

function flowers(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = '#0e7490';
  context.fillRect(0, 0, 128, 128);
  const colors = ['#fb7185', '#fde047', '#fdba74', '#f5f5f4'];
  for (let i = 0; i < 9; i++) {
    const [x, y] = [18 + (i % 3) * 44, 20 + Math.floor(i / 3) * 44];
    context.fillStyle = '#15803d';
    context.fillRect(x - 16, y + 6, 32, 7);
    context.fillStyle = colors[(i * 3) % colors.length];
    for (let petal = 0; petal < 5; petal++) {
      const angle = (petal * 2 * Math.PI) / 5 + i;
      context.beginPath();
      context.arc(x + 8 * Math.cos(angle), y + 8 * Math.sin(angle), 6, 0, 2 * Math.PI);
      context.fill();
    }
  }
  return canvasTexture(canvas);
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
