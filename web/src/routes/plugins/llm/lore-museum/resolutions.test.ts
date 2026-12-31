import { expect, it } from 'vitest';
import { RESOLUTION_BOARD } from './house';
import { gridFor, isAtResolutions, pickResolutions, type Resolution } from './resolutions';

it('has a place for everyone, then for the latest', () => {
  const all = Array.from(
    { length: 80 },
    (_, i): Resolution => ({
      member: { user_id: `${i}`, username: 'Alice', avatar_url: null },
      text: 'More doners',
      written_at: i
    })
  );
  for (let count = 0; count <= all.length; count++) {
    const picked = pickResolutions(all.slice(0, count));
    const [columns, rows] = gridFor(picked.length);
    expect(columns * rows).toBeGreaterThanOrEqual(picked.length);
    if (count > 0) expect(picked.some(({ written_at }) => written_at === count - 1)).toBe(true);
  }
});

it('is read from inside the house', () => {
  const { x, z } = RESOLUTION_BOARD;
  expect(isAtResolutions({ x, z: z - 1.5 })).toBe(true);
  expect(isAtResolutions({ x, z: z + 1 })).toBe(false);
  expect(isAtResolutions({ x: 0, z: 10.4 })).toBe(false);
});
