import { expect, it } from 'vitest';
import { isFurnitureAt } from './floors';
import { ARRIVAL, IDEA_BOARD } from './house';
import { isAtIdeas, newlyBuilt, pickForBoard, sortIdeas, type Idea } from './ideas';

const idea = (id: number, others: Partial<Idea> = {}): Idea => ({
  id,
  member: { user_id: '1', username: 'Alice', avatar_url: null },
  text: `Idea ${id}`,
  votes: [],
  status: 'new',
  note: '',
  since: id,
  ...others
});

it('sorts ideas by what people want, with what is built', () => {
  const ideas = [
    idea(1),
    idea(2, { votes: ['5', '6'] }),
    idea(3, { status: 'declined' }),
    idea(4, { votes: ['5'], status: 'planned' }),
    idea(5, { votes: ['5'] }),
    idea(6, { status: 'done', note: '1.57.0' }),
    ...[7, 8, 9, 10, 11].map((id) => idea(id))
  ];
  const built = { 1: '1.58.0', 6: '1.57.0', 99: '1.58.0' };
  const sorted = sortIdeas(ideas, built);
  expect(sorted.map(({ id }) => id)).toEqual([4, 2, 5, 7, 8, 9, 10, 11, 6, 1, 3]);
  expect(sorted.find(({ id }) => id === 1)).toMatchObject({ status: 'done', note: '1.58.0' });
  expect(newlyBuilt(ideas, built).map(({ id }) => id)).toEqual([1]);
  // What's declined has no place
  expect(pickForBoard(sorted).map(({ id }) => id)).toEqual([4, 2, 5, 7, 8, 9, 10, 11, 6, 1]);
  // The latest that are done have what's left, and a few places in any case
  const many = (open: number) =>
    pickForBoard(
      sortIdeas(
        Array.from({ length: 40 }, (_, i) => idea(i, i < open ? {} : { status: 'done' })),
        {}
      )
    ).filter(({ status }) => status === 'done');
  expect(many(3).map(({ id }) => id)).toEqual([39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28]);
  expect(many(30).map(({ id }) => id)).toEqual([39, 38, 37, 36, 35]);
});

it('has the board in front of who arrives, with room to read it', () => {
  const { x, z, rotationY } = IDEA_BOARD;
  // They look north
  expect(Math.atan2(x - ARRIVAL.x, ARRIVAL.z - z)).toBeLessThan(0.65);
  expect(Math.hypot(x - ARRIVAL.x, z - ARRIVAL.z)).toBeLessThan(10);
  const reader = { x: x + 1.75 * Math.sin(rotationY), z: z + 1.75 * Math.cos(rotationY) };
  expect(isAtIdeas(reader) && !isFurnitureAt(reader.x, reader.z)).toBe(true);
  expect(isAtIdeas(ARRIVAL)).toBe(false);
});
