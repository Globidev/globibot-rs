// The big remote on the wall, next to the TV of the cinema: a click opens `RemotePanel.svelte`, with
// what the couches have under the TV
import * as THREE from 'three';
import { box, buildNamePlate, mergeBoxes, setTarget } from './furniture';
import { TVS } from './house';
import { cylinder, glow } from './living-room';

const { place: tv } = TVS[0];
/**
 * Between the TV and the elevator. Deeper than where the cinema puts its shade and its halo
 * (`cinema.ts`), or they'd flicker on it
 */
const REMOTE = { x: 3.75, y: 2.65, width: 0.62, height: 1.75, depth: 0.18 };
/** From the second row of couches too */
const REACH = 14;

export const isNearRemote = (x: number, z: number) => Math.hypot(x - REMOTE.x, z - tv.z) < REACH;

export function createRemote() {
  const { width, height, depth } = REMOTE;
  const front = depth + 0.012;
  const button = (x: number, y: number, radius: number, color: number) => {
    const disc = cylinder(radius, radius, 0.025, [x, y, depth], color);
    disc.rotation.x = Math.PI / 2;
    return disc;
  };
  const solid = mergeBoxes([
    box([width, height - width, depth], [0, 0, depth / 2], 0x27272a),
    // Round ends
    ...[-1, 1].map((side) => {
      const end = cylinder(width / 2, width / 2, depth, [0, 0, depth / 2], 0x27272a);
      end.position.y = (side * (height - width)) / 2;
      end.rotation.x = Math.PI / 2;
      return end;
    }),
    // The numbers
    ...Array.from({ length: 9 }, (_, i) =>
      button(((i % 3) - 1) * 0.15, 0.32 - Math.floor(i / 3) * 0.15, 0.05, 0xd4d4d8)
    ),
    // Volume and channels
    ...[-0.13, 0.13].map((x) => box([0.1, 0.3, 0.04], [x, -0.32, depth], 0x52525b))
  ]);
  // Lit, to be found in the dark of a movie
  const lit = (x: number, y: number, radius: number, color: number) => {
    const disc = glow(new THREE.CircleGeometry(radius, 24), { color });
    disc.position.set(x, y, front + 0.004);
    return disc;
  };
  const power = lit(0, 0.62, 0.075, 0xef4444);
  const colors = [0xef4444, 0x22c55e, 0xfacc15, 0x3b82f6].map((color, i) =>
    lit((i - 1.5) * 0.12, -0.6, 0.035, color)
  );
  const plate = buildNamePlate(1.3, 'Remote', 'Click it to pick what is on');
  plate.position.set(0, -height / 2 - 0.3, 0.02);

  const group = new THREE.Group();
  group.position.set(REMOTE.x, REMOTE.y, tv.z);
  group.add(solid, power, ...colors, plate);
  setTarget(group, { type: 'remote' });
  return group;
}
