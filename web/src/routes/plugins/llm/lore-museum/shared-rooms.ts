/**
 * What's upstairs for everyone: the hall in front of the elevator, and two rooms in each wing. What
 * people bump into, sit on and look into comes from `PIECES`, `shared-room-furniture.ts` has what
 * they look like
 */
import {
  BEDROOM,
  BEDROOM_WALL,
  doorIn,
  inFrontOf,
  LANDING,
  placedFrom,
  SHARED_WIDTH
} from './bedrooms';
import { footprint, type Rect } from './city';
import type { Spot } from './geometry';
import type { Mirror } from './mirrors';

type Piece = {
  width: number;
  depth: number;
  // People walk through it: it's flat, or hangs
  isOpen?: boolean;
  // How high people stand on it. Without it they can't
  top?: number;
  // `yaw` is where people look to: Math.PI is away from its back
  seats?: { x: number; z: number; yaw: number; height: number }[];
  mirror?: { y: number; z: number; width: number; height: number };
};

/** With their back at z = 0, facing +z */
export const PIECES = {
  couch: {
    width: 3,
    depth: 0.95,
    top: 0.45,
    seats: [-0.9, 0, 0.9].map((x) => ({ x, z: 0.58, yaw: Math.PI, height: 0.45 }))
  },
  lowTable: { width: 1.1, depth: 1.1, top: 0.43 },
  pillar: { width: 0.36, depth: 0.36 },
  tree: { width: 1.7, depth: 1.7 },
  // The bathroom
  sinks: {
    width: 3.4,
    depth: 0.62,
    mirror: { y: 1.68, z: 0.05, width: 3.3, height: 1.3 }
  },
  bathtub: {
    width: 1.9,
    depth: 0.95,
    seats: [{ x: -0.42, z: 0.48, yaw: -Math.PI / 2, height: 0.24 }]
  },
  toilet: { width: 0.44, depth: 0.7, seats: [{ x: 0, z: 0.44, yaw: Math.PI, height: 0.44 }] },
  shower: { width: 1.1, depth: 1.1, isOpen: true },
  // The laundry room
  washers: { width: 2.9, depth: 0.68 },
  detergents: { width: 1.5, depth: 0.4 },
  foldingTable: { width: 2, depth: 0.8 },
  // Drawn in `secret-things.ts`
  closet: { width: 1, depth: 0.5 },
  clothesLine: { width: 4.4, depth: 0.3, isOpen: true },
  bench: {
    width: 1.9,
    depth: 0.5,
    top: 0.47,
    seats: [-0.5, 0.5].map((x) => ({ x, z: 0.25, yaw: Math.PI, height: 0.46 }))
  },
  // The library
  bookshelf: { width: 1.36, depth: 0.36 },
  films: { width: 2.2, depth: 0.36 },
  fireplace: { width: 1.9, depth: 0.5 },
  armchair: {
    width: 0.95,
    depth: 0.9,
    top: 0.48,
    seats: [{ x: 0, z: 0.55, yaw: Math.PI, height: 0.46 }]
  },
  readingLamp: { width: 0.4, depth: 0.4 },
  rug: { width: 3.4, depth: 3.4, isOpen: true },
  // The stargazing room
  telescope: { width: 1, depth: 1.3 },
  beanbag: {
    width: 0.9,
    depth: 1,
    top: 0.48,
    seats: [{ x: 0, z: 0.55, yaw: Math.PI, height: 0.42 }]
  },
  planets: { width: 4, depth: 4, isOpen: true },
  // The gym
  mirrorWall: {
    width: 5.2,
    depth: 0.05,
    mirror: { y: 1.4, z: 0.05, width: 5.1, height: 2.3 }
  },
  treadmill: { width: 0.8, depth: 1.8, isOpen: true },
  benchPress: { width: 1.3, depth: 1.5, seats: [{ x: 0, z: 1.2, yaw: Math.PI, height: 0.46 }] },
  dumbbells: { width: 1.8, depth: 0.5 },
  punchingBag: { width: 0.4, depth: 0.4 },
  gymBall: {
    width: 0.6,
    depth: 0.6,
    top: 0.62,
    seats: [{ x: 0, z: 0.3, yaw: Math.PI, height: 0.58 }]
  },
  // The dressing room
  bigMirror: {
    width: 2.8,
    depth: 0.1,
    mirror: { y: 1.35, z: 0.08, width: 2.6, height: 2.3 }
  },
  clothesRail: { width: 1.9, depth: 0.6 },
  hats: { width: 1.5, depth: 0.4 },
  pouf: {
    width: 0.64,
    depth: 0.64,
    top: 0.36,
    seats: [{ x: 0, z: 0.32, yaw: Math.PI, height: 0.36 }]
  }
} satisfies Record<string, Piece>;
/** Where one of the films isn't, seen from the front: which shelf from the bottom, how far from the
 * middle and how high */
