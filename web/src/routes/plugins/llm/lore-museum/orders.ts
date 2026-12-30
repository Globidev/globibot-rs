// What people order, at the bossman's shop or with their phone, and how whoever makes it brings it
// to them. The llm plugin has the queue: one for everyone who cooks, one order after the other
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { CHAMPAGNE, PIZZA } from './accessories';
import { inFrontOf } from './bedrooms';
import { inFrontOfCabin } from './floors';
import { PIZZERIA, PIZZERIA_SPOT } from './house';
import { createWalker, findWay } from './way';

/** Same as `View` in `orders.rs` of the llm plugin */
export type Orders = { queue: Order[]; first_for_ms: number; has_presents?: boolean };
export type Order = {
  number: number;
  // The visitor who gets it
  customer: number;
  member: DiscordMember;
  // The visitor who ordered it, and who they are when it's for someone else. Older plugins only had
  // people order for themselves
  by?: number;
  from?: DiscordMember | null;
  dish: number;
  sauce: number;
};
/** By the clock of the page */
export type OrdersNow = { queue: Order[]; firstSince: number; hasPresents: boolean };

/** What they ordered, for themselves or someone else. One at a time */
export const orderedBy = (queue: Order[], id: number | null) =>
  queue.find(({ by, customer }) => (by ?? customer) === id);
/** What someone sends them. One at a time too */
export const presentFor = (queue: Order[], id: number | null) =>
  queue.find(({ customer, from }) => customer === id && from);

export const emojiOfDish = (order: Order) =>
  COOKS.find(({ cook }) => cook === dishOf(order).cook)!.emoji;

/** Who makes it, and brings it */
export type Cook = 'bossman' | 'sal' | 'butler';
export const COOKS: { cook: Cook; name: string; food: string; emoji: string }[] = [
  { cook: 'bossman', name: 'The bossman', food: 'Doner', emoji: '🥙' },
  { cook: 'sal', name: 'Sal', food: 'Pizza', emoji: '🍕' },
  { cook: 'butler', name: 'Sir Globington', food: 'Champagne', emoji: '🥂' }
];

/** `snack` is what's in our hand then, by index in `SNACKS`. Null for `count` doners */
type Dish = { name: string; cook: Cook; count: number; snack: number | null };
const doner = (name: string, count = 1): Dish => ({ name, cook: 'bossman', count, snack: null });
/** Sent by index: only ever add some at the end. The llm plugin takes 16 */
export const DISHES: Dish[] = [
  doner('Large doner'),
  doner('Small doner'),
  doner('Lore wrap'),
  doner('Cheesy chips'),
  doner("Two large. Don't ask", 2),
  { name: 'Pizza slice', cook: 'sal', count: 1, snack: PIZZA },
  { name: 'Glass of champagne', cook: 'butler', count: 1, snack: CHAMPAGNE }
];
// Someone's newer version may have more of them
export const dishOf = ({ dish }: Order): Dish => DISHES[dish] ?? DISHES[0];
export const SAUCES = ['Chilli', 'Garlic mayo', 'Both', 'None'];
const SAUCE_SHOUTS = ['EXTRA CHILLI', 'GARLIC MAYO', 'ALL THE SAUCE', 'NO SAUCE, SOMEHOW'];

// Same in the llm plugin
export const COOK_MS = 6000;
export const BIN_MS = 90_000;

/** What they say when they start doing something else */
export function errandLine(doing: Doing, order: Order | null): string | null {
  if (doing === 'returning' || !order) return null;
  const { username } = order.member;
  const from = order.from?.username;
  const lines: Record<Cook, Record<Exclude<Doing, 'returning'>, string>> = {
    bossman: {
      cooking: from
        ? `ONE FOR ${username.toUpperCase()}, FROM ${from.toUpperCase()}! COMING UP!`
        : `COMING UP, ${username.toUpperCase()}!`,
      bringing: orderShout(order),
      waiting: orderShout(order),
      serving: from ? `FROM ${from.toUpperCase()}, BOSS!` : 'THERE YOU GO, BOSS!'
    },
    sal: {
      cooking: from
        ? `One slice for ${username}, from ${from}! What a mensch!`
        : `One slice for ${username}! Sit, sit, I'll come to you!`,
      bringing: `Hot slice, comin' through! ${username}!`,
      waiting: `Where'd ${username} go? It's gettin' cold!`,
      serving: from
        ? `That's from ${from}, sweetheart. Say thank you!`
        : 'There you go, sweetheart. Fold it!'
    },
    butler: {
      cooking: from
        ? `A glass for ${username}, on behalf of ${from}. How very civilised.`
        : `A glass for ${username}. Naturally.`,
      bringing: `Champagne for ${username}. Do not get up.`,
      waiting: `${username} appears to have left. I shall wait. I am good at it.`,
      serving: from
        ? `Champagne, with the compliments of ${from}.`
        : 'Your champagne. Do mind the upholstery.'
    }
  };
  return lines[dishOf(order).cook][doing];
}

/** Nobody came for it */
export function binLine(order: Order): string {
  const lines: Record<Cook, string> = {
    bossman: `NUMBER ${order.number} IS IN THE BIN!`,
    sal: `Number ${order.number} goes to the pigeon!`,
    butler: `Number ${order.number} was drunk by the staff. By me.`
  };
  return lines[dishOf(order).cook];
}

export function orderShout(order: Order): string {
  const { number, sauce, member, from } = order;
  const sender = from ? `, FROM ${from.username.toUpperCase()}` : '';
  const name = dishOf(order).name.toUpperCase();
  return `NUMBER ${number}! ${name}, ${SAUCE_SHOUTS[sauce] ?? SAUCE_SHOUTS[0]}, FOR ${member.username.toUpperCase()}${sender}!`;
}

