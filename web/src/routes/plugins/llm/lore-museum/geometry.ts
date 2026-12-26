/**
 * Where things go in the lore museum, in meters. The hall and the rooms each have their own
 * coordinates: the entrance is at z = 0, and visitors come in looking towards -z
 */

export const ROOM_WIDTH = 9;
export const ROOM_HEIGHT = 4;
/** Each wall. Between the hall and a room there are two, back to back */
export const WALL_THICKNESS = 0.15;
export const PASSAGE_LENGTH = 2 * WALL_THICKNESS;
export const DOOR_WIDTH = 1.2;
export const DOOR_HEIGHT = 2.1;
/** How close visitors get to walls */
export const WALL_MARGIN = 0.8;

const COLUMN_SPACING = 3.6;
const EASEL_SPACING = 2;
const DOOR_SPACING = 2.6;
// From the entrance, after the lounge
const FIRST_DOOR = 11.9;

export const SEAT_WIDTH = 0.9;
export const SEATS_PER_COUCH = 3;
export const SEAT_HEIGHT = 0.45;
// On each side of the hall. The first ones to fill up are in view from the entrance
const COUCH_DISTANCES = [5.5, 8.7, 2.3];
const SEAT_COUNT = 2 * COUCH_DISTANCES.length * SEATS_PER_COUCH;
const MAX_FACTS_IN_ONE_ROW = 12;

export type Spot = { x: number; y: number; z: number; rotationY: number };

/**
 * Facts hang on the side walls, oldest by the entrance. The statue of a fact stands right after it,
 * its `y` is the height of the pedestal. Suggestions stand in the middle
 */
export function layoutRoom(factCount: number, suggestionCount: number) {
  const rows = factCount > MAX_FACTS_IN_ONE_ROW ? 2 : 1;
  const columns = Math.ceil(factCount / (2 * rows));
  const depth = Math.max(10, columns * COLUMN_SPACING + 3, suggestionCount * EASEL_SPACING + 6);

  const facts = Array.from({ length: factCount }, (_, i): Spot => {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2) % rows;
    const column = Math.floor(i / (2 * rows));
    return {
      x: (side * ROOM_WIDTH) / 2,
      y: rows === 1 ? 1.75 : [2.85, 1.25][row],
      z: -3 - column * COLUMN_SPACING,
      rotationY: (-side * Math.PI) / 2
    };
  });

  const statues = facts.map(({ x, z }, i): Spot => {
    const side = Math.sign(x);
    // With two rows, two facts share the gap: the upper one's statue stands behind, higher
    const isBehind = rows === 2 && Math.floor(i / 2) % rows === 0;
    const isAlone = rows === 1;
    return {
      x: x - side * (isAlone || isBehind ? 0.65 : 1.5),
      y: isAlone ? 0.85 : isBehind ? 1.4 : 0.5,
      z: z - COLUMN_SPACING / 2,
      rotationY: 0
    };
  });

  const suggestions = Array.from({ length: suggestionCount }, (_, i): Spot => {
    const side = i % 2 === 0 ? -1 : 1;
    return {
      x: side * 1.4,
      y: 1.35,
      z: -4 - i * EASEL_SPACING,
      rotationY: -side * 0.35
    };
  });

  return { depth, facts, statues, suggestions };
}

/** The writing desk of a room, on the right when coming in */
export const DESK_SPOT: Spot = { x: 2.2, y: 0, z: -2.9, rotationY: -0.5 };

/** Where visitors stand to write on it */
export const DESK_FRONT = {
  x: DESK_SPOT.x + Math.sin(DESK_SPOT.rotationY) * 0.75,
  z: DESK_SPOT.z + Math.cos(DESK_SPOT.rotationY) * 0.75
};

/** The lounge's couches, along both walls between the entrance and the first doors */
export const COUCH_SPOTS = COUCH_DISTANCES.flatMap((distance) =>
  [-1, 1].map(
    (side): Spot => ({
      x: (side * ROOM_WIDTH) / 2,
      y: 0,
      z: -distance,
      rotationY: (-side * Math.PI) / 2
    })
  )
);

/**
 * Where someone sits, null when every couch is full. Both sides fill up alternately, and
 * characters look towards -z: turned the other way than couches
 */
