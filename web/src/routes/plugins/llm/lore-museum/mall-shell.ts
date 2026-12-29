// What the mall is made of: its station, the covered street, its six shops, and everything around
// that isn't open. Where things are is in `mall.ts`. Everything is placed from the edge of the
// platform, no pictures to load
import * as THREE from 'three';
import { mesh } from './accessories';
import { buildMirror } from './bedroom-furniture';
import { buildPigeon } from './boxing-ring';
import type { Rect } from './city';
import { atNight } from './city-life';
import { box, canvasTexture, disposeGroup, mergeBoxes, newCanvas, setTarget } from './furniture';
import type { Spot } from './geometry';
import { buildNeon, cylinder, DARK_WOOD, glow, place, STONE, WOOD } from './living-room';
import {
  BANK_PIGEON,
  BICYCLES,
  CLOTHES_RACK,
  DISPLAY_TABLES,
  GIANT_CAPSULES,
  GIANT_PHONE,
  MALL_BENCHES,
  MALL_MIRROR,
  MALL_PLATFORM,
  MALL_VENDING,
  MALL_Z,
  MANNEQUINS,
  PHONE_TABLE,
  RAMEN_STAND,
  RAMEN_STOOLS,
  shopRect,
  SHOPS,
  SHOWROOM,
  STREET,
  WANTED_SPOT
} from './mall';
import { buildBench } from './museum-hub';
import { buildPhone, PHONE_CASES } from './phone-cases';
import { DEFAULT_AVATAR } from './preview';
import { COUNTERS, outfitGood, type Counter, type Wanted } from './shop';
import { flare, strip } from './tailoring';
import { buildTiles, buildVending, createStation, JAPANESE } from './train-models';

type Lamp = [color: number, intensity: number, x: number, y: number, z: number];
/** Where the lamps of the house go, as many as there are */
export const MALL_LAMPS: Lamp[] = [
  // The street
  [0xffd9a8, 60, 0, 4.6, -5],
  [0xffb870, 70, 0, 4.8, -19],
  [0xffb870, 70, 0, 4.8, -33],
  [0xffa860, 80, 0, 4.8, -48],
  // The shops, then the bank. Low, or they burn the ceilings
  [0xffdcec, 23, -8.6, 1.9, -17],
  [0xfff0c8, 23, 8.6, 1.9, -17],
  [0xe8ffd8, 23, -8.6, 1.9, -32],
  [0xc8f4ff, 23, 8.6, 1.9, -32],
  [0xffd58a, 30, 0, 2.3, -58]
];
const PHONES_LAMP: Lamp = [0xe6deff, 23, -8.6, 1.9, -47.5];
/** `z` is where who looks is, from the edge of the platform. Further than the first shops, the one of
 * the station goes to the phones */
export const mallLamps = (z: number) =>
  z < -30 ? [PHONES_LAMP, ...MALL_LAMPS.slice(1)] : MALL_LAMPS;
export const MALL_LAMP_REACH = 26;

const ORIGIN: Spot = { x: 0, y: 0, z: 0, rotationY: 0 };
const [CREAM, PLASTER, BEAM, SHUTTER, GOLD, RED] = [
  0xe9dcc0, 0xc9b99a, 0x5f2218, 0x8d949c, 0xb8862f, 0xb91c1c
];
const BLACK = 0x18181b;
/** Of the shops, of the walls of the street, and of its roof in the middle */
const [CEILING, EAVES, TOP] = [3.2, 6.2, 8.4];
const NORTH = STREET.north - MALL_Z;
/** Where the platform ends */
const GATE = MALL_PLATFORM.north - MALL_Z;

const local = <T extends { z: number }>(at: T): T => ({ ...at, z: at.z - MALL_Z });
const localRect = ({ left, right, north, south }: Rect): Rect => ({
  left,
  right,
  north: north - MALL_Z,
  south: south - MALL_Z
});
const range = <T>(count: number, of: (i: number) => T): T[] =>
  Array.from({ length: count }, (_, i) => of(i));

/** Letters on something lit from inside. `lines` are the text, then what's below in small */
function buildLitSign(
  [width, height]: [number, number],
  [title, subtitle]: [string, string?],
  background: string,
  ink: string
): THREE.Mesh {
  const pixels = 768;
  const { canvas, context } = newCanvas(pixels, Math.round((pixels * height) / width));
  const h = canvas.height;
  context.fillStyle = background;
  context.fillRect(0, 0, pixels, h);
  context.strokeStyle = ink;
  context.lineWidth = h * 0.03;
  context.strokeRect(h * 0.05, h * 0.05, pixels - h * 0.1, h * 0.9);
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `900 ${h * (subtitle ? 0.5 : 0.6)}px ${JAPANESE}`;
  context.fillText(title, pixels / 2, h * (subtitle ? 0.38 : 0.52), pixels * 0.9);
  if (subtitle) {
    context.font = `700 ${h * 0.24}px system-ui, sans-serif`;
    context.fillText(subtitle, pixels / 2, h * 0.78, pixels * 0.9);
  }
  return glow(new THREE.PlaneGeometry(width, height), { map: canvasTexture(canvas) });
}

/** One letter under the other, read from both sides */
function buildTallSign(text: string, color: string): THREE.Object3D[] {
  const { canvas, context } = newCanvas(128, 512);
  context.fillStyle = '#140f1c';
  context.fillRect(0, 0, 128, 512);
  context.strokeStyle = color;
  context.lineWidth = 8;
  context.strokeRect(8, 8, 112, 496);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = color;
  context.shadowBlur = 16;
  const step = 470 / text.length;
  context.font = `900 ${Math.min(step * 0.86, 92)}px ${JAPANESE}`;
  [...text].forEach((letter, i) => {
    for (const ink of [color, 'rgb(255 255 255 / 0.6)']) {
      context.fillStyle = ink;
      context.fillText(letter, 64, 24 + step * (i + 0.5));
    }
  });
  const map = canvasTexture(canvas);
  return [
    ...[0, Math.PI].map((rotationY) => {
      const picture = glow(new THREE.PlaneGeometry(0.7, 2.6), { map });
      picture.position.z = rotationY === 0 ? 0.07 : -0.07;
      picture.rotation.y = rotationY;
      return picture;
    }),
    box([0.76, 2.66, 0.12], [0, 0, 0], BLACK)
  ];
}

/** Of cloth, above an entrance */
function buildNoren(width: number, y: number, color: number): THREE.Object3D[] {
  const count = Math.round(width / 0.75);
  const each = width / count;
  return [
    ...range(count, (i) => {
      const cloth = box([each - 0.05, 0.55, 0.02], [(i + 0.5) * each - width / 2, y, 0], color);
      cloth.rotation.x = 0.05 * Math.sin(i * 2.4);
      return cloth;
    }),
    box([width + 0.1, 0.05, 0.05], [0, y + 0.29, 0], DARK_WOOD)
  ];
}

const WALLS: Record<Counter, number> = {
  clothes: 0x5a2340,
  accessories: 0x7a5a1e,
  furniture: 0x35503a,
  capsules: 0x1f4a5c,
  phones: 0x3d2f6b,
  bank: 0xc9bea8
};
const FLOORS: Record<Counter, [string, string]> = {
  clothes: ['#8a6a52', '#6b4f3c'],
  accessories: ['#b99a62', '#8d7341'],
  furniture: ['#a58a5c', '#7d673f'],
  capsules: ['#dfe7ea', '#9fb4bb'],
  phones: ['#d9d4ea', '#a79fc6'],
  bank: ['#e6dfd0', '#b5a888']
};

