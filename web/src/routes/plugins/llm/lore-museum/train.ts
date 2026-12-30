// The train between the terrace and the mall: a single car, which goes back and forth by the clock,
// the same for everyone. Who waits can call it: the plugin keeps how far it's ahead of the clock. It's always in one of four places: at a platform, or far away from
// everything while it rides, like the elevator. Whoever is in it is where it is, whatever happened
// to their page in between: that's all that moves people, so nobody can be left behind in it
import type { Chair } from './chairs';
import type { Rect } from './city';
import { STATION } from './house';
import { MALL_PLATFORM } from './mall';

/** Where it stops */
export type Stop = 'house' | 'mall';
type Point = { x: number; z: number };

export const STOP_NAMES: Record<Stop, { name: string; japanese: string }> = {
  house: { name: 'Movie House', japanese: '映画館前' },
  mall: { name: 'Globi Ginza', japanese: 'グロビ銀座' }
};

/** Of the inside. It opens in the north, where both platforms are */
export const CAR = { length: 13.2, width: 2.8, height: 2.5 };
/** From its middle. The south side has the same ones, which never open */
export const DOORS = [-4, 4];
export const DOOR_WIDTH = 1.6;
/** From the middle of the car to the edge of the platforms */
const EDGE = 1.5;
/** Six on each side, between the doors */
export const SEATS_X = [-2.25, -1.35, -0.45, 0.45, 1.35, 2.25];
export const BENCH = { width: 5.5, depth: 0.5, height: 0.46 };

/** The doors are open from its arrival until it leaves */
export const STOP_SECONDS = 15;
export const RIDE_SECONDS = 25;
const LEG_SECONDS = STOP_SECONDS + RIDE_SECONDS;
const DOOR_SECONDS = 1;

const atPlatform = ({ south }: Rect, x: number): Point => ({ x, z: south + EDGE });
export const TRAIN_STOPS: Record<Stop, Point> = {
  house: atPlatform(STATION, 30),
  mall: atPlatform(MALL_PLATFORM, 0)
};
type Ride = Point & { from: Stop; to: Stop };
/** After the ones of the elevator */
const RIDES: Ride[] = [
  { from: 'house', to: 'mall', x: 500, z: 2000 },
  { from: 'mall', to: 'house', x: 500, z: 2300 }
];
const PLACES: Point[] = [TRAIN_STOPS.house, TRAIN_STOPS.mall, ...RIDES];

/** `clock` is in seconds, `seconds` since it arrived at `from` */
export function timetable(clock: number) {
  const seconds = clock % LEG_SECONDS;
  const ride = RIDES[Math.floor(clock / LEG_SECONDS) % 2];
  const isStopped = seconds < STOP_SECONDS;
  return {
    from: ride.from,
    to: ride.to,
    seconds,
    isStopped,
    /** Since it left */
    ridden: seconds - STOP_SECONDS,
    place: isStopped ? TRAIN_STOPS[ride.from] : (ride as Point),
    /** Of its doors, from 0 to 1 */
    openness: isStopped
      ? Math.min(seconds / DOOR_SECONDS, (STOP_SECONDS - seconds) / DOOR_SECONDS, 1)
      : 0
  };
}
type Timetable = ReturnType<typeof timetable>;

/** For who waits there: until it leaves when it's there, until it arrives otherwise */
export function waitAt(stop: Stop, { from, seconds, isStopped }: Timetable) {
  if (from !== stop) return { isThere: false, seconds: LEG_SECONDS - seconds };
  if (isStopped) return { isThere: true, seconds: STOP_SECONDS - seconds };
  return { isThere: false, seconds: 2 * LEG_SECONDS - seconds };
}

/** To step out, at least. Who gets in then has to be quick */
const MIN_STOP_SECONDS = 2;
const LEAVES_IN_SECONDS = 3;
/** It can't be closer to a platform and still be seen coming */
const COMES_IN_SECONDS = 14;
/** On which platform someone waits */
export const platformAt = ({ x, z }: Point): Stop | null => {
  const isOn = ({ left, right, north, south }: Rect) =>
    x > left && x < right && z > north && z < south;
  return isOn(STATION) ? 'house' : isOn(MALL_PLATFORM) ? 'mall' : null;
};
/** Whether it could come any earlier to who waits there */
export const canCall = (stop: Stop, now: Timetable) => {
  const { isThere, seconds } = waitAt(stop, now);
  return !isThere && seconds > COMES_IN_SECONDS + 1;
};
/**
 * How many seconds of the timetable to skip now for who called it to `stop`, `others` are where
 * everyone else is. It can be 0 now and more later: who is in it gets a whole ride and the time to step
 * out, and who waits at the other stop isn't left there
 */
export function skipFor(stop: Stop, now: Timetable, others: Point[]): number {
  const { from, seconds, isStopped, ridden } = now;
  if (!canCall(stop, now)) return 0;
  if (isStopped) {
    const isLeaving = seconds >= STOP_SECONDS - LEAVES_IN_SECONDS;
    return seconds < MIN_STOP_SECONDS || isLeaving ? 0 : STOP_SECONDS - LEAVES_IN_SECONDS - seconds;
  }
  const isNeeded = others.some(
    (other) => isInTrain(other) || (from === stop && platformAt(other) === now.to)
  );
  if (isNeeded) return 0;
  // When we still see it leave, it turns around where it is
  const comesIn = from === stop ? Math.min(ridden, COMES_IN_SECONDS) : COMES_IN_SECONDS;
  return waitAt(stop, now).seconds - comesIn;
}

