/**
 * The floor above the house: a hall in front of the elevator, and three wings with rooms on both
 * sides of their corridor. Everyone can claim one and decorate it, but the first two of each wing
 * are for everyone, see `shared-rooms.ts`. In meters.
 */
import { around, footprint, type Rect } from './city';
import type { Spot } from './geometry';
import type { TvPlace } from './house';
import type { Mirror } from './mirrors';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

/** Far from the other floors on the same ground, see `MUSEUM_Z` */
export const BEDROOMS_Z = 1000;
/** Inside. The door is in the middle of one of the shorter walls */
export const BEDROOM = { width: 6, depth: 7, height: 3.2 };
/** Between the corridor and a room */
export const BEDROOM_WALL = 0.2;
export const BEDROOM_DOOR = { width: 1.5, height: 2.3 };
/** From one door to the next */
export const DOOR_EVERY = BEDROOM.width + 0.2;

/** The hall in front of the elevator */
export const LANDING: Rect = {
  left: -10,
  right: 10,
  north: BEDROOMS_Z,
  south: BEDROOMS_Z + 20
};
export const CORRIDOR_WIDTH = 5;
export const LANDING_MIDDLE = (LANDING.north + LANDING.south) / 2;
/** On the other sides of the hall. `spot` is where the corridor starts, it goes towards its +z */
export const WINGS: { name: string; spot: Spot }[] = [
  { name: 'South wing', spot: { x: 0, y: 0, z: LANDING.south, rotationY: 0 } },
  {
    name: 'West wing',
    spot: { x: LANDING.left, y: 0, z: LANDING_MIDDLE, rotationY: -Math.PI / 2 }
  },
  { name: 'East wing', spot: { x: LANDING.right, y: 0, z: LANDING_MIDDLE, rotationY: Math.PI / 2 } }
];
/** Two rooms for everyone come first in each wing: they stay in place when bedrooms are added */
export const SHARED_WIDTH = 8;
/** From where a corridor starts to its first bedroom */
export const SHARED_LENGTH = SHARED_WIDTH + 0.2;

/** Same limit in the llm plugin */
export const MAX_BEDROOMS = 40;
const MIN_BEDROOMS = 12;
const FREE_BEDROOMS = 4;
/** Same limit in the llm plugin */
export const MAX_BEDROOM_NAME_CHARS = 20;

/** Same as in the llm plugin */
export type Bedroom = {
  member: DiscordMember;
  // In neon letters above the bed, empty for none
  name: string;
  // Indexes in the options of `CHOICES`. See `choiceOf` for the missing ones
  choices: number[];
  // Posts of the starboard, for each of `POSTER_KEYS`. Older versions don't send them
  pictures?: (string | null)[];
  // The oldest first. Older versions don't have one
  guestbook?: Note[];
  // The last one its owner has read, by id
  read_until?: number;
};
/** Same as in the llm plugin */
export type Note = {
  id: number;
  by: DiscordMember;
  // Can be empty with a present
  text: string;
  // By index in `PRESENTS`
  present: number | null;
  // In seconds since 1970
  at: number;
};
/** The claimed ones, by number */
export type Bedrooms = Record<number, Bedroom>;

/** How many there are: always some free ones, in pairs facing each other */
export function bedroomCount(bedrooms: Bedrooms): number {
  const taken = Object.keys(bedrooms).map(Number);
  let count = Math.max(MIN_BEDROOMS, ...taken.map((number) => number + 1));
  count += count % 2;
  while (count < MAX_BEDROOMS && count - taken.length < FREE_BEDROOMS) count += 2;
  return Math.min(count, MAX_BEDROOMS);
}

/** From a point in front of something to where that is */
export function inFrontOf(spot: Spot, x: number, z: number) {
  const [cos, sin] = [Math.cos(spot.rotationY), Math.sin(spot.rotationY)];
  return { x: spot.x + x * cos + z * sin, z: spot.z - x * sin + z * cos };
}

