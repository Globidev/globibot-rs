// What the shooting range looks like: a booth of a fair, with waves, ducks on their rails, painted
// targets, and the blasters. From the middle of its counter, with the targets towards -z
import * as THREE from 'three';
import { UNIT } from './arena';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { cylinder, DARK_WOOD, glow, place, WOOD } from './living-room';
import type { RangeNow, Target, TargetKind } from './shooting';

/** Where people aim, between the closest and the furthest targets */
export const AIM_Z = -5;
const { width, depth, height } = UNIT;
const OPENING = 4.6;
const [RED, CREAM, DARK] = [0xb3202c, 0xf3e6c8, 0x1c1b29];
type Context = CanvasRenderingContext2D;

export function createGallery() {
  const group = new THREE.Group();
  const stripes = Array.from({ length: 14 }, (_, i) => {
    const across = (width + 1) / 14;
    const x = -(width + 1) / 2 + (i + 0.5) * across;
    const color = i % 2 === 0 ? RED : CREAM;
    const panel = box([across, 0.06, 1.5], [x, OPENING - 0.12, 0.75], color);
    panel.rotation.x = 0.28;
    // Hanging from its edge
    return [panel, box([across, i % 2 === 0 ? 0.5 : 0.42, 0.04], [x, OPENING - 0.55, 1.47], color)];
  }).flat();
  const booth = mergeBoxes([
    ...[-1, 1].map((side) =>
      box([0.3, height, depth], [side * (width / 2 + 0.15), height / 2, -depth / 2], DARK)
    ),
    box([width + 0.6, height, 0.2], [0, height / 2, -depth + 0.1], DARK),
    box([width + 0.6, 0.2, depth], [0, height, -depth / 2], DARK),
    // Over the opening, for the neon
    box([width + 0.6, height - OPENING, 0.3], [0, (height + OPENING) / 2, -0.15], DARK),
    // The counter
    box([width, 0.95, 0.45], [0, 0.475, -0.1], RED),
    box([width, 0.07, 0.6], [0, 0.98, -0.1], WOOD),
    ...Array.from({ length: 7 }, (_, i) =>
      box([0.1, 0.95, 0.5], [(i - 3) * ((width - 0.1) / 6), 0.475, -0.1], CREAM)
    ),
    box([width, 0.04, depth - 0.3], [0, 0.02, -depth / 2], DARK_WOOD),
    // What hides where the ducks come from
    ...[-1, 1].flatMap((side) => [
      box([1, OPENING, 0.1], [side * (width / 2 - 0.5), OPENING / 2, -3.2], RED),
      box([0.12, OPENING, 0.14], [side * (width / 2 - 1), OPENING / 2, -3.2], 0xb8862f)
    ]),
    ...stripes
  ]);
  setTarget(booth, { type: 'table', table: 'shooting' });

  const back = painted([width, height], [1024, 410], drawNight);
  back.position.set(0, height / 2, -depth + 0.22);
  const waves = [
    { y: 1.1, z: -4.3, colors: ['#0e7490', '#0b5569'] },
    { y: 1.8, z: -5.4, colors: ['#155e75', '#0c4356'] }
  ].map(({ y, z, colors }) => {
    const wave = painted([width, y + 0.2], [1024, 128], (context) => drawWaves(context, colors));
    wave.position.set(0, (y + 0.2) / 2, z);
    return wave;
  });

  const { canvas, context } = newCanvas(1536, 300);
  const texture = canvasTexture(canvas);
  const board = glow(new THREE.PlaneGeometry(6.6, 1.29), { map: texture });
  board.position.set(0, 4.72, -depth + 0.4);

  // One nobody may touch
  const rifle = place({ x: -width / 2 + 0.06, y: 3, z: -1.7, rotationY: Math.PI / 2 }, [
    mergeBoxes(buildRifle()),
    ...[plaque()]
  ]);
  group.add(booth, back, ...waves, board, rifle);

  let shown = '';
  function show(range: RangeNow | null, now: number) {
    const left = Math.max(Math.ceil(((range?.until ?? 0) - now) / 1000), 0);
    const phase = range?.phase ?? 'waiting';
    const scores = phase === 'waiting' ? [] : (range?.shooters ?? []);
    const lines = scores.map(({ member, score }) => [member.username, `${score}`]);
    const records = range?.records ?? { scores: [], reactions: [] };
    const key = JSON.stringify([phase, phase === 'waiting' ? 0 : left, lines, records]);
    if (key === shown) return;
    shown = key;
    context.fillStyle = '#0b0b14';
    context.fillRect(0, 0, 1536, 300);
    context.strokeStyle = '#facc15';
    context.lineWidth = 8;
    context.strokeRect(4, 4, 1528, 292);
    context.textBaseline = 'middle';
    if (phase !== 'waiting') {
      context.textAlign = 'center';
      context.fillStyle = phase === 'shooting' && left <= 5 ? '#f87171' : '#fde047';
      context.font = '900 200px system-ui, sans-serif';
      context.fillText(phase === 'over' ? '🏁' : `${left}`, 190, 160, 330);
      const sorted = scores.toSorted((a, b) => b.score - a.score);
      list(context, 390, 560, sorted.slice(0, 3).map(line));
      list(context, 970, 530, sorted.slice(3).map(line));
      texture.needsUpdate = true;
      return;
    }
    const titles = ['🏆 BEST SCORES', '⚡ FASTEST'];
    const tops = [
      records.scores.map(([member, score]) => [member.username, `${score}`]),
      records.reactions.map(([member, ms]) => [member.username, `${ms} ms`])
    ];
    titles.forEach((title, i) => {
      const x = 40 + i * 760;
      context.textAlign = 'left';
      context.fillStyle = '#22d3ee';
      context.font = '900 46px system-ui, sans-serif';
      context.fillText(title, x, 48);
      list(context, x, 690, tops[i].length > 0 ? tops[i].slice(0, 3) : [['Nobody yet', '']], 112);
    });
    texture.needsUpdate = true;
  }
  show(null, 0);
  return { group, show };
}

