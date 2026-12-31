import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas } from './furniture';
import { buildPhone } from './phone-cases';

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
  /** `phoneCase` is the one of their outfit, by index in `PHONE_CASES` */
  build: (on: keyof Parts, phoneCase: number) => THREE.Object3D[];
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
export const SNACKS = [
  ...DRINKS,
  { name: 'Pizza slice', isStrong: false },
  { name: 'Champagne', isStrong: true },
  { name: 'Popcorn', isStrong: false }
];
/** Only the butler has it */
export const CHAMPAGNE = PIZZA + 1;
/** From the machines */
export const POPCORN = CHAMPAGNE + 1;

/** Sent as bits, by index: add new ones at the end. There's no bit left for another one:
 * the popcorn is two drinks at once, see `POPCORN_BITS` */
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
    build: () => buildPartyHat(0xe0488b)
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
  ...SNACKS.slice(0, CHAMPAGNE).map((_, i) => heldAs(i)),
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
  { name: 'Santa hat', place: 'hat', on: 'head', build: () => buildSantaHat() },
  // From the mall: `GOODS` has their indexes
  { name: 'Straw hat', place: 'hat', on: 'head', build: () => buildStrawHat() },
  {
    name: 'Folding fan',
    place: 'hand',
    on: 'rightArm',
    build: () => [inHand(buildFan(), -HOLDING_ANGLE)]
  },
  {
    name: 'Paper umbrella',
    place: 'other hand',
    on: 'leftArm',
    build: () => [inHand(buildUmbrella(), UMBRELLA_TILT - HOLDING_ANGLE)]
  },
  { name: 'Fox mask', place: 'eyes', on: 'head', build: () => buildFoxMask() },
  { name: 'Lucky cat backpack', place: 'back', on: 'body', build: () => buildCatBackpack() },
  { name: 'Halo', place: 'hat', on: 'head', build: () => buildHalo() },
  {
    name: 'Phone',
    place: 'hand',
    on: 'rightArm',
    build: (_, phoneCase) => {
      const phone = new THREE.Group();
      phone.add(buildPhone(phoneCase));
      // Out of the top of the hand, its screen towards their face
      phone.position.set(0, -0.54, -0.11);
      phone.rotation.x = -HOLDING_ANGLE - 0.35;
      return [phone];
    }
  },
  // Never sold: see `secret_hat`
  { name: 'Question mark hat', place: 'hat', on: 'head', build: () => buildQuestionHat() },
  heldAs(CHAMPAGNE)
];

function heldAs(snack: number): Accessory {
  return {
    name: SNACKS[snack].name,
    place: 'hand',
    on: 'rightArm',
    build: () => [inHand([buildSnack(snack).group], -HOLDING_ANGLE)]
  };
}

/** From the bossman's shop, or the menu */
export const DONER = ACCESSORIES.findIndex(({ name }) => name === 'Doner');
/** For who ordered two */
export const SECOND_DONER = ACCESSORIES.findIndex(({ name }) => name === 'Second doner');
/** By index in `SNACKS`, but the popcorn. Only from who serves them, not in the menu */
export const SNACK_ACCESSORIES = SNACKS.slice(0, POPCORN).map((snack) =>
  ACCESSORIES.findIndex(({ name }) => name === snack.name)
);
/** The phone isn't in the menu either: it has its key */
export const isSnack = (index: number) => SNACK_ACCESSORIES.includes(index) || index === PHONE;
/** While the one of the page is out, see `Phone.svelte`. Never saved */
export const PHONE = ACCESSORIES.findIndex(({ name }) => name === 'Phone');
/** Whatever people hold in their hands, as bits */
export const IN_HANDS = [DONER, SECOND_DONER, PHONE, ...SNACK_ACCESSORIES].reduce(
  (bits, index) => bits | (1 << index),
  0
);
const bitsOf = (isWanted: (accessory: Accessory) => boolean) =>
  ACCESSORIES.reduce((bits, accessory, i) => (isWanted(accessory) ? bits | (1 << i) : bits), 0);
