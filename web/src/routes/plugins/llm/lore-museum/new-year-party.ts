// What comes with the fireworks of New Year's Eve (`newyear.ts`): a doner that slides down a mast
// over the city during the last minute, like the ball of Times Square, and confetti
import * as THREE from 'three';
import { buildDoner } from './accessories';
import { atNight, haloTexture } from './city-life';
import { canvasTexture, DETAILS_LAYER, newCanvas, setLayer } from './furniture';
import { DANCE_FLOOR, HOUSE, HOUSE_HEIGHT, BRIDGE, POOLS, TERRACE } from './house';
import { cylinder, glow, place } from './living-room';
import { FIREWORKS_SECONDS, isCelebrating, type NewYear } from './newyear';
import { WATER_LEVEL } from './pool';
import { NEIGHBORS } from './skyline';

const DROP_SECONDS = 60;
/** Back up for the next city */
const RISE_SECONDS = 12;
/** Of the middle of the doner, over the terrace */
const [TOP, LANDED] = [31, 14];

/** From 0, at the top, to 1 when it's midnight */
export function dropAt({ next, latest }: NewYear): number {
  if (latest && (latest.seconds < FIREWORKS_SECONDS || !next)) return 1;
  const falling = next ? 1 - next.seconds / DROP_SECONDS : 0;
  const rising = latest ? 1 - (latest.seconds - FIREWORKS_SECONDS) / RISE_SECONDS : 0;
  return Math.max(falling, rising, 0);
}

/** In the group of the city, for every floor that sees it. In front of the terrace, in the south */
export function createDonerDrop() {
  const roof = NEIGHBORS.find(({ x, z }) => x === 5 && z === 88)!;
  const doner = buildDoner();
  doner.scale.setScalar(44);
  doner.position.y = -3;
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(),
      color: 0xffb347,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  halo.scale.set(34, 34, 1);
  const ball = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [halo, atNight([doner], 1.25)]);
  const height = TOP + 6 - roof.top;
  const mast = atNight([
    cylinder(0.22, 0.4, height, [0, height / 2, 0], 0xaab4c8),
    cylinder(0.6, 0.6, 0.5, [0, height, 0], 0xffd166)
  ]);
  const digits = newCanvas(512, 192);
  const texture = canvasTexture(digits.canvas);
  // Towards the house, in the north
  const sign = glow(new THREE.PlaneGeometry(16, 6), { map: texture, transparent: true });
  sign.position.set(0, 4 - roof.top, -1.6);
  sign.rotation.y = Math.PI;
  const group = place({ x: roof.x, y: roof.top, z: roof.z, rotationY: 0 }, [mast, ball, sign]);
  group.traverse((part) => (part.raycast = () => {}));
  setLayer(group, DETAILS_LAYER);
  group.visible = false;
  let shown: number | null = null;

  return {
    group,
    /** `clock` is in seconds, 0 for nothing to blink */
    update(newYear: NewYear | null, clock: number) {
      group.visible = newYear !== null;
      if (!newYear) return;
      // Also from the lower floors, where the city is flatter
      group.scale.y = 1 / (group.parent?.scale.y ?? 1);
      if (shown !== newYear.year) {
        shown = newYear.year;
        writeYear(digits.context, newYear.year);
        texture.needsUpdate = true;
      }
      const drop = dropAt(newYear);
      ball.position.y = THREE.MathUtils.lerp(TOP, LANDED, drop) - roof.top;
      ball.rotation.y = clock * 0.6;
      const isLanded = drop === 1;
      const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
      halo.material.opacity = isLanded ? 0.75 + 0.25 * pulse : 0.4 + 0.3 * drop * pulse;
      sign.material.color.setScalar(isLanded ? 1 : 0.16);
    },
    /** What `disposeGroup` leaves out */
    dispose() {
      halo.material.map?.dispose();
      halo.material.dispose();
    }
  };
}

function writeYear(context: CanvasRenderingContext2D, year: number) {
  context.clearRect(0, 0, 512, 192);
  context.font = '800 180px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 16;
  context.strokeStyle = '#f59e0b';
  context.strokeText(String(year), 256, 102);
  context.fillStyle = '#fff7d6';
  context.fillText(String(year), 256, 102);
}

