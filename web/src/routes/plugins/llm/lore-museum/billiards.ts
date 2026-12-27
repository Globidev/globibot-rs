// The billiards. The balls roll in the llm plugin: this plays back its shots, and aims the next one
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { BILLIARDS_SPOT } from './house';
import { cylinder, DARK_WOOD, glow, place, WOOD } from './living-room';
import { beep } from './sounds';
import { onTable, viewFromAbove, type TableGame } from './table-game';

type Group = 'solids' | 'stripes';
/** Same as `View` in the llm plugin. People are the ids of visitors */
export type BilliardsGame = {
  players: { id: number; member: DiscordMember; group: Group | null }[];
  turn: number | null;
  // By number, the cue ball first. In millimeters from the middle of the table
  balls: ([number, number] | null)[];
  is_over: boolean;
  winner: number | null;
};
/** Same as `Shot` in the llm plugin */
export type BilliardsShot = {
  // For each moment, the ones that moved: number, x and y, again and again
  frames: number[][];
  // The frame, the number and the pocket
  potted: [number, number, number][];
  clacks: number[];
};

/** Same in the llm plugin */
const FRAMES_PER_SECOND = 20;
export const SKIP_AFTER_MS = 40_000;
export const shotMs = ({ frames }: BilliardsShot) => (frames.length / FRAMES_PER_SECOND) * 1000;

export const RADIUS = 0.035;
export const HALF_LENGTH = 1.2;
export const HALF_WIDTH = 0.6;
/** By index, like in the plugin */
const POCKETS = [-HALF_WIDTH, HALF_WIDTH].flatMap((z) =>
  [-HALF_LENGTH, 0, HALF_LENGTH].map((x) => [x, x === 0 ? z + Math.sign(z) * 0.035 : z] as const)
);
const CLOTH = 0.84;
const HEIGHT = CLOTH + RADIUS;
// Holding goes from the softest to the hardest shot, and back
const CHARGE_SECONDS = 1.3;
const TURN_SPEED = 0.8;
const HARD = new THREE.Color(0xef4444);
const COLORS = ['#facc15', '#2563eb', '#dc2626', '#7e22ce', '#ea580c', '#16a34a', '#7f1d1d'];

export const groupOf = (ball: number): Group | null =>
  ball === 0 || ball === 8 ? null : ball < 8 ? 'solids' : 'stripes';

/** How many of theirs are left, then there's the 8 */
export const ballsLeft = ({ balls }: BilliardsGame, group: Group) =>
  balls.filter((ball, number) => ball && groupOf(number) === group).length;

type Point = { x: number; z: number };

/**
 * What the cue ball meets first when it goes from `from` towards `direction`, of length 1: where it
 * is then, and the ball. Null for a cushion
 */
export function firstHit(
  from: Point,
  direction: Point,
  balls: (Point | null)[]
): { at: Point; ball: number | null } {
  const toCushion = Math.min(
    ...(
      [
        [from.x, direction.x, HALF_LENGTH - RADIUS],
        [from.z, direction.z, HALF_WIDTH - RADIUS]
      ] as const
    ).map(([at, step, limit]) => (step === 0 ? Infinity : (Math.sign(step) * limit - at) / step))
  );
  let distance = Math.max(toCushion, 0);
  let hit: number | null = null;
  balls.forEach((ball, number) => {
    if (number === 0 || !ball) return;
    const [x, z] = [ball.x - from.x, ball.z - from.z];
    const along = x * direction.x + z * direction.z;
    const aside = x * direction.z - z * direction.x;
    if (along <= 0 || Math.abs(aside) >= 2 * RADIUS) return;
    const until = along - Math.sqrt((2 * RADIUS) ** 2 - aside ** 2);
    if (until < distance) [distance, hit] = [Math.max(until, 0), number];
  });
  return {
    at: { x: from.x + direction.x * distance, z: from.z + direction.z * distance },
    ball: hit
  };
}

