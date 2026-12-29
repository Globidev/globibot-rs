/**
 * The hall of the laser tag, with two levels: ramps, balconies along the walls, a platform on each
 * side and a tower in the middle, with bridges to them. People only come in through its door in the
 * Arena, see `laser-tag.ts`. Its pieces are the same in the llm plugin (`laser_tag.rs`), whose bots
 * walk around them: a test there compares them
 */
import { BODY, type Rect } from './city';
import type { Solid } from './ground';

/** Far from the other floors, on the same ground. Same in the plugin, like everything below */
export const LASER_Z = -5700;
export const HALF_HALL = { x: 37, z: 25 };
export const HALL_HEIGHT = 8.4;
/** What people stand on upstairs */
export const UPSTAIRS = 3.2;
const SLAB = 0.2;
const RAIL = 0.9;
const TALL = 5.6;

type Point = { x: number; z: number };
export type Point3 = { x: number; y: number; z: number };
export type Kind = 'wall' | 'crate' | 'slab' | 'rail' | 'ramp' | 'base';
/** Ramps go up from `bottom` to `top`, towards the west or the east */
export type Piece = Rect & { kind: Kind; bottom: number; top: number; rises?: 'west' | 'east' };

type Sides = [west: number, east: number, north: number, south: number];
const upTo = (kind: Kind, bottom: number, top: number, sides: Sides[]): Piece[] =>
  sides.map(([left, right, north, south]) => ({ kind, bottom, top, left, right, north, south }));
const ramp = (rises: 'west' | 'east', [left, right, north, south]: Sides): Piece => ({
  ...{ kind: 'ramp', bottom: 0, top: UPSTAIRS, rises },
  ...{ left, right, north, south }
});

