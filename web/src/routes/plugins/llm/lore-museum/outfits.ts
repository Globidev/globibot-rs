// What people wear: chosen in the wardrobe, kept by the plugin (`outfits.rs`), and sent as indexes in
// `OUTFIT_CHOICES`. So only ever add choices and options at the end. What each looks like is in
// `clothes.ts`. Accessories are something else
import { PHONE_CASES } from './phone-cases';

/** Same as `Outfit` in the llm plugin. `picture` is a post of the starboard */
export type Outfit = { choices: number[]; emojis: string[]; picture: string | null };
/** By user. Of who isn't there too, for the couches */
export type Outfits = Record<string, Outfit>;

export type OutfitOption = { name: string; color?: number };

/** The first one is the color everyone has from the start, see `colorsOf` */
const OWN = { name: 'Your own color' };
const COLORS: OutfitOption[] = [
  OWN,
  { name: 'White', color: 0xf1f1ee },
  { name: 'Grey', color: 0x8b9098 },
  { name: 'Charcoal', color: 0x3a3d44 },
  { name: 'Black', color: 0x1a1a1e },
  { name: 'Red', color: 0xc62f33 },
  { name: 'Burgundy', color: 0x6d1f30 },
  { name: 'Orange', color: 0xe8772e },
  { name: 'Yellow', color: 0xf0c13a },
  { name: 'Olive', color: 0x6b7038 },
  { name: 'Green', color: 0x2f8f4e },
  { name: 'Teal', color: 0x1f8a8c },
  { name: 'Light blue', color: 0x7ab6e0 },
  { name: 'Blue', color: 0x2f5fc4 },
  { name: 'Navy', color: 0x1f2c50 },
  { name: 'Denim', color: 0x4a6791 },
  { name: 'Purple', color: 0x7b45b8 },
  { name: 'Pink', color: 0xef7fb2 },
  { name: 'Beige', color: 0xd3bb92 },
  { name: 'Brown', color: 0x6a4530 },
  { name: 'Cream', color: 0xf3e6cf },
  { name: 'Butter', color: 0xf5dc8c },
  { name: 'Honey', color: 0xd6a457 },
  { name: 'Copper', color: 0xb4582c },
  { name: 'Coral', color: 0xf0806a },
  { name: 'Blush', color: 0xf0bfc0 },
  { name: 'Dusty rose', color: 0xc07f88 },
  { name: 'Lilac', color: 0xbba4dc },
  { name: 'Sage', color: 0x9db08c },
  { name: 'Emerald', color: 0x0f6b4f }
];
const SKINS: OutfitOption[] = [
  OWN,
  { name: 'Porcelain', color: 0xf6dcc8 },
  { name: 'Fair', color: 0xeac0a0 },
  { name: 'Tan', color: 0xd09a70 },
  { name: 'Olive', color: 0xb88a5c },
  { name: 'Brown', color: 0x91613f },
  { name: 'Dark brown', color: 0x633f2a },
  { name: 'Deep', color: 0x40281d },
  { name: 'Alien green', color: 0x7ccb5a },
  { name: 'Blue', color: 0x5b9be6 },
  { name: 'Robot', color: 0xaab2bd }
];

const EYE_COLORS: OutfitOption[] = [
  { name: 'Brown', color: 0x6b4226 },
  { name: 'Dark', color: 0x2a1c16 },
  { name: 'Blue', color: 0x3b82d0 },
  { name: 'Green', color: 0x3f9b57 },
  { name: 'Hazel', color: 0xa6752f },
  { name: 'Grey', color: 0x7f8a96 },
  { name: 'Red', color: 0xd02a2a },
  { name: 'Violet', color: 0x8a4fd0 }
];

const named = (...names: string[]): OutfitOption[] => names.map((name) => ({ name }));

