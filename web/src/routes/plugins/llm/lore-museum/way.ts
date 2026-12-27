// Finds a way through the ground floor of the house, around the furniture
import { BODY } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { HOUSE, TERRACE } from './house';

type Point = { x: number; z: number };

const CELL = 0.5;
const COLUMNS = Math.round((HOUSE.right - HOUSE.left) / CELL) + 1;
const ROWS = Math.round((TERRACE.south - HOUSE.north) / CELL) + 1;

const canPass = ({ x, z }: Point) => canStandOnFloors([], x, z) && !isFurnitureAt(x, z, BODY);

const pointOf = (cell: number): Point => ({
  x: HOUSE.left + (cell % COLUMNS) * CELL,
  z: HOUSE.north + Math.floor(cell / COLUMNS) * CELL
});

// Nothing moves on this floor
let free: boolean[] | null = null;

function isStraight(from: Point, to: Point): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.2);
  return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((share) =>
    canPass({ x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share })
  );
}

/** From corner to corner, without `from`. As close as people can get to `to` */
export function findWay(from: Point, to: Point): Point[] {
  free ??= Array.from({ length: COLUMNS * ROWS }, (_, cell) => canPass(pointOf(cell)));
  const isFree = free;
  const distanceTo = (cell: number, { x, z }: Point) => {
    const at = pointOf(cell);
    return Math.hypot(at.x - x, at.z - z);
  };
  const closest = (cells: Iterable<number>, point: Point) => {
    let best = -1;
    let bestDistance = Infinity;
    for (const cell of cells) {
      const distance = distanceTo(cell, point);
      if (distance < bestDistance) [best, bestDistance] = [cell, distance];
    }
    return best;
  };

  const start = closest(
    isFree.flatMap((isIt, cell) => (isIt ? [cell] : [])),
    from
  );
  // Everything that can be reached, the closest first. By cell, where they come from
  const before = new Map([[start, start]]);
  // Grows while it's read
  const next = [start];
  for (const cell of next) {
    const column = cell % COLUMNS;
    for (const [side, neighbor] of [
      [-1, cell - 1],
      [1, cell + 1],
      [0, cell - COLUMNS],
      [0, cell + COLUMNS]
    ]) {
      const isInside = column + side >= 0 && column + side < COLUMNS;
      if (!isInside || !isFree[neighbor] || before.has(neighbor)) continue;
      before.set(neighbor, cell);
      next.push(neighbor);
    }
  }

  const cells = [closest(next, to)];
  while (cells[0] !== start) cells.unshift(before.get(cells[0])!);
  const points = [from, ...cells.map(pointOf)];
  // Straight wherever it's possible
  const way: Point[] = [];
  for (let at = 0; at < points.length - 1; ) {
    let far = points.length - 1;
    while (far > at + 1 && !isStraight(points[at], points[far])) far--;
    way.push(points[far]);
    at = far;
  }
  return way;
}