/** Its walls and its ceiling, from the middle of the one in the back */
function buildRoom(shop: Counter): THREE.Object3D[] {
  const { width, depth, opening } = SHOPS[shop];
  const color = WALLS[shop];
  return [
    box([width + 0.3, CEILING, 0.15], [0, CEILING / 2, -0.08], color),
    ...[-1, 1].map((side) =>
      box([0.15, CEILING, depth], [side * (width / 2 + 0.08), CEILING / 2, depth / 2], color)
    ),
    box([width + 0.3, 0.12, depth], [0, CEILING + 0.06, depth / 2], CREAM),
    ...(opening < width
      ? [-1, 1].map((side) => {
          const pier = (width - opening) / 2;
          return box(
            [pier, CEILING, 0.12],
            [side * (width / 2 - pier / 2), CEILING / 2, depth - 0.07],
            STONE
          );
        })
      : [])
  ];
}

/** To pay at, with the cat that waves. What's behind it is for who works there */
function buildCounter(shop: Counter): THREE.Object3D[] {
  const { x, width, front } = SHOPS[shop].counter;
  return [
    box([width, 0.98, 0.6], [x, 0.49, front - 0.3], WOOD),
    box([width + 0.08, 0.05, 0.68], [x, 1, front - 0.3], DARK_WOOD),
    box([0.42, 0.24, 0.3], [x - width / 2 + 0.4, 1.14, front - 0.32], 0x3f4650),
    box([0.34, 0.2, 0.02], [x - width / 2 + 0.4, 1.36, front - 0.36], 0x9fe8c5)
  ];
}

function buildCat() {
  const [WHITE, PINK] = [0xf8f4ea, 0xe88a8a];
  const body = mergeBoxes([
    mesh(new THREE.SphereGeometry(0.13, 14, 10), WHITE, [0, 0.12, 0]),
    mesh(new THREE.SphereGeometry(0.11, 14, 10), WHITE, [0, 0.31, 0]),
    ...[-1, 1].flatMap((side) => [
      mesh(new THREE.ConeGeometry(0.04, 0.08, 5), PINK, [side * 0.065, 0.42, 0]),
      box([0.03, 0.01, 0.01], [side * 0.045, 0.33, 0.104], BLACK)
    ]),
    cylinder(0.1, 0.1, 0.025, [0, 0.21, 0], RED),
    mesh(new THREE.SphereGeometry(0.025, 8, 6), GOLD, [0, 0.19, 0.11]),
    cylinder(0.055, 0.055, 0.02, [0.03, 0.08, 0.13], GOLD)
  ]);
  const arm = mergeBoxes([
    mesh(new THREE.CapsuleGeometry(0.032, 0.14, 4, 8), WHITE, [0, 0.09, 0]),
    mesh(new THREE.SphereGeometry(0.042, 8, 6), WHITE, [0, 0.18, 0])
  ]);
  arm.position.set(-0.13, 0.22, 0.03);
  const group = place(ORIGIN, [body, arm]);
  return { group, arm };
}

const KIMONOS = [
  { cloth: 0x1f3f8f, belt: 0xf2c230, trim: 0xf5f0e6 },
  { cloth: 0xc02a4e, belt: 0x1c1917, trim: 0xf8d7dd },
  { cloth: 0xd9a521, belt: 0x7a1f2b, trim: 0xfff2c4 }
];
/** In the evening gown, with the tiara and the bag */
function buildGown(): THREE.Object3D[] {
  const [SATIN, FOLD, SKIN] = [0x0f6b4f, 0x0a4f3a, 0xd8c4a0];
  return [
    cylinder(0.25, 0.28, 0.06, [0, 0.03, 0], BLACK),
    flare([0.4, 0.24], [0.46, 0.36], 0.98, 0.55, SATIN),
    flare([0.46, 0.36], [0.66, 0.6], 0.55, 0.07, SATIN),
    ...[-0.12, 0, 0.12].flatMap((x) => [
      strip([x, 0.98, 0.122], [x * 1.2, 0.55, 0.182], 0.012, 0.01, FOLD),
      strip([x * 1.2, 0.55, 0.182], [x * 1.8, 0.07, 0.302], 0.012, 0.01, FOLD)
    ]),
    flare([0.42, 0.25], [0.36, 0.22], 1.34, 0.96, SATIN),
    box([0.4, 0.2, 0.22], [0, 1.43, 0], SKIN),
    strip([-0.17, 1.3, 0.118], [0.13, 1.53, 0.118], 0.13, 0.02, SATIN),
    box([0.42, 0.05, 0.26], [0, 1.0, 0], FOLD),
    mesh(new THREE.SphereGeometry(0.028, 10, 8), 0xe8f4ff, [-0.13, 1.0, 0.135]),
    ...[-1, 1].map((side) =>
      strip([side * 0.23, 1.5, 0], [side * 0.3, 0.95, 0.04], 0.075, 0.09, SKIN)
    ),
    box([0.2, 0.14, 0.07], [0.33, 0.74, 0.05], 0xf0bfc0),
    ...[-0.07, 0.07].map((x) =>
      strip([0.33 + x, 0.8, 0.05], [0.3, 0.95, 0.04], 0.012, 0.012, GOLD)
    ),
    cylinder(0.05, 0.05, 0.1, [0, 1.59, 0], SKIN),
    mesh(new THREE.SphereGeometry(0.12, 14, 10), SKIN, [0, 1.73, 0]),
    ...[-2, -1, 0, 1, 2].map((i) =>
      flare([0.006, 0.01], [0.04, 0.014], 1.9 - Math.abs(i) * 0.02, 1.81, GOLD, [
        i * 0.036,
        0.085 - Math.abs(i) * 0.012
      ])
    )
  ];
}

function buildMannequin(i: number): THREE.Object3D[] {
  if (i === 1) return buildGown();
  const { cloth, belt, trim } = KIMONOS[i % KIMONOS.length];
  return [
    cylinder(0.25, 0.28, 0.06, [0, 0.03, 0], BLACK),
    cylinder(0.19, 0.27, 0.95, [0, 0.55, 0], cloth),
    box([0.42, 0.55, 0.26], [0, 1.27, 0], cloth),
    box([0.44, 0.2, 0.28], [0, 1.06, 0], belt),
    box([0.2, 0.22, 0.08], [0, 1.06, -0.17], belt),
    ...[-1, 1].flatMap((side) => {
      const sleeve = box([0.16, 0.62, 0.3], [side * 0.31, 1.18, 0], cloth);
      sleeve.rotation.z = side * 0.22;
      const collar = box([0.05, 0.4, 0.02], [side * 0.05, 1.38, 0.135], trim);
      collar.rotation.z = side * 0.28;
      return [sleeve, collar];
    }),
    cylinder(0.05, 0.05, 0.1, [0, 1.59, 0], 0xd8c4a0),
    mesh(new THREE.SphereGeometry(0.12, 14, 10), 0xd8c4a0, [0, 1.73, 0])
  ];
}

const CLOTHS = [0xc02a4e, 0x1f3f8f, 0xf5f0e6, 0x2f7a57, 0xd9a521, 0x6b21a8, 0x18181b, 0xe07b39];
const buildRack = (): THREE.Object3D[] => [
  ...[-1, 1].map((side) => box([0.04, 1.6, 0.4], [side * 1.05, 0.8, 0.3], BLACK)),
  box([2.14, 0.04, 0.04], [0, 1.58, 0.3], BLACK),
  ...range(14, (i) =>
    box(
      [0.09, 0.85 + 0.15 * (i % 3), 0.5],
      [-0.92 + i * 0.142, 1.5 - (0.85 + 0.15 * (i % 3)) / 2, 0.3],
      CLOTHS[(i * 3) % CLOTHS.length]
    )
  )
];

