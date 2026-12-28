// What the arena is made of: a square at night with the city around it, the bowling alley, the lamps
// of the circuit, and what isn't open yet. Everything is placed from the middle of it
import * as THREE from 'three';
import { buildDoner, mesh } from './accessories';
import {
  ACTIVITIES,
  ALLEY,
  ALLEY_COUCHES,
  ALLEY_MIDDLE,
  ARENA_Z,
  AVENUE_BENCHES,
  BALL_RETURN,
  BALL_RETURNS,
  CIRCUIT,
  CIRCUIT_HALL,
  directionOf,
  fromExit,
  GROUNDS,
  LAMP_POSTS,
  LANE_EVERY,
  LANE_SPOTS,
  LANES as LANES_AREA,
  PADDOCK_BENCHES,
  PARKED_KARTS,
  POPCORN_STANDS,
  RANGE,
  RING,
  RING_BENCHES,
  RING_MASTS,
  RINGSIDE_MAT,
  SHARE,
  SHOE_COUNTER,
  UNIT,
  UNITS,
  type Unit
} from './arena';
import { buildPin } from './bowling';
import type { Rect } from './city';
import {
  box,
  canvasTexture,
  flatGeometry,
  mergeBoxes,
  newCanvas,
  repeated,
  setTarget
} from './furniture';
import type { Spot } from './geometry';
import {
  buildCouch,
  buildNeon,
  buildPopcornMachine,
  createStringLights,
  cylinder,
  DARK_WOOD,
  glow,
  place,
  STONE,
  WOOD
} from './living-room';
import { buildBench } from './museum-hub';
import { makeShiny } from './reflections';
import { buildVehicle, KART } from './vehicles';

const ALLEY_HEIGHT = 4.6;
// Over the open side of the alley
const SIGN_HEIGHT = 2;
// Where the wall behind the pins hides the rest
const MASK_AT = ALLEY.left - 17.6;
const FACADE_HEIGHT = 15;
const TRUSS_HEIGHT = 8.1;
const LAMP_HEIGHT = 4.3;
// The house is this high over the city
const STREET_BELOW_HOUSE = 42;
/** How far the names on the ground are from the elevator */
const NAMES_AT = 8.5;

const DARK = 0x1c1b29;
const NIGHT = 0x15131f;
const STEEL = 0x9ca3af;
const LEAVES = [0x2f6b45, 0x3f7d4a, 0x27573a];
const BRICK = 0x3a2a35;
const PINK = '#ff3d9a';
const CYAN = '#22d3ee';

/** From the middle of the concourse */
const local = <T extends { z: number }>(at: T): T => ({ ...at, z: at.z - ARENA_Z });
const localRect = ({ left, right, north, south }: Rect): Rect => ({
  left,
  right,
  north: north - ARENA_Z,
  south: south - ARENA_Z
});
const [HALL, LOUNGE, LANES, GROUND, MAT] = [
  CIRCUIT_HALL,
  ALLEY,
  LANES_AREA,
  GROUNDS,
  RINGSIDE_MAT
].map(localRect);
const LANES_Z = ALLEY_MIDDLE - ARENA_Z;

/** Where the lamps of the house go. The bowling, the way to the circuit and the circuit have theirs */
const ARENA_LAMPS: [color: number, intensity: number, x: number, y: number, z: number][] = [
  [0xb26bff, 110, LOUNGE.left + 5, 3.9, LANES_Z],
  [0xff5fae, 90, LOUNGE.left - 6, 3.6, LANES_Z],
  [0xfff1d6, 150, LOUNGE.left - 18.7, 2.6, LANES_Z],
  [0xffb870, 120, 0, 5.5, -27],
  [0xffb870, 150, 0, 5.5, -5],
  [0xffb870, 150, 0, 5.5, 14],
  [0xdbe7ff, 800, 0, 12, 35],
  [0xdbe7ff, 900, 26, 12, 56],
  [0xdbe7ff, 900, -26, 12, 56]
];
/** Over the ring, instead of two over the far ends of the circuit: they'd be far from there */
const RING_LAMPS: typeof ARENA_LAMPS = [
  [0xfff4e0, 130, RING.x, 7.7, RING.z - ARENA_Z],
  [0xff7a6b, 70, 17, 4.5, -19]
];
/** `z` is where who looks is, from the middle of the arena */
export const arenaLamps = (z: number) =>
  z < 6 ? [...ARENA_LAMPS.slice(0, -RING_LAMPS.length), ...RING_LAMPS] : ARENA_LAMPS;
