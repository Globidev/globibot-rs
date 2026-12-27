// Everything people can sit on, but the couches of the cinema. Nobody has to be told who sits:
// whoever is exactly at a chair does
import { BENCH_SPOTS } from './city';
import type { Spot } from './geometry';
import {
  BAR,
  BEANBAG_SPOTS,
  DECKCHAIR_SPOTS,
  PUB_STOOLS,
  PUB_TABLES,
  RIG_SPOTS,
  TABLE_SPOT
} from './house';

/** `height` is the one of the seat. Whoever sits looks towards `yaw`, 0 is towards -z */
export type Chair = { x: number; z: number; yaw: number; height: number };
type Point = { x: number; z: number };

/** From the middle of a gaming rig, a bit turned */
export const RIG_CHAIR = { x: 0.15, z: 1.25, yaw: 0.25 };
/** Of the dining table, from its middle, on both sides */
export const DINING_CHAIRS = { x: 0.72, zs: [-1.35, -0.45, 0.45, 1.35] };
/** Around each barrel of the pub */
export const BARREL_STOOLS = [0, 1, 2].map((i) => (i * 2 * Math.PI) / 3);
export const BARREL_STOOL_DISTANCE = 0.85;

const REACH = 1.4;
// Positions are sent in centimeters
const ACCURACY = 0.015;

/** From where something stands to a place of its own */
function from(spot: Spot, x: number, z: number, yaw: number, height: number): Chair {
  const [cos, sin] = [Math.cos(spot.rotationY), Math.sin(spot.rotationY)];
  return {
    x: spot.x + x * cos + z * sin,
    z: spot.z - x * sin + z * cos,
    yaw: spot.rotationY + yaw,
    height
  };
}

export const CHAIRS: Chair[] = [
  ...BEANBAG_SPOTS.map((spot) => from(spot, 0, 0, 0, 0.42)),
  ...DECKCHAIR_SPOTS.map((spot) => from(spot, 0, -0.05, Math.PI, 0.33)),
  ...RIG_SPOTS.map((spot) => from(spot, RIG_CHAIR.x, RIG_CHAIR.z, RIG_CHAIR.yaw, 0.51)),
  ...[-1, 1].flatMap((side) =>
    DINING_CHAIRS.zs.map((z) =>
      from(TABLE_SPOT, side * DINING_CHAIRS.x, z, (side * Math.PI) / 2, 0.49)
    )
  ),
  ...PUB_STOOLS.map((z) => ({ x: BAR.x + 0.95, z: BAR.z + z, yaw: Math.PI / 2, height: 0.76 })),
  ...PUB_TABLES.flatMap(({ x, z }, table) =>
    BARREL_STOOLS.map((angle) => {
      const [cos, sin] = [Math.cos(table + angle), Math.sin(table + angle)];
      const distance = BARREL_STOOL_DISTANCE;
      return {
        x: x + cos * distance,
        z: z + sin * distance,
        yaw: Math.atan2(cos, sin),
        height: 0.66
      };
    })
  ),
  // Two on each bench
  ...BENCH_SPOTS.flatMap((spot) => [-0.42, 0.42].map((x) => from(spot, x, 0, Math.PI, 0.485)))
];

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** The one someone sits on */
export const chairAt = (point: Point) =>
  CHAIRS.find(({ x, z }) => Math.abs(point.x - x) < ACCURACY && Math.abs(point.z - z) < ACCURACY);

/** The closest free one within reach */
export const chairNear = (own: Point, others: Point[]) =>
  CHAIRS.filter(
    (chair) => distance(own, chair) < REACH && others.every((other) => distance(other, chair) > 0.3)
  ).toSorted((a, b) => distance(own, a) - distance(own, b))[0];