/** From a spot as seen from another one */
export const placedFrom = (spot: Spot, { x, y, z, rotationY }: Spot): Spot => ({
  ...inFrontOf(spot, x, z),
  y,
  rotationY: spot.rotationY + rotationY
});

/** In the wall of a corridor, seen from it: the room is towards its -z. `side` is -1 or 1 */
export const doorIn = (wing: number, side: number, along: number): Spot =>
  placedFrom(WINGS[wing].spot, {
    x: (side * CORRIDOR_WIDTH) / 2,
    y: 0,
    z: along,
    rotationY: (-side * Math.PI) / 2
  });

/** Pairs facing each other go to one wing after the other */
export function doorOf(number: number): Spot {
  const place = Math.floor(number / 2 / WINGS.length);
  const along = SHARED_LENGTH + (place + 0.5) * DOOR_EVERY;
  return doorIn(wingOf(number), sideOf(number), along);
}
const wingOf = (number: number) => Math.floor(number / 2) % WINGS.length;
/** Of its corridor, as x from where that starts */
const sideOf = (number: number): -1 | 1 => (number % 2 === 0 ? -1 : 1);

/** Whose doors are on that side of a corridor, the first ones first */
export const ownersOn = (bedrooms: Bedrooms, wing: number, side: -1 | 1): DiscordMember[] =>
  numbersOf(bedroomCount(bedrooms)).flatMap((number) =>
    bedrooms[number] && wingOf(number) === wing && sideOf(number) === side
      ? [bedrooms[number].member]
      : []
  );

/** From a spot as seen from its door */
export const inBedroom = (number: number, spot: Spot): Spot => placedFrom(doorOf(number), spot);

/** In front of a spot, from one distance to another */
function rectFrom(spot: Spot, width: number, from: number, to: number): Rect {
  const corners = [from, to].flatMap((z) =>
    [-1, 1].map((x) => inFrontOf(spot, (x * width) / 2, z))
  );
  return {
    left: Math.min(...corners.map(({ x }) => x)),
    right: Math.max(...corners.map(({ x }) => x)),
    north: Math.min(...corners.map(({ z }) => z)),
    south: Math.max(...corners.map(({ z }) => z))
  };
}
/** Behind a door, without its walls */
export const roomRect = (door: Spot, width: number) =>
  rectFrom(door, width, -BEDROOM_WALL, -BEDROOM_WALL - BEDROOM.depth);
export const bedroomRect = (number: number) => roomRect(doorOf(number), BEDROOM.width);
/** Between the corridor and a room */
export const doorway = (door: Spot) => rectFrom(door, BEDROOM_DOOR.width, 0, -BEDROOM_WALL);

/** How long the corridor of a wing is */
export function wingLength(wing: number, count: number): number {
  const pairs = Math.max(0, Math.ceil((count / 2 - wing) / WINGS.length));
  return SHARED_LENGTH + pairs * DOOR_EVERY + 2;
}
export const corridorsOf = (count: number): Rect[] =>
  WINGS.map(({ spot }, wing) => rectFrom(spot, CORRIDOR_WIDTH, 0, wingLength(wing, count)));

const numbersOf = (count: number) => Array.from({ length: count }, (_, number) => number);

const SHARED_DOORS = WINGS.flatMap((_, wing) =>
  [-1, 1].map((side) => doorIn(wing, side, SHARED_WIDTH / 2 + 0.1))
);

/** Where people walk: they overlap where one leads to the other */
export function bedroomAreas(count: number): Rect[] {
  const rooms = [
    ...SHARED_DOORS.map((door) => ({ door, width: SHARED_WIDTH })),
    ...numbersOf(count).map((number) => ({ door: doorOf(number), width: BEDROOM.width }))
  ];
  return [
    LANDING,
    ...WINGS.map(({ spot }, wing) => rectFrom(spot, CORRIDOR_WIDTH, -2, wingLength(wing, count))),
    ...rooms.flatMap(({ door, width }) => [
      roomRect(door, width),
      rectFrom(door, 2.4, 2, -BEDROOM_WALL - 2)
    ])
  ];
}

