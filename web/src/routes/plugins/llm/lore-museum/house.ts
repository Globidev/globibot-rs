/**
 * The ground floor of the Movie House, where everyone arrives. In meters, with the
 * middle of the house at x = 0 and z = 0, and the north towards -z.
 *
 * From west to east: the LAN hall and the arcade, the cinema, the bossman's shop and the dining
 * table, the kitchen and the studio. In the south, behind the windows, is the terrace. West of the
 * arcade is the music room.
 */
import { around, BODY, footprint, type Rect } from './city';
import type { Spot } from './geometry';
import type { Mirror } from './mirrors';
import { isSlopOff } from './slop-off';

export const HOUSE: Rect = { left: -24, right: 24, north: -15, south: 15 };
export const HOUSE_HEIGHT = 5.2;
export const TERRACE: Rect = { left: -20, right: 20, north: 15, south: 45 };
/** Between the house and the terrace, always open */
export const TERRACE_DOOR = { left: -3, right: 3 };
/** West of the terrace, with its door in the east */
export const PUB: Rect = { left: -29, right: TERRACE.left, north: 18, south: 26 };
export const PUB_DOOR = { north: 20.6, south: 23.4 };
/** The platform of the train to the mall, east of the terrace and south of the studio */
export const STATION: Rect = { left: TERRACE.right, right: 40, north: TERRACE.north, south: 21.4 };
/** From the terrace, always open */
export const STATION_GATE = { north: 16.2, south: 20.9 };
/** The middle of the counter. The barman is west of it */
export const BAR = { x: -26.9, z: 22, width: 0.7, depth: 6 };
/** Along the counter, from its middle */
export const PUB_STOOLS = [-2.4, -1.45, 1.45, 2.4];
export const PUB_TABLES = [
  { x: -22.4, z: 19.5 },
  { x: -21.6, z: 24.1 }
];
/** East of the dining table, without a wall in between */
export const STUDIO: Rect = { left: HOUSE.right, right: 40, north: -1.5, south: HOUSE.south };
/** Behind the wall of the TV of the studio */
export const KITCHEN: Rect = {
  left: HOUSE.right,
  right: 36,
  north: HOUSE.north,
  south: STUDIO.north - 0.2
};
/** Next to the bossman's shop, always open */
export const KITCHEN_DOOR = { north: -5.2, south: KITCHEN.south, height: 3.2 };
/** Behind the arcade: the karaoke stage and the instruments */
export const MUSIC_ROOM: Rect = { left: -35, right: HOUSE.left, north: 3, south: HOUSE.south };
/** Next to the claw machine, always open, up to the ceiling */
export const MUSIC_DOOR = { north: 8.6, south: MUSIC_ROOM.south };
/** Between the LAN hall and the cinema */
export const DIVIDER = { x: -8.5, north: -15, south: -5 };

/** Where people walk: they overlap in the open doorway */
export const HOUSE_AREAS: Rect[] = [
  HOUSE,
  TERRACE,
  STUDIO,
  { ...STUDIO, left: STUDIO.left - 2, right: STUDIO.left + 2 },
  { ...TERRACE_DOOR, north: HOUSE.south - 2, south: TERRACE.north + 2 },
  KITCHEN,
  { ...KITCHEN_DOOR, left: KITCHEN.left - 2, right: KITCHEN.left + 2 },
  MUSIC_ROOM,
  { ...MUSIC_DOOR, left: HOUSE.left - 2, right: HOUSE.left + 2 },
  PUB,
  { ...PUB_DOOR, left: PUB.right - 2, right: PUB.right + 2 },
  STATION,
  { ...STATION_GATE, left: STATION.left - 2, right: STATION.left + 2 }
];

/** Where people arrive: with all of it in front of them, looking north */
export const ARRIVAL = { x: 0, z: 10.4 };

