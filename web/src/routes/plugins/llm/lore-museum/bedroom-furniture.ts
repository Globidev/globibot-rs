// What people decorate their bedrooms with, by the options of `CHOICES`. Everything has its back at
// z = 0 and faces +z
import * as THREE from 'three';
import { mesh } from './accessories';
import { ARMCHAIR_SEAT, BED, BEDROOM_MIRROR, KOTATSU_CUSHIONS, VANITY_STOOL } from './bedrooms';
import { box, buildVoxelEmoji, canvasTexture, newCanvas, setTarget } from './furniture';
import {
  buildBeanbag,
  buildCabinet,
  buildPlant,
  createPopcornMachine,
  buildRig,
  cylinder,
  DARK_WOOD,
  drawGame,
  glow,
  SCREEN,
  WOOD
} from './living-room';
import { madeOf } from './surfaces';
import { flare, strip } from './tailoring';

const BLACK = 0x18181b;
const METAL = 0x9ca3af;
const WHITE = 0xece7dd;
const GOLD = 0xb8862f;

/** `solid` can be merged with everything else, `apart` can't: it glows or is see-through */
export type Built = { solid?: THREE.Object3D[]; apart?: THREE.Object3D[] };

function screen(width: number, height: number, game: number, position: [number, number, number]) {
  const map = canvasTexture(drawGame(game));
  map.magFilter = THREE.NearestFilter;
  const result = glow(new THREE.PlaneGeometry(width, height), { map });
  result.position.set(...position);
  return result;
}

/** In the order of the options, the first one being nothing */
const THINGS: ((color: number) => Built)[] = [
  () => ({}),
  (color) => ({
    solid: buildRig(color),
    apart: [screen(SCREEN.width, SCREEN.height, 0, [-0.12, 1.24, 0.228])]
  }),
  (color) => {
    const game = screen(0.56, 0.42, 1, [0, 1.34, 0.53]);
    game.rotation.x = -0.25;
    const marquee = glow(new THREE.PlaneGeometry(0.66, 0.2), { color });
    marquee.position.set(0, 1.86, 0.711);
    return { solid: buildCabinet(color), apart: [game, marquee] };
  },
  () => ({ solid: buildBookshelf() }),
  (color) => ({
    solid: [
      box([1.6, 0.45, 0.42], [0, 0.225, 0.24], DARK_WOOD),
      box([1.36, 0.8, 0.05], [0, 1.02, 0.18], BLACK),
      box([0.3, 0.16, 0.2], [0, 0.54, 0.16], BLACK),
      box([0.3, 0.07, 0.22], [0.52, 0.485, 0.26], WHITE),
      ...[-0.5, -0.3].map((x) => box([0.15, 0.04, 0.1], [x, 0.47, 0.34], color))
    ],
    apart: [screen(1.28, 0.72, 0, [0, 1.02, 0.207])]
  }),
  () => buildAquarium(),
  (color) => ({ solid: buildGuitar(color) }),
  () => ({ solid: buildPiano() }),
  () => ({ solid: buildPlant().map(inward(0.45)) }),
  // Its back is the higher side
  (color) => ({
    solid: buildBeanbag(color).map((part) => {
      part.position.z = 0.55 - part.position.z;
      return part;
    })
  }),
  () => ({ apart: [createPopcornMachine({ x: 0, y: 0, z: 0.35, rotationY: 0 })] }),
  (color) => ({
    solid: [
      box([0.62, 0.95, 0.58], [0, 0.5, 0.32], WHITE),
      box([0.6, 0.015, 0.02], [0, 0.72, 0.615], METAL),
      box([0.03, 0.3, 0.04], [-0.24, 0.52, 0.63], METAL),
      ...[-0.16, 0, 0.13].map((x, i) =>
        cylinder(0.035, 0.035, 0.13, [x, 1.04, 0.3], [color, 0x16a34a, 0xfacc15][i])
      ),
      box([0.14, 0.1, 0.01], [0.1, 0.55, 0.618], color)
    ]
  }),
  () => ({ solid: buildTelescope() }),
  (color) => {
    const cat = buildVoxelEmoji('🐈', { height: 0.42, voxels: 24, isStone: false });
    cat?.position.set(0, 0.31, 0.5);
    cat?.rotation.set(0, 0.3, 0);
    return {
      solid: [
        cylinder(0.44, 0.4, 0.14, [0, 0.07, 0.5], color),
        cylinder(0.34, 0.34, 0.02, [0, 0.15, 0.5], WHITE)
      ],
      apart: cat ? [cat] : []
    };
  },
  () => buildMirror(BEDROOM_MIRROR),
  (color) => ({ solid: buildKotatsu(color) }),
  () => ({ solid: buildZenGarden() }),
  (color) => buildVendingMachine(color),
  (color) => ({ solid: buildArmor(color) }),
  (color) => buildVanity(color),
  (color) => ({ solid: buildArmchair(color) }),
  (color) => ({ solid: buildClothingRack(color) }),
  () => ({ solid: buildPlantWall() }),
  (color) => buildDollhouse(color)
];
export const buildThing = (index: number, color: number): Built => THINGS[index]?.(color) ?? {};

/** What a mirror looks like from far away. Its middle is at `y`, right in front of `z` */
export function buildMirror({
  y,
  z,
  width,
  height
}: Record<'y' | 'z' | 'width' | 'height', number>) {
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ color: 0x6b7a87 })
  );
  // The mirror that moves from one to the other is right at `z`
  glass.position.set(0, y, z - 0.012);
  setTarget(glass, { type: 'mirror' });
  const [x, top] = [width / 2 + 0.03, height / 2 + 0.03];
  const depth = 0.05;
  return {
    solid: [
      box([width + 0.12, height + 0.12, 0.02], [0, y, z - 0.03], DARK_WOOD),
      ...[-1, 1].flatMap((side) => [
        box([0.06, height + 0.12, depth], [side * x, y, z - 0.01], GOLD),
        box([width, 0.06, depth], [0, y + side * top, z - 0.01], GOLD)
      ])
    ],
    apart: [glass]
  };
}

/** On its own legs, away from walls */
export function buildStandingMirror(mirror: Parameters<typeof buildMirror>[0]) {
  const { solid, apart } = buildMirror(mirror);
  const foot = (side: number) =>
    box([0.07, 0.06, 0.42], [side * (mirror.width / 2 + 0.03), 0.03, mirror.z], GOLD);
  return { solid: [...solid, foot(-1), foot(1)], apart };
}

/** From things built around their middle to things against a wall */
const inward =
  (distance: number) =>
  (part: THREE.Object3D): THREE.Object3D => {
    part.position.z += distance;
    return part;
  };

