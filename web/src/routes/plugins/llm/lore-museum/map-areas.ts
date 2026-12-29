// What the big map (`CityMap.svelte`) is made of: the areas of the ground floor, with their colors and
// pictures, and every place that can be searched
import arena from '$lib/assets/map/arena.webp';
import bedrooms from '$lib/assets/map/bedrooms.webp';
import cinema from '$lib/assets/map/cinema.webp';
import dining from '$lib/assets/map/dining.webp';
import door from '$lib/assets/map/door.webp';
import games from '$lib/assets/map/games.webp';
import kitchen from '$lib/assets/map/kitchen.webp';
import lounge from '$lib/assets/map/lounge.webp';
import mall from '$lib/assets/map/mall.webp';
import museum from '$lib/assets/map/museum.webp';
import music from '$lib/assets/map/music.webp';
import outside from '$lib/assets/map/outside.webp';
import pub from '$lib/assets/map/pub.webp';
import station from '$lib/assets/map/station.webp';
import studio from '$lib/assets/map/studio.webp';
import { ARENA_ZONES } from './arena';
import type { Rect } from './city';
import { FLOOR_NAMES, OPEN_FLOORS, type Floor } from './floors';
import {
  DIVIDER,
  HOUSE,
  HOUSE_ZONES,
  KITCHEN,
  KITCHEN_DOOR,
  MUSIC_DOOR,
  MUSIC_ROOM,
  PUB,
  PUB_DOOR,
  STATION,
  STATION_GATE,
  STUDIO,
  TERRACE,
  TERRACE_DOOR,
  type HouseZone
} from './house';
import { MALL_ZONES } from './mall';
import type { Destination } from './scene';
import { SHARED_ZONES } from './shared-rooms';

export type HouseArea = {
  name: string;
  rect: Rect;
  /** Towards the area it's next to, drawn without a wall */
  opening?: Rect;
  /** When someone is there, or we point at it */
  color: string;
  faded: string;
  icon: string;
  /** In pixels */
  iconSize: number;
};

export const FLOOR_ICONS: Record<Floor, string> = {
  house: door,
  bedrooms,
  museum,
  arena,
  mall,
  laser: arena
};

/** Between the cinema or the lounge, and the dining table */
const EAST_OF_CINEMA = -DIVIDER.x;
const SOUTH_OF_CINEMA = -1.5;

// The openings are over the areas before them
export const HOUSE_AREAS_ON_MAP: HouseArea[] = [
  {
    name: 'Outside',
    rect: TERRACE,
    color: '#3A3F55',
    faded: '#45465B',
    icon: outside,
    iconSize: 60
  },
  {
    name: 'Games',
    rect: { ...HOUSE, right: DIVIDER.x },
    color: '#4B3FB0',
    faded: '#4C4682',
    icon: games,
    iconSize: 104
  },
  {
    name: 'Cinema',
    rect: { left: DIVIDER.x, right: EAST_OF_CINEMA, north: HOUSE.north, south: SOUTH_OF_CINEMA },
    color: '#4C1D95',
    faded: '#4D3876',
    icon: cinema,
    iconSize: 78
  },
  {
    name: 'Lounge',
    rect: { left: DIVIDER.x, right: EAST_OF_CINEMA, north: SOUTH_OF_CINEMA, south: HOUSE.south },
    opening: { ...TERRACE_DOOR, north: HOUSE.south - 1, south: HOUSE.south + 1 },
    color: '#35906A',
    faded: '#436864',
    icon: lounge,
    iconSize: 78
  },
  {
    name: 'Dining',
    rect: { ...HOUSE, left: EAST_OF_CINEMA },
    color: '#A9742F',
    faded: '#745C4B',
    icon: dining,
    iconSize: 104
  },
  {
    name: 'Music',
    rect: MUSIC_ROOM,
    opening: { ...MUSIC_DOOR, left: HOUSE.left - 1, right: HOUSE.left + 1 },
    color: '#B8407A',
    faded: '#7A466B',
    icon: music,
    iconSize: 70
  },
  {
    name: 'Kitchen',
    rect: KITCHEN,
    opening: { ...KITCHEN_DOOR, left: KITCHEN.left - 1, right: KITCHEN.left + 1 },
    color: '#A83A32',
    faded: '#73444D',
    icon: kitchen,
    iconSize: 84
  },
  {
    name: 'Studio',
    rect: STUDIO,
    color: '#3286A9',
    faded: '#42647F',
    icon: studio,
    iconSize: 90
  },
  {
    name: 'Station',
    rect: STATION,
    opening: { ...STATION_GATE, left: STATION.left - 1, right: STATION.left + 1 },
    color: '#2A6091',
    faded: '#3E5475',
    icon: station,
    iconSize: 58
  },
  {
    name: 'Pub',
    rect: PUB,
    opening: { ...PUB_DOOR, left: PUB.right - 1, right: PUB.right + 1 },
    color: '#7A4A2A',
    faded: '#604B49',
    icon: pub,
    iconSize: 46
  }
];

/** Its west and north walls are its own: next to another area, a point is only in one */
export const isInArea = ({ rect }: HouseArea, { x, z }: { x: number; z: number }) =>
  x >= rect.left && x < rect.right && z >= rect.north && z < rect.south;

export const zonesOf = (area: HouseArea): HouseZone[] =>
  HOUSE_ZONES.filter((zone) => isInArea(area, zone));

/** All of the ground floor */
export const MAP_BOUNDS: Rect = {
  left: MUSIC_ROOM.left,
  right: STUDIO.right,
  north: HOUSE.north,
  south: TERRACE.south
};

export type Place = { name: string; floor: Floor; icon: string; to: Destination };

const placesOf = (floor: Floor, zones: HouseZone[]): Place[] =>
  zones.map((zone) => ({ name: zone.name, floor, icon: FLOOR_ICONS[floor], to: { zone } }));

/** What the search finds, along with people */
export const PLACES: Place[] = [
  ...OPEN_FLOORS.map((floor) => ({
    name: FLOOR_NAMES[floor],
    floor,
    icon: FLOOR_ICONS[floor],
    to: { floor }
  })),
  ...HOUSE_AREAS_ON_MAP.flatMap((area) =>
    zonesOf(area).map((zone) => ({
      name: zone.name,
      floor: 'house' as const,
      icon: area.icon,
      to: { zone }
    }))
  ),
  ...placesOf('bedrooms', SHARED_ZONES),
  ...placesOf('arena', ARENA_ZONES),
  ...placesOf('mall', MALL_ZONES)
];

/** Without its accents nor capitals, to search in it */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
