// What the boxing ring looks like, from its middle: the ropes, the screens above it, and the crowd
import * as THREE from 'three';
import { RING, STANDS } from './arena';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { cylinder, glow } from './living-room';
import type { Boxer, BoxingNow } from './boxing';

export const CORNER_COLORS = [0xdc2626, 0x2563eb];
const HALF = RING.size / 2;
const ROPES_AT = HALF - 0.75;
const STEEL = 0x9ca3af;
const HOP_SECONDS = 2.2;

export function createRingLooks() {
  const group = new THREE.Group();
  const ring = mergeBoxes([...buildPlatform(), ...buildRopes()]);
  setTarget(ring, { type: 'boxing' });
  const canvas = buildCanvas();
  canvas.position.y = RING.height + 0.005;
  const screens = createScreens();
  const crowd = createCrowd();
  group.add(ring, canvas, screens.group, crowd.group);
  return { group, show: screens.show, cheer: crowd.cheer, update: crowd.update };
}

function buildPlatform(): THREE.Object3D[] {
  return [
    box([RING.size, RING.height, RING.size], [0, RING.height / 2, 0], 0x1f2937),
    ...[-1, 1].flatMap((side) => [
      box([RING.size + 0.04, 0.14, 0.06], [0, RING.height - 0.1, side * HALF], 0xb91c1c),
      box([0.06, 0.14, RING.size + 0.04], [side * HALF, RING.height - 0.1, 0], 0xb91c1c)
    ]),
    // The way up, on the side of the door
    ...[0, 1, 2].map((step) =>
      box(
        [0.34, 0.25 * (step + 1), 1.4],
        [-HALF - 0.85 + step * 0.34, 0.125 * (step + 1), HALF - 1.2],
        0x374151
      )
    )
  ];
}

function buildRopes(): THREE.Object3D[] {
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((z) => [x, z]));
  return [
    ...corners.flatMap(([x, z]) => {
      // Red and blue where the boxers wait, white in the two others
      const color = x === z ? CORNER_COLORS[x < 0 ? 0 : 1] : 0xf5f5f4;
      return [
        cylinder(0.06, 0.06, 1.35, [x * ROPES_AT, RING.height + 0.67, z * ROPES_AT], STEEL),
        box(
          [0.2, 1, 0.2],
          [x * (ROPES_AT - 0.08), RING.height + 0.78, z * (ROPES_AT - 0.08)],
          color
        )
      ];
    }),
    ...[0.45, 0.82, 1.2].flatMap((height, i) =>
      [-1, 1].flatMap((side) => {
        const color = [0xdc2626, 0xf5f5f4, 0x2563eb][i];
        const y = RING.height + height;
        return [
          box([2 * ROPES_AT, 0.045, 0.045], [0, y, side * ROPES_AT], color),
          box([0.045, 0.045, 2 * ROPES_AT], [side * ROPES_AT, y, 0], color)
        ];
      })
    )
  ];
}