const line = ({ member, score }: { member: { username: string }; score: number }) => [
  member.username,
  `${score}`
];
function list(context: Context, x: number, room: number, lines: string[][], top = 62) {
  lines.forEach(([name, value], i) => {
    const y = top + i * (top === 62 ? 88 : 66);
    context.font = `700 ${top === 62 ? 62 : 50}px system-ui, sans-serif`;
    context.fillStyle = '#ffffff';
    context.textAlign = 'left';
    context.fillText(name, x, y, room - 210);
    context.fillStyle = '#fde047';
    context.textAlign = 'right';
    context.fillText(value, x + room, y, 200);
  });
}

export function painted(
  size: [number, number],
  pixels: [number, number],
  draw: (c: Context) => void
) {
  const { canvas, context } = newCanvas(...pixels);
  draw(context);
  return glow(new THREE.PlaneGeometry(...size), {
    map: canvasTexture(canvas),
    transparent: true,
    alphaTest: 0.5
  });
}

function drawNight(context: Context) {
  const sky = context.createLinearGradient(0, 0, 0, 410);
  sky.addColorStop(0, '#0b1030');
  sky.addColorStop(0.7, '#3b2a68');
  sky.addColorStop(1, '#7a3f6b');
  context.fillStyle = sky;
  context.fillRect(0, 0, 1024, 410);
  for (let i = 0; i < 80; i++) {
    context.fillStyle = `rgb(255 244 200 / ${0.3 + (i % 5) * 0.14})`;
    context.fillRect((i * 397) % 1024, (i * 131) % 230, 3, 3);
  }
  for (const [color, base, size] of [
    ['#241b4a', 290, 46],
    ['#17122f', 335, 34]
  ] as const) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, 410);
    for (let x = 0; x <= 1024; x += 8) {
      context.lineTo(x, base + size * Math.sin(x / 90 + base) + (size / 3) * Math.sin(x / 31));
    }
    context.lineTo(1024, 410);
    context.fill();
  }
}

function drawWaves(context: Context, [color, dark]: string[]) {
  for (const [shade, top] of [
    [dark, 6],
    [color, 22]
  ] as const) {
    context.fillStyle = shade;
    context.beginPath();
    context.moveTo(0, 128);
    for (let x = 0; x <= 1024; x += 4) {
      // Pointed on top
      const phase = ((x + top * 2) % 64) / 64;
      context.lineTo(x, top + 20 * Math.sin(Math.PI * phase));
    }
    context.lineTo(1024, 128);
    context.fill();
  }
}

