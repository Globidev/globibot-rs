// How people move on the parkour of the arena, above the go-kart circuit, and what they climb there.
// Unlike in the rest of the house they have momentum: hops one after the other make them faster, and
// they jump off walls. In meters, from the middle of the circuit
import { BODY } from './city';
import { isBarrierAt, isOnTrack } from './circuit';
import { COYOTE, fall, groundOf, roofOf, STEP, type Solid } from './ground';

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
export const isOnPiece = (at: Point, feet: number, seconds: number) =>
  pieceUnder(at, feet, seconds) !== undefined;
const pieceUnder = (at: Point, feet: number, seconds: number) =>
  piecesAt(at, seconds).find(({ top }) => Math.abs(top - feet) < 0.01);

/** What the track goes around there, in the east */
export const isInInfield = (at: Point) =>
  at.x > 12 && at.x < 34 && at.z > -12 && at.z < 17 && !isOnTrack(at) && !isBarrierAt(at);
/** Of the barriers of the circuit, for who climbs. Nobody else gets on them */
export const BARRIER_TOP = 0.72;

export const PARKOUR_RUN = 7.5;
export const PARKOUR_WALK = 4;
const JUMP = 7;
const GRAVITY = 20;
const GROUND_GRIP = 50;
const AIR_GRIP = 18;
/** How fast whoever is faster than they run slows down */
const SLOWING = 14;
/** After a landing: whoever jumps again that soon gets faster, up to `MAX_HOP_SPEED` */
const HOP_SECONDS = 0.1;
const HOP_BOOST = 0.8;
const MAX_HOP_SPEED = 12;
/** Up and away from a wall, that far after touching it. Then nobody steers for a bit */
const WALL_JUMP = { up: 7.5, away: 5.5, reach: 0.15, locked: 0.25 };

export type Runner = Point & {
  height: number;
  /** Up, and along the ground */
  speed: number;
  vx: number;
  vz: number;
  /** In seconds */
  sinceGround: number;
  sinceLanding: number;
  /** The way off the last wall they touched, and when */
  wall: Point & { age: number };
  /** The last one they jumped off, which doesn't work twice */
  usedWall: Point | null;
  /** Well-timed ones, one after the other */
  hops: number;
};
export const newRunner = (at: Point & { height: number }): Runner => ({
  ...at,
  speed: 0,
  vx: 0,
  vz: 0,
  sinceGround: 0,
  sinceLanding: 1,
  wall: { x: 0, z: 0, age: Infinity },
  usedWall: null,
  hops: 0
});

type World = {
  /** Where a step ends, along what's in the way */
  move(from: Point & { height: number }, x: number, z: number): Point;
  solidsAt(at: Point & { height: number }): Solid[];
};
type Heard = 'jump' | 'hop' | 'wall' | 'bounce' | null;

/**
 * For at most 1/60 s, for everyone to jump as far. `wish` is how fast they want to go, `isJumping`
 * if they pressed the key and it's still to be done
 */
