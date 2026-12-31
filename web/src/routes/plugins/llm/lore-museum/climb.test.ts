import { expect, it } from 'vitest';
import { climbLine, createClimb } from './climb';
import { COURSE, GOAL, HOPS, isAtGoal, TOP } from './parkour';

const [start] = COURSE;
const end = COURSE[COURSE.length - 1];

it('times the practice course, then the tower, from the last moment at the start', () => {
  const climb = createClimb();
  expect(climb.update(0, end, true, false)).toBeNull();
  expect(climb.read(0)).toBeNull();
  climb.update(1000, start, true, false);
  climb.update(5000, start, true, false);
  expect(climb.read(5000)).toBeNull();
  expect(climb.update(6000, HOPS[0], true, false)).toBeNull();
  expect(climb.read(6000)?.ms).toBe(1000);
  const practice = { course: 0, ms: 10_000, is_clean: true, resets: 0 };
  expect(climb.update(15_000, end, true, false)).toEqual(practice);
  expect(climb.update(15_010, end, true, false)).toBeNull();
  // Being at the top isn't enough
  expect(climb.update(94_000, TOP, true, false)).toBeNull();
  const tower = { course: 1, ms: 90_000, is_clean: true, resets: 0 };
  expect(climb.update(95_000, undefined, true, true)).toEqual(tower);
  expect(climb.update(95_010, TOP, true, true)).toBeNull();
  expect(climb.read(95_010)).toBeNull();
});

it('goes on after going back to a ledge, but not after leaving', () => {
  const climb = createClimb();
  climb.update(0, start, true, false);
  climb.update(25_000, undefined, true, false);
  expect(climb.isClean()).toBe(true);
  expect(climb.read(25_000)?.note).toContain('No resets');
  climb.goBack();
  climb.goBack();
  expect(climb.isClean()).toBe(false);
  expect(climb.read(25_000)?.note).toBe('↩ 2 resets');
  const tower = { course: 1, ms: 90_000, is_clean: false, resets: 2 };
  expect(climb.update(90_000, TOP, true, true)).toEqual(tower);

  climb.update(200_000, start, true, false);
  climb.update(201_000, undefined, false, false);
  expect(climb.update(290_000, TOP, true, true)).toBeNull();
});

it('has something to touch at the top, from its floor', () => {
  expect(isAtGoal({ ...GOAL, height: TOP.top })).toBe(true);
  expect(isAtGoal({ x: TOP.left, z: TOP.north, height: TOP.top })).toBe(false);
  expect(isAtGoal({ ...GOAL, height: 0 })).toBe(false);
});

it('compares with the best ones', () => {
  const climbOf = (id: string, ms: number) => ({
    member: { user_id: id, username: `Member ${id}`, avatar_url: null },
    ms,
    resets: 3
  });
  const climbs = [[], [climbOf('1', 80_000), climbOf('2', 95_000)]];
  const climb = createClimb();
  const finish = { course: 1, ms: 90_000, is_clean: true, resets: 0 };
  climb.showFinish(finish, climbs, '2', 0);
  expect(climb.read(10)).toMatchObject({
    toOwn: -5000,
    toFastest: { diff: 10_000, isOurs: false }
  });
  climb.showFinish(finish, climbs, '1', 0);
  expect(climb.read(10)).toMatchObject({ toOwn: null, toFastest: { diff: 10_000, isOurs: true } });
  climb.showFinish(finish, null, '1', 0);
  expect(climb.read(10)).toMatchObject({ ms: 90_000, toOwn: null, toFastest: null });
  expect(climb.read(6000)).toBeNull();
  const line = { name: 'Member 1', time: '1:20.0' };
  expect(climbLine(climbs[1][0], 1)).toEqual({ ...line, resets: '↩3' });
  expect(climbLine(climbs[1][0], 0)).toEqual({ ...line, resets: '' });
  expect(climbLine({ ...climbs[1][0], resets: undefined }, 1)).toEqual({ ...line, resets: '' });
});
