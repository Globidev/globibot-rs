// The foosball. The ball moves in the llm plugin: we send where our hands are, and show the rest
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { mesh } from './accessories';
import { box, mergeBoxes, setTarget } from './furniture';
import { FOOSBALL_SPOT } from './house';
import { cylinder, DARK_WOOD, place, WOOD } from './living-room';
import { beep } from './sounds';
import { onTable, viewFromAbove, type TableGame } from './table-game';

/** Same as `View` in the llm plugin. The first side is red, on the left */
export type FoosballGame = {
  players: ({ id: number; member: DiscordMember } | null)[];
  score: [number, number];
  // By side
  winner: number | null;
};
/** Same as `Moment` in the llm plugin. In millimeters */
export type FoosballMoment = {
  ball: [number, number];
  rods: [number, number];
  kicks: [boolean, boolean];
};

const FIELD = 0.77;
const BALL_RADIUS = 0.022;
const REACH = 0.1;
/** Same in the llm plugin */
const RODS = [
  { x: -0.5, side: 0, men: 1 },
  { x: -0.3, side: 0, men: 3 },
  { x: -0.1, side: 1, men: 3 },
  { x: 0.1, side: 0, men: 3 },
  { x: 0.3, side: 1, men: 3 },
  { x: 0.5, side: 1, men: 1 }
];
const SIDE_COLORS = [0xdc2626, 0x2563eb];
// Behind the plugin, to always know what comes next
const DELAY_MS = 70;
const SEND_EVERY_MS = 50;
const KEY_SPEED = 3.5;

/** Between the two moments around `at`, or the last one */
export function momentAt(
  moments: { at: number; moment: FoosballMoment }[],
  at: number
): FoosballMoment | null {
  const next = moments.findIndex((other) => other.at > at);
  if (next <= 0) return moments[next === 0 ? 0 : moments.length - 1]?.moment ?? null;
  const [a, b] = [moments[next - 1], moments[next]];
  // It's back in the middle after a goal: it didn't roll there
  if (Math.abs(a.moment.ball[0] - b.moment.ball[0]) > 250) return b.moment;
  const share = (at - a.at) / (b.at - a.at);
  const mix = (from: [number, number], to: [number, number]): [number, number] => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share
  ];
  return {
    ball: mix(a.moment.ball, b.moment.ball),
    rods: mix(a.moment.rods, b.moment.rods),
    kicks: a.moment.kicks
  };
}