export function buildBookshelf(): THREE.Object3D[] {
  const COLORS = [0x9f1239, 0x1d4ed8, 0xd97706, 0x166534, 0x6b21a8, 0xe7e5e4, 0x0f766e];
  const shelves = [0.08, 0.55, 1.02, 1.49, 1.96];
  const books = shelves.slice(0, 4).flatMap((y, row) =>
    Array.from({ length: 13 }, (_, i) => {
      // Some of them are missing
      if ((i * 5 + row * 7) % 11 === 0) return [];
      const height = 0.27 + ((i * 3 + row) % 4) * 0.03;
      return [
        box(
          [0.075, height, 0.24],
          [-0.55 + i * 0.092, y + 0.02 + height / 2, 0.18],
          COLORS[(i * 2 + row * 3) % COLORS.length]
        )
      ];
    }).flat()
  );
  return [
    ...shelves.map((y) => box([1.36, 0.04, 0.34], [0, y, 0.18], WOOD)),
    ...[-0.68, 0.68].map((x) => box([0.05, 2, 0.34], [x, 1, 0.18], WOOD)),
    box([1.36, 2, 0.02], [0, 1, 0.02], DARK_WOOD),
    ...books
  ];
}

function buildAquarium(): Built {
  const water = glow(new THREE.BoxGeometry(1.24, 0.56, 0.4), {
    color: 0x2aa9e0,
    transparent: true,
    opacity: 0.4,
    depthWrite: false
  });
  water.position.set(0, 1.03, 0.28);
  // Lit by the water: nothing else reaches them
  const fish = Array.from({ length: 6 }, (_, i) => {
    const color = [0xff8a2a, 0xffd23f, 0xff5c8a][i % 3];
    const body = glow(new THREE.SphereGeometry(0.05, 10, 8).scale(1.5, 1, 0.6), { color });
    body.position.set(-0.48 + i * 0.19, 0.88 + ((i * 7) % 5) * 0.075, 0.2 + ((i * 3) % 4) * 0.05);
    const tail = glow(new THREE.ConeGeometry(0.045, 0.07, 4).rotateZ(Math.PI / 2), { color });
    tail.position.x = i % 2 === 0 ? -0.09 : 0.09;
    if (i % 2 === 0) tail.rotation.y = Math.PI;
    body.add(tail);
    return body;
  });
  return {
    solid: [
      box([1.34, 0.72, 0.46], [0, 0.36, 0.28], DARK_WOOD),
      box([1.3, 0.05, 0.46], [0, 0.745, 0.28], 0xd8c08a),
      box([1.3, 0.05, 0.46], [0, 1.34, 0.28], BLACK),
      ...[-0.4, 0.1, 0.45].map((x, i) =>
        mesh(new THREE.ConeGeometry(0.05, 0.3 + i * 0.06, 5), 0x2f9e57, [x, 0.92 + i * 0.03, 0.2])
      )
    ],
    apart: [...fish, water]
  };
}

function buildGuitar(color: number): THREE.Object3D[] {
  const guitar = new THREE.Group();
  guitar.position.set(0.42, 0.06, 0.36);
  guitar.rotation.set(-0.16, 0, 0);
  const half = (radius: number, y: number) => {
    const part = cylinder(radius, radius, 0.07, [0, y, 0], color);
    part.rotation.x = Math.PI / 2;
    return part;
  };
  guitar.add(
    half(0.2, 0.2),
    half(0.15, 0.44),
    box([0.055, 0.7, 0.04], [0, 0.85, 0.03], WOOD),
    box([0.1, 0.17, 0.035], [0, 1.27, 0.02], DARK_WOOD),
    box([0.12, 0.2, 0.012], [0, 0.32, 0.042], WHITE),
    box([0.03, 0.03, 0.02], [0, 0.18, 0.045], METAL)
  );
  return [
    guitar,
    box([0.7, 0.62, 0.34], [-0.3, 0.33, 0.24], BLACK),
    box([0.62, 0.42, 0.02], [-0.3, 0.27, 0.42], 0x57534e),
    box([0.62, 0.08, 0.02], [-0.3, 0.55, 0.42], 0xb8862f),
    ...[0, 1, 2, 3].map((i) => box([0.03, 0.03, 0.02], [-0.48 + i * 0.12, 0.55, 0.435], BLACK))
  ];
}

export function buildPiano(): THREE.Object3D[] {
  return [
    box([1.45, 1.15, 0.32], [0, 0.575, 0.18], BLACK),
    box([1.45, 0.1, 0.34], [0, 0.68, 0.48], BLACK),
    box([1.3, 0.02, 0.16], [0, 0.74, 0.54], WHITE),
    ...Array.from({ length: 24 }, (_, i) =>
      i % 7 === 2 || i % 7 === 6
        ? []
        : [box([0.028, 0.02, 0.09], [-0.61 + i * 0.053, 0.755, 0.505], BLACK)]
    ).flat(),
    ...[-0.66, 0.66].map((x) => box([0.07, 0.65, 0.07], [x, 0.325, 0.6], BLACK)),
    box([0.5, 0.3, 0.02], [0, 0.98, 0.36], WHITE),
    box([0.7, 0.08, 0.32], [0, 0.48, 0.98], 0x7f1d1d),
    ...[-0.28, 0.28].map((x) => box([0.05, 0.46, 0.26], [x, 0.23, 0.98], BLACK))
  ];
}

export function buildTelescope(): THREE.Object3D[] {
  const legs = [0, 1, 2].map((i) => {
    const leg = cylinder(0.014, 0.018, 1.1, [0, 0, 0], WOOD);
    const angle = (i * 2 * Math.PI) / 3;
    leg.position.set(0.17 * Math.sin(angle), 0.52, 0.5 + 0.17 * Math.cos(angle));
    leg.rotation.set(-0.32 * Math.cos(angle), 0, 0.32 * Math.sin(angle));
    return leg;
  });
  const tube = new THREE.Group();
  tube.position.set(0, 1.12, 0.5);
  // At the stars, through the window
  tube.rotation.set(0, 0, -1.05);
  tube.add(
    cylinder(0.075, 0.065, 0.85, [0, 0.1, 0], WHITE),
    cylinder(0.085, 0.085, 0.08, [0, 0.52, 0], 0xb8862f),
    cylinder(0.03, 0.03, 0.16, [0, -0.4, 0], BLACK)
  );
  return [...legs, tube];
}