export const FILM_GAP = { shelf: 3, x: 0.4025, y: 1.51 };
export type PieceName = keyof typeof PIECES;
type Placed = [PieceName, Spot];

const HALF_WIDTH = SHARED_WIDTH / 2;
const BACK = -BEDROOM_WALL - BEDROOM.depth;
const spot = (x: number, z: number, rotationY: number): Spot => ({ x, y: 0, z, rotationY });
/** Against a wall of a room, seen from its door: `along` is how far behind the door it is */
const atLeft = (along: number) => spot(-HALF_WIDTH, -along, Math.PI / 2);
const atRight = (along: number) => spot(HALF_WIDTH, -along, -Math.PI / 2);
/** Under the window, `x` from the middle */
const atBack = (x: number) => spot(x, BACK, 0);

export type SharedRoom = {
  name: string;
  wing: number;
  side: -1 | 1;
  walls: number;
  light: number;
  // By index in the floors of the bedrooms
  floor: number;
  // See-through, to look at the stars
  hasGlassRoof?: boolean;
  pieces: Placed[];
};
export const SHARED_ROOMS: SharedRoom[] = [
  {
    name: 'Library',
    wing: 0,
    side: -1,
    walls: 0x35574a,
    light: 0xffb066,
    floor: 1,
    pieces: [
      ...[0.95, 2.33, 3.71, 5.09, 6.47].map((along): Placed => ['bookshelf', atLeft(along)]),
      ['bookshelf', atRight(1.2)],
      ['films', atRight(6.05)],
      ['fireplace', atRight(3.85)],
      ['rug', spot(-0.1, -3.85, Math.PI / 2)],
      ['armchair', spot(0.3, -2.8, Math.PI / 2 - 0.25)],
      ['armchair', spot(0.3, -4.9, Math.PI / 2 + 0.25)],
      ['readingLamp', spot(0.3, -3.85, Math.PI / 2)]
    ]
  },
  {
    name: 'Stargazing room',
    wing: 0,
    side: 1,
    walls: 0x1c2340,
    light: 0x6f86ff,
    floor: 2,
    hasGlassRoof: true,
    pieces: [
      ['planets', spot(0, -5.4, 0)],
      ['telescope', atBack(2.6)],
      ['beanbag', spot(-3, -2.2, Math.PI)],
      ['beanbag', spot(-1.6, -1.7, Math.PI)],
      ['beanbag', spot(1.6, -1.7, Math.PI)],
      ['beanbag', spot(3, -2.2, Math.PI)],
      ['lowTable', atBack(-2.6)]
    ]
  },
  {
    name: 'Bathroom',
    wing: 1,
    side: -1,
    walls: 0x9fc4c9,
    light: 0xfff0dc,
    floor: 3,
    pieces: [
      ['sinks', atLeft(3.7)],
      ['bathtub', atBack(-0.4)],
      ['toilet', atRight(1.3)],
      ['toilet', atRight(2.6)],
      ['shower', atRight(4.9)],
      ['shower', atRight(6.2)]
    ]
  },
  {
    name: 'Laundry room',
    wing: 1,
    side: 1,
    walls: 0xd8c8ab,
    light: 0xffeedd,
    floor: 3,
    pieces: [
      ['washers', atLeft(3.7)],
      ['closet', atLeft(6.3)],
      ['bench', spot(0.6, -3.7, -Math.PI / 2)],
      ['detergents', atRight(1.6)],
      ['foldingTable', atRight(4.6)],
      ['clothesLine', atBack(0)]
    ]
  },
  {
    name: 'Gym',
    wing: 2,
    side: -1,
    walls: 0x33343b,
    light: 0xffeedd,
    floor: 2,
    pieces: [
      ['mirrorWall', atLeft(3.7)],
      ['treadmill', spot(-0.7, -5.6, -Math.PI / 2)],
      ['treadmill', spot(-0.7, -6.6, -Math.PI / 2)],
      ['dumbbells', atRight(1.6)],
      ['benchPress', atRight(4.2)],
      ['punchingBag', spot(2.9, -6.4, 0)],
      ['gymBall', spot(-3, -1.3, 0)]
    ]
  },
  {
    name: 'Dressing room',
    wing: 2,
    side: 1,
    walls: 0xb87c8a,
    light: 0xffd9c0,
    floor: 0,
    pieces: [
      ['bigMirror', atLeft(3.7)],
      ['rug', spot(-3.4, -3.7, Math.PI / 2)],
      ['clothesRail', atRight(1.7)],
      ['clothesRail', atRight(4)],
      ['hats', atRight(6.1)],
      ['pouf', spot(0.9, -3, -Math.PI / 2)],
      ['pouf', spot(0.9, -4.4, -Math.PI / 2)]
    ]
  }
];
export const sharedDoorOf = ({ wing, side }: SharedRoom) =>
  doorIn(wing, side, SHARED_WIDTH / 2 + 0.1);