/** Boards on a wall, `of` is what stands on them, by number */
function buildShelves(
  width: number,
  ys: number[],
  every: number,
  of: (i: number, x: number, y: number) => THREE.Object3D[]
): THREE.Object3D[] {
  const count = Math.floor((width - 0.2) / every);
  return ys.flatMap((y, row) => [
    box([width, 0.04, 0.34], [0, y, 0.18], WOOD),
    ...range(count, (i) => of(row * count + i, (i - (count - 1) / 2) * every, y + 0.02)).flat()
  ]);
}

const buildHat = (color: number, x: number, y: number, z: number): THREE.Object3D[] => [
  cylinder(0.17, 0.17, 0.02, [x, y + 0.02, z], color),
  cylinder(0.09, 0.11, 0.12, [x, y + 0.08, z], color),
  cylinder(0.112, 0.114, 0.03, [x, y + 0.045, z], BLACK)
];

function buildFolded(i: number, x: number, y: number): THREE.Object3D[] {
  return range(3, (k) =>
    box([0.4, 0.07, 0.28], [x, y + 0.035 + k * 0.075, 0.19], CLOTHS[(i * 3 + k) % CLOTHS.length])
  );
}

/** Of accessories: hats, fans, masks */
function buildDisplay(side: number): THREE.Object3D[] {
  return [
    box([0.9, 0.8, 1.6], [0, 0.4, 0], WOOD),
    box([0.98, 0.04, 1.68], [0, 0.82, 0], 0xf5e6c8),
    ...range(6, (i) => {
      const [x, z] = [(i % 2) * 0.46 - 0.23, Math.floor(i / 2) * 0.52 - 0.52];
      if (side === 1 && i % 2 === 0) {
        const mask = mesh(new THREE.SphereGeometry(0.12, 12, 8), 0xf8f4ea, [x, 0.9, z]);
        mask.scale.y = 0.6;
        return [
          mask,
          ...[-1, 1].map((ear) =>
            mesh(new THREE.ConeGeometry(0.04, 0.1, 4), RED, [x + ear * 0.07, 0.98, z])
          )
        ];
      }
      return buildHat([0xe8cf8a, 0x1f3f8f, 0xc02a4e, 0x2f7a57][(i + 1) % 4], x, 0.84, z);
    }).flat()
  ];
}

/** On tatami, a room as people could have it upstairs */
function buildShowroom(): THREE.Object3D[] {
  const { width, depth } = SHOWROOM;
  const [TATAMI, EDGE] = [0xa9b06a, 0x2f4a35];
  const armor = [
    box([0.6, 0.45, 0.5], [0, 0.42, 0], BLACK),
    box([0.42, 0.5, 0.26], [0, 0.95, 0], 0x7a1f2b),
    ...range(4, (i) => box([0.46, 0.03, 0.29], [0, 0.78 + i * 0.11, 0], GOLD)),
    ...[-1, 1].map((side) => box([0.2, 0.3, 0.24], [side * 0.33, 1.05, 0], 0x7a1f2b)),
    mesh(new THREE.SphereGeometry(0.17, 12, 8), BLACK, [0, 1.42, 0]),
    cylinder(0.2, 0.26, 0.08, [0, 1.38, 0], BLACK),
    ...[-1, 1].map((side) => {
      const horn = box([0.04, 0.3, 0.02], [side * 0.1, 1.64, 0.14], GOLD);
      horn.rotation.z = -side * 0.5;
      return horn;
    })
  ];
  return [
    box([width, 0.18, depth], [0, 0.09, depth / 2], DARK_WOOD),
    ...range(6, (i) => {
      const [x, z] = [((i % 3) - 1) * 1.58, i < 3 ? 0.88 : 2.52];
      return [
        box([1.52, 0.03, 1.6], [x, 0.195, z], TATAMI),
        box([1.52, 0.034, 0.06], [x, 0.195, z - 0.78], EDGE),
        box([1.52, 0.034, 0.06], [x, 0.195, z + 0.78], EDGE)
      ];
    }).flat(),
    // The kotatsu, then the futon
    place({ x: -1.2, y: 0.2, z: 2.1, rotationY: 0 }, [
      box([1.5, 0.05, 1.5], [0, 0.05, 0], 0x9f1239),
      box([1.15, 0.3, 1.15], [0, 0.2, 0], 0x9f1239),
      box([0.95, 0.05, 0.95], [0, 0.39, 0], WOOD),
      cylinder(0.09, 0.06, 0.07, [0.1, 0.45, 0.05], 0xf5e6c8),
      mesh(new THREE.SphereGeometry(0.05, 8, 6), 0xe07b39, [-0.2, 0.46, 0.1]),
      mesh(new THREE.SphereGeometry(0.05, 8, 6), 0xe07b39, [-0.12, 0.46, 0.18])
    ]),
    place({ x: 1.3, y: 0.2, z: 2, rotationY: 0 }, [
      box([1.1, 0.12, 2], [0, 0.07, 0], 0xf5f0e6),
      box([1.14, 0.1, 1.35], [0, 0.17, 0.32], 0x1f3f8f),
      box([0.6, 0.1, 0.34], [0, 0.18, -0.75], 0xf8f4ea)
    ]),
    place({ x: 0, y: 0.2, z: 0.5, rotationY: 0 }, armor),
    // A garden of sand, for the few who are calm
    box([1.1, 0.12, 0.7], [-1.6, 0.26, 0.55], DARK_WOOD),
    box([1, 0.02, 0.6], [-1.6, 0.325, 0.55], 0xe5dcc3),
    mesh(new THREE.SphereGeometry(0.09, 7, 5), 0x6f6a66, [-1.8, 0.36, 0.5]),
    mesh(new THREE.SphereGeometry(0.06, 7, 5), 0x6f6a66, [-1.35, 0.35, 0.65])
  ];
}

const CAPSULES = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf472b6, 0xa855f7, 0xf97316];
const MACHINES = { columns: 9, rows: 3, every: 0.76, height: 0.86 };

function buildMachines() {
  const { columns, rows, every, height } = MACHINES;
  const machines = range(columns * rows, (i) => ({
    x: ((i % columns) - (columns - 1) / 2) * every,
    y: 0.12 + Math.floor(i / columns) * height,
    color: CAPSULES[(i * 4 + Math.floor(i / columns)) % CAPSULES.length]
  }));
  const solid = machines.flatMap(({ x, y, color }) => [
    box([every - 0.05, 0.4, 0.6], [x, y + 0.2, 0.34], color),
    box([every - 0.05, 0.05, 0.6], [x, y + height - 0.05, 0.34], color),
    box([every - 0.09, 0.42, 0.04], [x, y + 0.6, 0.08], 0xf5f5f4),
    box([0.24, 0.2, 0.02], [x - 0.14, y + 0.2, 0.65], 0xf5f5f4),
    cylinder(0.06, 0.06, 0.05, [x + 0.16, y + 0.24, 0.66], 0xd7dbe0).rotateX(Math.PI / 2),
    box([0.2, 0.09, 0.02], [x + 0.16, y + 0.09, 0.65], BLACK)
  ]);
  const EACH = 9;
  const balls = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.085, 9, 7),
    new THREE.MeshStandardMaterial({ roughness: 0.3 }),
    machines.length * EACH
  );
  const [matrix, color] = [new THREE.Matrix4(), new THREE.Color()];
  machines.forEach(({ x, y }, machine) =>
    range(EACH, (i) => {
      const at = machine * EACH + i;
      balls.setMatrixAt(
        at,
        matrix.makeTranslation(
          x + ((i % 4) - 1.5) * 0.155,
          y + 0.49 + Math.floor(i / 4) * 0.13,
          0.3 + 0.12 * ((i * 3 + machine) % 3)
        )
      );
      balls.setColorAt(at, color.setHex(CAPSULES[(i * 5 + machine * 3) % CAPSULES.length]));
    })
  );
  const glass = glow(new THREE.PlaneGeometry(columns * every, rows * height), {
    color: 0xffffff,
    transparent: true,
    opacity: 0.06,
    depthWrite: false
  });
  glass.position.set(0, 0.12 + (rows * height) / 2, 0.645);
  return { solid: [box([7, 0.12, 0.7], [0, 0.06, 0.36], BLACK), ...solid], apart: [balls, glass] };
}