const DRAWINGS: Record<TargetKind, (context: Context) => void> = {
  duck(c) {
    outlined(c, () => {
      shape(c, '#facc15', () => c.ellipse(118, 160, 82, 52, 0, 0, 2 * Math.PI));
      shape(c, '#facc15', () => c.arc(180, 88, 42, 0, 2 * Math.PI));
      shape(c, '#f97316', () => c.ellipse(228, 96, 22, 11, 0.1, 0, 2 * Math.PI));
    });
    shape(c, '#eab308', () => c.ellipse(104, 152, 44, 26, -0.25, 0, 2 * Math.PI));
    shape(c, '#18181b', () => c.arc(192, 78, 7, 0, 2 * Math.PI));
  },
  bullseye(c) {
    ['#ffffff', '#dc2626', '#ffffff', '#dc2626', '#fde047'].forEach((color, i) =>
      shape(c, color, () => c.arc(128, 128, 118 - i * 24, 0, 2 * Math.PI))
    );
  },
  doner(c) {
    const cone = () => {
      c.moveTo(70, 96);
      c.lineTo(186, 96);
      c.lineTo(146, 236);
      c.lineTo(110, 236);
      c.closePath();
    };
    outlined(c, () => {
      shape(c, '#b45309', () => c.ellipse(128, 84, 74, 42, 0, 0, 2 * Math.PI));
      shape(c, '#fde047', cone);
    });
    for (let i = 0; i < 9; i++) {
      shape(c, ['#65a30d', '#dc2626', '#fef3c7'][i % 3], () =>
        c.arc(72 + i * 14, 72 + (i % 2) * 14, 11, 0, 2 * Math.PI)
      );
    }
    shape(c, '#f59e0b', () => c.rect(82, 132, 92, 16));
  },
  pigeon(c) {
    outlined(c, () => {
      shape(c, '#8b93a1', () => c.ellipse(116, 156, 78, 50, -0.15, 0, 2 * Math.PI));
      shape(c, '#2f8f7a', () => c.ellipse(170, 116, 30, 40, 0.2, 0, 2 * Math.PI));
      shape(c, '#8b93a1', () => c.arc(182, 78, 32, 0, 2 * Math.PI));
      shape(c, '#1c1917', () => c.ellipse(218, 84, 16, 7, 0.2, 0, 2 * Math.PI));
    });
    shape(c, '#4b5260', () => c.ellipse(96, 150, 50, 24, -0.2, 0, 2 * Math.PI));
    shape(c, '#ea580c', () => c.arc(188, 72, 8, 0, 2 * Math.PI));
    shape(c, '#18181b', () => c.arc(188, 72, 4, 0, 2 * Math.PI));
  }
};
function shape(c: Context, color: string, path: () => void) {
  c.fillStyle = color;
  c.beginPath();
  path();
  c.fill();
}
/** Cut out of white wood */
function outlined(c: Context, draw: () => void) {
  c.save();
  c.shadowColor = '#fffbeb';
  for (const [x, y] of [
    [7, 0],
    [-7, 0],
    [0, 7],
    [0, -7]
  ]) {
    [c.shadowOffsetX, c.shadowOffsetY] = [x, y];
    draw();
  }
  c.restore();
  draw();
}

type Shown = { x: number; y: number; z: number; up: number; fallen: number; spin: number };