export const ARENA_LAMP_REACH = 60;

/** `skyline` is the one around the house: it's the same city, from the street */
export function createArenaShell(skyline: THREE.Object3D) {
  const group = new THREE.Group();
  group.position.z = ARENA_Z;
  group.add(
    mergeBoxes([
      ...buildEdges(),
      ...buildAlley(),
      ...buildAroundCircuit(),
      ...buildTruss(),
      ...LAMP_POSTS.map((at) => place(local(at), buildLampPost())),
      ...[...AVENUE_BENCHES, ...PADDOCK_BENCHES, ...RING_BENCHES].map((at) =>
        place(local(at), buildBench())
      ),
      ...ALLEY_COUCHES.map((at, i) => place(local(at), buildCouch(i))),
      ...BALL_RETURNS.map((at) => place(local(at), buildBallReturn())),
      ...POPCORN_STANDS.map((at) => place(local(at), buildPopcornMachine())),
      place(local(SHOE_COUNTER), buildShoeCounter())
    ]),
    ...buildFloors(),
    ...buildLights(),
    buildWindows(),
    ...buildSigns(),
    ...buildDirections(),
    ...UNITS.map((unit) => buildUnit(unit)),
    // What's under it is in `shooting-gallery.ts`
    place(local(RANGE), buildSign(ACTIVITIES[1].name, ACTIVITIES[1].color))
  );
  const city = skyline.clone();
  // Those are next to the terrace
  city.remove(...city.children.filter(({ name }) => name === 'trees'));
  // Lower than from up there, for more of the sky
  city.scale.y = 0.55;
  city.position.set(0, STREET_BELOW_HOUSE * city.scale.y - 0.3, (GROUND.north + GROUND.south) / 2);
  const posts = LAMP_POSTS.map((at) => {
    const { x, z } = local(at);
    return new THREE.Vector3(x, LAMP_HEIGHT, z);
  });
  // Across the way, and along both sides of it
  const strings = createStringLights(
    posts.flatMap((from, i) => [
      ...(i % 2 === 0 ? [{ from, to: posts[i + 1] }] : []),
      ...(i + 2 < posts.length ? [{ from, to: posts[i + 2] }] : []),
      ...(i % 2 === 0 && i + 3 < posts.length ? [{ from, to: posts[i + 3] }] : [])
    ])
  );
  group.add(city, strings.group);
  const karts = PARKED_KARTS.map((at, i) => {
    const { group: kart } = buildVehicle(KART, KART_COLORS[i % KART_COLORS.length], null);
    const { x, z, rotationY } = local(at);
    kart.position.set(x, 0, z);
    kart.rotation.y = rotationY;
    setTarget(kart, { type: 'race' });
    return kart;
  });
  // For the winner
  const doner = buildDoner();
  doner.scale.setScalar(17);
  doner.position.set(CIRCUIT.x + 28, 2.4, 53);
  const stand = mergeBoxes([cylinder(1.9, 2.2, 0.7, [28, 0.35, 53], 0xb8862f)]);
  group.add(...karts, doner, stand);
  return {
    group,
    /** The karts reflect it */
    shine(surroundings: THREE.Texture) {
      for (const kart of karts) {
        makeShiny(kart, surroundings, 0.6);
      }
    },
    update(seconds: number) {
      doner.rotation.y = seconds * 0.4;
      strings.update(seconds, []);
    }
  };
}
const KART_COLORS = [0xdc2626, 0x2563eb, 0xfacc15, 0x16a34a, 0xf97316];

/** A wall along x (`length` is how far it goes along z otherwise), from the floor or above a door */
function wallX(
  from: number,
  to: number,
  z: number,
  [bottom, top]: [number, number],
  color: number
) {
  return box([to - from, top - bottom, 0.3], [(from + to) / 2, (bottom + top) / 2, z], color);
}
function wallZ(
  from: number,
  to: number,
  x: number,
  [bottom, top]: [number, number],
  color: number
) {
  return box([0.3, top - bottom, to - from], [x, (bottom + top) / 2, (from + to) / 2], color);
}