function buildGiantMachine(): { solid: THREE.Object3D[]; apart: THREE.Object3D[] } {
  const balls = range(24, (i) => {
    const [angle, out] = [i * 2.4, 0.12 + 0.3 * ((i * 7) % 10) * 0.1];
    return mesh(new THREE.SphereGeometry(0.13, 10, 8), CAPSULES[i % CAPSULES.length], [
      out * Math.cos(angle),
      1.2 + 0.2 * Math.floor(i / 7),
      out * Math.sin(angle)
    ]);
  });
  const dome = glow(new THREE.SphereGeometry(0.62, 20, 14), {
    color: 0xffffff,
    transparent: true,
    opacity: 0.12,
    depthWrite: false
  });
  dome.position.y = 1.55;
  return {
    solid: [
      cylinder(0.5, 0.6, 1, [0, 0.5, 0], RED),
      cylinder(0.56, 0.56, 0.08, [0, 1.03, 0], GOLD),
      cylinder(0.3, 0.5, 0.16, [0, 2.2, 0], RED),
      box([0.4, 0.3, 0.1], [0, 0.35, 0.54], BLACK),
      cylinder(0.12, 0.12, 0.08, [0, 0.76, 0.56], GOLD).rotateX(Math.PI / 2),
      ...balls
    ],
    apart: [dome]
  };
}

/** Five times as large as they are. Free ones above, those that are sold below */
const PHONE_WALL = { x: 1.55, y: 1.6, width: 5.5, height: 2.2, every: 0.68, scale: 5 };
/** The ones on display. The last one isn't for sale, and nobody at the shop knows what it is */
const SHOWN_CASES = PHONE_CASES.slice(0, -1);

function buildPhoneWall(): THREE.Object3D[] {
  const { x, y, width, height, every, scale } = PHONE_WALL;
  const PIXELS = 256;
  const { canvas, context } = newCanvas(width * PIXELS, Math.round(height * PIXELS));
  const light = context.createLinearGradient(0, 0, 0, canvas.height);
  light.addColorStop(0, '#d9ccff');
  light.addColorStop(1, '#a58ce8');
  context.fillStyle = light;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#2a1c55';
  context.textAlign = 'center';
  context.font = '700 24px system-ui, sans-serif';
  const isSold = (index: number) => outfitGood('phoneCase', index) !== undefined;
  const indexes = SHOWN_CASES.map((_, index) => index);
  const phones = [false, true].flatMap((sold, row) =>
    indexes
      .filter((index) => isSold(index) === sold)
      .map((index, i, { length }) => {
        const [across, up] = [(i - (length - 1) / 2) * every, row === 0 ? 0.6 : -0.46];
        context.fillText(
          PHONE_CASES[index].name,
          (width / 2 + across) * PIXELS,
          (height / 2 - up + 0.51) * PIXELS,
          (every - 0.05) * PIXELS
        );
        const phone = buildPhone(index);
        phone.scale.setScalar(scale);
        // We see their backs
        return place({ x: x + across, y: y + up, z: 0.09, rotationY: Math.PI }, [phone]);
      })
  );
  const panel = glow(new THREE.PlaneGeometry(width, height), { map: canvasTexture(canvas) });
  panel.position.set(x, y, 0.03);
  return [panel, ...phones];
}

const colorOf = (i: number) => new THREE.Color(SHOWN_CASES[i % SHOWN_CASES.length].color).getHex();
/** To try them, each on its stand */
function buildPhoneTable(): THREE.Object3D[] {
  const { width, depth } = PHONE_TABLE;
  return [
    box([width - 0.2, 0.84, depth - 0.2], [0, 0.42, depth / 2], 0xf4f1fb),
    box([width, 0.05, depth], [0, 0.865, depth / 2], WOOD),
    ...range(10, (i) => {
      const [x, z] = [((i % 5) - 2) * 0.4, i < 5 ? 0.24 : 0.64];
      const phone = place({ x, y: 0.98, z, rotationY: 0 }, [
        box([0.1, 0.19, 0.016], [0, 0, 0], colorOf(i * 3 + 1)),
        box([0.086, 0.17, 0.004], [0, 0, 0.009], i % 3 === 0 ? 0x9fe8c5 : 0x8fb8ff)
      ]);
      phone.rotation.x = -0.45;
      return [phone, box([0.07, 0.09, 0.06], [x, 0.93, z - 0.05], BLACK)];
    }).flat()
  ];
}

/** On its stand, it has been ringing for a while */
function buildGiantPhone(): THREE.Object3D[] {
  const SCALE = 14;
  const phone = buildPhone(PHONE_CASES.findIndex(({ name }) => name === 'Sakura'));
  phone.scale.setScalar(SCALE);
  const [screen] = buildBanner('もしもし', 'WHO IS THIS?', '#7c3aed');
  screen.scale.set(0.93, 0.98, 1);
  screen.position.z = 0.11;
  return [place({ x: 0, y: 1.33, z: 0, rotationY: 0 }, [phone, screen])];
}