const ON_TERRACE = 2400;
const ON_DANCE_FLOOR = 450;
const CONFETTI = ON_TERRACE + ON_DANCE_FLOOR;
/** All of it has left the sky by then, and lies on the ground until the fireworks end */
export const CONFETTI_SECONDS = 75;
const SWEPT_SECONDS = 8;
const COLORS = [0xffd166, 0xf6c453, 0xfff1c2, 0xe5e7eb, 0xff5d8f, 0x5ec8ff].map(
  (color) => new THREE.Color(color)
);

const pick = (n: number) => {
  const mixed = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return mixed - Math.floor(mixed);
};
const isIn = (x: number, z: number, { left, right, north, south }: typeof TERRACE) =>
  x > left && x < right && z > north && z < south;

/** The same for everyone, only by the time */
const PIECES = Array.from({ length: CONFETTI }, (_, i) => {
  const isInside = i >= ON_TERRACE;
  const width = DANCE_FLOOR.columns * DANCE_FLOOR.tile;
  const depth = DANCE_FLOOR.rows * DANCE_FLOOR.tile;
  const x = isInside
    ? DANCE_FLOOR.x + (pick(i) - 0.5) * width
    : TERRACE.left + 0.5 + pick(i) * (TERRACE.right - TERRACE.left - 1);
  const z = isInside
    ? DANCE_FLOOR.z + (pick(i + 0.3) - 0.5) * depth
    : HOUSE.south + 1.2 + pick(i + 0.3) * (TERRACE.south - HOUSE.south - 2);
  const isOnWater = POOLS.some((pool) => isIn(x, z, pool)) && !isIn(x, z, BRIDGE);
  return {
    x,
    z,
    from: isInside ? HOUSE_HEIGHT - 0.5 : 6 + 4 * pick(i + 0.6),
    // Not all in the same plane, or they flicker
    ground: (isOnWater ? WATER_LEVEL : isInside ? 0.045 : 0.015) + 0.012 * pick(i + 0.7),
    // Most of it at once
    delay: 52 * pick(i + 0.2) ** 2.2,
    speed: 0.75 + 0.45 * pick(i + 0.8),
    turn: 2 + 4 * pick(i + 0.9)
  };
});

export function createConfetti() {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.07, 0.11).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    CONFETTI
  );
  PIECES.forEach((_, i) => mesh.setColorAt(i, COLORS[Math.floor(pick(i + 0.5) * COLORS.length)]));
  mesh.raycast = () => {};
  mesh.frustumCulled = false;
  mesh.visible = false;
  setLayer(mesh, DETAILS_LAYER);
  const piece = new THREE.Object3D();
  // On the ground already: nothing to move
  let isLying = false;

  return {
    mesh,
    /** When `isStill`, it's on the ground from the start */
    update(newYear: NewYear | null, isStill: boolean) {
      mesh.visible = newYear !== null && isCelebrating(newYear);
      if (!mesh.visible) {
        isLying = false;
        return;
      }
      const { seconds } = newYear!.latest!;
      const swept = Math.max(0, 1 - (FIREWORKS_SECONDS - seconds) / SWEPT_SECONDS);
      const hasLanded = isStill || seconds > CONFETTI_SECONDS;
      if (isLying && hasLanded && swept === 0) return;
      isLying = hasLanded;
      PIECES.forEach(({ x, z, from, ground, delay, speed, turn }, i) => {
        const falling = isStill ? Infinity : seconds - delay;
        const y = Math.max(ground, from - speed * Math.max(falling, 0));
        const isDown = y === ground;
        const left = isDown ? (from - ground) / speed : falling;
        const sway = 0.25 * Math.sin(left * 1.7 + i);
        piece.position.set(x + sway, y, z + 0.6 * sway);
        piece.rotation.set(isDown ? 0 : left * turn, i, isDown ? 0 : left * turn * 0.7);
        piece.scale.setScalar(falling < 0 ? 0 : 1 - swept);
        piece.updateMatrix();
        mesh.setMatrixAt(i, piece.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