/** Whatever keeps that arm up, as bits */
export const IN_RIGHT_HAND = bitsOf(({ place }) => place === 'hand');
export const IN_LEFT_HAND = bitsOf(({ place }) => place === 'other hand');
/** Hair can't stick out of these. The halo floats high enough */
export const ON_TOP = bitsOf(
  ({ place, name }) => (place === 'hat' && name !== 'Halo') || place === 'ears'
);
/** They stay in our hands for our own eyes too, unlike food and drinks */
export const UMBRELLA = bitsOf(({ name }) => name === 'Paper umbrella');
export const HELD_THINGS = UMBRELLA | bitsOf(({ name }) => name === 'Folding fan');
/** Nobody can hold two drinks in a hand, so that's what says it's popcorn */
const POPCORN_BITS = (1 << SNACK_ACCESSORIES[0]) | (1 << SNACK_ACCESSORIES[1]);
const holdsPopcorn = (worn: number) => (worn & POPCORN_BITS) === POPCORN_BITS;
/** Puts one in the right hand instead of what's there, by index in `SNACKS`. Or nothing */
export function holdSnack(worn: number, snack: number | null): number {
  const bits =
    snack === null ? 0 : snack === POPCORN ? POPCORN_BITS : 1 << SNACK_ACCESSORIES[snack];
  return (worn & ~IN_RIGHT_HAND) | bits;
}
/** By index in `SNACKS` */
export function heldSnack(worn: number): number | null {
  if (holdsPopcorn(worn)) return POPCORN;
  const snack = SNACK_ACCESSORIES.findIndex((accessory) => isWorn(worn, accessory));
  return snack < 0 ? null : snack;
}
/** Of the arm that holds something up */
export const HOLDING_ANGLE = 1.15;
/** Towards their head */
export const UMBRELLA_TILT = 0.25;

/** At the end of an arm */
function inHand(parts: THREE.Object3D[], turn: number): THREE.Group {
  const held = new THREE.Group();
  held.position.set(0, -0.56, 0);
  held.rotation.x = turn;
  held.add(...parts);
  return held;
}

const STRAW = 0xe0bd6a;
const PAPER = 0xf6eedd;
const RED = 0xc3272b;

/** Seen from both sides */
function paper(
  geometry: THREE.BufferGeometry,
  color: number,
  position: [number, number, number]
): THREE.Mesh {
  const result = mesh(geometry, color, position);
  result.material.side = THREE.DoubleSide;
  return result;
}

const buildStrawHat = (): THREE.Object3D[] => [
  mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.025, 28), STRAW, [0, 0.225, 0]),
  mesh(new THREE.CylinderGeometry(0.405, 0.405, 0.03, 28), 0xc79f4c, [0, 0.224, 0]),
  mesh(new THREE.CylinderGeometry(0.19, 0.245, 0.17, 28), STRAW, [0, 0.315, 0]),
  mesh(new THREE.CylinderGeometry(0.242, 0.252, 0.05, 28), RED, [0, 0.262, 0])
];

/** Open, facing who they look at, with a sun on it */
function buildFan(): THREE.Object3D[] {
  const RIBS = 9;
  const SPREAD = 2.3;
  const start = (Math.PI - SPREAD) / 2;
  const ribs = Array.from({ length: RIBS }, (_, i) => {
    const angle = start + (i * SPREAD) / (RIBS - 1);
    const rib = box(
      [0.29, 0.007, 0.008],
      [Math.cos(angle) * 0.145, Math.sin(angle) * 0.145, 0],
      0x3b2417
    );
    rib.rotation.z = angle;
    return rib;
  });
  return [
    ...ribs,
    paper(new THREE.RingGeometry(0.11, 0.3, 24, 1, start, SPREAD), PAPER, [0, 0, 0]),
    paper(new THREE.RingGeometry(0.28, 0.302, 24, 1, start, SPREAD), 0xd4a733, [0, 0, -0.002]),
    ...[-1, 1].map((side) => {
      const sun = paper(new THREE.CircleGeometry(0.062, 20), RED, [0, 0.2, side * 0.003]);
      return sun;
    })
  ];
}