export function advance(
  before: Runner,
  wish: Point,
  isJumping: boolean,
  seconds: number,
  now: number,
  world: World
): { runner: Runner; did: Heard } {
  const runner = { ...before };
  let did: Heard = null;
  const isOnGround = runner.speed === 0;
  runner.sinceGround = isOnGround ? 0 : runner.sinceGround + seconds;
  runner.sinceLanding += seconds;
  runner.wall = { ...runner.wall, age: runner.wall.age + seconds };
  if (isOnGround) runner.usedWall = null;

  // What they stand on takes them along
  const under = isOnGround ? pieceUnder(runner, runner.height, now - seconds) : undefined;
  const [was, is] = [now - seconds, now].map((time) => (under ? shiftOf(under, time) : ZERO));
  const carried = { x: is.x - was.x, z: is.z - was.z };

  const fast = Math.hypot(runner.vx, runner.vz);
  const wanted = Math.hypot(wish.x, wish.z);
  const isHopping = isOnGround && runner.sinceLanding < HOP_SECONDS;
  if (isOnGround && !(isHopping && wanted > 0)) {
    if (!isHopping) runner.hops = 0;
    // From faster than they run, not at once
    const target = Math.max(wanted, wanted > 0 ? fast - SLOWING * seconds : 0);
    const goal =
      wanted > 0 ? { x: (wish.x / wanted) * target, z: (wish.z / wanted) * target } : ZERO;
    towards(runner, goal, GROUND_GRIP * seconds);
  } else if (
    wanted > 0 &&
    !isOnGround &&
    !(runner.usedWall && runner.wall.age < WALL_JUMP.locked)
  ) {
    runner.vx += (wish.x / wanted) * AIR_GRIP * seconds;
    runner.vz += (wish.z / wanted) * AIR_GRIP * seconds;
    limit(runner, Math.max(fast, wanted));
  }

  if (isJumping && runner.sinceGround < COYOTE) {
    did = 'jump';
    if (isHopping && fast > PARKOUR_WALK) {
      did = 'hop';
      runner.hops++;
      const faster = Math.max(Math.min(fast + HOP_BOOST, MAX_HOP_SPEED), fast);
      turn(runner, wish, faster);
    } else runner.hops = 0;
    runner.speed = JUMP;
    runner.sinceGround = Infinity;
    if (seconds > 0) {
      runner.vx += carried.x / seconds;
      runner.vz += carried.z / seconds;
    }
  } else if (
    isJumping &&
    runner.wall.age < WALL_JUMP.reach &&
    !isSame(runner.wall, runner.usedWall)
  ) {
    did = 'wall';
    const { x, z } = runner.wall;
    // What they had along the wall stays
    const into = runner.vx * x + runner.vz * z;
    runner.vx += x * (WALL_JUMP.away - into);
    runner.vz += z * (WALL_JUMP.away - into);
    runner.speed = WALL_JUMP.up;
    runner.usedWall = { x, z };
    runner.wall.age = 0;
  }

  const [x, z] = [runner.vx * seconds + carried.x, runner.vz * seconds + carried.z];
  const to = world.move(runner, x, z);
  const [missedX, missedZ] = [x - (to.x - runner.x), z - (to.z - runner.z)];
  runner.x = to.x;
  runner.z = to.z;
  const isBlockedX = Math.abs(missedX) > 1e-4;
  const isBlockedZ = Math.abs(missedZ) > 1e-4;
  if (isBlockedX || isBlockedZ) {
    // Before what's in the way stops them
    if (did !== 'wall') {
      runner.wall = {
        x: isBlockedX ? -Math.sign(missedX) : 0,
        z: isBlockedX ? 0 : -Math.sign(missedZ),
        age: 0
      };
    }
    if (isBlockedX) runner.vx = 0;
    if (isBlockedZ) runner.vz = 0;
  }

  const solids = world.solidsAt(runner);
  const wasInAir = runner.speed !== 0;
  const next = fall(
    runner,
    groundOf(solids, runner.height),
    seconds,
    roofOf(solids, runner.height),
    GRAVITY
  );
  runner.height = next.height;
  runner.speed = next.speed;
  if (next.speed === 0) {
    if (wasInAir) runner.sinceLanding = 0;
    const bounce = pieceUnder(runner, runner.height, now)?.bounce;
    if (bounce) {
      runner.speed = bounce;
      turn(runner, wish, Math.hypot(runner.vx, runner.vz));
      runner.sinceGround = Infinity;
      runner.usedWall = null;
      did = 'bounce';
    }
  }
  return { runner, did };
}

const ZERO = { x: 0, z: 0 };
const isSame = (a: Point, b: Point | null) => a.x === b?.x && a.z === b.z;

function towards(runner: Runner, goal: Point, most: number) {
  const [x, z] = [goal.x - runner.vx, goal.z - runner.vz];
  const share = Math.min(most / (Math.hypot(x, z) || 1), 1);
  runner.vx += x * share;
  runner.vz += z * share;
}

/** Hops and bounces go around corners: at once towards where they want to go, that fast */
function turn(runner: Runner, wish: Point, speed: number) {
  const way = wish.x === 0 && wish.z === 0 ? { x: runner.vx, z: runner.vz } : wish;
  const share = speed / (Math.hypot(way.x, way.z) || 1);
  runner.vx = way.x * share;
  runner.vz = way.z * share;
}

function limit(runner: Runner, most: number) {
  const fast = Math.hypot(runner.vx, runner.vz);
  if (fast <= most) return;
  runner.vx *= most / fast;
  runner.vz *= most / fast;
}