/** A low table with a warm blanket: legs go under it */
function buildKotatsu(color: number): THREE.Object3D[] {
  const light = new THREE.Color(color).offsetHSL(0, 0, 0.14).getHex();
  const Z = 0.5;
  return [
    // The blanket falls to the floor, wider down there
    box([1.3, 0.1, 0.76], [0, 0.33, Z], color),
    box([1.4, 0.16, 0.86], [0, 0.2, Z], color),
    box([1.48, 0.12, 0.94], [0, 0.06, Z], color),
    box([1.485, 0.03, 0.945], [0, 0.03, Z], light),
    ...[-0.5, -0.25, 0, 0.25, 0.5].map((x) => box([0.05, 0.1, 0.866], [x, 0.21, Z], light)),
    box([1.16, 0.045, 0.7], [0, 0.405, Z], WOOD),
    box([1.1, 0.01, 0.64], [0, 0.43, Z], DARK_WOOD),
    // Mandarins and tea
    cylinder(0.15, 0.09, 0.07, [0, 0.465, Z - 0.05], DARK_WOOD),
    ...[
      [-0.05, 0.51, -0.05],
      [0.055, 0.51, -0.06],
      [0, 0.51, 0.03],
      [0, 0.565, -0.03]
    ].map(([x, y, z]) =>
      mesh(new THREE.SphereGeometry(0.048, 10, 8), 0xf28c28, [x, y, Z + z - 0.03])
    ),
    ...[-0.36, 0.36].flatMap((x) => [
      cylinder(0.04, 0.034, 0.08, [x, 0.475, Z + 0.14], WHITE),
      cylinder(0.034, 0.034, 0.004, [x, 0.517, Z + 0.14], 0x7c9a3c)
    ]),
    ...KOTATSU_CUSHIONS.flatMap(({ x, z }) => [
      box([0.52, 0.1, 0.42], [x, 0.05, z + 0.03], light),
      box([0.05, 0.104, 0.05], [x, 0.052, z + 0.03], color)
    ])
  ];
}

/** Raked sand, stones and a tiny pine */
function buildZenGarden(): THREE.Object3D[] {
  const SAND = 0xe3d9c0;
  const STONE = 0x6f7378;
  const Z = 0.42;
  const rings = [
    { x: -0.34, z: Z - 0.06, radii: [0.17, 0.225, 0.28] },
    { x: 0.2, z: Z + 0.1, radii: [0.12, 0.17] }
  ].flatMap(({ x, z, radii }) =>
    radii.map((radius) =>
      mesh(new THREE.TorusGeometry(radius, 0.009, 4, 32).rotateX(Math.PI / 2), 0xc9bc9c, [
        x,
        0.402,
        z
      ])
    )
  );
  const stone = (x: number, z: number, size: number, height: number) => {
    const result = mesh(new THREE.SphereGeometry(size, 6, 5), STONE, [
      x,
      0.4 + height * size * 0.6,
      z
    ]);
    result.scale.y = height;
    result.rotation.y = x * 7;
    return result;
  };
  return [
    box([1.44, 0.1, 0.8], [0, 0.35, Z], DARK_WOOD),
    box([1.34, 0.02, 0.7], [0, 0.393, Z], SAND),
    ...[-0.6, 0.6].map((x) => box([0.12, 0.3, 0.6], [x, 0.15, Z], DARK_WOOD)),
    ...Array.from({ length: 9 }, (_, i) =>
      box([0.28, 0.008, 0.012], [0.5, 0.404, Z - 0.3 + i * 0.075], 0xc9bc9c)
    ),
    ...rings,
    stone(-0.36, Z - 0.08, 0.1, 1.3),
    stone(-0.25, Z + 0.01, 0.055, 0.8),
    stone(0.2, Z + 0.1, 0.07, 0.9),
    // A bridge for nobody
    ...[-0.08, 0, 0.08].map((x, i) =>
      box([0.085, 0.015, 0.12], [x - 0.02, 0.425 + (i === 1 ? 0.015 : 0), Z + 0.24], 0xa8322d)
    ),
    // The pine
    box([0.22, 0.07, 0.16], [0.46, 0.44, Z - 0.22], 0x3f5a73),
    ...[0, 1, 2].map((i) => {
      const trunk = cylinder(0.016 - i * 0.003, 0.02 - i * 0.003, 0.14, [0, 0, 0], 0x5a3a24);
      trunk.position.set(0.46 + [0, 0.035, 0.01][i], 0.53 + i * 0.115, Z - 0.22);
      trunk.rotation.z = [-0.3, 0.25, -0.1][i];
      return trunk;
    }),
    ...[
      [0.36, 0.62, 0.1],
      [0.56, 0.7, 0.11],
      [0.45, 0.84, 0.13]
    ].map(([x, y, size]) => {
      const cloud = mesh(new THREE.SphereGeometry(size, 12, 8), 0x3f7a45, [x, y, Z - 0.22]);
      cloud.scale.y = 0.45;
      return cloud;
    }),
    // Its rake, against the wall
    box([0.018, 0.7, 0.018], [-0.62, 0.74, 0.06], WOOD),
    box([0.16, 0.03, 0.02], [-0.62, 1.1, 0.06], WOOD)
  ];
}

function buildVendingMachine(color: number): Built {
  const CANS = [0xd62828, 0x2a9d8f, 0xf4a261, 0x3a86ff, 0xffd166, 0x8338ec, 0xfb5607, 0x2dc653];
  const shelves = [1.52, 1.22, 0.92];
  const window = glow(new THREE.PlaneGeometry(0.76, 0.98), { color: 0xf4fbff });
  window.position.set(0, 1.24, 0.682);
  const { canvas, context } = newCanvas(256, 48);
  context.fillStyle = `#${new THREE.Color(color).getHexString()}`;
  context.fillRect(0, 0, 256, 48);
  context.fillStyle = '#ffffff';
  context.font = 'bold 32px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('つめた〜い', 128, 26);
  const sign = glow(new THREE.PlaneGeometry(0.76, 0.14), { map: canvasTexture(canvas) });
  sign.position.set(0, 1.83, 0.712);
  // Cans are lit from behind
  const cans = shelves.flatMap((y, row) =>
    [0, 1, 2, 3, 4].map((i) => {
      const can = glow(new THREE.CylinderGeometry(0.045, 0.045, 0.17, 12), {
        color: CANS[(i * 3 + row * 2) % CANS.length]
      });
      can.position.set(-0.29 + i * 0.145, y + 0.02, 0.7);
      return can;
    })
  );
  const buttons = shelves.map((y) => {
    const row = glow(new THREE.PlaneGeometry(0.66, 0.02), { color: 0x4ade80 });
    row.position.set(0, y - 0.113, 0.758);
    return row;
  });
  return {
    solid: [
      box([0.94, 1.9, 0.66], [0, 0.99, 0.35], color),
      box([0.86, 0.06, 0.6], [0, 0.03, 0.35], BLACK),
      ...[-0.43, 0.43].map((x) => box([0.08, 1.9, 0.06], [x, 0.99, 0.7], WHITE)),
      box([0.94, 0.05, 0.08], [0, 1.73, 0.7], WHITE),
      ...shelves.map((y) => box([0.76, 0.05, 0.07], [0, y - 0.095, 0.72], WHITE)),
      // Coins of the house only
      box([0.76, 0.6, 0.04], [0, 0.4, 0.69], WHITE),
      box([0.5, 0.18, 0.02], [-0.06, 0.24, 0.715], BLACK),
      box([0.1, 0.16, 0.02], [0.28, 0.54, 0.715], METAL),
      box([0.02, 0.07, 0.01], [0.28, 0.56, 0.728], BLACK)
    ],
    apart: [window, sign, ...cans, ...buttons]
  };
}