// Seen from the middle. The other half of the hall is the same, turned around the middle
// prettier-ignore
const HALF: Piece[] = [
  ...upTo('slab', UPSTAIRS - SLAB, UPSTAIRS, [
    // The balcony over the corner of the base, then along the southern wall
    [-37, -28, 13, 25],
    [-28, 20, 20.5, 25],
    // From there to the tower
    [-1.75, 1.75, 5, 20.5],
    // The platform, and its bridge to the northern wall
    [-21, -15, -14, -8],
    [-19.5, -16.5, -20.5, -14]
  ]),
  ramp('west', [-28, -20.5, 14.5, 17.5]),
  ramp('west', [20, 27.5, 21.3, 24.3]),
  ramp('west', [-15, -7.5, -12.5, -9.5]),
  // To the tower
  ramp('east', [-12.5, -5, -1.5, 1.5]),
  ...upTo('rail', UPSTAIRS, UPSTAIRS + RAIL, [
    [-37, -28, 13, 13.12],
    [-28.12, -28, 13, 14.5],
    [-28.12, -28, 17.5, 20.5],
    [-28, -1.75, 20.5, 20.62],
    [1.75, 16.5, 20.5, 20.62],
    [-1.75, -1.63, 5, 20.5],
    [1.63, 1.75, 5, 20.5],
    // Of the tower
    [-5, -1.75, 4.88, 5],
    [1.75, 5, 4.88, 5],
    [-5, -4.88, 1.5, 5],
    [-5, -4.88, -5, -1.5],
    // Of the platform
    [-21, -19.5, -14, -13.88],
    [-16.5, -15, -14, -13.88],
    [-21, -20.88, -14, -8],
    [-21, -15, -8.12, -8],
    [-15.12, -15, -14, -12.5],
    [-15.12, -15, -9.5, -8],
    [-19.5, -19.38, -20.5, -14],
    [-16.62, -16.5, -20.5, -14]
  ]),
  // To hide behind up there
  ...upTo('wall', UPSTAIRS, UPSTAIRS + 2, [
    [-33, -32.6, 17, 19.5],
    [-16.2, -15.8, 20.5, 22.7],
    [-6.2, -5.8, 22.8, 25],
    [8, 8.4, 20.5, 22.7]
  ]),
  ...upTo('crate', UPSTAIRS, UPSTAIRS + 1, [
    [-18.6, -17.4, -11.4, -10.6],
    [-1.63, -0.3, 12.5, 12.9]
  ]),
  // What holds the tower, the platform and the bridge
  ...upTo('wall', 0, UPSTAIRS - SLAB, [
    [-5, -4.4, -5, -4.4],
    [-5, -4.4, 4.4, 5],
    [-21, -20.4, -14, -13.4],
    [-21, -20.4, -8.6, -8],
    [-15.6, -15, -14, -13.4],
    [-15.6, -15, -8.6, -8],
    [-0.3, 0.3, 12.4, 13]
  ]),
  ...upTo('wall', 0, UPSTAIRS - SLAB, [
    // In front of the base
    [-30.2, -29.8, -4, 4],
    [-30, -24, -10.2, -9.8],
    [-24.2, -23.8, -17, -9.8],
    [-33, -28, -17.2, -16.8],
    [-28.2, -27.8, -22, -16.8],
    [-26, -25.6, 2, 10],
    [-22, -18, -4.2, -3.8],
    [-18.2, -17.8, -4.2, 1],
    [-20, -14, 6, 6.4],
    [-14.2, -13.8, 6, 12],
    [-10, -6, -6.2, -5.8],
    [-10.2, -9.8, -19, -14.5],
    [-10, -5, -17.2, -16.8],
    [-9, -8.6, 9, 15],
    [-9, -4.5, 14.6, 15],
    // Under the balconies
    [-32.2, -31.8, 16, 21],
    [-22.2, -21.8, 21, 25],
    [-12, -11.6, 20.5, 23],
    [-4, -3.6, 22, 25]
  ]),
  ...upTo('crate', 0, 1, [
    [-27, -25.6, -2, -0.6],
    [-34, -32.4, -8, -7.4],
    [-15.6, -15, -1.4, 1.4],
    [-7, -5.4, 17.2, 17.8],
    [-31, -30.4, 9, 11],
    [-8, -6.6, -3.6, -3],
    [-19, -17.6, 12, 12.6],
    [-21, -19.6, -19, -18.4],
    [-18.6, -17.4, -11.4, -10.6],
    [-26, -24.6, 22, 22.6],
    [-12, -10.8, 17.6, 18.2]
  ]),
  // What makes corridors and small rooms out of it: people meet at corners, not from across the hall
  ...upTo('wall', 0, UPSTAIRS - SLAB, [
    [-13.8, -11, 11.6, 12],
    [-25.6, -22.6, 9.6, 10],
    [-34, -30, 6.4, 6.8],
    [-22.2, -21.8, 1.5, 6.4],
    [-21.8, -20, 6, 6.4],
    [-14.2, -13.8, -20.5, -15.6],
    [-32.2, -31.8, -16.8, -12.8],
    [-27, -22.6, -7, -6.6],
    [2, 2.4, 20.5, 23],
    [10, 10.4, 22, 25],
    [15.4, 15.8, 20.5, 23],
    [-5.6, -2.2, 8, 8.4],
    // Of the room under the platform
    [-21, -20.6, -13.4, -8.6]
  ]),
  // Up to above the heads of who is upstairs, who doesn't see over them
  ...upTo('wall', 0, TALL, [
    [-17.2, -16.8, 13.5, 20.4],
    [-2.2, -1.8, 8, 13.5],
    [1.8, 2.2, 14.5, 19],
    [-12, -7, 3.2, 3.6],
    [-12.2, -11.8, -7.6, -2.6],
    [-5.2, -4.8, -13.8, -8.6]
  ]),
  // Upstairs too: between who walks on the balcony, and along its rail
  ...upTo('wall', UPSTAIRS, UPSTAIRS + 2, [
    [-24, -23.6, 22.7, 25],
    [-12.8, -12.4, 22.7, 25],
    [3.4, 3.8, 22.7, 25],
    [14, 14.4, 22.7, 25],
    [-21.5, -18, 20.46, 20.7],
    [-10, -7, 20.46, 20.7],
    [3.5, 6.5, 20.46, 20.7],
    [10.8, 13.6, 20.46, 20.7],
    [0.3, 1.63, 8.6, 9],
    [-4.86, -4.6, 2.2, 4.86],
    [-4.86, -4.6, -4.86, -2.6],
    [-19.5, -16.5, -8.3, -8.04]
  ]),
  ...upTo('base', 0, 2, [[-34.5, -33.5, -0.5, 0.5]])
];
const MIDDLE: Piece[] = [
  ...upTo('slab', UPSTAIRS - SLAB, UPSTAIRS, [[-5, 5, -5, 5]]),
  ...upTo('wall', 0, UPSTAIRS - SLAB, [[-0.8, 0.8, -0.8, 0.8]]),
  ...upTo('wall', UPSTAIRS, UPSTAIRS + 2.4, [[-0.8, 0.8, -0.8, 0.8]])
];
const turned = (piece: Piece): Piece => ({
  ...piece,
  left: -piece.right,
  right: -piece.left,
  north: -piece.south,
  south: -piece.north,
  ...(piece.rises && { rises: piece.rises === 'west' ? 'east' : 'west' })
});
/** Seen from the middle of the hall */
export const PIECES: Piece[] = [...MIDDLE, ...HALF, ...HALF.map(turned)];

