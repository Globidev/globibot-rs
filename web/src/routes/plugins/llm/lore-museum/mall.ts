// The mall, where the train of the terrace goes: a covered shopping street with its station in the
// south, the bank at the other end, and shops on both sides. What it looks like is in
// `mall-shell.ts`, what's sold in `shop.ts`
import { inFrontOf } from './bedrooms';
import { around, footprint, type Rect } from './city';
import type { Spot } from './geometry';
import type { Mirror } from './mirrors';
import { COUNTERS, type Counter } from './shop';

/** The edge of its platform, further than the Arena. North of it is the street */
export const MALL_Z = -4000;

/** Where people wait for the train, whose doors are in the south */
export const MALL_PLATFORM: Rect = { left: -9, right: 9, north: MALL_Z - 7, south: MALL_Z };
export const STREET: Rect = { left: -6, right: 6, north: MALL_Z - 57, south: MALL_Z - 5 };

/** On the square of the station, with the whole street in front */
export const MALL_ARRIVAL = { x: 0, z: MALL_Z - 8.5 };

type Shop = {
  name: string;
  japanese: string;
  color: string;
  /** The middle of the wall in the back. It faces the street */
  back: Spot;
  width: number;
  depth: number;
  /** How wide it's open on the street */
  opening: number;
  /** Its counter, seen from the back: people come to its front. All of it behind is for who works */
  counter: { x: number; width: number; front: number };
};
type Point = { x: number; z: number };

const [ROW_1, ROW_2, ROW_3] = [MALL_Z - 17, MALL_Z - 32, MALL_Z - 47.5];
const SIZE = { width: 9, depth: 6.5, opening: 9 };
const west = (z: number): Spot => ({
  x: STREET.left - SIZE.depth,
  y: 0,
  z,
  rotationY: Math.PI / 2
});
const east = (z: number): Spot => ({
  x: STREET.right + SIZE.depth,
  y: 0,
  z,
  rotationY: -Math.PI / 2
});
export const SHOPS: Record<Counter, Shop> = {
  clothes: {
    ...SIZE,
    name: 'KIMONO & CO',
    japanese: '呉服店',
    color: '#ff3d9a',
    back: west(ROW_1),
    counter: { x: 2.4, width: 2.2, front: 1.7 }
  },
  accessories: {
    ...SIZE,
    name: 'HATS & THINGS',
    japanese: '雑貨屋',
    color: '#fbbf24',
    back: east(ROW_1),
    counter: { x: 0, width: 2.6, front: 1.7 }
  },
  furniture: {
    ...SIZE,
    name: 'TATAMI HOME',
    japanese: '家具屋',
    color: '#4ade80',
    back: west(ROW_2),
    counter: { x: -2.8, width: 2, front: 1.7 }
  },
  capsules: {
    ...SIZE,
    name: 'CAPSULES',
    japanese: 'ガチャガチャ',
    color: '#22d3ee',
    back: east(ROW_2),
    counter: { x: 0, width: 7, front: 0.75 }
  },
  // Across from the ramen
  phones: {
    ...SIZE,
    name: 'MOSHI MOSHI',
    japanese: 'もしもし',
    color: '#b794ff',
    back: west(ROW_3),
    counter: { x: -2.9, width: 2.4, front: 1.7 }
  },
  bank: {
    name: 'BANK OF PIGEON',
    japanese: '鳩銀行',
    color: '#ffd58a',
    back: { x: 0, y: 0, z: STREET.north - 8, rotationY: 0 },
    width: 12,
    depth: 8,
    opening: 7,
    counter: { x: 0, width: 12, front: 3.8 }
  }
};

/** From the middle of the wall in the back of a shop, `z` towards the street */
export const inShop = (shop: Counter, x: number, z: number): Point =>
  inFrontOf(SHOPS[shop].back, x, z);
/** Same, for things turned like the shop, or `turn` more */
export const spotIn = (shop: Counter, x: number, z: number, turn = 0, y = 0): Spot => ({
  ...inShop(shop, x, z),
  y,
  rotationY: SHOPS[shop].back.rotationY + turn
});

/** Between two depths of a shop, `width` wide around `x` */
function partOf(shop: Counter, x: number, width: number, from: number, to: number): Rect {
  const corners = [inShop(shop, x - width / 2, from), inShop(shop, x + width / 2, to)];
  const [xs, zs] = [corners.map((corner) => corner.x), corners.map((corner) => corner.z)];
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    north: Math.min(...zs),
    south: Math.max(...zs)
  };
}
export const shopRect = (shop: Counter): Rect =>
  partOf(shop, 0, SHOPS[shop].width, 0, SHOPS[shop].depth);

export const MALL_AREAS: Rect[] = [
  MALL_PLATFORM,
  STREET,
  ...COUNTERS.map(shopRect),
  // Onto the street
  ...COUNTERS.map((shop) => {
    const { opening, depth } = SHOPS[shop];
    return partOf(shop, 0, opening, depth - 2, depth + 2);
  })
];

/** The one whose counter we're in front of */
export const counterAt = ({ x, z }: Point): Counter | null =>
  COUNTERS.find((shop) => {
    const { back, counter } = SHOPS[shop];
    const [cos, sin] = [Math.cos(back.rotationY), Math.sin(back.rotationY)];
    const [dx, dz] = [x - back.x, z - back.z];
    const across = dx * cos - dz * sin - counter.x;
    const front = dx * sin + dz * cos - counter.front;
    // The one of the bank goes from wall to wall
    return Math.abs(across) < Math.min(counter.width / 2, 3.5) + 0.3 && front > 0 && front < 1.7;
  }) ?? null;

