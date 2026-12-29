// What the laser tag looks like: its hall under black light, its door in the Arena, vests, blasters
import * as THREE from 'three';
import { UNIT_DOOR } from './arena';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import {
  HALF_HALL,
  HALL_HEIGHT,
  HOME_REACH,
  LASER_BASES,
  LASER_Z,
  PIECES,
  topOf,
  type Kind,
  type Piece,
  type Point3
} from './laser-hall';
import { buildNeon, cylinder, glow, place } from './living-room';
import type { LaserRecords } from './laser-tag';
import { buildBarrels, buildCarpet, buildHaze, buildMurals, buildTubes } from './laser-decor';

/** Of the two teams */
export const LASER_COLORS = ['#3b82f6', '#ef4444'];
export const TEAM_NAMES = ['Blue', 'Red'];
const VIOLET = '#8b5cf6';

/** Where the lamps of the house go. As many: some are off */
export const LASER_LAMPS: [color: number, intensity: number, x: number, y: number, z: number][] = [
  [0x3b82f6, 130, -28, 6.2, 0],
  [0xef4444, 130, 28, 6.2, 0],
  [0x8b5cf6, 180, 0, 6.4, -7],
  [0x8b5cf6, 180, 0, 6.4, 7],
  [0x4f7cff, 100, -16, 6.2, -17],
  [0x4f7cff, 100, -16, 6.2, 18],
  [0xc05cff, 100, 16, 6.2, 17],
  [0xc05cff, 100, 16, 6.2, -18],
  // The one of the briefing room
  [0xb9a5ff, 40, 0, 2.9, 36]
];
export const LASER_LAMP_REACH = 39;
/** Thin enough to see who is on the other side of the tower */
export const LASER_FOG = new THREE.FogExp2(0x180d38, 0.016);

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

const PIECE_COLORS: Record<Exclude<Kind, 'crate'>, number> = {
  wall: 0x2a2458,
  slab: 0x232048,
  rail: 0x3b3570,
  ramp: 0x4a3f8f,
  base: 0x26263a
};

function buildPiece(piece: Piece): THREE.Mesh {
  const { left, right, north, south, bottom, top, kind } = piece;
  const at: [number, number, number] = [
    (left + right) / 2,
    (bottom + top) / 2,
    (north + south) / 2
  ];
  const mesh = box(
    [right - left, top - bottom, south - north],
    at,
    PIECE_COLORS[kind as keyof typeof PIECE_COLORS]
  );
  if (!piece.rises) return mesh;
  // The same box, with its top aslant
  const { position } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) position.setY(i, topOf(piece, at[0] + position.getX(i)) - at[1]);
  }
  mesh.geometry.computeVertexNormals();
  return mesh;
}