/** The number of the room someone is in, its doorway included */
export function bedroomAt({ x, z }: { x: number; z: number }, count: number): number | null {
  const number = numbersOf(count).find((number) => {
    const { left, right, north, south } = rectFrom(
      doorOf(number),
      BEDROOM.width,
      0,
      -BEDROOM_WALL - BEDROOM.depth
    );
    return x > left && x < right && z > north && z < south;
  });
  return number ?? null;
}

export type Option = { name: string; color?: number; emoji?: string };
const NOTHING: Option = { name: 'Nothing', emoji: '∅' };

/** What goes against a wall: see `bedroom-furniture.ts` for what they look like */
const THINGS: Option[] = [
  NOTHING,
  { name: 'Gaming rig', emoji: '🖥️' },
  { name: 'Arcade cabinet', emoji: '🕹️' },
  { name: 'Bookshelf', emoji: '📚' },
  { name: 'TV and console', emoji: '📺' },
  { name: 'Aquarium', emoji: '🐠' },
  { name: 'Guitar and amp', emoji: '🎸' },
  { name: 'Piano', emoji: '🎹' },
  { name: 'Plant', emoji: '🪴' },
  { name: 'Beanbag', emoji: '🫘' },
  { name: 'Popcorn machine', emoji: '🍿' },
  { name: 'Mini fridge', emoji: '🧃' },
  { name: 'Telescope', emoji: '🔭' },
  { name: 'Sleeping cat', emoji: '🐈' },
  { name: 'Mirror', emoji: '🪞' },
  // From the mall, like the last floor and the last beds: see `GOODS`
  { name: 'Kotatsu', emoji: '🍊' },
  { name: 'Zen garden', emoji: '🪨' },
  { name: 'Vending machine', emoji: '🥤' },
  { name: 'Samurai armor', emoji: '👹' },
  // Free again
  { name: 'Vanity table', emoji: '💄' },
  { name: 'Velvet armchair', emoji: '🪑' },
  { name: 'Clothing rack', emoji: '👗' },
  { name: 'Plant wall', emoji: '🌿' },
  // From the mall
  { name: 'Dollhouse', emoji: '🏡' }
];
const POSTERS: Option[] = [
  NOTHING,
  { name: 'The Large Doner', emoji: '🥙' },
  { name: 'The Globinator', emoji: '🤖' },
  { name: 'Lore of the Rings', emoji: '📓' },
  { name: 'Sleepless on the Couch', emoji: '🛋️' },
  { name: 'Attack of the Tomatoes', emoji: '🍅' },
  { name: 'Duck Hard', emoji: '🦆' },
  { name: 'Your own portrait', emoji: '🖼️' },
  { name: 'From the starboard', emoji: '⭐' }
];
const STARBOARD_POSTER = POSTERS.length - 1;

