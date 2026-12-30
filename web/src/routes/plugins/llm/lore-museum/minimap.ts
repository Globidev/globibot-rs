// Who is where in the house, for the phone: what its map draws of each floor, and the names of the
// places people are at. `CityMap.svelte` is the big map, of the same rooms
import {
  ALLEY,
  ARENA_FURNITURE,
  ARENA_ZONES,
  CASINO,
  CASINO_HALL,
  CIRCUIT,
  GROUNDS,
  LANES,
  RANGE,
  RINGSIDE_MAT,
  UNIT,
  LASER_DOOR,
  UNIT_DOOR
} from './arena';
import {
  bedroomAt,
  bedroomCount,
  bedroomRect,
  corridorsOf,
  LANDING,
  roomRect,
  SHARED_WIDTH,
  type Bedrooms
} from './bedrooms';
import type { City, Rect } from './city';
import { HALF_WIDTH, TRACK } from './circuit';
import { CABINS, FLOOR_NAMES, floorAt, rideAt, type Floor } from './floors';
import { LASER_AREAS, LASER_Z, PIECES, type Kind } from './laser-hall';
import type { Door } from './furniture';
import { HOUSE_AREAS, HOUSE_FURNITURE, HOUSE_ZONES, POOLS } from './house';
import { MALL_FURNITURE, MALL_PLATFORM, MALL_ZONES, shopRect, STREET } from './mall';
import type { Destination } from './scene';
import { SHARED_ROOMS, sharedDoorOf } from './shared-rooms';
import { COUNTERS } from './shop';
import { TRAIN_STOPS, trainRideAt } from './train';

type Point = { x: number; z: number };
/** What depends on who has a room. `city` is the one of these doors */
export type Rooms = { doors: Door[]; city: City; bedrooms: Bedrooms };

/** `at` is where its middle is, for what's turned */
type Shape = { rect: Rect; color: string; at?: Point & { rotationY: number } };
type Label = Point & { name: string };
export type Plan = {
  shapes: Shape[];
  /** The circuit, a line through these points */
  track: { points: string; width: number } | null;
  labels: Label[];
  /** They would be over each other on a smaller map */
  minZoomOfLabels: number;
};

const WOOD = '#6f4a2f';
const BLOCK = 'rgb(0 0 0 / 0.35)';
const all = (rects: Rect[], color: string): Shape[] => rects.map((rect) => ({ rect, color }));
const middle = ({ left, right, north, south }: Rect): Point => ({
  x: (left + right) / 2,
  z: (north + south) / 2
});
const isIn = ({ left, right, north, south }: Rect, { x, z }: Point) =>
  x > left && x < right && z > north && z < south;
/** Of something turned, from the middle of its front */
const behind = ({ width, depth }: { width: number; depth: number }): Rect => ({
  left: -width / 2,
  right: width / 2,
  north: -depth,
  south: 0
});
// What's upstairs is seen through
const LASER_COLORS: [Kind, string][] = [
  ['wall', '#8b5cf6'],
  ['crate', '#4c3d9e'],
  ['slab', '#38bdf855'],
  ['ramp', '#34d39988'],
  ['base', '#facc15']
];
const sharedRects = SHARED_ROOMS.map((room) => ({
  name: room.name,
  rect: roomRect(sharedDoorOf(room), SHARED_WIDTH)
}));

