// The floors of the house, and the elevator between them. See `MUSEUM_Z` for why they're far apart
import { canStandInHall, MUSEUM_FURNITURE, MUSEUM_Z, around, BODY, type Rect } from './city';
import { WALL_MARGIN } from './geometry';
import { HOUSE_AREAS, HOUSE_FURNITURE } from './house';

export type Floor = 'house' | 'museum';

/** Inside. It opens towards +z on every floor: whoever rides it stays where they are in it */
export const CABIN = { width: 3, depth: 3, height: 2.7, opening: 2 };

type Point = { x: number; z: number };
/** The middle of the cabin on each floor */
export const CABINS: Record<Floor, Point> = {
  house: { x: 9.3, z: -13.35 },
  museum: { x: 8.6, z: MUSEUM_Z - 10.35 }
};
/**
 * Where people are while they ride, by where they go. Whoever rides together sees and hears each
 * other there
 */
export const SHAFTS: Record<Floor, Point> = {
  house: { x: 500, z: 100 },
  museum: { x: 500, z: 0 }
};
export const FLOORS = Object.keys(CABINS) as Floor[];
// ponytail: with a third floor, people have to pick where to go
export const otherFloor = (floor: Floor): Floor => (floor === 'house' ? 'museum' : 'house');

// How far from the middle people can stand in it
const REACH = CABIN.width / 2 - BODY;

/** Null in the elevator while it moves */
export const floorAt = ({ x, z }: Point): Floor | null =>
  x > 400 ? null : z < MUSEUM_Z / 2 ? 'museum' : 'house';

const isAround = (middle: Point, { x, z }: Point) =>
  Math.abs(x - middle.x) <= REACH + 0.05 && Math.abs(z - middle.z) <= REACH + 0.05;
/** In whose cabin someone is, waiting or having arrived */
export const cabinAt = (point: Point) => FLOORS.find((floor) => isAround(CABINS[floor], point));
/** Where someone rides to */
export const ridingTo = (point: Point) => FLOORS.find((floor) => isAround(SHAFTS[floor], point));

const SHAFT_AREAS = FLOORS.map((floor): Rect => {
  const { x, z } = SHAFTS[floor];
  const half = REACH + WALL_MARGIN;
  return { left: x - half, right: x + half, north: z - half, south: z + half };
});

/** Everywhere but in people's rooms, `streets` being the ones of the museum */
export const canStandOnFloors = (streets: Rect[], x: number, z: number) =>
  canStandInHall(streets, x, z) ||
  canStandInHall(HOUSE_AREAS, x, z) ||
  canStandInHall(SHAFT_AREAS, x, z);

const CABIN_WALLS = FLOORS.flatMap((floor) => {
  const { x, z } = CABINS[floor];
  const { width, depth, opening } = CABIN;
  const side = (width - opening) / 2;
  return [
    around({ x, z: z - depth / 2 }, width, 0.1),
    ...[-1, 1].flatMap((way) => [
      around({ x: x + (way * width) / 2, z }, 0.1, depth),
      around({ x: x + (way * (opening + side)) / 2, z: z + depth / 2 }, side, 0.1)
    ])
  ];
});
const FURNITURE = [...HOUSE_FURNITURE, ...MUSEUM_FURNITURE, ...CABIN_WALLS];

/** The fountain isn't one of them, see `goAroundFountain` */
export const isFurnitureAt = (x: number, z: number) =>
  FURNITURE.some(
    ({ left, right, north, south }) => x > left && x < right && z > north && z < south
  );

/** In front of the elevator, coming out of it */
export const inFrontOfCabin = (floor: Floor): Point => {
  const { x, z } = CABINS[floor];
  return { x, z: z + CABIN.depth / 2 + 1.4 };
};
