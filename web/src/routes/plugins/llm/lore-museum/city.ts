/**
 * The hall of the lore museum: avenues crossed by streets, around a hub with the lounge. In meters,
 * with the middle of the hub at x = 0 and z = 0, and the north towards -z.
 *
 * Rooms are along the avenues, back to back between them. In alphabetical order, each part of an
 * avenue between two streets is a section: north from west to east, then south.
 */
import { layoutRoom, PASSAGE_LENGTH, ROOM_WIDTH, WALL_MARGIN, type Spot } from './geometry';

export const HALL_HEIGHT = 6;
const STREET_WIDTH = 8;
const HUB_SIZE = 24;
// From one door to the next
const ROOM_PITCH = ROOM_WIDTH + 0.6;
const AVENUE_COUNT = 3;
const SECTION_COUNT = 2 * AVENUE_COUNT;
// The avenues move apart by this much at once: not every time someone gets new lore
const AVENUE_STEP = 8;

/** Where visitors arrive: in the south of the hub, looking north */
export const ARRIVAL = { x: 0, z: 8.5 };
export const MAP_BOARD: Spot = { x: -3.4, y: 0, z: 4, rotationY: 0.62 };

export type Rect = { left: number; right: number; north: number; south: number };
/** `from` and `to` are the indexes of its doors, without `to` */
export type Section = { x: number; direction: -1 | 1; from: number; to: number };
export type City = {
  // Where visitors walk. They overlap where they cross
  streets: Rect[];
  sections: Section[];
  doors: Spot[];
  // The footprints of the rooms, in the order of the doors
  rooms: Rect[];
  bounds: Rect;
  // How far from the middle the avenues meet the outer streets
  reach: number;
};

export function layoutCity(doors: { factCount: number; pendingCount: number }[]): City {
  const depths = doors.map(
    ({ factCount, pendingCount }) => layoutRoom(factCount, pendingCount).depth
  );
  const ranges = Array.from({ length: SECTION_COUNT }, (_, i) => ({
    from: Math.floor((i * doors.length) / SECTION_COUNT),
    to: Math.floor(((i + 1) * doors.length) / SECTION_COUNT)
  }));
  const rows = Math.max(1, ...ranges.map(({ from, to }) => Math.ceil((to - from) / 2)));
  const reach = HUB_SIZE / 2 + rows * ROOM_PITCH;
  const south = reach + STREET_WIDTH;

  /** Of the rooms on one side of an avenue, north and south. Even doors are on the west side */
  const deepest = (avenue: number, side: 0 | 1) =>
    Math.max(
      0,
      ...[ranges[avenue], ranges[avenue + AVENUE_COUNT]].flatMap(({ from, to }) =>
        depths.slice(from, to).filter((_, i) => i % 2 === side)
      )
    );
  const distance = (west: number) => {
    const rooms = deepest(west, 1) + deepest(west + 1, 0) + 2 * PASSAGE_LENGTH + 0.4;
    return STREET_WIDTH + Math.max(HUB_SIZE, Math.ceil(rooms / AVENUE_STEP) * AVENUE_STEP);
  };
  const avenues = [-distance(0), 0, distance(1)];

  const sections = ranges.map(
    (range, i): Section => ({
      ...range,
      x: avenues[i % AVENUE_COUNT],
      direction: i < AVENUE_COUNT ? -1 : 1
    })
  );
  const spots = sections.flatMap(({ x, direction, from, to }) =>
    Array.from({ length: to - from }, (_, i): Spot => {
      const side = i % 2 === 0 ? -1 : 1;
      return {
        x: x + (side * STREET_WIDTH) / 2,
        y: 0,
        z: direction * (HUB_SIZE / 2 + (Math.floor(i / 2) + 0.5) * ROOM_PITCH),
        rotationY: (-side * Math.PI) / 2
      };
    })
  );
  const rooms = spots.map(({ x, z, rotationY }, i): Rect => {
    const back = x - Math.sign(rotationY) * (depths[i] + PASSAGE_LENGTH);
    return {
      left: Math.min(x, back),
      right: Math.max(x, back),
      north: z - ROOM_WIDTH / 2,
      south: z + ROOM_WIDTH / 2
    };
  });

  const half = STREET_WIDTH / 2;
  const left = avenues[0] - half;
  const right = avenues[AVENUE_COUNT - 1] + half;
  const streets = [
    centered(0, 0, HUB_SIZE),
    ...avenues.map((x) => ({ left: x - half, right: x + half, north: -south, south })),
    ...[-south, -half, reach].map((north) => ({
      left,
      right,
      north,
      south: north + STREET_WIDTH
    }))
  ];
  return {
    streets,
    sections,
    doors: spots,
    rooms,
    reach,
    bounds: {
      left: Math.min(left, ...rooms.map((room) => room.left)),
      right: Math.max(right, ...rooms.map((room) => room.right)),
      north: -south,
      south
    }
  };
}

