/**
 * The next hall of the laser tag, with two levels: ramps, balconies along the walls, a platform
 * on each side and a tower in the middle, with bridges to them. Only `/house?laser` goes there for now, alone, see
 * `laser-practice.svelte.ts`: rounds are still in the one of `laser-hall.ts`, which it replaces
 * once the plugin knows it
 */
import { BODY, type Rect } from './city';
import type { Solid } from './ground';
import { LASER_Z, type Point3 } from './laser-hall';

/** On the same floor as the other one */
export const LEVELS_Z = LASER_Z - 200;
export const HALF_LEVELS = { x: 37, z: 25 };
export const LEVELS_HEIGHT = 8.4;
/** What people stand on upstairs */
export const UPSTAIRS = 3.2;
const SLAB = 0.2;
const RAIL = 0.9;

type Point = { x: number; z: number };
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

export const LEVELS_AREAS: Rect[] = [
  {
    left: -HALF_LEVELS.x,
    right: HALF_LEVELS.x,
    north: LEVELS_Z - HALF_LEVELS.z,
    south: LEVELS_Z + HALF_LEVELS.z
  }
];
export const isInLevels = ({ z }: { z: number }) => Math.abs(z - LEVELS_Z) < 50;

/** How high its top is there: only ramps have more than one */
export function topOf({ left, right, bottom, top, rises }: Piece, x: number): number {
  if (!rises) return top;
  const share = rises === 'east' ? (x - left) / (right - left) : (right - x) / (right - left);
  return bottom + (top - bottom) * Math.min(Math.max(share, 0), 1);
}

// As wide as people bump into them, in the scene
const WIDE = PIECES.map((piece) => ({
  piece,
  left: piece.left - BODY,
  right: piece.right + BODY,
  north: LEVELS_Z + piece.north - BODY,
  south: LEVELS_Z + piece.south + BODY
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
  cut(from.z - LEVELS_Z - north, to.z - LEVELS_Z - north);
  cut(south - (from.z - LEVELS_Z), south - (to.z - LEVELS_Z));
  cut(from.y - bottom, to.y - bottom);
  const slope = (top - bottom) / (right - left);
  const above = ({ x }: Point3) =>
    !rises ? top : bottom + slope * (rises === 'east' ? x - left : right - x);
  cut(above(from) - from.y, above(to) - to.y);
  return enters < leaves ? enters : null;
}

export const isInSightInLevels = (from: Point3, to: Point3) =>
  PIECES.every((piece) => meets(from, to, piece) === null);

/** Where a shot ends when it hits nobody */
export function endOfShotInLevels(from: Point3, direction: Point3): Point3 {
  // Further than the hall is wide
  const FAR = 120;
  const at = (share: number) => ({
    x: from.x + direction.x * share,
    y: from.y + direction.y * share,
    z: from.z + direction.z * share
  });
  const { x, z } = HALF_LEVELS;
  const hall = { left: -x, right: x, north: -z, south: z, bottom: 0, top: LEVELS_HEIGHT };
  // Out of the hall: the same as into it from the other way
  const out = 1 - (meets(at(FAR), from, hall) ?? 0);
  return at(FAR * Math.min(out, ...PIECES.map((piece) => meets(from, at(FAR), piece) ?? 1)));
}
