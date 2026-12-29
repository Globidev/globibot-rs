// What the laser tag looks like: its hall under black light, its door in the Arena, vests, blasters
import * as THREE from 'three';
import { UNIT_DOOR } from './arena';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import {
  BASE_LIGHT,
  HALF_HALL,
  HALL_HEIGHT,
  LASER_BASES,
  LASER_WALLS,
  LASER_Z,
  type Wall
} from './laser-hall';
import {
  HALF_LEVELS,
  LEVELS_HEIGHT,
  LEVELS_Z,
  PIECES,
  topOf,
  type Kind,
  type Piece
} from './laser-levels';
import { buildNeon, cylinder, glow, place } from './living-room';

/** Of the two teams, or of everyone when they play for themselves */
export const LASER_COLORS = [
  '#22d3ee',
  '#ff3d9a',
  '#a3e635',
  '#facc15',
  '#a855f7',
  '#fb923c',
  '#f87171',
  '#60a5fa',
  '#34d399',
  '#e879f9'
];
export const TEAM_NAMES = ['Cyan', 'Pink'];
const VIOLET = '#8b5cf6';

/** Where the lamps of the house go. As many: some are off */
export const LASER_LAMPS: [color: number, intensity: number, x: number, y: number, z: number][] = [
  [0x22d3ee, 60, -18.5, 3.6, 0],
  [0xff3d9a, 60, 18.5, 3.6, 0],
  [0x8b5cf6, 90, 0, 3.8, -4],
  [0x8b5cf6, 90, 0, 3.8, 4],
  [0x4f7cff, 50, -10, 3.7, -11],
  [0x4f7cff, 50, -10, 3.7, 12],
  [0xc05cff, 50, 10, 3.7, 11],
  [0xc05cff, 50, 10, 3.7, -12],
  [0, 0, 0, 3, 0]
];
export const LASER_LAMP_REACH = 26;

const sideColor = (x: number) =>
  new THREE.Color(x < -9 ? LASER_COLORS[0] : x > 9 ? LASER_COLORS[1] : VIOLET);

/** Shines along the edges of a wall, at its top and where it meets the ground */
function edgesOf({ left, right, north, south, height }: Wall) {
  const [x, z] = [(left + right) / 2, (north + south) / 2 - LASER_Z];
  const [width, depth] = [right - left, south - north];
  const T = 0.045;
  return [0.03, height].flatMap((y) => [
    ...[-1, 1].map((side) => ({
      at: [x, y, z + (side * depth) / 2],
      size: [width + T, T, T]
    })),
    ...[-1, 1].map((side) => ({
      at: [x + (side * width) / 2, y, z],
      size: [T, T, depth + T]
    }))
  ]);
}

/** Stars, planets and a pigeon in space, for black light */
function paintSpace(): THREE.Texture {
  const { canvas, context } = newCanvas(2048, 256);
  context.fillStyle = '#0a0620';
  context.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 420; i++) {
    context.fillStyle = ['#ffffff', '#67e8f9', '#f0abfc'][i % 3];
    context.globalAlpha = 0.3 + ((i * 37) % 60) / 100;
    context.fillRect((i * 379) % 2048, (i * 149) % 256, 1 + (i % 3), 1 + (i % 3));
  }
  context.globalAlpha = 1;
  const planet = (x: number, y: number, radius: number, color: string, hasRing: boolean) => {
    context.shadowColor = color;
    context.shadowBlur = 26;
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
    if (hasRing) {
      context.strokeStyle = '#fef08a';
      context.lineWidth = 6;
      context.beginPath();
      context.ellipse(x, y, radius * 1.8, radius * 0.45, -0.3, 0, 2 * Math.PI);
      context.stroke();
    }
    context.shadowBlur = 0;
  };
  planet(250, 110, 54, '#7c3aed', true);
  planet(930, 170, 34, '#0891b2', false);
  planet(1500, 90, 62, '#db2777', false);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '110px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  for (const [emoji, x, y] of [
    ['🛸', 620, 90],
    ['🐦', 1180, 120],
    ['🥙', 1830, 130]
  ] as const)
    context.fillText(emoji, x, y);
  return canvasTexture(canvas);
}

