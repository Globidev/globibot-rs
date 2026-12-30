// The pool of the terrace: where people fall in, how they swim, its slide and its diving board.
// Only on the website: how high or deep someone is goes with their pose, like jumps
import type { Rect } from './city';
import { BRIDGE, POOLS } from './house';

type Point = { x: number; z: number };
/** How high our feet are, and how fast they go up */
export type Height = { height: number; speed: number };

export const POOL_DEPTH = 3;
export const WATER_LEVEL = -0.12;
/** Our feet, with our head out of the water */
export const FLOAT_HEIGHT = -1.2;
/** From here on, whoever swims to the bridge goes under it, and can't get out of the pool */
const DEEP = -1.5;
/** With our head right below the bridge */
const UNDER_BRIDGE = -2.25;
const GRAVITY = 12;
const SWIM_SPEED = 2.5;
/** Out of the water, like a dolphin */
export const DOLPHIN_SPEED = 4.4;
const SINK_SPEED = 4;
// Per second: how much water slows down who falls in it
const DRAG = 4;

const isIn = ({ left, right, north, south }: Rect, { x, z }: Point) =>
  x > left && x < right && z > north && z < south;
export const isInPool = (point: Point) => POOLS.some((pool) => isIn(pool, point));

/** Whether who swims can go there: they climb out from the surface only */
export const canSwimTo = (to: Point, { height }: Height) =>
  height > DEEP || isInPool(to) || isIn(BRIDGE, to);

/** Whether someone is in the water, or above it. On the bridge, only who came from below it is */
export const isSwimmingAt = (point: Point, wasSwimming: boolean, { height }: Height) =>
  isInPool(point) || (wasSwimming && height <= DEEP && isIn(BRIDGE, point));

/** Falls in, then comes back up. Down for as long as `isDiving` */
export function swim({ height, speed }: Height, at: Point, isDiving: boolean, seconds: number) {
  if (height > FLOAT_HEIGHT + 0.3) speed -= GRAVITY * seconds;
  else {
    const isBelowBridge = isIn(BRIDGE, at);
    const rise = Math.max(-SWIM_SPEED, Math.min((FLOAT_HEIGHT - height) * 3, SWIM_SPEED));
    const sink = height > UNDER_BRIDGE ? -SINK_SPEED : 0;
    const wanted = isDiving ? -SWIM_SPEED : isBelowBridge ? sink : rise;
    speed += (wanted - speed) * (1 - Math.exp(-DRAG * seconds));
  }
  const next = height + speed * seconds;
  return next > -POOL_DEPTH ? { height: next, speed } : { height: -POOL_DEPTH, speed: 0 };
}

/** Around a pole, one turn and a half, then straight to the east */
export const SLIDE = { x: -11, z: 35, radius: 2.6, top: 4.4, bottom: 0.3, straight: 6 };
const TURNS = 3 * Math.PI;
const SLIDE_LENGTH = TURNS * SLIDE.radius + SLIDE.straight;
/** Over the water, towards the north */
export const BOARD = { x: 10, from: 43.2, to: 39.2, height: 2.8 };

type Place = Point & { y: number };
/** The bottom of the slide, from its top (0) to its end (1) */
export function slideAt(share: number): Place {
  const { x, z, radius, top, bottom } = SLIDE;
  const distance = share * SLIDE_LENGTH;
  const y = top + (bottom - top) * share;
  const turned = Math.min(distance / radius, TURNS) - TURNS;
  const straight = Math.max(distance - TURNS * radius, 0);
  return { x: x + radius * Math.sin(turned) + straight, y, z: z - radius * Math.cos(turned) };
}

const between = (from: Place, to: Place, share: number): Place => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
  z: from.z + (to.z - from.z) * share
});

/**
 * What takes us along: up its ladder, then `seconds` of `at`. We leave it flying: `leap` is how
 * fast, in meters per second
 */
export const ATTRACTIONS = {
  slide: {
    start: { x: SLIDE.x, y: 0, z: SLIDE.z + SLIDE.radius + 1.3 },
    yaw: Math.PI / 2,
    seconds: 4.2,
    // Faster and faster
    at: (share: number) => slideAt(share ** 1.5),
    leap: { x: 6, up: 0.5, z: 0 }
  },
  board: {
    start: { x: BOARD.x, y: 0, z: BOARD.from + 0.8 },
    yaw: 0,
    seconds: 1,
    at: (share: number) => ({
      x: BOARD.x,
      y: BOARD.height,
      z: BOARD.from + (BOARD.to - BOARD.from) * share
    }),
    leap: { x: 0, up: 6, z: -2.2 }
  }
};
export type Attraction = keyof typeof ATTRACTIONS;
const LADDER_SECONDS = 1.2;
const ATTRACTION_REACH = 1.3;

/** Null once it's over */
export function rideAttraction(name: Attraction, age: number): Place | null {
  const { start, seconds, at } = ATTRACTIONS[name];
  if (age < LADDER_SECONDS) return between(start, at(0), age / LADDER_SECONDS);
  const share = (age - LADDER_SECONDS) / seconds;
  return share < 1 ? at(share) : null;
}

export const attractionNear = ({ x, z }: Point) =>
  (Object.keys(ATTRACTIONS) as Attraction[]).find((name) => {
    const { start } = ATTRACTIONS[name];
    return Math.hypot(start.x - x, start.z - z) < ATTRACTION_REACH;
  }) ?? null;