/** On the phones. `first` is the order that's being made or brought, null without any */
export function statusLine(doing: Doing | null, first: Order | null, ownId: number | null): string {
  if (!first) return 'Nobody is waiting for anything.';
  const isOurs = first.customer === ownId;
  const name = isOurs ? 'you' : first.member.username;
  if (doing === 'bringing' || doing === 'serving')
    return `Number ${first.number} is on its way to ${name}.`;
  if (doing === 'waiting') {
    return isOurs
      ? 'Yours is ready, but they only deliver on the ground floor and the terrace. Go back there.'
      : `Number ${first.number} is ready, waiting for ${name} to come back.`;
  }
  const { cook } = dishOf(first);
  const who = COOKS.find((one) => one.cook === cook)!.name;
  return `${who} is making number ${first.number}, for ${name}.`;
}

export type Doing = 'cooking' | 'bringing' | 'waiting' | 'serving' | 'returning';
type Point = { x: number; z: number };

const REACH = 1.9;

type Kitchen = {
  speed: number;
  // Null for the butler, who has it all on his tray
  counter: {
    at: Point;
    // The way out from behind it: it counts as furniture. They wait at the end for who left
    out: Point[];
    isBehind: (point: Point) => boolean;
  } | null;
};
export const KITCHENS = {
  bossman: {
    speed: 5,
    counter: {
      at: { x: 22.9, z: -8.6 },
      out: [
        { x: 22.9, z: -6.2 },
        { x: 20.2, z: -5.9 }
      ],
      isBehind: ({ x, z }) => x > 21.4 && z > -11.9 && z < -5.3
    }
  },
  sal: {
    speed: 4.5,
    counter: {
      at: inFrontOf(PIZZERIA_SPOT, 0, 1.2),
      out: [inFrontOf(PIZZERIA_SPOT, -PIZZERIA.width / 2 - 0.6, 1.2)],
      isBehind: ({ x, z }) =>
        x < PIZZERIA_SPOT.x + PIZZERIA.depth && Math.abs(z - PIZZERIA_SPOT.z) < PIZZERIA.width / 2
    }
  },
  // He doesn't run
  butler: { speed: 3, counter: null }
} satisfies Record<Cook, Kitchen>;
/** Where the butler comes from, and goes back to, when his round is on another floor */
const ELEVATOR: Point = inFrontOfCabin('house');

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** To their counter and out of it too */
function wayFrom(counter: Kitchen['counter']) {
  if (!counter) return findWay;
  const { out, isBehind } = counter;
  const exit = out[out.length - 1];
  return (from: Point, to: Point): Point[] => {
    if (isBehind(to)) {
      return isBehind(from) ? [to] : [...findWay(from, exit), ...out.slice(0, -1).toReversed(), to];
    }
    return isBehind(from) ? [...out, ...findWay(exit, to)] : findWay(from, to);
  };
}

export type Delivery = {
  order: Order;
  firstSince: number;
  // Null when they aren't on this floor
  customer: Point | null;
};

/** Someone who's bringing an order. `yaw` is null when they stand still */
export type Errand = Point & { yaw: number | null; doing: Doing; count: number };

/**
 * Whoever cooks while there's an order for them, then until they're back where they usually are.
 * Every page walks them by itself: they may not be exactly at the same place for everyone
 */
export function createErrand(cook: Cook) {
  const { speed, counter }: Kitchen = KITCHENS[cook];
  let at: Point | null = null;
  const walker = createWalker(speed, wayFrom(counter));
  // The number of the order in their hands
  let carried: number | null = null;

  function walk(seconds: number, to: Point): number | null {
    if (!at) return null;
    const { x, z, yaw } = walker.walk(seconds, at, to);
    at = { x, z };
    return yaw;
  }

  return {
    /**
     * `usual` is where they are without orders, null on another floor. Gives null when that's
     * where they should be shown
     */
    update(
      seconds: number,
      now: number,
      delivery: Delivery | null,
      usual: Point | null
    ): Errand | null {
      const home = usual ?? ELEVATOR;
      if (!delivery) {
        carried = null;
        if (!at) return null;
        const yaw = walk(seconds, home);
        // Who has a round goes on with it
        if (distance(at, home) < (counter ? 0.05 : 0.8)) at = null;
        return at && { ...at, yaw, doing: 'returning', count: 0 };
      }
      at ??= { x: home.x, z: home.z };
      const { order, firstSince, customer } = delivery;
      if (carried !== order.number) {
        const yaw = counter ? walk(seconds, counter.at) : null;
        const isThere = !counter || distance(at, counter.at) < 0.1;
        if (isThere && now - firstSince >= COOK_MS) carried = order.number;
        return { ...at, yaw, doing: 'cooking', count: 0 };
      }
      const { count } = dishOf(order);
      if (customer && distance(at, customer) < REACH) {
        // For the next steps to start from here
        walker.stop();
        return { ...at, yaw: null, doing: 'serving', count };
      }
      const to = customer ?? counter?.out.at(-1);
      const yaw = to ? walk(seconds, to) : null;
      // As close as they can get, e.g. to someone in the pool
      const isStuck = customer !== null && walker.isThere() && distance(at, customer) < 4;
      if (isStuck) return { ...at, yaw: null, doing: 'serving', count };
      return { ...at, yaw, doing: customer ? 'bringing' : 'waiting', count };
    }
  };
}