export function createLaserHall() {
  const group = new THREE.Group();
  group.position.z = LASER_Z;
  const { x: halfX, z: halfZ } = HALF_HALL;
  const [WALL, FLOOR, CEILING] = [0x1c1740, 0x14122a, 0x07060f];

  const outer: Wall[] = [
    [-halfX - 0.3, -halfX, -halfZ, halfZ],
    [halfX, halfX + 0.3, -halfZ, halfZ],
    [-halfX, halfX, -halfZ - 0.3, -halfZ],
    [-halfX, halfX, halfZ, halfZ + 0.3]
  ].map(([left, right, north, south]) => ({
    left,
    right,
    north: LASER_Z + north,
    south: LASER_Z + south,
    height: HALL_HEIGHT
  }));
  const solid = ({ left, right, north, south, height }: Wall, color: number) =>
    box(
      [right - left, height, south - north],
      [(left + right) / 2, height / 2, (north + south) / 2 - LASER_Z],
      color
    );
  group.add(
    mergeBoxes([
      ...outer.map((wall) => solid(wall, WALL)),
      ...LASER_WALLS.map((wall) => solid(wall, wall.height < 2 ? 0x2a2160 : WALL)),
      box([2 * halfX, 0.1, 2 * halfZ], [0, HALL_HEIGHT + 0.05, 0], CEILING),
      ...LASER_BASES.map(({ x }) => box([0.7, BASE_LIGHT - 0.45, 0.7], [x, 0.98, 0], 0x26263a))
    ])
  );
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * halfX, 2 * halfZ),
    new THREE.MeshStandardMaterial({ map: paintFloor(), color: 0xffffff, roughness: 0.55 })
  );
  floor.material.map!.repeat.set(halfX, halfZ);
  floor.material.color.set(FLOOR).multiplyScalar(4);
  floor.rotation.x = -Math.PI / 2;
  floor.userData.isFloor = true;
  group.add(floor);

  // All the edges at once
  const edges = [...LASER_WALLS, ...outer].flatMap(edgesOf);
  const lines = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    edges.length
  );
  lines.frustumCulled = false;
  lines.raycast = () => {};
  edges.forEach(({ at: [x, y, z], size: [width, height, depth] }, i) => {
    lines.setMatrixAt(i, new THREE.Matrix4().makeScale(width, height, depth).setPosition(x, y, z));
    lines.setColorAt(i, sideColor(x));
  });
  group.add(lines);

  const space = paintSpace();
  for (const [x, z, rotationY] of [
    [0, -halfZ + 0.02, 0],
    [0, halfZ - 0.02, Math.PI]
  ]) {
    const picture = glow(new THREE.PlaneGeometry(26, 3.2), { map: space, color: 0xb0b0b0 });
    group.add(place({ x, y: 2.2, z, rotationY }, [picture]));
  }
  const signs: [string, string, number, number, number][] = [
    [TEAM_NAMES[0].toUpperCase(), LASER_COLORS[0], -halfX + 0.05, 0, Math.PI / 2],
    [TEAM_NAMES[1].toUpperCase(), LASER_COLORS[1], halfX - 0.05, 0, -Math.PI / 2],
    ['PEW', '#a3e635', 1.23, 0, Math.PI / 2],
    ['PEW', '#a3e635', -1.23, 0, -Math.PI / 2]
  ];
  for (const [text, color, x, z, rotationY] of signs) {
    const isTeam = text !== 'PEW';
    const neon = buildNeon(text, isTeam ? 7 : 3.4, color, '#ffffff');
    group.add(place({ x, y: isTeam ? 3.3 : 2, z, rotationY }, [neon]));
  }

  const bases = LASER_BASES.map(({ x }, team) => {
    const color = LASER_COLORS[team];
    const light = glow(new THREE.IcosahedronGeometry(0.34, 1), { color });
    light.position.set(x, BASE_LIGHT, 0);
    const halo = glow(new THREE.SphereGeometry(0.55, 20, 14), {
      color,
      transparent: true,
      opacity: 0.25,
      depthWrite: false
    });
    halo.position.copy(light.position);
    group.add(light, halo);
    return { light, halo };
  });

  return {
    group,
    /** `taken` is how far we are with the other team's base, from 0 to 1 */
    update(seconds: number, hasBases: boolean, aimed: { team: number; taken: number } | null) {
      bases.forEach(({ light, halo }, team) => {
        light.visible = halo.visible = hasBases;
        light.rotation.set(seconds * 0.6, seconds, 0);
        const share = aimed?.team === team ? aimed.taken : 0;
        halo.scale.setScalar(1 + 0.08 * Math.sin(seconds * 2.4) + share);
        halo.material.opacity = 0.25 + 0.4 * share;
      });
    }
  };
}

const LEVELS_COLORS: Record<Kind, number> = {
  wall: 0x2a2458,
  crate: 0x3a2f78,
  slab: 0x232048,
  rail: 0x3b3570,
  ramp: 0x4a3f8f,
  base: 0x26263a
};
const [BLUE, RED] = ['#3b82f6', '#ef4444'];