/** For the map. Whoever travels to one arrives close to it, looking towards `yaw` */
export const HOUSE_ZONES = [
  { name: 'Cinema', x: 0, z: -7, yaw: 0 },
  { name: 'LAN party', x: -16, z: -8, yaw: 0 },
  { name: 'Arcade', x: -16, z: 7, yaw: Math.PI / 2 },
  { name: 'Darts', x: -20.5, z: -1.7, yaw: Math.PI / 2 },
  { name: 'Claw machine', x: -21.6, z: 7.3, yaw: Math.PI / 2 },
  { name: 'Billiards', x: -17.6, z: 11.3, yaw: 0 },
  { name: 'Foosball', x: -12, z: 7.5, yaw: 0 },
  { name: 'Karaoke', x: -29, z: 11.5, yaw: Math.PI / 2 },
  { name: 'Instruments', x: -30.4, z: 8.4, yaw: 0 },
  { name: 'Dance floor', x: 0, z: 4.4, yaw: 0 },
  { name: 'Ideas', x: 4.5, z: 4.1, yaw: -0.6 },
  { name: 'Events', x: 6.7, z: 7.5, yaw: -1.05 },
  { name: 'Resolutions', x: 6.6, z: 12.6, yaw: Math.PI },
  { name: 'Jukebox', x: -8.5, z: 2.8, yaw: 0 },
  { name: 'Doner', x: 18, z: -8.6, yaw: -Math.PI / 2 },
  { name: 'Kitchen', x: 29, z: -5, yaw: -0.6 },
  { name: 'Dining', x: 16, z: 6, yaw: 0 },
  { name: 'Studio TV', x: 28.5, z: 4.2, yaw: 0 },
  { name: 'Easel', x: 36.6, z: 1.2, yaw: 0 },
  { name: 'Whiteboard', x: 34.6, z: 6.75, yaw: -Math.PI / 2 },
  { name: 'Hall of Fame', x: 17.5, z: -10.6, yaw: 0 },
  { name: 'Terrace', x: -8, z: 22, yaw: Math.PI },
  { name: 'Pub', x: -23.8, z: 22, yaw: Math.PI / 2 },
  { name: 'Pizzeria', x: -16.2, z: 29.9, yaw: Math.PI / 2 },
  { name: 'Pool', x: 1.5, z: 27.6, yaw: Math.PI },
  { name: 'Station', x: 30, z: 18.6, yaw: Math.PI }
];
export type HouseZone = (typeof HOUSE_ZONES)[number];

export const SEAT_WIDTH = 0.9;
export const SEATS_PER_COUCH = 3;
export const SEAT_HEIGHT = 0.45;

/** The middle of a screen, in 16:9 */
export type TvPlace = Spot & { width: number; height: number };
/** The ones of the bedrooms come after, by number. Same in the plugin */
export const FIRST_BEDROOM_TV = 10;
/** The TVs downstairs, all on north walls. By index in the plugin: only ever add some at the end */
export const TVS: {
  place: TvPlace;
  /** The best ones first */
  couches: Spot[];
  /** Where people can sit down from: also right behind the couches */
  lounge: Rect;
}[] = [
  // The cinema, around the fire
  {
    place: { x: 0, y: 2.5, z: -14.8, rotationY: 0, width: 5.12, height: 2.88 },
    couches: [
      { x: -1.55, y: 0, z: -5.2, rotationY: Math.PI },
      { x: 1.55, y: 0, z: -5.2, rotationY: Math.PI },
      { x: -5, y: 0, z: -9.4, rotationY: Math.PI / 2 },
      { x: 5, y: 0, z: -9.4, rotationY: -Math.PI / 2 },
      { x: -5, y: 0, z: -6.3, rotationY: Math.PI / 2 },
      { x: 5, y: 0, z: -6.3, rotationY: -Math.PI / 2 },
      // The second row
      { x: 0, y: 0, z: -2.2, rotationY: Math.PI },
      { x: -3.1, y: 0, z: -2.2, rotationY: Math.PI },
      { x: 3.1, y: 0, z: -2.2, rotationY: Math.PI }
    ],
    lounge: { left: -6.4, right: 6.4, north: -15, south: 0.8 }
  },
  // The studio
  {
    place: { x: 28.5, y: 2.5, z: STUDIO.north + 0.1, rotationY: 0, width: 5.12, height: 2.88 },
    couches: [
      { x: 26.95, y: 0, z: 6.4, rotationY: Math.PI },
      { x: 30.05, y: 0, z: 6.4, rotationY: Math.PI },
      { x: 33.2, y: 0, z: 2.6, rotationY: -Math.PI / 2 }
    ],
    lounge: { left: 25, right: 33.4, north: STUDIO.north, south: 7.2 }
  }
];
/** Of the first seat of a TV to the first one of the next. Same in the plugin */
export const SEATS_PER_TV = 100;
export const tvOfSeat = (seat: number) => Math.floor(seat / SEATS_PER_TV);
/** The best ones first */
export const seatsOf = (tv: number) =>
  Array.from({ length: TVS[tv].couches.length * SEATS_PER_COUCH }, (_, i) => tv * SEATS_PER_TV + i);
