/**
 * The Arena, the lowest floor of the house: a square under the night sky, with things to play
 * against each other. They're all in front of the elevator, each in its own share of what's seen
 * from there: from west to east the bowling alley, the shooting range, the door of the laser tag
 * (whose hall is elsewhere, see `laser-hall.ts`), the go-kart circuit, the casino and the boxing ring. Far from the other floors on the same ground, like the museum.
 */
import { around, footprint, type Rect } from './city';
import type { Spot } from './geometry';
import type { HouseZone } from './house';

export const ARENA_Z = -2500;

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

/** All of it: nothing but what's on it is in the way */
export const GROUNDS = rect(-46, 46, -34, 82);

/** Where people come out of the elevator, which is in the middle of the northern side */
export const EXIT = { x: 0, z: ARENA_Z - 30.85 };
const degrees = (angle: number) => (angle * Math.PI) / 180;
/**
 * From west to east. Each has its share of the 180° in front of the elevator, as wide as it needs:
 * `from` and `to` are its sides, `towards` is where it is. 0 is straight ahead, the east is positive
 */
export const ACTIVITIES = [
  { name: 'Bowling', color: '#ff3d9a', from: -80, to: -53, towards: -65 },
  { name: 'Shooting range', color: '#22d3ee', from: -53, to: -29, towards: -41 },
  { name: 'Laser tag', color: '#a78bfa', from: -29, to: -9, towards: -19 },
  { name: 'Go-karts', color: '#a3e635', from: -9, to: 7, towards: -1 },
  // The tower: its stairs are behind the casino
  { name: 'Parkour', color: '#fb923c', from: 7, to: 21, towards: 14 },
  { name: 'Casino', color: '#facc15', from: 21, to: 43, towards: 32 },
  { name: 'Boxing', color: '#ff4d4d', from: 43, to: 80, towards: 64 }
].map(({ from, to, towards, ...activity }) => ({
  ...activity,
  from: degrees(from),
  to: degrees(to),
  towards: degrees(towards)
}));
export const activityOf = (name: string) => ACTIVITIES.find((activity) => activity.name === name)!;
export const fromExit = (direction: number, distance: number) => ({
  x: EXIT.x + distance * Math.sin(direction),
  z: EXIT.z + distance * Math.cos(direction)
});

/** Where bowlers walk, up to the foul line. The lanes go on towards the west */
export const ALLEY = rect(-39, -28, -27, -5);
export const ALLEY_MIDDLE = ARENA_Z - 16;
/** What's behind the foul line, with its pins */
export const LANES: Rect = { ...ALLEY, left: ALLEY.left - 20, right: ALLEY.left };

export const CIRCUIT_HALL = rect(-46, 46, 20, 82);
/** The middle of the circuit: everything about it is seen from there */
export const CIRCUIT = { x: 0, z: ARENA_Z + 52 };

/** The middle of the ring, and how it is. Same as `RING` and `HALF_RING` in the llm plugin */
export const RING = { x: 27, z: ARENA_Z - 19, height: 1, size: 8.4 };
export const HALF_RING = 2.9;
const RINGSIDE = 6.8;
/** The ground around the ring, up to the stands */
export const RINGSIDE_MAT = rect(17.6, 37.4, -28.4, -9.6);
/** Around the ring, to watch the fight */
export const RING_BENCHES: Spot[] = [
  ...[-4.6, -1.6, 1.6, 4.6].flatMap((x) => [
    spot(RING.x + x, -19 - RINGSIDE),
    spot(RING.x + x, -19 + RINGSIDE, Math.PI)
  ]),
  ...[-3, 0, 3].map((z) => spot(RING.x + RINGSIDE, -19 + z, -Math.PI / 2))
];
/** With the crowd, higher and higher. Nobody walks there, and it's open towards the elevator */
export const STANDS: Rect[] = [
  rect(24, 37.4, -33, -28.4),
  rect(24, 37.4, -9.6, -5),
  rect(37.4, 42, -33, -5)
];
/** What holds the lamps and the screens over the ring */
export const RING_MASTS = [-1, 1].flatMap((x) =>
  [-1, 1].map((z) => ({ x: RING.x + x * 5.9, z: RING.z + z * 5.9 }))
);

/** Where people walk */
export const ARENA_AREAS: Rect[] = [GROUNDS];

export const LANE_COUNT = 8;
export const LANE_EVERY = 2.3;
/** Of the foul line of each lane, with the pins towards -z. The first one is on the left */
export const LANE_SPOTS: Spot[] = Array.from({ length: LANE_COUNT }, (_, lane) => ({
  x: ALLEY.left,
  y: 0,
  z: ALLEY_MIDDLE + ((LANE_COUNT - 1) / 2 - lane) * LANE_EVERY,
  rotationY: Math.PI / 2
}));
/** The balls come back between two lanes */
export const BALL_RETURNS: Spot[] = [0, 2, 4, 6].map((lane) =>
  spot(ALLEY.left + 2.4, LANE_SPOTS[lane].z - ARENA_Z - LANE_EVERY / 2)
);
export const BALL_RETURN = { length: 2, width: 0.6 };
export const ALLEY_COUCHES: Spot[] = BALL_RETURNS.map(({ z }) =>
  spot(ALLEY.left + 7.6, z - ARENA_Z, -Math.PI / 2)
);
/** With the shoes to rent */
export const SHOE_COUNTER = { ...spot(ALLEY.left + 7, -6.4), width: 5, depth: 0.7 };

