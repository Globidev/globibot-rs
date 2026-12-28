// The bowling alley of the arena. The balls and the pins move in the llm plugin: this plays back
// its throws, and aims the next one
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { ALLEY, LANE_COUNT, LANE_EVERY, LANE_SPOTS } from './arena';
import { colorsOf } from './character';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { glow } from './living-room';
import { beep } from './sounds';
import type { TableGame } from './table-game';

/** Same as `View` in the llm plugin. People are the ids of visitors */
export type BowlingGame = {
  players: BowlingPlayer[];
  // Null once it's over
  turn: number | null;
  standing: boolean[];
};
export type BowlingPlayer = {
  id: number;
  member: DiscordMember;
  // How many pins fell, by throw. The last one may not be done
  frames: number[][];
  // After each frame that can be counted already
  totals: number[];
};
/** Same as `Throw` in the llm plugin */
export type BowlingThrow = {
  // For each moment, what moved: number, across and along in millimeters. The ball is 0
  frames: number[][];
  clacks: number[];
};
/** Where the ball leaves the hand, where it'd meet the pins without spin, and how */
export type BowlingAim = { from: number; to: number; power: number; spin: number };

/** Same in the llm plugin */
const FRAMES_PER_SECOND = 20;
const SWEEP_MS = 1500;
export const SKIP_TURN_AFTER_MS = 40_000;
/** With the time to set the pins again */
export const throwMs = ({ frames }: BowlingThrow) =>
  (frames.length / FRAMES_PER_SECOND) * 1000 + SWEEP_MS;
export const FRAME_COUNT = 10;
const PIN_COUNT = 10;
const HALF_WIDTH = 0.53;
const HEAD_PIN = 18.29;
const PIN_SPACING = 0.305;
const PIT = 19.4;
const HOOK_FROM = 8;
const HOOK = 0.7;
const MAX_FROM = 0.45;
const MAX_AIM = 0.9;
const BALL_RADIUS = 0.108;

// Holding goes from the softest to the hardest throw, and back
const CHARGE_SECONDS = 1.1;
const STEP_SPEED = 0.5;
/** How far the pointer moves aside while it's held for all of the spin, in meters on the floor */
const SPIN_REACH = 0.6;
// Aiming at this distance from the foul line is easier than at the pins
const ARROWS_AT = 4.5;
const DOT_COUNT = 12;
const DOT_EVERY = 1.1;
// Where who throws stands, and who waits
const THROWER_AT = -0.95;
const WAITING_AT = -5.6;
const FALL_FRAMES = 4;
const HARD = new THREE.Color(0xef4444);

/** Where a throw is across the lane, that far along it. Same as in the plugin, which misses a bit */
export function pathOf({ from, to, spin }: BowlingAim, along: number): number {
  const curve = Math.max(along - HOOK_FROM, 0) / (HEAD_PIN - HOOK_FROM);
  return from + ((to - from) * along) / HEAD_PIN + spin * HOOK * curve ** 2;
}

/** What's on a score sheet: a strike is X, a spare is / */
export function marksOf(rolls: number[]): string[] {
  let left = PIN_COUNT;
  let isFresh = true;
  return rolls.map((pins) => {
    left -= pins;
    const mark = left > 0 ? (pins === 0 ? '–' : `${pins}`) : isFresh ? 'X' : '/';
    isFresh = left <= 0;
    if (isFresh) left = PIN_COUNT;
    return mark;
  });
}

/** What to say about the last throw of someone */
export function praise({ frames }: BowlingPlayer): string | null {
  const last = marksOf(frames[frames.length - 1] ?? []).at(-1);
  if (last === 'X') {
    const marks = frames.flatMap(marksOf);
    const strikes = marks.length - 1 - marks.findLastIndex((mark) => mark !== 'X');
    return strikes > 2 ? 'Turkey!' : strikes === 2 ? 'Double strike!' : 'Strike!';
  }
  return last === '/' ? 'Spare!' : last === '–' ? 'Nothing!' : null;
}

const pinSpot = (pin: number) => {
  const row = [0, 1, 3, 6].findLastIndex((first) => pin >= first);
  const place = pin - (row * (row + 1)) / 2;
  return {
    across: (place - row / 2) * PIN_SPACING,
    along: HEAD_PIN + row * PIN_SPACING * 0.866
  };
};

