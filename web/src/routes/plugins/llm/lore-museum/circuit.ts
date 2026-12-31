// The go-kart circuit of the arena, in meters from its middle: its shape, and the barriers that
// keep karts on it, which people jump over
type Point = { x: number; z: number };

export const HALF_WIDTH = 4.5;
export const BARRIER_WIDTH = 0.6;
/** People jump over it, karts don't */
export const BARRIER_HEIGHT = 0.72;

/** Straights between corners, each with the radius it's driven around. In the order of a lap */
const CORNERS: [x: number, z: number, radius: number][] = [
  [39, -17, 9],
  [37, 22, 9],
  [12, 20, 7.5],
  [18, -4, 7],
  [-5, -5, 7],
  [-3, 21, 7.5],
  [-39, 22, 8],
  [-37, 7.5, 6],
  [-17, 6, 5.8],
  [-18.5, -6, 5.8],
  [-39, -6, 5.4],
  [-37.5, -17, 5.4]
];
const POINT_EVERY = 0.5;

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
const between = (a: Point, b: Point, share: number) => ({
  x: a.x + (b.x - a.x) * share,
  z: a.z + (b.z - a.z) * share
});

/** From the end of the straight before it to the start of the next one */
function roundCorner(index: number): Point[] {
  const corner = (i: number) => {
    const [x, z] = CORNERS.at(i % CORNERS.length)!;
    return { x, z };
  };
  const at = corner(index);
  const radius = CORNERS[index][2];
  const [back, ahead] = [corner(index - 1), corner(index + 1)].map((other) =>
    between({ x: 0, z: 0 }, { x: other.x - at.x, z: other.z - at.z }, 1 / distance(at, other))
  );
  const half = Math.acos(back.x * ahead.x + back.z * ahead.z) / 2;
  const middle = { x: back.x + ahead.x, z: back.z + ahead.z };
  const toCenter = radius / Math.sin(half) / Math.hypot(middle.x, middle.z);
  const center = { x: at.x + middle.x * toCenter, z: at.z + middle.z * toCenter };
  const [from, to] = [back, ahead].map(({ x, z }) => {
    const reach = radius / Math.tan(half);
    return Math.atan2(at.z + z * reach - center.z, at.x + x * reach - center.x);
  });
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const steps = Math.ceil((Math.abs(turn) * radius) / POINT_EVERY);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + (turn * i) / steps;
    return { x: center.x + radius * Math.cos(angle), z: center.z + radius * Math.sin(angle) };
  });
}

/** The middle of the track, a lap of it, with a point about every half meter */
export const TRACK: Point[] = CORNERS.map((_, i) => roundCorner(i)).flatMap(
  (corner, i, corners) => {
    const end = corner[corner.length - 1];
    const [next] = corners[(i + 1) % corners.length];
    const steps = Math.max(Math.round(distance(end, next) / POINT_EVERY), 1);
    // Without the last one: the next corner starts there
    return [
      ...corner,
      ...Array.from({ length: steps - 1 }, (_, k) => between(end, next, (k + 1) / steps))
    ];
  }
);

/** The line, towards the east. Karts wait behind it */
export const START = { x: 4, z: -17 };
/** To the paddock, in the northern barrier */
export const PIT_GATE = { left: -9, right: -3, south: -17 };

/** The point after `share` of a lap, from the line, and where the track goes there */
export function onTrack(share: number): Point & { heading: number } {
  const index = Math.round(FIRST + share * TRACK.length) % TRACK.length;
  const { x, z } = TRACK[index];
  const ahead = TRACK[(index + 1) % TRACK.length];
  return { x, z, heading: Math.atan2(x - ahead.x, z - ahead.z) };
}
const FIRST = TRACK.reduce(
  (best, point, i) => (distance(point, START) < distance(TRACK[best], START) ? i : best),
  0
);

export function nearestOnTrack(at: Point): Point & { distance: number } {
  let nearest = TRACK[0];
  for (const point of TRACK) if (distance(point, at) < distance(nearest, at)) nearest = point;
  return { ...nearest, distance: distance(nearest, at) };
}