/** Everything is sent as indexes: add new choices and options at the end */
export const CHOICES = [
  {
    key: 'walls',
    name: 'Walls',
    usual: 0,
    options: [
      { name: 'Night blue', color: 0x33466b },
      { name: 'Plum', color: 0x5a3560 },
      { name: 'Forest', color: 0x35574a },
      { name: 'Charcoal', color: 0x33343b },
      { name: 'Terracotta', color: 0xa65a3e },
      { name: 'Rose', color: 0xb87c8a },
      { name: 'Sky', color: 0x6f98b8 },
      { name: 'Cream', color: 0xd8c8ab },
      { name: 'Sage', color: 0x93a78a },
      { name: 'Lilac', color: 0xb3a2cf },
      { name: 'Blush', color: 0xe0b8b0 },
      { name: 'Butter', color: 0xe8d594 }
    ]
  },
  {
    key: 'floor',
    name: 'Floor',
    usual: 0,
    options: [
      { name: 'Oak', color: 0x8f6643 },
      { name: 'Walnut', color: 0x573a28 },
      { name: 'Grey carpet', color: 0x6b6f78 },
      { name: 'Checkers', emoji: '🏁' },
      { name: 'Tatami floor', emoji: '🎍' },
      { name: 'Cream carpet', color: 0xd9cdb8 },
      { name: 'Rose carpet', color: 0xc08f94 }
    ]
  },
  {
    key: 'light',
    name: 'Light',
    usual: 0,
    options: [
      { name: 'Warm', color: 0xffa860 },
      { name: 'White', color: 0xffeedd },
      { name: 'Pink', color: 0xff4fa8 },
      { name: 'Purple', color: 0x9360ff },
      { name: 'Blue', color: 0x3f83ff },
      { name: 'Turquoise', color: 0x2fe0cf },
      { name: 'Green', color: 0x55e066 },
      { name: 'Red', color: 0xff4034 }
    ]
  },
  {
    key: 'bed',
    name: 'Bed',
    usual: 0,
    options: [
      { name: 'Double bed', emoji: '🛏️' },
      { name: 'Bunk bed', emoji: '🪜' },
      { name: 'Race car', emoji: '🏎️' },
      { name: 'Four-poster', emoji: '👑' },
      { name: 'Mattress on the floor', emoji: '😴' },
      { name: 'Futon', emoji: '🎎' },
      { name: 'Capsule bed', emoji: '🚀' },
      { name: 'Canopy bed', emoji: '✨' }
    ]
  },
  {
    key: 'fabric',
    name: 'Blanket and rug',
    usual: 0,
    options: [
      { name: 'Red', color: 0xb3262f },
      { name: 'Orange', color: 0xd9772b },
      { name: 'Yellow', color: 0xe0b23c },
      { name: 'Green', color: 0x3f8a55 },
      { name: 'Blue', color: 0x3463b8 },
      { name: 'Purple', color: 0x7443b0 },
      { name: 'Pink', color: 0xd96a9f },
      { name: 'White', color: 0xe6e2da },
      { name: 'Sage', color: 0x9db08c },
      { name: 'Lilac', color: 0xb9a3da },
      { name: 'Blush', color: 0xebb9b6 },
      { name: 'Butter', color: 0xf0d88a }
    ]
  },
  {
    key: 'rug',
    name: 'Rug',
    usual: 1,
    options: [
      NOTHING,
      { name: 'Round', emoji: '⚪' },
      { name: 'Rectangle', emoji: '⬜' },
      { name: 'Stripes', emoji: '🦓' },
      { name: 'Fluffy', emoji: '🐑' }
    ]
  },
  { key: 'window', name: 'By the window', usual: 1, options: THINGS },
  { key: 'middle', name: 'Facing the bed', usual: 3, options: THINGS },
  { key: 'entrance', name: 'Right of the door', usual: 8, options: THINGS },
  { key: 'bedside', name: 'Left of the door', usual: 0, options: THINGS },
  { key: 'posterLeft', name: 'Poster left of the window', usual: 1, options: POSTERS },
  { key: 'posterRight', name: 'Poster right of the window', usual: 0, options: POSTERS },
  { key: 'posterDoor', name: 'Poster next to the door', usual: 0, options: POSTERS },
  {
    key: 'statue',
    name: 'Statue',
    usual: 0,
    options: [
      NOTHING,
      ...['🏆', '🦆', '🐙', '🦖', '🗿', '👑', '🎮', '🍕', '💀', '🦄', '👽', '🍌', '🥙', '❤️'].map(
        (emoji) => ({ name: emoji, emoji })
      )
    ]
  }
] as const satisfies { key: string; name: string; usual: number; options: Option[] }[];
export type ChoiceKey = (typeof CHOICES)[number]['key'];

/** The index of what's chosen, also when it was chosen before there was a choice */
export function choiceOf({ choices }: Pick<Bedroom, 'choices'>, key: ChoiceKey): number {
  const index = CHOICES.findIndex((choice) => choice.key === key);
  const { usual, options } = CHOICES[index];
  const chosen = choices[index] ?? usual;
  return chosen < options.length ? chosen : usual;
}

