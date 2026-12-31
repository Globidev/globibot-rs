import * as THREE from 'three';
import { expect, it } from 'vitest';
import {
  EASEL_PIXELS,
  isNearEasel,
  placeOnEasel,
  pointOnEasel,
  shownPainting,
  type Paintings
} from './easel';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { HOUSE_ZONES } from './house';

const painting = (id: number, is_empty = false) => ({
  id,
  artist: { user_id: `${id}`, username: `Artist ${id}`, avatar_url: null },
  is_empty
});

it('draws where people point', () => {
  const zone = HOUSE_ZONES.find(({ name }) => name === 'Easel')!;
  expect(isNearEasel(zone.x, zone.z)).toBe(true);
  expect(canStandOnFloors([], zone.x, zone.z) && !isFurnitureAt(zone.x, zone.z)).toBe(true);
  const eye = new THREE.Vector3(zone.x + 0.4, 1.65, zone.z);
  for (const at of [
    { x: 3, y: 3 },
    { x: 900, y: 300 },
    { x: EASEL_PIXELS.width - 3, y: EASEL_PIXELS.height - 3 }
  ]) {
    const found = pointOnEasel(new THREE.Ray(eye, placeOnEasel(at).sub(eye).normalize()))!;
    expect(Math.hypot(found.x - at.x, found.y - at.y)).toBeLessThan(1.5);
  }
  expect(pointOnEasel(new THREE.Ray(eye, new THREE.Vector3(0, 0, 1)))).toBeNull();
});

it('shows whoever draws, or everything in turn', () => {
  const list = [painting(1), painting(2), painting(3, true), painting(4)];
  const now = 1_000_000 * 15_000;
  const seen = (paintings: Paintings, drawnAt = new Map<number, number>()) =>
    Array.from({ length: 3 }, (_, i) => {
      const shown = shownPainting(paintings, drawnAt, now + i * 15_000);
      return shown && [shown.painting.id, shown.isBusy];
    });
  expect(seen({ list, open: [] }).map((shown) => shown?.[0])).toEqual([2, 4, 1]);
  // Also when there's nothing on it yet
  const drawnAt = new Map([[3, now - 1000]]);
  expect(seen({ list, open: [3] }, drawnAt)).toEqual(Array(3).fill([3, true]));
  // Who went away with the pen isn't waited for
  drawnAt.set(3, now - 100_000);
  expect(seen({ list, open: [3] }, drawnAt)[0]).toEqual([2, false]);
  expect(seen({ list: [painting(3, true)], open: [] })[0]).toBeNull();
});