function buildPiece(piece: Piece): THREE.Mesh {
  const { left, right, north, south, bottom, top, kind } = piece;
  const at: [number, number, number] = [
    (left + right) / 2,
    (bottom + top) / 2,
    (north + south) / 2
  ];
  const mesh = box([right - left, top - bottom, south - north], at, LEVELS_COLORS[kind]);
  if (!piece.rises) return mesh;
  // The same box, with its top aslant
  const { position } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) position.setY(i, topOf(piece, at[0] + position.getX(i)) - at[1]);
  }
  mesh.geometry.computeVertexNormals();
  return mesh;
}

/** The hall with two levels. Bare for now: walls, and lines along their edges */
export function createLaserLevels() {
  const group = new THREE.Group();
  group.position.z = LEVELS_Z;
  const { x: halfX, z: halfZ } = HALF_LEVELS;
  const T = 0.3;
  const outer = [
    [-halfX - T, -halfX, -halfZ, halfZ],
    [halfX, halfX + T, -halfZ, halfZ],
    [-halfX, halfX, -halfZ - T, -halfZ],
    [-halfX, halfX, halfZ, halfZ + T]
  ].map(([left, right, north, south]) =>
    box(
      [right - left, LEVELS_HEIGHT, south - north],
      [(left + right) / 2, LEVELS_HEIGHT / 2, (north + south) / 2],
      0x1c1740
    )
  );
  group.add(
    mergeBoxes([
      ...outer,
      ...PIECES.map(buildPiece),
      box([2 * halfX, 0.1, 2 * halfZ], [0, LEVELS_HEIGHT + 0.05, 0], 0x07060f)
    ])
  );
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * halfX, 2 * halfZ),
    new THREE.MeshStandardMaterial({ map: paintFloor(), color: 0x504888, roughness: 0.55 })
  );
  floor.material.map!.repeat.set(halfX, halfZ);
  floor.rotation.x = -Math.PI / 2;
  floor.userData.isFloor = true;
  group.add(floor);

  const edges = PIECES.flatMap((piece) => {
    const { left, right, north, south } = piece;
    const corner = (x: number, z: number) => new THREE.Vector3(x, topOf(piece, x), z);
    const corners = [
      corner(left, north),
      corner(right, north),
      corner(right, south),
      corner(left, south)
    ];
    return corners.map((from, i) => ({ from, to: corners[(i + 1) % 4] }));
  });
  const lines = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    edges.length
  );
  lines.frustumCulled = false;
  lines.raycast = () => {};
  edges.forEach(({ from, to }, i) => {
    const way = to.clone().sub(from);
    const turn = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      way.clone().normalize()
    );
    const middle = from.clone().lerp(to, 0.5);
    const size = new THREE.Vector3(0.04, 0.04, way.length());
    lines.setMatrixAt(i, new THREE.Matrix4().compose(middle, turn, size));
    lines.setColorAt(i, new THREE.Color(middle.x < -9 ? BLUE : middle.x > 9 ? RED : VIOLET));
  });
  group.add(lines);
  return group;
}

/** A tile of two meters, lit at its edges */
function paintFloor(): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = '#6b6b86';
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = '#a99bff';
  context.lineWidth = 3;
  context.strokeRect(0, 0, 256, 256);
  const texture = canvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** On the chest and the back, over any clothes. It goes dark when they're hit */
export function buildVest() {
  const group = new THREE.Group();
  const DARK = 0x15151d;
  group.add(
    mergeBoxes([
      ...[-0.16, 0.16].map((z) => box([0.4, 0.42, 0.04], [0, 1.12, z], DARK)),
      ...[-0.15, 0.15].map((x) => box([0.08, 0.04, 0.34], [x, 1.35, 0], DARK))
    ])
  );
  const material = new THREE.MeshBasicMaterial();
  const lights = [-0.185, 0.185].flatMap((z) => [
    [0.16, 0.16, z, 1.16, 0],
    [0.34, 0.03, z, 1.29, 0],
    [0.34, 0.03, z, 0.97, 0]
  ]);
  for (const [width, height, z, y] of lights) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.012), material);
    light.position.set(0, y, z);
    light.raycast = () => {};
    group.add(light);
  }
  return {
    group,
    show(color: string, isOn: boolean) {
      material.color.set(isOn ? color : 0x24242e);
    }
  };
}