export function planOf(floor: Floor, { doors, city, bedrooms }: Rooms): Plan {
  if (floor === 'house') {
    return {
      shapes: [...all(HOUSE_AREAS, WOOD), ...all(HOUSE_FURNITURE, BLOCK), ...all(POOLS, '#2bb8d6')],
      track: null,
      labels: HOUSE_ZONES,
      minZoomOfLabels: 5
    };
  }
  if (floor === 'arena') {
    return {
      shapes: [
        { rect: GROUNDS, color: '#2b3047' },
        { rect: { ...ALLEY, left: LANES.left }, color: '#3b2370' },
        { rect: RINGSIDE_MAT, color: '#5c2329' },
        ...all(ARENA_FURNITURE, BLOCK),
        { rect: behind(UNIT), color: '#0e5a6b', at: RANGE },
        { rect: behind(UNIT_DOOR), color: '#4c2f9e', at: LASER_DOOR },
        { rect: behind(CASINO_HALL), color: '#6b4a12', at: CASINO }
      ],
      track: {
        points: TRACK.map(({ x, z }) => `${CIRCUIT.x + x},${CIRCUIT.z + z}`).join(' '),
        width: 2 * HALF_WIDTH
      },
      labels: ARENA_ZONES,
      minZoomOfLabels: 0
    };
  }
  if (floor === 'laser') {
    return {
      shapes: [
        ...all(LASER_AREAS, '#1c1740'),
        ...LASER_COLORS.flatMap(([kind, color]) =>
          all(
            PIECES.filter((piece) => piece.kind === kind).map((piece) => ({
              ...piece,
              north: LASER_Z + piece.north,
              south: LASER_Z + piece.south
            })),
            color
          )
        )
      ],
      track: null,
      labels: [],
      minZoomOfLabels: 0
    };
  }
  if (floor === 'mall') {
    return {
      shapes: [
        { rect: MALL_PLATFORM, color: '#6b7280' },
        { rect: STREET, color: '#8a7a62' },
        ...all(COUNTERS.map(shopRect), WOOD),
        ...all(MALL_FURNITURE, BLOCK)
      ],
      track: null,
      labels: MALL_ZONES,
      minZoomOfLabels: 3
    };
  }
  if (floor === 'bedrooms') {
    const count = bedroomCount(bedrooms);
    const numbers = Array.from({ length: count }, (_, number) => number);
    return {
      shapes: [
        ...all([LANDING, ...corridorsOf(count)], WOOD),
        ...sharedRects.map(({ rect }) => ({ rect, color: '#8a6a35' })),
        ...numbers.map((number) => ({
          rect: bedroomRect(number),
          color: bedrooms[number] ? '#7a3a50' : '#2b3144'
        }))
      ],
      track: null,
      labels: [
        ...sharedRects.map(({ name, rect }) => ({ name, ...middle(rect) })),
        ...numbers.flatMap((number) => {
          const name = bedrooms[number]?.member.username;
          return name ? [{ name, ...middle(bedroomRect(number)) }] : [];
        })
      ],
      minZoomOfLabels: 5
    };
  }
  return {
    shapes: [...all(city.streets, '#a8916a'), ...all(city.rooms, '#7a3a50')],
    track: null,
    labels: doors.map(({ member }, i) => ({ name: member.username, ...middle(city.rooms[i]) })),
    minZoomOfLabels: 3
  };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const doorAt = (at: Point, { doors, city }: Rooms): Door | undefined =>
  doors[city.rooms.findIndex((room) => isIn(room, at))];

/** The closest one, unless it's further than `reach`, in meters */
function zoneAt(at: Point, zones: Label[], reach: number): string | undefined {
  const closest = zones.reduce((a, b) => (distance(at, a) < distance(at, b) ? a : b));
  return distance(at, closest) < reach ? closest.name : undefined;
}

function areaName(floor: Floor, at: Point, rooms: Rooms): string | undefined {
  if (floor === 'house') return zoneAt(at, HOUSE_ZONES, 8);
  if (floor === 'arena') return zoneAt(at, ARENA_ZONES, 22);
  if (floor === 'mall') return zoneAt(at, MALL_ZONES, 8);
  if (floor === 'museum') {
    const door = doorAt(at, rooms);
    return door && `room of ${door.member.username}`;
  }
  const { bedrooms } = rooms;
  const number = bedroomAt(at, bedroomCount(bedrooms));
  if (number === null) return sharedRects.find(({ rect }) => isIn(rect, at))?.name;
  const host = bedrooms[number]?.member.username;
  return host ? `room of ${host}` : 'a free room';
}

/** "The house, Pub" */
export function placeName(at: Point, rooms: Rooms): string {
  const floor = floorAt(at);
  if (!floor) return 'On the way to another floor';
  const area = areaName(floor, at, rooms);
  return area ? `${FLOOR_NAMES[floor]}, ${area}` : FLOOR_NAMES[floor];
}

const LASER_ZONE = ARENA_ZONES.find(({ name }) => name === 'Laser tag')!;
// Of two pictures on the plan of the Arena, with their names. The first is below the name of the place
const QUEUE = { across: -17, along: 10.5, from: 8.5 };
/**
 * Everyone, for the plans of the floors: who is somewhere that has none is in front of it instead.
 * The players of the laser tag are by its door, in two columns, and who rides is already where they
 * get out. The first one is us: in the hall, we see who else is in it
 */
export function onPlans<T extends Point>(people: T[]): T[] {
  const isInHall = floorAt(people[0]) === 'laser';
  let inLaser = 0;
  return people.map((person) => {
    if (floorAt(person) === 'laser') {
      if (isInHall) return person;
      const place = inLaser++;
      return {
        ...person,
        x: LASER_ZONE.x + (place % 2) * QUEUE.across,
        z: LASER_ZONE.z + QUEUE.from + Math.floor(place / 2) * QUEUE.along
      };
    }
    const [ride, trainRide] = [rideAt(person), trainRideAt(person)];
    if (ride) return { ...person, ...CABINS[ride.to] };
    if (trainRide) return { ...person, ...TRAIN_STOPS[trainRide.to] };
    return person;
  });
}

/** To travel next to someone, or to the door of the room they're in. Null while they ride */
export function wayTo(at: Point, rooms: Rooms): Destination | null {
  const floor = floorAt(at);
  if (!floor) return null;
  // Only who plays gets in
  if (floor === 'laser') return { zone: LASER_ZONE };
  const door = floor === 'museum' ? doorAt(at, rooms) : undefined;
  if (door) return { userId: door.userId };
  const bedroom = floor === 'bedrooms' ? bedroomAt(at, bedroomCount(rooms.bedrooms)) : null;
  if (bedroom !== null) return { bedroom };
  // South of them, looking north
  return { zone: { name: '', x: at.x, z: at.z + 1.3, yaw: 0 } };
}

/** The ones on our floor first, the closest to us before the others */
export function closestFirst<T extends Point>(own: Point, people: T[]): T[] {
  const floor = floorAt(own);
  const farness = (at: Point) => (floorAt(at) === floor ? 0 : 1e6) + distance(own, at);
  return people.toSorted((a, b) => farness(a) - farness(b));
}

/** For CSS: we're in the middle, and what's in front of us is at the top */
export const turnMap = ({ x, z, yaw }: Point & { yaw: number }, zoom: number) =>
  `rotate(${yaw}rad) scale(${zoom}) translate(${-x}px, ${-z}px)`;