/** Walls, lines along their edges, and what tells the sides apart. See `laser-decor.ts` for the rest */
export function createLaserHall() {
  const group = new THREE.Group();
  group.position.z = LASER_Z;
  const { x: halfX, z: halfZ } = HALF_HALL;
  const T = 0.3;
  const barrels = buildBarrels();
  const outer = [
    [-halfX - T, -halfX, -halfZ, halfZ],
    [halfX, halfX + T, -halfZ, halfZ],
    [-halfX, halfX, -halfZ - T, -halfZ],
    [-halfX, halfX, halfZ, halfZ + T]
  ].map(([left, right, north, south]) =>
    box(
      [right - left, HALL_HEIGHT, south - north],
      [(left + right) / 2, HALL_HEIGHT / 2, (north + south) / 2],
      0x1c1740
    )
  );
  group.add(
    mergeBoxes([
      ...outer,
      ...PIECES.filter(({ kind }) => kind !== 'crate').map(buildPiece),
      ...barrels.bodies,
      box([2 * halfX, 0.1, 2 * halfZ], [0, HALL_HEIGHT + 0.05, 0], 0x07060f)
    ])
  );
  const haze = buildHaze();
  group.add(buildCarpet(), buildMurals(), barrels.slime, buildTubes(), ...haze.layers);

  const edges = PIECES.filter(({ kind }) => kind !== 'crate').flatMap((piece) => {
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
    lines.setColorAt(
      i,
      new THREE.Color(middle.x < -9 ? LASER_COLORS[0] : middle.x > 9 ? LASER_COLORS[1] : VIOLET)
    );
  });
  group.add(lines);

  const space = paintSpace();
  // All along the top of the long walls
  for (const [z, rotationY] of [
    [-halfZ + 0.02, 0],
    [halfZ - 0.02, Math.PI]
  ]) {
    for (const x of [-27.75, -9.25, 9.25, 27.75]) {
      const picture = glow(new THREE.PlaneGeometry(18.5, 18.5 / 8), {
        map: space,
        color: 0xb0b0b0
      });
      group.add(place({ x, y: HALL_HEIGHT - 1.25, z, rotationY }, [picture]));
    }
  }
  // Over the tower, for everyone to know where the middle is
  const planet = new THREE.Group();
  planet.position.y = 7;
  const [ball, orbit] = [
    glow(new THREE.IcosahedronGeometry(0.6, 1), { color: 0xff2bd6, wireframe: true }),
    glow(new THREE.TorusGeometry(1.05, 0.04, 8, 48), { color: 0x22d3ee })
  ];
  orbit.rotation.x = 1.25;
  planet.add(ball, orbit);
  group.add(planet);
  const bases = LASER_BASES.map(({ x }, team) => {
    const color = LASER_COLORS[team];
    const neon = buildNeon(TEAM_NAMES[team].toUpperCase(), 9, color, '#ffffff');
    const side = Math.sign(x);
    group.add(
      place({ x: side * (halfX - 0.05), y: 5.2, z: 0, rotationY: (-side * Math.PI) / 2 }, [neon])
    );
    const light = glow(new THREE.IcosahedronGeometry(0.34, 1), { color });
    const halo = glow(new THREE.SphereGeometry(0.55, 20, 14), {
      color,
      transparent: true,
      opacity: 0.25,
      depthWrite: false
    });
    // Where whoever is down has to go
    const ring = glow(new THREE.RingGeometry(HOME_REACH - 0.12, HOME_REACH, 48), { color });
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.02, 0);
    group.add(light, halo, ring);
    return { light, halo, color };
  });
  return {
    group,
    /** `areLit` says whether each team's base can be hit */
    update(seconds: number, areLit: [boolean, boolean], lights: Point3[]) {
      haze.update(seconds);
      planet.rotation.y = seconds * 0.5;
      bases.forEach(({ light, halo, color }, team) => {
        const { x, y, z } = lights[team];
        light.position.set(x, y, z - LASER_Z);
        halo.position.copy(light.position);
        halo.visible = areLit[team];
        light.material.color.set(areLit[team] ? color : 0x24242e);
        light.rotation.set(seconds * 0.6, areLit[team] ? seconds : 0, 0);
        halo.scale.setScalar(1 + 0.08 * Math.sin(seconds * 2.4));
      });
    }
  };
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
    const color = LASER_COLORS[i % 2];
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
  // On the side of the way to the circuit
  const records = newCanvas(880, 960);
  const recordsTexture = canvasTexture(records.canvas);
  const leaderboard = place(
    { x: -width / 2 - 0.03, y: height / 2, z: -depth / 2, rotationY: -Math.PI / 2 },
    [glow(new THREE.PlaneGeometry(4.4, 4.8), { map: recordsTexture })]
  );
  group.add(
    walls,
    neon,
    board,
    leaderboard,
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
  let shownRecords = '';
  return {
    group,
    showRecords(best: LaserRecords | undefined) {
      const json = JSON.stringify(best ?? null);
      if (json === shownRecords) return;
      shownRecords = json;
      leaderboard.visible = best !== undefined;
      if (!best) return;
      paintRecords(records.context, best);
      recordsTexture.needsUpdate = true;
    },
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

/** 880 by 960 */
function paintRecords(context: CanvasRenderingContext2D, { wins, scores }: LaserRecords) {
  context.fillStyle = '#07060f';
  context.fillRect(0, 0, 880, 960);
  context.strokeStyle = VIOLET;
  context.lineWidth = 10;
  context.strokeRect(5, 5, 870, 950);
  context.textBaseline = 'middle';
  const write = (text: string, x: number, y: number, size: number, color: string, room: number) => {
    context.font = `800 ${size}px system-ui, sans-serif`;
    context.fillStyle = color;
    context.fillText(text, x, y, room);
  };
  const lists = [
    {
      title: '🏆 MOST WINS',
      color: LASER_COLORS[0],
      lines: wins.map(([name, won, rounds]) => [name, `${won} of ${rounds}`])
    },
    {
      title: '⚡ BEST ROUND',
      color: LASER_COLORS[1],
      lines: scores.map(([name, points]) => [name, `${points} points`])
    }
  ];
  lists.forEach(({ title, color, lines }, i) => {
    const top = 70 + i * 460;
    context.textAlign = 'left';
    write(title, 50, top, 62, color, 780);
    if (lines.length === 0) write('Nobody yet', 50, top + 90, 46, '#8b8aa8', 780);
    lines.forEach(([name, value], k) => {
      const y = top + 85 + k * 66;
      context.textAlign = 'left';
      write(`${k + 1}.`, 50, y, 46, '#8b8aa8', 60);
      write(name, 115, y, 46, k === 0 ? '#facc15' : '#ffffff', 460);
      context.textAlign = 'right';
      write(value, 830, y, 46, '#c4b5fd', 240);
    });
  });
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
