// What people climb on the parkour of the arena, above the go-kart circuit. In meters, from the middle
// of the circuit. How they move is in `movement.ts`
import { BODY } from './city';
import { isBarrierAt, isOnTrack } from './circuit';
import { STEP, type Solid } from './ground';

type Point = { x: number; z: number };
type Rect = { left: number; right: number; north: number; south: number };

export type Piece = Rect & {
  bottom: number;
  top: number;
  color: number;
  /** How fast it throws people up */
  bounce?: number;
  /** Back and forth, by the clock: how far to each side of its place, and how long that takes */
  moves?: { x: number; z: number; seconds: number };
};

const piece = (
  [left, right]: [number, number],
  [north, south]: [number, number],
  [bottom, top]: [number, number],
  color: number,
  more: Pick<Piece, 'bounce' | 'moves'> = {}
): Piece => ({ left, right, north, south, bottom, top, color, ...more });

const STAIRS = 0x64748b;
const START = 0x22c55e;
const BLOCK = 0x3b82f6;
const HOP = 0xec4899;
const CUSHION = 0xfacc15;
const MOVING = 0x22d3ee;
const WALL = 0xa855f7;
const END = 0xf97316;

const STEPS = 12;
/** Over the track, from the paddock: where the stairs are, and how high the bridge is */
export const BRIDGE = { left: 27, right: 30, north: -23, south: -12, height: STEPS * STEP };
const { left, right, north, south, height } = BRIDGE;
const DEEP = 0.5;

/** The practice course. The test plays it, in this order from the start */
export const COURSE: Piece[] = [
  piece([left - 1, right + 1], [south, -8.5], [height - 0.3, height], START),
  piece([31, 33], [-5.5, -3.5], [3.2, 3.6], BLOCK),
  piece([31.2, 33.2], [-0.5, 1.5], [4, 4.4], BLOCK),
  piece([31, 33], [4.5, 6.5], [4.8, 5.2], BLOCK),
  // One hop after the other: as far apart as who runs jumps
  piece([30.8, 32.4], [10.2, 11.8], [4.8, 5.2], HOP),
  piece([25.8, 27.4], [12.4, 14], [4.8, 5.2], HOP),
  piece([20, 22.6], [11.5, 14], [4.7, 5.2], CUSHION, { bounce: 12 }),
  piece([20.3, 23.6], [5.6, 9], [7.6, 8], BLOCK),
  piece([20.9, 23.1], [-1.1, 1.1], [7.6, 8], MOVING, { moves: { x: 0, z: 3.2, seconds: 7 } }),
  piece([21, 28.4], [-10.5, -7], [7.6, 8], BLOCK),
  piece([28, 31.5], [-10.5, -7], [12.1, 12.5], END)
];
/** To jump from one to the other, up to the end */
export const WALLS: Piece[] = [
  piece([24.2, 24.6], [-10.5, -7], [10.2, 14], WALL),
  piece([28, 28.4], [-10.5, -7], [8, 12.1], WALL)
];
const OTHERS: Piece[] = [
  ...Array.from({ length: STEPS }, (_, i) => {
    const top = (i + 1) * STEP;
    const at = north - (STEPS - i) * DEEP;
    return piece([left, right], [at, at + DEEP], [0, top], STAIRS);
  }),
  piece([left, right], [north, south], [height - 0.3, height], STAIRS),
  // Down from the start, to climb again after a fall
  ...Array.from({ length: STEPS - 1 }, (_, i) => {
    const top = height - (i + 1) * STEP;
    return piece(
      [left - 1.5 - (i + 1) * DEEP, left - 1 - i * DEEP],
      [south, -9.5],
      [0, top],
      STAIRS
    );
  })
];
/** What was there before, see `arena-shell.ts` */
const DONER: Piece[] = [
  piece([26, 30], [-1, 3], [0, 0.7], 0),
  piece([26.8, 29.2], [-0.2, 2.2], [0.7, 6], 0)
];
export const PARKOUR_PIECES = [...COURSE, ...WALLS, ...OTHERS];
const SOLID = [...PARKOUR_PIECES, ...DONER];

/** How far a piece is from its place. `seconds` is the time */
export function shiftOf({ moves }: Piece, seconds: number): Point {
  const way = moves ? Math.sin((seconds / moves.seconds) * 2 * Math.PI) : 0;
  return { x: way * (moves?.x ?? 0), z: way * (moves?.z ?? 0) };
}

const piecesAt = (at: Point, seconds: number) =>
  SOLID.filter((solid) => {
    const { x, z } = shiftOf(solid, seconds);
    return (
      at.x > solid.left + x - BODY &&
      at.x < solid.right + x + BODY &&
      at.z > solid.north + z - BODY &&
      at.z < solid.south + z + BODY
    );
  });
export const parkourSolidsAt = (at: Point, seconds: number): Solid[] => piecesAt(at, seconds);
/** What someone stands on: how far it moved in the last `seconds`, for them to go along */
export function pieceUnder(at: Point & { height: number }, now: number, seconds: number) {
  const before = now - seconds;
  const piece = piecesAt(at, before).find(({ top }) => Math.abs(top - at.height) < 0.01);
  if (!piece) return undefined;
  const [was, is] = [before, now].map((time) => shiftOf(piece, time));
  return { moved: { x: is.x - was.x, z: is.z - was.z }, bounce: piece.bounce };
}

/** What the track goes around there, in the east */
export const isInInfield = (at: Point) =>
  at.x > 12 && at.x < 34 && at.z > -12 && at.z < 17 && !isOnTrack(at) && !isBarrierAt(at);
