// The furniture of the house: the cinema, the LAN hall, the arcade, the dining table, the terrace
import { wrapText } from './geometry';
import { LANES, laneX, secondsLeft, type Trivia, type TriviaNow } from './trivia';
import * as THREE from 'three';
import { beatAt } from './acts';
import { mesh } from './accessories';
import { DINING_CHAIRS, RIG_CHAIR } from './chairs';
import {
  BEANBAG_SPOTS,
  BILLIARDS_SPOT,
  DANCE_FLOOR,
  DECKCHAIR_SPOTS,
  DIVIDER,
  FIRE_SPOT,
  HOUSE,
  HOUSE_HEIGHT,
  HOUSE_MIRROR,
  PAINT_TABLE,
  POPCORN_SPOT,
  POUF_HEIGHT,
  POUF_SPOTS,
  RIG_SPOTS,
  SPEAKER_POLES,
  RIG_WIDTH,
  SEAT_HEIGHT,
  SEAT_WIDTH,
  SEATS_PER_COUCH,
  MUSIC_ROOM,
  PUB,
  STUDIO,
  TABLE_SPOT,
  POOLS,
  TERRACE,
  TVS
} from './house';
import { buildPendant, createLamps, createShell } from './house-shell';
import { buildStandingMirror } from './bedroom-furniture';
import { box, buildNamePlate, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { clockText, isCelebrating, type NewYear } from './newyear';
import { isSlopOff, isSlopOffSoon, signText } from './slop-off';
import { buildSlopPlant, drawTerminal } from './slop-props';
import slopOffPoster from '$lib/assets/slop-off.webp';
import { airingOn, nextOn } from './cable';
import type { Clip } from './clips';
import type { StreamProblem } from './stream';
import type { OnTv } from './tv';
import type { Spot } from './geometry';

export const LEATHER = 0x24453d;
const CUSHION = 0x305a50;
const PILLOWS = [0xd97706, 0xb45309, 0xf5e6c8, 0x9f1239];
export const WOOD = 0x8b5e34;
export const DARK_WOOD = 0x3a2217;
export const STONE = 0xb9b2a6;
const BLACK = 0x18181b;
const METAL = 0x9ca3af;
const LEAVES = 0x3f7d4a;
const RIG_COLORS = [0xdc2626, 0x2563eb, 0x16a34a, 0x9333ea, 0xea580c, 0x0891b2];

export const SCREEN = { width: 1.15, height: 0.65 };

export const PLANT_SPOTS = [
  [-7.9, -5.6],
  [-9.2, -14.4],
  [6.6, -14.4],
  [MUSIC_ROOM.left + 0.7, 14.4],
  [23.3, -0.9],
  [STUDIO.right - 0.7, 14.3],
  [STUDIO.right - 0.7, -0.8],
  [4, 14.4],
  [-4, 14.4]
];

/** `update` moves what moves */
export function createLivingRoom() {
  const group = new THREE.Group();
  const shell = createShell();
  const solid = [
    ...buildRugs(),
    ...RIG_SPOTS.map((spot, i) => place(spot, buildRig(RIG_COLORS[i % RIG_COLORS.length]))),
    ...PLANT_SPOTS.map(([x, z], i) =>
      isSlopOff(Date.now())
        ? place({ x, y: 0, z, rotationY: 0 }, buildSlopPlant(i))
        : place({ x, y: 0, z, rotationY: x }, buildPlant())
    ),
    place(FIRE_SPOT, buildFirePit()),
    ...[-3.9, 3.9].map((x) => place({ x, y: 0, z: -4.6, rotationY: 0 }, buildSideTable())),
    ...POUF_SPOTS.map((spot, i) => place(spot, [buildPouf(i < 2 ? 0xb45309 : 0x0e7490)])),
    place(TABLE_SPOT, buildDiningTable()),
    ...BEANBAG_SPOTS.map((spot, i) => place(spot, buildBeanbag(BEANBAGS[i % BEANBAGS.length]))),
    ...DECKCHAIR_SPOTS.map((spot) => place(spot, buildDeckchair())),
    place({ ...PAINT_TABLE, y: 0, rotationY: 0 }, buildPaintTable()),
    ...PENDANTS.flatMap(([x, z]) => buildPendant(x, z)),
    // What the lights of the terrace hang from
    ...TERRACE_STRINGS.map(({ to: { x, y, z } }) =>
      cylinder(0.035, 0.045, y + 0.05, [x, (y + 0.05) / 2, z], BLACK)
    ),
    ...SPEAKER_POLES.flatMap(({ x, z }) => [
      cylinder(0.05, 0.05, 3.1, [x, 1.55, z], BLACK),
      cylinder(0.15, 0.17, 0.05, [x, 0.025, z], BLACK)
    ])
  ];
  const couches = TVS.map((tv, i) => {
    const merged = mergeBoxes(tv.couches.map((spot, k) => place(spot, buildCouch(k))));
    setTarget(merged, { type: 'couch', tv: i });
    return merged;
  });
  const mirror = buildStandingMirror({ ...HOUSE_MIRROR, z: 0 });
  const mirrorSpot = { ...HOUSE_MIRROR, y: 0 };
  const pizzas = mergeBoxes([place(TABLE_SPOT, buildPizzas())]);
  setTarget(pizzas, { type: 'pizza' });
  if (!isSlopOff(Date.now())) group.add(createPopcornMachine(POPCORN_SPOT));
  const poster = isSlopOffSoon(Date.now()) ? new THREE.TextureLoader().load(slopOffPoster) : null;
  if (poster) poster.colorSpace = THREE.SRGBColorSpace;
  // Its board hangs there on the day itself
  const hasSlopBoard = isSlopOff(Date.now());
  if (poster && !hasSlopBoard) {
    // Above the other ones, towards the cinema
    const spot = {
      x: DIVIDER.x + 0.11,
      y: 4,
      z: (DIVIDER.north + DIVIDER.south) / 2,
      rotationY: Math.PI / 2
    };
    const picture = glow(new THREE.PlaneGeometry(4, 2), { map: poster, color: 0xe0e0e0 });
    picture.position.z = 0.032;
    group.add(place(spot, [box([4.1, 2.1, 0.06], [0, 0, 0], BLACK), picture]));
  }
  const tvs = TVS.map((_, i) => createTv(i, poster));
  const lamps = createLamps();
  group.add(
    shell.group,
    mergeBoxes([...solid, place(mirrorSpot, mirror.solid)]),
    place(mirrorSpot, mirror.apart),
    ...couches,
    pizzas,
    ...tvs.map((tv) => tv.group),
    ...lamps
  );

  group.add(
    ...PENDANTS.map(([x, z]) => {
      const bulb = glow(new THREE.SphereGeometry(0.07, 10, 8), { color: 0xffe2b0 });
      bulb.position.set(x, 2.29, z);
      return bulb;
    }),
    place({ x: TVS[0].place.x, y: 4.5, z: HOUSE.north + 0.1, rotationY: 0 }, [
      buildNeon('MOVIE NIGHT', 6.4, '#ff3d9a', '#ffe3f1')
    ]),
    place({ x: TVS[1].place.x, y: 4.5, z: STUDIO.north + 0.05, rotationY: 0 }, [
      buildNeon('SECOND SCREEN', 5, '#fb923c', '#fff1e0')
    ]),
    place({ x: HOUSE.left + 0.05, y: 3.3, z: 3.5, rotationY: Math.PI / 2 }, [
      buildNeon('INSERT COIN', 3.6, '#22d3ee', '#e0fbff')
    ]),
    // Seen from the music room, whose windows are right behind it
    place({ x: (PUB.left + PUB.right) / 2 - 1.5, y: 2.2, z: PUB.north - 0.3, rotationY: Math.PI }, [
      buildNeon('THE PUB', 3.6, '#fbbf24', '#fff7dd')
    ]),
    place({ x: -16.8, y: 3.4, z: HOUSE.north + 0.05, rotationY: 0 }, [
      buildNeon('LAN PARTY', 4, '#8b5cf6', '#ede6ff')
    ]),
    ...POSTERS.flatMap((poster, i) => {
      // On both sides of the wall between the LAN hall and the cinema
      const side = i % 2 === 0 ? 1 : -1;
      if (side === 1 && hasSlopBoard) return [];
      const z = DIVIDER.north + 3 + Math.floor(i / 2) * 2.5;
      const spot = { x: DIVIDER.x + side * 0.11, y: 1.9, z, rotationY: (side * Math.PI) / 2 };
      return [place(spot, buildPoster(poster))];
    })
  );

  const lounge = buildNamePlate(2.2, 'The couches', 'Chatting on Discord right now');
  lounge.position.set(-4.4, 2.1, HOUSE.north + 0.08);
  const lan = buildNamePlate(2.2, 'Live', 'What everyone here sees');
  lan.position.set(-16.8, 2.5, HOUSE.north + 0.02);
  group.add(lounge, lan);

  const screens = RIG_SPOTS.map((spot, i) => createScreen(spot, i));
  group.add(...screens.map((screen) => screen.group));
  const danceFloor = createDanceFloor();
  const moving = [createFire(), danceFloor, createStringLights(TERRACE_STRINGS)];
  group.add(...moving.map((part) => part.group));

  return {
    group,
    screens,
    lamps,
    /** Same order as `TVS` */
    tvs,
    showTrivia: danceFloor.showTrivia,
    /** `people` are the ones in the house, us included */
    update(now: number, people: Dancer[]) {
      const seconds = now / 1000;
      for (const part of moving) part.update(seconds, people);
      for (const [i, { light }] of screens.entries()) {
        light.color.setHSL((seconds / 8 + i / screens.length) % 1, 0.9, 0.55);
      }
    }
  };
}

const BEANBAGS = [0xc2410c, 0x1d4ed8, 0x7e22ce];
const PENDANTS = [
  [TABLE_SPOT.x, TABLE_SPOT.z - 1.2],
  [TABLE_SPOT.x, TABLE_SPOT.z + 1.2],
  [BILLIARDS_SPOT.x - 0.7, BILLIARDS_SPOT.z],
  [BILLIARDS_SPOT.x + 0.7, BILLIARDS_SPOT.z]
];
/** From the house to the edge of the large pool */
const TERRACE_STRINGS = [-16, -10, -4, 2, 8, 14].map((x) => ({
  from: new THREE.Vector3(x, 4.6, TERRACE.north + 0.6),
  to: new THREE.Vector3(x + 3, 3.2, POOLS[1].north - 0.4)
}));

/** Text that glows, on whatever is behind it */
export function buildNeon(text: string, width: number, color: string, core: string): THREE.Mesh {
  const { canvas, context } = newCanvas(1408, 220);
  context.font = '800 130px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.shadowColor = color;
  for (const [blur, line, stroke] of [
    [46, 12, color],
    [22, 9, color],
    [6, 4, core]
  ] as const) {
    context.shadowBlur = blur;
    context.lineWidth = line;
    context.strokeStyle = stroke;
    context.strokeText(signText(text), 704, 112, 1280);
  }
  return glow(new THREE.PlaneGeometry(width, (width * 220) / 1408), {
    map: canvasTexture(canvas),
    transparent: true,
    depthWrite: false
  });
}

type Poster = { emoji: string; title: string; tagline: string; colors: [string, string] };
export const POSTERS: Poster[] = [
  {
    emoji: '🥙',
    title: 'THE LARGE DONER',
    tagline: 'Someone ordered it. Nobody came.',
    colors: ['#7c1d1d', '#f59e0b']
  },
  {
    emoji: '🤖',
    title: 'THE GLOBINATOR',
    tagline: "He'll be back. After a restart.",
    colors: ['#0f172a', '#dc2626']
  },
  {
    emoji: '📓',
    title: 'LORE OF THE RINGS',
    tagline: 'One book to roast them all',
    colors: ['#14321f', '#d4a53a']
  },
  {
    emoji: '🛋️',
    title: 'SLEEPLESS ON THE COUCH',
    tagline: 'They only wanted one episode',
    colors: ['#1e1b4b', '#ec4899']
  },
  {
    emoji: '🍅',
    title: 'ATTACK OF THE TOMATOES',
    tagline: 'It was a bad movie',
    colors: ['#3f0d12', '#ef4444']
  },
  {
    emoji: '🦆',
    title: 'DUCK HARD',
    tagline: 'Yippee-ki-quack',
    colors: ['#0c4a6e', '#fde047']
  }
];

export function buildPoster({ emoji, title, tagline, colors }: Poster): THREE.Object3D[] {
  const { canvas, context } = newCanvas(512, 768);
  const gradient = context.createLinearGradient(0, 0, 0, 768);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(1, colors[1]);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 768);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.font = '260px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  context.fillText(emoji, 256, 300);
  context.font = '800 62px system-ui, sans-serif';
  context.fillText(signText(title), 256, 560, 460);
  context.font = 'italic 30px Georgia, serif';
  context.fillText(tagline, 256, 625, 460);
  context.font = '600 22px system-ui, sans-serif';
  context.fillText('A MOVIE NIGHT PRODUCTION', 256, 716, 460);
  const picture = glow(new THREE.PlaneGeometry(1.2, 1.8), {
    map: canvasTexture(canvas),
    // It isn't a screen
    color: 0xc4c4c4
  });
  picture.position.z = 0.032;
  return [box([1.3, 1.9, 0.06], [0, 0, 0], BLACK), picture];
}

