import { expect, it } from 'vitest';
import { CIRCUIT } from './arena';
import { nearestOnTrack } from './circuit';
import { CABINS, canStandOnFloors, ceilingAt, furnitureTops } from './floors';
import { fall, isInTheWay, JUMP_SPEED, STEP, TALL, type Height } from './ground';
import { HOUSE_ZONES } from './house';
import { advance, newRunner, RUN_SPEED, type Runner } from './movement';
import {
  BRIDGE,
  COURSE,
  isInInfield,
  PARKOUR_PIECES,
  parkourSolidsAt,
  pieceUnder,
  shiftOf,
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

it('can be climbed from one to the next, with some room for mistakes', () => {
  for (let i = 1; i < COURSE.length - 1; i++) {
    const [from, to] = [COURSE[i - 1], COURSE[i]];
    let best = 0;
    // What moves is only close from time to time
    for (let start = 0; start < 7; start += from.moves || to.moves ? 0.5 : 7) {
      const at = newRunner({ ...middle(from, start), height: from.top });
      const works = Array.from({ length: 30 }, (_, n) => n * 0.02).filter((wait) =>
        jumpTo(at, to, start, wait, 1 / 60)
      );
      best = Math.max(best, works.length);
    }
    // At least 60 ms to press the key
    expect([i, best >= 3 || from.bounce !== undefined]).toEqual([i, true]);
    if (from.bounce) {
      const above = newRunner({ ...middle(from, 0), height: from.top });
      expect(jumpTo(above, to, 0, 9, 1 / 60)).not.toBeNull();
    }
  }
});

it('gets to the end from wall to wall', () => {
  const [west] = WALLS;
  const end = COURSE.at(-1)!;
  let runner = newRunner({ x: 25.6, z: -8.7, height: 8 });
  let walls = 0;
  for (let now = 0; now < 8 && !isOn(runner, end, now); now += 1 / 60) {
    const isAtWall = runner.wall.age === 0;
    const wish = {
      x: runner.speed === 0 ? -RUN_SPEED : runner.usedWall?.x ? runner.usedWall.x * 7 : -7,
      z: 0
    };
    const { runner: next, did } = advance(
      runner,
      wish,
      runner.speed === 0 ? runner.x < west.right + 1.2 : isAtWall && runner.height > 8.5,
      1 / 60,
      now,
      worldAt(now)
    );
    if (did === 'wall') walls++;
    runner = next;
  }
  expect(isOn(runner, end, 0)).toBe(true);
  expect(walls).toBeLessThan(7);
  // But not twice off the same one
  let same = newRunner({ x: 24.9, z: -8.7, height: 8 });
  let highest = 0;
  for (let i = 0; i < 300; i++) {
    same = advance(same, { x: -7, z: 0 }, i % 3 === 0, 1 / 60, 0, worldAt(0)).runner;
    highest = Math.max(highest, same.height);
  }
  expect(highest).toBeLessThan(11.5);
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
