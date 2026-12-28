import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { bossmanAt, ROUND_SECONDS as BOSSMAN_ROUND } from './bossman';
import { butlerAt, ROUND_SECONDS as BUTLER_ROUND } from './butler';
import {
  canStandOnFloors,
  floorAt,
  inFrontOfCabin,
  isFurnitureAt,
  isInCircuitHall
} from './floors';
import { MALL_ARRIVAL } from './mall';
import { createRounds } from './pets';
import {
  asksWhy,
  AT_CUPBOARD,
  BLIND,
  CLOSET,
  CLOSET_CODE,
  FILM,
  FILMS,
  followSigns,
  GARDEN_DOOR,
  isClose,
  OFFICE,
  seesStreet,
  SIGNS,
  STAND_STILL_SECONDS,
  TAPE,
  TELESCOPE,
  TILE,
  truckAt
} from './secret-spots';
import { createSecrets } from './secrets';
import { AIM, KEEP_SECONDS, keepInMiddle, SKY_REACH, wandererAt } from './telescope';

type Point = { x: number; z: number };

// The rooms upstairs and the streets of the museum depend on how many people there are
const EVERYWHERE = { left: -100, right: 100, north: -1100, south: 1100 };
const isFree = ({ x, z }: Point) =>
  canStandOnFloors(['bedrooms', 'museum'].includes(floorAt({ x, z })!) ? [EVERYWHERE] : [], x, z) &&
  !isFurnitureAt(x, z);
/** Somewhere around it where people can stand */
const nextTo = (spot: Point, distance: number) => {
  const free = Array.from({ length: 400 }, (_, i) => {
    const [angle, far] = [i * 2.4, distance * Math.sqrt(i / 400)];
    return { x: spot.x + far * Math.cos(angle), z: spot.z + far * Math.sin(angle) };
  }).find(isFree);
  if (!free) throw new Error(`Nobody can stand at ${spot.x}, ${spot.z}`);
  return free;
};

/** Of a page that draws nothing */
function fakeCanvas() {
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) =>
      target[key] ??
      (key === 'measureText'
        ? (text: string) => ({ width: text.length * 10 })
        : () => ({ addColorStop: () => {} }))
  });
  return { width: 0, height: 0, getContext: () => context };
}

function visit() {
  vi.stubGlobal('document', { createElement: fakeCanvas });
  // Sounds aren't what's tested
  const node = (): unknown =>
    new Proxy(() => {}, { get: (_, key) => (key === 'state' ? 'running' : node()), apply: node });
  vi.stubGlobal('AudioContext', function () {
    return new Proxy({}, { get: (_, key) => (key === 'currentTime' ? 0 : node()) });
  });
  const found: number[] = [];
  const panels: string[] = [];
  const secrets = createSecrets({
    find: (secret) => found.push(secret),
    onpanel: (panel) => panels.push(panel),
    energize: () => {}
  });
  type State = Parameters<typeof secrets.update>[1];
  const state: State = {
    isOn: true,
    own: { x: 0, z: 0 },
    ownId: 1,
    isCrouching: false,
    isRiding: false,
    bossman: null,
    orders: null,
    news: [],
    placeOf: () => null,
    honoured: []
  };
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) secrets.update(0.1, state);
  };
  return {
    secrets,
    state,
    found,
    panels,
    wait,
    goTo(spot: Point, distance: number) {
      state.own = nextTo(spot, distance);
      wait(0.1);
    },
    /** Presses E, which has to say that */
    use(label: string) {
      expect(secrets.reach(state.own)).toBe(label);
      secrets.act();
      wait(0.1);
    }
  };
}