/** Held by its stick, open above their head */
function buildUmbrella(): THREE.Object3D[] {
  const canopy = (color: number, from: number, to: number) => {
    // A cone 0.24 high for 0.64 around
    const [top, bottom] = [from * 0.24, to * 0.24];
    return paper(
      new THREE.CylinderGeometry(from * 0.64, to * 0.64, bottom - top, 16, 1, true),
      color,
      [0, 1.2 - (top + bottom) / 2, 0]
    );
  };
  const parts = [
    mesh(new THREE.CylinderGeometry(0.011, 0.013, 1.32, 8), 0x6b3f22, [0, 0.54, 0]),
    mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.07, 10), 0x26150d, [0, 1.22, 0]),
    canopy(RED, 0, 0.55),
    canopy(PAPER, 0.55, 0.72),
    canopy(RED, 0.72, 1),
    ...Array.from({ length: 8 }, (_, i) => {
      const angle = (i * Math.PI) / 4;
      const rib = box([0.5, 0.008, 0.01], [0.25, 0, 0], 0x6b3f22);
      const turned = new THREE.Group();
      turned.position.y = 0.96 + 0.14;
      turned.rotation.set(0, angle, 0);
      rib.rotation.z = -0.359;
      rib.position.y = -0.03;
      turned.add(rib);
      return turned;
    })
  ];
  // For it to clear their head
  for (const part of parts) part.position.y += 0.08;
  return parts;
}

/** Over their eyes: the rest of the face stays theirs */
function buildFoxMask(): THREE.Object3D[] {
  const WHITE = 0xf8f5ef;
  const Z = -0.245;
  const tilted = (part: THREE.Mesh, angle: number) => {
    part.rotation.z = angle;
    return part;
  };
  const snout = mesh(new THREE.ConeGeometry(0.085, 0.13, 4), WHITE, [0, -0.045, Z - 0.05]);
  snout.rotation.set(-Math.PI / 2, Math.PI / 4, 0);
  return [
    box([0.42, 0.24, 0.04], [0, 0.09, Z], WHITE),
    box([0.24, 0.1, 0.04], [0, -0.05, Z], WHITE),
    snout,
    mesh(new THREE.SphereGeometry(0.02, 8, 6), BLACK, [0, -0.045, Z - 0.118]),
    ...[-1, 1].flatMap((side) => {
      const ear = mesh(new THREE.ConeGeometry(0.075, 0.19, 4), WHITE, [
        side * 0.14,
        0.27,
        Z + 0.01
      ]);
      ear.rotation.y = Math.PI / 4;
      const inner = mesh(new THREE.ConeGeometry(0.04, 0.12, 4), RED, [
        side * 0.14,
        0.255,
        Z - 0.03
      ]);
      inner.rotation.y = Math.PI / 4;
      return [
        ear,
        inner,
        tilted(box([0.11, 0.028, 0.01], [side * 0.1, 0.07, Z - 0.022], BLACK), side * 0.3),
        tilted(box([0.12, 0.014, 0.01], [side * 0.105, 0.105, Z - 0.022], RED), side * 0.3),
        tilted(box([0.07, 0.014, 0.01], [side * 0.155, 0.0, Z - 0.022], RED), side * -0.25)
      ];
    }),
    mesh(new THREE.SphereGeometry(0.022, 10, 8), RED, [0, 0.16, Z - 0.018]),
    box([0.455, 0.03, 0.25], [0, 0.1, -0.11], RED)
  ];
}

