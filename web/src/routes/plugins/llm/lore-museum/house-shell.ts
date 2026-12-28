// What the house is made of: its walls and windows, its terrace, and the city around it at night
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setSurface, surfaceMaterial, turnSurface } from './surfaces';
import { mesh } from './accessories';
import type { Rect } from './city';
import { wallPieces } from './geometry';
import { box, canvasTexture, flatGeometry, mergeBoxes, newCanvas, repeated } from './furniture';
import {
  DIVIDER,
  HOUSE,
  HOUSE_FURNITURE,
  HOUSE_HEIGHT,
  KITCHEN,
  KITCHEN_DOOR,
  PILLAR_SPOTS,
  DECKS,
  POOL_FURNITURE,
  PUB,
  STUDIO,
  TERRACE,
  TERRACE_DOOR
} from './house';
import { cylinder, glow, place } from './living-room';

const WALL = 0x2c3a45;
const WOOD = 0x6e4a2e;
const DARK_WOOD = 0x3a2519;
const FRAME = 0x17181c;
const STONE = 0x6f6a66;
const WINDOW_EVERY = 3;
const RAILING_HEIGHT = 1;

const WIDTH = HOUSE.right - HOUSE.left;
const DEPTH = HOUSE.south - HOUSE.north;
const HALF = HOUSE_HEIGHT / 2;

export function createShell() {
  const group = new THREE.Group();
  const solid = mergeBoxes([...buildWalls(), ...buildWindowFrames(), ...buildTerrace()]);
  const skyline = buildSkyline();
  // Not around the pools, which shine, nor below the slide
  const shaded = HOUSE_FURNITURE.filter((rect) => !POOL_FURNITURE.includes(rect));
  const walls: Rect[] = [
    { ...HOUSE, south: HOUSE.north },
    { ...HOUSE, right: HOUSE.left },
    { ...HOUSE, left: HOUSE.right, south: KITCHEN_DOOR.north },
    { ...KITCHEN, south: KITCHEN.north },
    { ...KITCHEN, left: KITCHEN.right },
    { ...STUDIO, south: STUDIO.north },
    { ...STUDIO, left: STUDIO.right }
  ];
  group.add(buildShadows([...shaded, ...walls]));
  group.add(solid, buildFloor([HOUSE, STUDIO, PUB]), buildDeck(), buildPanes(), skyline);
  const ledStrips = [
    // Right under the ceiling, along the north and the west
    [WIDTH, 0.05, 0.05, 0, HOUSE.north + 0.1, 0xff4fa3],
    [0.05, 0.05, DEPTH, HOUSE.left + 0.1, 0, 0x8b5cf6]
  ].map(([width, height, depth, x, z, color]) => {
    const strip = glow(new THREE.BoxGeometry(width, height, depth), { color });
    strip.position.set(x, HOUSE_HEIGHT - 0.12, z);
    return strip;
  });
  group.add(...ledStrips);
  return { group, skyline };
}

const SHADOW_REACH = 0.45;

/** Where little light comes, on the floor around things. Things would seem to float without it */
function buildShadows(rects: Rect[]): THREE.Mesh {
  const { canvas, context } = newCanvas(64, 64);
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const at of [0, 0.25, 0.5, 0.75, 1]) {
    gradient.addColorStop(at, `rgb(0 0 0 / ${0.6 * (1 - at) ** 2})`);
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const shadows = rects.map(({ left, right, north, south }) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 3, 3);
    const { position, uv } = geometry.attributes;
    const xs = [left - SHADOW_REACH, left, right, right + SHADOW_REACH];
    const zs = [north - SHADOW_REACH, north, south, south + SHADOW_REACH];
    // The gradient is only around, whatever the size
    const shares = [0, 0.5, 0.5, 1];
    for (let i = 0; i < position.count; i++) {
      const [column, row] = [i % 4, Math.floor(i / 4)];
      position.setXYZ(i, xs[column], 0, zs[row]);
      uv.setXY(i, shares[column], shares[row]);
    }
    return geometry;
  });
  const result = glow(mergeGeometries(shadows), {
    map: canvasTexture(canvas),
    transparent: true,
    depthWrite: false
  });
  // Above the carpets, and over what the floor mirrors
  result.position.y = 0.045;
  result.renderOrder = -1;
  return result;
}

