// What people order at the bossman's shop, and how he brings it to them. The llm plugin has the
// queue
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { createWalker, findWay } from './way';

/** Same as `View` in `orders.rs` of the llm plugin */
export type Orders = { queue: Order[]; first_for_ms: number };
export type Order = {
  number: number;
  // A visitor
  customer: number;
  member: DiscordMember;
  dish: number;
  sauce: number;
};
/** By the clock of the page */
export type OrdersNow = { queue: Order[]; firstSince: number };

/** Sent by index: only ever add some at the end */
export const DISHES = [
  { name: 'Large doner', count: 1 },
  { name: 'Small doner', count: 1 },
  { name: 'Lore wrap', count: 1 },
  { name: 'Cheesy chips', count: 1 },
  { name: "Two large. Don't ask", count: 2 }
];
export const SAUCES = ['Chilli', 'Garlic mayo', 'Both', 'None'];
const SAUCE_SHOUTS = ['EXTRA CHILLI', 'GARLIC MAYO', 'ALL THE SAUCE', 'NO SAUCE, SOMEHOW'];

// Same in the llm plugin
export const COOK_MS = 6000;
export const BIN_MS = 90_000;

/** What he says when he starts doing something else */
export function errandLine(doing: Doing, order: Order | null): string | null {
  if (doing === 'returning' || !order) return null;
  if (doing === 'cooking') return `COMING UP, ${order.member.username.toUpperCase()}!`;
  if (doing === 'serving') return 'THERE YOU GO, BOSS!';
  return orderShout(order);
}

export function orderShout({ number, dish, sauce, member }: Order): string {
  // Someone's newer version may have more of them
  const name = (DISHES[dish] ?? DISHES[0]).name.toUpperCase();
  return `NUMBER ${number}! ${name}, ${SAUCE_SHOUTS[sauce] ?? SAUCE_SHOUTS[0]}, FOR ${member.username.toUpperCase()}!`;
}

/** On the phones. `first` is the order he's on, null without any */
export function statusLine(doing: Doing | null, first: Order | null, ownId: number | null): string {
  if (!first) return "Nothing on the grill. He's walking around the house.";
  const isOurs = first.customer === ownId;
  const name = isOurs ? 'you' : first.member.username;
  if (doing === 'bringing' || doing === 'serving')
    return `Number ${first.number} is on its way to ${name}.`;
  if (doing === 'waiting') {
    return isOurs
      ? 'Yours is ready, but he only walks around the ground floor and the terrace. Go back there.'
      : `Number ${first.number} is ready. He's waiting for ${name} to come back.`;
  }
  return `He's making number ${first.number}, for ${name}.`;
}

export type Doing = 'cooking' | 'bringing' | 'waiting' | 'serving' | 'returning';
type Point = { x: number; z: number };

export const HURRY = 5;
const REACH = 1.9;
/** Behind the counter, and the way out of there: it counts as furniture */
const COUNTER: Point = { x: 22.9, z: -8.6 };
const COUNTER_END: Point = { x: 22.9, z: -6.2 };
export const SHOP_EXIT: Point = { x: 20.2, z: -5.9 };
const isBehindCounter = ({ x, z }: Point) => x > 21.4 && z > -11.9 && z < -5.3;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** To the counter and out of it too */
function wayTo(from: Point, to: Point): Point[] {
  const out = isBehindCounter(from) ? [COUNTER_END, SHOP_EXIT] : [];
  if (isBehindCounter(to)) {
    return isBehindCounter(from) ? [to] : [...findWay(from, SHOP_EXIT), COUNTER_END, to];
  }
  return [...out, ...findWay(out.length > 0 ? SHOP_EXIT : from, to)];
}

export type Delivery = {
  order: Order;
  firstSince: number;
  // Null when they aren't on this floor
  customer: Point | null;
};

/**
 * The bossman while there are orders, then until he's back on his usual round. Every page walks him
 * by itself: he may not be exactly at the same place for everyone
 */
export function createErrand() {
  let at: Point | null = null;
  const walker = createWalker(HURRY, wayTo);
  // The number of the order he has in his hands
  let carried: number | null = null;

  function walk(seconds: number, to: Point): number | null {
    if (!at) return null;
    const { x, z, yaw } = walker.walk(seconds, at, to);
    at = { x, z };
    return yaw;
  }

  return {
    /**
     * `usual` is where his round is now. Null when he's on it. `yaw` is null when he stands still
     */
    update(seconds: number, now: number, delivery: Delivery | null, usual: Point) {
      if (!delivery) {
        carried = null;
        if (!at) return null;
        const yaw = walk(seconds, usual);
        if (distance(at, usual) < 0.8) at = null;
        return at && { ...at, yaw, doing: 'returning' as const };
      }
      at ??= { x: usual.x, z: usual.z };
      const { order, firstSince, customer } = delivery;
      if (carried !== order.number) {
        const yaw = walk(seconds, COUNTER);
        const isThere = distance(at, COUNTER) < 0.1;
        if (isThere && now - firstSince >= COOK_MS) carried = order.number;
        return { ...at, yaw, doing: 'cooking' as const };
      }
      if (customer && distance(at, customer) < REACH) {
        // For the next steps to start from here
        walker.stop();
        return { ...at, yaw: null, doing: 'serving' as const };
      }
      const yaw = walk(seconds, customer ?? SHOP_EXIT);
      // As close as he can get, e.g. to someone in the pool
      const isStuck = customer !== null && walker.isThere() && distance(at, customer) < 4;
      if (isStuck) return { ...at, yaw: null, doing: 'serving' as const };
      return { ...at, yaw, doing: customer ? ('bringing' as const) : ('waiting' as const) };
    }
  };
}
