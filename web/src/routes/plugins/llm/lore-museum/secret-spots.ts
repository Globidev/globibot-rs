// Where the secrets of the house are, and what can be said about them without drawing anything
import { inFrontOf } from './bedrooms';
import { ARENA_Z, EXIT, fromCasino, fromRange, LANE_COUNT } from './arena';
import { HUB_SIZE, MUSEUM_Z } from './city';
import type { Spot } from './geometry';
import { CUPBOARD, DECKCHAIR_SPOTS, FLOATS, PUB_TABLES, STUDIO, TERRACE, TVS } from './house';
import { inShop, MALL_PLATFORM } from './mall';
import { PETS } from './pets';
import { FILM_GAP, spotOfPiece } from './shared-rooms';

type Point = { x: number; z: number };

export const isClose = (own: Point, { x, z }: Point, distance: number) =>
  Math.hypot(own.x - x, own.z - z) < distance;

/** Where people stand at the cupboard: the worktop is in between */
export const AT_CUPBOARD: Point = { x: CUPBOARD.x, z: CUPBOARD.z + 1.3 };

export const PIGEON_HOME = PETS.find(({ name }) => name === 'pigeon')!.home;
/** Next to the square of the pigeon */
export const TILE = { x: PIGEON_HOME.x - 1.02, z: PIGEON_HOME.z, size: 0.92 };
export const STAND_STILL_SECONDS = 30;
/** How long someone has been on it without moving */
export const stillFor = (before: number, moved: number, isOnTile: boolean, seconds: number) =>
  isOnTile && moved < 0.02 ? before + seconds : 0;

export const CLOSET = spotOfPiece('closet');
/** What the note wants counted */
export const CLOSET_CODE = [DECKCHAIR_SPOTS.length, FLOATS.length, LANE_COUNT];

export const TAPE = { x: PUB_TABLES[1].x + 0.2, y: 0.957, z: PUB_TABLES[1].z - 0.1 };
/** In front of one of the windows of the studio, between two posts */
export const BLIND = { x: 32, z: STUDIO.south - 0.12, width: 3, top: 3.36, short: 0.2 };

/** Why two, in any order. In French too */
export const asksWhy = (text: string) =>
  /\b(why|pourquoi)\b/i.test(text) && /\b(two|2|deux)\b/i.test(text);

const arena = (x: number, z: number): Point => ({ x, z: ARENA_Z + z });
/** At the end of the signs, in the wall of the building of the elevator, between two posters */
export const GARDEN_DOOR: Spot = { ...arena(13, -34), y: 0, rotationY: 0 };
/** They only count in this order, and each points to the next one. Out of the way, but not hidden */
export const SIGNS: Point[] = [
  inShop('clothes', -3.6, 5.6),
  inShop('accessories', 3.6, 5.8),
  inShop('furniture', -3.6, 5.8),
  inShop('capsules', 3.6, 5.8),
  inShop('phones', -3.6, 5.8),
  inShop('bank', -4.6, 6.6),
  { x: MALL_PLATFORM.left + 1.6, z: MALL_PLATFORM.north + 2.6 },
  // Where the train from there arrives
  { x: 26, z: 17.4 },
  // Next to the elevator
  { x: 11.7, z: -13.6 },
  { x: EXIT.x + 2.6, z: EXIT.z + 0.6 },
  arena(-26.4, -4.4),
  fromRange(-7.9, 1.6),
  fromCasino(7.9, 1.2),
  arena(16.4, -8.4)
];
/** What a sign points at when the next one is on another floor: the train, or the elevator */
const WAYS_OUT: Record<number, Point> = {
  6: { x: 0, z: MALL_PLATFORM.south },
  8: { x: 9.3, z: -13.4 }
};
export const signsWithNext = SIGNS.map((sign, i) => ({
  ...sign,
  towards: WAYS_OUT[i] ?? SIGNS[i + 1] ?? GARDEN_DOOR
}));
/** How many of them we have followed by now */
export const followSigns = (followed: number, own: Point) =>
  followed < SIGNS.length && isClose(own, SIGNS[followed], 2.5) ? followed + 1 : followed;

/** On the floor of the cinema, behind the second row */
export const FILM = { x: TVS[0].couches[8].x + 0.3, z: TVS[0].couches[8].z + 0.42 };
export const FILMS = spotOfPiece('films');
export const FILM_PLACE: Spot = {
  ...inFrontOf(FILMS, FILM_GAP.x, 0.2),
  y: FILM_GAP.y - 0.15,
  rotationY: FILMS.rotationY + Math.PI / 2
};

const TRUCK = { every: 210, z: 73, from: -45, to: 32, speed: 3 };
/** Where the truck is in the street south of the house, by the clock. Null while it's elsewhere */
export function truckAt(clock: number): Point | null {
  const x = TRUCK.from + (clock % TRUCK.every) * TRUCK.speed;
  return x < TRUCK.to ? { x, z: TRUCK.z } : null;
}
/** Close enough to the edge to look down */
export const seesStreet = ({ x, z }: Point) =>
  z > TERRACE.south - 5 && z < TERRACE.south && x > TERRACE.left && x < TERRACE.right;

export const TELESCOPE = inFrontOf(spotOfPiece('telescope'), 0, 1.3);

const HUB_SOUTH = MUSEUM_Z + HUB_SIZE / 2;
/** On the south wall of the hall of the museum, next to the way out */
export const OFFICE: Spot = { x: -4.6, y: 0, z: HUB_SOUTH, rotationY: Math.PI };
export const PLAQUE: Spot = {
  x: -HUB_SIZE / 2,
  y: 1.75,
  z: MUSEUM_Z - 4.5,
  rotationY: Math.PI / 2
};