/** Along x from `from` to `to`, or along z */
function buildWalls(): THREE.Object3D[] {
  const { left, right, north } = HOUSE;
  const eastDepth = STUDIO.north - north;
  const [studioWidth, studioDepth] = [STUDIO.right - STUDIO.left, STUDIO.south - STUDIO.north];
  const [studioX, studioZ] = [(STUDIO.left + STUDIO.right) / 2, (STUDIO.north + STUDIO.south) / 2];
  const slats = Array.from({ length: 53 }, (_, i) =>
    box([0.15, HOUSE_HEIGHT, 0.06], [-8.2 + i * 0.3, HALF, north + 0.03], WOOD)
  );
  const beams = Array.from({ length: 11 }, (_, i) =>
    box([0.26, 0.3, DEPTH], [-20 + i * 4, HOUSE_HEIGHT - 0.15, 0], DARK_WOOD)
  );
  const pillars = PILLAR_SPOTS.map(({ x, z }) => box([0.4, HOUSE_HEIGHT, 0.4], [x, HALF, z], WOOD));
  const dividerDepth = DIVIDER.south - DIVIDER.north;
  const dividerZ = (DIVIDER.south + DIVIDER.north) / 2;
  return [
    box([WIDTH + 0.4, HOUSE_HEIGHT, 0.2], [0, HALF, north - 0.1], WALL),
    box([0.2, HOUSE_HEIGHT, DEPTH], [left - 0.1, HALF, 0], WALL),
    ...wallPieces(eastDepth, HOUSE_HEIGHT, [
      {
        from: KITCHEN_DOOR.north - north,
        to: KITCHEN_DOOR.south - north,
        bottom: 0,
        top: KITCHEN_DOOR.height
      }
    ]).map(({ from, to, bottom, top }) =>
      box(
        [0.2, top - bottom, to - from],
        [right + 0.1, (bottom + top) / 2, north + (from + to) / 2],
        WALL
      )
    ),
    ...buildKitchenWalls(),
    box([0.2, HOUSE_HEIGHT, dividerDepth], [DIVIDER.x, HALF, dividerZ], WALL),
    box([0.26, HOUSE_HEIGHT, 0.12], [DIVIDER.x, HALF, DIVIDER.south], WOOD),
    box([WIDTH + 1.6, 0.3, DEPTH + 1.6], [0, HOUSE_HEIGHT + 0.15, 0], DARK_WOOD),
    // The studio
    box([studioWidth, HOUSE_HEIGHT, 0.2], [studioX + 0.1, HALF, STUDIO.north - 0.1], WALL),
    box([0.2, HOUSE_HEIGHT, studioDepth + 0.2], [STUDIO.right + 0.1, HALF, studioZ - 0.1], WALL),
    box(
      [studioWidth, 0.3, studioDepth + 1.6],
      [studioX + 0.8, HOUSE_HEIGHT + 0.15, studioZ],
      DARK_WOOD
    ),
    // The first one is where the wall of the house was
    ...[0, 4, 8, 12].map((x) =>
      box([0.26, 0.3, studioDepth], [STUDIO.left + x, HOUSE_HEIGHT - 0.15, studioZ], DARK_WOOD)
    ),
    box([studioWidth, 0.14, 0.04], [studioX, 0.07, STUDIO.north + 0.02], DARK_WOOD),
    box([0.04, 0.14, studioDepth], [STUDIO.right - 0.02, 0.07, studioZ], DARK_WOOD),
    // Skirting
    box([WIDTH, 0.14, 0.04], [0, 0.07, north + 0.08], DARK_WOOD),
    box([0.04, 0.14, DEPTH], [left + 0.02, 0.07, 0], DARK_WOOD),
    ...slats,
    ...beams,
    ...pillars
  ];
}

/** Above the sink */
const KITCHEN_WINDOW = { left: 28.6, right: 31.4, bottom: 1.5, top: 2.9 };