/** Flat, one above the other where they overlap */
function buildRugs(): THREE.Object3D[] {
  const rug = (x: number, z: number, width: number, depth: number, colors: number[]) =>
    colors.map((color, i) =>
      box([width - i * 0.5, 0.012, depth - i * 0.5], [x, 0.02 + i * 0.006, z], color)
    );
  return [
    ...rug(0, -7, 11.4, 7.6, [0x5b2333, 0x7a2f45, 0x5b2333]),
    ...rug(-15.6, -7.6, 9, 5.6, [0x231b3d, 0x32265a]),
    ...rug(17, 5.4, 4.6, 6.4, [0x7a5a35, 0x8f6c42]),
    ...rug(0, 11.4, 5, 3.4, [0x26404a, 0x33545f]),
    ...rug(29, 3, 7.4, 6.4, [0x26404a, 0x33545f, 0x26404a]),
    ...rug(34, 10.6, 7, 7, [0xe5cfa5, 0x9a4a34, 0xe5cfa5])
  ];
}

/** Whoever is around */
type Dancer = { x: number; z: number; isDancing?: boolean };
export type Moving = {
  group: THREE.Group;
  update: (seconds: number, people: Dancer[]) => void;
};

export function place({ x, y, z, rotationY }: Spot, parts: THREE.Object3D[]): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotationY;
  if (parts.length > 0) group.add(...parts);
  return group;
}