function centered(x: number, z: number, size: number): Rect {
  return { left: x - size / 2, right: x + size / 2, north: z - size / 2, south: z + size / 2 };
}

const isIn = ({ left, right, north, south }: Rect, x: number, z: number, margin: number) =>
  x >= left + margin && x <= right - margin && z >= north + margin && z <= south - margin;

export const canStandInHall = (streets: Rect[], x: number, z: number) =>
  streets.some((street) => isIn(street, x, z, WALL_MARGIN));

/** The streets cut into rectangles that don't overlap */
export function streetCells(streets: Rect[]): Rect[] {
  const { xs, zs, isStreet } = streetGrid(streets);
  return zs
    .slice(1)
    .flatMap((south, row) =>
      xs
        .slice(1)
        .flatMap((right, column) =>
          isStreet(column, row) ? [{ left: xs[column], right, north: zs[row], south }] : []
        )
    );
}

function streetGrid(streets: Rect[]) {
  const sorted = (values: number[]) => [...new Set(values)].toSorted((a, b) => a - b);
  const xs = sorted(streets.flatMap(({ left, right }) => [left, right]));
  const zs = sorted(streets.flatMap(({ north, south }) => [north, south]));
  const isStreet = (column: number, row: number) =>
    column >= 0 &&
    row >= 0 &&
    column < xs.length - 1 &&
    row < zs.length - 1 &&
    streets.some((street) =>
      isIn(street, (xs[column] + xs[column + 1]) / 2, (zs[row] + zs[row + 1]) / 2, 0)
    );
  return { xs, zs, isStreet };
}

/** Starts at `spot`, goes to the right of who looks at it */
export type Wall = { spot: Spot; length: number };

/** Around the streets, facing them */
export function streetWalls(streets: Rect[]): Wall[] {
  const { xs, zs, isStreet } = streetGrid(streets);
  const walls: Wall[] = [];

  /** Joins the pieces of a line of the grid that have a street on the same side only */
  function addLine(marks: number[], isWall: (i: number) => boolean, wall: WallOf) {
    let start: number | null = null;
    for (let i = 0; i < marks.length; i++) {
      const isPiece = i < marks.length - 1 && isWall(i);
      if (isPiece) start ??= marks[i];
      else if (start !== null) {
        walls.push(wall(start, marks[i]));
        start = null;
      }
    }
  }
  type WallOf = (from: number, to: number) => Wall;

  xs.forEach((x, i) => {
    const [west, east] = [i - 1, i].map((column) => (row: number) => isStreet(column, row));
    addLine(
      zs,
      (row) => east(row) && !west(row),
      (from, to) => ({
        spot: { x, y: 0, z: to, rotationY: Math.PI / 2 },
        length: to - from
      })
    );
    addLine(
      zs,
      (row) => west(row) && !east(row),
      (from, to) => ({
        spot: { x, y: 0, z: from, rotationY: -Math.PI / 2 },
        length: to - from
      })
    );
  });
  zs.forEach((z, i) => {
    const [north, south] = [i - 1, i].map((row) => (column: number) => isStreet(column, row));
    addLine(
      xs,
      (column) => south(column) && !north(column),
      (from, to) => ({
        spot: { x: from, y: 0, z, rotationY: 0 },
        length: to - from
      })
    );
    addLine(
      xs,
      (column) => north(column) && !south(column),
      (from, to) => ({
        spot: { x: to, y: 0, z, rotationY: Math.PI },
        length: to - from
      })
    );
  });
  return walls;
}

/** How far along a wall a door is, null when it's on another one */
export function distanceAlong({ spot, length }: Wall, door: Spot): number | null {
  if (door.rotationY !== spot.rotationY) return null;
  const [dx, dz] = [door.x - spot.x, door.z - spot.z];
  const [cos, sin] = [Math.cos(spot.rotationY), Math.sin(spot.rotationY)];
  const along = dx * cos - dz * sin;
  const away = dx * sin + dz * cos;
  return Math.abs(away) < 0.01 && along > 0 && along < length ? along : null;
}

