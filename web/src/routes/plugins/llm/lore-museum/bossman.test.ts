import { expect, it } from 'vitest';
import { bossmanAt, ROUND_SECONDS } from './bossman';
import { canStandInHall, FOUNTAIN_RADIUS, isFurnitureAt, layoutCity, SHOP_SPOT } from './city';

it('walks the bossman around the hub and back to his shop, without bumping into anything', () => {
  // The smallest one
  const { streets } = layoutCity([]);
  let before = bossmanAt(0);
  expect(before.stop).toBe(0);
  for (let seconds = 0; seconds <= 2 * ROUND_SECONDS; seconds += 0.1) {
    const at = bossmanAt(seconds);
    // No jumps, also from one round to the next
    expect(Math.hypot(at.x - before.x, at.z - before.z)).toBeLessThan(0.2);
    expect(canStandInHall(streets, at.x, at.z)).toBe(true);
    expect(Math.hypot(at.x, at.z)).toBeGreaterThan(FOUNTAIN_RADIUS + 0.5);
    const isInShop = Math.hypot(at.x - SHOP_SPOT.x, at.z - SHOP_SPOT.z) < 4.5;
    expect(!isInShop && isFurnitureAt(at.x, at.z)).toBe(false);
    before = at;
  }
});