/** Not in the way of clicks, and lit by itself */
export function glow(geometry: THREE.BufferGeometry, material: THREE.MeshBasicMaterialParameters) {
  const result = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial(material));
  result.raycast = () => {};
  return result;
}

export function buildCouch(index: number): THREE.Object3D[] {
  const width = SEATS_PER_COUCH * SEAT_WIDTH;
  const pillows = [-1, 1].map((side) => {
    const pillow = box(
      [0.36, 0.36, 0.13],
      [side * (width / 2 - 0.17), 0.68, 0.36],
      PILLOWS[(index + (side + 1) / 2) % PILLOWS.length]
    );
    pillow.rotation.set(-0.25, -side * 0.35, side * 0.12);
    return pillow;
  });
  return [
    box([width, 0.3, 0.85], [0, 0.17, 0.47], LEATHER),
    box([width, 0.95, 0.2], [0, 0.5, 0.14], LEATHER),
    ...[-1, 1].map((side) =>
      box([0.16, 0.66, 0.9], [side * (width / 2 + 0.08), 0.33, 0.47], LEATHER)
    ),
    ...Array.from({ length: SEATS_PER_COUCH }, (_, seat) => {
      const x = (seat - (SEATS_PER_COUCH - 1) / 2) * SEAT_WIDTH;
      return box([SEAT_WIDTH - 0.03, 0.13, 0.66], [x, SEAT_HEIGHT - 0.065, 0.58], CUSHION);
    }),
    ...pillows
  ];
}

export const cylinder = (
  top: number,
  bottom: number,
  height: number,
  position: [number, number, number],
  color: number
) => mesh(new THREE.CylinderGeometry(top, bottom, height, 20), color, position);

export const buildPouf = (color: number) =>
  cylinder(0.3, 0.33, POUF_HEIGHT, [0, POUF_HEIGHT / 2, 0], color);

function buildFirePit(): THREE.Object3D[] {
  const logs = [0, 1, 2].map((i) => {
    const log = cylinder(0.05, 0.05, 0.7, [0, 0.36, 0], DARK_WOOD);
    log.rotation.set(Math.PI / 2 - 0.25, 0, (i * Math.PI) / 3, 'ZXY');
    return log;
  });
  return [
    cylinder(2.4, 2.4, 0.024, [0, 0.012, 0], 0xd6b98c),
    cylinder(2.15, 2.15, 0.032, [0, 0.016, 0], 0x9a4a34),
    cylinder(1.95, 1.95, 0.04, [0, 0.02, 0], 0xe5cfa5),
    mesh(new THREE.TorusGeometry(0.52, 0.12, 8, 24).rotateX(Math.PI / 2), STONE, [0, 0.3, 0]),
    cylinder(0.62, 0.55, 0.3, [0, 0.15, 0], STONE),
    cylinder(0.44, 0.44, 0.02, [0, 0.31, 0], BLACK),
    ...logs
  ];
}

function buildSideTable(): THREE.Object3D[] {
  return [
    cylinder(0.34, 0.34, 0.04, [0, 0.5, 0], WOOD),
    cylinder(0.04, 0.16, 0.48, [0, 0.24, 0], DARK_WOOD),
    ...[
      [0.12, 0.1, 0xf5f5f4],
      [-0.14, 0.02, 0x9f1239]
    ].map(([x, z, color]) => cylinder(0.045, 0.04, 0.1, [x, 0.57, z], color)),
    cylinder(0.08, 0.1, 0.16, [0.02, 0.6, -0.16], 0x305a50)
  ];
}

export function buildPlant(): THREE.Object3D[] {
  const leaves = Array.from({ length: 9 }, (_, i) => {
    const leaf = mesh(
      new THREE.ConeGeometry(0.09, 0.9, 5).translate(0, 0.45, 0),
      LEAVES,
      [0, 0.45, 0]
    );
    leaf.rotation.set(i === 0 ? 0 : 0.55 + (i % 3) * 0.12, i * 0.78, 0, 'YXZ');
    return leaf;
  });
  return [cylinder(0.26, 0.2, 0.46, [0, 0.23, 0], 0xc2673f), ...leaves];
}

