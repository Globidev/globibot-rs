// The furniture in the middle of the lore museum: the lounge, the LAN party and the fountain
import * as THREE from 'three';
import { mesh } from './accessories';
import {
  COUCH_SPOTS,
  FIRE_SPOT,
  FOOSBALL_SPOT,
  FOUNTAIN_RADIUS,
  RIG_SPOTS,
  RIG_WIDTH,
  SEAT_HEIGHT,
  SEAT_WIDTH,
  SEATS_PER_COUCH,
  TREE_SPOTS
} from './city';
import {
  box,
  buildNamePlate,
  buildVoxelEmoji,
  canvasTexture,
  mergeBoxes,
  newCanvas,
  setTarget
} from './furniture';
import { TV } from './tv';
import type { Tv } from './visitors.svelte';
import type { Spot } from './geometry';

export const LEATHER = 0x24453d;
const CUSHION = 0x305a50;
const PILLOWS = [0xd97706, 0xb45309, 0xf5e6c8, 0x9f1239];
const WOOD = 0x8b5e34;
const DARK_WOOD = 0x3a2217;
const STONE = 0xb9b2a6;
const BLACK = 0x18181b;
const METAL = 0x9ca3af;
const LEAVES = 0x3f7d4a;
const WATER = 0x3f93bd;
const RIG_COLORS = [0xdc2626, 0x2563eb, 0x16a34a, 0x9333ea, 0xea580c, 0x0891b2];

export const SCREEN = { width: 1.15, height: 0.65 };
const DROP_COUNT = 90;

/** `update` moves what moves */
export function createHub() {
  const group = new THREE.Group();
  const solid = [
    ...RIG_SPOTS.map((spot, i) => place(spot, buildRig(RIG_COLORS[i % RIG_COLORS.length]))),
    ...TREE_SPOTS.map((spot) => place(spot, buildTree())),
    // In the corners, behind the couches and the desks
    ...[11.3, -11.3].map((x) => place({ x, y: 0, z: -11.4, rotationY: 0 }, buildPlant())),
    place(FIRE_SPOT, buildFirePit()),
    place({ x: 10.73, y: 0, z: -5, rotationY: 0 }, buildSideTable()),
    place({ x: 6, y: 0, z: -10.4, rotationY: 0 }, [pouf(0xb45309)]),
    place({ x: 9.3, y: 0, z: -10.2, rotationY: 0 }, [pouf(0xd6a35c)])
  ];
  const couches = mergeBoxes(COUCH_SPOTS.map((spot, i) => place(spot, buildCouch(i))));
  setTarget(couches, { type: 'couch' });
  const tv = createTv();
  group.add(mergeBoxes(solid), couches, tv.group);

  const lounge = buildNamePlate(2.4, 'The lounge', 'Chatting on Discord right now');
  lounge.position.set(TV.x, 3.4, -11.98);
  const lan = buildNamePlate(2.4, 'LAN party', 'Live from everyone here');
  lan.position.set(-7.6, 2.75, -11.98);
  group.add(lounge, lan);

  const cat = buildVoxelEmoji('🐈', { height: 0.42, voxels: 24, isStone: false });
  cat?.position.set(FIRE_SPOT.x - 1.35, 0.23, FIRE_SPOT.z + 0.75);
  cat?.rotation.set(0, 0.7, 0);
  if (cat) group.add(cat);

  const screens = RIG_SPOTS.map((spot, i) => createScreen(spot, i));
  group.add(...screens.map((screen) => screen.group));
  const fountain = createFountain();
  const moving = [createFire(), fountain, createFoosball(), createStringLights()];
  group.add(...moving.map((part) => part.group));

  return {
    group,
    screens,
    showOnTv: tv.show,
    water: fountain.water,
    /** `people` are the ones in the museum, us included */
    update(now: number, people: { x: number; z: number }[]) {
      const seconds = now / 1000;
      for (const part of moving) part.update(seconds, people);
      for (const [i, { light }] of screens.entries()) {
        light.color.setHSL((seconds / 8 + i / screens.length) % 1, 0.9, 0.55);
      }
    }
  };
}

export type Moving = {
  group: THREE.Group;
  update: (seconds: number, people: { x: number; z: number }[]) => void;
};

export function place({ x, y, z, rotationY }: Spot, parts: THREE.Object3D[]): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotationY;
  group.add(...parts);
  return group;
}