const ACCELERATION = 1.6;
/** How far it is from a platform, in meters towards the east. Null when it can't be seen from there */
export function distanceFrom(stop: Stop, { from, to, isStopped, ridden }: Timetable) {
  if (isStopped) return from === stop ? 0 : null;
  const seconds = from === stop ? ridden : to === stop ? RIDE_SECONDS - ridden : Infinity;
  // The mall is in the east of the house
  const side = stop === 'house' ? 1 : -1;
  // Speeds up when it leaves, slows down when it arrives. Then it's out of sight
  return seconds < 14 ? side * 0.5 * ACCELERATION * seconds ** 2 : null;
}

// Where people can stand in it, from its middle
const INSIDE = { x: 5, z: 1 };
const AISLE = 0.52;
/** Of the platform, for who walks */
const PLATFORM = 0.8 + EDGE;
const isInDoorway = (x: number, z: number) =>
  z < -INSIDE.z + 0.01 && DOORS.some((door) => Math.abs(x - door) <= DOOR_WIDTH / 2 - 0.28);

/** In which of its places someone is, `isOnStep` between the platform and the inside */
export function trainAround({ x, z }: Point) {
  for (const place of PLACES) {
    const [dx, dz] = [x - place.x, z - place.z];
    // A bit over the platform, for no gap to be in between
    if (Math.abs(dx) > INSIDE.x + 0.3 || dz > INSIDE.z + 0.1 || dz < -PLATFORM - 0.001) continue;
    return { place, dx, dz, isOnStep: dz < -INSIDE.z - 0.01 };
  }
  return null;
}
/** Also while it isn't there: nobody else can stand there */
export const isInTrain = (point: Point) => trainAround(point) !== null;
/** Not in its doors, nor next to it on the platform: there's a wall in between */
export const isInside = (point: Point) => trainAround(point)?.isOnStep === false;
/** While it's between two stops */
/** Between two platforms, null at one of them */
export const trainRideAt = (point: Point) => {
  const place = trainAround(point)?.place;
  return RIDES.find((ride) => ride === place) ?? null;
};
export const isOnRide = (point: Point) => trainRideAt(point) !== null;

export function canStandInTrain(point: Point, { place, openness }: Timetable): boolean {
  const around = trainAround(point);
  if (!around) return false;
  const { dx, dz } = around;
  if (dz < -INSIDE.z) return place === around.place && openness > 0.5 && isInDoorway(dx, dz);
  if (Math.abs(dx) > INSIDE.x || dz > INSIDE.z) return false;
  // Between the benches
  return Math.abs(dz) <= AISLE || Math.abs(dx) >= BENCH.width / 2 + 0.28;
}

/** Where who's in the train is now, null when they can stay where they are */
export function carried(point: Point, { place, openness }: Timetable): Point | null {
  const around = trainAround(point);
  if (!around) return null;
  const { dx, isOnStep } = around;
  let { dz } = around;
  const isHere = around.place === place;
  if (isOnStep && !(isHere && openness > 0.5)) {
    // The doors closed on them: to the closest side
    if (dz < -(PLATFORM + INSIDE.z) / 2) {
      return { x: point.x, z: around.place.z - PLATFORM };
    }
    dz = -INSIDE.z;
  } else if (isHere) return null;
  return { x: place.x + dx, z: place.z + dz };
}

/** For who sits on both benches, in each place it can be */
export const TRAIN_SEATS: Chair[] = PLACES.flatMap(({ x, z }) =>
  [-1, 1].flatMap((side) =>
    SEATS_X.map((seat) => ({
      x: x + seat,
      z: z + side * (CAR.width / 2 - 0.42),
      yaw: side === -1 ? Math.PI : 0,
      height: BENCH.height
    }))
  )
);

/** What Sir Globington says on its loudspeaker */
const ANNOUNCEMENTS: Record<Stop, string[]> = {
  mall: [
    'This is the local train for Globi Ginza. It is also the only train.',
    'Kindly hold on to a strap. Not to each other.',
    'Next stop: Globi Ginza, for the mall and for poor decisions. The doors open on the platform side. One hopes.'
  ],
  house: [
    'This is the local train for the Movie House. Your purchases travel free of charge.',
    'Please refrain from telephone calls, and from karaoke.',
    'Next stop: Movie House, for the terrace. Mind the gap, the pool and the bossman.'
  ]
};
/** In seconds of the ride, each for 6 of them */
const ANNOUNCED_AT = [1, 10, 18];
/** Null while he's quiet */
export function announcementAt({ to, isStopped, ridden }: Timetable): string | null {
  if (isStopped) return null;
  const index = ANNOUNCED_AT.findIndex((start) => ridden >= start && ridden < start + 6);
  return ANNOUNCEMENTS[to][index] ?? null;
}
