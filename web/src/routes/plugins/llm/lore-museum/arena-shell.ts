// What the arena is made of: its concourse under a painted sky, the bowling alley, the hall of the
// circuit, and the shutters of what isn't open yet. Everything is placed from the middle of it
import * as THREE from 'three';
import { buildDoner, mesh } from './accessories';
import {
  ALLEY,
  ALLEY_COUCHES,
  ALLEY_DOOR,
  ARENA_HEIGHT,
  ARENA_Z,
  BALL_RETURN,
  BALL_RETURNS,
  BOXING_DOOR,
  BOXING_HALL,
  CIRCUIT,
  CIRCUIT_DOOR,
  CIRCUIT_HALL,
  CONCOURSE,
  GARDEN,
  GARDEN_BENCHES,
  GARDENS,
  LANE_EVERY,
  LANE_SPOTS,
  PADDOCK_BENCHES,
  PARKED_KARTS,
  POPCORN_STANDS,
  RING,
  RING_BENCHES,
  SHOE_COUNTER,
  UNIT_WIDTH,
  UNITS,
  type Unit
} from './arena';
import type { Rect } from './city';
import {
  box,
  buildNamePlate,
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

const HALL_HEIGHT = 12;
const DOOR_HEIGHT = 5;
const GALLERY = { y: 4.9, depth: 1.7 };
const ALLEY_HEIGHT = 4.6;
// Behind the pins
const ALLEY_END = -41;
const MASK_AT = -38.6;

const WALL = 0xe7e2d8;
const DARK = 0x1c1b29;
const NIGHT = 0x15131f;
const STEEL = 0x9ca3af;
const LEAVES = [0x2f6b45, 0x3f7d4a, 0x27573a];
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
const [HALL, LOUNGE, MALL, GYM] = [CIRCUIT_HALL, ALLEY, CONCOURSE, BOXING_HALL].map(localRect);
const GYM_HEIGHT = 8.6;
const LANES: Rect = { ...LOUNGE, left: ALLEY_END, right: LOUNGE.left };

/** Where the lamps of the house go. The bowling, the concourse and the circuit have theirs */
const ARENA_LAMPS: [color: number, intensity: number, x: number, y: number, z: number][] = [
  [0xb26bff, 110, -16, 3.9, -19],
  [0xff5fae, 90, -27, 3.6, -19],
  [0xfff1d6, 150, -39.7, 2.6, -19],
  [0xffe0b0, 260, 0, 7.6, -24],
  [0xffe0b0, 260, 0, 7.6, 0],
  [0xffe0b0, 260, 0, 7.6, 22],
  [0xdbeafe, 900, 0, 11, 45],
  [0xdbeafe, 900, 26, 11, 66],
  [0xdbeafe, 900, -26, 11, 66]
];
/** Over the ring, instead of two over the far ends of the circuit, which can't be seen from there */
const RING_LAMPS: typeof ARENA_LAMPS = [
  [0xfff4e0, 130, RING.x, 7.9, -19],
  [0xff7a6b, 90, 15, 4.5, -19]
];
/** `z` is where who looks is, from the middle of the concourse */
export const arenaLamps = (z: number) =>
  z < 8 ? [...ARENA_LAMPS.slice(0, -RING_LAMPS.length), ...RING_LAMPS] : ARENA_LAMPS;
export const ARENA_LAMP_REACH = 60;

export function createArenaShell() {
  const group = new THREE.Group();
  group.position.z = ARENA_Z;
  group.add(
    mergeBoxes([
      ...buildConcourse(),
      ...buildAlley(),
      ...buildCircuitHall(),
      ...buildGym(),
      ...GARDENS.map((at) => place(local(at), buildGarden())),
      ...[...GARDEN_BENCHES, ...PADDOCK_BENCHES, ...RING_BENCHES].map((at) =>
        place(local(at), buildBench())
      ),
      ...ALLEY_COUCHES.map((at, i) => place(local(at), buildCouch(i))),
      ...BALL_RETURNS.map((at) => place(local(at), buildBallReturn())),
      ...POPCORN_STANDS.map((at) => place(local(at), buildPopcornMachine())),
      place(local(SHOE_COUNTER), buildShoeCounter())
    ]),
    ...buildFloors(),
    ...buildSkies(),
    ...buildLights(),
    ...buildSigns(),
    ...buildGalleryShops(),
    ...UNITS.map((unit) => buildFront(unit)),
    buildGlassRails()
  );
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
  doner.position.set(CIRCUIT.x + 28, 2.4, 63);
  const stand = mergeBoxes([cylinder(1.9, 2.2, 0.7, [28, 0.35, 63], 0xb8862f)]);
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
    }
  };
}
const KART_COLORS = [0xdc2626, 0x2563eb, 0xfacc15, 0x16a34a, 0xf97316];

