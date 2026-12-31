// The go-kart races of the arena, and what each racer's page keeps track of: the llm plugin only has
// the race. Positions are in meters from the middle of the circuit
import { onTrack, placeOnTrack, START, TRACK_LENGTH } from './circuit';
import type { Item, SentHit, SentItem } from './kart-items';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

/** Same as `View` in `grand_prix.rs` of the llm plugin */
export type Race = {
  vehicle: number;
  phase: 'ready' | 'racing' | 'over';
  left_ms: number;
  elapsed_ms: number;
  laps: number;
  // The first one first. On the grid, in the order they came
  racers: Racer[];
  // Not from an older plugin, which has nothing to throw
  items?: SentItem[];
  last_hit?: SentHit | null;
};
export type Racer = {
  id: number;
  member: DiscordMember;
  laps_ms: number[];
  gates: number;
  total_ms: number | null;
  // Whether they still have theirs
  banana?: boolean;
  shell?: boolean;
};
/** By the clock of the page */
export type RaceNow = Omit<Race, 'items'> & {
  until: number;
  startedAt: number;
  items?: Item[];
  /** When `last_hit` was */
  hitAt: number;
};
/** By vehicle. `ghost` is the path of the best one */
export type BestLaps = Record<
  number,
  { best: { member: DiscordMember; ms: number }[]; ghost: number[] }
>;

/** `path` like the one of a ghost */
export type Lap = { ms: number; path: number[] };

type Point = { x: number; z: number };

/** Racers go through all of them, in this order, then over the line */
export const GATES: Point[] = Array.from({ length: 13 }, (_, i) => onTrack((i + 1) / 14));
// The track is 9 m wide
const GATE_RADIUS = 6;
export const GATES_PER_LAP = GATES.length + 1;

/** Behind the line, two by two */
export function gridSpot(index: number): Point {
  const row = Math.floor(index / 2) % 6;
  return { x: START.x - 2 - row * 2.8, z: START.z + (index % 2 === 0 ? -1.8 : 1.8) };
}

/** In the paddock, or on the grid */
export const isNearStart = ({ x, z }: Point) => Math.abs(x) < 14 && z > -32 && z < START.z + 5;

export const isAtLine = (at: Point) => hasPassed(GATES.length, at);
const hasPassed = (gate: number, { x, z }: Point) =>
  gate < GATES.length
    ? Math.hypot(x - GATES[gate].x, z - GATES[gate].z) < GATE_RADIUS
    : x >= START.x && x < START.x + 8 && Math.abs(z - START.z) < 5;

// Same as in the llm plugin: x and z of each point of a lap, in centimeters
const PATH_POINTS = 64;

export type LapEvent = {
  // Over the whole race
  gates: number;
  lap: Lap | null;
};

const LINE = placeOnTrack(START).along;
/** Meters from the line, below zero on the grid. The closest to `before`: the track is a circle */
function metersAt(at: Point, before: number): number {
  const meters = placeOnTrack(at).along - LINE;
  return meters + Math.round((before - meters) / TRACK_LENGTH) * TRACK_LENGTH;
}

/** How long a lap took to be `meters` from the line */
export function createPace({ ms, path }: Lap): (meters: number) => number {
  const points: number[] = [];
  for (let i = 0; i < path.length; i += 2) {
    const before = points.at(-1) ?? 0;
    // Never back, for who spins or hits a barrier
    points.push(
      Math.max(
        metersAt({ x: path[i] / 100, z: path[i + 1] / 100 }, before),
        points.at(-1) ?? -Infinity
      )
    );
  }
  return (meters) => {
    const next = points.findIndex((point) => point > meters);
    if (next === 0) return 0;
    if (next === -1) return ms;
    const share = (meters - points[next - 1]) / (points[next] - points[next - 1]);
    return ((next - 1 + share) / (points.length - 1)) * ms;
  };
}

/** What `LapTimer.svelte` shows. Differences are in milliseconds, below zero when we're faster */
export type LapTime = {
  ms: number;
  /** Still shown for a while after the line */
  isDone: boolean;
  /** Not in a race: it doesn't count */
  isPractice: boolean;
  /** Under it */
  note?: string;
  /** To our best lap. Null without one, or when it's the fastest */
  toOwn: number | null;
  toFastest: { diff: number; username: string; isOurs: boolean } | null;
};

/** One race of ours. Times are by the clock of the page, in milliseconds */
export function createDrive(startedAt: number) {
  let gates = 0;
  let lapStartedAt = startedAt;
  let trail: (Point & { at: number })[] = [];
  let meters = 0;
  return {
    /** From the line */
    get meters() {
      return meters;
    },
    /** The one they go to now, `GATES.length` for the line */
    get next() {
      return gates % GATES_PER_LAP;
    },
    get lapStartedAt() {
      return lapStartedAt;
    },
    /** With every frame. Null when nothing happened */
    update({ x, z }: Point, now: number): LapEvent | null {
      trail.push({ x, z, at: now });
      meters = metersAt({ x, z }, meters);
      if (!hasPassed(gates % GATES_PER_LAP, { x, z })) return null;
      gates++;
      if (gates % GATES_PER_LAP !== 0) return { gates, lap: null };
      const lap = { ms: Math.round(now - lapStartedAt), path: toPath(trail) };
      lapStartedAt = now;
      meters -= TRACK_LENGTH;
      trail = [{ x, z, at: now }];
      return { gates, lap };
    }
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

/** With its sign */
export const formatDiff = (ms: number) =>
  `${ms < 0 ? '−' : '+'}${(Math.abs(ms) / 1000).toFixed(2)}`;

export function formatTime(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const seconds = ((tenths % 600) / 10).toFixed(1);
  const minutes = Math.floor(tenths / 600);
  return minutes > 0 ? `${minutes}:${seconds.padStart(4, '0')}` : seconds;
}
