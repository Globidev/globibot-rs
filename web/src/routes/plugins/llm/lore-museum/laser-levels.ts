/**
 * The next hall of the laser tag, with two levels: ramps, balconies along the walls, and a tower
 * in the middle with bridges to them. Only `/house?laser` goes there for now, alone, see
 * `laser-practice.svelte.ts`: rounds are still in the one of `laser-hall.ts`, which it replaces
 * once the plugin knows it
 */
import { BODY, type Rect } from './city';
import type { Solid } from './ground';
import { LASER_Z, type Point3 } from './laser-hall';

/** On the same floor as the other one */
export const LEVELS_Z = LASER_Z - 200;
export const HALF_LEVELS = { x: 26, z: 18 };
export const LEVELS_HEIGHT = 6.6;
/** What people stand on upstairs */
export const UPSTAIRS = 2.8;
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
  // The balcony over the corner of the base, then along the southern wall, and the bridge from there
  ...upTo('slab', UPSTAIRS - SLAB, UPSTAIRS, [
    [-26, -19, 8, 18],
    [-19, 12, 14, 18],
    [-1.5, 1.5, 4, 14]
  ]),
  ramp('west', [-19, -12.5, 9, 11.5]),
  ramp('west', [12, 18.5, 14.5, 17.5]),
  // To the tower
  ramp('east', [-10.5, -4, -1.5, 1.5]),
  ...upTo('rail', UPSTAIRS, UPSTAIRS + RAIL, [
    [-26, -19, 8, 8.12],
    [-19.12, -19, 8, 9],
    [-19.12, -19, 11.5, 14],
    [-19, -1.5, 14, 14.12],
    [1.5, 12, 14, 14.12],
    [-1.5, -1.38, 4, 14],
    [1.38, 1.5, 4, 14],
    [-4, -1.5, 3.88, 4],
    [1.5, 4, 3.88, 4],
    [-4, -3.88, 1.5, 4],
    [-4, -3.88, -4, -1.5]
  ]),
  // To hide behind up there
  ...upTo('wall', UPSTAIRS, UPSTAIRS + 2, [
    [-11.2, -10.8, 14, 16],
    [5, 5.4, 16, 18]
  ]),
  // What holds the tower
  ...upTo('wall', 0, UPSTAIRS - SLAB, [
    [-4, -3.4, -4, -3.4],
    [-4, -3.4, 3.4, 4]
  ]),
  ...upTo('wall', 0, UPSTAIRS - SLAB, [
    // In front of the base
    [-20.2, -19.8, -3, 3],
    [-20, -15, -8.2, -7.8],
    [-15.2, -14.8, -13, -7.8],
    [-16, -15.6, 1, 6.5],
    [-13, -9, -4.7, -4.3],
    [-9.2, -8.8, -11, -4.3],
    [-11, -6, 5.3, 5.7],
    [-6.2, -5.8, 5.3, 9],
    [-10.2, -9.8, 14.5, 18],
    [-3, -2.6, 14, 16.5],
    [-20.5, -17, -13.6, -13.2]
  ]),
  ...upTo('crate', 0, 1, [
    [-17.5, -16.2, -1.2, 0],
    [-23, -21.6, -6, -5.4],
    [-13.2, -12.6, -1.2, 1.2],
    [-6, -4.6, 10.5, 11.1],
    [-22, -21.4, 11, 13],
    [-6.5, -5.2, -8.4, -7.8],
    [-16, -14.6, 15.4, 16]
  ]),
  ...upTo('base', 0, 2, [[-24, -23, -0.5, 0.5]])
];
const MIDDLE: Piece[] = [
  ...upTo('slab', UPSTAIRS - SLAB, UPSTAIRS, [[-4, 4, -4, 4]]),
  ...upTo('wall', 0, UPSTAIRS - SLAB, [[-0.6, 0.6, -0.6, 0.6]]),
  ...upTo('wall', UPSTAIRS, UPSTAIRS + 2.2, [[-0.6, 0.6, -0.6, 0.6]])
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

/** What's above and below someone, see `ground.ts`. As wide as they are */
export const solidsAt = ({ x, z }: Point): Solid[] =>
  PIECES.filter(
    ({ left, right, north, south }) =>
      x > left - BODY &&
      x < right + BODY &&
      z - LEVELS_Z > north - BODY &&
      z - LEVELS_Z < south + BODY
  ).map((piece) => ({ bottom: piece.bottom, top: topOf(piece, x) }));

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
  const FAR = 90;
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