/** A wall along x (`length` is how far it goes along z otherwise), from the floor or above a door */
function wallX(from: number, to: number, z: number, [bottom, top]: [number, number], color = WALL) {
  return box([to - from, top - bottom, 0.3], [(from + to) / 2, (bottom + top) / 2, z], color);
}
function wallZ(from: number, to: number, x: number, [bottom, top]: [number, number], color = WALL) {
  return box([0.3, top - bottom, to - from], [x, (bottom + top) / 2, (from + to) / 2], color);
}

function buildConcourse(): THREE.Object3D[] {
  const { left, right, north, south } = MALL;
  const door = localRect(ALLEY_DOOR);
  const gym = localRect(BOXING_DOOR);
  const H = ARENA_HEIGHT;
  const sides = [left - 0.15, right + 0.15];
  return [
    wallX(left, right, north - 0.15, [0, H]),
    wallZ(north, door.north, sides[0], [0, H]),
    wallZ(door.south, south, sides[0], [0, H]),
    wallZ(door.north, door.south, sides[0], [ALLEY_HEIGHT - 0.4, H]),
    wallZ(north, gym.north, sides[1], [0, H]),
    wallZ(gym.south, south, sides[1], [0, H]),
    wallZ(gym.north, gym.south, sides[1], [ALLEY_HEIGHT - 0.4, H]),
    ...[gym.north, gym.south].map((z) =>
      box([0.6, ALLEY_HEIGHT - 0.4, 0.35], [sides[1], (ALLEY_HEIGHT - 0.4) / 2, z], 0xb8862f)
    ),
    wallX(left, CIRCUIT_DOOR.left, south, [0, H]),
    wallX(CIRCUIT_DOOR.right, right, south, [0, H]),
    wallX(CIRCUIT_DOOR.left, CIRCUIT_DOOR.right, south, [DOOR_HEIGHT, H]),
    // Around the openings
    ...[CIRCUIT_DOOR.left, CIRCUIT_DOOR.right].map((x) =>
      box([0.35, DOOR_HEIGHT, 0.6], [x, DOOR_HEIGHT / 2, south], 0xb8862f)
    ),
    box([16.7, 0.3, 0.6], [0, DOOR_HEIGHT, south], 0xb8862f),
    ...[door.north, door.south].map((z) =>
      box([0.6, ALLEY_HEIGHT - 0.4, 0.35], [sides[0], (ALLEY_HEIGHT - 0.4) / 2, z], 0xb8862f)
    ),
    // The gallery upstairs, on both sides
    ...[-1, 1].flatMap((side) => {
      const x = side * (right - GALLERY.depth / 2);
      const edge = side * (right - GALLERY.depth);
      return [
        box([GALLERY.depth, 0.3, south - north], [x, GALLERY.y, (north + south) / 2], WALL),
        box([0.08, 0.06, south - north], [edge, GALLERY.y + 1.15, (north + south) / 2], 0xb8862f),
        // Not in front of what opens onto the concourse
        ...[-31, -8, -3, 1.5, 23, 28].map((z) =>
          box([0.35, H, 0.5], [side * (right - 0.1), H / 2, z], STONE)
        )
      ];
    }),
    // Beams under the sky
    ...Array.from({ length: 5 }, (_, i) =>
      box([right - left, 0.3, 0.35], [0, H - 0.2, north + 8 + i * 12], 0xcfc8ba)
    )
  ];
}

