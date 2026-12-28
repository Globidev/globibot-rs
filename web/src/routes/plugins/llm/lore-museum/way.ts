// Finds a way through the ground floor of the house, around the furniture
import { BODY } from './city';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { HOUSE, MUSIC_ROOM, STUDIO, TERRACE } from './house';

type Point = { x: number; z: number };

const CELL = 0.5;
const COLUMNS = Math.round((STUDIO.right - MUSIC_ROOM.left) / CELL) + 1;
const ROWS = Math.round((TERRACE.south - HOUSE.north) / CELL) + 1;

const canPass = ({ x, z }: Point) => canStandOnFloors([], x, z) && !isFurnitureAt(x, z, BODY);

const pointOf = (cell: number): Point => ({
  x: MUSIC_ROOM.left + (cell % COLUMNS) * CELL,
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

  const freeCells = isFree.flatMap((isIt, cell) => (isIt ? [cell] : []));
  const start = closest(freeCells, from);
  const goal = closest(freeCells, to);
  // What can be reached, the closest first, until the goal is. By cell, where they come from
  const before = new Map([[start, start]]);
  // Grows while it's read
  const next = [start];
  for (const cell of next) {
    if (cell === goal) break;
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

/** Someone who walks after someone else, in meters per second */
export function createWalker(speed: number, wayTo = findWay) {
  let way: Point[] = [];
  let target: Point | null = null;
  let age = Infinity;
  return {
    /** At the end of the way, maybe not that close to where it goes */
    isThere: () => way.length === 0,
    /** Finds the next way right away */
    stop() {
      way = [];
      target = null;
    },
    /** Where they are next. `yaw` is null when they stand still */
    walk(seconds: number, from: Point, to: Point): Point & { yaw: number | null } {
      age += seconds;
      const hasMoved = !target || Math.hypot(target.x - to.x, target.z - to.z) > 0.7;
      if (hasMoved && age > 0.4) {
        way = wayTo(from, to);
        target = to;
        age = 0;
      }
      let { x, z } = from;
      let left = speed * seconds;
      let yaw: number | null = null;
      while (way.length > 0) {
        const [next] = way;
        const [dx, dz] = [next.x - x, next.z - z];
        const length = Math.hypot(dx, dz);
        // Characters look towards -z
        if (length > 0.001) yaw = Math.atan2(-dx, -dz);
        const share = length <= left ? 1 : left / length;
        x += dx * share;
        z += dz * share;
        if (share < 1) break;
        left -= length;
        way.shift();
      }
      return { x, z, yaw };
    }
  };
}
