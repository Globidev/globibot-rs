// Where the jukebox of each floor is. They look the same (`jukebox.ts`), and each has its own music
import { GROUNDS } from './arena';
import { LANDING } from './bedrooms';
import { footprint, HUB_SIZE, MUSEUM_Z, type Rect } from './city';
import type { Spot } from './geometry';
import { JUKEBOX, JUKEBOX_SPOT } from './house';
import { MALL_Z, STREET } from './mall';

export const JUKEBOXES: Record<'bedrooms' | 'house' | 'museum' | 'arena' | 'mall', Spot> = {
  // Next to the elevator
  bedrooms: { x: -4, y: 0, z: LANDING.north, rotationY: 0 },
  house: JUKEBOX_SPOT,
  // Between an avenue and a drawing
  museum: { x: -4.85, y: 0, z: MUSEUM_Z - HUB_SIZE / 2, rotationY: 0 },
  arena: { x: 3.4, y: 0, z: GROUNDS.north, rotationY: 0 },
  // On the way from the platform to the shops
  mall: { x: STREET.right, y: 0, z: MALL_Z - 9.7, rotationY: -Math.PI / 2 }
};
export const JUKEBOX_FURNITURE: Rect[] = Object.values(JUKEBOXES).map((spot) =>
  footprint(spot, JUKEBOX.width, JUKEBOX.depth)
);

const REACH = 2.4;
export const isNearJukebox = (x: number, z: number) =>
  Object.values(JUKEBOXES).some((spot) => {
    const front = {
      x: spot.x + JUKEBOX.depth * Math.sin(spot.rotationY),
      z: spot.z + JUKEBOX.depth * Math.cos(spot.rotationY)
    };
    return Math.hypot(x - front.x, z - front.z) < REACH;
  });
