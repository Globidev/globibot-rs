import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import {
  addTo,
  COLORS,
  createPenLine,
  isNearBoard,
  PIXELS,
  placeOnBoard,
  pointOnBoard,
  type Line,
  type Stroke
} from './whiteboard';
import { HOUSE_ZONES } from './house';

it('draws where people point', () => {
  const eye = new THREE.Vector3(35, 1.65, 4);
  for (const at of [
    { x: 0, y: 0 },
    { x: 4000, y: 300 },
    { x: PIXELS.width, y: PIXELS.height }
  ]) {
    const direction = placeOnBoard(at).sub(eye).normalize();
    // A bit inside of the edges
    const ray = new THREE.Ray(eye, direction.lerp(new THREE.Vector3(1, 0, 0), 1e-6).normalize());
    const found = pointOnBoard(ray)!;
    expect(Math.hypot(found.x - at.x, found.y - at.y)).toBeLessThan(1.5);
  }
  // Behind us, and above it
  expect(pointOnBoard(new THREE.Ray(eye, new THREE.Vector3(-1, 0, 0)))).toBeNull();
  expect(pointOnBoard(new THREE.Ray(eye, new THREE.Vector3(1, 1, 0).normalize()))).toBeNull();
  const zone = HOUSE_ZONES.find(({ name }) => name === 'Whiteboard')!;
  expect(isNearBoard(zone.x, zone.z)).toBe(true);
  // Same count in the llm plugin
  expect(COLORS.length).toBe(12);
});

it('sends lines in parts that fit in a message', () => {
  const sent: (Line & { is_new: boolean })[] = [];
  const line = createPenLine({ color: 11, width: 90 }, (part) => sent.push(part), 0);
  for (let i = 0; i < 200; i++) line.add({ x: 4000, y: 100 + i * 4 });
  // Too close to the last one
  expect(line.add({ x: 4000, y: 100 + 199 * 4 + 1 })).toBeNull();
  line.finish();
  expect(sent.map(({ is_new }) => is_new)).toEqual([true, false, false]);
  expect(sent.flatMap(({ points }) => points).length).toBe(400);
  for (const part of sent) {
    expect(JSON.stringify({ type: 'draw', line: part }).length).toBeLessThan(1024);
  }
  const ondraw = vi.fn();
  const slow = createPenLine({ color: 1, width: 5 }, ondraw, 0);
  slow.add({ x: 1, y: 1 });
  slow.update(50);
  expect(ondraw).not.toHaveBeenCalled();
  slow.update(100);
  slow.update(200);
  expect(ondraw).toHaveBeenCalledOnce();
});

it('adds what others draw once', () => {
  const strokes: Stroke[] = [];
  const stroke = { id: 1, by: '1', color: 1, width: 5, points: [1, 2] };
  const more = { stroke: { ...stroke, points: [3, 4] }, from: 2, artist: null };
  // Its start was before we came, and it's gone
  expect(addTo(strokes, more)).toBeNull();
  expect(addTo(strokes, { stroke, from: 0, artist: null })?.points).toEqual([1, 2]);
  // From where it was
  expect(addTo(strokes, more)?.points).toEqual([1, 2, 3, 4]);
  // It was in the board we got already
  expect(addTo(strokes, more)).toBeNull();
  expect(strokes[0].points).toEqual([1, 2, 3, 4]);
});