export function optionOf(bedroom: Pick<Bedroom, 'choices'>, key: ChoiceKey): Option {
  return CHOICES.find((choice) => choice.key === key)!.options[choiceOf(bedroom, key)];
}

/** In the order of `pictures` */
export const POSTER_KEYS = ['posterLeft', 'posterRight', 'posterDoor'] as const;
export const isFromStarboard = (
  bedroom: Pick<Bedroom, 'choices'>,
  key: (typeof POSTER_KEYS)[number]
) => choiceOf(bedroom, key) === STARBOARD_POSTER;

const HALF_WIDTH = BEDROOM.width / 2;
/** As seen from the door, with their back against a wall. The bed's is its headboard */
export const BED_SPOT: Spot = { x: -HALF_WIDTH, y: 0, z: -5.1, rotationY: Math.PI / 2 };
export const BED = { width: 1.7, length: 2.2 };
// From the ground to the top of the mattress, by what's picked for `bed`
export const MATTRESS_HEIGHTS = [0.55, 0.55, 0.62, 0.62, 0.24, 0.32, 0.62, 0.62];

export const mattressOf = (bedroom: Bedroom) =>
  MATTRESS_HEIGHTS[choiceOf(bedroom, 'bed')] ?? MATTRESS_HEIGHTS[0];

/** How someone lies in a bed: where their feet are, what they lie on, and where they'd look to */
export type BedPlace = { x: number; y: number; z: number; yaw: number };

/** Both sides of the bed */
export function bedPlaces(number: number, bedroom: Bedroom): BedPlace[] {
  const { x, z, rotationY } = inBedroom(number, BED_SPOT);
  const [cos, sin] = [Math.cos(rotationY), Math.sin(rotationY)];
  const y = mattressOf(bedroom) + 0.05;
  return [-0.38, 0.38].map((side) => ({
    x: x + side * cos + FEET * sin,
    y,
    z: z - side * sin + FEET * cos,
    yaw: rotationY + Math.PI
  }));
}
// From the headboard
const FEET = 2;

/** Close enough to lie down */
export function isNearBed(number: number, { x, z }: { x: number; z: number }): boolean {
  const { left, right, north, south } = footprint(
    inBedroom(number, BED_SPOT),
    BED.width,
    BED.length
  );
  const [dx, dz] = [Math.max(left - x, x - right, 0), Math.max(north - z, z - south, 0)];
  return Math.hypot(dx, dz) < 0.9;
}

export const THING_SPOTS = {
  window: { x: HALF_WIDTH, y: 0, z: -5.8, rotationY: -Math.PI / 2 },
  middle: { x: HALF_WIDTH, y: 0, z: -3.6, rotationY: -Math.PI / 2 },
  entrance: { x: HALF_WIDTH, y: 0, z: -1.5, rotationY: -Math.PI / 2 },
  bedside: { x: -HALF_WIDTH, y: 0, z: -2, rotationY: Math.PI / 2 }
} satisfies Partial<Record<ChoiceKey, Spot>>;
export type ThingKey = keyof typeof THING_SPOTS;
/** Where a thing stands, if there's one with this name */
export const spotsOf = (bedroom: Pick<Bedroom, 'choices'>, name: string): Spot[] =>
  (Object.keys(THING_SPOTS) as ThingKey[])
    .filter((key) => optionOf(bedroom, key).name === name)
    .map((key) => THING_SPOTS[key]);

/** The screen of what's called "TV and console", and the poufs in front, from where it stands */
export const BEDROOM_TV = {
  screen: { x: 0, y: 1.02, z: 0.207, width: 1.28, height: 0.72 },
  poufs: [-0.33, 0.33, -0.99, 0.99].map((x) => ({ x, z: 1.8 }))
};
/** Where people sit at what's called "Kotatsu", from where it stands */
export const KOTATSU_CUSHIONS = [-0.33, 0.33].map((x) => ({ x, z: 1.06 }));
/** Same at what's called "Vanity table", in front of its mirror, and "Velvet armchair" */
export const VANITY_STOOL = { x: 0, z: 0.92, height: 0.46 };
export const ARMCHAIR_SEAT = { x: -0.12, z: 0.46, height: 0.43 };
const TV_REACH = 1.5;