it('lets people find each of them, on foot', () => {
  vi.useFakeTimers();
  const { secrets, state, found, panels, wait, goTo, use } = visit();

  goTo(AT_CUPBOARD, 0.9);
  use('Open the cupboard');
  use('Bow');
  expect(secrets.isBowing()).toBe(true);
  expect(secrets.catFollowsUs()).toBe(true);
  expect(found).toEqual([1]);

  state.own = { ...TILE };
  wait(STAND_STILL_SECONDS - 2);
  expect(found).toEqual([1]);
  wait(4);
  expect(found).toEqual([1, 2]);
  expect(secrets.pigeonNods()).toBe(true);

  goTo(CLOSET, 1.6);
  use('Look at the padlock');
  expect(panels).toEqual(['padlock']);
  expect(secrets.unlockCloset([0, 0, 0])).toBe(false);
  expect(secrets.unlockCloset(CLOSET_CODE)).toBe(true);
  use('Eat something');
  expect(found).toEqual([1, 2, 3]);

  goTo(BLIND, 1.9);
  expect(secrets.reach(state.own)).toBeNull();
  goTo(TAPE, 1.3);
  use('Pick up the tape measure');
  goTo(BLIND, 1.9);
  use('Measure the window');
  wait(5);
  expect(found.at(-1)).toBe(4);

  state.bossman = { x: 20, z: -4 };
  state.own = { x: 19, z: -3 };
  wait(0.1);
  // Nothing was ordered yet
  secrets.heard('why two?');
  wait(10);
  expect(found.at(-1)).toBe(4);
  const member = { user_id: '1', username: 'Someone', avatar_url: null };
  const order = { number: 1, customer: 1, member, dish: 4, sauce: 0 } as never;
  state.orders = { queue: [order], firstSince: 0 };
  wait(0.1);
  secrets.heard('Why two?');
  wait(10);
  expect(found.at(-1)).toBe(5);

  goTo(GARDEN_DOOR, 1.8);
  use('Try the door');
  expect(found.at(-1)).toBe(5);
  for (const sign of SIGNS) goTo(sign, 2);
  goTo(GARDEN_DOOR, 1.8);
  use('Try the door');
  expect(found.at(-1)).toBe(6);

  goTo(FILM, 0.8);
  use('Pick up the film');
  goTo(FILMS, 1.8);
  use('Put the film back');
  expect(found.at(-1)).toBe(7);

  state.own = { x: 0, z: 44 };
  vi.setSystemTime(0);
  wait(0.1);
  secrets.emoted('😂');
  expect(found.at(-1)).toBe(7);
  secrets.emoted('👋');
  expect(found.at(-1)).toBe(8);

  goTo(TELESCOPE, 1);
  use('Look through the telescope');
  expect(panels.at(-1)).toBe('telescope');
  secrets.foundStar();
  expect(found.at(-1)).toBe(9);

  goTo(OFFICE, 1.5);
  use('Bend down');
  expect(secrets.isBowing()).toBe(true);
  use('Knock');
  use('Knock');
  expect(found.at(-1)).toBe(9);
  use('Knock');
  expect(found).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  // What the plugin says about it
  state.news = [{ appeal: 4012 }, { finder: 1 }];
  state.placeOf = () => state.own;
  state.honoured = ['Someone'];
  wait(0.1);
  state.news = [];
  wait(10);
  secrets.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('has nothing to do without the plugin, only a shut cupboard and a shut closet', () => {
  const { secrets, state, wait } = visit();
  state.isOn = false;
  for (const spot of [AT_CUPBOARD, CLOSET, TAPE, FILM, OFFICE, TELESCOPE]) {
    state.own = nextTo(spot, 1.6);
    wait(0.1);
    expect(secrets.reach(state.own)).toBeNull();
    const isUpstairs = floorAt(spot) === 'bedrooms';
    const shown = secrets.group.children.filter(({ visible }) => visible);
    expect(shown).toHaveLength(isUpstairs || floorAt(spot) === 'house' ? 1 : 0);
  }
  vi.unstubAllGlobals();
});

it('is in the way of nobody', () => {
  const posts = [...SIGNS, TILE].filter((spot) => floorAt(spot) === 'house');
  const { dog, cat } = createRounds();
  const last = Math.max(BOSSMAN_ROUND, BUTLER_ROUND, dog.roundSeconds, cat.roundSeconds);
  for (let seconds = 0; seconds < last; seconds += 0.1) {
    for (const walker of [bossmanAt(seconds), butlerAt(seconds), dog.at(seconds), cat.at(seconds)])
      expect(posts.some((post) => isClose(post, walker, 0.35))).toBe(false);
  }
  for (const sign of SIGNS) expect([sign, isFree(sign)]).toEqual([sign, true]);
});

/** What can be reached on foot from there on the same floor, in steps of 50 cm */
function reachable(from: Point) {
  const seen = new Map<string, Point>();
  const next = [from];
  for (let at = next.pop(); at; at = next.pop()) {
    const key = `${at.x.toFixed(1)},${at.z.toFixed(1)}`;
    // Not the circuit: it's big, and none of them is there
    if (seen.has(key) || isInCircuitHall(at) || !isFree(at)) continue;
    seen.set(key, at);
    for (const [dx, dz] of [
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -0.5]
    ])
      next.push({ x: at.x + dx, z: at.z + dz });
  }
  return [...seen.values()];
}

it('can be walked from the train to the last door', () => {
  const [mall, house, arena] = [MALL_ARRIVAL, inFrontOfCabin('house'), inFrontOfCabin('arena')].map(
    reachable
  );
  const isReached = (spot: Point, distance: number) => {
    const floor = { mall, house, arena }[floorAt(spot) as 'mall' | 'house' | 'arena'];
    return floor.some((at) => isClose(at, spot, distance));
  };
  for (const sign of SIGNS) expect([sign, isReached(sign, 1.5)]).toEqual([sign, true]);
  expect(isReached(GARDEN_DOOR, 1.8)).toBe(true);
  for (const [spot, distance] of [
    [AT_CUPBOARD, 0.95],
    [TILE, 0.45],
    [TAPE, 1.4],
    [BLIND, 2],
    [FILM, 0.9]
  ] as const)
    expect([spot, isReached(spot, distance)]).toEqual([spot, true]);
});

it('counts the signs only in order', () => {
  expect(followSigns(0, SIGNS[1])).toBe(0);
  expect(followSigns(1, SIGNS[1])).toBe(2);
  expect(followSigns(SIGNS.length, SIGNS[0])).toBe(SIGNS.length);
  // Not two of them at once
  SIGNS.slice(1).forEach((sign, i) => expect(isClose(sign, SIGNS[i], 5)).toBe(false));
});

it('knows the question', () => {
  for (const asked of ['why two?', 'WHY 2', 'but two... why', 'pourquoi deux ?'])
    expect(asksWhy(asked)).toBe(true);
  for (const said of ['why', 'two please', 'whytwo', 'why 22']) expect(asksWhy(said)).toBe(false);
});

it('has a truck that comes by every few minutes', () => {
  const seen = Array.from({ length: 210 }, (_, clock) => truckAt(clock)).filter(Boolean);
  expect(seen.length).toBeGreaterThan(20);
  expect(seen.length).toBeLessThan(30);
  expect(isFree({ x: 0, z: 44 }) && seesStreet({ x: 0, z: 44 })).toBe(true);
});

it('has a star that can be kept in the middle of the telescope', () => {
  for (let seconds = 0; seconds < 600; seconds += 0.5) {
    const [from, to] = [wandererAt(seconds), wandererAt(seconds + 1)];
    expect(Math.max(Math.abs(from.x), Math.abs(from.y))).toBeLessThan(SKY_REACH);
    // Of half the view, in a second
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(0.3);
  }
  expect(Math.hypot(wandererAt(0).x, wandererAt(0).y)).toBeGreaterThan(0.8);
  expect(keepInMiddle(KEEP_SECONDS - 0.1, AIM / 2, 1)).toBe(KEEP_SECONDS);
  expect(keepInMiddle(5, AIM * 2, 1)).toBe(3);
});

it('draws little', () => {
  const { secrets } = visit();
  for (const holder of secrets.group.children.slice(1)) {
    let meshes = 0;
    holder.traverse((part) => void (meshes += Number(part instanceof THREE.Mesh)));
    expect(meshes).toBeLessThan(12);
  }
  vi.unstubAllGlobals();
});