/** A cat that waves at whoever is behind */
function buildCatBackpack(): THREE.Object3D[] {
  const WHITE = 0xf8f5ef;
  const Z = 0.3;
  const round = (radius: number, position: [number, number, number], color = WHITE) =>
    mesh(new THREE.SphereGeometry(radius, 16, 12), color, position);
  return [
    ...[-0.13, 0.13].flatMap((x) => [
      box([0.045, 0.42, 0.012], [x, 1.1, -0.172], RED),
      box([0.045, 0.012, 0.36], [x, 1.335, 0], RED)
    ]),
    round(0.2, [0, 0.98, Z]),
    round(0.16, [0, 1.24, Z + 0.01]),
    ...[-1, 1].flatMap((side) => {
      const ear = mesh(new THREE.ConeGeometry(0.055, 0.1, 4), WHITE, [side * 0.095, 1.385, Z]);
      const inside = mesh(new THREE.ConeGeometry(0.03, 0.06, 4), RED, [
        side * 0.095,
        1.378,
        Z + 0.03
      ]);
      return [ear, inside, round(0.018, [side * 0.055, 1.265, Z + 0.155], BLACK)];
    }),
    round(0.014, [0, 1.225, Z + 0.168], 0xe879a0),
    // Its paw, up
    round(0.055, [0.19, 1.3, Z + 0.06]),
    mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.24, 12), WHITE, [0.19, 1.16, Z + 0.04]),
    mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 24).rotateX(Math.PI / 2), RED, [0, 1.115, Z]),
    round(0.03, [0, 1.09, Z + 0.15], GOLD),
    box([0.1, 0.17, 0.02], [-0.03, 0.94, Z + 0.195], GOLD)
  ];
}

/** A small black hat with a golden question on it */
function buildQuestionHat(): THREE.Object3D[] {
  // Three quarters of a ring
  const hook = mesh(
    new THREE.TorusGeometry(0.075, 0.022, 8, 24, Math.PI * 1.45),
    GOLD,
    [0, 0.6, 0]
  );
  // Read by who is in front of us
  hook.rotation.set(0, Math.PI, -Math.PI * 0.5);
  const parts = [
    hook,
    mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.07, 10), GOLD, [0, 0.495, 0]),
    mesh(new THREE.SphereGeometry(0.028, 12, 8), GOLD, [0, 0.425, 0])
  ];
  for (const { material } of parts) {
    material.emissive.set(0xffb020);
    material.emissiveIntensity = 0.5;
  }
  return [
    mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.022, 28), BLACK, [0, 0.235, 0]),
    mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.15, 28), BLACK, [0, 0.32, 0]),
    mesh(new THREE.CylinderGeometry(0.193, 0.195, 0.035, 28), GOLD, [0, 0.262, 0]),
    ...parts
  ];
}

function buildHalo(): THREE.Object3D[] {
  const ring = mesh(new THREE.TorusGeometry(0.19, 0.022, 10, 36), 0xffe08a, [0, 0.42, 0]);
  ring.rotation.x = Math.PI / 2 - 0.12;
  // Of its own light
  ring.material.emissive.set(0xffc94a);
  ring.material.emissiveIntensity = 1.4;
  return [ring];
}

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
export function buildSnack(snack: number) {
  if (snack === PIZZA) return buildSlice();
  if (snack === CHAMPAGNE) return buildFlute();
  return snack === POPCORN ? buildBucket() : buildDrink(snack);
}