/** Seen from its grip, towards -z */
export function buildLaserGun() {
  const group = new THREE.Group();
  const [BODY, GREY] = [0x20202b, 0x3a3a4a];
  const grip = box([0.034, 0.12, 0.05], [0, -0.05, 0.02], GREY);
  grip.rotation.x = 0.25;
  const barrel = cylinder(0.022, 0.022, 0.2, [0, 0.035, -0.28], GREY);
  barrel.rotation.x = Math.PI / 2;
  group.add(
    mergeBoxes([
      box([0.055, 0.08, 0.3], [0, 0.035, -0.06], BODY),
      box([0.03, 0.03, 0.12], [0, 0.09, -0.04], GREY),
      grip,
      barrel
    ])
  );
  const material = new THREE.MeshBasicMaterial();
  for (const [size, at] of [
    [
      [0.058, 0.014, 0.24],
      [0, 0.045, -0.06]
    ],
    [
      [0.05, 0.05, 0.02],
      [0, 0.035, -0.385]
    ]
  ] as const) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    light.position.set(at[0], at[1], at[2]);
    light.raycast = () => {};
    group.add(light);
  }
  return {
    group,
    paint(color: THREE.ColorRepresentation) {
      material.color.set(color);
    }
  };
}

/** The building in the Arena, seen from the middle of its door, towards +z. People only see its front */
export function createLaserDoor() {
  const { width, depth, height } = UNIT_DOOR;
  const DOOR = 2.6;
  const DARK = 0x14122a;
  const side = (width - DOOR) / 2;
  const walls = mergeBoxes([
    box([width, height, depth - 0.6], [0, height / 2, -depth / 2 - 0.3], DARK),
    ...[-1, 1].map((way) =>
      box([side, height, 0.6], [(way * (DOOR + side)) / 2, height / 2, -0.3], DARK)
    ),
    box([DOOR, height - 2.8, 0.6], [0, (height + 2.8) / 2, -0.3], DARK)
  ]);
  setTarget(walls, { type: 'laserTag' });
  const strip = (size: [number, number, number], at: [number, number, number], color: string) => {
    const light = glow(new THREE.BoxGeometry(...size), { color });
    light.position.set(...at);
    return light;
  };
  const neon = buildNeon('LASER TAG', 8, VIOLET, '#ffffff');
  neon.position.set(0, height - 0.75, 0.06);
  // What's behind the door: a way in that goes on and on
  const frames = Array.from({ length: 4 }, (_, i) => {
    const size = 1 - i * 0.2;
    const [w, h, z] = [DOOR * size, 2.8 * size, -0.55 + i * 0.01];
    const color = i % 2 ? LASER_COLORS[1] : LASER_COLORS[0];
    return [
      strip([w, 0.04, 0.01], [0, 1.4 + h / 2, z], color),
      strip([w, 0.04, 0.01], [0, 1.4 - h / 2, z], color),
      strip([0.04, h, 0.01], [-w / 2, 1.4, z], color),
      strip([0.04, h, 0.01], [w / 2, 1.4, z], color)
    ];
  }).flat();
  const { canvas, context } = newCanvas(1024, 256);
  const texture = canvasTexture(canvas);
  const board = glow(new THREE.PlaneGeometry(6, 1.5), { map: texture });
  board.position.set(0, 3.75, 0.05);
  const group = new THREE.Group();
  group.add(
    walls,
    neon,
    board,
    ...frames,
    strip([width + 0.1, 0.08, 0.06], [0, height, 0.02], VIOLET),
    ...[-1, 1].map((way) =>
      strip(
        [0.08, height, 0.06],
        [(way * width) / 2, height / 2, 0.02],
        LASER_COLORS[way < 0 ? 0 : 1]
      )
    )
  );
  let shown = '';
  return {
    group,
    /** Two lines, each with its color */
    write(lines: [text: string, color: string][]) {
      const json = JSON.stringify(lines);
      if (json === shown) return;
      shown = json;
      context.fillStyle = '#07060f';
      context.fillRect(0, 0, 1024, 256);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      lines.forEach(([text, color], i) => {
        context.fillStyle = color;
        context.font = `800 ${i === 0 ? 92 : 58}px system-ui, sans-serif`;
        context.fillText(text, 512, i === 0 ? 92 : 192, 980);
      });
      texture.needsUpdate = true;
    }
  };
}

/** For the bots, whose faces nobody has a picture of */
export function paintBotFace(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = '#1d1b38';
  context.fillRect(0, 0, 128, 128);
  context.font = '92px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('🤖', 64, 70);
  return canvasTexture(canvas);
}