export function buildCabinet(color: number): THREE.Object3D[] {
  const panel = box([0.72, 0.05, 0.36], [0, 0.98, 0.72], BLACK);
  panel.rotation.x = 0.2;
  const screen = box([0.68, 0.56, 0.05], [0, 1.34, 0.5], BLACK);
  screen.rotation.x = -0.25;
  return [
    box([0.72, 0.95, 0.8], [0, 0.475, 0.42], BLACK),
    box([0.72, 1.98, 0.4], [0, 0.99, 0.22], BLACK),
    box([0.72, 0.26, 0.7], [0, 1.86, 0.36], BLACK),
    ...[-1, 1].map((side) => box([0.04, 2, 0.78], [side * 0.38, 1, 0.41], color)),
    panel,
    screen,
    cylinder(0.012, 0.012, 0.12, [-0.2, 1.06, 0.74], METAL),
    mesh(new THREE.SphereGeometry(0.032, 10, 8), 0xdc2626, [-0.2, 1.13, 0.74]),
    ...[0.05, 0.15, 0.25].map((x, i) =>
      cylinder(0.028, 0.028, 0.03, [x, 1.01, 0.74], [0xfacc15, 0x22c55e, 0x3b82f6][i])
    )
  ];
}

function buildDiningTable(): THREE.Object3D[] {
  const chairs = [-1, 1].flatMap((side) =>
    DINING_CHAIRS.zs.flatMap((z) => [
      box([0.44, 0.06, 0.44], [side * DINING_CHAIRS.x, 0.46, z], CUSHION),
      box([0.05, 0.5, 0.44], [side * 0.93, 0.74, z], WOOD),
      ...[-0.18, 0.18].flatMap((dx) =>
        [-0.18, 0.18].map((dz) =>
          box([0.04, 0.44, 0.04], [side * DINING_CHAIRS.x + dx, 0.22, z + dz], DARK_WOOD)
        )
      )
    ])
  );
  return [
    box([1.1, 0.07, 3.7], [0, 0.74, 0], WOOD),
    ...[-1.5, 1.5].map((z) => box([0.8, 0.7, 0.1], [0, 0.35, z], DARK_WOOD)),
    ...chairs
  ];
}

function buildPizzas(): THREE.Object3D[] {
  return [-1.1, 0.2, 1.3].flatMap((z, i) => [
    box([0.44, 0.03, 0.44], [i % 2 === 0 ? -0.12 : 0.1, 0.79, z], 0xd6b88a),
    cylinder(0.19, 0.19, 0.02, [i % 2 === 0 ? -0.12 : 0.1, 0.815, z], 0xe7a83c),
    ...[0, 1.3, 2.6, 4, 5.2].map((angle) =>
      cylinder(
        0.03,
        0.03,
        0.01,
        [(i % 2 === 0 ? -0.12 : 0.1) + 0.11 * Math.cos(angle), 0.83, z + 0.11 * Math.sin(angle)],
        0xb91c1c
      )
    )
  ]);
}

export function buildBeanbag(color: number): THREE.Object3D[] {
  const seat = mesh(new THREE.SphereGeometry(0.5, 14, 10), color, [0, 0.26, 0]);
  seat.scale.set(1, 0.6, 1);
  const back = mesh(new THREE.SphereGeometry(0.36, 12, 8), color, [0, 0.5, 0.2]);
  return [seat, back];
}

/** With its pots of paint and brushes */
function buildPaintTable(): THREE.Object3D[] {
  const { width, depth } = PAINT_TABLE;
  const PAINTS = [0xdc2626, 0xf97316, 0xfacc15, 0x16a34a, 0x2563eb, 0x7c3aed, 0xec4899];
  return [
    box([width, 0.06, depth], [0, 0.87, 0], WOOD),
    ...[-1, 1].map((side) =>
      box([0.08, 0.84, depth - 0.1], [side * (width / 2 - 0.1), 0.42, 0], DARK_WOOD)
    ),
    box([width - 0.2, 0.04, depth - 0.2], [0, 0.3, 0], WOOD),
    ...PAINTS.flatMap((color, i) => {
      const [x, z] = [-1.4 + i * 0.36, i % 2 === 0 ? 0.12 : -0.12];
      return [
        cylinder(0.09, 0.09, 0.17, [x, 0.985, z], 0xd7dbe0),
        cylinder(0.08, 0.08, 0.01, [x, 1.075, z], color),
        cylinder(0.12, 0.12, 0.24, [x, 0.44, z], color)
      ];
    }),
    // Brushes in a mug
    cylinder(0.07, 0.06, 0.16, [1.35, 0.98, 0], 0x33545f),
    ...[-1, 0, 1].map((side) => {
      const brush = cylinder(0.01, 0.01, 0.34, [1.35 + side * 0.04, 1.12, side * 0.02], WOOD);
      brush.rotation.z = -side * 0.2;
      return brush;
    })
  ];
}

/** Towards the city */
function buildDeckchair(): THREE.Object3D[] {
  const CLOTH = 0xf1ece0;
  const back = box([0.62, 0.05, 0.8], [0, 0.56, -0.56], CLOTH);
  back.rotation.x = 0.75;
  return [
    box([0.62, 0.05, 1.2], [0, 0.3, 0.32], CLOTH),
    back,
    ...[-0.28, 0.28].flatMap((x) =>
      [-0.2, 0.8].map((z) => box([0.05, 0.3, 0.05], [x, 0.15, z], WOOD))
    )
  ];
}

/** To take some from, see `takePopcorn` in `scene.ts` */
export function createPopcornMachine(spot: Spot) {
  const machine = mergeBoxes([place(spot, buildPopcornMachine())]);
  setTarget(machine, { type: 'popcorn' });
  return machine;
}

