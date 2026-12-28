// The key of each thing that can be done where we stand, for none to need the mouse

/** For the ones without a key of their own. By position, and at the same place on most keyboards.
 * Nothing else in the house uses them while people walk around */
export const SPARE_KEYS = ['H', 'J', 'K', 'L', 'N', 'U', 'I', 'O'];

type Wish = {
  /** What E does */
  isMain?: boolean;
  /** Its own key, also while E does it. Null when it has to be clicked */
  own?: string | null;
};

/** With the key to show, in the order they're shown: letters go to whoever asks first */
export function giveKeys<T extends Wish>(actions: T[]): (T & { key: string | null })[] {
  const taken = new Set<string>();
  const spare = [...SPARE_KEYS];
  return actions.map((action) => {
    const { isMain, own } = action;
    if (isMain) return { ...action, key: 'E' };
    if (own === null) return { ...action, key: null };
    const key = own && !taken.has(own) ? own : (spare.shift() ?? null);
    if (key) taken.add(key);
    return { ...action, key };
  });
}

/** The one of that key. Not of E: it does more than what's shown, like doors */
export const actionOf = <T extends Wish & { key: string | null }>(actions: T[], code: string) =>
  actions.find(({ key, isMain }) => !isMain && code === `Key${key}`) ??
  actions.find(({ own, isMain }) => isMain && code === `Key${own}`);