/** The building the elevator is in, and a low wall around the rest */
function buildEdges(): THREE.Object3D[] {
  const { left, right, north, south } = GROUND;
  const low: [number, number] = [0, 1.1];
  const isAlong = [LOUNGE.north, LOUNGE.south];
  return [
    wallX(left - 16, right + 0.3, north - 0.15, [0, FACADE_HEIGHT], BRICK),
    box([right - left + 16.6, 0.4, 0.7], [-8, FACADE_HEIGHT, north - 0.1], STONE),
    box([right - left + 16.6, 0.25, 0.5], [-8, 4.6, north - 0.05], STONE),
    // Over the elevator
    box([5.4, 0.18, 1.6], [0, 3.7, north + 3.3], 0x1f2937),
    wallZ(north, isAlong[0], left - 0.15, low, DARK),
    wallZ(isAlong[1], south, left - 0.15, low, DARK),
    wallZ(north, south, right + 0.15, low, DARK),
    wallX(left, right, south + 0.15, low, DARK)
  ];
}

/** Over the ring: its screens hang from it */
function buildTruss(): THREE.Object3D[] {
  const masts = RING_MASTS.map(local);
  const { x, z } = local(RING);
  const reach = masts[3].x - x;
  const beam = (y: number, side: number) => [
    box([2 * reach, 0.1, 0.1], [x, y, z + side * reach], STEEL),
    box([0.1, 0.1, 2 * reach], [x + side * reach, y, z], STEEL)
  ];
  return [
    ...masts.map((mast) =>
      box([0.3, TRUSS_HEIGHT, 0.3], [mast.x, TRUSS_HEIGHT / 2, mast.z], STEEL)
    ),
    ...[-1, 1].flatMap((side) => [...beam(TRUSS_HEIGHT, side), ...beam(TRUSS_HEIGHT - 0.5, side)]),
    // The screens hang from these two
    ...[-1, 1].map((side) => box([0.1, 0.1, 2 * reach], [x + side, TRUSS_HEIGHT, z], STEEL)),
    // Between the two beams of each side
    ...Array.from({ length: 12 }, (_, i) => -reach + ((i + 0.5) * reach) / 6).flatMap((along, i) =>
      [-1, 1].flatMap((side) => {
        const turn = i % 2 === 0 ? 0.8 : -0.8;
        const [first, second] = [
          box([0.06, 0.7, 0.06], [0, 0, 0], STEEL),
          box([0.06, 0.7, 0.06], [0, 0, 0], STEEL)
        ];
        first.position.set(x + along, TRUSS_HEIGHT - 0.25, z + side * reach);
        first.rotation.z = turn;
        second.position.set(x + side * reach, TRUSS_HEIGHT - 0.25, z + along);
        second.rotation.x = turn;
        return [first, second];
      })
    )
  ];
}

function buildLampPost(): THREE.Object3D[] {
  return [
    cylinder(0.16, 0.2, 0.3, [0, 0.15, 0], 0x17181c),
    cylinder(0.05, 0.07, LAMP_HEIGHT, [0, LAMP_HEIGHT / 2, 0], 0x17181c),
    cylinder(0.24, 0.08, 0.12, [0, LAMP_HEIGHT, 0], 0x17181c)
  ];
}

function buildAlley(): THREE.Object3D[] {
  const { left, right, north, south } = LOUNGE;
  const H: [number, number] = [0, ALLEY_HEIGHT];
  const dividers = [
    ...LANE_SPOTS.map(({ z }) => z - ARENA_Z + LANE_EVERY / 2),
    LANE_SPOTS[LANE_SPOTS.length - 1].z - ARENA_Z - LANE_EVERY / 2
  ];
  const edge = (LANE_EVERY - 1.56) / 2;
  const length = left - LANES.left;
  const middle = (left + LANES.left) / 2;
  return [
    wallX(LANES.left, right, north - 0.15, H, DARK),
    wallX(LANES.left, right, south + 0.15, H, DARK),
    wallZ(north, south, LANES.left - 0.15, H, NIGHT),
    box(
      [right - LANES.left, 0.2, south - north],
      [(right + LANES.left) / 2, ALLEY_HEIGHT + 0.1, LANES_Z],
      NIGHT
    ),
    // Over the open side, with its name on it
    box(
      [0.5, SIGN_HEIGHT, south - north + 0.6],
      [right, ALLEY_HEIGHT - 0.4 + SIGN_HEIGHT / 2, LANES_Z],
      DARK
    ),
    ...[north, south].map((z) =>
      box([0.5, ALLEY_HEIGHT, 0.5], [right, ALLEY_HEIGHT / 2, z], 0x7e22ce)
    ),
    // Between the lanes
    ...dividers.map((z) => box([length, 0.09, edge * 2], [middle, 0.045, z], 0x2c2740)),
    // Outside of the first and the last one
    ...[
      [north, dividers[dividers.length - 1]],
      [dividers[0], south]
    ].map(([from, to]) =>
      box([length, 0.09, to - from], [middle, 0.045, (from + to) / 2], 0x2c2740)
    ),
    // What the pins stand behind
    box(
      [0.25, ALLEY_HEIGHT - 0.95, south - north],
      [MASK_AT, (ALLEY_HEIGHT + 0.95) / 2, LANES_Z],
      NIGHT
    ),
    ...dividers.map((z) => box([2.4, 0.95, 0.5], [MASK_AT - 1.2, 0.475, z], NIGHT))
  ];
}