/** Around the boxing ring, see `boxing-ring.ts` for the rest */
function buildGym(): THREE.Object3D[] {
  const { left, right, north, south } = GYM;
  const H: [number, number] = [0, GYM_HEIGHT];
  const BRICK = 0x4a1f24;
  return [
    wallX(left, right, north - 0.15, H, BRICK),
    wallX(left, right, south + 0.15, H, BRICK),
    wallZ(north, south, right + 0.15, H, BRICK),
    // Behind the wall of the concourse, above its door
    box(
      [right - left, 0.2, south - north],
      [(left + right) / 2, GYM_HEIGHT + 0.1, (north + south) / 2],
      NIGHT
    )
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
  const length = left - ALLEY_END;
  const middle = (left + ALLEY_END) / 2;
  return [
    wallX(ALLEY_END, right, north - 0.15, H, DARK),
    wallX(ALLEY_END, right, south + 0.15, H, DARK),
    wallZ(north, south, ALLEY_END - 0.15, H, NIGHT),
    box(
      [right - ALLEY_END, 0.2, south - north],
      [(right + ALLEY_END) / 2, ALLEY_HEIGHT + 0.1, -19],
      NIGHT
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
      [MASK_AT, (ALLEY_HEIGHT + 0.95) / 2, -19],
      NIGHT
    ),
    ...dividers.map((z) => box([2.4, 0.95, 0.5], [MASK_AT - 1.2, 0.475, z], NIGHT))
  ];
}

function buildCircuitHall(): THREE.Object3D[] {
  const { left, right, north, south } = HALL;
  const H: [number, number] = [0, HALL_HEIGHT];
  return [
    wallX(left, CIRCUIT_DOOR.left, north + 0.3, H, DARK),
    wallX(CIRCUIT_DOOR.right, right, north + 0.3, H, DARK),
    wallX(CIRCUIT_DOOR.left, CIRCUIT_DOOR.right, north + 0.3, [DOOR_HEIGHT, HALL_HEIGHT], DARK),
    wallX(left, right, south + 0.15, H, DARK),
    wallZ(north, south, left - 0.15, H, DARK),
    wallZ(north, south, right + 0.15, H, DARK),
    box([right - left, 0.2, south - north], [0, HALL_HEIGHT + 0.1, (north + south) / 2], NIGHT),
    ...Array.from({ length: 6 }, (_, i) =>
      box([right - left, 0.4, 0.25], [0, HALL_HEIGHT - 0.3, north + 6 + i * 10], 0x3b3a4a)
    ),
    // Trees, where nobody drives
    ...[
      [24.5, 53],
      [31.5, 53],
      [24.5, 74],
      [3, 74],
      [8.5, 74],
      [3, 66],
      [-13, 56],
      [-14, 74],
      [-24, 76]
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

function buildGarden(): THREE.Object3D[] {
  const { width, depth } = GARDEN;
  return [
    box([width, 0.45, depth], [0, 0.225, 0], STONE),
    box([width - 0.3, 0.04, depth - 0.3], [0, 0.46, 0], 0x4a3426),
    ...[-2.2, 0.1, 2.3].map((z, i) =>
      place({ x: (i - 1) * 0.5, y: 0, z, rotationY: i * 2 }, buildPalm(3.2 + i * 0.7))
    ),
    ...Array.from({ length: 22 }, (_, i) =>
      mesh(new THREE.SphereGeometry(0.22 + 0.06 * (i % 3), 7, 5), LEAVES[i % 3], [
        ((i * 0.83) % (width - 0.7)) - width / 2 + 0.35,
        0.56,
        -depth / 2 + 0.4 + i * 0.29
      ])
    )
  ];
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
  // Pale stone, with a darker frame around each tile
  const mall = floor([MALL], 4, (c) => {
    c.fillStyle = '#d9d2c4';
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#c9bfae';
    c.fillRect(0, 0, 256, 256);
    c.fillRect(256, 256, 256, 256);
    speckle(c, 1800, ['#efe9dd', '#b9ae9b', '#a99c88'], 3);
    c.fillStyle = '#8f7a55';
    for (const at of [0, 256]) {
      c.fillRect(at, 0, 4, 512);
      c.fillRect(0, at, 512, 4);
    }
  });
  // Rubber mats
  const gym = floor([GYM], 2, (c) => {
    c.fillStyle = '#2a2c33';
    c.fillRect(0, 0, 512, 512);
    speckle(c, 900, ['#3f424c', '#1c1d22', '#7f1d1d'], 4);
    c.strokeStyle = '#17181c';
    c.lineWidth = 6;
    c.strokeRect(0, 0, 512, 512);
  });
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
  const gutters = floor([LANES], 4, (c) => {
    c.fillStyle = '#0c0a14';
    c.fillRect(0, 0, 512, 512);
  });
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
  const hall = floor([HALL], 6, (c) => {
    c.fillStyle = '#4a4c55';
    c.fillRect(0, 0, 512, 512);
    speckle(c, 2600, ['#565862', '#3f4149', '#62646e'], 3);
  });
  // Artificial, like the rest
  const { x } = CIRCUIT;
  const grass = floor([{ left: x - 45.8, right: x + 45.8, north: 40.6, south: 91.8 }], 5, (c) => {
    c.fillStyle = '#2f6b3f';
    c.fillRect(0, 0, 512, 512);
    speckle(c, 5000, ['#3a7d4a', '#276035', '#469157'], 4);
  });
  grass.position.y = 0.006;
  return [mall, gym, carpet, gutters, lanes, hall, grass];
}

/** It's always early evening down there */
function buildSkies(): THREE.Mesh[] {
  const { canvas, context } = newCanvas(1024, 512);
  const gradient = context.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#f7b98a');
  gradient.addColorStop(0.3, '#d59ab8');
  gradient.addColorStop(0.7, '#7c9fdc');
  gradient.addColorStop(1, '#5b86d0');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1024, 512);
  context.filter = 'blur(9px)';
  for (let i = 0; i < 16; i++) {
    const [x, y] = [(i * 397) % 1024, 30 + ((i * 173) % 450)];
    for (let k = 0; k < 7; k++) {
      context.fillStyle = `rgb(255 ${240 - k * 4} ${235 - k * 3} / 0.4)`;
      context.beginPath();
      const [dx, dy] = [(k - 3) * 24, ((k * 5) % 3) * 7];
      context.ellipse(x + dx, y + dy, 34, 13, 0, 0, 2 * Math.PI);
      context.fill();
    }
  }
  const { left, right, north, south } = MALL;
  const sky = glow(new THREE.PlaneGeometry(south - north, right - left), {
    map: canvasTexture(canvas)
  });
  sky.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  sky.position.set(0, ARENA_HEIGHT, (north + south) / 2);
  return [sky];
}

function buildLights(): THREE.Object3D[] {
  const strip = (size: [number, number, number], at: [number, number, number], color: string) => {
    const light = glow(new THREE.BoxGeometry(...size), { color });
    light.position.set(...at);
    return light;
  };
  const { north, south, right } = MALL;
  const length = LOUNGE.left - MASK_AT;
  return [
    // Under the gallery
    ...[-1, 1].map((side) =>
      strip(
        [0.1, 0.05, south - north - 1],
        [side * (right - GALLERY.depth + 0.1), GALLERY.y - 0.18, (north + south) / 2],
        '#ffe7c2'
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
    ...[-27, -23, -19, -15, -11].map((z, i) =>
      strip([26, 0.05, 0.12], [-24, ALLEY_HEIGHT - 0.05, z], i % 2 === 0 ? '#a855f7' : PINK)
    ),
    // Around the hall of the ring, red on one side and blue on the other
    ...[GYM.north + 0.08, GYM.south - 0.08].map((z, i) =>
      strip(
        [GYM.right - GYM.left, 0.08, 0.08],
        [(GYM.left + GYM.right) / 2, GYM_HEIGHT - 0.5, z],
        i === 0 ? '#ff4d4d' : '#4d8dff'
      )
    ),
    // Over the pins
    strip([0.1, 0.05, 18.4], [MASK_AT - 0.3, 1.3, -19], '#ffffff'),
    // Over the circuit
    ...Array.from({ length: 6 }, (_, row) =>
      [-30, -10, 10, 30].map((x) =>
        strip([12, 0.08, 0.5], [x, HALL_HEIGHT - 0.55, HALL.north + 6 + row * 10], '#f1f5ff')
      )
    ).flat()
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
  const banners = Array.from({ length: 12 }, (_, i) => {
    const [name, background, color] = SPONSORS[i % SPONSORS.length];
    const banner = picture([13, 1.9], [1024, 150], (context) => {
      context.fillStyle = background;
      context.fillRect(0, 0, 1024, 150);
      context.fillStyle = color;
      context.font = '900 76px system-ui, sans-serif';
      context.fillText(name, 512, 78, 960);
    });
    const spots: Spot[] = [
      ...[-36, -12, 12, 36].map((x) => ({ x, y: 4, z: south - 0.02, rotationY: Math.PI })),
      ...[-15, 1, 17].map((z) => ({ x: left + 0.02, y: 4, z: middle + z, rotationY: Math.PI / 2 })),
      ...[-15, 1, 17].map((z) => ({
        x: right - 0.02,
        y: 4,
        z: middle + z,
        rotationY: -Math.PI / 2
      })),
      ...[-30, 30].map((x) => ({ x, y: 7, z: north + 0.47, rotationY: 0 }))
    ];
    return place(spots[i], [banner]);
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
    const [wall, along] = [i % 3, i < 3 ? -7 : 7];
    const at: Spot[] = [
      { x: RING.x + along, y: 5.4, z: GYM.north + 0.02, rotationY: 0 },
      { x: RING.x + along, y: 5.4, z: GYM.south - 0.02, rotationY: Math.PI },
      { x: GYM.right - 0.02, y: 5.4, z: -19 + along, rotationY: -Math.PI / 2 }
    ];
    return place(at[wall], [poster]);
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
  mural.position.set(MASK_AT + 0.14, 2.7, -19);
  mural.rotation.y = Math.PI / 2;
  const [door, gate] = [localRect(ALLEY_DOOR), localRect(CIRCUIT_DOOR)];
  const board = buildNamePlate(
    4.6,
    'The Arena',
    '→ Bowling · ↑ Go-karts · The rest opens soon',
    50
  );
  board.position.set(0, 3.7, -25.96);
  board.rotation.y = Math.PI;
  const chains = mergeBoxes([
    box([4.8, 1.2, 0.08], [0, 3.7, -25.9], DARK_WOOD),
    ...[-2, 2].map((x) => box([0.04, 5, 0.04], [x, 6.6, -25.9], 0xb8862f))
  ]);
  return [
    ...posters,
    ...banners,
    mural,
    board,
    chains,
    place(
      {
        x: MALL.left + GALLERY.depth + 0.12,
        y: GALLERY.y + 0.3,
        z: (door.north + door.south) / 2,
        rotationY: Math.PI / 2
      },
      [buildNeon('BOWLING', 9, PINK, '#ffe3f1')]
    ),
    place(
      {
        x: MALL.right - GALLERY.depth - 0.12,
        y: GALLERY.y + 0.3,
        z: -19,
        rotationY: -Math.PI / 2
      },
      [buildNeon('BOXING', 9, '#ff4d4d', '#ffe4e1')]
    ),
    place({ x: 0, y: 6.7, z: gate.north + 1.8, rotationY: Math.PI }, [
      buildNeon('GO-KARTS', 10, CYAN, '#e0fbff')
    ])
  ];
}

const SHOPS: [name: string, color: string][] = [
  ['HATS FOR PIGEONS', '#0e7490'],
  ['LEFT SOCKS', '#be185d'],
  ['GARLIC & CO', '#15803d'],
  ['USED EMOJIS', '#b45309'],
  ['THE BUTLER STORE', '#1f2937'],
  ['CABLES, PROBABLY', '#4338ca'],
  ['NOTHING BUT LIDS', '#9f1239'],
  ['CLOSED ON DAYS', '#0f766e']
];

/** Upstairs, where nobody can go. Only painted */
function buildGalleryShops(): THREE.Object3D[] {
  const { north, south, right } = MALL;
  return [-1, 1].map((side) => {
    const shops = picture([south - north, 3.1], [4096, 200], (context) => {
      SHOPS.forEach((_, i) => {
        const [name, color] = SHOPS[(i + (side + 1) * 2) % SHOPS.length];
        const left = i * 512;
        context.fillStyle = '#cfc6b6';
        context.fillRect(left, 0, 512, 200);
        context.fillStyle = color;
        context.fillRect(left + 20, 6, 472, 50);
        context.fillStyle = '#ffffff';
        context.font = '800 34px system-ui, sans-serif';
        context.fillText(name, left + 256, 32, 440);
        // Its windows, lit, with what it sells
        const light = context.createLinearGradient(0, 62, 0, 200);
        light.addColorStop(0, '#fff3d6');
        light.addColorStop(1, '#d9a866');
        context.fillStyle = light;
        context.fillRect(left + 28, 62, 456, 138);
        for (let k = 0; k < 14; k++) {
          const height = 14 + ((k * 37 + i * 23) % 40);
          context.fillStyle = `hsl(${(k * 67 + i * 41) % 360} 45% 38%)`;
          context.fillRect(left + 44 + k * 31, (k % 2 === 0 ? 128 : 196) - height, 20, height);
        }
        context.fillStyle = '#4a3a2a';
        context.fillRect(left + 28, 128, 456, 4);
        for (const x of [28, 180, 330, 480]) context.fillRect(left + x, 62, 5, 138);
      });
    });
    return place(
      {
        x: side * (right - 0.02),
        y: GALLERY.y + 1.75,
        z: (north + south) / 2,
        rotationY: (-side * Math.PI) / 2
      },
      [shops]
    );
  });
}

/** The shutter of something that opens later */
function buildFront({ name, emoji, color, wall, z }: Unit): THREE.Group {
  const shutter = picture([UNIT_WIDTH, 4], [1536, 384], (context) => {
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
  const neon = buildNeon(name.toUpperCase(), 9, color, '#ffffff');
  // On the edge of the gallery
  neon.position.set(0, GALLERY.y + 0.3, GALLERY.depth + 0.12);
  const frame = mergeBoxes(
    [-1, 1]
      .map((side) => box([0.3, 4.2, 0.3], [side * (UNIT_WIDTH / 2 + 0.1), 2.1, 0.05], 0xb8862f))
      .concat(box([UNIT_WIDTH + 0.5, 0.3, 0.3], [0, 4.2, 0.05], 0xb8862f))
  );
  return place({ x: wall * MALL.right, y: 0, z: z - ARENA_Z, rotationY: (-wall * Math.PI) / 2 }, [
    shutter,
    neon,
    frame
  ]);
}

function buildGlassRails(): THREE.Group {
  const { north, south, right } = MALL;
  const rails = [-1, 1].map((side) => {
    const rail = glow(new THREE.PlaneGeometry(south - north, 1), {
      color: 0xbfe3f5,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    rail.rotation.y = Math.PI / 2;
    rail.position.set(side * (right - GALLERY.depth), GALLERY.y + 0.65, (north + south) / 2);
    rail.renderOrder = -1;
    return rail;
  });
  return new THREE.Group().add(...rails);
}
