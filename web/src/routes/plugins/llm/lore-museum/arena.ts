/**
 * The Arena, the lowest floor of the house: a mall of things to play against each other. A long
 * concourse, with the bowling alley in the west, the go-kart circuit in the south, and room for
 * what comes next behind shutters. Far from the other floors on the same ground, like the museum.
 */
import { around, footprint, type Rect } from './city';
import type { Spot } from './geometry';
import type { HouseZone } from './house';

/** The middle of the concourse */
export const ARENA_Z = -2500;
export const ARENA_HEIGHT = 9;

const rect = (left: number, right: number, north: number, south: number): Rect => ({
  left,
  right,
  north: ARENA_Z + north,
  south: ARENA_Z + south
});
const spot = (x: number, z: number, rotationY = 0): Spot => ({
  x,
  y: 0,
  z: ARENA_Z + z,
  rotationY
});

export const CONCOURSE = rect(-10, 10, -34, 30);
/** Where bowlers walk, up to the foul line. The lanes go on towards the west */
export const ALLEY = rect(-21, -10, -30, -8);
export const ALLEY_DOOR = rect(-12, -8, -27, -11);
export const CIRCUIT_HALL = rect(-46, 46, 30, 92);
export const CIRCUIT_DOOR = rect(-8, 8, 28, 32);
/** The middle of the circuit: everything about it is seen from there */
export const CIRCUIT = { x: 0, z: ARENA_Z + 62 };

/** Where people walk: they overlap in the openings */
export const ARENA_AREAS: Rect[] = [CONCOURSE, ALLEY, ALLEY_DOOR, CIRCUIT_HALL, CIRCUIT_DOOR];

export const LANE_COUNT = 8;
export const LANE_EVERY = 2.3;
/** Of the foul line of each lane, with the pins towards -z. The first one is on the left */
export const LANE_SPOTS: Spot[] = Array.from({ length: LANE_COUNT }, (_, lane) =>
  spot(ALLEY.left, -19 + ((LANE_COUNT - 1) / 2 - lane) * LANE_EVERY, Math.PI / 2)
);
/** The balls come back between two lanes */
export const BALL_RETURNS: Spot[] = [0, 2, 4, 6].map((lane) =>
  spot(-18.6, LANE_SPOTS[lane].z - ARENA_Z - LANE_EVERY / 2)
);
export const BALL_RETURN = { length: 2, width: 0.6 };
export const ALLEY_COUCHES: Spot[] = BALL_RETURNS.map(({ z }) =>
  spot(-13.4, z - ARENA_Z, -Math.PI / 2)
);
/** With the shoes to rent */
export const SHOE_COUNTER = { ...spot(-14, -9.4), width: 5, depth: 0.7 };

/** Palm trees, with a bench on both of their long sides */
export const GARDENS: Spot[] = [-19, -3, 13].map((z) => spot(0, z));
export const GARDEN = { width: 3, depth: 7 };
export const GARDEN_BENCHES: Spot[] = GARDENS.flatMap(({ z }) =>
  [-1, 1].flatMap((side) =>
    [-1.7, 1.7].map((along) =>
      spot(side * (GARDEN.width / 2 + 0.35), z - ARENA_Z + along, (side * Math.PI) / 2)
    )
  )
);
/** In front of the circuit, to watch the race */
export const PADDOCK_BENCHES: Spot[] = [-30, -24, 10, 15, 20, 25].map((x) => spot(x, 37.4));
export const POPCORN_STANDS: Spot[] = [spot(8.6, 24), spot(-9.2, -9)];
export const PARKED_KARTS: Spot[] = [14, 16.4, 18.8, 21.2, 23.6].map((x) => spot(x, 32.4, Math.PI));

/** What isn't open yet, by its shutter on the concourse. Each has a hall behind it, 36 m deep */
export type Unit = { name: string; emoji: string; color: string; wall: -1 | 1; z: number };
export const UNITS: Unit[] = [
  { name: 'Boxing ring', emoji: '🥊', color: '#ef4444', wall: 1, z: ARENA_Z - 19 },
  { name: 'Shooting range', emoji: '🎯', color: '#22d3ee', wall: 1, z: ARENA_Z + 12 },
  { name: 'Casino', emoji: '🎰', color: '#facc15', wall: -1, z: ARENA_Z + 12 }
];
export const UNIT_WIDTH = 16;

/** For the map, like the ones of the house */
export const ARENA_ZONES: HouseZone[] = [
  { name: 'Bowling', x: -15.8, z: ARENA_Z - 19, yaw: Math.PI / 2 },
  { name: 'Go-karts', x: -4.5, z: ARENA_Z + 36, yaw: Math.PI }
];

export const ARENA_FURNITURE: Rect[] = [
  ...BALL_RETURNS.map((at) => around(at, BALL_RETURN.length, BALL_RETURN.width)),
  ...ALLEY_COUCHES.map((at) => footprint(at, 3, 0.9)),
  around(SHOE_COUNTER, SHOE_COUNTER.width, SHOE_COUNTER.depth),
  ...GARDENS.map((at) => around(at, GARDEN.width, GARDEN.depth)),
  ...GARDEN_BENCHES.map((at) => footprint({ ...at, x: at.x - Math.sign(at.x) * 0.3 }, 1.7, 0.6)),
  ...PADDOCK_BENCHES.map((at) => around(at, 1.7, 0.6)),
  ...POPCORN_STANDS.map((at) => around(at, 0.75, 0.6)),
  ...PARKED_KARTS.map((at) => around(at, 1.4, 2))
];
