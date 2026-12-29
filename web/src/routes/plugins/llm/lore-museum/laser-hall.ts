/**
 * The hall of the laser tag: where it is, its walls, and what a shot meets there. People only come
 * in through its door in the Arena, see `laser-tag.ts`. Everything is the same in the llm plugin
 * (`laser_tag.rs`), whose bots walk around the walls: a test there compares them.
 */
import { BODY, type Rect } from './city';

/** Far from the other floors, on the same ground */
export const LASER_Z = -5500;
export const HALF_HALL = { x: 22, z: 16 };
export const HALL_HEIGHT = 4.2;

type Point = { x: number; z: number };
export type Point3 = { x: number; y: number; z: number };

const HIGH = 3.2;
const LOW = 1.1;
// From west to east, from north to south, and how high, seen from the middle. The other half of the
// hall is the same, turned around the middle: it's fair, whichever side a team is on
// prettier-ignore
const WALLS: [west: number, east: number, north: number, south: number, height: number][] = [
  [-17.2, -16.8, -3.5, 3.5, HIGH],
  [-17, -11, -8.2, -7.8, HIGH],
  [-11.2, -10.8, -12.5, -7.8, HIGH],
  [-17, -13, 7.8, 8.2, HIGH],
  [-13.2, -12.8, 3.5, 8.2, HIGH],
  [-12.7, -12.3, -4.5, 0.5, HIGH],
  [-8.2, -7.8, -5, -1, HIGH],
  [-8.2, -3.5, -5.2, -4.8, HIGH],
  [-8.5, -8.1, 3, 11, HIGH],
  [-4.8, -1, 8.8, 9.2, HIGH],
  [-6, -5.6, -13, -8.5, HIGH],
  [-1.2, 1.2, -1.2, 1.2, HIGH],
  [-15.2, -13.8, -12.7, -11.3, LOW],
  [-5.6, -3.2, 1.8, 2.4, LOW],
  [-2.4, -1.8, -9, -6.6, LOW],
  [-15.2, -13.8, 11.3, 12.7, LOW],
  [-19.6, -18.2, -9.6, -9, LOW],
  [-5.4, -3.4, 12.6, 13.2, LOW]
];
export type Wall = Rect & { height: number };
/** Of both halves, in the scene */
export const LASER_WALLS: Wall[] = WALLS.flatMap(([left, right, north, south, height]) => [
  { left, right, north: LASER_Z + north, south: LASER_Z + south, height },
  // The tower in the middle is its own other half
  ...(left === -right
    ? []
    : [{ left: -right, right: -left, north: LASER_Z - south, south: LASER_Z - north, height }])
]);

/** Of each team: a light on top of a column */
export const LASER_BASES = [-20.3, 20.3].map((x) => ({ x, z: LASER_Z }));
export const BASE_LIGHT = 2.4;
const HALF_BASE = 0.5;
/** To take one, in meters and in seconds */
export const BASE_REACH = 13;
export const BASE_SECONDS = 3;

export const LASER_AREAS: Rect[] = [
  {
    left: -HALF_HALL.x,
    right: HALF_HALL.x,
    north: LASER_Z - HALF_HALL.z,
    south: LASER_Z + HALF_HALL.z
  }
];
export const LASER_FURNITURE: Rect[] = [
  ...LASER_WALLS,
  ...LASER_BASES.map(({ x, z }) => ({
    left: x - HALF_BASE,
    right: x + HALF_BASE,
    north: z - HALF_BASE,
    south: z + HALF_BASE
  }))
];

/** How far a line goes through a box, from 0 to 1. Null when it doesn't meet it */
function meets(from: Point3, to: Point3, { left, right, north, south, height }: Wall) {
  let [enters, leaves] = [0, 1];
  for (const [start, end, low, high] of [
    [from.x, to.x, left, right],
    [from.z, to.z, north, south],
    [from.y, to.y, 0, height]
  ]) {
    const way = end - start;
    if (Math.abs(way) < 1e-6) {
      if (start < low || start > high) return null;
      continue;
    }
    const [a, b] = [(low - start) / way, (high - start) / way];
    enters = Math.max(enters, Math.min(a, b));
    leaves = Math.min(leaves, Math.max(a, b));
  }
  return enters < leaves ? enters : null;
}

/** Whether nothing is in between */
export const isInSight = (from: Point3, to: Point3) =>
  LASER_WALLS.every((wall) => meets(from, to, wall) === null);

const HALL: Wall = { ...LASER_AREAS[0], height: HALL_HEIGHT };
/** Where a shot ends when it hits nobody */
export function endOfShot(from: Point3, direction: Point3): Point3 {
  const at = (share: number) => ({
    x: from.x + direction.x * share,
    y: from.y + direction.y * share,
    z: from.z + direction.z * share
  });
  // Further than the hall is wide
  const FAR = 80;
  // Out of the hall: the same as into it from the other way
  const out = 1 - (meets(at(FAR), from, HALL) ?? 0);
  const shares = LASER_WALLS.map((wall) => meets(from, at(FAR), wall) ?? 1);
  return at(FAR * Math.min(out, ...shares));
}

export type Target = Point & {
  id: number;
  /** While they jump */
  y: number;
  isCrouching: boolean;
};
const RADIUS = 0.34;
const HEIGHT = 1.85;
const CROUCHED_HEIGHT = 1.45;

/** Who a shot hits first, before `end`. `help` is how far next to them it can go */
export function hitBy(from: Point3, end: Point3, targets: Target[], help = 0): Target | null {
  const [dx, dy, dz] = [end.x - from.x, end.y - from.y, end.z - from.z];
  const flat = dx * dx + dz * dz;
  if (flat === 0) return null;
  let closest: { target: Target; share: number } | null = null;
  for (const target of targets) {
    const share = ((target.x - from.x) * dx + (target.z - from.z) * dz) / flat;
    if (share <= 0 || share > 1 || (closest && share > closest.share)) continue;
    const aside = Math.hypot(from.x + dx * share - target.x, from.z + dz * share - target.z);
    const height = from.y + dy * share - target.y;
    const top = target.isCrouching ? CROUCHED_HEIGHT : HEIGHT;
    if (aside > RADIUS + help || height < -help || height > top + help) continue;
    closest = { target, share };
  }
  return (closest as { target: Target } | null)?.target ?? null;
}

/** Whether someone can stand there, for tests */
export const isFreeInHall = ({ x, z }: Point) =>
  LASER_AREAS.some(
    ({ left, right, north, south }) =>
      x > left + BODY && x < right - BODY && z > north + BODY && z < south - BODY
  ) &&
  !LASER_FURNITURE.some(
    ({ left, right, north, south }) =>
      x > left - BODY && x < right + BODY && z > north - BODY && z < south + BODY
  );
