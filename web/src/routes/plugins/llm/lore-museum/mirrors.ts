// The mirrors on the walls of the house. Only the closest one shows something, see `scene.ts`
import type { Spot } from './geometry';

/** Its spot is its middle, it faces +z */
export type Mirror = Spot & { width: number; height: number };
type Point = { x: number; z: number };

/** Close enough to try things on */
export const TRY_ON_DISTANCE = 2.8;

/** Null from behind it */
export function distanceBefore(mirror: Mirror, { x, z }: Point): number | null {
  const [cos, sin] = [Math.cos(mirror.rotationY), Math.sin(mirror.rotationY)];
  const [dx, dz] = [x - mirror.x, z - mirror.z];
  const front = dx * sin + dz * cos;
  const beside = Math.max(0, Math.abs(dx * cos - dz * sin) - mirror.width / 2);
  return front > 0 ? Math.hypot(front, beside) : null;
}

export function closestMirror(mirrors: Mirror[], point: Point, reach: number) {
  return mirrors
    .flatMap((mirror) => {
      const distance = distanceBefore(mirror, point);
      return distance !== null && distance < reach ? [{ mirror, distance }] : [];
    })
    .toSorted((a, b) => a.distance - b.distance)[0];
}
