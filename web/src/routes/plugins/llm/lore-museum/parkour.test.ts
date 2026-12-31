import * as THREE from 'three';
import { atNight } from './city-life';
import { createLandmarks, LOOKS } from './parkour-looks';
import { expect, it } from 'vitest';
import { CIRCUIT } from './arena';
import { nearestOnTrack } from './circuit';
import { CABINS, canStandOnFloors, ceilingAt, furnitureTops } from './floors';
import { fall, isInTheWay, JUMP_SPEED, STEP, TALL, type Height } from './ground';
import { HOUSE_ZONES } from './house';
import { advance, newRunner, RUN_SPEED, type Runner } from './movement';
import {
  BRIDGE,
  CHIMNEYS,
  COURSE,
  HOPS,
  isInInfield,
  leaderOf,
  PARKOUR_PIECES,
  parkourSolidsAt,
  pieceUnder,
  shiftOf,
  TOP,
  TOWER,
  WALLS,
  type Piece
} from './parkour';
import { ARENA_AREAS } from './arena';

type Point = { x: number; z: number };
const worldAt = (now: number) => ({
  hasTricks: true,
  mostAt: () => Infinity,
  under: pieceUnder,
  solidsAt: (at: Point) => parkourSolidsAt(at, now),
  move(from: Point & { height: number }, x: number, z: number) {
    for (const [dx, dz] of [
      [x, z],
      [x, 0],
      [0, z]
    ]) {
      const to = { x: from.x + dx, z: from.z + dz };
      if (!isInTheWay(parkourSolidsAt(to, now), from.height)) return to;
    }
    return from;
  }
});
const middle = (piece: Piece, now: number) => {
  const { x, z } = shiftOf(piece, now);
  return { x: (piece.left + piece.right) / 2 + x, z: (piece.north + piece.south) / 2 + z };
};
const isOn = (at: Runner, piece: Piece, now: number) =>
  Math.abs(at.height - piece.top) < 0.01 &&
  parkourSolidsAt(at, now).some((solid) => solid === piece);

/** Runs to the next one, and jumps after `wait` seconds. Null when it falls */
function jumpTo(start: Runner, to: Piece, from: number, wait: number, frame: number) {
  let runner = start;
  let [now, hasJumped] = [from, false];
  for (; now < from + 3; now += frame) {
    const goal = middle(to, now);
    const [dx, dz] = [goal.x - runner.x, goal.z - runner.z];
    const away = Math.hypot(dx, dz);
    const speed = Math.min(RUN_SPEED, away * 6) / (away || 1);
    const isJumping = !hasJumped && now - from >= wait;
    const next = advance(
      runner,
      { x: dx * speed, z: dz * speed },
      isJumping,
      frame,
      now,
      worldAt(now)
    );
    runner = next.runner;
    if (next.did === 'jump' || next.did === 'hop') hasJumped = true;
    if (isOn(runner, to, now)) return { runner, now };
    if (next.did === 'bounce') hasJumped = true;
    if (runner.height < Math.min(start.height, to.top) - 1.5) return null;
  }
  return null;
}

const ROUTE = [...COURSE, ...TOWER.slice(1)];
const isUpWalls = (to: Piece) => CHIMNEYS.some((chimney) => chimney.to === to);

/** How many of the moments to press the key get them there, 20 ms apart, when it's the easiest */
function chancesFor(from: Piece, to: Piece) {
  let best = 0;
  // What moves is only close from time to time
  for (let start = 0; start < 7; start += from.moves || to.moves ? 0.5 : 7) {
    const at = newRunner({ ...middle(from, start), height: from.top });
    if (from.bounce) return jumpTo(at, to, start, 9, 1 / 60) ? Infinity : 0;
    const works = Array.from({ length: 30 }, (_, n) => n * 0.02).filter((wait) =>
      jumpTo(at, to, start, wait, 1 / 60)
    );
    best = Math.max(best, works.length);
    if (best >= 6) break;
  }
  return best;
}

