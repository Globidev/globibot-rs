// The custom emojis of Discord in what people say. The llm plugin sends them by name. In texts, each
// becomes a single character that Unicode leaves to us: texts can then be cut, measured and shouted
// without anyone knowing about emojis but who draws them
// `uses` is only for the ones of other servers: in how many messages of ours they are
export type Emojis = Record<string, { id: string; is_animated: boolean; uses?: number }>;
export type ShownEmoji = { id: string; name: string; isAnimated: boolean };

const FIRST = 0xe000;
const LAST = 0xf8ff;
const shown: ShownEmoji[] = [];

/** `:name:` becomes a character for `emojiOf`, for the names in `emojis`: the first ones win */
export function withEmojis(text: string, ...emojis: Emojis[]): string {
  return text.replace(/:(\w+):/g, (written, name: string) => {
    const known = emojis.find((some) => Object.hasOwn(some, name))?.[name];
    if (!known) return written;
    let index = shown.findIndex(({ id }) => id === known.id);
    if (index === -1) {
      if (FIRST + shown.length > LAST) return written;
      index = shown.push({ id: known.id, name, isAnimated: known.is_animated }) - 1;
    }
    return String.fromCharCode(FIRST + index);
  });
}

export const emojiOf = (character: string): ShownEmoji | undefined =>
  shown[character.charCodeAt(0) - FIRST];

/** The texts and the emojis, in order */
export const splitEmojis = (text: string): (string | ShownEmoji)[] =>
  text
    .split(/([\ue000-\uf8ff])/)
    .filter((part) => part !== '')
    .map((part) => emojiOf(part) ?? part);

/** Discord makes them bigger too */
export const isOnlyEmojis = (text: string) =>
  splitEmojis(text).every((part) => typeof part !== 'string' || part.trim() === '');

/** `size` in pixels, one of Discord's: 48, 96... */
export const emojiUrl = (id: string, size: number, isAnimated = false) =>
  `https://cdn.discordapp.com/emojis/${id}.webp?size=${size}${isAnimated ? '&animated=true' : ''}`;

const MAX_SUGGESTIONS = 8;
/** For the `:name` being written at the end of `text`: the names that start with it come first, then
 * the emojis of our server, then the ones people use the most */
export function suggestEmojis(text: string, emojis: Emojis): ShownEmoji[] {
  const written = /(?:^|[^\w:]):(\w{2,})$/.exec(text)?.[1].toLowerCase();
  if (!written) return [];
  return Object.entries(emojis)
    .map(([name, { id, is_animated, uses = Infinity }]) => ({
      emoji: { id, name, isAnimated: is_animated },
      uses,
      at: name.toLowerCase().indexOf(written)
    }))
    .filter(({ at }) => at !== -1)
    .toSorted(
      (a, b) =>
        Number(a.at > 0) - Number(b.at > 0) || (a.uses === b.uses ? 0 : b.uses > a.uses ? 1 : -1)
    )
    .slice(0, MAX_SUGGESTIONS)
    .map(({ emoji }) => emoji);
}
export const completeEmoji = (text: string, name: string) => text.replace(/:\w+$/, `:${name}: `);

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
/** To draw on a canvas, without moving. Null when Discord doesn't have it anymore */
export function loadEmoji(id: string): Promise<HTMLImageElement | null> {
  let picture = pictures.get(id);
  if (!picture) {
    picture = new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = emojiUrl(id, 96);
    });
    pictures.set(id, picture);
  }
  return picture;
}