/** As high as a floodlight is, around the circuit */
const FLOODLIGHT_HEIGHT = 12;
const FLOODLIGHTS: Spot[] = [
  ...[HALL.north + 6, HALL.north + 32, HALL.south - 1].flatMap((z) =>
    [-1, 1].map((side) => ({ x: side * 45.2, z }))
  ),
  { x: 0, z: HALL.south - 1 }
].map(({ x, z }) => ({ x, y: 0, z, rotationY: Math.atan2(-x, HALL.north + 32 - z) }));

function buildAroundCircuit(): THREE.Object3D[] {
  return [
    ...FLOODLIGHTS.map((at) =>
      place(at, [
        cylinder(0.12, 0.2, FLOODLIGHT_HEIGHT, [0, FLOODLIGHT_HEIGHT / 2, 0], STEEL),
        box([2.6, 1.3, 0.2], [0, FLOODLIGHT_HEIGHT, 0], 0x17181c)
      ])
    ),
    // Trees, where nobody drives
    ...[
      [24.5, 43],
      [31.5, 43],
      [24.5, 64],
      [3, 64],
      [8.5, 64],
      [3, 56],
      [-13, 46],
      [-14, 64],
      [-24, 66]
    ].map(([x, z], i) => place({ x, y: -0.4, z, rotationY: i }, buildPalm(3 + (i % 3) * 0.6)))
  ];
}

/** Its trunk leans a bit */
function buildPalm(height: number): THREE.Object3D[] {
  const trunk = cylinder(0.09, 0.16, height, [0.12, 0.5 + height / 2, 0], 0x8a6a4a);
  trunk.rotation.z = -0.08;
  const top = 0.5 + height;
  const leaves = Array.from({ length: 18 }, (_, i) => {
    const isInner = i >= 9;
    const leaf = mesh(
      new THREE.ConeGeometry(0.2, isInner ? 1.2 : 1.7, 4)
        .scale(1, 1, 0.25)
        .translate(0, isInner ? 0.6 : 0.85, 0),
      LEAVES[i % 3],
      [0.24, top, 0]
    );
    leaf.rotation.set(isInner ? 0.75 : 1.45 + (i % 3) * 0.15, i * 0.7, 0, 'YXZ');
    return leaf;
  });
  return [trunk, ...leaves];
}

const BALL_COLORS = [0xdc2626, 0x2563eb, 0x7e22ce, 0x16a34a, 0xf97316, 0x0891b2];
function buildBallReturn(): THREE.Object3D[] {
  const { length, width } = BALL_RETURN;
  return [
    box([length, 0.5, width * 0.6], [0, 0.25, 0], 0x2a2733),
    box([length, 0.12, width], [0, 0.55, 0], STEEL),
    box([0.5, 0.5, width], [-length / 2 + 0.25, 0.68, 0], 0x2a2733),
    ...BALL_COLORS.map((color, i) =>
      mesh(new THREE.SphereGeometry(0.108, 16, 12), color, [
        -0.2 + Math.floor(i / 2) * 0.3,
        0.7,
        i % 2 === 0 ? -0.14 : 0.14
      ])
    )
  ];
}

/** Rental shoes, in the colors nobody would pick */
function buildShoeCounter(): THREE.Object3D[] {
  const { width, depth } = SHOE_COUNTER;
  const colors = [0xb91c1c, 0xf5e6c8, 0x1d4ed8, 0x15803d];
  return [
    box([width, 1, depth], [0, 0.5, 0], DARK_WOOD),
    box([width + 0.1, 0.06, depth + 0.1], [0, 1.03, 0], 0xb8862f),
    box([width, 2, 0.08], [0, 2, 1.25], DARK_WOOD),
    ...[1.3, 1.8, 2.3, 2.8].flatMap((y, row) => [
      box([width, 0.04, 0.35], [0, y, 1.05], WOOD),
      ...Array.from({ length: 11 }, (_, i) => {
        const x = -width / 2 + 0.35 + i * 0.43;
        const shoe = box([0.1, 0.1, 0.28], [x, y + 0.07, 1.05], colors[(i + row) % 4]);
        return [shoe, box([0.1, 0.1, 0.28], [x + 0.14, y + 0.07, 1.05], colors[(i + row) % 4])];
      }).flat()
    ])
  ];
}

