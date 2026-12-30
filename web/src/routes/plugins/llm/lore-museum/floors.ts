// The floors of the house, and the elevator between them. See `MUSEUM_Z` for why they're far apart
import {
  ALLEY,
  ARENA_AREAS,
  ARENA_FURNITURE,
  ARENA_Z,
  CASINO_HALL,
  CIRCUIT,
  CIRCUIT_HALL,
  GROUNDS,
  isInUnit,
  toCasino
} from './arena';
import { BEDROOM, BEDROOMS_Z } from './bedrooms';
import {
  canStandInHall,
  HALL_HEIGHT,
  MUSEUM_FURNITURE,
  MUSEUM_Z,
  around,
  BODY,
  type Rect
} from './city';
import { isBarrierAt } from './circuit';
import { WALL_MARGIN } from './geometry';
import {
  HOUSE,
  HOUSE_AREAS,
  HOUSE_FURNITURE,
  HOUSE_HEIGHT,
  KITCHEN_DOOR,
  PUB,
  STATION,
  TERRACE
} from './house';
import { JUKEBOX_FURNITURE } from './jukebox-spots';
import type { Solid } from './ground';
import {
  BRIEFING,
  BRIEFING_HEIGHT,
  HALL_HEIGHT as LASER_HEIGHT,
  LASER_AREAS,
  LASER_Z
} from './laser-hall';
import { MALL_AREAS, MALL_FURNITURE, MALL_Z, STREET } from './mall';
import { SHARED_FURNITURE } from './shared-rooms';
import { CAR } from './train';

/** The ones of the elevator, from top to bottom, sent as indexes */
export const ELEVATOR_FLOORS = ['bedrooms', 'house', 'museum', 'arena'] as const;
export type ElevatorFloor = (typeof ELEVATOR_FLOORS)[number];
/** The ones people can go to: the train goes to the last one, see `train.ts` */
export const OPEN_FLOORS = [...ELEVATOR_FLOORS, 'mall'] as const;
export type OpenFloor = (typeof OPEN_FLOORS)[number];
/** The hall of the laser tag is only for who plays, through its door in the Arena */
export const FLOORS = [...OPEN_FLOORS, 'laser'] as const;
export type Floor = (typeof FLOORS)[number];
export const FLOOR_NAMES: Record<Floor, string> = {
  bedrooms: 'Bedrooms',
  house: 'The house',
  museum: 'Museum of Lore',
  arena: 'The Arena',
  mall: 'The mall',
  laser: 'Laser tag'
};

/** Inside. It opens towards +z on every floor: whoever rides it stays where they are in it */
export const CABIN = { width: 3, depth: 3, height: 2.7, opening: 2 };

type Point = { x: number; z: number };
/** The middle of the cabin on each floor */
export const CABINS: Record<ElevatorFloor, Point> = {
  bedrooms: { x: 0, z: BEDROOMS_Z + 1.65 },
  house: { x: 9.3, z: -13.35 },
  museum: { x: 8.6, z: MUSEUM_Z - 10.35 },
  arena: { x: 0, z: GROUNDS.north + 1.65 }
};
/**
 * Where people are while they ride. Whoever rides together sees and hears each other there: each
 * way to go has its own place. The ones of the arena come last: older pages don't know it
 */
export const RIDES = ELEVATOR_FLOORS.flatMap((from) =>
  ELEVATOR_FLOORS.filter((to) => to !== from).map((to) => ({ from, to }))
)
  .toSorted((a, b) => Number(isToArena(a)) - Number(isToArena(b)))
  .map((ride, i) => ({ ...ride, x: 500, z: i * 100 }));
function isToArena({ from, to }: { from: ElevatorFloor; to: ElevatorFloor }) {
  return from === 'arena' || to === 'arena';
}

// How far from the middle people can stand in it
const REACH = CABIN.width / 2 - BODY;

/** Null in the elevator and the train while they move */
export const floorAt = ({ x, z }: Point): Floor | null =>
  x > 400
    ? null
    : z < (LASER_Z + MALL_Z) / 2
      ? 'laser'
      : z < (MALL_Z + ARENA_Z) / 2
        ? 'mall'
        : z < (ARENA_Z + MUSEUM_Z) / 2
          ? 'arena'
          : z < MUSEUM_Z / 2
            ? 'museum'
            : z > BEDROOMS_Z / 2
              ? 'bedrooms'
              : 'house';

const isAround = (middle: Point, { x, z }: Point) =>
  Math.abs(x - middle.x) <= REACH + 0.05 && Math.abs(z - middle.z) <= REACH + 0.05;
/** In whose cabin someone is, waiting or having arrived */
export const cabinAt = (point: Point) =>
  ELEVATOR_FLOORS.find((floor) => isAround(CABINS[floor], point));
/** The ride someone is on */
export const rideAt = (point: Point) => RIDES.find((ride) => isAround(ride, point));

/**
 * Whose jukebox is heard there. In the elevator, already the one of the floor it goes to, for the
 * music to have started there. In the train, still the one from `before`
 */
export function heardFloor(
  { place, x, z }: Point & { place: string | null },
  before: OpenFloor
): OpenFloor {
  // In a room of the museum
  if (place !== null) return 'museum';
  const floor = floorAt({ x, z });
  if (floor === 'laser') return 'arena';
  return floor ?? rideAt({ x, z })?.to ?? before;
}