/** Sitting on its box, with nobody in it */
function buildArmor(color: number): THREE.Object3D[] {
  const LACQUER = 0x1f1a1c;
  const Z = 0.42;
  const light = new THREE.Color(color).offsetHSL(0, 0, 0.1).getHex();
  /** Rows of plates held by laces */
  const plates = (x: number, top: number, rows: number, width: number, z: number, depth: number) =>
    Array.from({ length: rows }, (_, i) => {
      const wider = width + i * 0.014;
      const y = top - i * 0.075;
      return [
        box([wider, 0.058, depth + i * 0.008], [x, y, z], i % 2 ? color : LACQUER),
        box([wider + 0.004, 0.014, depth + i * 0.008 + 0.006], [x, y - 0.035, z], light)
      ];
    }).flat();
  const horn = (side: number) =>
    [0, 1, 2, 3].map((i) => {
      const piece = box([0.034 - i * 0.005, 0.12, 0.012], [0, 0, 0], GOLD);
      piece.position.set(side * (0.05 + i * 0.05 - i * i * 0.004), 1.72 + i * 0.095, Z + 0.17);
      piece.rotation.z = -side * (0.75 - i * 0.2);
      return piece;
    });
  return [
    box([0.72, 0.5, 0.56], [0, 0.25, Z - 0.04], DARK_WOOD),
    box([0.74, 0.03, 0.58], [0, 0.5, Z - 0.04], GOLD),
    // Skirts and legs, chest, shoulders
    ...[-0.2, 0, 0.2].flatMap((x) => plates(x, 0.78, 4, 0.17, Z + 0.12, 0.07)),
    ...[-0.17, 0.17].flatMap((x) => [
      box([0.17, 0.34, 0.14], [x, 0.22, Z + 0.28], LACQUER),
      box([0.05, 0.34, 0.016], [x, 0.22, Z + 0.355], GOLD),
      box([0.18, 0.09, 0.24], [x, 0.045, Z + 0.31], LACQUER)
    ]),
    ...plates(0, 1.24, 6, 0.44, Z, 0.27),
    box([0.2, 0.13, 0.02], [0, 1.16, Z + 0.15], GOLD),
    ...[-1, 1].flatMap((side) => [
      ...plates(side * 0.34, 1.28, 5, 0.17, Z, 0.24),
      box([0.11, 0.32, 0.13], [side * 0.34, 0.82, Z + 0.06], LACQUER),
      box([0.12, 0.1, 0.14], [side * 0.3, 0.64, Z + 0.17], color)
    ]),
    // The mask has a moustache
    box([0.22, 0.2, 0.2], [0, 1.44, Z], LACQUER),
    box([0.2, 0.11, 0.03], [0, 1.41, Z + 0.115], 0x7c1d1d),
    ...[-1, 1].map((side) => {
      const half = box([0.09, 0.025, 0.02], [side * 0.05, 1.42, Z + 0.14], WHITE);
      half.rotation.z = -side * 0.35;
      return half;
    }),
    // The helmet
    mesh(new THREE.SphereGeometry(0.19, 18, 10, 0, 2 * Math.PI, 0, Math.PI / 2), LACQUER, [
      0,
      1.54,
      Z
    ]),
    box([0.32, 0.03, 0.1], [0, 1.545, Z + 0.18], LACQUER),
    ...[0, 1, 2].map((i) =>
      box(
        [0.44 + i * 0.05, 0.045, 0.24 + i * 0.03],
        [0, 1.52 - i * 0.05, Z - 0.09],
        i % 2 ? color : LACQUER
      )
    ),
    mesh(new THREE.SphereGeometry(0.035, 10, 8), GOLD, [0, 1.73, Z]),
    ...horn(-1),
    ...horn(1)
  ];
}

const IVORY = 0xf4ece0;
const BLOSSOM = 0xe9a3b4;

/** A table with drawers, and a mirror with bulbs around it: it only looks like one */
function buildVanity(color: number): Built {
  const glass = glow(new THREE.CircleGeometry(0.33, 32), { color: 0xdfe4ea });
  glass.position.set(0, 1.28, 0.115);
  // Something to see in it
  const shine = glow(new THREE.PlaneGeometry(0.07, 0.42), { color: 0xf6f8fb });
  shine.position.set(-0.08, 1.3, 0.117);
  shine.rotation.z = -0.6;
  const bulbs = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * 2 * Math.PI + Math.PI / 10;
    const bulb = glow(new THREE.SphereGeometry(0.028, 10, 8), { color: 0xfff0cc });
    bulb.position.set(0.385 * Math.sin(angle), 1.28 + 0.385 * Math.cos(angle), 0.13);
    return bulb;
  });
  const ring = cylinder(0.43, 0.43, 0.05, [0, 1.28, 0.08], IVORY);
  ring.rotation.x = Math.PI / 2;
  const { x, z, height } = VANITY_STOOL;
  const bottle = (at: number, high: number, tint: number) => [
    cylinder(0.028, 0.034, high, [at, 0.79 + high / 2, 0.2], tint),
    cylinder(0.012, 0.012, 0.03, [at, 0.8 + high, 0.2], GOLD)
  ];
  return {
    solid: [
      ring,
      box([1.3, 0.05, 0.5], [0, 0.765, 0.27], IVORY),
      // Room for knees between the drawers
      ...[-1, 1].flatMap((side) => [
        box([0.34, 0.32, 0.44], [side * 0.46, 0.59, 0.27], IVORY),
        ...[0.51, 0.67].flatMap((y) => [
          box([0.29, 0.125, 0.012], [side * 0.46, y, 0.493], 0xe6dacb),
          mesh(new THREE.SphereGeometry(0.016, 10, 8), GOLD, [side * 0.46, y, 0.506])
        ]),
        ...[0.1, 0.44].map((leg) =>
          cylinder(0.022, 0.012, 0.44, [side * (0.32 + 0.28), 0.22, leg], GOLD)
        ),
        cylinder(0.022, 0.012, 0.44, [side * 0.32, 0.22, 0.44], GOLD)
      ]),
      // Perfumes, lipsticks, a brush, and flowers
      ...bottle(0.33, 0.09, BLOSSOM),
      ...bottle(0.42, 0.13, 0xc9b3e6),
      ...bottle(0.51, 0.07, 0xf2d58a),
      ...[0.36, 0.41, 0.46].flatMap((at, i) => [
        cylinder(0.011, 0.011, 0.05, [at, 0.815, 0.36], BLACK),
        cylinder(0.008, 0.008, 0.02, [at, 0.85, 0.36], [0xb3263f, 0xd96a6a, 0x8f1f4a][i])
      ]),
      box([0.05, 0.02, 0.12], [-0.3, 0.8, 0.4], color),
      box([0.02, 0.018, 0.12], [-0.3, 0.8, 0.29], color),
      cylinder(0.05, 0.035, 0.13, [-0.5, 0.855, 0.2], WHITE),
      ...[0, 1, 2, 3, 4].flatMap((i) => {
        const angle = i * 1.26;
        const [dx, dz] = [0.055 * Math.cos(angle), 0.055 * Math.sin(angle)];
        return [
          cylinder(0.005, 0.005, 0.14, [-0.5 + dx * 0.5, 0.96, 0.2 + dz * 0.5], 0x5f8f4e),
          mesh(new THREE.SphereGeometry(0.036, 8, 6), i % 2 ? IVORY : BLOSSOM, [
            -0.5 + dx,
            1.04 + (i % 3) * 0.02,
            0.2 + dz
          ])
        ];
      }),
      // A round stool
      ...(madeOf('fabric', [
        cylinder(0.21, 0.21, 0.09, [x, height - 0.045, z], color),
        cylinder(0.217, 0.217, 0.02, [x, height - 0.06, z], IVORY)
      ]) as THREE.Object3D[]),
      ...[0, 1, 2, 3].map((i) => {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        return strip(
          [x + dx * 0.13, height - 0.09, z + dz * 0.13],
          [x + dx * 0.19, 0, z + dz * 0.19],
          0.024,
          0.024,
          GOLD
        );
      })
    ],
    apart: [glass, shine, ...bulbs]
  };
}

