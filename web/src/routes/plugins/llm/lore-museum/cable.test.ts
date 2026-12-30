import * as THREE from 'three';
import { expect, it } from 'vitest';
import { airingOn, byOurClock, loudnessAt, nextOn, zap, type Channel, type Show } from './cable';
import { transformTo } from './cable-screen';

const show = (start_ms: number, from_ms = 0): Show => ({
  start_ms,
  length_ms: 1000,
  from_ms,
  url: '',
  item: 'a',
  title: `At ${start_ms}`,
  year: null
});
const channel: Channel = { id: 'a', name: 'A', dial: 2, shows: [show(0), show(1500, 4000)] };

it('knows what is on, and where in the video', () => {
  expect(airingOn(channel, 250)).toEqual({ show: channel.shows[0], at: 0.25 });
  // A break, then the next one
  expect(airingOn(channel, 1200)).toBeNull();
  expect(nextOn(channel, 1200)).toBe(channel.shows[1]);
  expect(airingOn(channel, 1600)?.at).toBe(4.1);
  expect(airingOn(undefined, 0)).toBeNull();
  // Our clock is 10 s ahead
  expect(airingOn(byOurClock([channel], 10_000)[0], 10_250)?.at).toBe(0.25);
});

it('gets louder on the way to the TV', () => {
  expect([0, 6, 16, 40].map(loudnessAt)).toEqual([1, 1, 0, 0]);
  expect(loudnessAt(9)).toBeGreaterThan(loudnessAt(12));
});

it('goes around the channels', () => {
  const channels = ['a', 'b', 'c'].map((id) => ({ ...channel, id }));
  expect([zap(channels, 'c', 1), zap(channels, 'a', -1), zap(channels, 'a', 1)]).toEqual([
    'a',
    'c',
    'b'
  ]);
});

it('puts the player where the TV is on the page', () => {
  const camera = new THREE.PerspectiveCamera(70, 1200 / 800, 0.1, 100);
  camera.position.set(3, 1.6, 5);
  camera.rotation.set(-0.1, 0.4, 0, 'YXZ');
  camera.updateMatrixWorld();
  const tv = new THREE.Object3D();
  tv.position.set(-1, 2.5, -8);
  tv.rotation.y = 0.3;
  tv.scale.set(5.12, 2.88, 1);
  tv.updateMatrixWorld();
  const page = { width: 1200, height: 800 };
  const matrix = transformTo(tv.matrixWorld, camera, page, { width: 1280, height: 720 });
  for (const [x, y] of [
    [0, 0],
    [1280, 0],
    [1280, 720],
    [640, 360]
  ]) {
    const seen = new THREE.Vector3(x / 1280 - 0.5, 0.5 - y / 720, 0)
      .applyMatrix4(tv.matrixWorld)
      .project(camera);
    const put = new THREE.Vector3(x, y, 0).applyMatrix4(matrix);
    expect(put.x).toBeCloseTo((seen.x / 2 + 0.5) * 1200, 3);
    expect(put.y).toBeCloseTo((0.5 - seen.y / 2) * 800, 3);
  }
  // Browsers show nothing when it can't be undone
  expect(Math.abs(matrix.determinant())).toBeGreaterThan(0);
});
