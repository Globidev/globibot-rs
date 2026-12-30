import { expect, it } from 'vitest';
import { climbLine, createClimb } from './climb';
import { COURSE, HOPS, TOP, TOWER } from './parkour';

const [start] = COURSE;
const end = COURSE[COURSE.length - 1];
const ledge = TOWER.find((piece) => piece.isLedge && piece.top > end.top)!;

it('times the practice course, then the tower, from the last moment at the start', () => {
  const climb = createClimb();
  expect(climb.update(0, end, true)).toBeNull();
  expect(climb.read(0)).toBeNull();
  climb.update(1000, start, true);
  climb.update(5000, start, true);
  expect(climb.read(5000)).toBeNull();
  expect(climb.update(6000, HOPS[0], true)).toBeNull();
  expect(climb.read(6000)?.ms).toBe(1000);
  expect(climb.update(15_000, end, true)).toEqual({ course: 0, ms: 10_000, is_clean: true });
  expect(climb.update(15_010, end, true)).toBeNull();
  expect(climb.update(95_000, TOP, true)).toEqual({ course: 1, ms: 90_000, is_clean: true });
  expect(climb.update(95_010, TOP, true)).toBeNull();
  expect(climb.read(95_010)).toBeNull();
});

it('goes on after going back to a ledge, but not to one of an earlier climb', () => {
  const climb = createClimb();
  climb.update(0, start, true);
  climb.update(20_000, ledge, true);
  climb.update(25_000, undefined, true);
  climb.goBack(ledge.top);
  expect(climb.update(90_000, TOP, true)).toEqual({ course: 1, ms: 90_000, is_clean: false });

  climb.update(100_000, start, true);
  climb.goBack(ledge.top);
  expect(climb.update(130_000, TOP, true)).toBeNull();

  climb.update(200_000, start, true);
  climb.update(201_000, undefined, false);
  expect(climb.update(290_000, TOP, true)).toBeNull();
});

it('compares with the best ones', () => {
  const climbOf = (id: string, ms: number) => ({
    member: { user_id: id, username: `Member ${id}`, avatar_url: null },
    ms,
    is_clean: true
  });
  const climbs = [[], [climbOf('1', 80_000), climbOf('2', 95_000)]];
  const climb = createClimb();
  const finish = { course: 1, ms: 90_000, is_clean: true };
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
  expect(climbLine(climbs[1][0], 1)).toEqual(['Member 1 ⭐', '1:20.0']);
  expect(climbLine(climbs[1][0], 0)).toEqual(['Member 1', '1:20.0']);
});