function buildFloors(): THREE.Mesh[] {
  const floor = (areas: Rect[], tile: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const { canvas, context } = newCanvas(512, 512);
    draw(context);
    const result = new THREE.Mesh(
      flatGeometry(areas, tile),
      new THREE.MeshStandardMaterial({ map: repeated(canvas), roughness: 0.45 })
    );
    result.userData.isFloor = true;
    return result;
  };
  const speckle = (c: CanvasRenderingContext2D, count: number, colors: string[], size: number) => {
    for (let i = 0; i < count; i++) {
      c.fillStyle = colors[i % colors.length];
      c.fillRect(Math.random() * 512, Math.random() * 512, size, size);
    }
  };
  // Dark cobbles, as after some rain
  const square = floor([GROUND], 4, (c) => {
    c.fillStyle = '#1b1d28';
    c.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 16; row++) {
      for (let column = -1; column < 8; column++) {
        const shade = 34 + ((row * 7 + column * 11) % 5) * 4;
        c.fillStyle = `rgb(${shade} ${shade + 3} ${shade + 14})`;
        c.fillRect(column * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
      }
    }
    speckle(c, 1500, ['#3d4152', '#1a1c26', '#4a4e60'], 2);
  });
  // Rubber mats
  const mat = floor([MAT], 2, (c) => {
    c.fillStyle = '#2a2c33';
    c.fillRect(0, 0, 512, 512);
    speckle(c, 900, ['#3f424c', '#1c1d22', '#7f1d1d'], 4);
    c.strokeStyle = '#17181c';
    c.lineWidth = 6;
    c.strokeRect(0, 0, 512, 512);
  });
  mat.position.y = 0.006;
  // The carpet every bowling alley has
  const carpet = floor([LOUNGE], 3.2, (c) => {
    c.fillStyle = '#1e1442';
    c.fillRect(0, 0, 512, 512);
    const colors = ['#ff3d9a', '#22d3ee', '#facc15', '#a855f7'];
    c.lineWidth = 6;
    for (let i = 0; i < 22; i++) {
      const [x, y] = [40 + ((i * 137) % 432), 40 + ((i * 211) % 432)];
      c.strokeStyle = c.fillStyle = colors[i % 4];
      c.beginPath();
      if (i % 3 === 0) {
        c.arc(x, y, 16, 0, 2 * Math.PI);
        c.stroke();
      } else if (i % 3 === 1) {
        for (let k = 0; k < 5; k++) c.lineTo(x - 28 + k * 14, y + (k % 2 === 0 ? -8 : 8));
        c.stroke();
      } else {
        c.arc(x, y, 7, 0, 2 * Math.PI);
        c.fill();
      }
    }
  });
  carpet.position.y = 0.006;
  const gutters = floor([LANES], 4, (c) => {
    c.fillStyle = '#0c0a14';
    c.fillRect(0, 0, 512, 512);
  });
  gutters.position.y = 0.004;
  const half = 0.53;
  const lanes = floor(
    LANE_SPOTS.map(({ z }) => ({
      ...LANES,
      north: z - ARENA_Z - half,
      south: z - ARENA_Z + half
    })),
    2 * half,
    (c) => {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = ['#d8a868', '#cf9c5b', '#e0b378', '#c99552'][(i * 7) % 4];
        c.fillRect(0, i * 32, 512, 31);
      }
    }
  );
  lanes.position.y = 0.008;
  // Artificial, like the rest
  const { x } = CIRCUIT;
  const grass = floor([{ left: x - 45.8, right: x + 45.8, north: 30.6, south: 81.8 }], 5, (c) => {
    c.fillStyle = '#2f6b3f';
    c.fillRect(0, 0, 512, 512);
    speckle(c, 5000, ['#3a7d4a', '#276035', '#469157'], 4);
  });
  grass.position.y = 0.006;
  return [square, mat, carpet, gutters, lanes, grass];
}

/** Of who's still awake in the building of the elevator */
function buildWindows(): THREE.Mesh {
  const spots = [6.6, 9.4, 12.2].flatMap((y, row) =>
    Array.from({ length: 28 }, (_, i) => ({
      x: -54 + i * 3.6,
      y,
      isLit: (i * 7 + row * 5) % 11 < 4
    }))
  );
  const windows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.3, 1.7),
    new THREE.MeshBasicMaterial(),
    spots.length
  );
  windows.raycast = () => {};
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  spots.forEach(({ x, y, isLit }, i) => {
    windows.setMatrixAt(i, matrix.makeTranslation(x, y, GROUND.north + 0.02));
    windows.setColorAt(i, color.set(isLit ? ['#ffcf87', '#f7a95c', '#8fb4ff'][i % 3] : '#141726'));
  });
  return windows;
}

