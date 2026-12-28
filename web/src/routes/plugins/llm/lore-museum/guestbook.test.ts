import { expect, it } from 'vitest';
import { doorOf, inFrontOf, isAtGuestbook, ringableDoor, type Bedroom } from './bedrooms';
import { guestbookNews, newNotes } from './guestbook';

const member = (id: number) => ({ user_id: `${id}`, username: `Member ${id}`, avatar_url: null });
const bedroom = (notes: [by: number, present: number | null][], readUntil = 0): Bedroom => ({
  member: member(1),
  name: '',
  choices: [],
  guestbook: notes.map(([by, present], i) => ({
    id: i + 1,
    by: member(by),
    text: 'hi',
    present,
    at: 0
  })),
  read_until: readUntil
});

it('tells owners who left what since they last read their guestbook', () => {
  expect(guestbookNews(bedroom([]))).toBeNull();
  // Theirs isn't news
  expect(newNotes(bedroom([[2, null], [1, null], [3, null]], 1)).map(({ id }) => id)).toEqual([3]); // prettier-ignore
  expect(guestbookNews(bedroom([[2, null], [2, null]]))).toBe('Member 2 wrote in your guestbook.'); // prettier-ignore
  expect(
    guestbookNews(
      bedroom([
        [2, null],
        [3, 4]
      ])
    )
  ).toBe('Member 2 and Member 3 left something for you in your room.');
  expect(guestbookNews(bedroom([2, 3, 4, 5].map((by) => [by, null])))).toBe(
    'Member 2, Member 3, and 2 others wrote in your guestbook.'
  );
  // Before there were guestbooks
  expect(guestbookNews({ member: member(1), name: '', choices: [] })).toBeNull();
});

it('has a doorbell in front of each claimed room, and a guestbook inside', () => {
  const bedrooms = { 3: bedroom([]), 8: bedroom([]) };
  for (const number of [3, 8]) {
    expect(ringableDoor(inFrontOf(doorOf(number), -0.6, 0.9), bedrooms)).toBe(number);
    expect(isAtGuestbook(number, inFrontOf(doorOf(number), -1.6, -1.1))).toBe(true);
    expect(isAtGuestbook(number, inFrontOf(doorOf(number), 1.5, -4))).toBe(false);
  }
  // Nobody lives there
  expect(ringableDoor(inFrontOf(doorOf(4), -0.6, 0.9), bedrooms)).toBeNull();
});