/** The TV of the couches someone is at, -1 when there are none */
export const tvAt = (x: number, z: number) =>
  TVS.findIndex(
    ({ lounge }) => x > lounge.left && x < lounge.right && z > lounge.north && z < lounge.south
  );
export const FIRE_SPOT: Spot = { x: 0, y: 0, z: -8.4, rotationY: 0 };

export const RIG_WIDTH = 1.8;
/** Gaming rigs along two walls, and back to back in the middle of the LAN hall */
export const RIG_SPOTS: Spot[] = [
  ...[-7.6, -7.62].flatMap((z, side) =>
    [-17.4, -15.6, -13.8].map((x) => ({ x, y: 0, z, rotationY: side * Math.PI }))
  ),
  ...[-20.4, -18.6, -16.8, -15, -13.2].map((x) => ({ x, y: 0, z: HOUSE.north, rotationY: 0 })),
  ...[-12.4, -10.6, -8.8, -7, -5.2].map((z) => ({
    x: HOUSE.left,
    y: 0,
    z,
    rotationY: Math.PI / 2
  }))
];
/** In front of the TVs, for one each */
export const POUF_SPOTS: Spot[] = [
  { x: -1.9, y: 0, z: -9.9, rotationY: 0 },
  { x: 1.9, y: 0, z: -9.9, rotationY: 0 },
  { x: 27.6, y: 0, z: 2.4, rotationY: 0 },
  { x: 29.4, y: 0, z: 2.4, rotationY: 0 }
];
export const POUF_HEIGHT = 0.36;
export const FOOSBALL_SPOT: Spot = { x: -12, y: 0, z: 6, rotationY: 0 };
export const BILLIARDS_SPOT: Spot = { x: -17.6, y: 0, z: 9.4, rotationY: 0 };
export const ARCADE_SPOTS: Spot[] = [1.4, 2.8, 4.2, 5.6].map((z) => ({
  x: HOUSE.left,
  y: 0,
  z,
  rotationY: Math.PI / 2
}));
/** Against the west wall of the music room, seen from the house through its door */
export const STAGE_SPOT: Spot = { x: MUSIC_ROOM.left, y: 0, z: 11.5, rotationY: Math.PI / 2 };
/** `microphone` is how far its stand is from the wall */
export const STAGE = { width: 5.2, depth: 3.4, microphone: 2.5 };
/** Behind it, looking at the audience */
export const MICROPHONE = {
  name: 'The microphone',
  x: STAGE_SPOT.x + 2.05,
  z: STAGE_SPOT.z,
  yaw: -Math.PI / 2
};
/** Where the instruments are while nobody plays them. By index in `INSTRUMENTS` */
export const INSTRUMENT_SPOTS: Spot[] = [
  // The drums, in the corner. Who plays them is behind, looking at the room
  { x: -32.9, y: 0, z: 5.3, rotationY: Math.PI / 4 },
  { x: -28.6, y: 0, z: MUSIC_ROOM.north, rotationY: 0 },
  // On their stands, with their back to the arcade
  ...[4.4, 5.7, 7].map((z) => ({
    x: MUSIC_ROOM.right - 0.2,
    y: 0,
    z,
    rotationY: -Math.PI / 2
  }))
];
/** Next to the arcade */
export const CLAW_SPOT: Spot = { x: HOUSE.left, y: 0, z: 7.3, rotationY: Math.PI / 2 };
/** The middle of the board, between the LAN hall and the arcade */
export const DARTS_SPOT: Spot = { x: HOUSE.left, y: 0, z: -1.7, rotationY: Math.PI / 2 };
/** The bossman's, against the east wall */
export const SHOP_SPOT: Spot = { x: HOUSE.right, y: 0, z: -8.6, rotationY: -Math.PI / 2 };
export const SHOP_WIDTH = 6.4;
export const SHOP_DEPTH = 2.5;
/** Of the kitchen, with stools along its south */
export const ISLAND = { x: 30, z: -9.6, width: 4.2, depth: 1.4 };
export const ISLAND_STOOLS = [-1.5, -0.5, 0.5, 1.5].map((x) => ({
  x: ISLAND.x + x,
  z: ISLAND.z + ISLAND.depth / 2 + 0.35
}));
/** On the island, to read from the north: the stools are on the other side */
export const COOKBOOK = { x: ISLAND.x + 1, z: ISLAND.z - 0.38 };
/** The last one before the window, on the north wall: the middle of it. Drawn in `secret-things.ts` */
export const CUPBOARD = { x: 28.125, z: KITCHEN.north, width: 0.55 };
/** Along the north and the east walls of the kitchen, and the shelves behind the bossman's shop */
export const WORKTOPS = { depth: 0.66, west: 26.2, south: -6 };
export const PANTRY = { left: KITCHEN.left + 0.2, depth: 0.5, north: -13.6, south: -6.6 };
/** Seen from the house through the door of the kitchen */
export const AIR_FRYER_SPOT: Spot = { x: KITCHEN.right, y: 0, z: -3.6, rotationY: -Math.PI / 2 };
export const TABLE_SPOT: Spot = { x: 17, y: 0, z: 5.4, rotationY: 0 };
export const DANCE_FLOOR = { x: 0, z: 4, columns: 8, rows: 5, tile: 0.9 };
export const BEANBAG_SPOTS: Spot[] = [
  { x: 11.4, y: 0, z: 12.4, rotationY: 0.4 },
  { x: 13.2, y: 0, z: 13, rotationY: 0 },
  { x: 21.6, y: 0, z: 12.6, rotationY: -0.6 },
  // In front of the whiteboard
  ...[8.6, 10.9, 13.2].map((z) => ({ x: 31.6, y: 0, z, rotationY: -Math.PI / 2 }))
];
/** Its middle, on the east wall of the studio. As wide as four squares */
export const WHITEBOARD = { x: STUDIO.right - 0.05, y: 2.35, z: 6.75, width: 12.8, height: 3.2 };
/** With what's needed to paint, along the north wall of the studio */
export const PAINT_TABLE = { x: 36.6, z: STUDIO.north + 0.55, width: 3.6, depth: 0.8 };
/** The middle of the drawing, on the wall above the paints, see `easel.ts` */
export const EASEL = { x: PAINT_TABLE.x, y: 2.75, z: STUDIO.north + 0.06, width: 3.3, height: 2.2 };
export const PILLAR_SPOTS: Spot[] = [-8.5, 8.5].map((x) => ({ x, y: 0, z: 0.6, rotationY: 0 }));
export const POPCORN_SPOT: Spot = { x: -7.4, y: 0, z: -14, rotationY: 0 };
/** Of the curveball, instead of the popcorn on the day of the Slop-Off. Not in front of its board for
 * who sits on the couches, which it's turned towards */