export function createBilliards(callbacks: {
  ownId: () => number | null;
  onshoot: (direction: [number, number], power: number) => void;
  hasSound: () => boolean;
}) {
  const table = place(BILLIARDS_SPOT, [mergeBoxes(buildTable())]);
  setTarget(table, { type: 'table', table: 'billiards' });
  const balls = Array.from({ length: 16 }, (_, number) => {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 20, 14),
      new THREE.MeshStandardMaterial({ map: drawBall(number), roughness: 0.25 })
    );
    ball.position.y = HEIGHT;
    // Its number up
    ball.rotation.x = -Math.PI / 2;
    ball.raycast = () => {};
    table.add(ball);
    return ball;
  });

  const cue = new THREE.Group();
  const stick = cylinder(0.007, 0.014, 1.3, [0, 0, 0.65], WOOD);
  stick.rotation.x = -Math.PI / 2;
  cue.add(stick);
  cue.position.y = HEIGHT + 0.01;
  cue.rotation.order = 'YXZ';
  const line = glow(new THREE.PlaneGeometry(1, 1), {
    color: 0xffffff,
    transparent: true,
    opacity: 0.55
  });
  const after = glow(line.geometry, { color: 0xffffff, transparent: true, opacity: 0.55 });
  const ghost = glow(new THREE.RingGeometry(RADIUS - 0.004, RADIUS, 28), { color: 0xffffff });
  ghost.rotation.x = -Math.PI / 2;
  const aimed = new THREE.Group().add(cue, line, after, ghost);
  aimed.visible = false;
  table.add(aimed);

  let game: BilliardsGame | null = null;
  let shot: BilliardsShot | null = null;
  let shownShot: BilliardsShot | null = null;
  let age = 0;
  let shownFrame = -1;
  let from: THREE.Vector3[] = [];
  let to: THREE.Vector3[] = [];
  let direction = { x: 1, z: 0 };
  let charge: number | null = null;

  const ownIndex = () => game?.players.findIndex(({ id }) => id === callbacks.ownId()) ?? -1;
  const isOurTurn = () =>
    game !== null &&
    !game.is_over &&
    shot === null &&
    ownIndex() !== -1 &&
    game.turn === callbacks.ownId();

  function layBalls() {
    game?.balls.forEach((at, number) => {
      balls[number].visible = at !== null;
      balls[number].scale.setScalar(1);
      if (at) balls[number].position.set(at[0] / 1000, HEIGHT, at[1] / 1000);
    });
  }

  const axis = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  /** Rolling, as far as it goes */
  function rollTo(ball: THREE.Mesh, at: THREE.Vector3) {
    axis.set(at.z - ball.position.z, 0, ball.position.x - at.x);
    const distance = axis.length();
    if (distance === 0) return;
    turn.setFromAxisAngle(axis.divideScalar(distance), distance / RADIUS);
    ball.quaternion.premultiply(turn);
    ball.position.copy(at);
  }

  const between = new THREE.Vector3();
  function playBack(seconds: number) {
    if (!shot) return;
    age += seconds * FRAMES_PER_SECOND;
    // A frame is where they are at its end
    while (shownFrame < Math.floor(age) && shownFrame < shot.frames.length) {
      shownFrame++;
      from = to.map((at) => at.clone());
      const frame = shot.frames[shownFrame] ?? [];
      for (let i = 0; i < frame.length; i += 3) {
        to[frame[i]].set(frame[i + 1] / 1000, HEIGHT, frame[i + 2] / 1000);
      }
      for (const [frame, number, pocket] of shot.potted) {
        const [x, z] = POCKETS[pocket];
        if (frame === shownFrame) to[number].set(x, HEIGHT, z);
      }
      if (shot.clacks.includes(shownFrame) && callbacks.hasSound()) beep([1500, 700, 0.03], 0.03);
    }
    const share = Math.min(age - shownFrame, 1);
    balls.forEach((ball, number) => {
      if (!ball.visible) return;
      rollTo(ball, between.lerpVectors(from[number], to[number], share));
      const falls = shot!.potted.find(([, potted]) => potted === number)?.[0];
      if (falls === undefined || age < falls) return;
      // Into the pocket
      ball.scale.setScalar(Math.max(0.01, 1 - (age - falls) / 2));
      ball.visible = age < falls + 2;
    });
    if (shownFrame < shot.frames.length) return;
    shot = null;
    layBalls();
  }

  function layFlat(strip: THREE.Object3D, start: Point, end: Point) {
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    strip.position.set((start.x + end.x) / 2, CLOTH + 0.004, (start.z + end.z) / 2);
    strip.rotation.set(-Math.PI / 2, 0, Math.atan2(start.z - end.z, end.x - start.x));
    strip.scale.set(Math.max(length, 0.001), 0.005, 1);
  }

  const billiards: TableGame & {
    /** The shot comes before the game it leads to */
    show: (newGame: BilliardsGame | null, newShot: BilliardsShot | null) => void;
  } = {
    group: table,
    show(newGame, newShot) {
      if (newShot !== shownShot) {
        shownShot = newShot;
        // What came before we were here is over
        if (newShot && game) {
          shot = newShot;
          [age, shownFrame] = [0, -1];
          to = balls.map(({ position }) => position.clone());
          charge = null;
        }
      }
      if (newGame === game) return;
      game = newGame;
      if (!shot) layBalls();
    },
    spot() {
      const index = ownIndex();
      if (index === -1) return null;
      const side = index === 0 ? 1 : -1;
      const yaw = index === 0 ? 0 : Math.PI;
      return { x: BILLIARDS_SPOT.x - 0.5, z: BILLIARDS_SPOT.z + side * 1.35, yaw };
    },
    update(seconds, [right]) {
      playBack(seconds);
      const isOurs = isOurTurn();
      aimed.visible = isOurs;
      if (!isOurs) {
        charge = null;
        return null;
      }
      if (charge !== null) charge += seconds / CHARGE_SECONDS;
      if (right !== 0) {
        const angle = Math.atan2(direction.z, direction.x) + right * TURN_SPEED * seconds;
        direction = { x: Math.cos(angle), z: Math.sin(angle) };
      }
      const start = balls[0].position;
      const places = balls.map(({ visible, position }) => (visible ? position : null));
      const { at, ball } = firstHit(start, direction, places);
      layFlat(line, start, at);
      ghost.position.set(at.x, CLOTH + 0.005, at.z);
      after.visible = ball !== null;
      if (ball !== null) {
        // Straight away from where it's hit
        const { x, z } = balls[ball].position;
        const reach = 0.22 / (2 * RADIUS);
        layFlat(after, { x, z }, { x: x + (x - at.x) * reach, z: z + (z - at.z) * reach });
      }
      line.material.color.set(0xffffff).lerp(HARD, power());
      const pull = 0.05 + 0.4 * power();
      cue.position.x = start.x - direction.x * pull;
      cue.position.z = start.z - direction.z * pull;
      cue.rotation.set(-0.07, Math.atan2(-direction.x, -direction.z), 0);
      return table.localToWorld(new THREE.Vector3(at.x, HEIGHT, at.z));
    },
    pointAt(x, z) {
      const [dx, dz] = [x - balls[0].position.x, z - balls[0].position.z];
      const length = Math.hypot(dx, dz);
      // It would turn around by itself too close to it
      if (length > RADIUS * 1.5) direction = { x: dx / length, z: dz / length };
    },
    press() {
      if (isOurTurn()) charge = 0;
    },
    release() {
      if (charge === null || !isOurTurn()) return;
      callbacks.onshoot([direction.x, direction.z], power());
      charge = null;
    },
    view: (fov, aspect) => viewFromAbove(BILLIARDS_SPOT, CLOTH, [2.75, 1.55], fov, aspect),
    toTable: (ray) => onTable(BILLIARDS_SPOT, HEIGHT, ray),
    isNear: (x, z) => Math.abs(x - BILLIARDS_SPOT.x) < 2.6 && Math.abs(z - BILLIARDS_SPOT.z) < 2.1
  };

  /** Up and down again while it's held */
  function power(): number {
    const phase = (charge ?? 0) % 2;
    return phase < 1 ? phase : 2 - phase;
  }
  return billiards;
}