/** With the back of a shell, and a small table for tea */
function buildArmchair(color: number): THREE.Object3D[] {
  const [light, dark] = [0.07, -0.07].map((by) =>
    new THREE.Color(color).offsetHSL(0, 0, by).getHex()
  );
  const { x, z, height } = ARMCHAIR_SEAT;
  // Petals of the shell, the ones in the middle the highest
  const petals = Array.from({ length: 7 }, (_, i) => {
    const angle = ((i - 3) / 3) * 0.95;
    const high = 0.72 - Math.abs(i - 3) * 0.06;
    const petal = mesh(
      new THREE.CapsuleGeometry(0.085, high - 0.17, 4, 10),
      i % 2 ? color : light,
      [x + Math.sin(angle) * 0.4, height - 0.12 + high / 2, z + 0.03 - Math.cos(angle) * 0.36]
    );
    petal.rotation.set(-0.12 * Math.cos(angle), 0, -Math.sin(angle) * 0.16);
    return petal;
  });
  return [
    ...madeOf('fabric', [
      ...petals,
      box([0.68, 0.16, 0.6], [x, height - 0.1, z + 0.02], dark),
      box([0.6, 0.1, 0.58], [x, height - 0.03, z + 0.05], color),
      ...[-1, 1].map((side) => {
        const arm = mesh(new THREE.CapsuleGeometry(0.075, 0.4, 4, 10), color, [
          x + side * 0.37,
          height + 0.12,
          z + 0.06
        ]);
        arm.rotation.x = Math.PI / 2;
        return arm;
      }),
      ...[-1, 1].map((side) =>
        box([0.12, 0.3, 0.5], [x + side * 0.37, height - 0.03, z + 0.06], color)
      )
    ]),
    ...[-1, 1].flatMap((side) =>
      [-0.22, 0.26].map((dz) => cylinder(0.022, 0.012, 0.26, [x + side * 0.28, 0.13, z + dz], GOLD))
    ),
    cylinder(0.17, 0.17, 0.02, [0.56, 0.55, 0.42], IVORY),
    cylinder(0.175, 0.175, 0.012, [0.56, 0.538, 0.42], GOLD),
    cylinder(0.014, 0.014, 0.52, [0.56, 0.27, 0.42], GOLD),
    cylinder(0.13, 0.14, 0.02, [0.56, 0.01, 0.42], GOLD),
    cylinder(0.055, 0.055, 0.008, [0.53, 0.564, 0.45], WHITE),
    cylinder(0.036, 0.026, 0.05, [0.53, 0.59, 0.45], WHITE),
    cylinder(0.03, 0.03, 0.004, [0.53, 0.614, 0.45], 0x9a5a2c),
    box([0.11, 0.022, 0.15], [0.62, 0.571, 0.36], BLOSSOM)
  ];
}

/** Dresses and coats on their hangers, shoes and hat boxes under them */
function buildClothingRack(color: number): THREE.Object3D[] {
  const CLOTHES = [0xf3ead8, 0xe0a8a4, 0x9db08c, 0x232026, 0xb9a3da, 0xd6a457, color, 0x2f4a6b];
  const Z = 0.34;
  return [
    ...[-0.66, 0.66].flatMap((x) => [
      cylinder(0.016, 0.016, 1.62, [x, 0.81, Z], GOLD),
      box([0.04, 0.03, 0.5], [x, 0.03, Z], GOLD)
    ]),
    box([1.36, 0.03, 0.03], [0, 1.62, Z], GOLD),
    box([1.32, 0.03, 0.42], [0, 0.17, Z], WOOD),
    ...CLOTHES.flatMap((cloth, i) => {
      const x = -0.5 + i * 0.143;
      const length = [0.95, 0.7, 1.05, 0.85, 0.75, 1.0, 0.8, 0.65][i];
      const isDress = i % 2 === 0;
      return [
        box([0.008, 0.06, 0.008], [x, 1.59, Z], METAL),
        strip([x, 1.56, Z], [x, 1.5, Z - 0.18], 0.012, 0.014, WOOD),
        strip([x, 1.56, Z], [x, 1.5, Z + 0.18], 0.012, 0.014, WOOD),
        // Seen from its side: shoulders, a waist, and wider below
        ...madeOf('fabric', [
          flare([0.05, 0.3], [0.06, isDress ? 0.22 : 0.36], 1.525, 1.2, cloth, [x, Z]),
          flare(
            [0.06, isDress ? 0.22 : 0.36],
            [0.1, isDress ? 0.44 : 0.38],
            1.2,
            1.525 - length,
            cloth,
            [x, Z]
          )
        ])
      ];
    }),
    ...[-0.5, -0.18].flatMap((x, i) =>
      [-0.06, 0.06].flatMap((dx) => [
        box([0.075, 0.05, 0.2], [x + dx, 0.21, Z + 0.02], [0xb3263f, BLACK][i]),
        box(
          [0.07, 0.07 + i * 0.12, 0.08],
          [x + dx, 0.24 + i * 0.05, Z - 0.05],
          [0xb3263f, BLACK][i]
        )
      ])
    ),
    cylinder(0.15, 0.15, 0.15, [0.4, 0.26, Z], color),
    cylinder(0.157, 0.157, 0.035, [0.4, 0.35, Z], IVORY),
    cylinder(0.12, 0.12, 0.11, [0.4, 0.42, Z], IVORY),
    cylinder(0.126, 0.126, 0.03, [0.4, 0.485, Z], BLOSSOM)
  ];
}