/** How far each point is from the first one, in meters along the track, then the whole lap */
const ALONG = TRACK.reduce<number[]>(
  (along, point, i) => [...along, along[i] + distance(point, TRACK[(i + 1) % TRACK.length])],
  [0]
);
export const TRACK_LENGTH = ALONG[TRACK.length];

/** Meters along the track, not from the line, and to the right of its middle */
type TrackPlace = { along: number; aside: number };

export function placeOnTrack(at: Point): TrackPlace {
  const { x, z } = nearestOnTrack(at);
  const index = TRACK.findIndex((point) => point.x === x && point.z === z);
  const heading = headingAt(index);
  const [dx, dz] = [at.x - x, at.z - z];
  return {
    along: ALONG[index] - Math.sin(heading) * dx - Math.cos(heading) * dz,
    aside: Math.cos(heading) * dx - Math.sin(heading) * dz
  };
}

const headingAt = (index: number) => {
  const [from, to] = [TRACK[index], TRACK[(index + 1) % TRACK.length]];
  return Math.atan2(from.x - to.x, from.z - to.z);
};

/** The opposite. `along` can be more than a lap */
export function alongTrack({ along, aside }: TrackPlace): Point & { heading: number } {
  const left = ((along % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const index = Math.max(ALONG.findIndex((meters) => meters > left) - 1, 0);
  const share = (left - ALONG[index]) / (ALONG[index + 1] - ALONG[index]);
  const heading = headingAt(index);
  const { x, z } = between(TRACK[index], TRACK[(index + 1) % TRACK.length], share);
  return { x: x + Math.cos(heading) * aside, z: z - Math.sin(heading) * aside, heading };
}

/** Of the middle of a kart, or of who walks behind the barrier */
const INSIDE = HALF_WIDTH - 0.6;
const OUTSIDE = HALF_WIDTH + BARRIER_WIDTH + 0.35;

const isInGate = ({ x, z }: Point) => x > PIT_GATE.left && x < PIT_GATE.right && z < PIT_GATE.south;
const isInBarrier = (at: Point, away: number) => away > INSIDE && away < OUTSIDE && !isInGate(at);

export const isBarrierAt = (at: Point) => isInBarrier(at, nearestOnTrack(at).distance);
export const isOnTrack = (at: Point) => nearestOnTrack(at).distance <= INSIDE;

/** Not for who is across the track, like out of the paddock. `heading` is where they go */
export function isWrongWay(at: Point, heading: number): boolean {
  if (!isOnTrack(at)) return false;
  const { x, z } = nearestOnTrack(at);
  const index = TRACK.findIndex((point) => point.x === x && point.z === z);
  return Math.cos(heading - headingAt(index)) < -0.3;
}

/** Where a step from `from` to `to` ends: along the barrier when it would go into it or over it */
export function alongBarrier(from: Point, to: Point): Point {
  const { distance: away, ...middle } = nearestOnTrack(to);
  const wasInside = nearestOnTrack(from).distance < (INSIDE + OUTSIDE) / 2;
  const crosses = wasInside !== away < (INSIDE + OUTSIDE) / 2 && !isInGate(from) && !isInGate(to);
  if ((!crosses && !isInBarrier(to, away)) || away === 0) return to;
  const wanted = wasInside ? INSIDE - 0.001 : OUTSIDE + 0.001;
  return between(middle, to, wanted / away);
}

/**
 * Pads on the track that make whoever drives over them faster for a while. The last one is out of the
 * final corner, for the long straight to the line
 */
export const BOOST_PADS = [0.17, 0.5, 0.885].map((share, i) => {
  const { x, z, heading } = onTrack(share);
  // Not always in the middle
  const aside = [1.6, -1.6, 0][i];
  return { x: x + Math.cos(heading) * aside, z: z - Math.sin(heading) * aside, heading };
});
export const BOOST_SECONDS = 1.1;
export const isOnBoostPad = (at: Point) => BOOST_PADS.some((pad) => distance(pad, at) < 1.5);