/** Around a sphere: its number is on both sides */
function drawBall(number: number): THREE.Texture {
  const { canvas, context } = newCanvas(256, 128);
  const color = number === 8 ? '#111111' : COLORS[(number - 1) % 8];
  context.fillStyle = number === 0 || number > 8 ? '#f8f5ea' : color;
  context.fillRect(0, 0, 256, 128);
  if (number > 8) {
    context.fillStyle = color;
    context.fillRect(0, 34, 256, 60);
  }
  if (number > 0) {
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '700 26px system-ui, sans-serif';
    for (const x of [64, 192]) {
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x, 64, 19, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = '#111111';
      context.fillText(`${number}`, x, 66);
    }
  }
  return canvasTexture(canvas);
}

function buildTable(): THREE.Object3D[] {
  const wood = [-1, 1].flatMap((side) => [
    box([2.6, 0.12, 0.1], [0, 0.86, side * 0.65], WOOD),
    box([0.1, 0.12, 1.4], [side * 1.25, 0.86, 0], WOOD),
    ...[-0.55, 0.55].map((z) => box([0.16, 0.64, 0.16], [side * 1.1, 0.32, z], DARK_WOOD))
  ]);
  return [
    box([2.6, 0.2, 1.4], [0, 0.72, 0], DARK_WOOD),
    box([2.4, 0.03, 1.2], [0, 0.825, 0], 0x17663f),
    ...wood,
    ...POCKETS.map(([x, z]) => cylinder(0.07, 0.07, 0.085, [x, 0.8805, z], 0x050505))
  ];
}