/** On the ground in front of the elevator: what's where, and where the share of each ends */
function buildDirections(): THREE.Object3D[] {
  const names = ACTIVITIES.map(({ name, color }, i) => {
    const direction = directionOf(i);
    const label = picture([4.4, 1.1], [1024, 256], (context) => {
      context.font = '900 130px system-ui, sans-serif';
      context.fillStyle = color;
      context.shadowColor = color;
      context.shadowBlur = 24;
      context.fillText(name.toUpperCase(), 512, 128, 980);
    });
    label.material = new THREE.MeshBasicMaterial({
      map: (label.material as THREE.MeshBasicMaterial).map,
      transparent: true,
      depthWrite: false
    });
    // Read from the elevator
    label.rotation.set(-Math.PI / 2, 0, direction + Math.PI);
    label.position.set(...onGround(direction, NAMES_AT));
    return label;
  });
  const lines = Array.from({ length: ACTIVITIES.length + 1 }, (_, i) => {
    const direction = directionOf(i) - SHARE / 2;
    const [from, to] = [3.5, 22];
    const [before, after] = [ACTIVITIES[i - 1], ACTIVITIES[i]];
    const line = glow(new THREE.PlaneGeometry(0.07, to - from), {
      color: new THREE.Color((before ?? after).color).lerp(
        new THREE.Color((after ?? before).color),
        0.5
      )
    });
    line.rotation.set(-Math.PI / 2, 0, direction);
    line.position.set(...onGround(direction, (from + to) / 2));
    return line;
  });
  return [...names, ...lines];
}
const onGround = (direction: number, distance: number): [number, number, number] => {
  const { x, z } = local(fromExit(direction, distance));
  return [x, 0.012, z];
};

function buildLights(): THREE.Object3D[] {
  const strip = (size: [number, number, number], at: [number, number, number], color: string) => {
    const light = glow(new THREE.BoxGeometry(...size), { color });
    light.position.set(...at);
    return light;
  };
  const length = LOUNGE.left - MASK_AT;
  const sign = LOUNGE.right + 0.3;
  const { x, z } = local(RING);
  return [
    ...LAMP_POSTS.map((at) => {
      const globe = glow(new THREE.SphereGeometry(0.2, 16, 12), { color: '#ffd9a0' });
      globe.position.set(at.x, LAMP_HEIGHT + 0.24, at.z - ARENA_Z);
      return globe;
    }),
    ...FLOODLIGHTS.map((at) => {
      const lamp = glow(new THREE.PlaneGeometry(2.4, 1.1), { color: '#f1f5ff' });
      lamp.position.z = 0.11;
      return place({ ...at, y: FLOODLIGHT_HEIGHT }, [lamp]);
    }),
    // Around the name of the alley
    ...[ALLEY_HEIGHT - 0.35, ALLEY_HEIGHT - 0.45 + SIGN_HEIGHT].map((y, i) =>
      strip([0.06, 0.08, LOUNGE.south - LOUNGE.north], [sign, y, LANES_Z], i === 0 ? CYAN : PINK)
    ),
    // Over the ring
    ...[-1, 1].flatMap((side) =>
      [-3.6, 0, 3.6].map((along) =>
        strip([1.2, 0.08, 0.4], [x + along, TRUSS_HEIGHT - 0.6, z + side * 5.9], '#fff7e6')
      )
    ),
    // Along the lanes, on the floor and the ceiling
    ...LANE_SPOTS.map(({ z }, i) =>
      strip(
        [length, 0.03, 0.05],
        [(LOUNGE.left + MASK_AT) / 2, 0.1, z - ARENA_Z + LANE_EVERY / 2],
        i % 2 === 0 ? PINK : CYAN
      )
    ),
    ...[-8, -4, 0, 4, 8].map((z, i) =>
      strip(
        [26, 0.05, 0.12],
        [LOUNGE.right - 14, ALLEY_HEIGHT - 0.05, LANES_Z + z],
        i % 2 === 0 ? '#a855f7' : PINK
      )
    ),
    // Over the pins
    strip([0.1, 0.05, 18.4], [MASK_AT - 0.3, 1.3, LANES_Z], '#ffffff')
  ];
}

