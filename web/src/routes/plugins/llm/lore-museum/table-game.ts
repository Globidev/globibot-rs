import * as THREE from 'three';
import type { CasinoTable } from './casino';
import type { Spot } from './geometry';

export type TableName = 'billiards' | 'foosball' | 'claw' | 'bowling' | 'shooting' | CasinoTable;

/** A table in the house that people play at, seen from above by who does */
export type TableGame = {
  group: THREE.Group;
  /** Null when we aren't one of the players: where we stand otherwise */
  spot: () => { x: number; z: number; yaw: number } | null;
  /** `keys` go from -1 to 1. Gives what we aim at, for the others to see */
  update: (seconds: number, keys: [right: number, forward: number]) => THREE.Vector3 | null;
  /** Where the pointer is on the table, in meters from its middle */
  pointAt: (x: number, z: number) => void;
  press: () => void;
  release: () => void;
  view: (fov: number, aspect: number) => TableView;
  /** Where a ray from the camera meets the table */
  toTable: (ray: THREE.Ray) => { x: number; z: number } | null;
  isNear: (x: number, z: number) => boolean;
};

export type TableView = { eye: THREE.Vector3; yaw: number; pitch: number; near: number };

const PITCH = -1.25;

/** From above: on a phone held upright, the table is upright too */
export function viewFromAbove(
  { x, z }: Spot,
  height: number,
  [length, width]: [number, number],
  fov: number,
  aspect: number
): TableView {
  const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const isUpright = aspect < 1;
  const [across, along] = isUpright ? [width, length] : [length, width];
  // Its far side looks smaller, and the buttons are under it
  const [room, shift] = isUpright ? [1.5, 0.17] : [1.25, 0.1];
  const distance = Math.max(across / 2 / (half * aspect), ((along / 2) * room) / half);
  const back = distance * Math.cos(PITCH) + along * shift;
  return {
    eye: new THREE.Vector3(
      x - (isUpright ? back : 0),
      height - distance * Math.sin(PITCH),
      z + (isUpright ? 0 : back)
    ),
    yaw: isUpright ? -Math.PI / 2 : 0,
    pitch: PITCH,
    // Lamps hang lower than our eyes on upright screens: only what's under them is drawn
    near: Math.max(0.05, distance - 0.75)
  };
}

export function onTable({ x, z }: Spot, height: number, ray: THREE.Ray) {
  const { origin, direction } = ray;
  if (direction.y >= 0) return null;
  const distance = (height - origin.y) / direction.y;
  return {
    x: origin.x + direction.x * distance - x,
    z: origin.z + direction.z * distance - z
  };
}