/** In the clothes shop, on the wall on the side of the station */
export const MALL_MIRROR: Mirror = {
  ...spotIn('clothes', -SIZE.width / 2 + 0.06, 3.4, Math.PI / 2, 1.2),
  width: 1.5,
  height: 2.1
};
/** Next to the door of the bank, seen from the street */
export const WANTED_SPOT: Spot = { x: -4.75, y: 1.75, z: STREET.north + 0.07, rotationY: 0 };

export const MANNEQUINS: Spot[] = [1.5, 2.6, 3.7].map((x) => spotIn('clothes', x, 5.7));
export const CLOTHES_RACK = spotIn('clothes', 4.35, 3.6, -Math.PI / 2);
export const DISPLAY_TABLES = [-2.7, 2.7].map((x) => spotIn('accessories', x, 3.9));
/** Of tatami, with what's sold on it */
export const SHOWROOM = { ...spotIn('furniture', 1.9, 0.1), width: 4.8, depth: 3.4 };
export const GIANT_CAPSULES = spotIn('capsules', -3.6, 5.2);
/** Taller than people, towards who comes from the station */
export const GIANT_PHONE = spotIn('phones', 3.4, 5.2, -Math.PI / 4);
export const PHONE_TABLE = { ...spotIn('phones', 0.6, 3.75), width: 2.2, depth: 0.9 };
export const BANK_PIGEON = spotIn('bank', 4.4, 6.6);

/** They face +z, two sit on each */
export const MALL_BENCHES: Spot[] = [
  ...[-7.3, 7.3].map((x) => ({ x, y: 0, z: MALL_PLATFORM.north + 0.5, rotationY: 0 })),
  { x: STREET.left + 0.5, y: 0, z: MALL_Z - 24.5, rotationY: Math.PI / 2 },
  { x: STREET.right - 0.5, y: 0, z: MALL_Z - 24.5, rotationY: -Math.PI / 2 },
  { x: STREET.left + 0.5, y: 0, z: MALL_Z - 54.4, rotationY: Math.PI / 2 }
];
/** Against the wall of the street, it sells to people on the stools */
export const RAMEN_STAND = {
  x: STREET.right,
  y: 0,
  z: MALL_Z - 44,
  rotationY: -Math.PI / 2,
  width: 3.4,
  depth: 1.5
};
export const RAMEN_STOOLS: Point[] = [-1, 0, 1].map((x) => inFrontOf(RAMEN_STAND, x, 1.95));
/** Against the walls too */
export const MALL_VENDING: Spot[] = [
  { x: STREET.right, y: 0, z: MALL_Z - 38.4, rotationY: -Math.PI / 2 },
  { x: STREET.right, y: 0, z: MALL_Z - 39.7, rotationY: -Math.PI / 2 },
  { x: STREET.right, y: 0, z: MALL_Z - 41, rotationY: -Math.PI / 2 }
];
/** Along the wall */
export const BICYCLES: Spot[] = [
  { x: STREET.left + 0.45, y: 0, z: MALL_Z - 39, rotationY: 0.06 },
  { x: STREET.left + 0.5, y: 0, z: MALL_Z - 41, rotationY: -0.05 },
  { x: STREET.right - 0.45, y: 0, z: MALL_Z - 51, rotationY: 0.04 }
];

export const MALL_FURNITURE: Rect[] = [
  ...COUNTERS.map((shop) => {
    const { x, width, front } = SHOPS[shop].counter;
    return footprint(spotIn(shop, x, 0), width, front);
  }),
  ...MANNEQUINS.map((spot) => around(spot, 0.6, 0.6)),
  footprint(CLOTHES_RACK, 2.2, 0.6),
  ...DISPLAY_TABLES.map((spot) => around(spot, 1, 1.7)),
  footprint(SHOWROOM, SHOWROOM.width, SHOWROOM.depth),
  around(GIANT_CAPSULES, 1.2, 1.2),
  around(GIANT_PHONE, 1.1, 1.1),
  footprint(PHONE_TABLE, PHONE_TABLE.width, PHONE_TABLE.depth),
  around(BANK_PIGEON, 1, 1),
  ...MALL_BENCHES.map((spot) => ({ ...around(spot, ...sizeOnFloor(spot, 1.7, 0.6)), top: 0.48 })),
  footprint(RAMEN_STAND, RAMEN_STAND.width, RAMEN_STAND.depth),
  ...RAMEN_STOOLS.map((spot) => ({ ...around(spot, 0.3, 0.3), top: 0.66 })),
  ...MALL_VENDING.map((spot) => footprint(spot, 1.1, 0.8)),
  ...BICYCLES.map((spot) => around(spot, 0.45, 1.7))
];
function sizeOnFloor({ rotationY }: Spot, width: number, depth: number): [number, number] {
  return rotationY === 0 ? [width, depth] : [depth, width];
}

/** For the map. Whoever travels to one arrives close to it, looking towards `yaw` */
export const MALL_ZONES: { name: string; x: number; z: number; yaw: number }[] = [
  { name: 'Station', x: 0, z: MALL_Z - 4, yaw: 0 },
  ...(
    [
      ['Clothes', 'clothes'],
      ['Accessories', 'accessories'],
      ['Furniture', 'furniture'],
      ['Capsules', 'capsules'],
      ['Phones', 'phones'],
      ['Bank', 'bank']
    ] as [string, Counter][]
  ).map(([name, shop]) => {
    const { counter, back } = SHOPS[shop];
    return { name, ...inShop(shop, counter.x, counter.front + 0.9), yaw: back.rotationY };
  }),
  { name: 'Ramen', x: 2.6, z: RAMEN_STAND.z, yaw: -Math.PI / 2 }
];
