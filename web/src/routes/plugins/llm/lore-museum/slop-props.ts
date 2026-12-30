// Smaller things of the house on the day of the Slop-Off: what the rigs show, plants, a trough
// ponytail: only for one day, delete it afterwards, see `slop-off.ts`
import * as THREE from 'three';
import { mesh } from './accessories';
import { box, newCanvas } from './furniture';
import { cylinder } from './living-room';

/** Agents at work. The color is the one of their last line */
const TERMINALS = [
  [
    '#fbbf24',
    'cargo build --release',
    'Compiling 1 of 4012…',
    'Compiling… 2 h 14 min',
    'Nobody touch anything'
  ],
  ['#f87171', 'make the game fun', 'Thinking…', 'Thinking harder…', 'LIMIT REACHED'],
  ['#f87171', 'fix the bug', 'Fixed it!', 'Are you sure?', 'It was not fixed'],
  [
    '#4ade80',
    'balance the game',
    'Started 6 simulations',
    'CPU 100%, fan 100%',
    "You're absolutely right!"
  ],
  ['#f87171', 'add a small test', '+14,302 lines', '0 tests', 'All 0 tests pass'],
  ['#4ade80', 'swarm it', '34 agents started', '34 agents agree', 'Nothing was done'],
  ['#fbbf24', 'write a story', 'Kill 5 mobs', 'Get 10 XP', 'A masterpiece. Continue?'],
  ['#4ade80', 'free some space', 'Removed 500 GB', 'It was called Steam', "You're welcome"]
];

/** Instead of the game of a rig */
export function drawTerminal(index: number): HTMLCanvasElement {
  const { canvas, context } = newCanvas(512, 290);
  const [color, asked, ...answers] = TERMINALS[index % TERMINALS.length];
  context.fillStyle = '#120c22';
  context.fillRect(0, 0, 512, 290);
  context.fillStyle = '#3b2368';
  context.fillRect(0, 0, 512, 30);
  ['#f87171', '#fbbf24', '#4ade80'].forEach((dot, i) => {
    context.fillStyle = dot;
    context.fillRect(12 + i * 22, 9, 12, 12);
  });
  context.textBaseline = 'middle';
  context.font = '700 33px ui-monospace, Menlo, monospace';
  [`> ${asked}`, ...answers].forEach((line, i) => {
    context.fillStyle = i === 0 ? '#e9d5ff' : i === answers.length ? color : '#9ca3af';
    context.fillText(line, 18, 68 + i * 58, 476);
  });
  return canvas;
}

const LEAVES = 0x3f7d4a;
const POT = 0xc2673f;

/** Plants, as far as an AI knows: upside down, a cube, or without its texture */
export function buildSlopPlant(index: number): THREE.Object3D[] {
  const pot = cylinder(0.26, 0.2, 0.46, [0, 0.23, 0], POT);
  if (index % 3 === 0) {
    return [
      mesh(new THREE.SphereGeometry(0.34, 10, 7).scale(1, 0.7, 1), LEAVES, [0, 0.24, 0]),
      mesh(new THREE.SphereGeometry(0.24, 9, 6), 0x5b9a5f, [0.2, 0.42, 0.06]),
      cylinder(0.05, 0.07, 0.8, [0, 0.8, 0], 0x6b4428),
      cylinder(0.2, 0.26, 0.46, [0, 1.42, 0], POT)
    ];
  }
  if (index % 3 === 1) {
    return [pot, cylinder(0.04, 0.04, 0.3, [0, 0.55, 0], 0x6b4428), leafCube()];
  }
  const size = 0.17;
  const cubes = Array.from({ length: 64 }, (_, i) => {
    const [x, y, z] = [i % 4, Math.floor(i / 4) % 4, Math.floor(i / 16)];
    return box(
      [size, size, size],
      [(x - 1.5) * size, 0.62 + y * size, (z - 1.5) * size],
      (x + y + z) % 2 ? 0xff00ff : 0x0b0b12
    );
  });
  return [pot, ...cubes];
}

function leafCube(): THREE.Mesh {
  const cube = box([0.62, 0.62, 0.62], [0, 0.98, 0], LEAVES);
  cube.rotation.y = 0.3;
  return cube;
}

export const TROUGH = { width: 5, depth: 0.62, height: 0.48 };

/** Along the wall behind it, which is at z = 0. What's in it is apart */
export function buildTrough(): THREE.Object3D[] {
  const { width, depth, height } = TROUGH;
  const WOOD = 0x8b5e34;
  const side = (z: number, lean: number) => {
    const plank = box([width, height, 0.06], [0, 0.1 + height / 2, z], WOOD);
    plank.rotation.x = lean;
    return plank;
  };
  return [
    side(0.12, -0.2),
    side(0.12 + depth, 0.2),
    box([width, 0.06, depth - 0.1], [0, 0.13, 0.12 + depth / 2], WOOD),
    ...[-1, 1].flatMap((end) => [
      box([0.07, height, depth + 0.06], [(end * width) / 2, 0.1 + height / 2, 0.43], 0x5a3a24),
      box([0.12, 0.12, depth + 0.1], [end * (width / 2 - 0.5), 0.06, 0.43], 0x5a3a24)
    ]),
    pig(-1.65, 4, 0.12),
    pig(1.7, 5, -0.18)
  ];
}

/** Its snout in the trough. We mostly see the other end */
function pig(x: number, legs: number, turn: number): THREE.Object3D {
  const PINK = 0xf2a0b0;
  const DARK = 0xd97a90;
  const spots = [
    [-0.16, -0.24],
    [0.16, -0.24],
    [-0.16, 0.24],
    [0.16, 0.24],
    // Nobody counted
    [0, 0.02]
  ];
  const tail = mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 14), DARK, [0, 0.58, 0.44]);
  const snout = cylinder(0.08, 0.09, 0.12, [0, 0.56, -0.66], DARK);
  snout.rotation.x = Math.PI / 2;
  const body = new THREE.Group().add(
    mesh(new THREE.CapsuleGeometry(0.25, 0.4, 6, 14).rotateX(Math.PI / 2), PINK, [0, 0.5, 0]),
    mesh(new THREE.SphereGeometry(0.2, 14, 10), PINK, [0, 0.6, -0.46]),
    ...[-1, 1].map((side) => {
      const ear = mesh(new THREE.ConeGeometry(0.07, 0.15, 4), DARK, [side * 0.12, 0.81, -0.42]);
      ear.rotation.z = -side * 0.35;
      return ear;
    }),
    ...spots.slice(0, legs).map(([dx, dz]) => cylinder(0.055, 0.05, 0.34, [dx, 0.17, dz], DARK)),
    snout,
    tail
  );
  body.position.set(x, 0, 1.4);
  body.rotation.y = turn;
  return body;
}