function picture(
  [width, height]: [number, number],
  [w, h]: [number, number],
  draw: (context: CanvasRenderingContext2D) => void
): THREE.Mesh {
  const { canvas, context } = newCanvas(w, h);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  draw(context);
  return glow(new THREE.PlaneGeometry(width, height), { map: canvasTexture(canvas) });
}

const SPONSORS: [name: string, background: string, color: string][] = [
  ['BOSSMAN GARLIC MAYO', '#b91c1c', '#fff7ed'],
  ['GLOBINGTON INSURANCE · WE DID WARN YOU', '#0f172a', '#e2c044'],
  ['MOVIE NIGHT KARTING', '#1d4ed8', '#ffffff'],
  ['LORE MUSEUM · IT IS ALL TRUE', '#7a3a50', '#fde9c8'],
  ['PIGEON AIR · ONE SQUARE METRE EACH', '#0e7490', '#ecfeff'],
  ['THE JUKEBOX · PLEASE STOP QUEUEING THAT', '#7e22ce', '#fae8ff']
];

const POSTERS: [title: string, line: string, color: string][] = [
  ['GLOBIBOT vs YOU', 'He never sleeps. He never blinks.', '#b91c1c'],
  ['THE PIGEON TITLE', 'One square metre. One winner.', '#1d4ed8'],
  ['MAYO vs CHILLI', 'The sauce that settles it', '#15803d'],
  ['SLAP & TUCK', 'Twelve rounds, then a nap', '#7e22ce'],
  ['BUTLER vs DUST', 'Undefeated since 1897', '#1f2937'],
  ['BRING YOUR HANDS', 'We have gloves', '#b45309']
];

function buildSigns(): THREE.Object3D[] {
  const { left, right, north, south } = HALL;
  const middle = (north + south) / 2;
  const banners = Array.from({ length: 10 }, (_, i) => {
    const [name, background, color] = SPONSORS[i % SPONSORS.length];
    const banner = picture([13, 1.9], [1024, 150], (context) => {
      context.fillStyle = background;
      context.fillRect(0, 0, 1024, 150);
      context.fillStyle = color;
      context.font = '900 76px system-ui, sans-serif';
      context.fillText(name, 512, 78, 960);
    });
    const spots: Spot[] = [
      ...[-35, -12, 12, 35].map((x) => ({ x, y: 2.3, z: south - 0.1, rotationY: Math.PI })),
      ...[-16, 1, 18].flatMap((z) => [
        { x: left + 0.1, y: 2.3, z: middle + z, rotationY: Math.PI / 2 },
        { x: right - 0.1, y: 2.3, z: middle + z, rotationY: -Math.PI / 2 }
      ])
    ];
    const back = mergeBoxes([
      box([13.2, 2.1, 0.1], [0, 0, -0.07], 0x17181c),
      ...[-5, 5].map((x) => box([0.2, 2.4, 0.1], [x, -1.2, -0.1], 0x17181c))
    ]);
    return place(spots[i], [back, banner]);
  });
  const posters = POSTERS.map(([title, line, color], i) => {
    const poster = picture([4.6, 2.5], [736, 400], (context) => {
      context.fillStyle = '#f3e6c8';
      context.fillRect(0, 0, 736, 400);
      context.fillStyle = color;
      context.fillRect(0, 0, 736, 70);
      context.fillRect(0, 330, 736, 70);
      context.font = '900 92px Georgia, serif';
      context.fillText(title, 368, 165, 690);
      context.fillStyle = '#1c1917';
      context.font = '700 44px Georgia, serif';
      context.fillText(line, 368, 265, 680);
      context.fillStyle = '#f3e6c8';
      context.font = '800 36px system-ui, sans-serif';
      context.fillText('★ LIVE AT THE ARENA ★', 368, 366);
    });
    // On both sides of the elevator
    const x = [-22, -16, -10, 10, 16, 22][i];
    return place({ x, y: 2.7, z: GROUND.north + 0.02, rotationY: 0 }, [poster]);
  });
  const mural = picture([18.4, 2.9], [2048, 322], (context) => {
    const gradient = context.createLinearGradient(0, 0, 2048, 0);
    gradient.addColorStop(0, '#3b0764');
    gradient.addColorStop(0.5, '#be185d');
    gradient.addColorStop(1, '#0e7490');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 2048, 322);
    for (let i = 0; i < 90; i++) {
      context.fillStyle = `rgb(255 255 255 / ${0.2 + (i % 5) * 0.14})`;
      context.fillRect((i * 241) % 2048, (i * 97) % 322, 4, 4);
    }
    context.font = '190px system-ui, sans-serif';
    context.fillText('🎳', 210, 170);
    context.fillText('🎳', 1838, 170);
    context.font = 'italic 900 170px system-ui, sans-serif';
    context.fillStyle = '#fef3c7';
    context.shadowColor = '#000000';
    context.shadowBlur = 24;
    context.fillText('MOVIE NIGHT LANES', 1024, 172, 1360);
  });
  mural.position.set(MASK_AT + 0.14, 2.7, LANES_Z);
  mural.rotation.y = Math.PI / 2;
  // On the roof of the alley
  const pin = new THREE.Mesh(
    buildPin(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x3a2433 })
  );
  pin.scale.setScalar(14);
  pin.position.set(LOUNGE.right - 1.6, ALLEY_HEIGHT + 0.2, LANES_Z + 7.4);
  pin.rotation.x = 0.12;
  return [
    ...posters,
    ...banners,
    mural,
    pin,
    place(
      {
        x: LOUNGE.right + 0.28,
        y: ALLEY_HEIGHT - 0.4 + SIGN_HEIGHT / 2,
        z: LANES_Z,
        rotationY: Math.PI / 2
      },
      [buildNeon('BOWLING', 10, PINK, '#ffe3f1')]
    ),
    // Towards the elevator, over the lamps of the ring
    place({ x: RING.x - 6, y: TRUSS_HEIGHT + 0.9, z: RING.z - ARENA_Z, rotationY: -Math.PI / 2 }, [
      buildNeon('BOXING', 9, '#ff4d4d', '#ffe4e1')
    ]),
    place({ x: 0, y: 6, z: 18, rotationY: Math.PI }, [
      buildNeon('GO-KARTS', 10, '#a3e635', '#f7fee7'),
      mergeBoxes(
        [-5.6, 5.6]
          .map((x) => box([0.25, 7, 0.25], [x, -2.5, 0.1], 0x17181c))
          .concat([-0.95, 0.95].map((y) => box([11.4, 0.12, 0.12], [0, y, 0.1], 0x17181c)))
      )
    ]),
    place({ x: 0, y: 4.7, z: GROUND.north + 3.6, rotationY: 0 }, [
      buildNeon('THE ARENA', 8, '#fbbf24', '#fffbeb')
    ])
  ];
}

