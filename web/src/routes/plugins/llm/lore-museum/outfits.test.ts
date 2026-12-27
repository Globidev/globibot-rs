import { expect, it } from 'vitest';
import { emojisIn, OUTFIT_CHOICES, outfitChoice, outfitColor, outfitName } from './outfits';

const wear = (choices: number[]) => ({ choices, emojis: [], picture: null });
const at = (key: string) => OUTFIT_CHOICES.findIndex((choice) => choice.key === key);

it('wears what was chosen, and the first one for what it does not know', () => {
  const choices = OUTFIT_CHOICES.map(() => 0);
  choices[at('shirt')] = 1;
  choices[at('shoesColor')] = 200;
  const outfit = wear(choices);
  expect(outfitName(outfit, 'shirt')).toBe('T-shirt');
  expect(outfitChoice(outfit, 'shoesColor')).toBe(0);
  expect(outfitColor(outfit, 'shoesColor')).toBeUndefined();
  expect(outfitName(wear([]), 'jacket')).toBe('No jacket');
});

it('only takes emojis, whole ones', () => {
  expect(emojisIn('hello 12 #!')).toEqual([]);
  expect(emojisIn('a🐈b❤️ 👨‍👩‍👧‍👦🇫🇷🍕')).toEqual(['🐈', '❤️', '👨‍👩‍👧‍👦', '🇫🇷']);
});