/** From a lane to the arena */
const onLane = (lane: number, across: number, along: number) => ({
  x: LANE_SPOTS[lane].x - along,
  z: LANE_SPOTS[lane].z - across
});

type Moved = { across: number; along: number };
type Lane = {
  game: BowlingGame | null;
  seen: BowlingThrow | null;
  // The one that's played back
  thrown: BowlingThrow | null;
  age: number;
  frame: number;
  // The ball, then the pins. Null when they aren't there
  from: (Moved | null)[];
  to: (Moved | null)[];
  // When pins started to fall, in frames, and where to
  falls: ({ at: number; heading: number } | null)[];
  ball: THREE.Mesh;
  monitor: ReturnType<typeof createMonitor>;
};

export function createBowling(callbacks: {
  ownId: () => number | null;
  onthrow: (aim: BowlingAim) => void;
  hasSound: () => boolean;
  /** From 0 to 1, how loud a lane is */
  loudness: (at: { x: number; z: number }) => number;
}) {
  const group = new THREE.Group();
  // For clicks: it's all the same thing to play at
  const approaches = LANE_SPOTS.map(({ x, z }) =>
    box([4.4, 0.012, 1.06], [x + 2.2, 0.0, z], 0xc99a5b)
  );
  const wood = mergeBoxes(approaches);
  setTarget(wood, { type: 'table', table: 'bowling' });
  group.add(wood);
  const pins = new THREE.InstancedMesh(
    buildPin(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }),
    LANE_COUNT * PIN_COUNT
  );
  pins.frustumCulled = false;
  pins.raycast = () => {};
  group.add(pins);

  const matrix = new THREE.Matrix4();
  const turned = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const lanes: Lane[] = LANE_SPOTS.map((spot, i) => {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 16),
      new THREE.MeshStandardMaterial({ roughness: 0.15, map: ballTexture() })
    );
    ball.visible = false;
    ball.raycast = () => {};
    const monitor = createMonitor(i);
    monitor.mesh.position.set(spot.x - 1.2, 2.95, spot.z);
    monitor.mesh.rotation.y = Math.PI / 2;
    group.add(ball, monitor.mesh);
    const lane: Lane = {
      game: null,
      seen: null,
      thrown: null,
      age: 0,
      frame: -1,
      from: [],
      to: [],
      falls: [],
      ball,
      monitor
    };
    setPins(lane, null);
    layPins(lane, i);
    return lane;
  });

  const dots = Array.from({ length: DOT_COUNT }, () => {
    const dot = glow(new THREE.CircleGeometry(0.045, 20), {
      color: 0xffffff,
      transparent: true,
      opacity: 0.85
    });
    dot.rotation.x = -Math.PI / 2;
    return dot;
  });
  const aimed = new THREE.Group().add(...dots);
  aimed.visible = false;
  group.add(aimed);

  const aim: BowlingAim = { from: 0, to: 0, power: 0, spin: 0 };
  // Since it's held, and where the pointer was then
  let charge: { age: number; pointer: number } | null = null;
  let pointer = 0;
  let viewed = 0;

  const ownLane = () =>
    lanes.findIndex(({ game }) => game?.players.some(({ id }) => id === callbacks.ownId()));
  const isOurTurn = (lane: Lane | undefined) =>
    lane !== undefined && lane.thrown === null && lane.game?.turn === callbacks.ownId();

  /** As they stand in `game` */
  function setPins(lane: Lane, game: BowlingGame | null) {
    lane.to = [
      null,
      ...Array.from({ length: PIN_COUNT }, (_, pin) =>
        (game?.standing[pin] ?? true) ? pinSpot(pin) : null
      )
    ];
    lane.from = lane.to;
    lane.falls = lane.to.map(() => null);
  }

  function layPins(lane: Lane, index: number) {
    const share = Math.min(Math.max(lane.age - lane.frame, 0), 1);
    for (let pin = 1; pin <= PIN_COUNT; pin++) {
      const [from, to, fall] = [lane.from[pin], lane.to[pin], lane.falls[pin]];
      const across = from && to ? from.across + (to.across - from.across) * share : 0;
      const along = from && to ? from.along + (to.along - from.along) * share : 0;
      const isThere = to !== null && along < PIT - 0.05;
      const { x, z } = onLane(index, across, along);
      const fallen = fall ? Math.min((lane.age - fall.at) / FALL_FRAMES, 1) : 0;
      if (fall) axis.set(Math.sin(fall.heading), 0, -Math.cos(fall.heading));
      else axis.set(1, 0, 0);
      turned.setFromAxisAngle(axis, (fallen * Math.PI) / 2);
      position.set(x, 0.01 + 0.05 * fallen, z);
      matrix.compose(position, turned, size.setScalar(isThere ? 1 : 0));
      pins.setMatrixAt(index * PIN_COUNT + pin - 1, matrix);
    }
    pins.instanceMatrix.needsUpdate = true;
  }

  function playBack(lane: Lane, index: number, seconds: number) {
    const { thrown } = lane;
    if (!thrown) return;
    lane.age += seconds * FRAMES_PER_SECOND;
    // A frame is where they are at its end
    while (lane.frame < Math.floor(lane.age) && lane.frame < thrown.frames.length) {
      lane.frame++;
      lane.from = lane.to;
      lane.to = [...lane.to];
      const moved = thrown.frames[lane.frame] ?? [];
      for (let i = 0; i < moved.length; i += 3) {
        const [number, across, along] = moved.slice(i, i + 3);
        const [before, now] = [lane.from[number], { across: across / 1000, along: along / 1000 }];
        lane.to[number] = now;
        lane.from[number] ??= now;
        if (number === 0 || lane.falls[number] || !before) continue;
        // On the ground: x is along the lane, the other way around, and z across it
        const heading = Math.atan2(before.across - now.across, before.along - now.along);
        lane.falls[number] = { at: lane.frame, heading };
      }
      const volume = callbacks.hasSound() ? callbacks.loudness(onLane(index, 0, 0)) : 0;
      if (thrown.clacks.includes(lane.frame) && volume > 0) {
        beep([900 + 500 * Math.random(), 300, 0.05], 0.05 * volume);
      }
    }
    const [from, to] = [lane.from[0], lane.to[0]];
    const share = Math.min(lane.age - lane.frame, 1);
    if (from && to) {
      const along = from.along + (to.along - from.along) * share;
      const across = from.across + (to.across - from.across) * share;
      const { x, z } = onLane(index, across, along);
      const isInGutter = Math.abs(across) > HALF_WIDTH + 0.03;
      lane.ball.visible = along < PIT - 0.1;
      lane.ball.position.set(x, isInGutter ? BALL_RADIUS - 0.06 : BALL_RADIUS + 0.01, z);
      lane.ball.rotation.set(0.4, 0, along / BALL_RADIUS);
    }
    const isSwept = lane.age > thrown.frames.length + (SWEEP_MS / 1000) * 0.6 * FRAMES_PER_SECOND;
    if (isSwept) for (const [pin, fall] of lane.falls.entries()) if (fall) lane.to[pin] = null;
    layPins(lane, index);
    if (lane.age < (throwMs(thrown) / 1000) * FRAMES_PER_SECOND) return;
    lane.thrown = null;
    lane.ball.visible = false;
    setPins(lane, lane.game);
    layPins(lane, index);
    lane.monitor.show(lane.game);
  }

  function power(): number {
    const phase = (charge?.age ?? 0) % 2;
    return phase < 1 ? phase : 2 - phase;
  }

  const bowling: TableGame & {
    show: (games: BowlingGame[] | null, throws: (BowlingThrow | null)[]) => void;
    /** The one in front of us */
    laneAt: (x: number, z: number) => number | null;
  } = {
    group,
    show(games, throws) {
      lanes.forEach((lane, i) => {
        const [game, thrown] = [games?.[i] ?? null, throws[i] ?? null];
        if (thrown !== lane.seen) {
          lane.seen = thrown;
          // What came before we were here is over
          if (thrown && lane.game) {
            const { players, turn } = lane.game;
            const thrower = players.find(({ id }) => id === turn);
            const material = lane.ball.material as THREE.MeshStandardMaterial;
            material.color.set(colorsOf(thrower?.member.user_id ?? '0').shirt);
            setPins(lane, lane.game);
            [lane.thrown, lane.age, lane.frame] = [thrown, 0, -1];
            if (lane === lanes[viewed]) charge = null;
          }
        }
        if (game === lane.game) return;
        lane.game = game;
        if (lane.thrown) return;
        setPins(lane, game);
        layPins(lane, i);
        lane.monitor.show(game);
      });
    },
    laneAt(x, z) {
      if (x > ALLEY.left + 5.5 || x < ALLEY.left) return null;
      const lane = LANE_SPOTS.findIndex((spot) => Math.abs(z - spot.z) < LANE_EVERY / 2);
      return lane === -1 ? null : lane;
    },
    spot() {
      const index = ownLane();
      if (index === -1) return null;
      const { game } = lanes[index];
      const player = game!.players.findIndex(({ id }) => id === callbacks.ownId());
      const isThrowing = game!.turn === callbacks.ownId();
      const at = isThrowing
        ? onLane(index, aim.from - 0.4, THROWER_AT)
        : onLane(index, (player - (game!.players.length - 1) / 2) * 0.65, WAITING_AT);
      return { ...at, yaw: Math.PI / 2 };
    },
    update(seconds, [right]) {
      lanes.forEach((lane, i) => playBack(lane, i, seconds));
      const index = ownLane();
      if (index !== -1) viewed = index;
      const isOurs = isOurTurn(lanes[index]);
      aimed.visible = isOurs;
      if (!isOurs) {
        charge = null;
        return null;
      }
      if (charge) {
        charge.age += seconds / CHARGE_SECONDS;
        aim.spin = THREE.MathUtils.clamp((pointer - charge.pointer) / SPIN_REACH, -1, 1);
      } else {
        aim.spin = 0;
        aim.from = THREE.MathUtils.clamp(
          aim.from + right * STEP_SPEED * seconds,
          -MAX_FROM,
          MAX_FROM
        );
        aim.to = THREE.MathUtils.clamp(pointer, -MAX_AIM, MAX_AIM);
      }
      aim.power = power();
      dots.forEach((dot, i) => {
        // They run ahead, the faster the harder
        const along = 0.4 + (i + (charge ? (charge.age * 3) % 1 : 0)) * DOT_EVERY;
        const { x, z } = onLane(index, pathOf(aim, along), along);
        dot.position.set(x, 0.022, z);
        // As easy to see further away
        dot.scale.setScalar(1 + along * 0.2);
        dot.material.color.set(0xffffff).lerp(HARD, aim.power);
      });
      const { x, z } = onLane(index, pathOf(aim, 6), 6);
      return new THREE.Vector3(x, 0.05, z);
    },
    pointAt(across) {
      pointer = across;
    },
    press() {
      if (isOurTurn(lanes[ownLane()])) charge = { age: 0, pointer };
    },
    release() {
      if (!charge || !isOurTurn(lanes[ownLane()])) return;
      callbacks.onthrow({ ...aim });
      charge = null;
    },
    view(_, aspect) {
      const { game, thrown, to, from, age, frame } = lanes[viewed];
      const [start, end] = [from[0]?.along ?? 0, to[0]?.along ?? 0];
      const rolled = thrown ? start + (end - start) * Math.min(Math.max(age - frame, 0), 1) : 0;
      // After the ball, but not into the pins
      const followed = Math.min(Math.max(rolled - 3, 0), 16.5);
      // Over the head of someone else who throws
      const isOurs = thrown !== null || game?.turn === callbacks.ownId();
      const back = (aspect < 1 ? 3.4 : 2.3) + (isOurs ? 0 : 2.2);
      const { x, z } = onLane(viewed, 0, followed - back);
      const eye = new THREE.Vector3(x, isOurs ? 1.75 : 2.5, z);
      return { eye, yaw: Math.PI / 2, pitch: -0.16 - followed * 0.008, near: 0.05 };
    },
    toTable({ origin, direction }) {
      // Where it's as far as the arrows
      const { x, z } = LANE_SPOTS[viewed];
      const distance = (x - ARROWS_AT - origin.x) / direction.x;
      return distance > 0 ? { x: z - (origin.z + direction.z * distance), z: 0 } : null;
    },
    isNear: (x, z) => bowling.laneAt(x, z) !== null
  };
  return bowling;
}