/** With the people it's about, by index in the list of doors */
export type SignLine = { text: string; doors: number[] };
export type Sign = { spot: Spot; front: SignLine[]; back: SignLine[] };

/**
 * What hangs at the crossings: a title and a subtitle on each side, or two directions of which the
 * first is to the left
 */
export function citySigns({ sections, reach }: City, names: string[]): Sign[] {
  const LOUNGE: SignLine = { text: 'The lounge', doors: [] };
  const middle = HUB_SIZE / 2 + 1;
  const short = (name: string) => {
    const chars = Array.from(name);
    return chars.length > 12 ? `${chars.slice(0, 11).join('')}…` : name;
  };
  const label = ({ from, to }: Section): SignLine => ({
    text: to - from > 1 ? `${short(names[from])} – ${short(names[to - 1])}` : short(names[from]),
    doors: Array.from({ length: to - from }, (_, i) => from + i)
  });
  const hasDoors = ({ from, to }: Section) => to > from;
  const toLeft = (line: SignLine) => ({ ...line, text: `← ${line.text}` });
  const toRight = (line: SignLine) => ({ ...line, text: `${line.text} →` });

  const atSections = sections.filter(hasDoors).flatMap((section): Sign[] => {
    const { x, direction, from, to } = section;
    // Who comes from the middle looks at the front
    const rotationY = direction === -1 ? 0 : Math.PI;
    const title = [
      label(section),
      { text: `${to - from} ${to - from === 1 ? 'room' : 'rooms'}`, doors: [] }
    ];
    // Going towards -z, the east is on the right
    const turn = (dx: number, heading: number, line: SignLine) =>
      dx * -heading > 0 ? toRight(line) : toLeft(line);
    const neighbors = sections
      .filter((other) => other.direction === direction && other.x !== x && hasDoors(other))
      // The other end of the street is past the avenue in the middle
      .filter((other) => x === 0 || other.x === 0)
      .map((other) => turn(other.x - x, direction, label(other)))
      .toSorted((a, b) => Number(b.text.startsWith('←')) - Number(a.text.startsWith('←')));
    return [
      {
        spot: { x, y: 0, z: direction * (x === 0 ? middle : STREET_WIDTH / 2 + 1), rotationY },
        front: title,
        back: [x === 0 ? LOUNGE : turn(-x, -direction, LOUNGE)]
      },
      {
        spot: { x, y: 0, z: direction * (reach - 1), rotationY },
        front: neighbors,
        back: title
      }
    ];
  });

  const atHub = [-1, 1].map((side): Sign => {
    const [north, south] = [-1, 1].map((direction) => {
      const isThere = (section: Section) =>
        Math.sign(section.x) === side && section.direction === direction;
      return sections.filter(isThere).filter(hasDoors).map(label);
    });
    // Going west, the north is on the right
    const [left, right] = side === -1 ? [south, north] : [north, south];
    return {
      spot: { x: side * middle, y: 0, z: 0, rotationY: (-side * Math.PI) / 2 },
      front: [...left.map(toLeft), ...right.map(toRight)],
      back: [LOUNGE]
    };
  });
  return [...atSections, ...atHub];
}

export const SEAT_WIDTH = 0.9;
export const SEATS_PER_COUCH = 3;
export const SEAT_HEIGHT = 0.45;

/** Around the fire in the north east of the hub, open towards the TV on the north wall */
export const COUCH_SPOTS: Spot[] = [
  { x: HUB_SIZE / 2, y: 0, z: -9.3, rotationY: -Math.PI / 2 },
  { x: 5.82, y: 0, z: -4.6, rotationY: Math.PI },
  { x: 4.3, y: 0, z: -8.4, rotationY: Math.PI / 2 },
  { x: 8.84, y: 0, z: -4.6, rotationY: Math.PI },
  { x: HUB_SIZE / 2, y: 0, z: -6.28, rotationY: -Math.PI / 2 }
];
export const SEAT_COUNT = COUCH_SPOTS.length * SEATS_PER_COUCH;
/** Also right behind the couches */
export const isInLounge = (x: number, z: number) =>
  x > 3 && x < HUB_SIZE / 2 && z > -HUB_SIZE / 2 && z < -2.8;