/** Shelves of plants that hang down, a monstera next to them */
function buildPlantWall(): THREE.Object3D[] {
  const GREENS = [0x4f7f46, 0x6f9e58, 0x3a6b45, 0x86ad6a];
  const POTS = [0xf4ece0, 0xc2673f, 0xe0a8a4, 0x7f8f8a];
  const shelves = [0.95, 1.4, 1.85];
  const potted = shelves.flatMap((y, row) =>
    [-0.44, -0.08, 0.3].flatMap((x, i) => {
      const at = row * 3 + i;
      const green = GREENS[at % GREENS.length];
      const leaves = Array.from({ length: 7 }, (_, leaf) => {
        const angle = leaf * 0.9 + at;
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        const part = mesh(new THREE.SphereGeometry(0.06, 7, 5), green, [
          x + dx * 0.07,
          y + 0.2 + (leaf % 3) * 0.04,
          0.19 + dz * 0.06
        ]);
        part.scale.set(1, 0.55, 0.8);
        return part;
      });
      // Every other one hangs over the edge
      const vines =
        at % 2 === 0
          ? [-0.05, 0.02, 0.08].flatMap((dx, vine) =>
              Array.from({ length: 4 + ((vine + at) % 3) }, (_, leaf) => {
                const part = mesh(new THREE.SphereGeometry(0.032, 6, 4), GREENS[(at + leaf) % 4], [
                  x + dx + (leaf % 2 ? 0.018 : -0.018),
                  y + 0.13 - leaf * 0.062,
                  0.33
                ]);
                part.scale.z = 0.5;
                return part;
              })
            )
          : [];
      return [cylinder(0.085, 0.065, 0.14, [x, y + 0.09, 0.19], POTS[at % 4]), ...leaves, ...vines];
    })
  );
  const monstera = Array.from({ length: 8 }, (_, i) => {
    const angle = i * 2.4;
    const out = 0.1 + (i % 3) * 0.05;
    const top: [number, number, number] = [
      0.55 + Math.cos(angle) * out,
      0.62 + (i % 4) * 0.13,
      0.42 + Math.sin(angle) * out
    ];
    const leaf = mesh(new THREE.SphereGeometry(0.13, 8, 5), GREENS[i % 3], top);
    leaf.scale.set(1, 0.14, 0.8);
    leaf.rotation.set(0.5 * Math.sin(angle), 0, -0.5 * Math.cos(angle));
    return [strip([0.55, 0.3, 0.42], top, 0.012, 0.012, GREENS[2]), leaf];
  }).flat();
  return [
    ...shelves.map((y) => box([1.2, 0.035, 0.28], [-0.08, y, 0.16], WOOD)),
    ...[-0.6, 0.44].map((x) => box([0.025, 1.2, 0.025], [x, 1.42, 0.03], GOLD)),
    ...potted,
    cylinder(0.17, 0.13, 0.32, [0.55, 0.16, 0.42], IVORY),
    ...monstera,
    // And its watering can
    cylinder(0.08, 0.095, 0.17, [-0.35, 0.085, 0.36], GOLD),
    strip([-0.28, 0.06, 0.36], [-0.12, 0.2, 0.36], 0.025, 0.025, GOLD),
    strip([-0.43, 0.04, 0.36], [-0.43, 0.2, 0.36], 0.018, 0.018, GOLD)
  ];
}

/** Open in the front, with people's favorite kind of rooms: small ones */
function buildDollhouse(color: number): Built {
  const Z = 0.34;
  const [FLOOR, ROOF] = [0.5, 0x6d5a78];
  const rooms = [
    { x: -0.3, y: 0.56, wall: 0xb9d0c0 },
    { x: 0.3, y: 0.56, wall: 0xf0cfa8 },
    { x: -0.3, y: 0.97, wall: 0xe7bcc6 },
    { x: 0.3, y: 0.97, wall: 0xc4bbe0 }
  ];
  const windows = [-1, 1].map((side) => {
    const lamp = glow(new THREE.SphereGeometry(0.022, 8, 6), { color: 0xffe2a0 });
    lamp.position.set(side * 0.3, side < 0 ? 0.92 : 1.33, Z);
    return lamp;
  });
  const slope = (side: number) => strip([side * 0.7, 1.34, Z], [0, 1.76, Z], 0.05, 0.6, ROOF);
  return {
    solid: [
      // Its stand
      box([1.36, 0.05, 0.56], [0, FLOOR - 0.03, Z], DARK_WOOD),
      ...[-0.58, 0.58].flatMap((x) =>
        [0.14, 0.54].map((z) => box([0.05, FLOOR - 0.05, 0.05], [x, 0.22, z], DARK_WOOD))
      ),
      ...rooms.map(({ x, y, wall }) => box([0.58, 0.4, 0.02], [x, y + 0.17, 0.12], wall)),
      ...[FLOOR + 0.03, 0.95, 1.36].map((y) => box([1.24, 0.03, 0.46], [0, y, Z], IVORY)),
      ...[-0.61, 0, 0.61].map((x) => box([0.03, 0.86, 0.46], [x, 0.94, Z], IVORY)),
      // The attic, under its roof
      flare([0.02, 0.02], [1.2, 0.02], 1.72, 1.36, color, [0, 0.13]),
      slope(-1),
      slope(1),
      box([0.12, 0.26, 0.12], [0.38, 1.66, Z - 0.08], 0xb5654a),
      // A kitchen, a bath, a bed and a piano
      box([0.4, 0.13, 0.1], [-0.32, 0.61, 0.19], WHITE),
      box([0.4, 0.015, 0.11], [-0.32, 0.683, 0.19], WOOD),
      cylinder(0.075, 0.075, 0.012, [-0.24, 0.65, 0.42], WOOD),
      cylinder(0.01, 0.01, 0.1, [-0.24, 0.6, 0.42], WOOD),
      box([0.3, 0.1, 0.15], [0.32, 0.61, 0.24], WHITE),
      box([0.26, 0.01, 0.11], [0.32, 0.662, 0.24], 0x8fd0e6),
      box([0.24, 0.07, 0.3], [-0.36, 1.0, 0.3], WHITE),
      box([0.245, 0.03, 0.2], [-0.36, 1.04, 0.35], color),
      box([0.24, 0.16, 0.02], [-0.36, 1.06, 0.145], GOLD),
      box([0.24, 0.17, 0.09], [0.32, 1.05, 0.19], BLACK),
      box([0.24, 0.02, 0.06], [0.32, 1.05, 0.26], WHITE),
      // Who lives there
      ...[
        { x: -0.1, y: 0.545, tint: 0xb3263f },
        { x: 0.14, y: 0.965, tint: 0x3f6b8f }
      ].flatMap(({ x, y, tint }) => [
        cylinder(0.018, 0.045, 0.11, [x, y + 0.055, 0.44], tint),
        mesh(new THREE.SphereGeometry(0.03, 8, 6), 0xeac0a0, [x, y + 0.135, 0.44]),
        mesh(new THREE.SphereGeometry(0.032, 8, 6), 0x4a2f1f, [x, y + 0.144, 0.43])
      ])
    ],
    apart: windows
  };
}

