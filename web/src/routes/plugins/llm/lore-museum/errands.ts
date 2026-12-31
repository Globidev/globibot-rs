// The chores of the house that are done on foot: the dog to walk, a doner to bring, something lost
// to put back, sheets to wash (`laundry.ts`) for a bed. What's left to do, where, and for how long. The page of who does one says when it's
// done, the llm plugin only knows that it's theirs
import { BED_SPOT, bedroomRect, doorOf, inBedroom, inFrontOf, isNearBed } from './bedrooms';
import type { Chore } from './chores';
import { HOUSE_ZONES, HYDRANTS } from './house';
import { SHARED_ROOMS, sharedDoorOf, spotOfPiece } from './shared-rooms';

type Point = { x: number; z: number };
export type Place = Point & { y?: number };
export type ErrandKind = 'walk' | 'doner' | 'lost' | 'bed';
/** The llm plugin waits a bit longer */
const SECONDS: Record<ErrandKind, number> = {
  walk: 180,
  doner: 45,
  lost: 240,
  bed: 240
};
/** The plugin doesn't believe who is faster than about that */
const LEAST_MS: Record<ErrandKind, number> = {
  walk: 6500,
  doner: 3000,
  lost: 3000,
  bed: 3000
};
export const isErrand = (chore: Chore | null): chore is Extract<Chore, { kind: ErrandKind }> =>
  chore !== null && chore.kind in SECONDS;

type LostItem = { name: string; emoji: string; home: (typeof HOUSE_ZONES)[number]['name'] };
/** By index in the llm plugin, which has as many. `home` is one of `HOUSE_ZONES` */
export const LOST_ITEMS: LostItem[] = [
  { name: 'remote control', emoji: '📺', home: 'Cinema' },
  { name: 'whisk', emoji: '🥄', home: 'Kitchen' },
  { name: 'microphone', emoji: '🎤', home: 'Karaoke' },
  { name: 'golden dart', emoji: '🎯', home: 'Darts' },
  { name: '8-ball', emoji: '🎱', home: 'Billiards' },
  { name: 'bottle of chilli sauce', emoji: '🌶️', home: 'Doner' },
  { name: 'paintbrush', emoji: '🖌️', home: 'Whiteboard' }
];
export const homeOf = (item: number) =>
  HOUSE_ZONES.find(({ name }) => name === LOST_ITEMS[item].home)!;
/** Same. `area` is all that's said about where it is */
export const LOST_PLACES: (Point & { area: string })[] = [
  { x: 17.8, z: 43.6, area: 'on the terrace' },
  { x: -18.4, z: 16.4, area: 'on the terrace' },
  { x: -20.9, z: 19.2, area: 'in the pub' },
  { x: 37.4, z: 16.6, area: 'at the train station' },
  { x: 8.6, z: 1018, area: 'in the hall upstairs' },
  { x: -8.6, z: 1001.6, area: 'in the hall upstairs' },
  { x: 4.6, z: -1004.2, area: 'in the Museum of Lore' },
  { x: 12.4, z: -2508, area: 'in the Arena' },
  { x: -14, z: -2482, area: 'in the Arena' },
  { x: 38.4, z: 13.6, area: 'in the studio' }
];

/** In front of the washing machines, and the door of their room */
export const WASHERS: Point = inFrontOf(spotOfPiece('washers'), 0, 1.25);
const LAUNDRY_DOOR: Point = sharedDoorOf(SHARED_ROOMS.find(({ name }) => name === 'Laundry room')!);
const isAtWashers = (own: Point) => distance(own, WASHERS) < 1.7;
/** Next to that bed, not behind its wall */
function isAtBed(number: number, own: Point) {
  const { left, right, north, south } = bedroomRect(number);
  const isInside = own.x > left && own.x < right && own.z > north && own.z < south;
  return isInside && isNearBed(number, own);
}

export type Sheets = 'dirty' | 'clean' | 'pink';
export type Customer = Point & { id: number | null; name: string };
type World = {
  own: Point;
  dog: Point;
  /** The others on the ground floor, then who lives there, without an id */
  people: Customer[];
  lostItem: number | null;
};
const FAR = 8;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const pickFrom = <T>(options: T[], random: () => number): T | undefined =>
  options[Math.floor(random() * options.length)];

/** Who gets the doner: someone, not too close. Null for who lives there */
export const pickCustomer = (own: Point, people: Customer[], random = Math.random): number | null =>
  pickFrom(
    people.filter((person) => person.id !== null && distance(person, own) > FAR),
    random
  )?.id ?? null;