/** Above the foul line of each lane, towards the players */
function createMonitor(lane: number) {
  const { canvas, context } = newCanvas(768, 400);
  const texture = canvasTexture(canvas);
  const mesh = glow(new THREE.PlaneGeometry(1.92, 1), { map: texture });
  function draw(game: BowlingGame | null) {
    context.fillStyle = '#140a2e';
    context.fillRect(0, 0, 768, 400);
    context.fillStyle = '#ff3d9a';
    context.fillRect(0, 0, 768, 8);
    context.textBaseline = 'middle';
    const players = game?.players ?? [];
    if (players.length === 0) {
      context.textAlign = 'center';
      context.fillStyle = '#22d3ee';
      context.font = '900 190px system-ui, sans-serif';
      context.fillText(`${lane + 1}`, 384, 180);
      context.font = '600 44px system-ui, sans-serif';
      context.fillStyle = '#e9d5ff';
      context.fillText('Lane free', 384, 320);
      texture.needsUpdate = true;
      return;
    }
    const height = Math.min(384 / players.length, 128);
    players.forEach(({ id, member, frames, totals }, i) => {
      const top = 14 + i * height;
      const isTheirs = id === game!.turn;
      context.fillStyle = isTheirs ? '#4c1d95' : '#221344';
      context.fillRect(6, top, 756, height - 6);
      context.textAlign = 'left';
      context.fillStyle = isTheirs ? '#fde047' : '#ffffff';
      context.font = `700 ${Math.min(height * 0.3, 30)}px system-ui, sans-serif`;
      context.fillText(member.username, 14, top + height * 0.28, 150);
      context.font = `900 ${Math.min(height * 0.42, 46)}px system-ui, sans-serif`;
      context.fillText(`${totals.at(-1) ?? 0}`, 14, top + height * 0.68);
      context.textAlign = 'center';
      for (let frame = 0; frame < FRAME_COUNT; frame++) {
        const left = 172 + frame * 58;
        context.fillStyle = '#0f0722';
        context.fillRect(left, top + 5, frame === 9 ? 62 : 54, height - 16);
        context.fillStyle = '#f5f3ff';
        context.font = `600 ${Math.min(height * 0.28, 26)}px system-ui, sans-serif`;
        context.fillText(marksOf(frames[frame] ?? []).join(' '), left + 28, top + height * 0.3, 50);
        context.fillStyle = '#22d3ee';
        context.fillText(`${totals[frame] ?? ''}`, left + 28, top + height * 0.67, 50);
      }
    });
    texture.needsUpdate = true;
  }
  draw(null);
  return { mesh, show: draw };
}