function buildCanvas(): THREE.Mesh {
  const { canvas, context } = newCanvas(1024, 1024);
  context.fillStyle = '#a8a59c';
  context.fillRect(0, 0, 1024, 1024);
  context.strokeStyle = '#9f1239';
  context.lineWidth = 14;
  context.beginPath();
  context.arc(512, 512, 220, 0, 2 * Math.PI);
  context.stroke();
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#9f1239';
  context.font = '900 92px system-ui, sans-serif';
  context.fillText('MOVIE', 512, 415);
  context.fillText('NIGHT', 512, 512);
  context.fillText('BOXING', 512, 609);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(RING.size - 0.1, RING.size - 0.1),
    new THREE.MeshStandardMaterial({ map: canvasTexture(canvas), roughness: 0.9 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.raycast = () => {};
  return floor;
}

/** The same on four sides */
function createScreens() {
  const group = new THREE.Group();
  group.position.y = 5.7;
  const { canvas, context } = newCanvas(896, 448);
  const texture = canvasTexture(canvas);
  const [width, height] = [3.6, 1.8];
  group.add(
    mergeBoxes([
      box([width + 0.1, height + 0.16, width + 0.1], [0, 0, 0], 0x111113),
      ...[-1, 1].map((side) => cylinder(0.03, 0.03, 2.2, [side, 2, 0], STEEL))
    ])
  );
  for (let side = 0; side < 4; side++) {
    const screen = glow(new THREE.PlaneGeometry(width, height), { map: texture });
    const turn = (side * Math.PI) / 2;
    screen.position.set(
      Math.sin(turn) * (width / 2 + 0.06),
      0,
      Math.cos(turn) * (width / 2 + 0.06)
    );
    screen.rotation.y = turn;
    group.add(screen);
  }

  function bars(boxer: Boxer, side: number) {
    const left = side === 0 ? 30 : 466;
    const { username } = boxer.member;
    context.textAlign = side === 0 ? 'left' : 'right';
    context.fillStyle = '#ffffff';
    context.font = '800 46px system-ui, sans-serif';
    context.fillText(username, side === 0 ? left : left + 400, 178, 390);
    context.fillStyle = '#3f3f46';
    context.fillRect(left, 215, 400, 52);
    context.fillRect(left, 277, 400, 16);
    const health = 4 * boxer.health;
    const stamina = 4 * boxer.stamina;
    context.fillStyle = `#${CORNER_COLORS[side].toString(16).padStart(6, '0')}`;
    context.fillRect(side === 0 ? left : left + 400 - health, 215, health, 52);
    context.fillStyle = '#facc15';
    context.fillRect(side === 0 ? left : left + 400 - stamina, 277, stamina, 16);
    context.fillStyle = '#d4d4d8';
    context.font = '600 34px system-ui, sans-serif';
    const downs = boxer.downs > 0 ? ` · down ${boxer.downs}×` : '';
    context.fillText(`${boxer.points} points${downs}`, side === 0 ? left : left + 400, 332);
  }

  let shown = '';
  function show(boxing: BoxingNow | null) {
    // Only what can be seen on it
    const key = JSON.stringify([
      boxing?.phase,
      boxing?.round,
      Math.ceil(boxing?.left ?? 0),
      boxing?.boxers.map(
        (boxer) =>
          boxer && [
            boxer.member.username,
            Math.round(boxer.health),
            Math.round(boxer.stamina / 5),
            boxer.points
          ]
      )
    ]);
    if (key === shown) return;
    shown = key;
    context.fillStyle = '#0b0b10';
    context.fillRect(0, 0, 896, 448);
    context.textBaseline = 'middle';
    const [red, blue] = boxing?.boxers ?? [null, null];
    if (red) bars(red, 0);
    if (blue) bars(blue, 1);
    context.textAlign = 'center';
    context.fillStyle = '#fbbf24';
    context.font = '900 74px system-ui, sans-serif';
    context.fillText(headline(boxing), 448, 78, 860);
    if (!red && !blue) {
      context.fillStyle = '#ffffff';
      context.font = '700 48px system-ui, sans-serif';
      context.fillText('Step into the ring', 448, 250);
    }
    context.fillStyle = '#71717a';
    context.font = '600 30px system-ui, sans-serif';
    context.fillText('THE PIGEONS ARE WATCHING', 448, 410);
    texture.needsUpdate = true;
  }
  show(null);
  return { group, show };
}

function headline(boxing: BoxingNow | null): string {
  if (!boxing) return 'MOVIE NIGHT BOXING';
  const { phase, round, boxers, winner, ending } = boxing;
  const left = Math.max(Math.ceil(boxing.left), 0);
  if (phase === 'waiting') return boxers.some(Boolean) ? 'WHO DARES?' : 'MOVIE NIGHT BOXING';
  if (phase === 'ready') return `STARTS IN ${left}`;
  if (phase === 'fighting') return `ROUND ${round} · ${left}`;
  if (phase === 'down') return `${10 - left}`;
  if (phase === 'break') return `ROUND ${round + 1} IN ${left}`;
  const name = winner !== null && boxers[winner]?.member.username;
  return name ? `${ending === 'knockout' ? 'K.O.! ' : ''}${name} WINS` : 'A DRAW';
}

/** Looks towards -z */
export function buildPigeon() {
  const [GREY, DARK, NECK] = [0x8b93a1, 0x4b5260, 0x2f8f7a];
  return mergeBoxes([
    box([0.34, 0.28, 0.42], [0, 0.24, 0], GREY),
    box([0.36, 0.05, 0.4], [0, 0.27, 0.1], DARK),
    box([0.16, 0.14, 0.15], [0, 0.42, -0.14], NECK),
    box([0.13, 0.13, 0.13], [0, 0.52, -0.15], GREY),
    box([0.04, 0.03, 0.07], [0, 0.5, -0.24], 0x1c1917),
    ...[-1, 1].map((side) => box([0.02, 0.03, 0.03], [side * 0.066, 0.54, -0.17], 0xea580c)),
    ...[-1, 1].map((side) => box([0.05, 0.1, 0.07], [side * 0.08, 0.05, 0], 0xf08a8a))
  ]);
}

/** Pigeons, on the steps of the stands. They hop when something happens */
function createCrowd() {
  const group = new THREE.Group();
  const pigeon = buildPigeon();
  const STEPS = 3;
  const steps: THREE.Object3D[] = [];
  const spots: { x: number; y: number; z: number; yaw: number; phase: number }[] = [];
  STANDS.forEach((stand, side) => {
    const [left, right] = [stand.left - RING.x, stand.right - RING.x];
    const [north, south] = [stand.north - RING.z, stand.south - RING.z];
    const isEast = side === 2;
    // The first step is the closest to the ring
    const depth = (isEast ? right - left : south - north) / STEPS;
    const length = isEast ? south - north : right - left;
    for (let step = 0; step < STEPS; step++) {
      const height = 0.7 * (step + 1);
      const away = (step + 0.5) * depth;
      const [x, z] = isEast
        ? [left + away, 0]
        : [(left + right) / 2, side === 0 ? south - away : north + away];
      steps.push(
        box(
          isEast ? [depth, height, length] : [length, height, depth],
          [x, height / 2, z],
          step % 2 === 0 ? 0x3b3f4a : 0x2f323b
        )
      );
      const count = Math.floor(length / 0.95);
      for (let i = 0; i < count; i++) {
        // Some seats are free
        if ((i * 7 + step * 3 + side) % 9 === 0) continue;
        const along = (i + 0.5) * (length / count) - length / 2 + (step % 2 === 0 ? 0.2 : -0.2);
        const at = isEast ? { x, z: along } : { x: x + along, z };
        spots.push({ ...at, y: height, yaw: Math.atan2(at.x, at.z), phase: (i * 1.7 + step) % 6 });
      }
    }
  });
  const crowd = new THREE.InstancedMesh(pigeon.geometry, pigeon.material, spots.length);
  crowd.raycast = () => {};
  const at = new THREE.Object3D();
  at.scale.setScalar(1.25);
  // From 0 to 1
  let excitement = 0;
  let isStill = false;
  function settle(seconds: number) {
    spots.forEach(({ x, y, z, yaw, phase }, i) => {
      const hop = Math.max(Math.sin(seconds * 9 + phase), 0) * 0.35 * excitement;
      at.position.set(x, y + hop, z);
      at.rotation.y = yaw;
      at.updateMatrix();
      crowd.setMatrixAt(i, at.matrix);
    });
    crowd.instanceMatrix.needsUpdate = true;
  }
  settle(0);
  crowd.computeBoundingSphere();
  group.add(mergeBoxes(steps), crowd);
  return {
    group,
    /** `size` is from 0 to 1 */
    cheer(size: number) {
      excitement = Math.max(excitement, size);
      isStill = false;
    },
    update(seconds: number, clock: number) {
      if (isStill) return;
      excitement = Math.max(excitement - seconds / HOP_SECONDS, 0);
      settle(clock);
      isStill = excitement === 0;
    }
  };
}