/** The one people watch, when there's one: the others are only for show */
export const tvSpot = (bedroom: Pick<Bedroom, 'choices'>): Spot | undefined =>
  spotsOf(bedroom, 'TV and console')[0];

export function bedroomTv(number: number, bedroom: Bedroom | undefined): TvPlace | null {
  const spot = bedroom && tvSpot(bedroom);
  if (!spot) return null;
  const stand = inBedroom(number, spot);
  const { x, y, z, width, height } = BEDROOM_TV.screen;
  return { ...inFrontOf(stand, x, z), y, rotationY: stand.rotationY, width, height };
}

/** Close enough to its poufs to watch it */
export function isAtBedroomTv(
  number: number,
  bedroom: Bedroom | undefined,
  { x, z }: { x: number; z: number }
): boolean {
  const spot = bedroom && tvSpot(bedroom);
  if (!spot) return false;
  const poufs = inFrontOf(inBedroom(number, spot), 0, BEDROOM_TV.poufs[0].z);
  return Math.hypot(poufs.x - x, poufs.z - z) < TV_REACH;
}

/** Of what's called "Mirror", from where it stands */
export const BEDROOM_MIRROR = { x: 0, y: 1.1, z: 0.09, rotationY: 0, width: 0.9, height: 1.9 };
export const bedroomMirrors = (bedrooms: Bedrooms): Mirror[] =>
  Object.entries(bedrooms).flatMap(([number, bedroom]) =>
    spotsOf(bedroom, 'Mirror').map((spot) => ({
      ...BEDROOM_MIRROR,
      ...placedFrom(inBedroom(Number(number), spot), BEDROOM_MIRROR)
    }))
  );

/** Against the wall of the door, seen from it */
export const GUESTBOOK_SPOT: Spot = { x: -1.75, y: 0, z: -BEDROOM_WALL, rotationY: Math.PI };
/** In the corridor, next to the door */
export const DOORBELL_SPOT: Spot = { x: -1.05, y: 1.3, z: 0, rotationY: 0 };
const IN_FRONT_OF_DOOR: Spot = { x: -0.4, y: 0, z: 0.9, rotationY: 0 };
const isWithin = (spot: Spot, distance: number, { x, z }: { x: number; z: number }) =>
  Math.hypot(spot.x - x, spot.z - z) < distance;

export const isAtGuestbook = (number: number, position: { x: number; z: number }): boolean =>
  isWithin(inBedroom(number, { ...GUESTBOOK_SPOT, z: -0.6 }), 1.1, position);

/** The claimed room whose doorbell we could press from the corridor */
export function ringableDoor(position: { x: number; z: number }, bedrooms: Bedrooms) {
  const number = Object.entries(bedrooms).find(
    ([number, { guestbook }]) =>
      guestbook && isWithin(inBedroom(Number(number), IN_FRONT_OF_DOOR), 1.5, position)
  )?.[0];
  return number === undefined ? null : Number(number);
}

export const STATUE_SPOT: Spot = { x: 0.6, y: 0, z: -6.6, rotationY: 0 };

/** What people bump into, none of it in a free room */
export const bedroomFurniture = (number: number, bedroom: Bedroom): Rect[] => [
  { ...footprint(inBedroom(number, BED_SPOT), BED.width, BED.length), top: mattressOf(bedroom) },
  ...Object.entries(THING_SPOTS)
    .filter(([key]) => choiceOf(bedroom, key as ChoiceKey) !== 0)
    .map(([, spot]) => footprint(inBedroom(number, spot), 1.5, 0.8)),
  ...(choiceOf(bedroom, 'statue') === 0 ? [] : [around(inBedroom(number, STATUE_SPOT), 0.5, 0.5)]),
  ...(bedroom.guestbook ? [footprint(inBedroom(number, GUESTBOOK_SPOT), 1.3, 0.4)] : [])
];