/** Not in the way of clicks, and lit by itself */
export function glow(geometry: THREE.BufferGeometry, material: THREE.MeshBasicMaterialParameters) {
  const result = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial(material));
  result.raycast = () => {};
  return result;
}

function buildCouch(index: number): THREE.Object3D[] {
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

const pouf = (color: number) => cylinder(0.32, 0.36, 0.36, [0, 0.18, 0], color);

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

function buildPlant(): THREE.Object3D[] {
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

function buildTree(): THREE.Object3D[] {
  const leaves: [number, number, number, number][] = [
    [0, 3.3, 0, 0.95],
    [0.6, 2.8, 0.25, 0.65],
    [-0.55, 2.9, -0.3, 0.7],
    [0.05, 2.7, -0.6, 0.55]
  ];
  return [
    box([1.3, 0.5, 1.3], [0, 0.25, 0], WOOD),
    box([1.16, 0.04, 1.16], [0, 0.5, 0], DARK_WOOD),
    cylinder(0.1, 0.15, 2.2, [0, 1.5, 0], 0x6b4a2f),
    ...leaves.map(([x, y, z, radius]) =>
      mesh(new THREE.SphereGeometry(radius, 9, 7), LEAVES, [x, y, z])
    )
  ];
}

/** Against a wall, like couches. Its screen is apart, see `createScreen` */
function buildRig(color: number): THREE.Object3D[] {
  const chair = new THREE.Group();
  chair.position.set(0.15, 0, 1.25);
  // Someone just got up
  chair.rotation.y = 0.7;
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
  const idle = canvasTexture(drawGame(index));
  idle.magFilter = THREE.NearestFilter;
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
function createTv() {
  const { canvas, context } = newCanvas(1024, 576);
  const texture = canvasTexture(canvas);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(TV.width, TV.height),
    new THREE.MeshBasicMaterial({ map: texture })
  );
  screen.position.z = 0.002;
  const body = mergeBoxes([
    box([TV.width + 0.08, TV.height + 0.08, 0.1], [0, 0, -0.05], BLACK),
    // The sound bar
    box([1.7, 0.1, 0.12], [0, -TV.height / 2 - 0.16, -0.05], 0x27272a)
  ]);
  const group = place({ ...TV, rotationY: 0 }, [body, screen]);
  setTarget(group, { type: 'couch' });

  let shown: Tv | null | undefined;
  return {
    group,
    show(tv: Tv | null) {
      if (tv === shown) return;
      shown = tv;
      context.fillStyle = tv ? '#4c1d95' : '#111115';
      context.fillRect(0, 0, 1024, 576);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      const lines = [
        [tv ? 'ON TWITCH NOW' : 'LOUNGE TV', '600 36px', tv ? '#c4b5fd' : '#71717a', 150],
        [tv?.channel ?? 'Nothing on', '800 104px', '#ffffff', 262],
        [tv ? `Picked by ${tv.member.username}` : '', '400 38px', '#ddd6fe', 366],
        [
          tv ? 'Take a seat to watch' : 'Take a seat to pick a channel',
          '600 38px',
          tv ? '#fcd34d' : '#a1a1aa',
          470
        ]
      ] as const;
      for (const [text, font, color, y] of lines) {
        context.font = `${font} system-ui, sans-serif`;
        context.fillStyle = color;
        context.fillText(text, 512, y, 940);
      }
      texture.needsUpdate = true;
    }
  };
}

/** Space invaders, falling blocks or a waiting screen */
function drawGame(index: number): HTMLCanvasElement {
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

function createFountain(): Moving & { water: THREE.Mesh[] } {
  // Its outline, from the ground to the top
  const outline = [
    [FOUNTAIN_RADIUS, 0],
    [FOUNTAIN_RADIUS, 0.46],
    [FOUNTAIN_RADIUS - 0.2, 0.46],
    [FOUNTAIN_RADIUS - 0.2, 0.1],
    [0.3, 0.1],
    [0.18, 0.4],
    [0.16, 0.95],
    [0.72, 1.16],
    [0.72, 1.26],
    [0.62, 1.24],
    [0.12, 1.1],
    [0.09, 1.5],
    [0, 1.56]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const stone = new THREE.Mesh(
    new THREE.LatheGeometry(outline, 32),
    new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.85, side: THREE.DoubleSide })
  );
  const pools = [
    [FOUNTAIN_RADIUS - 0.19, 0.36],
    [0.64, 1.21]
  ].map(([radius, y]) => {
    const pool = mesh(new THREE.CircleGeometry(radius, 32), WATER, [0, y, 0]);
    pool.rotation.x = -Math.PI / 2;
    pool.material.roughness = 0.15;
    return pool;
  });
  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 6, 4),
    new THREE.MeshBasicMaterial({ color: 0xd8f1ff }),
    DROP_COUNT
  );
  drops.raycast = () => {};
  // Instances are placed by `update`
  drops.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [stone, ...pools, drops]),
    water: pools,
    update(seconds) {
      for (let i = 0; i < DROP_COUNT; i++) {
        const share = (seconds * 1.1 + i * 0.618) % 1;
        // From the top into the bowl, then from the bowl into the basin
        const isTop = i % 3 === 0;
        const radius = isTop ? 0.5 * share : 0.7 + 0.42 * share;
        const y = isTop
          ? 1.55 + 1.7 * share - 2.04 * share ** 2
          : 1.25 + 0.2 * share - 1.09 * share ** 2;
        const angle = Math.floor(i / 3) * ((2 * Math.PI) / (DROP_COUNT / 3)) + (i % 3) * 0.1;
        matrix.makeTranslation(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        drops.setMatrixAt(i, matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
  };
}

/** Plays when someone is next to it */
function createFoosball(): Moving {
  const table = mergeBoxes([
    box([1.44, 0.06, 0.8], [0, 0.72, 0], DARK_WOOD),
    box([1.3, 0.02, 0.66], [0, 0.76, 0], 0x2f8f46),
    box([0.012, 0.004, 0.66], [0, 0.772, 0], 0xffffff),
    ...[-1, 1].flatMap((side) => [
      box([1.44, 0.26, 0.07], [0, 0.85, side * 0.365], WOOD),
      box([0.07, 0.26, 0.66], [side * 0.685, 0.85, 0], WOOD),
      box([0.02, 0.12, 0.22], [side * 0.645, 0.83, 0], BLACK),
      ...[-0.3, 0.3].map((z) => box([0.09, 0.7, 0.09], [side * 0.62, 0.35, z], DARK_WOOD))
    ])
  ]);
  const rods = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x, i) => {
    const isRed = [0, 1, 3].includes(i);
    const count = i === 0 || i === 5 ? 1 : 3;
    const bar = cylinder(0.01, 0.01, 1.15, [0, 0, 0], METAL);
    bar.rotation.x = Math.PI / 2;
    const handle = cylinder(0.028, 0.028, 0.14, [0, 0, isRed ? 0.6 : -0.6], BLACK);
    handle.rotation.x = Math.PI / 2;
    const rod = new THREE.Group();
    rod.position.set(x, 0.9, 0);
    rod.add(
      mergeBoxes([
        bar,
        handle,
        ...Array.from({ length: count }, (_, player) =>
          box(
            [0.035, 0.15, 0.05],
            [0, -0.035, (player - (count - 1) / 2) * 0.2],
            isRed ? 0xdc2626 : 0x2563eb
          )
        )
      ])
    );
    return rod;
  });
  const ball = mesh(new THREE.SphereGeometry(0.022, 10, 8), 0xffffff, [0, 0.795, 0]);
  let played = 0;
  let last = 0;
  return {
    group: place(FOOSBALL_SPOT, [table, ...rods, ball]),
    update(seconds, people) {
      const isPlayed = people.some(
        ({ x, z }) => Math.hypot(x - FOOSBALL_SPOT.x, z - FOOSBALL_SPOT.z) < 1.9
      );
      if (isPlayed) played += Math.min(seconds - last, 0.1);
      last = seconds;
      ball.position.x = 0.56 * Math.sin(played * 2.3);
      ball.position.z = 0.27 * Math.sin(played * 3.7);
      rods.forEach((rod, i) => {
        rod.rotation.z = 0.9 * Math.sin(played * (4 + (i % 3)) + i);
        rod.position.z = 0.06 * Math.sin(played * 2.7 + i * 1.3);
      });
    }
  };
}

/** From wall to wall above the lounge */
function createStringLights(): Moving {
  const strings = [
    [4.3, -4.3],
    [6.8, -6.8],
    [9.3, -9.3]
  ].map(
    ([x, z]) =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x, 4.1, -11.95),
        new THREE.Vector3((x + 12) / 2, 2.9, (z - 12) / 2),
        new THREE.Vector3(11.95, 4.1, z)
      )
  );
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
