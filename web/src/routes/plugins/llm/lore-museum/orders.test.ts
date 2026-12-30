import { expect, it } from 'vitest';
import { butlerAt, ROUND_SECONDS } from './butler';
import { canStandOnFloors, floorAt, isFurnitureAt } from './floors';
import { HOUSE_ZONES } from './house';
import {
  createErrand,
  DISHES,
  errandLine,
  KITCHENS,
  orderedBy,
  orderShout,
  presentFor,
  statusLine,
  type Order
} from './orders';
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

it('has each of them bring it wherever people are, and go back', () => {
  for (const [dish, { cook }] of DISHES.entries()) {
    const kitchen = KITCHENS[cook];
    const ordered = { ...order, dish };
    for (const [start, zone] of HOUSE_ZONES.entries()) {
      const errand = createErrand(cook);
      // The butler from different parts of his round, also upstairs
      let clock = (start / HOUSE_ZONES.length) * ROUND_SECONDS;
      const usual = () => {
        if (kitchen.counter) return kitchen.counter.at;
        const at = butlerAt(clock);
        return floorAt(at) === 'house' ? at : null;
      };
      let seconds = 0;
      let before: { x: number; z: number } | null = null;
      const jumps: unknown[] = [];
      const step = (isOrdered: boolean, customer: { x: number; z: number } | null) => {
        seconds += 0.05;
        clock += 0.05;
        const delivery = isOrdered ? { order: ordered, firstSince: 0, customer } : null;
        const state = errand.update(0.05, seconds * 1000, delivery, usual());
        if (state && before && Math.hypot(state.x - before.x, state.z - before.z) > 0.3)
          jumps.push(state);
        before = state;
        return state;
      };
      const found = [cook, zone.name];
      let state = step(true, zone);
      while (state?.doing !== 'serving' && seconds < 60) state = step(true, zone);
      expect([...found, state?.doing, state?.count]).toEqual([
        ...found,
        'serving',
        DISHES[dish].count
      ]);
      const servedAt = seconds;
      while (step(false, null) && seconds < servedAt + 90) /* back */ ;
      expect([...found, seconds < servedAt + 90, jumps]).toEqual([...found, true, []]);
    }
  }
}, 30_000);

it('lets them out from behind their counter', () => {
  for (const { counter } of [KITCHENS.bossman, KITCHENS.sal]) {
    expect(counter.isBehind(counter.at)).toBe(true);
    const { x, z } = counter.out.at(-1)!;
    expect([x, z, canStandOnFloors([], x, z), isFurnitureAt(x, z)]).toEqual([x, z, true, false]);
  }
});

it('waits at the shop for someone who left the house', () => {
  const errand = createErrand('bossman');
  let state;
  for (let i = 0; i < 800; i++) {
    state = errand.update(
      0.05,
      i * 50,
      { order, firstSince: 0, customer: null },
      KITCHENS.bossman.counter.at
    );
  }
  expect(state).toMatchObject({ doing: 'waiting', yaw: null });
  expect(orderShout(order)).toBe("NUMBER 47! TWO LARGE. DON'T ASK, EXTRA CHILLI, FOR ZELDA!");
});

it('tells on the phone what he is doing, and for whom', () => {
  expect(statusLine(null, null, 1)).toContain('Nobody');
  expect(statusLine('cooking', order, 2)).toBe('The bossman is making number 47, for Zelda.');
  expect(statusLine('bringing', order, 1)).toBe('Number 47 is on its way to you.');
  expect(statusLine('waiting', order, 1)).toContain('Go back');
});

it('says who makes what', () => {
  const pizza = { ...order, dish: 5 };
  const champagne = { ...order, dish: 6 };
  expect(statusLine('cooking', pizza, 2)).toBe('Sal is making number 47, for Zelda.');
  expect(errandLine('serving', champagne)).toContain('champagne');
  // From someone's newer version
  expect(errandLine('serving', { ...order, dish: 15 })).toBe('THERE YOU GO, BOSS!');
});

it('tells orders for someone else from our own', () => {
  const from = { user_id: '2', username: 'Bob' } as Order['member'];
  // To Zelda (1) from Bob (2), then one of an older plugin
  const present: Order = { ...order, by: 2, from };
  const own: Order = { ...order, number: 48, customer: 3 };
  const queue = [present, own];
  expect(orderedBy(queue, 2)).toBe(present);
  expect(orderedBy(queue, 1)).toBeUndefined();
  expect(orderedBy(queue, 3)).toBe(own);
  expect(presentFor(queue, 1)).toBe(present);
  expect(presentFor(queue, 3)).toBeUndefined();
  expect(orderShout(present)).toContain('FOR ZELDA, FROM BOB!');
  for (const dish of [0, 5, 6])
    expect(errandLine('serving', { ...present, dish })!.toLowerCase()).toContain('bob');
});
