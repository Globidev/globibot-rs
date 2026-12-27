// The course of the Grand Prix, and what each racer's page keeps track of: the llm plugin only has
// the race. Through the house, around the terrace, and back: there's one doorway between them, so
// racers cross each other in it
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { FIRE_SPOT } from './house';

/** Same as `View` in `grand_prix.rs` of the llm plugin */
export type Race = {
  vehicle: number;
  phase: 'ready' | 'racing' | 'over';
  left_ms: number;
  elapsed_ms: number;
  laps: number;
  // The first one first. On the grid, in the order they came
  racers: Racer[];
};
export type Racer = {
  id: number;
  member: DiscordMember;
  laps_ms: number[];
  gates: number;
  has_bonus: boolean;
  total_ms: number | null;
};
/** By the clock of the page */
export type RaceNow = Race & { until: number; startedAt: number };
/** By vehicle. `ghost` is the path of the best one */
export type BestLaps = Record<
  number,
  { best: { member: DiscordMember; ms: number }[]; ghost: number[] }
>;

type Point = { x: number; z: number };

/** The arch, towards the east. Everything between the stage and the windows */
export const START = { x: 6.5, z: 10.8, north: 8.8, south: 14.4 };

/** Racers go through all of them, in this order, then over the line */
export const GATES: Point[] = [
  { x: 18.5, z: 10.6 },
  { x: 20, z: 2 },
  { x: 12, z: -1 },
  { x: 0, z: -0.4 },
  { x: -10.6, z: -1.2 },
  { x: -10.7, z: -8.5 },
  { x: -12.4, z: -11.5 },
  { x: -20.6, z: -11.4 },
  { x: -20.8, z: 0 },
  { x: -20.9, z: 11.9 },
  { x: -10, z: 12.2 },
  { x: 1.2, z: 13.2 },
  { x: 2, z: 17.3 },
  { x: 17.9, z: 17.3 },
  { x: 18.2, z: 26.7 },
  { x: 3, z: 26.9 },
  { x: -5.9, z: 22.5 },
  { x: -16.5, z: 21.5 },
  { x: -15, z: 17.2 },
  { x: -1.5, z: 17 },
  { x: 0.4, z: 13.3 }
];
const GATE_RADIUS = 3;
export const GATES_PER_LAP = GATES.length + 1;

/** Behind the line, two by two */
export function gridSpot(index: number): Point {
  const row = Math.floor(index / 2) % 5;
  return { x: 4.2 - row * 2.4, z: index % 2 === 0 ? 10.3 : 12.3 };
}

export const isNearStart = (x: number, z: number) => x > 1 && x < 8 && z > 9.4 && z < 14.6;

const hasPassed = (gate: number, { x, z }: Point) =>
  gate < GATES.length
    ? Math.hypot(x - GATES[gate].x, z - GATES[gate].z) < GATE_RADIUS
    : x >= START.x && x < START.x + 5 && z > START.north && z < START.south + 0.6;

// Same as in the llm plugin: x and z of each point of a lap, in centimeters
const PATH_POINTS = 64;

export type LapEvent = {
  // Over the whole race
  gates: number;
  lap: { ms: number; path: number[]; hasBonus: boolean } | null;
};

/** One race of ours. Times are by the clock of the page, in milliseconds */
export function createDrive(startedAt: number) {
  let gates = 0;
  let lapStartedAt = startedAt;
  let trail: (Point & { at: number })[] = [];
  const circle = createCircle();
  let hasBonus = false;
  return {
    /** The one they go to now, `GATES.length` for the line */
    get next() {
      return gates % GATES_PER_LAP;
    },
    get lapStartedAt() {
      return lapStartedAt;
    },
    get hasBonus() {
      return hasBonus;
    },
    /** With every frame. Null when nothing happened */
    update({ x, z }: Point, now: number): LapEvent | null {
      trail.push({ x, z, at: now });
      hasBonus ||= circle(x, z);
      if (!hasPassed(gates % GATES_PER_LAP, { x, z })) return null;
      gates++;
      if (gates % GATES_PER_LAP !== 0) return { gates, lap: null };
      const lap = { ms: Math.round(now - lapStartedAt), path: toPath(trail), hasBonus };
      lapStartedAt = now;
      trail = [{ x, z, at: now }];
      return { gates, lap };
    }
  };
}

/** Whether someone went all the way around the fire pit, in one go. Asked with every frame */
function createCircle() {
  let angle: number | null = null;
  let turned = 0;
  return (x: number, z: number): boolean => {
    const [dx, dz] = [x - FIRE_SPOT.x, z - FIRE_SPOT.z];
    if (Math.hypot(dx, dz) > 4.2) {
      angle = null;
      turned = 0;
      return false;
    }
    const newAngle = Math.atan2(dz, dx);
    if (angle !== null) {
      const change = newAngle - angle;
      turned += Math.atan2(Math.sin(change), Math.cos(change));
    }
    angle = newAngle;
    return Math.abs(turned) >= 2 * Math.PI;
  };
}

function toPath(trail: (Point & { at: number })[]): number[] {
  const [from, to] = [trail[0].at, trail[trail.length - 1].at];
  let i = 0;
  return Array.from({ length: PATH_POINTS }, (_, point) => {
    const at = from + ((to - from) * point) / (PATH_POINTS - 1);
    while (i < trail.length - 1 && trail[i].at < at) i++;
    return [trail[i].x, trail[i].z].map((meters) => Math.round(meters * 100));
  }).flat();
}

/** Where a ghost is, `share` of the way through its lap. Null when it's done */
export function ghostAt(path: number[], share: number): (Point & { heading: number }) | null {
  const last = path.length / 2 - 1;
  if (last < 1 || share < 0 || share >= 1) return null;
  const at = share * last;
  const i = Math.floor(at);
  const point = (index: number) => {
    const clamped = Math.min(Math.max(index, 0), last);
    return { x: path[clamped * 2] / 100, z: path[clamped * 2 + 1] / 100 };
  };
  // Catmull-Rom: straight lines would look like a robot
  const points = [-1, 0, 1, 2].map((offset) => point(i + offset));
  const t = at - i;
  const along = (axis: 'x' | 'z') => {
    const [a, b, c, d] = points.map((p) => p[axis]);
    const [k1, k2, k3] = [c - a, 2 * a - 5 * b + 4 * c - d, 3 * b - a - 3 * c + d];
    return {
      value: b + 0.5 * t * (k1 + t * (k2 + t * k3)),
      slope: k1 + t * (2 * k2 + 3 * t * k3)
    };
  };
  const [x, z] = [along('x'), along('z')];
  return { x: x.value, z: z.value, heading: Math.atan2(-x.slope, -z.slope) };
}

export function formatTime(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const seconds = ((tenths % 600) / 10).toFixed(1);
  const minutes = Math.floor(tenths / 600);
  return minutes > 0 ? `${minutes}:${seconds.padStart(4, '0')}` : seconds;
}