function buildKitchenWalls(): THREE.Object3D[] {
  const { left, right, north, south } = KITCHEN;
  const [depth, z] = [south - north, (north + south) / 2];
  // Where the north wall of the house ends
  const start = left + 0.2;
  const { bottom, top, ...sides } = KITCHEN_WINDOW;
  const [x, width] = [(sides.left + sides.right) / 2, sides.right - sides.left];
  const opening = { from: sides.left - start, to: sides.right - start, bottom, top };
  return [
    ...wallPieces(right - left, HOUSE_HEIGHT, [opening]).map((piece) =>
      box(
        [piece.to - piece.from, piece.top - piece.bottom, 0.2],
        [start + (piece.from + piece.to) / 2, (piece.bottom + piece.top) / 2, north - 0.1],
        WALL
      )
    ),
    ...[bottom, (bottom + top) / 2, top].map((y) =>
      box([width + 0.1, 0.07, 0.24], [x, y, north - 0.1], WOOD)
    ),
    ...[sides.left, x, sides.right].map((at) =>
      box([0.07, top - bottom, 0.24], [at, (bottom + top) / 2, north - 0.1], WOOD)
    ),
    box([0.2, HOUSE_HEIGHT, depth], [right + 0.1, HALF, z], WALL),
    // Between the roofs of the house and of the studio
    box([12, 0.3, 13.5], [left + 6.8, HOUSE_HEIGHT + 0.15, -9.05], DARK_WOOD),
    ...[28, 32].map((at) => box([0.26, 0.3, depth], [at, HOUSE_HEIGHT - 0.15, z], DARK_WOOD)),
    // Around the door
    box(
      [0.26, KITCHEN_DOOR.height, 0.12],
      [left + 0.1, KITCHEN_DOOR.height / 2, KITCHEN_DOOR.north],
      WOOD
    ),
    box(
      [0.26, 0.12, KITCHEN_DOOR.south - KITCHEN_DOOR.north],
      [left + 0.1, KITCHEN_DOOR.height, (KITCHEN_DOOR.north + KITCHEN_DOOR.south) / 2],
      WOOD
    )
  ];
}

/** Where glass is: from one point to another, along x or z */
const GLASS: { from: [number, number]; to: [number, number] }[] = [
  { from: [HOUSE.left, HOUSE.south], to: [TERRACE_DOOR.left, HOUSE.south] },
  { from: [TERRACE_DOOR.right, HOUSE.south], to: [HOUSE.right, HOUSE.south] },
  { from: [STUDIO.left, STUDIO.south], to: [STUDIO.right, STUDIO.south] }
];
const RAILINGS: typeof GLASS = [
  { from: [TERRACE.left, TERRACE.south], to: [TERRACE.right, TERRACE.south] },
  // The pub is in between
  { from: [TERRACE.left, TERRACE.north], to: [TERRACE.left, PUB.north] },
  { from: [TERRACE.left, PUB.south], to: [TERRACE.left, TERRACE.south] },
  { from: [TERRACE.right, TERRACE.north], to: [TERRACE.right, TERRACE.south] }
];

function buildWindowFrames(): THREE.Object3D[] {
  const along = (
    { from: [x1, z1], to: [x2, z2] }: (typeof GLASS)[number],
    y: number,
    size: number,
    color: number
  ) => box([x2 - x1 + size, size, z2 - z1 + size], [(x1 + x2) / 2, y, (z1 + z2) / 2], color);
  const posts = GLASS.flatMap(({ from: [x1, z1], to: [x2, z2] }) => {
    const count = Math.round(Math.hypot(x2 - x1, z2 - z1) / WINDOW_EVERY);
    return Array.from({ length: count + 1 }, (_, i) => {
      const share = i / count;
      const [x, z] = [x1 + (x2 - x1) * share, z1 + (z2 - z1) * share];
      return box([0.1, HOUSE_HEIGHT, 0.1], [x, HALF, z], FRAME);
    });
  });
  return [
    ...posts,
    ...GLASS.flatMap((glass) => [
      along(glass, 0.05, 0.1, FRAME),
      along(glass, 3.4, 0.07, FRAME),
      along(glass, HOUSE_HEIGHT - 0.06, 0.12, FRAME)
    ]),
    ...RAILINGS.map((railing) => along(railing, RAILING_HEIGHT, 0.06, WOOD))
  ];
}

function buildPanes(): THREE.Mesh {
  const geometry = (glass: typeof GLASS, height: number) =>
    glass.map(({ from: [x1, z1], to: [x2, z2] }) =>
      box(
        [Math.max(x2 - x1, 0.01), height, Math.max(z2 - z1, 0.01)],
        [(x1 + x2) / 2, height / 2, (z1 + z2) / 2],
        0x9ec5ff
      )
    );
  const panes = mergeBoxes([
    ...geometry(GLASS, HOUSE_HEIGHT),
    ...geometry(RAILINGS, RAILING_HEIGHT)
  ]);
  panes.material.dispose();
  panes.material = new THREE.MeshBasicMaterial({
    color: 0x9ec5ff,
    transparent: true,
    opacity: 0.07,
    depthWrite: false
  }) as unknown as THREE.MeshStandardMaterial;
  // Names and speech bubbles are see-through too, and always in front of it
  panes.renderOrder = -1;
  panes.raycast = () => {};
  return panes;
}