/** With the spare pins, which someone has to set up: one of the chores */
export const PIN_CRATE = spot(-29.4, -25.8);

/** Lamp posts on both sides of the way to the circuit, with lights hanging across it */
// Not closer to the elevator: they'd be in front of the laser tag
export const LAMP_POSTS: Spot[] = [-5, 5, 15].flatMap((z) => [spot(-5.6, z), spot(5.6, z)]);
export const AVENUE_BENCHES: Spot[] = [-10, 0, 10].flatMap((z) => [
  spot(-5.4, z, Math.PI / 2),
  spot(5.4, z, -Math.PI / 2)
]);
/** Around the circuit, turned to its middle */
export const FLOODLIGHTS: Spot[] = [
  ...[26, 52, 81].flatMap((z) => [-1, 1].map((side) => ({ x: side * 45.2, z }))),
  { x: 0, z: 81 }
].map(({ x, z }) => spot(x, z, Math.atan2(-x, 52 - z)));
/** In front of the circuit, to watch the race */
export const PADDOCK_BENCHES: Spot[] = [-30, -24, 10, 15, 20, 25].map((x) => spot(x, 27.4));
export const POPCORN_STANDS: Spot[] = [spot(8, 17, -Math.PI / 2), spot(-7.6, 4.5, Math.PI / 2)];
/** Far from the parkour, or its pieces would hide who is on them. See `updateScope` in `scene.ts` */
export const BINOCULARS: Spot = spot(-7, -19, Math.PI + 0.4);
export const isAtBinoculars = ({ x, z }: { x: number; z: number }) =>
  Math.hypot(x - BINOCULARS.x, z - BINOCULARS.z) < 1.5;
export const PARKED_KARTS: Spot[] = [14, 16.4, 18.8, 21.2, 23.6].map((x) => spot(x, 22.4, Math.PI));

/** The size of the shooting range, with its front towards the elevator */
export const UNIT = { width: 14, depth: 8, height: 5.6 };
const towardsExit = (name: string, distance: number): Spot => {
  const { towards } = activityOf(name);
  return { ...fromExit(towards, distance), y: 0, rotationY: towards + Math.PI };
};
const seenBy = (at: Spot) => (x: number, z: number) => {
  const [cos, sin] = [Math.cos(at.rotationY), Math.sin(at.rotationY)];
  return { x: at.x + x * cos + z * sin, z: at.z - x * sin + z * cos };
};

/** The shooting range: the middle of its counter, which people shoot over. Nobody walks behind it */
export const RANGE = towardsExit('Shooting range', 42.5);
/** From the middle of the counter, with the targets towards -z */
export const fromRange = seenBy(RANGE);
/** Of who shoots, from there. There are as many in the plugin */
export const STAND_COUNT = 6;
export const standAt = (stand: number) => ({ x: (stand - (STAND_COUNT - 1) / 2) * 2.1, z: 2 });
export const isInFrontOfRange = (x: number, z: number) => {
  const { across, along } = seenFrom(RANGE, x, z);
  return Math.abs(across) < UNIT.width / 2 && along > 0 && along < 3.5;
};

function seenFrom(at: Spot, x: number, z: number) {
  const [dx, dz] = [x - at.x, z - at.z];
  const [cos, sin] = [Math.cos(at.rotationY), Math.sin(at.rotationY)];
  return { across: dx * cos - dz * sin, along: dx * sin + dz * cos };
}

/** The building of the laser tag: the middle of its door. Its hall is in `laser-hall.ts` */
export const LASER_DOOR = towardsExit('Laser tag', 44);
export const UNIT_DOOR = { width: 10, depth: 5, height: 5.6 };

/** The casino: the middle of its entrance. People walk in */
export const CASINO = towardsExit('Casino', 36);
export const CASINO_HALL = { width: 14, depth: 12, height: 4.6, opening: 8.4 };
/** From the middle of its entrance, with the hall towards -z. Same for everything below */
export const fromCasino = seenBy(CASINO);
export const toCasino = (x: number, z: number) => {
  const { across, along } = seenFrom(CASINO, x, z);
  return { x: across, z: along };
};
/** Slot machines, along a wall. There are as many in the plugin */
export const MACHINE_COUNT = 5;
export const machineAt = (index: number) => ({ x: -6.55, z: -2 - index * 1.95 });
export type CasinoTableSize = { across: number; along: number };
export const ROULETTE_AT = { x: 2.3, z: -4 };
export const ROULETTE_SIZE: CasinoTableSize = { across: 4.3, along: 1.7 };
/** Three on each side of the table. They look at it */
export const rouletteStandAt = (stand: number) => ({
  x: ROULETTE_AT.x + ((stand % 3) - 1) * 1.3,
  z: ROULETTE_AT.z + (stand < 3 ? 1.35 : -1.35),
  yaw: stand < 3 ? 0 : Math.PI
});
export const BLACKJACK_AT = { x: 2.3, z: -9.1 };
export const BLACKJACK_SIZE: CasinoTableSize = { across: 3.6, along: 1.6 };
export const blackjackSeatAt = (seat: number) => ({
  x: BLACKJACK_AT.x + (seat - 1.5) * 0.85,
  z: BLACKJACK_AT.z + 1.25,
  yaw: 0
});

