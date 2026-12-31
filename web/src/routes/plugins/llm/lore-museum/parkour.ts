// What people climb on the parkour of the arena, above the go-kart circuit. In meters, from the middle
// of the circuit. How they move is in `movement.ts`. The first 12 m are the practice course, then the
// tower goes around and around, above the track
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
  /** Whoever got there can come back to it after a fall */
  isLedge?: boolean;
};
type More = Pick<Piece, 'bounce' | 'moves' | 'isLedge'>;

const piece = (
  [left, right]: [number, number],
  [north, south]: [number, number],
  [bottom, top]: [number, number],
  color: number,
  more: More = {}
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

/** The practice course, where the tower starts. The test plays it, in this order from the start */
export const COURSE: Piece[] = [
  piece([left - 1, right + 1], [south, -8.5], [height - 0.3, height], START, { isLedge: true }),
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
  piece([28, 31.5], [-10.5, -7], [12.1, 12.5], END, { isLedge: true })
];
/** To jump from one to the other, up to the end */
export const WALLS: Piece[] = [
  piece([24.2, 24.6], [-10.5, -7], [10.2, 14], WALL),
  piece([28, 28.4], [-10.5, -7], [8, 12.1], WALL)
];

/** The tower goes around it, on a circle that stays above the ground of the arena */
export const MIDDLE = { x: 24, z: 2, radius: 12 };
type Step = [
  /** From the one before it, in degrees around the middle. The other way than a clock, from above */
  turn: number,
  rise: number,
  size: number | [x: number, z: number],
  color: number,
  more?: More & { radius?: number }
];
/** One after the other around the tower, from `angle` and `top` of what's before them */
function goAround(angle: number, top: number, steps: Step[]): Piece[] {
  return steps.map(([turn, rise, size, color, { radius = MIDDLE.radius, ...more } = {}]) => {
    angle += turn;
    top += rise;
    const x = MIDDLE.x + radius * Math.cos((angle * Math.PI) / 180);
    const z = MIDDLE.z + radius * Math.sin((angle * Math.PI) / 180);
    const [wide, deep] = Array.isArray(size) ? size : [size, size];
    return piece(
      [x - wide / 2, x + wide / 2],
      [z - deep / 2, z + deep / 2],
      [top - 0.4, top],
      color,
      more
    );
  });
}
const angleOf = ({ left, right, north, south }: Piece) =>
  (Math.atan2((north + south) / 2 - MIDDLE.z, (left + right) / 2 - MIDDLE.x) * 180) / Math.PI;
const after = (pieces: Piece[], steps: Step[]) => {
  const last = pieces[pieces.length - 1];
  return goAround(angleOf(last), last.top, steps);
};

/**
 * Two walls to jump up between, 4.5 m, like at the end of the practice course: from its floor to a
 * ledge. `way` is where it goes along x. From the middle of its floor
 */
function chimney(x: number, z: number, top: number, way: 1 | -1) {
  const part = (
    [from, to]: [number, number],
    heights: [number, number],
    color: number,
    more: More = {}
  ) => {
    const [a, b] = [x + way * from, x + way * to].toSorted((c, d) => c - d);
    const [bottom, up] = heights;
    return piece([a, b], [z - 1.75, z + 1.75], [top + bottom, top + up], color, more);
  };
  return {
    from: part([-3.7, 3.7], [-0.4, 0], BLOCK),
    walls: [part([-0.5, -0.1], [2.2, 6], WALL), part([3.3, 3.7], [0, 4.1], WALL)],
    to: part([3.3, 6.8], [4.1, 4.5], END, { isLedge: true })
  };
}

const LEDGE: More = { isLedge: true };
const soft = (bounce: number): More => ({ bounce });
const moving = (x: number, z: number, seconds: number): More => ({ moves: { x, z, seconds } });

// Simple jumps
export const FIRST = after(COURSE, [
  [20, 0.9, 2.2, BLOCK],
  [20, 0.9, 2, BLOCK],
  [20, 1, 2, BLOCK],
  [21, 0.9, 1.8, BLOCK],
  [20, 1, 2.2, BLOCK],
  [22, 0.8, 1.8, BLOCK],
  [20, 1, 1.6, BLOCK],
  [20, 0.9, 2, BLOCK],
  [22, 0.9, 1.6, BLOCK],
  [20, 1, 1.8, BLOCK],
  [21, 1, 1.6, BLOCK],
  [24, 0.9, 4, START, LEDGE]
]);
// Further and further, for who hops to get faster
export const HOPS = after(FIRST, [
  [32, 0, 2, HOP],
  [29, 0.1, 2, HOP],
  [32, 0.1, 2, HOP],
  [35, 0.1, 2.2, HOP],
  [38, 0.1, 2.4, HOP],
  [40, 0, 2.8, CUSHION, soft(12)],
  [28, 2.6, 4, START, LEDGE]
]);
// From cushion to cushion
export const CUSHIONS = after(HOPS, [
  [27, 0.6, 2.4, CUSHION, soft(12)],
  [26, 2.4, 2.4, CUSHION, soft(12)],
  [26, 2.4, 2.4, CUSHION, soft(12)],
  [26, 2.4, 2.4, CUSHION, soft(12)],
  [26, 2.4, 2.4, CUSHION, soft(12)],
  [26, 2.6, 4, START, LEDGE]
]);
// What moves
export const MOVERS = after(CUSHIONS, [
  [25, 0.6, 2.4, MOVING, moving(1.5, 0, 5)],
  [25, 0.7, 2, BLOCK],
  [26, 0.7, 2.4, MOVING, moving(0, 2, 6)],
  [24, 0.7, 2, BLOCK],
  [26, 0.7, 2.4, MOVING, moving(2, 2, 7)],
  [26, 0.7, 2.4, MOVING, moving(-2, 0, 5)],
  [24, 0.7, 2, BLOCK],
  [26, 0.8, 4, START, LEDGE]
]);
// Small ones, then up between walls, twice
export const SMALL = after(MOVERS, [
  [20, 0.7, 1, BLOCK],
  [17, 0.8, 1, BLOCK],
  [17, 0.8, 1, BLOCK, { radius: 10.5 }],
  [17, 0.8, 1, BLOCK, { radius: 13 }],
  [17, 0.8, 1, BLOCK, { radius: 11 }],
  [17, 0.8, 1, BLOCK, { radius: 13 }],
  [20, 0.8, 1.2, BLOCK],
  [19, 0.7, 1.2, BLOCK],
  [18, 0.7, 1.2, BLOCK],
  [20, 0.7, 1.4, BLOCK]
]);
const NORTH = chimney(24.7, -9, SMALL[SMALL.length - 1].top + 0.7, 1);
export const BETWEEN = after(
  [NORTH.to],
  [
    [20, 0.9, 1.8, BLOCK],
    [20, 0.9, 1.4, BLOCK],
    [21, 1, 1.4, BLOCK],
    [20, 1, 1.4, BLOCK],
    [21, 1, 1.8, BLOCK]
  ]
);
const SOUTH = chimney(24.5, 13.5, BETWEEN[BETWEEN.length - 1].top + 0.7, -1);
// Higher cushions, then towards the middle
export const LAST = after(
  [SOUTH.to],
  [
    [24, 0.5, 2.6, CUSHION, soft(16)],
    [30, 4.6, 2.6, CUSHION, soft(16)],
    [30, 4.6, 3, START, LEDGE],
    [28, 0.9, 1.6, BLOCK],
    [28, 0.9, 1.6, BLOCK],
    [26, 0.9, 2.2, MOVING, { ...moving(0, 2, 6), radius: 11 }],
    [34, 0.9, 1.6, BLOCK, { radius: 9 }]
  ]
);
const TOP_SIZE = 8;
const top = LAST[LAST.length - 1].top + 0.9;
/** The end of it, in the middle, over everything */
export const TOP = piece(
  [MIDDLE.x - TOP_SIZE / 2, MIDDLE.x + TOP_SIZE / 2],
  [MIDDLE.z - TOP_SIZE / 2, MIDDLE.z + TOP_SIZE / 2],
  [top - 0.6, top],
  END,
  LEDGE
);
/** What people climb it for: it floats over the middle, and is theirs once they touch it */
export const GOAL = { x: MIDDLE.x, z: MIDDLE.z, height: top + 1.3 };
export const isAtGoal = (at: Point & { height: number }) =>
  Math.hypot(at.x - GOAL.x, at.z - GOAL.z) < 1.2 && at.height > top - 0.1 && at.height < top + 2.5;

/** All of the way up from the practice course, in order. Its last piece is the first one here */
export const TOWER: Piece[] = [
  COURSE[COURSE.length - 1],
  ...FIRST,
  ...HOPS,
  ...CUSHIONS,
  ...MOVERS,
  ...SMALL,
  NORTH.from,
  NORTH.to,
  ...BETWEEN,
  SOUTH.from,
  SOUTH.to,
  ...LAST,
  TOP
];
/** Where people get from one piece to the next only between walls */
export const CHIMNEYS = [NORTH, SOUTH];

/** The best times, and who's on it: next to its stairs, towards the paddock, and at the top */
export const SIGNS = [
  { left: 16.2, right: 25.8, z: -26, ground: 0, bottom: 2.8, top: 6.8 },
  { left: 19.2, right: 28.8, z: TOP.south - 0.4, ground: top, bottom: top + 0.7, top: top + 4.7 }
];
/** Above the lower one: what the highest of them sees, 16:9 */
export const LEADER_SCREEN = { left: 17.4, right: 24.6, z: SIGNS[0].z, bottom: 6.95, top: 11 };
const FRAME = 0x18181b;

const OTHERS: Piece[] = [
  piece(
    [LEADER_SCREEN.left - 0.1, LEADER_SCREEN.right + 0.1],
    [LEADER_SCREEN.z, LEADER_SCREEN.z + 0.2],
    [SIGNS[0].top, LEADER_SCREEN.top + 0.1],
    FRAME
  ),
  ...SIGNS.flatMap(({ left, right, z, ground, bottom, top }) => [
    piece([left, right], [z, z + 0.2], [bottom, top], FRAME),
    ...[left + 1, right - 1.2].map((x) =>
      piece([x, x + 0.2], [z, z + 0.2], [ground, bottom], FRAME)
    )
  ]),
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
export const PARKOUR_PIECES = [
  ...COURSE,
  ...WALLS,
  ...OTHERS,
  ...TOWER.slice(1),
  ...CHIMNEYS.flatMap(({ walls }) => walls)
];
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
  return { moved: { x: is.x - was.x, z: is.z - was.z }, bounce: piece.bounce, piece };
}

/** Whether someone who's that high is on the tower, or falls from it */
export const isClimbing = (at: Point & { height: number }) =>
  at.height > BRIDGE.height + 0.3 && isAroundTower(at);
/** Where people land when they fall */
export const isAroundTower = ({ x, z }: Point) => Math.hypot(x - MIDDLE.x, z - MIDDLE.z) < 28;

/** The highest one. Still `before` until someone is clearly higher, for the picture not to jump */
export function leaderOf<T extends { id: number; height: number }>(
  climbers: T[],
  before: number | null
): T | null {
  const lead = ({ id, height }: T) => height + (id === before ? 2 : 0);
  return climbers.toSorted((a, b) => lead(b) - lead(a))[0] ?? null;
}

/** What the track goes around there, in the east */
export const isInInfield = (at: Point) =>
  at.x > 12 && at.x < 34 && at.z > -12 && at.z < 17 && !isOnTrack(at) && !isBarrierAt(at);
