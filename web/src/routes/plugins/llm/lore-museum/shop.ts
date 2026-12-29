// What the mall sells for chips of the casino, and its bank. The plugin (`purse.rs`) has the prices,
// what everyone owns and all the counting: the website only shows it, and asks
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { isWorn, ON_TOP, toggleAccessory } from './accessories';
import { THING_SPOTS, type ChoiceKey } from './bedrooms';
import { PHONE_CASES } from './phone-cases';
import { outfitName, withChoice, type Outfit, type OutfitKey } from './outfits';

/** Where things are sold in the mall, by index in its shops */
export const COUNTERS = [
  'clothes',
  'accessories',
  'furniture',
  'capsules',
  'phones',
  'bank'
] as const;
export type Counter = (typeof COUNTERS)[number];

/** What someone gets to pick once they own it: `option` is its index there. The same in the plugin,
 * which refuses what they don't own */
type Unlocks =
  | { outfit: OutfitKey; option: number }
  | { accessory: number }
  // For things against a wall it's one of the four places, they all have it
  | { bedroom: ChoiceKey; option: number };
export type Good = { key: string; name: string; counter: Counter; unlocks: Unlocks };

export const GOODS: Good[] = [
  good('clothes', 'kimono', 'Kimono', { outfit: 'shirt', option: 6 }),
  good('clothes', 'golden_kimono', 'Golden kimono', { outfit: 'shirt', option: 7 }),
  good('clothes', 'judo_gi', 'Judo gi', { outfit: 'shirt', option: 8 }),
  good('clothes', 'happi_coat', 'Happi coat', { outfit: 'jacket', option: 7 }),
  good('clothes', 'sukajan', 'Sukajan', { outfit: 'jacket', option: 8 }),
  good('clothes', 'tuxedo', 'Tuxedo', { outfit: 'jacket', option: 9 }),
  good('clothes', 'space_suit', 'Space suit', { outfit: 'jacket', option: 10 }),
  good('clothes', 'hakama', 'Hakama', { outfit: 'trousers', option: 6 }),
  good('clothes', 'leather_trousers', 'Leather trousers', { outfit: 'trousers', option: 7 }),
  good('clothes', 'geta', 'Geta', { outfit: 'shoes', option: 6 }),
  good('clothes', 'light_sneakers', 'Light-up sneakers', { outfit: 'shoes', option: 7 }),
  good('clothes', 'golden_sneakers', 'Golden sneakers', { outfit: 'shoes', option: 8 }),
  good('accessories', 'straw_hat', 'Straw hat', { accessory: 22 }),
  good('accessories', 'folding_fan', 'Folding fan', { accessory: 23 }),
  good('accessories', 'paper_umbrella', 'Paper umbrella', { accessory: 24 }),
  good('accessories', 'fox_mask', 'Fox mask', { accessory: 25 }),
  good('accessories', 'cat_backpack', 'Lucky cat backpack', { accessory: 26 }),
  good('accessories', 'halo', 'Halo', { accessory: 27 }),
  good('furniture', 'tatami', 'Tatami floor', { bedroom: 'floor', option: 4 }),
  good('furniture', 'futon', 'Futon', { bedroom: 'bed', option: 5 }),
  good('furniture', 'capsule_bed', 'Capsule bed', { bedroom: 'bed', option: 6 }),
  good('furniture', 'kotatsu', 'Kotatsu', { bedroom: 'window', option: 15 }),
  good('furniture', 'zen_garden', 'Zen garden', { bedroom: 'window', option: 16 }),
  good('furniture', 'vending_machine', 'Vending machine', { bedroom: 'window', option: 17 }),
  good('furniture', 'samurai_armor', 'Samurai armor', { bedroom: 'window', option: 18 }),
  good('phones', 'case_sakura', 'Sakura', { outfit: 'phoneCase', option: 5 }),
  good('phones', 'case_wave', 'Great wave', { outfit: 'phoneCase', option: 6 }),
  good('phones', 'case_doner', 'Doner', { outfit: 'phoneCase', option: 7 }),
  good('phones', 'case_pigeon', 'Pigeon', { outfit: 'phoneCase', option: 8 }),
  good('phones', 'case_arcade', 'Arcade', { outfit: 'phoneCase', option: 9 }),
  good('phones', 'case_transparent', 'Transparent', { outfit: 'phoneCase', option: 10 }),
  good('phones', 'case_neon', 'Neon', { outfit: 'phoneCase', option: 11 }),
  good('phones', 'case_gold', 'Solid gold', { outfit: 'phoneCase', option: 12 }),
  good('clothes', 'evening_gown', 'Evening gown', { outfit: 'dress', option: 6 }),
  good('clothes', 'gothic_dress', 'Gothic dress', { outfit: 'dress', option: 7 }),
  good('clothes', 'tulle_skirt', 'Tulle skirt', { outfit: 'trousers', option: 11 }),
  good('clothes', 'fur_coat', 'Faux fur coat', { outfit: 'jacket', option: 12 }),
  good('accessories', 'flower_crown', 'Flower crown', { outfit: 'inHair', option: 2 }),
  good('accessories', 'tiara', 'Tiara', { outfit: 'inHair', option: 3 }),
  good('accessories', 'quilted_bag', 'Quilted bag', { outfit: 'bag', option: 2 }),
  good('accessories', 'mermaid_waves', 'Mermaid waves', { outfit: 'hairstyle', option: 9 }),
  good('furniture', 'canopy_bed', 'Canopy bed', { bedroom: 'bed', option: 7 }),
  good('furniture', 'dollhouse', 'Dollhouse', { bedroom: 'window', option: 23 }),
  // Never sold, some people just have them
  good('accessories', 'secret_hat', 'Question mark hat', { accessory: 29 }),
  good('phones', 'case_secret', 'Question mark', { outfit: 'phoneCase', option: 13 })
];