/** Something that opens later, behind its shutter */
function buildUnit({ name, emoji, color, at }: Unit): THREE.Group {
  const shutter = picture([UNIT.width, 4], [1536, 384], (context) => {
    context.fillStyle = '#3f434d';
    context.fillRect(0, 0, 1536, 384);
    for (let y = 0; y < 384; y += 16) {
      context.fillStyle = '#565b67';
      context.fillRect(0, y, 1536, 9);
      context.fillStyle = '#2f323a';
      context.fillRect(0, y + 14, 1536, 2);
    }
    context.fillStyle = '#000000aa';
    context.fillRect(388, 70, 760, 244);
    context.strokeStyle = color;
    context.lineWidth = 8;
    context.strokeRect(388, 70, 760, 244);
    context.font = '130px system-ui, sans-serif';
    context.fillText(emoji, 510, 196);
    context.fillStyle = '#ffffff';
    context.font = '800 74px system-ui, sans-serif';
    context.fillText(name, 850, 160, 480);
    context.fillStyle = color;
    context.font = '700 52px system-ui, sans-serif';
    context.fillText('Opening soon', 850, 240, 480);
  });
  shutter.position.set(0, 2, 0.02);
  const { width, depth, height } = UNIT;
  const building = mergeBoxes([
    box([width + 0.6, height, depth], [0, height / 2, -depth / 2], DARK),
    box([width + 1, 0.25, depth + 0.6], [0, height, -depth / 2], 0x17181c),
    ...[-1, 1].map((side) => box([0.3, 4.2, 0.3], [side * (width / 2 + 0.1), 2.1, 0.05], 0x17181c))
  ]);
  return place(local(at), [building, shutter, ...buildSign(name, color)]);
}

/** Over the front of what's turned towards the elevator */
function buildSign(name: string, color: string): THREE.Object3D[] {
  const { width, height } = UNIT;
  const neon = buildNeon(name.toUpperCase(), 9, color, '#ffffff');
  neon.position.set(0, height - 0.6, 0.12);
  const edge = glow(new THREE.BoxGeometry(width + 1, 0.08, 0.06), { color });
  edge.position.set(0, height, 0.32);
  return [neon, edge];
}