export const WHEEL_SPOT: Spot = { x: -6.6, y: 0, z: -14.35, rotationY: 0.32 };
/** With its back to the western pillar, towards the dance floor */
export const JUKEBOX_SPOT: Spot = { x: PILLAR_SPOTS[0].x, y: 0, z: 0.82, rotationY: 0 };
export const JUKEBOX = { width: 1.04, depth: 0.56 };
/** On its legs in front of the other pillar */
export const HOUSE_MIRROR: Mirror = {
  x: PILLAR_SPOTS[1].x,
  y: 1.15,
  z: 0.98,
  rotationY: 0,
  width: 0.95,
  height: 2
};
/** For the ideas of everyone, see `ideas.ts`. On its stand, turned to who arrives */
export const IDEA_BOARD: Spot = { x: 5.5, y: 0, z: 2.6, rotationY: -0.6 };
/** For the events of Discord, see `events.ts`. Turned to who arrives, too */
export const EVENT_BOARD: Spot = { x: 8.6, y: 0, z: 6.4, rotationY: -1.05 };
/** For the resolutions of everyone, see `resolutions.ts`. Inside, east of the door of the terrace */
export const RESOLUTION_BOARD: Spot = { x: 6.6, y: 0, z: 14.55, rotationY: Math.PI };
/** `yaw` is where its camera looks */
export type Tripod = { name: string; x: number; z: number; yaw: number };
/** For group photos. By index in the plugin: only ever add some at the end */
export const TRIPODS: Tripod[] = [
  // With the whole drawing behind
  { name: 'in front of the whiteboard', x: 32, z: WHITEBOARD.z, yaw: -Math.PI / 2 },
  // With the pools behind, and the fireworks. The slide is just out of the picture
  { name: 'on the terrace', x: -4.5, z: 17.5, yaw: Math.PI + 0.55 }
];
/** Until the Epiphany, but not during the Slop-Off. `now` is in milliseconds, on the clock of each visitor */
export function isChristmas(now: number): boolean {
  const date = new Date(now);
  if (isSlopOff(now)) return false;
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
}
/** Only at Christmas (or the trophy of the Slop-Off), west of the dance floor. Its train goes around it */
export const TREE = { x: -6, z: 4.2, radius: 1.15 };
/** Only at Christmas (or the wizard of the Slop-Off), on the terrace */
export const SNOWMAN = { x: 8.5, z: 16.9, yaw: Math.PI + 0.5 };
export const CHRISTMAS_FURNITURE: Rect[] = [
  around(TREE, 2 * TREE.radius, 2 * TREE.radius),
  around(SNOWMAN, 0.9, 0.9)
];
/** Only at the Slop-Off, under its pictures, with two pigs in front */
export const TROUGH_SPOT: Spot = { x: 17.45, y: 0, z: HOUSE.north, rotationY: 0 };
export const SLOP_TROUGH: Rect = footprint(TROUGH_SPOT, 5.1, 2);
/** On the terrace, in the corners by the end of the pool. They look at its middle */
export const SPEAKER_POLES: Spot[] = [TERRACE.left + 0.6, TERRACE.right - 0.6].map((x) => ({
  x,
  y: 0,
  z: TERRACE.south - 0.6,
  rotationY: Math.atan2(-x, -14)
}));
/** For the walk of the dog, see `errands.ts` */
export const HYDRANTS = [
  { x: 13.6, z: 16.6 },
  { x: -17.4, z: 25.8 },
  { x: -17.4, z: 40.4 },
  { x: 19, z: 38.6 }
];
/** The machines people walk between, and what's on the platform: all of it faces the train */
export const TICKET_GATES = [16.55, 18.55, 20.55].map((z) => ({ x: 21.3, z }));
export const STATION_PILLARS = [24.4, 30, 35.6].map((x) => ({ x, z: STATION.north + 0.6 }));
export const STATION_BENCHES: Spot[] = [27.2, 32.8].map((x) => ({
  x,
  y: 0,
  z: STATION.north + 0.7,
  rotationY: 0
}));
export const STATION_VENDING: Spot = { x: 37.6, y: 0, z: STATION.north + 0.15, rotationY: 0 };
/** Of the parrot */
export const PERCH_SPOT = { x: -6, z: 13.6 };
/** They're one below the bridge */
export const POOLS: Rect[] = [
  { left: 5, right: 16.5, north: 19.4, south: 25.4 },
  { left: -6, right: 18, north: 28.8, south: 41 }
];
/** Between them. People swim below it */
export const BRIDGE: Rect = { left: 5, right: 16.5, north: 25.4, south: 28.8 };
/** What's left of the terrace around the pools */
export const DECKS: Rect[] = [
  { ...TERRACE, south: POOLS[0].north },
  { ...TERRACE, right: POOLS[0].left, north: POOLS[0].north, south: POOLS[1].north },
  { ...TERRACE, left: POOLS[0].right, north: POOLS[0].north, south: POOLS[1].north },
  BRIDGE,
  { ...TERRACE, right: POOLS[1].left, north: POOLS[1].north, south: POOLS[1].south },
  { ...TERRACE, left: POOLS[1].right, north: POOLS[1].north, south: POOLS[1].south },
  { ...TERRACE, north: POOLS[1].south }
];
/** On the water, to sit in */
export const FLOATS: { x: number; z: number; yaw: number; animal: 'duck' | 'flamingo' | null }[] = [
  { x: 13.4, z: 21.4, yaw: 0.6, animal: null },
  { x: 0.5, z: 32, yaw: -0.5, animal: 'flamingo' },
  { x: 3.6, z: 36.8, yaw: 0.8, animal: 'duck' },
  { x: 14, z: 33, yaw: 1.4, animal: null }
];
/** Sal's, on the terrace past the pub */
export const PIZZERIA_SPOT: Spot = { x: TERRACE.left, y: 0, z: 29.9, rotationY: Math.PI / 2 };
export const PIZZERIA = { width: 5.2, depth: 2.4 };
export const DECKCHAIR_SPOTS: Spot[] = [
  ...[-13.6, -11.8, -10, -8.2].map((x) => ({ x, y: 0, z: 25.6, rotationY: 0 })),
  // Looking at the pool from its other end
  ...[-4.5, -2.7, -0.9].map((x) => ({ x, y: 0, z: 43, rotationY: Math.PI }))
];