export type ErrandNow = {
  text: string;
  secondsLeft: number;
  goals: Place[];
  /** `gone` is for who left before their doner came */
  result: 'done' | 'late' | 'gone' | null;
  /** How many hydrants the dog has been to, to notice each */
  visited: number;
  /** What we carry, for a bed */
  sheets: Sheets | null;
  /** They can go in the machine here */
  isAtWasher: boolean;
};

export function createErrand(chore: Extract<Chore, { kind: ErrandKind }>, startedAt: number) {
  const until = startedAt + SECONDS[chore.kind] * 1000;
  const visited = new Set<number>();
  // Who lives there and wants the doner
  let resident: string | null = null;
  let sheets: Sheets | null = chore.kind === 'bed' ? 'dirty' : null;

  function look({ own, dog, people, lostItem }: World, random: () => number) {
    if (chore.kind === 'walk') {
      HYDRANTS.forEach((hydrant, i) => {
        if (distance(hydrant, dog) < 2.2) visited.add(i);
      });
      const goals = HYDRANTS.filter((_, i) => !visited.has(i)).map((at) => ({ ...at, y: 1.5 }));
      const text = `🐕 Take him past the hydrants of the terrace (${visited.size} of ${HYDRANTS.length})`;
      return { text, goals, isDone: goals.length === 0 };
    }
    if (chore.kind === 'bed') {
      if (sheets === 'dirty') {
        const text = '🧺 Wash the sheets in the laundry room, upstairs';
        const goals = [WASHERS, LAUNDRY_DOOR].map((at) => ({ x: at.x, z: at.z, y: 2.1 }));
        return { text, goals, isDone: false };
      }
      const text =
        sheets === 'pink'
          ? '🩷 They are pink now. Bring them back anyway'
          : '🛏️ Bring the clean sheets back to the bed';
      const bed = inFrontOf(inBedroom(chore.number, BED_SPOT), 0, 1.2);
      const goals = [bed, doorOf(chore.number)].map((at) => ({ x: at.x, z: at.z, y: 2.1 }));
      return { text, goals, isDone: isAtBed(chore.number, own) };
    }
    if (chore.kind === 'lost') {
      if (lostItem === null) return null;
      const { emoji, name, home } = LOST_ITEMS[lostItem];
      const place = homeOf(lostItem);
      const text = `${emoji} The ${name} belongs here: ${home}`;
      return { text, goals: [{ ...place, y: 2.2 }], isDone: distance(own, place) < 2.2 };
    }
    if (chore.to === null) {
      const residents = people.filter(({ id }) => id === null);
      const far = residents.filter((person) => distance(person, own) > FAR);
      // The butler may leave with the elevator: someone else gets it then
      if (!residents.some(({ name }) => name === resident)) {
        resident = pickFrom(far.length > 0 ? far : residents, random)?.name ?? null;
      }
    }
    const customer = people.find(({ id, name }) =>
      chore.to === null ? id === null && name === resident : id === chore.to
    );
    if (!customer) return null;
    const { x, z, name } = customer;
    return {
      text: `🥙 For ${name}, before it's cold`,
      goals: [{ x, z, y: 2.6 }],
      isDone: distance(own, customer) < 2.2
    };
  }

  return {
    chore,
    /** The machine is done with them */
    wash(arePink: boolean) {
      sheets = arePink ? 'pink' : 'clean';
    },
    update(now: number, world: World, random = Math.random): ErrandNow {
      const seen = look(world, random);
      const secondsLeft = Math.max(Math.ceil((until - now) / 1000), 0);
      const isDone = seen?.isDone && now - startedAt >= LEAST_MS[chore.kind];
      const result = !seen ? 'gone' : isDone ? 'done' : secondsLeft === 0 ? 'late' : null;
      const { text = '', goals = [] } = seen ?? {};
      const isAtWasher = sheets === 'dirty' && result === null && isAtWashers(world.own);
      return { text, goals, secondsLeft, result, visited: visited.size, sheets, isAtWasher };
    }
  };
}

export const failLine = (kind: ErrandKind, result: 'late' | 'gone') =>
  ({
    walk: '🐕 He has had enough, and went home. Maybe later',
    doner:
      result === 'late'
        ? "🥙 It's cold. The pigeon got it"
        : '🥙 They left. The pigeon got their doner',
    bed: '🧺 Too late: the butler took the sheets back, and sighed',
    lost: '🔎 It slipped out of your pocket, and is back where you found it'
  })[kind];
export type Errand = ReturnType<typeof createErrand>;