/** With its headboard at z = 0 */
export function buildBed(index: number, fabric: number): THREE.Object3D[] {
  const { width, length } = BED;
  const middle = length / 2;
  /** On which someone sleeps, `y` being its top */
  const bedding = (y: number, size = width): THREE.Object3D[] => {
    const blanket = new THREE.Color(fabric);
    return [
      box([size - 0.1, 0.2, length - 0.12], [0, y - 0.1, middle], WHITE),
      box([size - 0.04, 0.07, length * 0.66], [0, y + 0.01, length * 0.64], fabric),
      box(
        [size - 0.03, 0.08, 0.22],
        [0, y + 0.012, length * 0.33],
        blanket.offsetHSL(0, 0, 0.12).getHex()
      ),
      ...(size > 1.2 ? [-0.38, 0.38] : [0]).map((x) => {
        const pillow = box([0.6, 0.13, 0.36], [x, y + 0.06, 0.32], 0xffffff);
        pillow.rotation.x = 0.18;
        return pillow;
      })
    ];
  };
  const legs = (height: number, y = height / 2) =>
    [-1, 1].flatMap((side) =>
      [0.06, length - 0.06].map((z) =>
        box([0.09, height, 0.09], [side * (width / 2 - 0.05), y, z], WOOD)
      )
    );

  if (index === 1) {
    const upper = bedding(1.62, 1.3);
    return [
      ...bedding(0.55),
      ...upper,
      ...legs(1.95),
      box([width, 0.1, length], [0, 0.32, middle], WOOD),
      box([width, 0.08, length], [0, 1.4, middle], WOOD),
      // So that nobody falls off, and the way up
      box([0.05, 0.1, length], [width / 2 - 0.05, 1.88, middle], WOOD),
      box([0.05, 0.1, length], [-width / 2 + 0.05, 1.88, middle], WOOD),
      ...[0.45, 0.8, 1.15].map((y) =>
        box([0.5, 0.05, 0.05], [width / 2 - 0.4, y, length + 0.02], WOOD)
      ),
      ...[-0.25, 0.25].map((x) =>
        box([0.05, 1.8, 0.05], [width / 2 - 0.4 + x, 0.9, length + 0.02], WOOD)
      )
    ];
  }
  if (index === 2) {
    const wheels = [-1, 1].flatMap((side) =>
      [0.5, 1.8].flatMap((z) =>
        [
          [0.27, BLACK, 0.2],
          [0.14, METAL, 0.23]
        ].map(([radius, color, thickness]) => {
          const wheel = cylinder(radius, radius, thickness, [side * 0.86, 0.27, z], color);
          wheel.rotation.z = Math.PI / 2;
          return wheel;
        })
      )
    );
    const hood = box([width, 0.3, 0.5], [0, 0.4, length + 0.05], fabric);
    hood.rotation.x = 0.22;
    return [
      ...bedding(0.62, 1.5),
      box([width, 0.42, length], [0, 0.36, middle], fabric),
      ...[-1, 1].map((side) =>
        box([0.1, 0.3, length], [side * (width / 2 - 0.05), 0.62, middle], fabric)
      ),
      hood,
      // The spoiler, its number and the headlights
      box([width + 0.1, 0.07, 0.34], [0, 1.15, 0.17], fabric),
      ...[-0.6, 0.6].map((x) => box([0.08, 0.5, 0.2], [x, 0.9, 0.14], BLACK)),
      ...[-0.6, 0.6].map((x) =>
        mesh(new THREE.SphereGeometry(0.1, 12, 8), 0xfff3c4, [x, 0.42, length + 0.28])
      ),
      ...wheels
    ];
  }
  if (index === 3) {
    return [
      ...bedding(0.62),
      ...legs(2.15),
      box([width, 0.16, length], [0, 0.36, middle], WOOD),
      box([width, 1.1, 0.07], [0, 0.55, 0.03], WOOD),
      ...[0.06, length - 0.06].map((z) => box([width, 0.08, 0.08], [0, 2.15, z], WOOD)),
      ...[-1, 1].flatMap((side) => [
        box([0.08, 0.08, length], [side * (width / 2 - 0.05), 2.15, middle], WOOD),
        box([0.05, 1.5, 0.3], [side * (width / 2 - 0.05), 1.36, 0.24], fabric),
        box([0.05, 0.22, length], [side * (width / 2 - 0.05), 2.03, middle], fabric)
      ])
    ];
  }
  if (index === 4) return bedding(0.24);
  if (index === 5) {
    const light = new THREE.Color(fabric).offsetHSL(0, 0, 0.16).getHex();
    return [
      ...bedding(0.32, 1.5),
      // Low slats, and a pattern on the blanket
      ...Array.from({ length: 7 }, (_, i) =>
        box([width, 0.05, 0.2], [0, 0.09, 0.14 + i * 0.32], WOOD)
      ),
      ...[-0.6, 0, 0.6].map((x) => box([0.12, 0.07, length - 0.06], [x, 0.035, middle], DARK_WOOD)),
      ...[0.95, 1.35, 1.75].flatMap((z, row) =>
        [-0.5, -0.17, 0.17, 0.5].map((x, i) => {
          const patch = box([0.13, 0.012, 0.13], [x, 0.372, z], (row + i) % 2 ? light : WHITE);
          patch.rotation.y = Math.PI / 4;
          return patch;
        })
      ),
      // Paper lantern, not lit
      box([0.2, 0.34, 0.2], [width / 2 + 0.2, 0.2, 0.16], 0xfff1cf),
      ...[0.03, 0.37].map((y) => box([0.22, 0.03, 0.22], [width / 2 + 0.2, y, 0.16], DARK_WOOD))
    ];
  }
  if (index === 6) {
    const SHELL = 0xe9ecef;
    const inside = width / 2;
    return [
      ...bedding(0.62, 1.5),
      box([width, 0.42, length], [0, 0.21, middle], SHELL),
      box([width, 1.5, 0.08], [0, 0.75, 0.04], SHELL),
      // Open towards the room at its foot, and through its sides
      ...[-1, 1].flatMap((side) => [
        box([0.09, 0.4, length], [side * (inside - 0.045), 0.6, middle], SHELL),
        box([0.09, 0.3, length], [side * (inside - 0.045), 1.4, middle], SHELL),
        box([0.09, 0.6, 0.55], [side * (inside - 0.045), 1.0, 0.27], SHELL),
        box([0.09, 0.6, 0.2], [side * (inside - 0.045), 1.0, length - 0.1], SHELL),
        box([0.012, 0.05, length], [side * (inside + 0.004), 0.36, middle], fabric),
        box([0.02, 0.03, length - 0.7], [side * (inside - 0.1), 1.5, middle], 0xfff3c4)
      ]),
      box([width, 0.09, length], [0, 1.58, middle], SHELL),
      box([width + 0.012, 0.05, length + 0.012], [0, 1.5, middle], fabric),
      // A screen, buttons and an antenna
      box([0.5, 0.3, 0.02], [0, 1.22, 0.09], BLACK),
      ...[0xef4444, 0x22c55e, 0x38bdf8].map((color, i) =>
        box([0.045, 0.045, 0.02], [0.36 + i * 0.075, 1.15, 0.09], color)
      ),
      cylinder(0.012, 0.012, 0.35, [-0.65, 1.8, 0.2], METAL),
      mesh(new THREE.SphereGeometry(0.035, 10, 8), 0xef4444, [-0.65, 1.98, 0.2])
    ];
  }
  if (index === 7) {
    const [TOP, SHEER] = [
      2.25,
      new THREE.Color(fabric).lerp(new THREE.Color(0xffffff), 0.7).getHex()
    ];
    const half = width / 2 - 0.03;
    /** Tied to its post, wider above and below */
    const drape = (side: number, z: number) => [
      flare([0.05, 0.42], [0.07, 0.12], TOP, 1.15, SHEER, [side * half, z]),
      flare([0.07, 0.12], [0.07, 0.26], 1.15, 0.12, SHEER, [side * half, z]),
      box([0.09, 0.05, 0.14], [side * half, 1.15, z], fabric)
    ];
    return [
      ...bedding(0.62),
      box([width, 0.16, length], [0, 0.36, middle], IVORY),
      // A padded headboard
      ...[-3, -2, -1, 0, 1, 2, 3].map((i) =>
        box(
          [0.22, 1.35 - Math.abs(i) * 0.07, 0.09],
          [i * 0.225, 0.675 - Math.abs(i) * 0.035, 0.05],
          i % 2 ? fabric : SHEER
        )
      ),
      ...[-1, 1].flatMap((side) => [
        ...[0.05, length - 0.05].map((z) =>
          box([0.045, TOP, 0.045], [side * half, TOP / 2, z], GOLD)
        ),
        box([0.045, 0.045, length], [side * half, TOP, middle], GOLD),
        ...drape(side, 0.26),
        ...drape(side, length - 0.24)
      ]),
      ...[0.05, length - 0.05].map((z) => box([width, 0.045, 0.045], [0, TOP, z], GOLD)),
      // Cloth over the top, falling a bit between its bars
      ...[0, 1, 2, 3].map((i) => {
        const from = (i * length) / 4;
        const [a, b] = i % 2 ? [TOP - 0.1, TOP + 0.02] : [TOP + 0.02, TOP - 0.1];
        return strip([0, a, from], [0, b, from + length / 4], width - 0.08, 0.02, SHEER);
      }),
      // Fairy lights around it
      ...Array.from({ length: 11 }, (_, i) => {
        const share = (i / 10) * 2 - 1;
        const bulb = [share * half, TOP - 0.05 - 0.07 * Math.abs(Math.sin(share * 2 * Math.PI))];
        return mesh(new THREE.SphereGeometry(0.02, 8, 6), 0xffe9b0, [bulb[0], bulb[1], length]);
      }),
      ...[-1, 1].flatMap((side) =>
        Array.from({ length: 13 }, (_, i) =>
          mesh(new THREE.SphereGeometry(0.02, 8, 6), 0xffe9b0, [
            side * (half + 0.035),
            TOP - 0.05 - 0.07 * Math.abs(Math.sin((i / 4) * Math.PI)),
            0.05 + (i / 12) * (length - 0.1)
          ])
        )
      )
    ];
  }
  return [
    ...bedding(0.55),
    box([width + 0.06, 0.24, length], [0, 0.24, middle], WOOD),
    box([width + 0.16, 1.05, 0.08], [0, 0.525, 0.04], WOOD),
    // A bedside table with a book
    box([0.42, 0.46, 0.38], [width / 2 + 0.36, 0.23, 0.24], DARK_WOOD),
    box([0.2, 0.04, 0.14], [width / 2 + 0.36, 0.48, 0.28], fabric)
  ];
}