it('can be climbed from one to the next, with some room for mistakes', () => {
  // At least 120 ms to press the key
  const tooHard = ROUTE.slice(1).flatMap((to, i) => {
    if (isUpWalls(to) || to === COURSE.at(-1)) return [];
    const chances = chancesFor(ROUTE[i], to);
    return chances >= 6
      ? []
      : [
          `${i + 1}: ${chances} at ${to.top.toFixed(1)} m, ${JSON.stringify([ROUTE[i], to].map((p) => [p.left, p.right, p.north, p.south, p.top].map((n) => +n.toFixed(1))))}`
        ];
  });
  expect(tooHard).toEqual([]);
  expect(TOP.top).toBeGreaterThan(75);
  // Within the arena
  for (const { left, right, north, south } of TOWER) {
    expect(Math.max(-left, right)).toBeLessThan(45);
    expect(Math.max(-north, south)).toBeLessThan(29);
  }
}, 20_000);

it('is hopped through in time, faster and faster', () => {
  const [first, last] = [ROUTE.indexOf(HOPS[0]), ROUTE.indexOf(HOPS[HOPS.length - 3])];
  /** How fast someone is at the end, who jumps at some moment of the first 0.1 s on each */
  function hop(runner: Runner, now: number, i: number): number {
    if (i > last) return Math.hypot(runner.vx, runner.vz);
    const ways = i === first ? [0.2, 0.25, 0.3, 0.35] : [0, 0.03, 0.06, 0.09];
    const landed = ways.map((wait) => jumpTo(runner, ROUTE[i], now, wait, 1 / 60));
    return Math.max(0, ...landed.map((next) => (next ? hop(next.runner, next.now, i + 1) : 0)));
  }
  const from = ROUTE[first - 1];
  const start = newRunner({ ...middle(from, 0), height: from.top });
  expect(hop(start, 0, first)).toBeGreaterThan(9);
});

it('gets up between walls', () => {
  const practice = { from: COURSE[COURSE.length - 2], walls: WALLS, to: COURSE[COURSE.length - 1] };
  for (const { from, walls, to } of [practice, ...CHIMNEYS]) {
    const [first] = walls;
    // Towards the wall they start with
    const way = Math.sign(first.left - walls[1].left);
    const face = way < 0 ? first.right : first.left;
    const z = middle(from, 0).z;
    let runner = newRunner({ x: face - way, z, height: from.top });
    let jumps = 0;
    for (let now = 0; now < 8 && !isOn(runner, to, now); now += 1 / 60) {
      const isStanding = runner.speed === 0;
      const isAtWall = runner.wall.age === 0 && runner.height > from.top + 0.5;
      const wish = { x: isStanding || !runner.usedWall ? way * 7 : runner.usedWall.x * 7, z: 0 };
      const { runner: next, did } = advance(
        runner,
        wish,
        isStanding || isAtWall,
        1 / 60,
        now,
        worldAt(now)
      );
      if (did === 'wall') jumps++;
      runner = next;
    }
    expect(isOn(runner, to, 0)).toBe(true);
    expect(jumps).toBeLessThan(7);
    // But not twice off the same one
    let same = newRunner({ x: face - way * 0.3, z, height: from.top });
    let highest = 0;
    for (let i = 0; i < 300; i++) {
      same = advance(same, { x: way * 7, z: 0 }, i % 3 === 0, 1 / 60, 0, worldAt(0)).runner;
      highest = Math.max(highest, same.height);
    }
    expect(highest).toBeLessThan(from.top + 3.5);
  }
});

it('makes who hops in time faster, up to a limit, and nobody who holds on', () => {
  const flat = (hasTricks: boolean) => ({
    hasTricks,
    mostAt: () => Infinity,
    under: () => undefined,
    solidsAt: () => [],
    move: (at: Point, x: number, z: number) => ({ x: at.x + x, z: at.z + z })
  });
  const run = (late: number, hasTricks = true) => {
    let runner = newRunner({ x: 0, z: 0, height: 0 });
    let fastest = 0;
    for (let i = 0; i < 1200; i++) {
      const isJumping = runner.speed === 0 && runner.sinceLanding >= late;
      runner = advance(
        runner,
        { x: RUN_SPEED, z: 0 },
        isJumping,
        1 / 60,
        0,
        flat(hasTricks)
      ).runner;
      fastest = Math.max(fastest, Math.hypot(runner.vx, runner.vz));
    }
    return fastest;
  };
  expect(run(0)).toBeCloseTo(12);
  // Nor in the laser tag
  expect(run(0, false)).toBeCloseTo(RUN_SPEED);
  expect(run(0.4)).toBeCloseTo(RUN_SPEED);
});