const RIDE_AREAS = RIDES.map(({ x, z }): Rect => {
  const half = REACH + WALL_MARGIN;
  return { left: x - half, right: x + half, north: z - half, south: z + half };
});

/**
 * Everywhere but in the rooms of the museum. `areas` are the ones that depend on how many people
 * there are: the streets of the museum and the bedrooms. The train isn't either, it leaves
 */
export const canStandOnFloors = (areas: Rect[], x: number, z: number) =>
  canStandInHall(areas, x, z) ||
  canStandInHall(HOUSE_AREAS, x, z) ||
  canStandInHall(ARENA_AREAS, x, z) ||
  canStandInHall(MALL_AREAS, x, z) ||
  canStandInHall(LASER_AREAS, x, z) ||
  canStandInHall(RIDE_AREAS, x, z);

const CABIN_WALLS = ELEVATOR_FLOORS.flatMap((floor) => {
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
const ALL_FURNITURE = [
  ...HOUSE_FURNITURE,
  ...MUSEUM_FURNITURE,
  ...SHARED_FURNITURE,
  ...ARENA_FURNITURE,
  ...MALL_FURNITURE,
  ...JUKEBOX_FURNITURE,
  ...CABIN_WALLS
];
// Only what's on the same floor is looked at: finding a way asks thousands of times
const furnitureOf = (floor: Floor) =>
  ALL_FURNITURE.filter(({ left, north }) => floorAt({ x: left, z: north }) === floor);
const FURNITURE: Record<Floor, Rect[]> = {
  bedrooms: furnitureOf('bedrooms'),
  house: furnitureOf('house'),
  museum: furnitureOf('museum'),
  arena: furnitureOf('arena'),
  mall: furnitureOf('mall'),
  // Its hall has two levels, see `solidsAt`
  laser: []
};

const isOnFurniture =
  (x: number, z: number, margin: number) =>
  ({ left, right, north, south }: Rect) =>
    x > left - margin && x < right + margin && z > north - margin && z < south + margin;
/** What isn't a rectangle along the walls */
const isInOther = (x: number, z: number, margin = 0) =>
  (floorAt({ x, z }) === 'arena' && isInUnit(x, z, margin)) ||
  (isInCircuitHall({ x, z }) && isBarrierAt(toCircuit({ x, z })));

/**
 * Without the fountain, see `goAroundFountain`, and what's in the bedrooms. Or closer to it than
 * `margin`
 */
export const isFurnitureAt = (x: number, z: number, margin = 0) =>
  FURNITURE[floorAt({ x, z }) ?? 'house'].some(isOnFurniture(x, z, margin)) ||
  isInOther(x, z, margin);

/** How high all of it is there, for who jumps on it. `Infinity` for what nobody can stand on */
// ponytail: as wide as what people bump into, so they stand up to 28 cm next to the edge
export const furnitureTops = (x: number, z: number, furniture?: Rect[]): Solid[] => [
  ...(furniture ?? FURNITURE[floorAt({ x, z }) ?? 'house'])
    .filter(isOnFurniture(x, z, 0))
    .map(({ top }) => ({ bottom: 0, top: top ?? Infinity })),
  ...(!furniture && isInOther(x, z) ? [{ bottom: 0, top: Infinity }] : [])
];

const isIn = ({ left, right, north, south }: Rect, { x, z }: Point) =>
  x > left && x < right && z > north && z < south;
/** How high it is there, for who jumps. Without the doorways and the rooms of the museum */
export function ceilingAt(at: Point): number {
  const floor = floorAt(at);
  // The car of the train, or the elevator
  if (floor === null) return CAR.height;
  if (cabinAt(at)) return CABIN.height;
  if (floor === 'laser') return at.z > LASER_Z + BRIEFING.north ? BRIEFING_HEIGHT : LASER_HEIGHT;
  if (floor === 'bedrooms') return BEDROOM.height;
  if (floor === 'museum') return HALL_HEIGHT;
  if (floor === 'mall') return isIn(STREET, at) ? 6.2 : 3.2;
  if (floor === 'arena') {
    const { x, z } = toCasino(at.x, at.z);
    const isInCasino = Math.abs(x) < CASINO_HALL.width / 2 && z < 0 && z > -CASINO_HALL.depth;
    return isInCasino || isIn(ALLEY, at) ? CASINO_HALL.height : Infinity;
  }
  // What sticks out of the house is lower
  if (isIn(PUB, at) || isIn(STATION, at)) return 3.2;
  if (isIn(TERRACE, at)) return Infinity;
  const isInKitchenDoor =
    Math.abs(at.x - HOUSE.right) < 0.5 && at.z > KITCHEN_DOOR.north && at.z < KITCHEN_DOOR.south;
  return isInKitchenDoor ? KITCHEN_DOOR.height : HOUSE_HEIGHT;
}

export const isInCircuitHall = ({ z }: Point) => z > CIRCUIT_HALL.north && z < CIRCUIT_HALL.south;
export const toCircuit = ({ x, z }: Point): Point => ({ x: x - CIRCUIT.x, z: z - CIRCUIT.z });

/** In front of the elevator, coming out of it */
export const inFrontOfCabin = (floor: ElevatorFloor): Point => {
  const { x, z } = CABINS[floor];
  return { x, z: z + CABIN.depth / 2 + 1.4 };
};