export function buildPopcornMachine(): THREE.Object3D[] {
  const RED = 0xc81e1e;
  const popcorn = Array.from({ length: 40 }, (_, i) =>
    mesh(new THREE.SphereGeometry(0.045, 6, 4), i % 3 === 0 ? 0xfff6d8 : 0xfbe6a2, [
      ((i * 0.37) % 0.5) - 0.25,
      1.08 + ((i * 0.13) % 0.16),
      ((i * 0.23) % 0.4) - 0.2
    ])
  );
  return [
    box([0.7, 0.95, 0.56], [0, 0.475, 0], RED),
    box([0.72, 0.06, 0.58], [0, 1, 0], 0xfbbf24),
    ...[-0.32, 0.32].flatMap((x) =>
      [-0.25, 0.25].map((z) => box([0.04, 0.8, 0.04], [x, 1.4, z], 0xfbbf24))
    ),
    box([0.74, 0.14, 0.6], [0, 1.86, 0], RED),
    cylinder(0.11, 0.09, 0.14, [0, 1.6, 0], METAL),
    ...popcorn
  ];
}

/** Against a wall, like couches. Its screen is apart, see `createScreen` */
export function buildRig(color: number): THREE.Object3D[] {
  const chair = new THREE.Group();
  chair.position.set(RIG_CHAIR.x, 0, RIG_CHAIR.z);
  chair.rotation.y = RIG_CHAIR.yaw;
  chair.add(
    box([0.5, 0.1, 0.5], [0, 0.46, 0], BLACK),
    box([0.46, 0.62, 0.1], [0, 0.82, 0.24], BLACK),
    box([0.12, 0.62, 0.12], [0, 0.82, 0.235], color),
    box([0.07, 0.36, 0.07], [0, 0.24, 0], METAL),
    ...[0, Math.PI / 2].map((angle) => {
      const foot = box([0.55, 0.05, 0.07], [0, 0.05, 0], BLACK);
      foot.rotation.y = angle;
      return foot;
    })
  );
  return [
    box([RIG_WIDTH - 0.04, 0.05, 0.76], [0, 0.74, 0.4], DARK_WOOD),
    ...[-1, 1].map((side) =>
      box([0.05, 0.72, 0.7], [side * (RIG_WIDTH / 2 - 0.1), 0.36, 0.4], BLACK)
    ),
    box([SCREEN.width + 0.06, SCREEN.height + 0.06, 0.05], [-0.12, 1.24, 0.2], BLACK),
    box([0.08, 0.2, 0.05], [-0.12, 0.84, 0.18], BLACK),
    box([0.36, 0.02, 0.2], [-0.12, 0.775, 0.2], BLACK),
    // Keyboard, mouse and tower
    box([0.48, 0.03, 0.16], [-0.16, 0.78, 0.58], BLACK),
    box([0.44, 0.012, 0.12], [-0.16, 0.798, 0.58], color),
    box([0.07, 0.035, 0.11], [0.24, 0.783, 0.58], METAL),
    box([0.24, 0.5, 0.46], [0.66, 1.015, 0.36], BLACK),
    chair
  ];
}

/** What a rig shows: a game, or what someone sees */
function createScreen(spot: Spot, index: number) {
  const isSlop = isSlopOff(Date.now());
  const idle = canvasTexture(isSlop ? drawTerminal(index) : drawGame(index));
  if (!isSlop) idle.magFilter = THREE.NearestFilter;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    new THREE.MeshBasicMaterial({ map: idle })
  );
  screen.position.set(-0.12, 1.24, 0.228);

  const { canvas, context } = newCanvas(512, 48);
  const labelTexture = canvasTexture(canvas);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width, (SCREEN.width * 48) / 512),
    new THREE.MeshBasicMaterial({ map: labelTexture })
  );
  label.position.set(-0.12, 1.24 + SCREEN.height / 2 - 0.054, 0.231);
  label.visible = false;
  let text = '';

  // Around the tower's front, in every color
  const light = new THREE.MeshBasicMaterial();
  const strips = [0.56, 0.76].map((x) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.44, 0.01), light);
    strip.position.set(x, 1.015, 0.595);
    return strip;
  });

  return {
    group: place(spot, [screen, label, ...strips]),
    // Can't be in the picture while it's drawn on
    screen,
    light,
    /** Null for the game */
    show(picture: THREE.Texture | null, newText: string) {
      screen.material.map = picture ?? idle;
      label.visible = newText !== '';
      if (newText === text) return;
      text = newText;
      context.fillStyle = '#111827';
      context.fillRect(0, 0, 512, 48);
      context.fillStyle = '#ffffff';
      context.font = '600 30px system-ui, sans-serif';
      context.textBaseline = 'middle';
      context.fillText(text, 14, 25, 484);
      labelTexture.needsUpdate = true;
    },
    dispose: () => idle.dispose()
  };
}

/** Shows what's on, not the video itself: only whoever sits down gets that, see `watchLayout` */
function createTv(index: number, poster: THREE.Texture<HTMLImageElement> | null) {
  const { place: spot } = TVS[index];
  const { width, height } = spot;
  const { screen, show } = createTvPicture(width, height, poster);
  screen.position.z = 0.002;
  const body = mergeBoxes([
    box([width + 0.08, height + 0.08, 0.1], [0, 0, -0.05], BLACK),
    // The sound bar
    box([1.7, 0.1, 0.12], [0, -height / 2 - 0.16, -0.05], 0x27272a)
  ]);
  const group = place(spot, [body, screen]);
  setTarget(group, { type: 'couch', tv: index });
  return { group, show };
}

