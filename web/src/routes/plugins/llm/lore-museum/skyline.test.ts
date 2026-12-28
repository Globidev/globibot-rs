import { expect, it } from 'vitest';
import { STUDIO, TERRACE } from './house';
import { NEIGHBORS, TOWERS } from './skyline';

it('has towers where the signs and the pigeon are', () => {
  const at = (x: number, z: number) => TOWERS.find((tower) => tower.x === x && tower.z === z);
  for (const [x, z] of [
    [-21, 88],
    [31, 88],
    [83, 36],
    [-99, 36],
    [31, -94]
  ]) {
    // Signs are in front of a wall this wide
    expect(at(x, z)).toMatchObject({ width: 17, depth: 17, height: 60 });
  }
  // The roof is where the pigeon lands
  expect(at(109, 62)!.height - 42).toBe(18);
});

it('leaves the house on its own, below its terrace', () => {
  expect(NEIGHBORS.filter(({ isDriveIn }) => isDriveIn)).toMatchObject([{ x: 57, z: 36, top: -6 }]);
  for (const { x, z, top } of NEIGHBORS) {
    expect(top).toBeLessThan(-5);
    expect(Math.abs(x) < TERRACE.right && z > -15 && z < TERRACE.south).toBe(false);
    expect(x > 0 && x < STUDIO.right && Math.abs(z) < STUDIO.south).toBe(false);
  }
});