/** From the wall in the back: the vault, what's in it, then who counts it */
function buildBank(): THREE.Object3D[] {
  const { width, front } = SHOPS.bank.counter;
  const vault = [
    cylinder(1.25, 1.25, 0.3, [0, 0, 0.1], 0x8d949c),
    cylinder(1.1, 1.1, 0.12, [0, 0, 0.3], 0xb9c0c8),
    cylinder(0.3, 0.3, 0.14, [0, 0, 0.36], GOLD)
  ].map((part) => {
    part.position.set(0, 1.45, part.position.z);
    return part.rotateX(Math.PI / 2);
  });
  return [
    ...vault,
    ...range(8, (i) => {
      const angle = (i * Math.PI) / 4;
      return cylinder(
        0.07,
        0.07,
        0.14,
        [0.92 * Math.cos(angle), 1.45 + 0.92 * Math.sin(angle), 0.38],
        GOLD
      ).rotateX(Math.PI / 2);
    }),
    ...range(4, (i) => {
      const spoke = box([1, 0.06, 0.06], [0, 1.45, 0.5], GOLD);
      spoke.rotation.z = (i * Math.PI) / 4;
      return spoke;
    }),
    // Of chips, piled up on both sides of it
    ...[-1, 1].flatMap((side) =>
      range(12, (i) =>
        cylinder(
          0.16,
          0.16,
          0.25 + 0.14 * ((i * 5) % 6),
          [
            side * (2 + (i % 4) * 0.42),
            (0.25 + 0.14 * ((i * 5) % 6)) / 2,
            0.5 + Math.floor(i / 4) * 0.45
          ],
          [RED, 0x1f3f8f, 0x2f7a57, GOLD, BLACK][i % 5]
        )
      )
    ),
    box([width, 1.02, 0.6], [0, 0.51, front - 0.3], 0x6b4a2f),
    box([width, 0.06, 0.74], [0, 1.05, front - 0.3], 0xd8d0c2),
    ...range(6, (i) => box([1.7, 0.6, 0.02], [(i - 2.5) * 1.95, 0.52, front + 0.005], 0x8b5e34)),
    // Bars, with a gap in front of who works
    ...range(47, (i) => (i - 23) * 0.25)
      .filter((x) => Math.abs(x) > 0.6)
      .map((x) => cylinder(0.014, 0.014, 0.95, [x, 1.55, front - 0.35], GOLD)),
    box([width, 0.06, 0.06], [0, 2.05, front - 0.35], GOLD),
    ...[-1, 1].map((side) => box([0.06, 1, 0.06], [side * 0.62, 1.56, front - 0.35], GOLD)),
    cylinder(0.3, 0.3, 0.9, [0, 0.45, front - 1.1], DARK_WOOD),
    // To wait in line
    ...[-2.2, 2.2].flatMap((x) =>
      [0, 1].flatMap((i) => [
        cylinder(0.03, 0.03, 0.95, [x, 0.48, front + 1.1 + i * 1.5], GOLD),
        cylinder(0.14, 0.16, 0.04, [x, 0.02, front + 1.1 + i * 1.5], GOLD)
      ])
    ),
    ...[-2.2, 2.2].map((x) => box([0.04, 0.05, 1.5], [x, 0.82, front + 1.85], 0x9f1239))
  ];
}

function buildRamenStand(): THREE.Object3D[] {
  const { width, depth } = RAMEN_STAND;
  return [
    box([width, 0.95, 0.5], [0, 0.475, depth - 0.25], WOOD),
    box([width + 0.1, 0.05, 0.6], [0, 0.97, depth - 0.22], 0xc99a5b),
    ...[-1, 1].flatMap((side) =>
      [0.1, depth].map((z) => box([0.1, 2.5, 0.1], [side * (width / 2 - 0.05), 1.25, z], DARK_WOOD))
    ),
    box([width + 0.5, 0.1, depth + 0.7], [0, 2.55, depth / 2 + 0.15], 0x7a1f2b),
    box([width, 0.9, 0.4], [0, 0.45, 0.25], 0x9ca3af),
    ...[-0.9, 0.1].map((x) => cylinder(0.26, 0.24, 0.4, [x, 1.1, 0.27], 0xaeb4bd)),
    ...[-1, 0, 1].flatMap((x) => [
      cylinder(0.15, 0.08, 0.1, [x, 1.05, depth - 0.15], x === 0 ? 0xf8f4ea : RED),
      cylinder(0.13, 0.13, 0.01, [x, 1.1, depth - 0.15], 0xd98a3a),
      mesh(new THREE.SphereGeometry(0.045, 8, 6), 0xfff4dc, [x + 0.05, 1.11, depth - 0.14]),
      ...[-0.02, 0.02].map((dx) =>
        box([0.012, 0.012, 0.3], [x + 0.2 + dx, 1.01, depth - 0.12], WOOD)
      )
    ]),
    place({ x: 0, y: 0, z: depth + 0.35, rotationY: 0 }, buildNoren(width, 2.2, RED))
  ];
}

const buildStool = (): THREE.Object3D[] => [
  cylinder(0.17, 0.17, 0.07, [0, 0.62, 0], RED),
  cylinder(0.03, 0.03, 0.6, [0, 0.3, 0], 0x9ca3af),
  cylinder(0.15, 0.17, 0.03, [0, 0.015, 0], 0x9ca3af)
];

/** Along z */
function buildBicycle(color: number): THREE.Object3D[] {
  const wheels = [-0.52, 0.52].map((z) => {
    const wheel = mesh(new THREE.TorusGeometry(0.31, 0.025, 6, 20), BLACK, [0, 0.33, z]);
    wheel.rotation.y = Math.PI / 2;
    return wheel;
  });
  const bar = (length: number, y: number, z: number, tilt: number, of = color) => {
    const part = box([0.035, 0.035, length], [0, y, z], of);
    part.rotation.x = tilt;
    return part;
  };
  return [
    ...wheels,
    bar(0.62, 0.55, -0.02, 0.35),
    bar(0.55, 0.33, 0.27, 0),
    bar(0.5, 0.5, 0.2, 1.25),
    bar(0.66, 0.62, -0.42, 1.3),
    box([0.5, 0.03, 0.03], [0, 0.95, -0.36], 0x9ca3af),
    box([0.14, 0.05, 0.24], [0, 0.78, 0.27], BLACK),
    // For the shopping
    box([0.32, 0.22, 0.26], [0, 0.78, -0.58], 0xb08d57),
    box([0.03, 0.3, 0.03], [0.1, 0.15, 0.1], 0x9ca3af)
  ];
}

/** For later, or closed since forever. Against a wall, facing +z */
function buildClosed(width: number, i: number): THREE.Object3D[] {
  return [
    box([width, 2.7, 0.06], [0, 1.35, 0.05], SHUTTER),
    ...range(17, (k) => box([width - 0.1, 0.05, 0.04], [0, 0.1 + k * 0.155, 0.1], 0x7b828a)),
    ...[-1, 1].map((side) => box([0.14, 2.8, 0.18], [side * (width / 2), 1.4, 0.08], BEAM)),
    box([width + 0.3, 0.2, 0.3], [0, 2.85, 0.12], BEAM),
    box([0.36, 0.46, 0.01], [width * (0.2 - 0.1 * (i % 4)), 1.5, 0.13], 0xf5f0e6)
  ];
}
const CLOSED: { side: number; z: number; width: number; title: [string, string]; ink: string }[] = [
  { side: -1, z: -24.5, width: 4.6, title: ['古本', 'BOOKS · back in 5 minutes'], ink: '#7a2f22' },
  { side: 1, z: -24.5, width: 4.6, title: ['電気屋', 'AIR FRYERS · sold out'], ink: '#1f3f8f' },
  { side: -1, z: -40, width: 5, title: ['銭湯', 'BATHS · being cleaned'], ink: '#0e5a6b' },
  { side: -1, z: -54.4, width: 4.2, title: ['芋', 'POTATOES · one, reserved'], ink: '#6b4a12' },
  { side: 1, z: -50.6, width: 5, title: ['鳩カフェ', 'PIGEON CAFE · members only'], ink: '#14532d' }
];

const TALL_SIGNS: { side: number; z: number; text: string; color: string }[] = [
  { side: -1, z: -11.6, text: '呉服', color: '#ff3d9a' },
  { side: 1, z: -11.6, text: '帽子', color: '#fbbf24' },
  { side: -1, z: -22, text: '居酒屋', color: '#ff6b57' },
  { side: 1, z: -26.8, text: 'ガチャ', color: '#22d3ee' },
  { side: -1, z: -37, text: '喫茶', color: '#a78bfa' },
  { side: 1, z: -41, text: 'ラーメン', color: '#ef4444' },
  { side: -1, z: -42.6, text: 'ケータイ', color: '#b794ff' },
  { side: -1, z: -52.4, text: 'カラオケ', color: '#4ade80' },
  { side: 1, z: -54, text: '質屋', color: '#ffd58a' }
];