function good(counter: Counter, key: string, name: string, unlocks: Unlocks): Good {
  return { counter, key, name, unlocks };
}

/** Ours only: nobody else is told what we owe */
export type Wallet = {
  chips: number;
  // Keys of `GOODS`
  owned: string[];
  savings: number;
  // What's left to pay back, with the fee. 0 without a loan
  owed: number;
  // They agreed to be on the poster of the bank
  is_wanted: boolean;
};

/** With everything there is to know when the page connects. Missing with older plugins */
export type Mall = {
  prices: Record<string, number>;
  capsule_price: number;
  // How much can be borrowed at once
  max_loan: number;
  // By user, how many they have of each of `CAPSULES`, by index
  capsules: Record<string, Record<number, number>>;
  // Who owes the most, of those who agreed to be on the poster
  wanted: Wanted | null;
};
export type Wanted = { member: DiscordMember; owed: number };

/** What we ask, as `{ type: 'mall', action }` */
export type MallAction =
  // For the free chips of the day
  | { do: 'enter' }
  | { do: 'buy'; item: string }
  | { do: 'draw_capsule' }
  | { do: 'borrow'; chips: number }
  | { do: 'repay'; chips: number }
  | { do: 'deposit'; chips: number }
  | { do: 'withdraw'; chips: number }
  | { do: 'show_wanted'; is_shown: boolean };

/** What comes from the plugin. `show_wallet` asks for the first one */
export type MallMessage =
  // Only to who asked
  | { type: 'wallet'; wallet: Wallet }
  // To everyone, for the pages of that user to ask again
  | { type: 'wallet_changed'; user_id: string }
  // `id` is the visitor who did it
  | { type: 'bought'; id: number; item: string }
  | {
      type: 'capsule_drawn';
      id: number;
      user_id: string;
      capsule: number;
      is_new: boolean;
      // All they have now
      capsules: Record<number, number>;
    }
  | { type: 'wanted_changed'; wanted: Wanted | null };

// What follows is only for the website

export const outfitGood = (key: OutfitKey, option: number) =>
  GOODS.find(
    ({ unlocks }) => 'outfit' in unlocks && unlocks.outfit === key && unlocks.option === option
  );
/** On display with the others, without a price: the plugin doesn't know them */
export const FREE_CASES: Good[] = PHONE_CASES.flatMap(({ name }, option) =>
  outfitGood('phoneCase', option)
    ? []
    : [good('phones', `free_case_${option}`, name, { outfit: 'phoneCase', option })]
);
export const accessoryGood = (accessory: number) =>
  GOODS.find(({ unlocks }) => 'accessory' in unlocks && unlocks.accessory === accessory);
export const bedroomGood = (key: ChoiceKey, option: number) =>
  GOODS.find(({ unlocks }) => {
    if (!('bedroom' in unlocks) || unlocks.option !== option) return false;
    // `window` is any place against a wall
    return unlocks.bedroom === key || (unlocks.bedroom === 'window' && key in THING_SPOTS);
  });

/** Whether people can pick something: `hidden` is for what the plugin doesn't sell yet */
export type Lock = 'open' | 'hidden' | { price: number };
/** Without a good it's free. Nothing is ours until we have the wallet */
export function lockOf(
  good: Good | undefined,
  mall: Pick<Mall, 'prices'> | null,
  wallet: Pick<Wallet, 'owned'> | null
): Lock {
  if (!good) return 'open';
  // Also without a price: not everything is sold
  if (wallet?.owned.includes(good.key)) return 'open';
  const price = mall?.prices[good.key];
  return price === undefined ? 'hidden' : { price };
}

/** What we'd look like with it. What would hide it comes off */
export function tryOn(
  { unlocks }: Good,
  worn: { outfit: Outfit; accessories: number }
): { outfit: Outfit; accessories: number } {
  if ('accessory' in unlocks) {
    const { accessory } = unlocks;
    const { accessories } = worn;
    return {
      ...worn,
      accessories: isWorn(accessories, accessory)
        ? accessories
        : toggleAccessory(accessories, accessory)
    };
  }
  if (!('outfit' in unlocks)) return worn;
  let outfit = withChoice(worn.outfit, unlocks.outfit, unlocks.option);
  const isInSuit = outfitName(outfit, 'jacket') === 'Space suit';
  // A dress goes over the shirt and the trousers, a hat over the hair
  const isOnHead = unlocks.outfit === 'inHair' || unlocks.outfit === 'hairstyle';
  const accessories = isOnHead ? worn.accessories & ~ON_TOP : worn.accessories;
  if (unlocks.outfit === 'shirt' || unlocks.outfit === 'trousers')
    outfit = withChoice(outfit, 'dress', 0);
  const isUnderSuit = ['trousers', 'bag'].includes(unlocks.outfit) && isInSuit;
  if (unlocks.outfit === 'shirt' || unlocks.outfit === 'dress' || isUnderSuit)
    outfit = withChoice(outfit, 'jacket', 0);
  const goesOverRobe = ['Hakama', 'Tulle skirt'];
  const isInRobe = ['Kimono', 'Golden kimono'].includes(outfitName(outfit, 'shirt'));
  const trousers = outfitName(outfit, 'trousers');
  if (unlocks.outfit === 'trousers' && isInRobe && !goesOverRobe.includes(trousers))
    outfit = withChoice(outfit, 'shirt', 0);
  return { outfit, accessories };
}

/** The bank's, same as in the plugin */
export const withFee = (chips: number) => Math.ceil((chips * 11) / 10);
/** Out of the free chips of the day */
export const PAID_BACK_PER_DAY = 50;