const MIDDLE = (LANDING.north + LANDING.south) / 2;
/** In the hall */
export const LANDING_PIECES: Placed[] = [
  ...[-1, 1].flatMap((side): Placed[] => [
    ['couch', spot(side * LANDING.right, LANDING.south - 3.9, (-side * Math.PI) / 2)],
    ['couch', spot(side * 5.7, LANDING.south, Math.PI)],
    ['lowTable', spot(side * 6.9, LANDING.south - 4.2, 0)],
    ['tree', spot(side * 7.2, LANDING.north + 2, 0)],
    ['pillar', spot(side * 3.4, MIDDLE - 3.58, 0)],
    ['pillar', spot(side * 3.4, MIDDLE + 3.22, 0)]
  ])
];

const PLACED: { name: PieceName; piece: Piece; at: Spot }[] = [
  ...LANDING_PIECES,
  ...SHARED_ROOMS.flatMap((room) =>
    room.pieces.map(([name, at]): Placed => [name, placedFrom(sharedDoorOf(room), at)])
  )
].map(([name, at]) => ({ name, piece: PIECES[name], at }));

/** Of the first one, for those there's only one of */
export const spotOfPiece = (wanted: PieceName): Spot =>
  PLACED.find(({ name }) => name === wanted)!.at;

export const SHARED_FURNITURE: Rect[] = PLACED.filter(({ piece }) => !piece.isOpen).map(
  ({ piece, at }) => ({ ...footprint(at, piece.width, piece.depth), top: piece.top })
);
export const SHARED_SEATS = PLACED.flatMap(({ piece, at }) =>
  (piece.seats ?? []).map(({ x, z, yaw, height }) => ({
    ...inFrontOf(at, x, z),
    yaw: at.rotationY + yaw,
    height
  }))
);
export const SHARED_MIRRORS: Mirror[] = PLACED.flatMap(({ piece, at }) =>
  piece.mirror
    ? [{ ...piece.mirror, ...placedFrom(at, { x: 0, rotationY: 0, ...piece.mirror }) }]
    : []
);

/** For the map, like `HOUSE_ZONES` */
export const SHARED_ZONES = SHARED_ROOMS.map((room) => {
  const { x, z, rotationY } = placedFrom(sharedDoorOf(room), spot(0, -2, 0));
  return { name: room.name, x, z, yaw: rotationY };
});
/** On the signs of the hall */
export const wingRooms = (wing: number) =>
  SHARED_ROOMS.filter((room) => room.wing === wing).map(({ name }) => name);