/** Around the middle of the room */
export function buildRug(index: number, fabric: number): THREE.Object3D[] {
  const light = new THREE.Color(fabric).lerp(new THREE.Color(0xffffff), 0.35).getHex();
  if (index === 1) {
    return [1.35, 1.1, 0.75, 0.4].map((radius, i) =>
      cylinder(radius, radius, 0.012, [0, 0.012 + i * 0.006, 0], i % 2 === 0 ? fabric : light)
    );
  }
  if (index === 2) {
    return [0, 0.25, 0.4].map((edge, i) =>
      box([2.3 - edge, 0.012, 3.2 - edge], [0, 0.012 + i * 0.006, 0], i % 2 === 0 ? fabric : light)
    );
  }
  if (index === 3) {
    return Array.from({ length: 9 }, (_, i) =>
      box([2.3, 0.014, 0.35], [0, 0.014, -1.4 + i * 0.35], i % 2 === 0 ? fabric : WHITE)
    );
  }
  if (index === 4) {
    // Tufts all over, not in rows
    return [
      cylinder(1.12, 1.16, 0.03, [0, 0.015, 0], fabric),
      ...Array.from({ length: 110 }, (_, i) => {
        const [angle, out] = [i * 2.39996, 1.14 * Math.sqrt((i + 0.5) / 110)];
        const tuft = mesh(new THREE.SphereGeometry(0.13, 7, 4), i % 3 ? light : fabric, [
          Math.cos(angle) * out,
          0.022,
          Math.sin(angle) * out
        ]);
        tuft.scale.y = 0.24 + (i % 4) * 0.03;
        return tuft;
      })
    ];
  }
  return [];
}