export function createTargets(radius: Record<TargetKind, number>) {
  const group = new THREE.Group();
  const cutOut = (kind: TargetKind) => {
    const size = 2 * radius[kind] * 1.12;
    const { geometry, material } = painted([size, size], [256, 256], DRAWINGS[kind]);
    material.side = THREE.DoubleSide;
    return { geometry, material };
  };
  const kinds = {
    duck: cutOut('duck'),
    bullseye: cutOut('bullseye'),
    doner: cutOut('doner'),
    pigeon: cutOut('pigeon')
  };
  let laid: { mesh: THREE.Mesh; target: Target }[] = [];
  return {
    group,
    lay(targets: Target[]) {
      group.clear();
      laid = targets.map((target) => {
        const { geometry, material } = kinds[target.kind];
        const mesh = new THREE.Mesh(geometry, material);
        mesh.raycast = () => {};
        mesh.visible = false;
        // They look where they go
        if (target.slot === 1 && target.kind !== 'bullseye') mesh.scale.x = -1;
        return { mesh, target };
      });
      if (laid.length > 0) group.add(...laid.map(({ mesh }) => mesh));
    },
    show(placeOf: (index: number) => Shown | null) {
      laid.forEach(({ mesh }, i) => {
        const at = placeOf(i);
        mesh.visible = at !== null;
        if (!at) return;
        mesh.position.set(at.x, at.y, at.z);
        mesh.scale.y = Math.max(at.up, 0.02);
        mesh.rotation.set((-Math.PI / 2) * at.fallen, 0, at.spin);
      });
    }
  };
}

/** A toy, held at its grip, towards -z */
export function buildBlaster(magazine: number) {
  const [ORANGE, BLUE, GREY] = [0xf97316, 0x0e7490, 0x26262e];
  const group = new THREE.Group();
  const grip = box([0.034, 0.12, 0.05], [0, -0.05, 0.02], GREY);
  grip.rotation.x = 0.25;
  const barrel = cylinder(0.017, 0.017, 0.16, [0, 0.035, -0.26], GREY);
  const tip = cylinder(0.026, 0.026, 0.035, [0, 0.035, -0.34], ORANGE);
  barrel.rotation.x = tip.rotation.x = Math.PI / 2;
  const lights = Array.from({ length: magazine }, (_, i) => {
    const light = glow(new THREE.BoxGeometry(0.02, 0.006, 0.014), { color: 0x67e8f9 });
    light.position.set(0, 0.079, 0.05 - i * 0.026);
    return light;
  });
  group.add(
    mergeBoxes([
      box([0.05, 0.075, 0.26], [0, 0.035, -0.06], ORANGE),
      box([0.054, 0.03, 0.2], [0, 0.025, -0.07], BLUE),
      box([0.02, 0.02, 0.03], [0, 0.082, -0.18], GREY),
      grip,
      barrel,
      tip
    ]),
    ...lights
  );
  return {
    group,
    setAmmo(left: number) {
      lights.forEach((light, i) => (light.visible = i < left));
    }
  };
}

/** Green, and far too big for a fair. Along x */
function buildRifle(): THREE.Object3D[] {
  const [GREEN, BLACK] = [0x3f5a2f, 0x18181b];
  const lying = (part: THREE.Mesh) => {
    part.rotation.z = Math.PI / 2;
    return part;
  };
  return [
    box([0.95, 0.16, 0.08], [-0.25, 0, 0.08], GREEN),
    box([0.4, 0.2, 0.07], [-0.85, -0.06, 0.08], GREEN),
    box([0.08, 0.22, 0.06], [-0.35, -0.16, 0.08], GREEN),
    box([0.16, 0.2, 0.06], [-0.02, -0.14, 0.08], BLACK),
    lying(cylinder(0.022, 0.022, 1, [0.7, 0.03, 0.08], BLACK)),
    lying(cylinder(0.035, 0.035, 0.12, [1.22, 0.03, 0.08], BLACK)),
    lying(cylinder(0.045, 0.045, 0.42, [-0.2, 0.17, 0.08], BLACK)),
    ...[-0.32, -0.08].map((x) => box([0.03, 0.08, 0.03], [x, 0.11, 0.08], BLACK))
  ];
}

function plaque() {
  const sign = painted([1.5, 0.34], [660, 150], (context) => {
    context.fillStyle = '#b8862f';
    context.fillRect(0, 0, 660, 150);
    context.fillStyle = '#1c1917';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '800 52px Georgia, serif';
    context.fillText('Official time to beat: 650 ms', 330, 52, 620);
    context.font = '500 38px Georgia, serif';
    context.fillText('Do not touch. It is not yours.', 330, 110, 620);
  });
  sign.position.set(0, -0.55, 0.03);
  return sign;
}