export function loungeSeat(seat: number): Spot | null {
  // ponytail: whoever comes when all seats are taken isn't shown, add couches if that happens
  if (seat >= SEAT_COUNT) return null;
  const side = seat % 2 === 0 ? -1 : 1;
  const place = Math.floor(seat / 2);
  const couch = COUCH_DISTANCES[Math.floor(place / SEATS_PER_COUCH)];
  const offset = ((place % SEATS_PER_COUCH) - (SEATS_PER_COUCH - 1) / 2) * SEAT_WIDTH;
  return {
    x: side * (ROOM_WIDTH / 2 - 0.45),
    y: 0,
    z: -couch - offset,
    rotationY: (side * Math.PI) / 2
  };
}

/** Doors on both sides, the first ones after the lounge */
export function layoutHall(doorCount: number) {
  const depth = Math.ceil(doorCount / 2) * DOOR_SPACING + FIRST_DOOR - 1.2;
  const doors = Array.from({ length: doorCount }, (_, i): Spot => {
    const side = i % 2 === 0 ? -1 : 1;
    return {
      x: (side * ROOM_WIDTH) / 2,
      y: 0,
      z: -FIRST_DOOR - Math.floor(i / 2) * DOOR_SPACING,
      rotationY: (-side * Math.PI) / 2
    };
  });
  return { depth, doors };
}

/** A wall as rectangles, leaving a doorway around each of `openings` (distances along the wall) */
export function wallPieces(length: number, openings: number[]) {
  const pieces: { from: number; to: number; bottom: number }[] = [];
  let from = 0;
  for (const center of openings.toSorted((a, b) => a - b)) {
    const left = center - DOOR_WIDTH / 2;
    const right = center + DOOR_WIDTH / 2;
    pieces.push({ from, to: left, bottom: 0 }, { from: left, to: right, bottom: DOOR_HEIGHT });
    from = right;
  }
  pieces.push({ from, to: length, bottom: 0 });
  return pieces;
}

/** Whether visitors can stand somewhere in the hall */
export function canStandInHall(x: number, z: number, hallDepth: number): boolean {
  return (
    Math.abs(x) <= ROOM_WIDTH / 2 - WALL_MARGIN && z <= -WALL_MARGIN && z >= WALL_MARGIN - hallDepth
  );
}

/** Whether they can stand in the doorway, given from the door: z > 0 is the hall's side */
export function canStandInDoorway(x: number, z: number): boolean {
  // A bit longer than from margin to margin, to overlap with the hall and the room
  const reach = WALL_MARGIN + 0.05;
  return Math.abs(x) <= DOOR_WIDTH / 2 - 0.18 && z <= reach && z >= -PASSAGE_LENGTH - reach;
}

/** Whether they can stand in the room behind a door, given from the door */
export function canStandInRoom(x: number, z: number, roomDepth: number): boolean {
  return canStandInHall(x, z + PASSAGE_LENGTH, roomDepth);
}

/** The first `count` characters of a wrapped text */
export function revealLines(lines: string[], count: number): string[] {
  const shown: string[] = [];
  for (const line of lines) {
    if (count <= 0) break;
    const chars = Array.from(line);
    shown.push(chars.slice(0, count).join(''));
    count -= chars.length;
  }
  return shown;
}

/**
 * How far each pixel of a square picture is from its edge, counted in pixels: 0 outside, 1 on the
 * edge. Statues are thicker where it's higher, which makes them round
 */
export function edgeDistances(isSolid: boolean[], size: number): number[] {
  const distances = isSolid.map((solid) => (solid ? Infinity : 0));
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= size || y >= size ? 0 : distances[y * size + x];
  // Two passes are enough: from the top left, then from the bottom right
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nearest = Math.min(at(x - 1, y), at(x, y - 1)) + 1;
      distances[y * size + x] = Math.min(at(x, y), nearest);
    }
  }
  for (let y = size - 1; y >= 0; y--) {
    for (let x = size - 1; x >= 0; x--) {
      const nearest = Math.min(at(x + 1, y), at(x, y + 1)) + 1;
      distances[y * size + x] = Math.min(at(x, y), nearest);
    }
  }
  return distances;
}

/** Breaks text into lines, keeping its own line breaks. Words wider than a line are cut */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (text: string) => number
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined) <= maxWidth) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      while (measure(word) > maxWidth) {
        const chars = Array.from(word);
        let fitting = 1;
        while (measure(chars.slice(0, fitting + 1).join('')) <= maxWidth) fitting++;
        if (fitting >= chars.length) break;
        lines.push(chars.slice(0, fitting).join(''));
        word = chars.slice(fitting).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}
