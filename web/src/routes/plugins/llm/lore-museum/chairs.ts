// Everything people can sit on, in the house, the museum and the bedrooms: new furniture to sit on
// goes here. Nobody has to be told who sits: whoever is exactly at a chair does. From the ones in
// front of a TV people can also watch it, that's in their pose. The ones of the train are in `train.ts`
import {
  ARMCHAIR_SEAT,
  BEDROOM_TV,
  inBedroom,
  inFrontOf,
  KOTATSU_CUSHIONS,
  spotsOf,
  tvSpot,
  VANITY_STOOL,
  type Bedroom,
  type Bedrooms
} from './bedrooms';
import { ALLEY_COUCHES, AVENUE_BENCHES, PADDOCK_BENCHES, RING_BENCHES } from './arena';
import { BENCH_SPOTS } from './city';
import type { Spot } from './geometry';
import { MALL_BENCHES, RAMEN_STOOLS } from './mall';
import { SHARED_SEATS } from './shared-rooms';
import {
  BAR,
  BEANBAG_SPOTS,
  DECKCHAIR_SPOTS,
  FIRST_BEDROOM_TV,
  FLOATS,
  INSTRUMENT_SPOTS,
  ISLAND_STOOLS,
  loungeSeat,
  POUF_HEIGHT,
  POUF_SPOTS,
  PUB_STOOLS,
  PUB_TABLES,
  RIG_SPOTS,
  SEAT_HEIGHT,
  SEAT_WIDTH,
  SEATS_PER_TV,
  seatsOf,
  STATION_BENCHES,
  TABLE_SPOT,
  TVS
} from './house';

/**
 * `height` is the one of the seat. Whoever sits looks towards `yaw`, 0 is towards -z. `seat` is for
 * the ones a TV is watched from: its number, see `SEATS_PER_TV`
 */
export type Chair = { x: number; z: number; yaw: number; height: number; seat?: number };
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
  return { ...inFrontOf(spot, x, z), yaw: spot.rotationY + yaw, height };
}

/** To play the drums and the piano. Same order as `INSTRUMENTS`, the others are held */
export const INSTRUMENT_CHAIRS: Chair[] = [
  from(INSTRUMENT_SPOTS[0], 0, -0.85, Math.PI, 0.5),
  from(INSTRUMENT_SPOTS[1], 0, 0.98, 0, 0.52)
];

export const CHAIRS: Chair[] = [
  ...INSTRUMENT_CHAIRS,
  ...BEANBAG_SPOTS.map((spot) => from(spot, 0, 0, 0, 0.42)),
  ...DECKCHAIR_SPOTS.map((spot) => from(spot, 0, -0.05, Math.PI, 0.33)),
  ...FLOATS.map(({ x, z, yaw }) => ({ x, z, yaw, height: 0.2 })),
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
  ...ISLAND_STOOLS.map(({ x, z }) => ({ x, z, yaw: 0, height: 0.66 })),
  // Two on each bench
  ...[
    ...BENCH_SPOTS,
    ...AVENUE_BENCHES,
    ...PADDOCK_BENCHES,
    ...RING_BENCHES,
    ...STATION_BENCHES,
    ...MALL_BENCHES
  ].flatMap((spot) => [-0.42, 0.42].map((x) => from(spot, x, 0, Math.PI, 0.485))),
  // Towards the ramen
  ...RAMEN_STOOLS.map(({ x, z }) => ({ x, z, yaw: -Math.PI / 2, height: 0.66 })),
  ...ALLEY_COUCHES.flatMap((spot) =>
    [-1, 0, 1].map((seat) => from(spot, seat * SEAT_WIDTH, 0.45, Math.PI, SEAT_HEIGHT))
  ),
  ...POUF_SPOTS.map((spot) => from(spot, 0, 0, 0, POUF_HEIGHT)),
  // Upstairs, for everyone
  ...SHARED_SEATS,
  // The couches
  ...TVS.flatMap((_, tv) =>
    seatsOf(tv).map((seat) => {
      const { x, z, rotationY } = loungeSeat(seat)!;
      return { x, z, yaw: rotationY, height: SEAT_HEIGHT, seat };
    })
  )
];

function chairsOf(number: number, bedroom: Bedroom): Chair[] {
  const on = (name: string, x: number, z: number, yaw: number, height: number) =>
    spotsOf(bedroom, name).map((spot) => from(inBedroom(number, spot), x, z, yaw, height));
  const tv = tvSpot(bedroom);
  return [
    ...on('Gaming rig', RIG_CHAIR.x, RIG_CHAIR.z, RIG_CHAIR.yaw, 0.51),
    ...on('Piano', 0, 0.98, 0, 0.52),
    ...on('Beanbag', 0, 0.55, Math.PI, 0.42),
    ...on('Vanity table', VANITY_STOOL.x, VANITY_STOOL.z, 0, VANITY_STOOL.height),
    ...on('Velvet armchair', ARMCHAIR_SEAT.x, ARMCHAIR_SEAT.z, Math.PI, ARMCHAIR_SEAT.height),
    ...KOTATSU_CUSHIONS.flatMap(({ x, z }) => on('Kotatsu', x, z, 0, 0.14)),
    ...(tv
      ? BEDROOM_TV.poufs.map(({ x, z }, i) => ({
          ...from(inBedroom(number, tv), x, z, 0, POUF_HEIGHT),
          seat: (FIRST_BEDROOM_TV + number) * SEATS_PER_TV + i
        }))
      : [])
  ];
}
export const bedroomChairs = (bedrooms: Bedrooms) =>
  Object.entries(bedrooms).flatMap(([number, bedroom]) => chairsOf(Number(number), bedroom));

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** The one someone sits on */
export const chairAt = (point: Point, chairs = CHAIRS) =>
  chairs.find(({ x, z }) => Math.abs(point.x - x) < ACCURACY && Math.abs(point.z - z) < ACCURACY);

/** The closest free one within reach */
export const chairNear = (own: Point, others: Point[], chairs = CHAIRS) =>
  chairs
    .filter(
      (chair) =>
        distance(own, chair) < REACH && others.every((other) => distance(other, chair) > 0.3)
    )
    .toSorted((a, b) => distance(own, a) - distance(own, b))[0];