/** Standing on the ground, white with red stripes */
export function buildPin(): THREE.BufferGeometry {
  const outline = [
    [0.001, 0],
    [0.026, 0],
    [0.036, 0.03],
    [0.06, 0.115],
    [0.05, 0.18],
    [0.024, 0.255],
    [0.032, 0.33],
    [0.02, 0.37],
    [0.001, 0.38]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(outline).getPoints(24);
  const geometry = new THREE.LatheGeometry(
    curve.map(({ x, y }) => new THREE.Vector2(Math.max(x, 0.001), y)),
    16
  );
  const { position } = geometry.attributes;
  const colors = Array.from({ length: position.count }, (_, i) => {
    const y = position.getY(i);
    return (y > 0.225 && y < 0.245) || (y > 0.265 && y < 0.285) ? [0.75, 0.05, 0.08] : [1, 1, 0.97];
  });
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
  return geometry;
}

/** Marbled, for people to see it roll, with its holes */
function ballTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 64);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 26; i++) {
    context.fillStyle = `rgb(0 0 0 / ${0.12 + 0.2 * Math.random()})`;
    context.beginPath();
    const [x, y] = [Math.random() * 128, Math.random() * 64];
    context.ellipse(x, y, 4 + Math.random() * 12, 2 + Math.random() * 4, x, 0, 2 * Math.PI);
    context.fill();
  }
  context.fillStyle = '#000000';
  for (const [x, y] of [
    [60, 30],
    [66, 30],
    [63, 37]
  ]) {
    context.beginPath();
    context.arc(x, y, 2, 0, 2 * Math.PI);
    context.fill();
  }
  return canvasTexture(canvas);
}
