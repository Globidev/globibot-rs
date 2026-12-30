// How people move on foot, everywhere: with momentum, which they steer in the air too. Hops one after
// the other make them faster, and they jump off walls. On vehicles, in the pool and in the ring it's
// something else
import { COYOTE, fall, groundOf, JUMP_SPEED, roofOf, type Solid } from './ground';

type Point = { x: number; z: number };

export const RUN_SPEED = 7.5;
export const WALK_SPEED = 4.5;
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

/** `moved` is how far it went in the last `seconds` */
type Ground = { moved: Point; bounce?: number };
type World = {
  /** Where a step ends, along what's in the way */
  move(from: Point & { height: number }, x: number, z: number): Point;
  solidsAt(at: Point & { height: number }): Solid[];
  /** How high they can be there, below its ceiling */
  mostAt(at: Point): number;
  /** What they stand on, if it moves or throws them up. `now` is the time in seconds */
  under(at: Point & { height: number }, now: number, seconds: number): Ground | undefined;
  /** Without them nobody gets faster with hops, nor jumps off walls */
  hasTricks: boolean;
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
  const carried = (isOnGround && world.under(runner, now, seconds)?.moved) || ZERO;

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
    if (world.hasTricks && isHopping && fast > WALK_SPEED) {
      did = 'hop';
      runner.hops++;
      const faster = Math.max(Math.min(fast + HOP_BOOST, MAX_HOP_SPEED), fast);
      turn(runner, wish, faster);
    } else runner.hops = 0;
    runner.speed = JUMP_SPEED;
    runner.sinceGround = Infinity;
    if (seconds > 0) {
      runner.vx += carried.x / seconds;
      runner.vz += carried.z / seconds;
    }
  } else if (
    world.hasTricks &&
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
    // Around something round, they keep what's left
    const went = (moved: number, wanted: number) => (moved * wanted > 0 ? moved / seconds : 0);
    if (isBlockedX) runner.vx = went(x - missedX, x);
    if (isBlockedZ) runner.vz = went(z - missedZ, z);
  }

  const solids = world.solidsAt(runner);
  const wasInAir = runner.speed !== 0;
  const next = fall(
    runner,
    groundOf(solids, runner.height),
    seconds,
    Math.min(roofOf(solids, runner.height), world.mostAt(runner))
  );
  runner.height = next.height;
  runner.speed = next.speed;
  if (next.speed === 0) {
    if (wasInAir) runner.sinceLanding = 0;
    const bounce = world.under(runner, now, seconds)?.bounce;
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