it('stays below the ceilings of the house, whatever they jump off', () => {
  for (const { x, z } of HOUSE_ZONES) expect(ceilingAt({ x, z })).toBeGreaterThan(TALL + 1.2);
  // Between two walls of a cabin
  const { x, z } = CABINS.house;
  const most = ceilingAt({ x, z }) - TALL;
  let runner = newRunner({ x, z, height: 0 });
  let highest = 0;
  for (let i = 0; i < 600; i++) {
    const wish = { x: runner.usedWall?.x ? runner.usedWall.x * RUN_SPEED : RUN_SPEED, z: 0 };
    const world = {
      hasTricks: true,
      mostAt: () => most,
      under: () => undefined,
      solidsAt: () => [],
      move: (at: Point, dx: number) => ({ x: Math.min(Math.max(at.x + dx, x - 1), x + 1), z })
    };
    runner = advance(runner, wish, true, 1 / 60, 0, world).runner;
    highest = Math.max(highest, runner.height);
  }
  expect(highest).toBeGreaterThan(0.5);
  expect(highest).toBeLessThanOrEqual(most);
});

it('jumps as high with any number of frames per second', () => {
  const highest = (frames: number) => {
    let at: Height = { height: 0, speed: JUMP_SPEED };
    let top = 0;
    for (let i = 0; i < frames; i++) {
      at = fall(at, 0, 1 / frames);
      top = Math.max(top, at.height);
    }
    return top;
  };
  const tops = [20, 60, 144].map(highest);
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(0.02);
});

it('has its stairs in the paddock, and nothing in the way of karts', () => {
  const foot = {
    x: CIRCUIT.x + (BRIDGE.left + BRIDGE.right) / 2,
    z: CIRCUIT.z + BRIDGE.north - 7
  };
  expect(canStandOnFloors(ARENA_AREAS, foot.x, foot.z)).toBe(true);
  expect(furnitureTops(foot.x, foot.z)).toEqual([]);
  for (const { left, right, north, south, bottom, moves } of PARKOUR_PIECES) {
    if (bottom > 2.5) continue;
    expect(moves).toBeUndefined();
    for (const x of [left, right]) {
      for (const z of [north, south]) expect(nearestOnTrack({ x, z }).distance).toBeGreaterThan(5);
    }
  }
  expect(BRIDGE.height).toBe(12 * STEP);
  expect(isInInfield({ x: 28, z: 8 })).toBe(true);
  // Next to the track, in the west and in the paddock
  expect(isInInfield({ x: 5, z: 8 }) || isInInfield({ x: 28, z: -25 })).toBe(false);
});

it('follows the highest one, not who is ahead for a moment', () => {
  const climbers = [10, 11, 5].map((height, id) => ({ id, height }));
  expect(leaderOf(climbers, null)?.id).toBe(1);
  expect(leaderOf(climbers, 0)?.id).toBe(0);
  expect(leaderOf(climbers, 2)?.id).toBe(1);
  expect(leaderOf([], 2)).toBeNull();
});

it('looks as wide and as high as what people stand on', () => {
  for (const piece of [...ROUTE, ...WALLS, ...CHIMNEYS.flatMap(({ walls }) => walls)]) {
    const { min, max } = new THREE.Box3().setFromObject(LOOKS.get(piece)!());
    const name = `${piece.top.toFixed(1)} m`;
    expect([name, max.y - piece.top < 0.06 && max.y >= piece.top - 0.001]).toEqual([name, true]);
    // Not wider by more than what can't be seen while running
    const out = [piece.left - min.x, max.x - piece.right, piece.north - min.z, max.z - piece.south];
    expect([name, Math.max(...out) < 0.25, Math.min(...out) > -0.001]).toEqual([name, true, true]);
  }
});

it('can be drawn at once', () => {
  const count = (part: THREE.Mesh) => part.geometry.attributes.position.count;
  expect(count(atNight([...LOOKS.values()].map((build) => build())))).toBeGreaterThan(10_000);
  for (const landmark of createLandmarks().group.children) {
    expect(count(landmark as THREE.Mesh)).toBeGreaterThan(100);
  }
});
