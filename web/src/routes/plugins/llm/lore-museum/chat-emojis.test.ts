import { expect, it } from 'vitest';
import {
  completeEmoji,
  type Emojis,
  isOnlyEmojis,
  splitEmojis,
  suggestEmojis,
  withEmojis
} from './chat-emojis';

const some = (names: string[], from = 1): Emojis =>
  Object.fromEntries(names.map((name, i) => [name, { id: `${from + i}`, is_animated: false }]));
const parts = (text: string) =>
  splitEmojis(text).map((part) => (typeof part === 'string' ? part : part.id));

it('finds the emojis of a text, the ones of the message first', () => {
  const text = withEmojis(
    'at 10:30:45 :Pepe::sad: :nope:',
    some(['sad'], 9),
    some(['Pepe', 'sad'])
  );
  expect(parts(text)).toEqual(['at 10:30:45 ', '1', '9', ' :nope:']);
  // Still there once shouted
  expect(parts(text.toUpperCase())).toEqual(['AT 10:30:45 ', '1', '9', ' :NOPE:']);
  expect(withEmojis(':constructor:', {})).toBe(':constructor:');
});

it('knows when there is nothing else', () => {
  expect(isOnlyEmojis(withEmojis(':a: :b:', some(['a', 'b'])))).toBe(true);
  expect(isOnlyEmojis(withEmojis(':a: hi', some(['a'])))).toBe(false);
});

it('suggests the emojis of our server first, then the most used', () => {
  const emoji = { id: '1', is_animated: false };
  const emojis = {
    catRare: { ...emoji, uses: 1 },
    catOften: { ...emoji, uses: 9 },
    aCat: emoji,
    catOurs: emoji
  };
  const names = suggestEmojis(':cat', emojis).map(({ name }) => name);
  expect(names).toEqual(['catOurs', 'catOften', 'catRare', 'aCat']);
});

it('suggests the one being written', () => {
  const emojis = some(['sadpepe', 'PepeLaugh', 'dance']);
  const names = (text: string) => suggestEmojis(text, emojis).map(({ name }) => name);
  expect(names('hi :pep')).toEqual(['PepeLaugh', 'sadpepe']);
  expect(names('hi :p')).toEqual([]);
  expect(names('it is 10:30')).toEqual([]);
  expect(names(':dance:')).toEqual([]);
  expect(completeEmoji('hi :pep', 'PepeLaugh')).toBe('hi :PepeLaugh: ');
});