/** What a TV shows to who doesn't watch it. `poster` is for when nothing is on */
export function createTvPicture(
  width: number,
  height: number,
  poster: THREE.Texture<HTMLImageElement> | null = null
) {
  const { canvas, context } = newCanvas(1024, 576);
  const texture = canvasTexture(canvas);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture })
  );

  let shown: string | undefined;

  function showTrivia(trivia: TriviaNow) {
    const left = secondsLeft(trivia, performance.now());
    const text = JSON.stringify([trivia.phase, trivia.round, left, trivia.scores]);
    if (text === shown) return;
    shown = text;
    const write = (line: string, font: string, color: string, y: number, x = 512, width = 940) => {
      context.font = `${font} system-ui, sans-serif`;
      context.fillStyle = color;
      context.fillText(line, x, y, width);
    };
    context.fillStyle = '#1e1b4b';
    context.fillRect(0, 0, 1024, 576);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const { phase, round, rounds, fact, answers, right, scores } = trivia;
    if (fact === null) {
      write(phase === 'over' ? 'THE WINNERS' : 'LORE TRIVIA', '800 84px', '#fde047', 110);
      if (phase === 'ready') {
        write('Everyone on the dance floor!', '600 52px', '#ffffff', 270);
        write(`${left}`, '900 130px', '#ffffff', 420);
      }
      if (phase === 'over') {
        const best = scores.slice(0, 5);
        if (best.length === 0) write('Nobody played', '600 52px', '#ffffff', 290);
        best.forEach(({ member, points }, i) =>
          write(`${member.username}  ${points}`, '700 52px', '#ffffff', 220 + i * 70)
        );
      }
      texture.needsUpdate = true;
      return;
    }
    write(`Whose lore is this?  ${round}/${rounds}`, '700 38px', '#c4b5fd', 44, 440, 800);
    write(`${left}`, '900 60px', left <= 5 ? '#f87171' : '#ffffff', 48, 950, 120);
    // As big as fits
    let size = 58;
    let lines: string[];
    do {
      size -= 4;
      context.font = `700 ${size}px system-ui, sans-serif`;
      lines = wrapText(fact, 940, (line) => context.measureText(line).width);
    } while (lines.length * size * 1.2 > 280 && size > 26);
    lines.forEach((line, i) =>
      write(line, `700 ${size}px`, '#ffffff', 230 + (i - (lines.length - 1) / 2) * size * 1.2)
    );
    answers.forEach(({ username }, lane) => {
      const [x, y] = [262 + (lane % 2) * 500, 428 + Math.floor(lane / 2) * 84];
      context.globalAlpha = right === null || right === lane ? 1 : 0.2;
      context.fillStyle = LANES[lane].color;
      context.fillRect(x - 240, y - 34, 480, 68);
      write(`${LANES[lane].letter}  ${username}`, '800 40px', '#0a0a0a', y, x, 450);
    });
    context.globalAlpha = 1;
    texture.needsUpdate = true;
  }

  return {
    screen,
    /** `newYear` is only shown when nothing else is on, and `trivia` instead of everything.
     * `reel` is instead of the countdown, see `new-year-reel.ts` */
    show(
      tv: OnTv | null,
      clips: Clip[],
      isWatching: boolean,
      newYear: NewYear | null,
      trivia: TriviaNow | null,
      problem: StreamProblem | null,
      reel: THREE.Texture | null
    ) {
      const isReel = reel !== null && !trivia && !tv && clips.length === 0;
      screen.material.map = isReel ? reel : texture;
      if (isReel) return;
      if (trivia) {
        showTrivia(trivia);
        return;
      }
      const party = tv ? null : newYear;
      // Once it's loaded
      const ad = tv || party || clips.length > 0 ? null : poster?.image;
      const lines = party
        ? newYearLines(party, isWatching)
        : ad
          ? posterLines(isWatching)
          : tvLines(tv, clips, isWatching, problem);
      const text = JSON.stringify(lines);
      if (text === shown) return;
      shown = text;
      context.fillStyle = tv ? '#4c1d95' : party ? '#1b1440' : '#111115';
      context.fillRect(0, 0, 1024, 576);
      if (ad) context.drawImage(ad, 0, 0, 1024, (1024 * ad.height) / ad.width);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      for (const [text, font, color, y] of lines) {
        context.font = `${font} system-ui, sans-serif`;
        context.fillStyle = color;
        context.fillText(text, 512, y, 940);
      }
      texture.needsUpdate = true;
    }
  };
}

type TvLine = [text: string, font: string, color: string, y: number];

const shorten = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** What's wrong, then what to do. Also on our phone */
export const PROBLEMS: Record<StreamProblem, [string, string, string]> = {
  format: ["This browser can't play this video (H.264)", 'Try Chrome, Edge or Safari', ''],
  blocked: [
    "The video can't get to your browser",
    'A VPN or a privacy extension can block it (WebRTC).',
    'Turn it off for this site, or try another browser'
  ],
  stuck: [
    'The video arrives, but your browser shows nothing',
    'Reload the page. If it comes back,',
    'try Chrome, Edge or Safari'
  ],
  autoplay: [
    'Your browser blocks videos that start alone',
    'Allow autoplay for this site in its settings,',
    'then reload the page'
  ],
  login: ["You're logged out", 'Reload the page and log in again', ''],
  server: [
    'The server refuses to send it',
    "It tries again by itself. If it doesn't work,",
    'reload the page'
  ]
};

/** `clips` are the ones in the queue */
function tvLines(
  tv: OnTv | null,
  clips: Clip[],
  isWatching: boolean,
  problem: StreamProblem | null
): TvLine[] {
  const hint =
    clips.length > 0
      ? isWatching
        ? 'Play them from the queue'
        : 'Take a seat to watch them'
      : isWatching
        ? 'Pick a channel below, or add a clip'
        : 'Take a seat to pick a channel';
  const watchHint = isWatching ? '' : 'Take a seat to watch';
  // Until its picture is there
  if (tv?.site === 'house' && problem) {
    const [title, ...hints] = PROBLEMS[problem];
    return [
      [`${shorten(tv.name, 24)} is live, but…`, '600 40px', '#fca5a5', 130],
      [title, '800 48px', '#ffffff', 245],
      ...hints.map((hint, i): TvLine => [hint, '500 38px', '#fcd34d', 350 + i * 56])
    ];
  }
  if (tv?.site === 'house') {
    return [
      ['LIVE FROM THE HOUSE', '600 36px', '#fca5a5', 170],
      [shorten(tv.name, 24), '800 104px', '#ffffff', 285],
      ['Tuning in…', '400 38px', '#ddd6fe', 395]
    ];
  }
  if (tv?.site === 'cable') {
    const now = Date.now();
    const show = airingOn(tv.cable, now)?.show;
    const next = nextOn(tv.cable, now);
    return [
      [`CABLE${tv.cable ? ` ${tv.cable.dial}` : ''}`, '600 36px', '#c4b5fd', 120],
      [shorten(tv.name, 24), '800 84px', '#ffffff', 225],
      [show ? shorten(show.title, 44) : 'Back in a moment', '500 42px', '#ddd6fe', 325],
      [show ? '' : next ? `Next: ${shorten(next.title, 38)}` : '', '400 36px', '#a5f3fc', 390],
      [isWatching ? 'via Spelunkr' : watchHint, '600 38px', '#fcd34d', 480]
    ];
  }
  const waiting = `${clips.length} clip${clips.length > 1 ? 's' : ''} waiting`;
  const [next] = clips;
  const nextLine = next
    ? `Next: ${shorten(next.title, 34)}${clips.length > 1 ? ` (+${clips.length - 1})` : ''}`
    : '';
  if (tv?.isClip) {
    return [
      ['CLIP QUEUE', '600 36px', '#c4b5fd', 110],
      [shorten(tv.name, 40), '800 56px', '#ffffff', 210],
      [`Added by ${tv.member.username}`, '400 38px', '#ddd6fe', 296],
      [nextLine, '400 36px', '#a5f3fc', 382],
      [watchHint, '600 38px', '#fcd34d', 480]
    ];
  }
  return [
    [tv ? 'ON TWITCH NOW' : 'MOVIE NIGHT', '600 36px', tv ? '#c4b5fd' : '#71717a', 150],
    [tv?.name ?? (next ? waiting : 'Nothing on'), '800 104px', '#ffffff', 262],
    [tv ? `Picked by ${tv.member.username}` : '', '400 38px', '#ddd6fe', 366],
    [tv ? watchHint : hint, '600 38px', tv ? '#fcd34d' : '#a1a1aa', 470]
  ];
}