export function createFoosball(callbacks: {
  ownId: () => number | null;
  onplay: (at: number, kicks: boolean) => void;
  hasSound: () => boolean;
}) {
  const BLACK = 0x18181b;
  const body = mergeBoxes([
    box([1.44, 0.06, 0.8], [0, 0.72, 0], DARK_WOOD),
    box([1.3, 0.02, 0.66], [0, 0.76, 0], 0x2f8f46),
    box([0.012, 0.004, 0.66], [0, 0.772, 0], 0xffffff),
    ...[-1, 1].flatMap((side) => [
      box([1.44, 0.26, 0.07], [0, 0.85, side * 0.365], WOOD),
      box([0.07, 0.26, 0.66], [side * 0.685, 0.85, 0], WOOD),
      box([0.02, 0.12, 0.22], [side * 0.645, 0.83, 0], BLACK),
      ...[-0.3, 0.3].map((z) => box([0.09, 0.7, 0.09], [side * 0.62, 0.35, z], DARK_WOOD))
    ])
  ]);
  const rods = RODS.map(({ x, side, men }) => {
    const bar = cylinder(0.01, 0.01, 1.15, [0, 0, 0], 0x9ca3af);
    bar.rotation.x = Math.PI / 2;
    const handle = cylinder(0.028, 0.028, 0.14, [0, 0, side === 0 ? 0.6 : -0.6], BLACK);
    handle.rotation.x = Math.PI / 2;
    const rod = new THREE.Group();
    rod.position.set(x, 0.86, 0);
    rod.add(
      mergeBoxes([
        bar,
        handle,
        ...Array.from({ length: men }, (_, man) => (man - (men - 1) / 2) * 0.2).flatMap((z) => [
          box([0.035, 0.13, 0.05], [0, -0.02, z], SIDE_COLORS[side]),
          mesh(new THREE.SphereGeometry(0.022, 10, 8), 0xf1c9a5, [0, 0.06, z])
        ])
      ])
    );
    return rod;
  });
  const ball = mesh(new THREE.SphereGeometry(BALL_RADIUS, 14, 10), 0xffffff, [
    0,
    FIELD + BALL_RADIUS,
    0
  ]);
  const table = place(FOOSBALL_SPOT, [body, ...rods, ball]);
  setTarget(table, { type: 'table', table: 'foosball' });

  let game: FoosballGame | null = null;
  let moments: { at: number; moment: FoosballMoment }[] = [];
  let last: FoosballMoment | null = null;
  // From -1 to 1
  let hand = 0;
  let wantsKick = false;
  let sent = '';
  let sentAt = 0;
  const kicked = [1, 1];

  const ownSide = () => game?.players.findIndex((p) => p?.id === callbacks.ownId()) ?? -1;

  const foosball: TableGame & {
    show: (newGame: FoosballGame | null) => void;
    move: (moment: FoosballMoment) => void;
  } = {
    group: table,
    show(newGame) {
      if (newGame === game) return;
      const goals = (of: FoosballGame | null) => (of ? of.score[0] + of.score[1] : 0);
      if (goals(newGame) > goals(game) && ownSide() !== -1 && callbacks.hasSound()) {
        beep([520, 1040, 0.25]);
      }
      game = newGame;
    },
    move(moment) {
      if (moment === last) return;
      last = moment;
      moments = [...moments.slice(-8), { at: performance.now(), moment }];
    },
    spot() {
      const side = ownSide();
      if (side === -1) return null;
      return side === 0
        ? { x: FOOSBALL_SPOT.x, z: FOOSBALL_SPOT.z + 1, yaw: 0 }
        : { x: FOOSBALL_SPOT.x, z: FOOSBALL_SPOT.z - 1, yaw: Math.PI };
    },
    update(seconds, [right, forward]) {
      const now = performance.now();
      const side = ownSide();
      const moment = momentAt(moments, now - DELAY_MS);
      if (moment) {
        const [x, z] = moment.ball;
        ball.position.set(x / 1000, FIELD + BALL_RADIUS, z / 1000);
      }
      if (side !== -1) {
        hand = THREE.MathUtils.clamp(hand + (right - forward) * KEY_SPEED * seconds, -1, 1);
        if (wantsKick) kicked[side] = 0;
        const message = `${hand.toFixed(2)}`;
        if (wantsKick || (message !== sent && now - sentAt > SEND_EVERY_MS)) {
          callbacks.onplay(Number(message), wantsKick);
          [sent, sentAt, wantsKick] = [message, now, false];
        }
      }
      for (const i of [0, 1]) {
        kicked[i] += seconds;
        // Ours is shown right away
        if (i !== side && moment?.kicks[i] && kicked[i] > 0.2) kicked[i] = 0;
      }
      RODS.forEach((rod, i) => {
        const at = rod.side === side ? hand * REACH : (moment?.rods[rod.side] ?? 0) / 1000;
        rods[i].position.z = at;
        // Back, then through the ball
        const swing = kicked[rod.side] < 0.2 ? Math.sin((kicked[rod.side] / 0.2) * Math.PI) : 0;
        rods[i].rotation.z = (rod.side === 0 ? 1 : -1) * swing * 1.3;
      });
      return null;
    },
    pointAt: (_, z) => void (hand = THREE.MathUtils.clamp(z / 0.24, -1, 1)),
    press() {
      wantsKick = true;
      if (ownSide() !== -1 && callbacks.hasSound()) beep([260, 160, 0.05], 0.03);
    },
    release() {},
    view: (fov, aspect) => viewFromAbove(FOOSBALL_SPOT, FIELD, [1.55, 0.95], fov, aspect),
    toTable: (ray) => onTable(FOOSBALL_SPOT, FIELD, ray),
    isNear: (x, z) => Math.abs(x - FOOSBALL_SPOT.x) < 1.9 && Math.abs(z - FOOSBALL_SPOT.z) < 1.7
  };
  return foosball;
}