/**
 * Where people wait until a round starts, next to the hall, without a way between them. Only the
 * website knows about it: the plugin does nothing with where people are until then
 */
export const BRIEFING: Rect = { left: -7, right: 7, north: 31, south: 40 };
export const BRIEFING_HEIGHT = 3.3;
export const BRIEFING_BENCHES: Piece[] = upTo('crate', 0, 0.45, [
  [-4.6, -1, 34.6, 35.1],
  [1, 4.6, 34.6, 35.1]
]);
/** Behind the benches, in front of the screen: the blue ones on the left */
export const briefingPlace = ([x, z]: [x: number, z: number, yaw: number]) => ({
  x: Math.sign(x) * 2.8 + 0.25 * z,
  z: LASER_Z + 37.6
});

/** Where posts of the starboard hang, half on each side */
export const POSTER_SPOTS = [
  // Below the southern balcony, then on it
  { x: -15, y: 1.75, z: HALF_HALL.z, rotationY: Math.PI },
  { x: 5, y: 1.75, z: HALF_HALL.z, rotationY: Math.PI },
  { x: -10.5, y: 5, z: HALF_HALL.z, rotationY: Math.PI },
  { x: 12, y: 5, z: HALF_HALL.z, rotationY: Math.PI },
  // Next to the base, and over it
  { x: -HALF_HALL.x, y: 1.75, z: -11, rotationY: Math.PI / 2 },
  { x: -HALF_HALL.x, y: 5, z: 19, rotationY: Math.PI / 2 }
].flatMap(({ x, y, z, rotationY }) => [
  { x, y, z, rotationY },
  { x: -x, y, z: -z, rotationY: rotationY + Math.PI }
]);

/** Of each team: a column, and a light that flies around it, moved by the plugin */
export const LASER_BASES = [-34, 34].map((x) => ({ x, z: LASER_Z }));
/** How high the light is when a round starts */
export const BASE_LIGHT = 2.4;
const LIGHT_RADIUS = 0.5;
/** Where whoever is down gets up again, and gets new shots */
export const HOME_REACH = 3.5;
export const MAX_SHOTS = 20;
/** That a hit at the other base takes. With fewer it doesn't count */
export const BASE_SHOTS = 8;
export const GOAL_POINTS = 300;
export const PLAY_MINUTES = 10;
/** Whether someone is at the base of a team */
export const isHome = (team: number, { x, z }: Point, feet: number) =>
  feet < 1.5 && Math.hypot(x - LASER_BASES[team].x, z - LASER_BASES[team].z) < HOME_REACH;

export const LASER_AREAS: Rect[] = [
  {
    left: -HALF_HALL.x,
    right: HALF_HALL.x,
    north: LASER_Z - HALF_HALL.z,
    south: LASER_Z + HALF_HALL.z
  },
  { ...BRIEFING, north: LASER_Z + BRIEFING.north, south: LASER_Z + BRIEFING.south }
];