function buildBucket() {
  const group = new THREE.Group();
  const [HEIGHT, TOP, BOTTOM, STRIPES] = [0.21, 0.095, 0.068, 12];
  const stripe = (2 * Math.PI) / STRIPES;
  const inside = mesh(
    new THREE.CylinderGeometry(TOP, BOTTOM, HEIGHT, 24, 1, true),
    0xe9dfc8,
    [0, 0, 0]
  );
  inside.material.side = THREE.BackSide;
  const popcorn = mergeBoxes([
    mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.02, 16), 0xf3d98a, [0, -0.02, 0]),
    // Like sunflower seeds, higher in the middle
    ...Array.from({ length: 34 }, (_, i) => {
      const away = 0.072 * Math.sqrt(i / 34);
      return mesh(new THREE.SphereGeometry(0.018, 6, 4), i % 3 ? 0xfbe6a2 : 0xfff6d8, [
        away * Math.cos(i * 2.4),
        0.035 - away * 0.45 + 0.008 * (i % 2),
        away * Math.sin(i * 2.4)
      ]);
    })
  ]);
  group.add(
    mergeBoxes([
      ...Array.from({ length: STRIPES }, (_, i) =>
        mesh(
          new THREE.CylinderGeometry(TOP, BOTTOM, HEIGHT, 2, 1, true, i * stripe, stripe),
          i % 2 ? 0xc81e1e : 0xfaf5ea,
          [0, 0, 0]
        )
      ),
      mesh(new THREE.CylinderGeometry(BOTTOM, BOTTOM, 0.01, 20), 0xfaf5ea, [0, -HEIGHT / 2, 0])
    ]),
    inside,
    popcorn
  );
  const fill = (level: number) => {
    popcorn.visible = level > 0;
    // Down to the bottom, which is narrower
    popcorn.position.y = HEIGHT * (0.47 - 0.5 * (1 - level));
    popcorn.scale.setScalar(1 - 0.14 * (1 - level));
  };
  fill(1);
  return { group, fill };
}

function buildFlute() {
  const GLASS = 0xdfe7ee;
  const group = new THREE.Group();
  const content = new THREE.Group();
  content.position.y = 0.02;
  content.add(
    mesh(new THREE.CylinderGeometry(0.034, 0.018, 0.15, 14), 0xf2c14e, [0, 0.075, 0]),
    mesh(new THREE.CylinderGeometry(0.035, 0.034, 0.012, 14), 0xfff4d2, [0, 0.156, 0])
  );
  const side = mesh(
    new THREE.CylinderGeometry(0.041, 0.021, 0.2, 14, 1, true),
    GLASS,
    [0, 0.115, 0]
  );
  side.material.transparent = true;
  side.material.opacity = 0.28;
  side.material.side = THREE.DoubleSide;
  side.material.depthWrite = false;
  group.add(
    content,
    side,
    mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.13, 8), GLASS, [0, -0.05, 0]),
    mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.008, 16), GLASS, [0, -0.115, 0])
  );
  return {
    group,
    fill(level: number) {
      content.visible = level > 0;
      content.scale.y = Math.max(level, 0.01);
    }
  };
}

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

/** How much room it takes above a head, for their name */
export const hatHeightOf = (worn: number): number =>
  worn & UMBRELLA
    ? 0.55
    : ACCESSORIES.some(({ place }, i) => place === 'hat' && isWorn(worn, i))
      ? 0.3
      : 0;

/** Attaches them, and returns them by what they hang on */
export function putOn(worn: number, parts: Parts, phoneCase = 0): THREE.Group[] {
  const isPopcorn = holdsPopcorn(worn);
  const worns = isPopcorn ? [...ACCESSORIES, heldAs(POPCORN)] : ACCESSORIES;
  return worns.flatMap(({ on, build }, i) => {
    if (i < ACCESSORIES.length && !isWorn(isPopcorn ? worn & ~POPCORN_BITS : worn, i)) return [];
    return [on].flat().map((part) => {
      const accessory = new THREE.Group();
      accessory.add(...build(part, phoneCase));
      parts[part].add(accessory);
      return accessory;
    });
  });
}

/** On a head, its tip falls to the side */
/** On a head. Smaller ones for the pets */
export const buildPartyHat = (color: number): THREE.Object3D[] => [
  mesh(new THREE.ConeGeometry(0.16, 0.32, 24), color, [0, 0.38, 0]),
  mesh(new THREE.SphereGeometry(0.045, 12, 8), 0xfde047, [0, 0.55, 0])
];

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