function buildBanner(big: string, small: string, color: string): THREE.Object3D[] {
  const { canvas, context } = newCanvas(256, 512);
  context.fillStyle = color;
  context.fillRect(0, 0, 256, 512);
  context.fillStyle = '#fff7e0';
  context.fillRect(0, 0, 256, 16);
  context.fillRect(0, 496, 256, 16);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const step = 360 / big.length;
  context.font = `900 ${Math.min(150, step * 0.92)}px ${JAPANESE}`;
  [...big].forEach((letter, i) => context.fillText(letter, 128, 40 + step * (i + 0.5)));
  context.font = '800 38px system-ui, sans-serif';
  context.fillText(small, 128, 448, 236);
  const map = canvasTexture(canvas);
  return [0, Math.PI].map((rotationY) => {
    const cloth = glow(new THREE.PlaneGeometry(1.1, 2.2), { map });
    cloth.rotation.y = rotationY;
    return cloth;
  });
}
const BANNERS = [
  ['大売出', 'BIG SALE', '#b91c1c'],
  ['祭', 'EVERY DAY', '#1f3f8f'],
  ['福', 'GOOD LUCK', '#9a6a12'],
  ['安い', 'ALLEGEDLY', '#14532d']
];

/** Of paper, one after the other above both sides of the street */
function buildLanterns(): THREE.Object3D[] {
  const EVERY = 1.6;
  const count = Math.floor((GATE - NORTH - 2) / EVERY);
  const lanterns = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 12, 8).scale(1, 1.25, 1),
    new THREE.MeshBasicMaterial(),
    2 * count
  );
  lanterns.raycast = () => {};
  const [matrix, color] = [new THREE.Matrix4(), new THREE.Color()];
  const caps = [-1, 1].flatMap((side) =>
    range(count, (i) => {
      const [x, y, z] = [side * 3.9, 4.35 + 0.08 * Math.sin(i * 1.3), GATE - 1.6 - i * EVERY];
      const at = (side === 1 ? count : 0) + i;
      lanterns.setMatrixAt(at, matrix.makeTranslation(x, y, z));
      lanterns.setColorAt(at, color.setHex(i % 2 === 0 ? 0xff5a3c : 0xffe3b0));
      return [
        cylinder(0.1, 0.1, 0.05, [x, y + 0.25, z], BLACK),
        cylinder(0.1, 0.1, 0.05, [x, y - 0.25, z], BLACK),
        box([0.012, 0.3, 0.012], [x, y + 0.42, z], BLACK)
      ];
    }).flat()
  );
  const middle = (GATE + NORTH) / 2;
  return [
    lanterns,
    mergeBoxes([
      ...caps,
      ...[-3.9, 3.9].map((x) => box([0.02, 0.02, GATE - NORTH], [x, 4.95, middle], BLACK))
    ])
  ];
}