/** Under the poster, which has the date */
const posterLines = (isWatching: boolean): TvLine[] => [
  [
    isWatching ? 'Pick a channel below, or add a clip' : 'Take a seat to pick a channel',
    '600 34px',
    '#a1a1aa',
    544
  ]
];

function newYearLines(newYear: NewYear, isWatching: boolean): TvLine[] {
  const { year, next, latest } = newYear;
  if (latest && (isCelebrating(newYear) || !next)) {
    return [
      ['HAPPY NEW YEAR', '600 52px', '#fcd34d', 140],
      [`${year}`, '800 200px', '#ffffff', 290],
      [`It's midnight in ${latest.city}`, '400 40px', '#ddd6fe', 450]
    ];
  }
  if (!next) return [];
  return [
    [`${year} IN ${next.city.toUpperCase()} IN`, '600 48px', '#fcd34d', 130],
    [clockText(next.seconds), '800 170px', '#ffffff', 280],
    ['Fireworks on the terrace at midnight', '400 40px', '#ddd6fe', 410],
    [isWatching ? '' : 'Take a seat to pick a channel', '600 34px', '#a1a1aa', 490]
  ];
}

/** Space invaders, falling blocks or a waiting screen */
export function drawGame(index: number): HTMLCanvasElement {
  const { canvas, context } = newCanvas(160, 90);
  context.fillStyle = '#0b1020';
  context.fillRect(0, 0, 160, 90);
  if (index % 3 === 0) {
    const invader = ['0010100', '0111110', '1101011', '1111111', '1011101', '0100010'];
    for (let i = 0; i < 24; i++) {
      context.fillStyle = ['#f472b6', '#4ade80', '#38bdf8'][Math.floor(i / 8)];
      const [left, top] = [20 + (i % 8) * 15, 12 + Math.floor(i / 8) * 13];
      invader.forEach((row, y) =>
        [...row].forEach((pixel, x) => {
          if (pixel === '1') context.fillRect(left + x, top + y, 1, 1);
        })
      );
    }
    context.fillStyle = '#facc15';
    context.fillRect(74, 78, 13, 4);
    context.fillRect(79, 75, 3, 3);
    context.fillRect(80, 60, 1, 6);
  } else if (index % 3 === 1) {
    context.fillStyle = '#1f2937';
    context.fillRect(50, 3, 60, 84);
    const heights = [4, 5, 3, 3, 6, 5, 0, 4, 5, 3];
    const colors = ['#ef4444', '#22c55e', '#3b82f6', '#eab308', '#a855f7'];
    const block = (column: number, row: number, color: string) => {
      context.fillStyle = color;
      context.fillRect(50 + column * 6, 81 - row * 6, 5, 5);
    };
    heights.forEach((height, column) => {
      for (let row = 0; row < height; row++) {
        block(column, row, colors[(column * 2 + row * 3) % colors.length]);
      }
    });
    for (let row = 8; row < 12; row++) block(6, row, '#22d3ee');
  } else {
    context.fillStyle = '#facc15';
    context.textAlign = 'center';
    context.font = '700 26px monospace';
    context.fillText('LORE', 80, 40);
    context.fillStyle = '#e5e7eb';
    context.font = '9px monospace';
    context.fillText('Waiting for player 2…', 80, 64);
  }
  return canvas;
}

function createFire(): Moving {
  const { x, z } = FIRE_SPOT;
  const { canvas, context } = newCanvas(128, 128);
  const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 150, 50, 0.32)');
  gradient.addColorStop(1, 'rgba(255, 120, 30, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const halo = glow(new THREE.CircleGeometry(3, 32), {
    map: canvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;

  const flames = Array.from({ length: 7 }, (_, i) => {
    const isInner = i >= 4;
    const height = isInner ? 0.42 : 0.62;
    const flame = glow(
      new THREE.ConeGeometry(isInner ? 0.1 : 0.15, height, 7).translate(0, height / 2, 0),
      { color: isInner ? 0xffe08a : 0xff8a1f, transparent: true, opacity: 0.85 }
    );
    const angle = i * 2.4;
    const radius = i === 0 ? 0 : isInner ? 0.1 : 0.17;
    flame.position.set(Math.cos(angle) * radius, 0.34, Math.sin(angle) * radius);
    return flame;
  });
  return {
    group: place({ x, y: 0, z, rotationY: 0 }, [halo, ...flames]),
    update(seconds) {
      flames.forEach((flame, i) => {
        const flicker = Math.sin(seconds * (7 + i) + i * 1.7) + Math.sin(seconds * 13 + i * 4);
        flame.scale.y = 1 + flicker * 0.16;
        flame.rotation.z = Math.sin(seconds * 3 + i) * 0.1;
      });
      halo.material.opacity = 0.8 + 0.12 * Math.sin(seconds * 9) * Math.sin(seconds * 5.3);
    }
  };
}

