/** Where things go in the lore museum, in meters. Visitors enter at +z and look towards -z */

export const ROOM_WIDTH = 9;
export const ROOM_HEIGHT = 4;

const COLUMN_SPACING = 3.6;
const EASEL_SPACING = 2;
const DOOR_SPACING = 2.6;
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
  const entrance = depth / 2;

  const facts = Array.from({ length: factCount }, (_, i): Spot => {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2) % rows;
    const column = Math.floor(i / (2 * rows));
    return {
      x: (side * ROOM_WIDTH) / 2,
      y: rows === 1 ? 1.75 : [2.85, 1.25][row],
      z: entrance - 3 - column * COLUMN_SPACING,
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
      z: entrance - 4 - i * EASEL_SPACING,
      rotationY: -side * 0.35
    };
  });

  return { depth, facts, statues, suggestions };
}

/** Doors on both sides, the first ones by the entrance */
export function layoutHall(doorCount: number) {
  const depth = Math.max(10, Math.ceil(doorCount / 2) * DOOR_SPACING + 4.2);
  const doors = Array.from({ length: doorCount }, (_, i): Spot => {
    const side = i % 2 === 0 ? -1 : 1;
    return {
      x: (side * ROOM_WIDTH) / 2,
      y: 0,
      // Far enough for the first doors to be in view from the entrance
      z: depth / 2 - 5.4 - Math.floor(i / 2) * DOOR_SPACING,
      rotationY: (-side * Math.PI) / 2
    };
  });
  return { depth, doors };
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