/** The arch over the street: its glass, then what holds it */
function buildArch() {
  const half = STREET.right;
  const rise = TOP - EAVES;
  const radius = (half ** 2 + rise ** 2) / (2 * rise);
  const angle = Math.asin(half / radius);
  const [length, middle] = [GATE - NORTH, (GATE + NORTH) / 2];
  const glass = new THREE.CylinderGeometry(
    radius,
    radius,
    length,
    24,
    1,
    true,
    Math.PI - angle,
    2 * angle
  ).rotateX(Math.PI / 2);
  const roof = glow(glass, {
    color: 0xbfd4e8,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  roof.position.set(0, TOP - radius, middle);
  const ribs = range(11, (i) => {
    const rib = mesh(
      new THREE.TorusGeometry(radius, 0.07, 6, 24, 2 * angle).rotateZ(Math.PI / 2 - angle),
      0xd7dbe0,
      [0, TOP - radius, GATE - 0.1 - (i * (length - 0.2)) / 10]
    );
    return rib;
  });
  const beams = range(7, (i) => {
    const at = ((i - 3) / 3) * angle;
    return box(
      [0.08, 0.08, length],
      [radius * Math.sin(at), TOP - radius + radius * Math.cos(at), middle],
      0xd7dbe0
    );
  });
  return { roof, solid: [...ribs, ...beams] };
}

/** The houses across the tracks, and their fence. Lit by themselves: it's dark there */
function buildAcrossTracks(): THREE.Object3D {
  return atNight([
    box([130, 0.1, 104], [0, -1.12, -12], 0x23252e),
    // The ends of the platform
    ...[-9, 9].flatMap((x) =>
      [0.55, 1.05].map((y) => box([0.06, 0.06, 6.8], [x, y, GATE / 2 - 0.1], 0x9ca3af))
    ),
    ...range(60, (i) => box([0.06, 1.1, 0.06], [(i - 29.5) * 1.6, -0.5, 4.4], 0x565e70)),
    ...[-0.2, 0.05].map((y) => box([96, 0.05, 0.05], [0, y, 4.4], 0x565e70)),
    ...range(13, (i) => {
      const [x, height] = [(i - 6) * 7.2, 3.6 + ((i * 5) % 4) * 1.1];
      const z = 10 + ((i * 3) % 3);
      const roof = mesh(
        new THREE.CylinderGeometry(0.1, 4.6, 1.6, 4).rotateY(Math.PI / 4),
        0x2f3a4c,
        [x, height - 0.3, z]
      );
      return [
        box([6, height, 6], [x, height / 2 - 1.1, z], [0x6b5a4a, 0x55606b, 0x74685a][i % 3]),
        roof,
        ...[-1.6, 1.6].flatMap((dx, k) =>
          [0.4, 2.6]
            .filter((y) => y < height - 1.8)
            .map((y) =>
              box(
                [1.3, 1, 0.04],
                [x + dx, y, z - 3.03],
                (i * 7 + k * 3 + Math.round(y)) % 5 < 3 ? 0xffd58a : 0x2a3040
              )
            )
        )
      ];
    }).flat()
  ]);
}

/** The walls of the street, over the shops and between them */
function buildStreetWalls(): THREE.Object3D[] {
  const shops = COUNTERS.map((shop) => localRect(shopRect(shop)));
  const walls = [-1, 1].flatMap((side) => {
    const x = side * (STREET.right + 0.1);
    const open = shops
      .filter(({ left, right }) => (side === 1 ? left >= STREET.right : right <= STREET.left))
      .toSorted((a, b) => b.south - a.south);
    const edges = [GATE, ...open.flatMap(({ south, north }) => [south, north]), NORTH];
    const closed = range(edges.length / 2, (i) => {
      const [from, to] = [edges[2 * i], edges[2 * i + 1]];
      return box([0.2, CEILING, from - to], [x, CEILING / 2, (from + to) / 2], PLASTER);
    });
    return [
      ...closed,
      box(
        [0.24, EAVES - CEILING, GATE - NORTH],
        [x, (EAVES + CEILING) / 2, (GATE + NORTH) / 2],
        CREAM
      ),
      box([0.4, 0.16, GATE - NORTH], [side * 5.95, CEILING + 0.08, (GATE + NORTH) / 2], BEAM),
      ...edges.map((z) => box([0.3, EAVES, 0.3], [side * 6.02, EAVES / 2, z], BEAM)),
      // On the platform, where the street begins
      box([3, CEILING, 0.2], [side * 7.6, CEILING / 2, GATE - 0.1], PLASTER)
    ];
  });
  const windows = [-1, 1].flatMap((side) =>
    range(15, (i) => {
      const z = GATE - 2.2 - i * 3.3;
      return [
        box([0.05, 1.15, 1.5], [side * 5.96, 5.1, z], BEAM),
        box([0.05, 1, 1.35], [side * 5.94, 5.1, z], (i * 3 + side) % 5 < 2 ? 0x2a3040 : 0xe8b964)
      ];
    }).flat()
  );
  return [
    ...walls,
    ...windows,
    // Over the bank, up to the roof
    box([12.4, TOP - CEILING, 0.2], [0, (TOP + CEILING) / 2, NORTH - 0.1], STONE),
    box([12, 0.25, 0.4], [0, CEILING + 0.12, NORTH + 0.1], GOLD),
    ...[-3.65, 3.65, -5.8, 5.8].flatMap((x) => [
      cylinder(0.17, 0.2, CEILING, [x, CEILING / 2, NORTH + 0.2], STONE),
      box([0.5, 0.14, 0.44], [x, CEILING - 0.05, NORTH + 0.2], STONE)
    ]),
    // The gate, on both sides of the way out of the station
    ...[-5.75, 5.75].map((x) => box([0.36, 5, 0.36], [x, 2.5, GATE - 1.4], RED)),
    box([12.6, 0.34, 0.44], [0, 5.1, GATE - 1.4], RED),
    box([11.6, 0.26, 0.3], [0, 4.35, GATE - 1.4], RED),
    box([13.2, 0.14, 0.54], [0, 5.33, GATE - 1.4], BLACK)
  ];
}

export function createMall(loadTexture: (url: string) => THREE.Texture) {
  const station = createStation(
    'mall',
    MALL_PLATFORM,
    [-8.7, -5.7, 5.7, 8.7].map((x) => ({ x, z: MALL_PLATFORM.north + 0.35 })),
    { x: 0, z: MALL_PLATFORM.north + 2.4, rotationY: Math.PI / 2 },
    [-150, 60]
  );
  const arch = buildArch();
  const machines = buildMachines();
  const giant = buildGiantMachine();
  const mirror = buildMirror({ ...MALL_MIRROR, z: 0 });
  // From the floor
  const mirrorSpot = local({ ...MALL_MIRROR, y: 0 });
  const inShop = (shop: Counter, parts: THREE.Object3D[]) => place(local(SHOPS[shop].back), parts);
  const behindCounter = (shop: Counter) =>
    place(
      { x: SHOPS[shop].counter.x, y: 0, z: 0, rotationY: 0 },
      buildShelves(2.6, [1.4, 2, 2.6], 0.55, buildFolded)
    );

  const solid = mergeBoxes([
    ...buildStreetWalls(),
    ...arch.solid,
    ...COUNTERS.map((shop) => inShop(shop, buildRoom(shop))),
    ...COUNTERS.filter((shop) => shop !== 'bank').map((shop) =>
      inShop(shop, [
        place(
          { x: 0, y: 0, z: SHOPS[shop].depth - 0.05, rotationY: 0 },
          buildNoren(SHOPS[shop].width - 0.4, 2.86, WALLS[shop])
        )
      ])
    ),
    inShop('clothes', [
      place(
        { x: -1.6, y: 0, z: 0, rotationY: 0 },
        buildShelves(4.4, [0.6, 1.2, 1.8, 2.4], 0.55, buildFolded)
      ),
      behindCounter('clothes')
    ]),
    inShop('furniture', [behindCounter('furniture')]),
    inShop(
      'accessories',
      buildShelves(8.4, [1.5, 2.1, 2.7], 0.6, (i, x, y) =>
        i % 4 === 3
          ? [
              // Umbrellas, folded
              cylinder(0.05, 0.015, 0.42, [x, y + 0.21, 0.18], CLOTHS[i % CLOTHS.length])
            ]
          : buildHat(CLOTHS[(i * 5) % CLOTHS.length], x, y, 0.18)
      )
    ),
    inShop('phones', [
      place(
        { x: SHOPS.phones.counter.x, y: 0, z: 0, rotationY: 0 },
        buildShelves(2.6, [1.4, 2, 2.6], 0.3, (i, x, y) => [
          box([0.2, 0.26, 0.14], [x, y + 0.13, 0.19], colorOf(i * 5)),
          box([0.1, 0.18, 0.01], [x, y + 0.13, 0.265], BLACK)
        ])
      )
    ]),
    place(local(PHONE_TABLE), buildPhoneTable()),
    place(local(GIANT_PHONE), [cylinder(0.5, 0.55, 0.16, [0, 0.08, 0], BLACK)]),
    ...MANNEQUINS.map((spot, i) => place(local(spot), buildMannequin(i))),
    place(local(CLOTHES_RACK), buildRack()),
    ...DISPLAY_TABLES.map((spot, i) => place(local({ ...spot, rotationY: 0 }), buildDisplay(i))),
    place(local(SHOWROOM), buildShowroom()),
    place(local(GIANT_CAPSULES), giant.solid),
    place(local(RAMEN_STAND), buildRamenStand()),
    ...RAMEN_STOOLS.map(({ x, z }) => place(local({ x, y: 0, z, rotationY: 0 }), buildStool())),
    ...MALL_BENCHES.map((spot) => place(local(spot), buildBench())),
    ...BICYCLES.map((spot, i) =>
      place(local(spot), buildBicycle([0x1f3f8f, 0xc02a4e, 0x2f7a57][i % 3]))
    ),
    ...CLOSED.map(({ side, z, width }, i) =>
      place({ x: side * STREET.right, y: 0, z, rotationY: (-side * Math.PI) / 2 }, [
        ...buildClosed(width, i)
      ])
    ),
    place(mirrorSpot, mirror.solid),
    // Under the pigeon of gold
    place(local(BANK_PIGEON), [box([0.9, 0.7, 0.9], [0, 0.35, 0], STONE)]),
    place(local(WANTED_SPOT), [box([1.42, 1.94, 0.05], [0, 0, -0.03], DARK_WOOD)])
  ]);

  // Apart, for who clicks on them
  const counters = COUNTERS.map((counter) => {
    const parts = {
      clothes: () => buildCounter('clothes'),
      accessories: () => buildCounter('accessories'),
      furniture: () => buildCounter('furniture'),
      capsules: () => machines.solid,
      phones: () => buildCounter('phones'),
      bank: buildBank
    }[counter]();
    const group = inShop(counter, [mergeBoxes(parts)]);
    setTarget(group, { type: 'counter', counter });
    return group;
  });
  const cats = (['clothes', 'accessories', 'furniture', 'phones'] as const).map((shop, i) => {
    const { x, width, front } = SHOPS[shop].counter;
    const cat = buildCat();
    const group = inShop(shop, [
      place({ x: x + width / 2 - 0.35, y: 1.02, z: front - 0.3, rotationY: 0 }, [cat.group])
    ]);
    return { group, arm: cat.arm, phase: i * 1.4 };
  });

  const teller = buildPigeon();
  teller.scale.setScalar(1.9);
  const cook = buildPigeon();
  cook.scale.setScalar(1.7);
  const golden = buildPigeon();
  golden.scale.setScalar(2.2);
  golden.material.dispose();
  golden.material = new THREE.MeshStandardMaterial({
    color: 0xe0ac3a,
    metalness: 0.55,
    roughness: 0.3
  });
  const cap = mergeBoxes([
    cylinder(0.15, 0.15, 0.1, [0, 0, 0], 0x1e3a5f),
    box([0.2, 0.015, 0.12], [0, -0.04, 0.17], BLACK)
  ]);
  // Pigeons look towards -z, people come from +z
  teller.rotation.y = cook.rotation.y = golden.rotation.y = Math.PI;
  const { front } = SHOPS.bank.counter;
  cap.position.set(0, 1.16, 0.27);
  const people = [
    inShop('bank', [
      // For its beak to be seen
      place({ x: 0, y: 0.9, z: front - 1.1, rotationY: -0.7 }, [teller, cap])
    ]),
    place(local(RAMEN_STAND), [place({ x: 0.7, y: 0.9, z: 0.35, rotationY: 0 }, [cook])]),
    place(local({ ...BANK_PIGEON, y: 0.7 }), [golden])
  ];

  const signs = [
    ...COUNTERS.filter((shop) => shop !== 'bank').map((shop) => {
      const { japanese, name, color, depth } = SHOPS[shop];
      const sign = buildLitSign([5.4, 0.95], [japanese, name], '#17121f', color);
      sign.position.set(0, CEILING + 0.72, depth + 0.3);
      return inShop(shop, [sign, box([5.5, 1.05, 0.1], [0, CEILING + 0.72, depth + 0.22], BLACK)]);
    }),
    ...CLOSED.map(({ side, z, width, title, ink }) =>
      place({ x: side * (STREET.right - 0.2), y: 3.8, z, rotationY: (-side * Math.PI) / 2 }, [
        buildLitSign([width - 1.2, 0.72], title, '#e9dcc0', ink)
      ])
    ),
    ...TALL_SIGNS.map(({ side, z, text, color }) =>
      place({ x: side * 5.35, y: 4.35, z, rotationY: 0 }, buildTallSign(text, color))
    )
  ];
  const noSignal = buildLitSign(
    [2.6, 1],
    ['圏外なし', 'NO SIGNAL, NO PROBLEM'],
    '#17121f',
    '#b794ff'
  );
  const bankSign = buildLitSign([7, 1.2], ['鳩銀行', 'BANK OF PIGEON'], '#1c1408', '#ffd58a');
  bankSign.position.set(0, 4.3, NORTH + 0.06);
  // Read on both sides of the gate
  const names = [0, Math.PI].map((rotationY) => {
    const name = buildLitSign([8.4, 0.62], ['グロビ銀座 GLOBI GINZA'], '#fff3d6', '#b91c1c');
    name.position.set(0, 4.73, GATE - 1.4 + (rotationY === 0 ? 0.24 : -0.24));
    name.rotation.y = rotationY;
    return name;
  });
  const neon = buildNeon('WELCOME · いらっしゃいませ', 6, '#ff3d9a', '#ffe0f0');
  neon.position.set(0, 6, GATE - 0.12);
  const banners = range(6, (i) => {
    const [big, small, color] = BANNERS[i % BANNERS.length];
    return place({ x: 0, y: 6.1, z: -13 - i * 7.4, rotationY: 0 }, buildBanner(big, small, color));
  });
  // On the ceilings of the shops, which are low
  const tubes = COUNTERS.flatMap((shop) => {
    const { width, depth } = SHOPS[shop];
    return [-1, 1].map((side) => {
      const tube = glow(new THREE.BoxGeometry(width * 0.32, 0.04, 0.14), { color: 0xfff6df });
      tube.position.set(side * width * 0.24, CEILING - 0.04, depth * 0.62);
      return inShop(shop, [tube]);
    });
  });

  const wanted = new THREE.Group();
  const at = local(WANTED_SPOT);
  wanted.position.set(at.x, at.y, at.z);
  const group = place({ ...ORIGIN, z: MALL_Z }, [
    solid,
    arch.roof,
    ...buildLanterns(),
    buildAcrossTracks(),
    buildTiles([{ ...localRect(STREET), south: GATE }], 3.2, '#b3a48c', '#857760'),
    buildTiles([localRect(MALL_PLATFORM)], 1.6, '#a7a39a', '#7d7970'),
    ...COUNTERS.map((shop) => buildTiles([localRect(shopRect(shop))], 2.4, ...FLOORS[shop])),
    ...counters,
    inShop('capsules', machines.apart),
    place(local(GIANT_CAPSULES), giant.apart),
    inShop('phones', [
      ...buildPhoneWall(),
      // Seen from the station
      place({ x: 4.46, y: 2, z: 2.4, rotationY: -Math.PI / 2 }, [noSignal])
    ]),
    place(local(GIANT_PHONE), buildGiantPhone()),
    place(mirrorSpot, mirror.apart),
    ...cats.map((cat) => cat.group),
    ...people,
    ...signs,
    bankSign,
    ...names,
    neon,
    ...banners,
    ...tubes,
    ...MALL_VENDING.map((spot, i) =>
      place(local(spot), buildVending([0x1f3f8f, RED, CREAM][i], i))
    ),
    wanted
  ]);
  station.group.position.z -= MALL_Z;
  group.add(station.group);

  function showWanted(who: Wanted | null) {
    disposeGroup(wanted, new Set(who ? [loadTexture(avatarOf(who))] : []));
    wanted.clear();
    const poster = buildPoster(who);
    wanted.add(poster);
    if (!who) return;
    const face = glow(new THREE.PlaneGeometry(0.72, 0.72), { map: loadTexture(avatarOf(who)) });
    face.position.set(0, 0.12, 0.012);
    wanted.add(face);
  }
  showWanted(null);

  return {
    group,
    /** Its boards */
    station,
    showWanted,
    /** Stands still for who doesn't want motion */
    update(seconds: number) {
      for (const { arm, phase } of cats) arm.rotation.x = 0.45 * Math.sin(seconds * 3 + phase);
      teller.position.y = 0.02 * Math.abs(Math.sin(seconds * 2.2));
      cook.rotation.y = Math.PI + 0.5 * Math.sin(seconds * 0.9);
      banners.forEach((banner, i) => (banner.rotation.x = 0.04 * Math.sin(seconds * 0.8 + i)));
    }
  };
}

const avatarOf = ({ member }: Wanted) => member.avatar_url ?? DEFAULT_AVATAR;

/** Of who owes the most to the bank, without their face */
function buildPoster(who: Wanted | null): THREE.Mesh {
  const { canvas, context } = newCanvas(512, 712);
  context.fillStyle = '#e8d3a2';
  context.fillRect(0, 0, 512, 712);
  context.strokeStyle = '#5b3a1c';
  context.lineWidth = 8;
  context.strokeRect(20, 20, 472, 672);
  context.fillStyle = '#3a2217';
  context.textAlign = 'center';
  context.font = '900 104px Georgia, serif';
  context.fillText('WANTED', 256, 134, 440);
  context.font = `700 36px ${JAPANESE}`;
  context.fillText('指名手配', 256, 178);
  if (who) {
    context.font = '700 56px Georgia, serif';
    context.fillText(who.member.username, 256, 540, 430);
    context.font = '600 38px Georgia, serif';
    context.fillText(`Owes ${who.owed.toLocaleString('en')} chips`, 256, 596, 430);
    context.font = 'italic 28px Georgia, serif';
    context.fillText('Alive, and preferably solvent', 256, 648, 430);
  } else {
    context.font = '120px sans-serif';
    context.fillText('🐦', 256, 380);
    context.font = '700 44px Georgia, serif';
    context.fillText('Nobody, for now', 256, 520, 430);
    context.font = 'italic 30px Georgia, serif';
    context.fillText('The Bank of Pigeon remembers', 256, 580, 430);
  }
  return glow(new THREE.PlaneGeometry(1.3, 1.81), { map: canvasTexture(canvas) });
}