/** Not while they play on it, see `topsAt` in `scene.ts` */
export const BILLIARDS_FURNITURE: Rect = { ...around(BILLIARDS_SPOT, 2.8, 1.6), top: 0.9 };

export const POOL_FURNITURE: Rect[] = [
  // Only who walks gets in, see `pool.ts`
  ...POOLS,
  // The slide and the diving board
  { left: -14.3, right: -7.7, north: 31.8, south: 38.3 },
  { left: -7.7, right: -6.2, north: 31.8, south: 33 },
  { left: 9.4, right: 10.6, north: 41.4, south: 43.5 }
];

export const HOUSE_FURNITURE: Rect[] = [
  ...TVS.flatMap(({ couches }) => couches).map((spot) => ({
    ...footprint(spot, SEATS_PER_COUCH * SEAT_WIDTH + 0.32, 0.9),
    top: SEAT_HEIGHT
  })),
  ...RIG_SPOTS.map((spot) => footprint(spot, RIG_WIDTH, 0.8)),
  ...ARCADE_SPOTS.map((spot) => footprint(spot, 0.8, 0.9)),
  ...PILLAR_SPOTS.map((spot) => around(spot, 0.4, 0.4)),
  ...BEANBAG_SPOTS.map((spot) => ({ ...around(spot, 0.9, 0.9), top: 0.48 })),
  ...DECKCHAIR_SPOTS.map((spot) => ({ ...around(spot, 0.7, 1.9), top: 0.33 })),
  // Only the wall of the stage and its speakers: people walk on it
  footprint(STAGE_SPOT, STAGE.width, 0.7),
  around({ x: STAGE_SPOT.x + STAGE.microphone, z: STAGE_SPOT.z }, 0.2, 0.2),
  around(INSTRUMENT_SPOTS[0], 1.3, 1.3),
  footprint(INSTRUMENT_SPOTS[1], 1.45, 0.65),
  ...INSTRUMENT_SPOTS.slice(2).map((spot) => footprint(spot, 0.6, 0.6)),
  footprint(CLAW_SPOT, 1.1, 1.05),
  footprint(SHOP_SPOT, SHOP_WIDTH, SHOP_DEPTH),
  { ...KITCHEN, left: WORKTOPS.west, south: KITCHEN.north + WORKTOPS.depth + BODY },
  { ...KITCHEN, left: KITCHEN.right - WORKTOPS.depth - BODY, south: WORKTOPS.south },
  { ...PANTRY, right: PANTRY.left + PANTRY.depth + BODY },
  around(ISLAND, ISLAND.width, ISLAND.depth),
  footprint(AIR_FRYER_SPOT, 1.6, WORKTOPS.depth),
  around(FIRE_SPOT, 1.2, 1.2),
  around(FOOSBALL_SPOT, 1.44, 0.8),
  BILLIARDS_FURNITURE,
  // Its chairs, then the table
  { ...around(TABLE_SPOT, 1.3, 4), top: 0.49 },
  { ...around(TABLE_SPOT, 0.9, 3.7), top: 0.78 },
  // The jukeboxes of the other floors are in `jukebox-spots.ts`
  footprint(JUKEBOX_SPOT, JUKEBOX.width, JUKEBOX.depth),
  around(HOUSE_MIRROR, HOUSE_MIRROR.width + 0.1, 0.42),
  isSlopOff(Date.now()) ? around(WHEEL_SPOT, 1.9, 0.9) : around(POPCORN_SPOT, 0.8, 0.7),
  around(IDEA_BOARD, 1.9, 1.7),
  around(EVENT_BOARD, 1.6, 2.3),
  around(RESOLUTION_BOARD, 3.5, 0.5),
  ...TRIPODS.map((spot) => around(spot, 0.4, 0.4)),
  around(PERCH_SPOT, 0.46, 0.46),
  ...SPEAKER_POLES.map((spot) => around(spot, 0.3, 0.3)),
  ...HYDRANTS.map((spot) => around(spot, 0.4, 0.4)),
  around(PAINT_TABLE, PAINT_TABLE.width, PAINT_TABLE.depth),
  // Nobody goes behind the counter
  {
    left: PUB.left,
    right: BAR.x + BAR.width / 2,
    north: BAR.z - BAR.depth / 2,
    south: BAR.z + BAR.depth / 2
  },
  ...PUB_TABLES.map((spot) => around(spot, 0.9, 0.9)),
  footprint(PIZZERIA_SPOT, PIZZERIA.width, PIZZERIA.depth),
  around(
    { x: DIVIDER.x, z: (DIVIDER.north + DIVIDER.south) / 2 },
    0.2,
    DIVIDER.south - DIVIDER.north
  ),
  ...POOL_FURNITURE,
  ...TICKET_GATES.map((spot) => around(spot, 1.1, 0.24)),
  ...STATION_PILLARS.map((spot) => around(spot, 0.3, 0.3)),
  ...STATION_BENCHES.map((spot) => ({ ...around(spot, 1.7, 0.6), top: 0.48 })),
  footprint(STATION_VENDING, 1.1, 0.8),
  ...(isChristmas(Date.now()) || isSlopOff(Date.now()) ? CHRISTMAS_FURNITURE : []),
  ...(isSlopOff(Date.now()) ? [SLOP_TROUGH] : [])
];

/**
 * Where someone sits, null when every couch is full. One by one on each couch, and characters look
 * towards -z: turned the other way than couches
 */
export function loungeSeat(seat: number): Spot | null {
  // ponytail: whoever comes when all seats are taken isn't shown, add couches if that happens
  const couches = TVS[tvOfSeat(seat)]?.couches ?? [];
  const index = seat % SEATS_PER_TV;
  if (index >= couches.length * SEATS_PER_COUCH) return null;
  const couch = couches[index % couches.length];
  const place = Math.floor(index / couches.length);
  const along = (place - (SEATS_PER_COUCH - 1) / 2) * SEAT_WIDTH;
  const fromWall = 0.45;
  const [cos, sin] = [Math.cos(couch.rotationY), Math.sin(couch.rotationY)];
  return {
    x: couch.x + along * cos + fromWall * sin,
    y: 0,
    z: couch.z - along * sin + fromWall * cos,
    rotationY: couch.rotationY + Math.PI
  };
}