/** Lights up under whoever is on it, under a disco ball */
function createDanceFloor(): Moving & { showTrivia: (trivia: Trivia | null) => void } {
  const { x, z, columns, rows, tile } = DANCE_FLOOR;
  const tiles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(tile - 0.05, 0.03, tile - 0.05),
    new THREE.MeshBasicMaterial(),
    columns * rows
  );
  tiles.raycast = () => {};
  const matrix = new THREE.Matrix4();
  const spots = Array.from({ length: columns * rows }, (_, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const spot = {
      x: (column - (columns - 1) / 2) * tile,
      z: (row - (rows - 1) / 2) * tile,
      column,
      row
    };
    tiles.setMatrixAt(i, matrix.makeTranslation(spot.x, 0.02, spot.z));
    return spot;
  });
  const frame = box([columns * tile + 0.2, 0.02, rows * tile + 0.2], [0, 0.01, 0], BLACK);
  const ball = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 3),
    new THREE.MeshStandardMaterial({
      color: 0xe5e7eb,
      metalness: 0.35,
      roughness: 0.25,
      flatShading: true
    })
  );
  ball.position.y = HOUSE_HEIGHT - 1.3;
  const cord = cylinder(0.01, 0.01, 0.9, [0, HOUSE_HEIGHT - 0.45, 0], BLACK);
  const color = new THREE.Color();
  // Behind the far end of each lane, for who looks at the TV
  const signs = LANES.map((_, lane) => {
    const { canvas, context } = newCanvas(512, 192);
    const texture = canvasTexture(canvas);
    const sign = glow(new THREE.PlaneGeometry(1.7, 0.64), { map: texture });
    sign.position.set(laneX(lane), 2.75, (-rows * tile) / 2 - 1.4);
    sign.visible = false;
    return { sign, context, texture };
  });
  const colors = LANES.map((lane) => new THREE.Color(lane.color));
  let trivia: Trivia | null = null;
  let shownAnswers = '';
  // How far each lane is gone, from 0 to 1
  const gone = LANES.map(() => 0);
  let before = 0;

  function drawSigns() {
    const answers = trivia?.answers ?? [];
    const json = JSON.stringify([answers, trivia?.right]);
    if (json === shownAnswers) return;
    shownAnswers = json;
    signs.forEach(({ sign, context, texture }, lane) => {
      const { letter, color } = LANES[lane];
      const right = trivia?.right ?? null;
      sign.visible = answers.length > 0 && (right === null || right === lane);
      if (!sign.visible) return;
      context.fillStyle = color;
      context.fillRect(0, 0, 512, 192);
      context.fillStyle = '#0a0a0a';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = '900 84px system-ui, sans-serif';
      context.fillText(letter, 256, 54);
      context.font = '700 62px system-ui, sans-serif';
      context.fillText(answers[lane].username, 256, 140, 480);
      texture.needsUpdate = true;
    });
  }

  return {
    group: place({ x, y: 0, z, rotationY: 0 }, [
      frame,
      tiles,
      ball,
      cord,
      ...signs.map(({ sign }) => sign)
    ]),
    showTrivia(newTrivia) {
      trivia = newTrivia;
      drawSigns();
    },
    update(seconds, people) {
      // The clock stands still for who doesn't want motion: the lanes go at once
      const change = seconds === 0 ? 1 : Math.max(seconds - before, 0) * 2.5;
      before = seconds;
      const right = trivia?.right ?? null;
      gone.forEach((share, lane) => {
        const isGone = right !== null && lane !== right;
        gone[lane] = THREE.MathUtils.clamp(share + (isGone ? change : -change), 0, 1);
      });
      ball.rotation.y = seconds * 0.5;
      // Goes out from who dances, with the beat
      const pulse = seconds === 0 ? 0 : 1 - (beatAt(Date.now()) % 1);
      spots.forEach((spot, i) => {
        const lit = people.map((person) => {
          const reach = person.isDancing ? 1.6 + 1.4 * pulse ** 2 : 1.6;
          return 1 - Math.hypot(person.x - x - spot.x, person.z - z - spot.z) / reach;
        });
        const near = Math.max(0, ...lit);
        // Slow waves, nothing that flashes
        const wave = Math.sin(seconds * 0.8 + spot.column * 0.7 + Math.sin(spot.row * 1.3));
        const hue = (0.72 + seconds * 0.03 + spot.column * 0.035 + spot.row * 0.05) % 1;
        color.setHSL(hue, 0.85, 0.2 + 0.09 * wave + 0.4 * near);
        const lane = Math.floor((spot.column / columns) * LANES.length);
        if (trivia?.fact != null) {
          color.copy(colors[lane]).multiplyScalar(0.45 + 0.08 * wave + 0.45 * near);
        }
        tiles.setColorAt(i, color);
        // Under the frame, which is black
        matrix.makeTranslation(spot.x, 0.02 - gone[lane] ** 2, spot.z);
        tiles.setMatrixAt(i, matrix);
      });
      tiles.instanceMatrix.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    }
  };
}

/** They hang a bit lower in their middle */
export function createStringLights(ends: { from: THREE.Vector3; to: THREE.Vector3 }[]): Moving {
  const strings = ends.map(({ from, to }) => {
    const middle = from.clone().lerp(to, 0.5);
    middle.y = Math.min(from.y, to.y) - 0.8;
    return new THREE.QuadraticBezierCurve3(from, middle, to);
  });
  const wires = strings.map((string) =>
    mesh(new THREE.TubeGeometry(string, 20, 0.01, 4), BLACK, [0, 0, 0])
  );
  const bulbs = strings.flatMap((string) =>
    string.getSpacedPoints(Math.round(string.getLength() / 0.6)).slice(1, -1)
  );
  const lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    bulbs.length
  );
  lights.raycast = () => {};
  const matrix = new THREE.Matrix4();
  bulbs.forEach(({ x, y, z }, i) => lights.setMatrixAt(i, matrix.makeTranslation(x, y - 0.06, z)));
  const color = new THREE.Color();
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [mergeBoxes(wires), lights]),
    update(seconds) {
      for (let i = 0; i < bulbs.length; i++) {
        lights.setColorAt(i, color.setHSL(0.11, 1, 0.68 + 0.1 * Math.sin(seconds * 1.3 + i * 2.1)));
      }
      if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
    }
  };
}