type LocalRect = [left: number, right: number, back: number, front: number];
const inCasino: LocalRect[] = [
  ...[-1, 1].flatMap((side): LocalRect[] => {
    const { width, depth, opening } = CASINO_HALL;
    const wall = side * (width / 2 + 0.15);
    const front = (side * (opening + width)) / 4;
    const half = (width - opening) / 4;
    return [
      [wall - 0.15, wall + 0.15, -depth, 0],
      [front - half, front + half, -0.3, 0.25]
    ];
  }),
  [-7.3, 7.3, -CASINO_HALL.depth - 0.3, -CASINO_HALL.depth],
  ...Array.from({ length: MACHINE_COUNT }, (_, i): LocalRect => {
    const { x, z } = machineAt(i);
    return [x - 0.45, x + 0.45, z - 0.6, z + 0.6];
  }),
  ...(
    [
      [ROULETTE_AT, ROULETTE_SIZE],
      [BLACKJACK_AT, BLACKJACK_SIZE]
    ] as const
  ).map(([{ x, z }, { across, along }]): LocalRect => {
    return [x - across / 2, x + across / 2, z - along / 2, z + along / 2];
  }),
  // The dealer
  [BLACKJACK_AT.x - 0.5, BLACKJACK_AT.x + 0.5, BLACKJACK_AT.z - 1.9, BLACKJACK_AT.z - 0.8]
];

/** Of the shooting range, the laser tag and the casino. They're turned, unlike the rest of the furniture */
export const isInUnit = (x: number, z: number, margin = 0) => {
  const isIn = (at: Spot, rects: LocalRect[]) => {
    const { across, along } = seenFrom(at, x, z);
    return rects.some(
      ([left, right, back, front]) =>
        across > left - margin &&
        across < right + margin &&
        along > back - margin &&
        along < front + margin
    );
  };
  const half = UNIT.width / 2 + 0.3;
  const halfDoor = UNIT_DOOR.width / 2;
  return (
    isIn(RANGE, [[-half, half, -UNIT.depth, 0.3]]) ||
    isIn(LASER_DOOR, [[-halfDoor, halfDoor, -UNIT_DOOR.depth, 0]]) ||
    isIn(CASINO, inCasino)
  );
};

/** For the map, like the ones of the house */
export const ARENA_ZONES: HouseZone[] = [
  { name: 'Bowling', x: ALLEY.left + 5.2, z: ALLEY_MIDDLE, yaw: Math.PI / 2 },
  { name: 'Shooting range', ...fromRange(0, 2.4), yaw: RANGE.rotationY },
  { name: 'Laser tag', ...seenBy(LASER_DOOR)(0, 2), yaw: LASER_DOOR.rotationY },
  { name: 'Casino', ...fromCasino(0, 2), yaw: CASINO.rotationY },
  { name: 'Boxing', x: 19.6, z: ARENA_Z - 19, yaw: -Math.PI / 2 },
  { name: 'Go-karts', x: -4.5, z: ARENA_Z + 26, yaw: Math.PI },
  { name: 'Parkour', x: 19, z: ARENA_Z + 19, yaw: Math.PI }
];

export const ARENA_FURNITURE: Rect[] = [
  // The bowling alley is open towards the east
  { ...LANES, right: LANES.right - 0.2 },
  { ...LANES, right: ALLEY.right, north: ALLEY.north - 0.3, south: ALLEY.north },
  { ...LANES, right: ALLEY.right, north: ALLEY.south, south: ALLEY.south + 0.3 },
  ...BALL_RETURNS.map((at) => around(at, BALL_RETURN.length, BALL_RETURN.width)),
  ...ALLEY_COUCHES.map((at) => ({ ...footprint(at, 3, 0.9), top: 0.45 })),
  around(SHOE_COUNTER, SHOE_COUNTER.width, SHOE_COUNTER.depth),
  around(PIN_CRATE, 0.9, 0.6),
  ...LAMP_POSTS.map((at) => around(at, 0.4, 0.4)),
  ...[...AVENUE_BENCHES, ...RING_BENCHES].map((at) => ({ ...footprint(at, 1.7, 0.6), top: 0.48 })),
  ...PADDOCK_BENCHES.map((at) => ({ ...around(at, 1.7, 0.6), top: 0.48 })),
  ...POPCORN_STANDS.map((at) => footprint(at, 0.75, 0.6)),
  around(BINOCULARS, 0.4, 0.4),
  ...PARKED_KARTS.map((at) => around(at, 1.4, 2)),
  around(RING, RING.size, RING.size),
  ...RING_MASTS.map((at) => around(at, 0.5, 0.5)),
  ...STANDS
];