export const FIRE_SPOT: Spot = { x: 7.4, y: 0, z: -8.3, rotationY: 0 };

/** Gaming rigs along two walls, in the north west of the hub */
export const RIG_WIDTH = 1.8;
export const RIG_SPOTS: Spot[] = [-9.4, -7.6, -5.8].flatMap((along) => [
  { x: along, y: 0, z: -HUB_SIZE / 2, rotationY: 0 },
  { x: -HUB_SIZE / 2, y: 0, z: along, rotationY: Math.PI / 2 }
]);
export const FOOSBALL_SPOT: Spot = { x: -6.8, y: 0, z: -7, rotationY: 0 };
/** The bossman's, against the west wall in the south of the hub */
export const SHOP_SPOT: Spot = { x: -HUB_SIZE / 2, y: 0, z: 8, rotationY: Math.PI / 2 };
export const SHOP_WIDTH = 6.4;
export const SHOP_DEPTH = 2.5;
export const TREE_SPOTS: Spot[] = [
  { x: 10.8, y: 0, z: 10.8, rotationY: 2 },
  { x: 10.6, y: 0, z: 5.4, rotationY: 3 }
];
/** In the middle of the hub */
export const FOUNTAIN_RADIUS = 1.6;

// From the middle of someone to what they bump into
const BODY = 0.28;
/** Of something against a wall, or anything else with its back at `spot` */
function footprint({ x, z, rotationY }: Spot, width: number, depth: number): Rect {
  const [cos, sin] = [Math.cos(rotationY), Math.sin(rotationY)];
  const xs = [-1, 1].flatMap((side) =>
    [0, depth].map((d) => x + (side * width * cos) / 2 + d * sin)
  );
  const zs = [-1, 1].flatMap((side) =>
    [0, depth].map((d) => z - (side * width * sin) / 2 + d * cos)
  );
  return {
    left: Math.min(...xs) - BODY,
    right: Math.max(...xs) + BODY,
    north: Math.min(...zs) - BODY,
    south: Math.max(...zs) + BODY
  };
}
const around = ({ x, z }: Spot, width: number, depth: number) =>
  footprint({ x, y: 0, z: z - depth / 2, rotationY: 0 }, width, depth);
const FURNITURE: Rect[] = [
  ...COUCH_SPOTS.map((spot) => footprint(spot, SEATS_PER_COUCH * SEAT_WIDTH + 0.32, 0.9)),
  ...RIG_SPOTS.map((spot) => footprint(spot, RIG_WIDTH, 0.8)),
  ...TREE_SPOTS.map((spot) => around(spot, 1.3, 1.3)),
  footprint(SHOP_SPOT, SHOP_WIDTH, SHOP_DEPTH),
  around(FIRE_SPOT, 1.2, 1.2),
  around(FOOSBALL_SPOT, 1.44, 0.8)
];

/** Whether something of the hub is there. The fountain isn't one of them, see `goAroundFountain` */
export const isFurnitureAt = (x: number, z: number) =>
  FURNITURE.some(
    ({ left, right, north, south }) => x > left && x < right && z > north && z < south
  );

/** Where a step ends: on the way around the fountain when it would end in it */
export function goAroundFountain(
  from: { x: number; z: number },
  dx: number,
  dz: number
): { x: number; z: number } {
  const [x, z] = [from.x + dx, from.z + dz];
  const radius = FOUNTAIN_RADIUS + BODY;
  if (Math.hypot(x, z) >= radius) return { x, z };
  // To the side they already lean to, even when they walk straight at the middle
  const side = from.x * dz - from.z * dx >= 0 ? 1 : -1;
  const angle = Math.atan2(z, x) + (side * 0.7 * Math.hypot(dx, dz)) / radius;
  return { x: radius * Math.cos(angle), z: radius * Math.sin(angle) };
}

/** On the south wall of the hub */
export const PORTRAIT_SPOT: Spot = { x: 8, y: 0, z: HUB_SIZE / 2, rotationY: Math.PI };

/**
 * Where someone sits, null when every couch is full. One by one on each couch, and characters look
 * towards -z: turned the other way than couches
 */
export function loungeSeat(seat: number): Spot | null {
  // ponytail: whoever comes when all seats are taken isn't shown, add couches if that happens
  if (seat >= SEAT_COUNT) return null;
  const couch = COUCH_SPOTS[seat % COUCH_SPOTS.length];
  const place = Math.floor(seat / COUCH_SPOTS.length);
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