/** `color` goes with the kind of clothes before it, and `isFor` says from which index on there's any */
export const OUTFIT_CHOICES = [
  { key: 'skin', name: 'Skin', options: SKINS },
  { key: 'hair', name: 'Hair', options: COLORS },
  {
    key: 'shirt',
    name: 'Shirt',
    options: named(
      'Long sleeves',
      'T-shirt',
      'Tank top',
      'Striped shirt',
      'Polo shirt',
      'Shirt and tie',
      // From the mall, like the last ones of the others: see `GOODS`
      'Kimono',
      'Golden kimono',
      'Judo gi',
      // From here on free again, unless they're in `GOODS`
      'Blouse',
      'Crop cardigan',
      'Half-zip sweater'
    )
  },
  { key: 'shirtColor', name: 'Shirt color', options: COLORS },
  {
    key: 'jacket',
    name: 'Jacket',
    options: named(
      'No jacket',
      'Hoodie',
      'Open jacket',
      'Blazer',
      'Varsity jacket',
      'Puffer jacket',
      'Vest',
      'Happi coat',
      'Sukajan',
      'Tuxedo',
      'Space suit',
      'Trench coat',
      'Faux fur coat'
    )
  },
  { key: 'jacketColor', name: 'Jacket color', options: COLORS },
  {
    key: 'trousers',
    name: 'Trousers',
    options: named(
      'Trousers',
      'Shorts',
      'Skirt',
      'Track pants',
      'Cargo pants',
      'Ripped jeans',
      'Hakama',
      'Leather trousers',
      'Pleated skirt',
      'Maxi skirt',
      'Wide-leg trousers',
      'Tulle skirt'
    )
  },
  { key: 'trousersColor', name: 'Trousers color', options: COLORS },
  {
    key: 'shoes',
    name: 'Shoes',
    options: named(
      'Sneakers',
      'Boots',
      'Sandals',
      'Smart shoes',
      'Bunny slippers',
      'Barefoot',
      'Geta',
      'Light-up sneakers',
      'Golden sneakers',
      'Mary Janes',
      'Heels',
      'Knee boots',
      'Platform boots'
    )
  },
  { key: 'shoesColor', name: 'Shoes color', options: COLORS },
  // Of the starboard
  {
    key: 'print',
    name: 'Where it goes',
    options: named('On the chest', 'All over the front', 'On the back')
  },
  // Of the phone in their hand
  { key: 'phoneCase', name: 'Phone case', options: named(...PHONE_CASES.map(({ name }) => name)) },
  {
    key: 'hairstyle',
    name: 'Hairstyle',
    options: named(
      'Short',
      'Bob',
      'Long',
      'Long with a fringe',
      'Ponytail',
      'Space buns',
      'Braids',
      'Curls',
      'Afro',
      'Mermaid waves',
      'Norwood 3'
    )
  },
  // Instead of the shirt and the trousers, see `visibleIn`
  {
    key: 'dress',
    name: 'Dress',
    options: named(
      'No dress',
      'Summer dress',
      'Cocktail dress',
      'Cottage dress',
      'Pinafore',
      'Jumpsuit',
      'Evening gown',
      'Gothic dress'
    )
  },
  { key: 'dressColor', name: 'Dress color', options: COLORS },
  {
    key: 'inHair',
    name: 'In your hair',
    options: named('Nothing', 'Bow', 'Flower crown', 'Tiara')
  },
  { key: 'inHairColor', name: 'Color of the ribbon', options: COLORS },
  {
    key: 'earrings',
    name: 'Earrings',
    options: named('No earrings', 'Gold hoops', 'Pearl earrings')
  },
  {
    key: 'necklace',
    name: 'Necklace',
    options: named('No necklace', 'Pearl necklace', 'Choker')
  },
  { key: 'bag', name: 'Bag', options: named('No bag', 'Tote bag', 'Quilted bag') },
  { key: 'bagColor', name: 'Bag color', options: COLORS },
  // Only seen on bare legs
  {
    key: 'tights',
    name: 'Tights and socks',
    options: named('Bare legs', 'Black tights', 'Knee socks', 'Striped stockings')
  },
  // What each part looks like is in `faces.ts`
  { key: 'face', name: 'Face', options: named('Your Discord picture', 'A face of your own') },
  {
    key: 'brows',
    name: 'Eyebrows',
    options: named('Straight', 'Thick', 'Thin', 'One raised', 'Angry', 'Worried', 'Unibrow', 'None')
  },
  {
    key: 'eyes',
    name: 'Eyes',
    options: named(
      'Round',
      'Sleepy',
      'Almond',
      'With lashes',
      'Wide open',
      'Side-eye',
      'Happy',
      'Tiny dots'
    )
  },
  { key: 'eyeColor', name: 'Color of your eyes', options: EYE_COLORS },
  {
    key: 'nose',
    name: 'Nose',
    options: named('Small', 'Wide', 'Long', 'Button', 'Clown', 'None')
  },
  {
    key: 'mouth',
    name: 'Mouth',
    options: named('Smile', 'Neutral', 'Grin', 'Smirk', 'Sad', 'Amazed', 'Tongue out', 'Lipstick')
  },
  {
    key: 'beard',
    name: 'Facial hair',
    options: named('None', 'Stubble', 'Moustache', 'Goatee', 'Full beard', 'Handlebar')
  },
  {
    key: 'faceDetail',
    name: 'Details',
    options: named('None', 'Freckles', 'Blush', 'Scar', 'Tears', 'Eye bags')
  }
] as const;
export type OutfitKey = (typeof OUTFIT_CHOICES)[number]['key'];

export const PLAIN_OUTFIT: Outfit = { choices: [], emojis: [], picture: null };

/** The first one for what's missing: nothing chosen, or someone's newer version has more */
export function outfitChoice({ choices }: Outfit, key: OutfitKey): number {
  const at = OUTFIT_CHOICES.findIndex((choice) => choice.key === key);
  return OUTFIT_CHOICES[at].options[choices[at]] ? choices[at] : 0;
}
/** Undefined for their own */
export const outfitColor = (outfit: Outfit, key: OutfitKey): number | undefined =>
  (OUTFIT_CHOICES.find((choice) => choice.key === key)!.options as OutfitOption[])[
    outfitChoice(outfit, key)
  ].color;
/** The same outfit with something else in one place */
export const withChoice = (outfit: Outfit, key: OutfitKey, option: number): Outfit => ({
  ...outfit,
  choices: OUTFIT_CHOICES.map((choice) =>
    choice.key === key ? option : outfitChoice(outfit, choice.key)
  )
});
/** By name, for the code to say what it's about */
export const outfitName = (outfit: Outfit, key: OutfitKey): string =>
  OUTFIT_CHOICES.find((choice) => choice.key === key)!.options[outfitChoice(outfit, key)].name;

/** Without what a dress hides, for it to come back when the dress is taken off */
export const visibleIn = (outfit: Outfit): Outfit =>
  outfitName(outfit, 'dress') === 'No dress'
    ? outfit
    : withChoice(withChoice(outfit, 'shirt', 0), 'trousers', 0);

/** Same limits in the plugin */
export const MAX_EMOJIS = 4;
const MAX_EMOJI_CHARS = 16;

/** Nothing else than emojis, in a text: nobody writes on their shirt */
export function emojisIn(text: string): string[] {
  return [...new Intl.Segmenter().segment(text)]
    .map(({ segment }) => segment)
    .filter(
      (part) =>
        /\p{Extended_Pictographic}|^\p{Regional_Indicator}{2}$|\u20e3$/u.test(part) &&
        [...part].length <= MAX_EMOJI_CHARS
    )
    .slice(0, MAX_EMOJIS);
}
