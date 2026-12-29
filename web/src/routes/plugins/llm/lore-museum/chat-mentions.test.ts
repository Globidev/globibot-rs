import { expect, it } from 'vitest';
import {
  completeMention,
  endsWithMention,
  hasMention,
  hostFor,
  splitMentions,
  suggestMentions
} from './chat-mentions';

const names = ['bob', 'Bobby', 'Sir Globington', 'j.r_x', 'a+(b', 'Zoé 🎀'];
const found = (text: string) =>
  splitMentions(text, names).flatMap((part) => (typeof part === 'string' ? [] : [part.name]));

it('finds the names it knows, the longest first', () => {
  expect(splitMentions('hi @BOB, and @sir globington!', names)).toEqual([
    'hi ',
    { name: 'bob' },
    ', and ',
    { name: 'Sir Globington' },
    '!'
  ]);
  expect(found('@bobby @j.r_x. (@a+(b) @Zoé 🎀')).toEqual(['Bobby', 'j.r_x', 'a+(b', 'Zoé 🎀']);
  // Next to custom emojis
  expect(found('\ue000@bob\ue001')).toEqual(['bob']);
  expect(found('@bobs @bobé me@bob.com @nobody @ bob @')).toEqual([]);
  expect(splitMentions('@', [''])).toEqual(['@']);
});

it('knows who of the butler, the bossman and Sal a line is for', () => {
  const called = (text: string) => hostFor(text, [], null, 'Döner Dave');
  for (const text of ['@Sir Globington where is the pool?', 'thanks globington!', 'Globington?']) {
    expect(called(text)).toBe('butler');
  }
  for (const text of ['yo bossman', 'BOSS MAN!', '@döner dave hi', 'globibot?']) {
    expect(called(text)).toBe('bossman');
  }
  for (const text of ['@Sal one slice', 'hey sal!']) expect(called(text)).toBe('sal');
  for (const text of [
    '',
    'salad',
    'universal',
    'globi',
    'hey @Globi',
    'the butler',
    'globingtons',
    'boss',
    'dave'
  ]) {
    expect(called(text)).toBe(null);
  }
  // Whoever is called first, even when the other one is close
  expect(hostFor('bossman, feed globington', ['butler'], 'butler', null)).toBe('bossman');
  expect(hostFor('hi', ['bossman', 'butler'], null, null)).toBe('bossman');
  expect(hostFor('hi', ['bossman', 'butler'], 'butler', null)).toBe('butler');
  expect(hostFor('hi', ['bossman'], 'butler', null)).toBe('bossman');
});

it('knows who is mentioned', () => {
  expect(hasMention('hey @Bob', ['bob'], names)).toBe(true);
  expect(hasMention('hey @bobby', ['bob'], names)).toBe(false);
  expect(hasMention('hey bob', ['bob'], names)).toBe(false);
});

it('knows when a name is already whole', () => {
  const known = ['Bob', 'Bob Smith'];
  for (const text of ['hi @bob', 'hi @Bob ', '@Bob Smith']) {
    expect(endsWithMention(text, known)).toBe(true);
  }
  for (const text of ['', '@', 'hi @bo', '@Bob S', '@Bob hi']) {
    expect(endsWithMention(text, known)).toBe(false);
  }
});

it('suggests the one being written', () => {
  expect(suggestMentions('hi @', names)).toEqual(names);
  expect(suggestMentions('hi @OBB', names)).toEqual(['Bobby']);
  expect(suggestMentions('@b', names)).toEqual(['bob', 'Bobby', 'Sir Globington', 'a+(b']);
  expect(suggestMentions('@sir gl', names)).toEqual(['Sir Globington']);
  expect(suggestMentions('me@bo', names)).toEqual([]);
  expect(suggestMentions('see you @ bob', names)).toEqual([]);
  expect(completeMention('@bob and @sir gl', 'Sir $& Globington')).toBe(
    '@bob and @Sir $& Globington '
  );
});