/** How high its top is there: only ramps have more than one */
export function topOf({ left, right, bottom, top, rises }: Piece, x: number): number {
  if (!rises) return top;
  const share = rises === 'east' ? (x - left) / (right - left) : (right - x) / (right - left);
  return bottom + (top - bottom) * Math.min(Math.max(share, 0), 1);
}

// As wide as people bump into them, in the scene
const WIDE = [...PIECES, ...BRIEFING_BENCHES].map((piece) => ({
  piece,
  left: piece.left - BODY,
  right: piece.right + BODY,
  north: LASER_Z + piece.north - BODY,
  south: LASER_Z + piece.south + BODY
}));
/** What's above and below someone, see `ground.ts` */
export const solidsAt = ({ x, z }: Point): Solid[] =>
  WIDE.filter(
    ({ left, right, north, south }) => x > left && x < right && z > north && z < south
  ).map(({ piece }) => ({ bottom: piece.bottom, top: topOf(piece, x) }));

/** How far a line goes until a piece, from 0 to 1. Null when it doesn't meet it */
function meets(from: Point3, to: Point3, piece: Omit<Piece, 'kind'>): number | null {
  let [enters, leaves] = [0, 1];
  // Where the line is inside: above 0 at its start and at its end
  const cut = (start: number, end: number) => {
    if (start < 0 && end < 0) leaves = -1;
    else if (start < 0) enters = Math.max(enters, start / (start - end));
    else if (end < 0) leaves = Math.min(leaves, start / (start - end));
  };
  const { left, right, north, south, bottom, top, rises } = piece;
  cut(from.x - left, to.x - left);
  cut(right - from.x, right - to.x);
  cut(from.z - LASER_Z - north, to.z - LASER_Z - north);
  cut(south - (from.z - LASER_Z), south - (to.z - LASER_Z));
  cut(from.y - bottom, to.y - bottom);
  const slope = (top - bottom) / (right - left);
  const above = ({ x }: Point3) =>
    !rises ? top : bottom + slope * (rises === 'east' ? x - left : right - x);
  cut(above(from) - from.y, above(to) - to.y);
  return enters < leaves ? enters : null;
}

export const isInSight = (from: Point3, to: Point3) =>
  PIECES.every((piece) => meets(from, to, piece) === null);

/** Where a shot ends when it hits nobody */
export function endOfShot(from: Point3, direction: Point3): Point3 {
  // Further than the hall is wide
  const FAR = 120;
  const at = (share: number) => ({
    x: from.x + direction.x * share,
    y: from.y + direction.y * share,
    z: from.z + direction.z * share
  });
  const { x, z } = HALF_HALL;
  const hall =
    from.z - LASER_Z > z
      ? { ...BRIEFING, bottom: 0, top: BRIEFING_HEIGHT }
      : { left: -x, right: x, north: -z, south: z, bottom: 0, top: HALL_HEIGHT };
  // Out of the hall: the same as into it from the other way
  const out = 1 - (meets(at(FAR), from, hall) ?? 0);
  return at(FAR * Math.min(out, ...PIECES.map((piece) => meets(from, at(FAR), piece) ?? 1)));
}

/** Whether a shot from `from` that ends at `end` hits the light of a base, wherever it is by now */
export function hitsBase({ x, y, z }: Point3, from: Point3, end: Point3, help = 0): boolean {
  const [dx, dy, dz] = [end.x - from.x, end.y - from.y, end.z - from.z];
  const [toX, toY, toZ] = [x - from.x, y - from.y, z - from.z];
  const length = dx * dx + dy * dy + dz * dz;
  const share = Math.min(Math.max((toX * dx + toY * dy + toZ * dz) / length, 0), 1);
  const aside = Math.hypot(toX - dx * share, toY - dy * share, toZ - dz * share);
  return length > 0 && aside < LIGHT_RADIUS + help;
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
