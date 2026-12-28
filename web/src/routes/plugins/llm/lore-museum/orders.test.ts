import { expect, it } from 'vitest';
import { bossmanAt, ROUND_SECONDS } from './bossman';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { HOUSE_ZONES } from './house';
import { createErrand, orderShout, statusLine, type Order } from './orders';
import { findWay } from './way';

const order: Order = {
  number: 47,
  customer: 1,
  member: { user_id: '1', username: 'Zelda' } as Order['member'],
  dish: 4,
  sauce: 0
};

it('finds a way from everywhere to everywhere in the house', () => {
  const blocked: unknown[] = [];
  for (const from of HOUSE_ZONES) {
    for (const to of HOUSE_ZONES) {
      let at: { x: number; z: number } = findWay(from, from)[0] ?? from;
      for (const next of findWay(at, to)) {
        const steps = Math.ceil(Math.hypot(next.x - at.x, next.z - at.z) / 0.25);
        for (let i = 1; i <= steps; i++) {
          const x = at.x + ((next.x - at.x) * i) / steps;
          const z = at.z + ((next.z - at.z) * i) / steps;
          // People stay 0.8 m away from walls: he may cut a corner by a bit
          const canStand = [-0.1, 0, 0.1].some(
            (by) => canStandOnFloors([], x + by, z) || canStandOnFloors([], x, z + by)
          );
          const isFree = canStand && !isFurnitureAt(x, z);
          if (!isFree) blocked.push([from.name, to.name, x, z]);
        }
        at = next;
      }
      expect([from.name, to.name, Math.hypot(at.x - to.x, at.z - to.z) < 4]).toEqual([
        from.name,
        to.name,
        true
      ]);
    }
  }
  expect(blocked).toEqual([]);
  // Slow on a busy computer
}, 20_000);

it('cooks, brings it wherever they are, and goes back to his round', () => {
  for (const [start, zone] of HOUSE_ZONES.entries()) {
    const errand = createErrand();
    // From different parts of his round
    let clock = (start / HOUSE_ZONES.length) * ROUND_SECONDS;
    const doing: string[] = [];
    let seconds = 0;
    const step = (isOrdered: boolean, customer: { x: number; z: number } | null) => {
      seconds += 0.05;
      clock += 0.05;
      const delivery = isOrdered ? { order, firstSince: 0, customer } : null;
      const state = errand.update(0.05, seconds * 1000, delivery, bossmanAt(clock));
      if (state && doing.at(-1) !== state.doing) doing.push(state.doing);
      return state;
    };
    while (step(true, zone)?.doing !== 'serving' && seconds < 60) /* on his way */ ;
    expect([zone.name, doing.at(-1), seconds < 35]).toEqual([zone.name, 'serving', true]);
    while (step(false, null) && seconds < 120) /* back */ ;
    expect([zone.name, seconds < 120]).toEqual([zone.name, true]);
  }
});

it('waits at the shop for someone who left the house', () => {
  const errand = createErrand();
  let state;
  for (let i = 0; i < 800; i++) {
    state = errand.update(
      0.05,
      i * 50,
      { order, firstSince: 0, customer: null },
      { x: 0, z: 17.6 }
    );
  }
  expect(state).toMatchObject({ doing: 'waiting', yaw: null });
  expect(orderShout(order)).toBe("NUMBER 47! TWO LARGE. DON'T ASK, EXTRA CHILLI, FOR ZELDA!");
});

it('tells on the phone what he is doing, and for whom', () => {
  expect(statusLine(null, null, 1)).toContain('Nothing');
  expect(statusLine('cooking', order, 2)).toBe("He's making number 47, for Zelda.");
  expect(statusLine('bringing', order, 1)).toBe('Number 47 is on its way to you.');
  expect(statusLine('waiting', order, 1)).toContain('Go back');
});