export function buildFloor(areas: Rect[]): THREE.Mesh {
  const { canvas, context } = newCanvas(512, 512);
  // Long planks, each a bit different
  const shades = ['#6f4a2f', '#7b5335', '#674329', '#825a3a', '#74502f', '#6b4629'];
  for (let row = 0; row < 8; row++) {
    for (let i = 0; i < 2; i++) {
      const left = i * 256 + ((row * 97) % 256);
      context.fillStyle = shades[(row * 2 + i * 3) % shades.length];
      for (const wrapped of [left, left - 512]) context.fillRect(wrapped, row * 64, 254, 62);
    }
  }
  const floor = new THREE.Mesh(
    setSurface(flatGeometry(areas, 2.8), 'wood'),
    surfaceMaterial({ map: repeated(canvas), roughness: 0.5 })
  );
  floor.userData.isFloor = true;
  return floor;
}

function buildDeck(): THREE.Mesh {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = '#4b4a4d';
  context.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    context.fillStyle = i % 2 === 0 ? '#5a5552' : '#625c58';
    context.fillRect(i * 32, 0, 30, 256);
  }
  const deck = new THREE.Mesh(
    turnSurface(setSurface(flatGeometry(DECKS, 2), 'wood')),
    surfaceMaterial({ map: repeated(canvas), roughness: 0.8 })
  );
  deck.userData.isFloor = true;
  return deck;
}

function buildTerrace(): THREE.Object3D[] {
  const planters = [-17, -5, 1.5].flatMap((at) => [
    box([2.4, 0.5, 0.6], [at, 0.25, TERRACE.south - 0.5], STONE),
    ...Array.from({ length: 6 }, (_, i) =>
      mesh(
        new THREE.SphereGeometry(0.24 + 0.05 * (i % 3), 7, 5),
        [0x2f6b45, 0x3f7d4a, 0x27573a][i % 3],
        [at - 1 + i * 0.4, 0.62, TERRACE.south - 0.5]
      )
    )
  ]);
  return [
    // What the house stands on
    box([TERRACE.right - TERRACE.left, 6, 0.4], [0, -3.02, TERRACE.south], 0x232228),
    box([0.4, 6, 46], [HOUSE.right + 0.2, -3.02, 6], 0x232228),
    box([16.4, 6, 0.4], [STUDIO.left + 8.2, -3.02, STUDIO.south], 0x232228),
    ...planters
  ];
}

const CITY_KINDS = 4;
const BUILDINGS_PER_KIND = 60;

/** The sky with its moon, and towers all around, further down than the house */
function buildSkyline(): THREE.Group {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(240, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false })
  );
  sky.renderOrder = -3;
  const matrix = new THREE.Matrix4();
  const random = THREE.MathUtils.randFloat;
  const towers = Array.from({ length: CITY_KINDS }, (_, kind) => {
    const buildings = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ map: windowsTexture() }),
      BUILDINGS_PER_KIND
    );
    // Each kind has its height, for its windows to look right
    const height = 34 + kind * 13;
    const color = new THREE.Color();
    for (let i = 0; i < BUILDINGS_PER_KIND; i++) {
      const angle = ((i + kind / CITY_KINDS) / BUILDINGS_PER_KIND) * 2 * Math.PI;
      const distance = random(95, 215);
      const width = random(9, 17);
      matrix.makeScale(width, height, width);
      matrix.setPosition(
        Math.sin(angle) * distance,
        height / 2 - 42 + random(-4, 4),
        Math.cos(angle) * distance
      );
      buildings.setMatrixAt(i, matrix);
      // The further, the more they fade into the night
      buildings.setColorAt(i, color.setScalar(1.15 - distance / 260));
    }
    buildings.frustumCulled = false;
    return buildings;
  });
  const ground = mesh(new THREE.CircleGeometry(235, 32), 0x07080f, [0, -42, 0]);
  ground.rotation.x = -Math.PI / 2;
  const hills = mergeBoxes(
    Array.from({ length: 34 }, (_, i) => {
      const isSouth = i % 2 === 0;
      const along = (i / 34) * 80 - 40;
      const height = 3 + ((i * 7) % 5) * 0.7;
      const tree = mesh(
        new THREE.ConeGeometry(height * 0.32, height, 7),
        [0x12281e, 0x16301f, 0x0f221c][i % 3],
        isSouth
          ? [along, height / 2 - 4.4, 49 + ((i * 5) % 9)]
          : [45 + ((i * 3) % 9), height / 2 - 4.4, along]
      );
      return tree;
    })
  );
  hills.name = 'trees';
  const skyline = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [sky, ground, ...towers, hills]);
  skyline.traverse((part) => (part.raycast = () => {}));
  return skyline;
}

function skyTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(2048, 1024);
  const gradient = context.createLinearGradient(0, 0, 0, 1024);
  gradient.addColorStop(0, '#060818');
  gradient.addColorStop(0.36, '#131a3d');
  gradient.addColorStop(0.47, '#3a2a5e');
  gradient.addColorStop(0.52, '#7a3f6b');
  gradient.addColorStop(0.56, '#0b0c18');
  gradient.addColorStop(1, '#05060c');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 700; i++) {
    const y = Math.random() ** 1.3 * 470;
    context.fillStyle = `rgba(255, 255, 255, ${0.25 + Math.random() * 0.65})`;
    const size = Math.random() < 0.1 ? 2.4 : 1.3;
    context.fillRect(Math.random() * 2048, y, size, size);
  }
  // In the south, above the pool
  const [x, y] = [1370, 330];
  const halo = context.createRadialGradient(x, y, 20, x, y, 130);
  halo.addColorStop(0, 'rgba(255, 240, 210, 0.4)');
  halo.addColorStop(1, 'rgba(255, 240, 210, 0)');
  context.fillStyle = halo;
  context.fillRect(x - 130, y - 130, 260, 260);
  context.fillStyle = '#fff3d6';
  context.beginPath();
  context.arc(x, y, 26, 0, 2 * Math.PI);
  context.fill();
  return canvasTexture(canvas);
}

/** Of a tower, some of them lit */
function windowsTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 512);
  context.fillStyle = '#11131f';
  context.fillRect(0, 0, 128, 512);
  const lights = ['#ffd58a', '#ffbf6b', '#ffe9c2', '#9fc4ff', '#ff9ecb'];
  for (let y = 4; y < 508; y += 8) {
    for (let x = 4; x < 124; x += 7) {
      const isLit = Math.random() < 0.28;
      context.fillStyle = isLit ? lights[Math.floor(Math.random() * lights.length)] : '#1a1d2e';
      context.fillRect(x, y, 4, 4);
    }
  }
  return canvasTexture(canvas);
}

/**
 * The light of each part of the house. Real lights, so they also color whoever walks by. The museum
 * is too far away for them
 */
export function createLamps(): THREE.PointLight[] {
  return (
    [
      // The cinema, the LAN hall, the arcade, the bossman's shop, the dining table, the studio
      [0xffa765, 34, [0, 4, -6]],
      [0x8f6bff, 60, [-16.5, 4.2, -8]],
      [0xff5fae, 40, [-17, 4, 6]],
      [0xffb878, 44, [16.5, 4.2, -5]],
      [0xffc184, 38, [15, 4, 7]],
      [0xffd9ad, 60, [33, 4.2, 6.75]],
      // The entrance and the terrace
      [0xffb26e, 34, [0, 4.2, 9]],
      [0x5fd3f0, 30, [8, 3.4, 21]],
      // The pub
      [0xffb878, 36, [-24.6, 2, 22]]
    ] as const
  ).map(([color, intensity, position]) => {
    const lamp = new THREE.PointLight(color, intensity, 24);
    lamp.position.fromArray([...position]);
    return lamp;
  });
}

/**
 * The lamp of the pub, the last one, goes to the kitchen for who is in the east of the house: nobody
 * sees both, and one more lamp would make everything slower to draw
 */
export function lightKitchen(lamp: THREE.PointLight, { x, z }: { x: number; z: number }) {
  if (z > HOUSE.south || x < 3) return;
  // Off at 9, so that nobody sees it move
  lamp.intensity *= Math.min(Math.abs(x - 9) / 6, 1);
  if (x < 9) return;
  lamp.color.set(0xffdfb8);
  lamp.position.set(30, 4.2, -7.5);
  lamp.intensity *= 1.6;
}

/** Hangs from the ceiling, above a table */
export function buildPendant(x: number, z: number, y = 2.4): THREE.Object3D[] {
  const cord = HOUSE_HEIGHT - y;
  return [
    cylinder(0.008, 0.008, cord, [x, y + cord / 2, z], FRAME),
    cylinder(0.05, 0.26, 0.2, [x, y, z], 0xb8862f)
  ];
}
