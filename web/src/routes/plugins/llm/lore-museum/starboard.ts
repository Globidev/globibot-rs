// What got enough stars on Discord, hung in the house. See `plugins/llm/src/starboard.rs`
import { around, type Rect } from './city';
import { HOUSE } from './house';

export type StarboardPost = {
  id: string;
  author: string;
  // Empty for only a picture
  text: string;
  stars: number;
  link: string;
  // In seconds
  posted_at: number;
  // The size of the original
  image: { width: number; height: number } | null;
  // What it answers
  reply_to: { author: string; text: string } | null;
};

/** `food` is what's in the kitchen, see `food.ts`, and `slop` the day of the Slop-Off */
export type Board = 'starboard' | 'food' | 'slop';

/** The latest first. Empty when there's none, or when the plugin doesn't have it yet */
export async function loadPosts<T extends StarboardPost>(board: Board): Promise<T[]> {
  try {
    const response = await fetch(`/plugin-api/llm/${board}`);
    if (!response.ok) throw new Error(`${response.status}`);
    return await response.json();
  } catch (err) {
    console.warn(`No ${board}:`, err);
    return [];
  }
}

/** `small` is enough for a wall */
export const pictureUrl = ({ id }: StarboardPost, small: boolean, board: Board = 'starboard') =>
  `/plugin-api/llm/${board}/image?id=${id}&small=${small}`;

const COLUMNS = 6;
const LATEST = 4;
const QUOTES = 2;
// The day picks from this many of the most starred
const BEST_PICTURES = 36;
const BEST_QUOTES = 12;

/** On the north wall, between the elevator and the doner. Where the middle of each frame is */
export const GALLERY = { x: 17.45, top: 3.55, bottom: 1.75, every: 2.05, z: HOUSE.north };
export const GALLERY_SPOTS = [GALLERY.bottom, GALLERY.top].flatMap((y) =>
  Array.from({ length: COLUMNS }, (_, i) => ({
    x: GALLERY.x + (i - (COLUMNS - 1) / 2) * GALLERY.every,
    y,
    z: GALLERY.z,
    rotationY: 0
  }))
);
export const GALLERY_RECT: Rect = around(GALLERY, COLUMNS * GALLERY.every, 0.1);

/** The same ones for everyone on the same `day`: the latest, then some of the most starred */
export function picksOfTheDay(posts: StarboardPost[], day: number): StarboardPost[] {
  const pictures = posts.filter(({ image }) => image);
  const latest = pictures.slice(0, LATEST);
  const best = (among: StarboardPost[], from: number, count: number) =>
    among
      .toSorted((a, b) => b.stars - a.stars)
      .slice(0, from)
      .map((post) => ({ post, order: shuffled(`${day} ${post.id}`) }))
      .toSorted((a, b) => a.order - b.order)
      .slice(0, count)
      .map(({ post }) => post);

  const quotes = best(
    posts.filter(({ image }) => !image),
    BEST_QUOTES,
    QUOTES
  );
  const rest = GALLERY_SPOTS.length - latest.length - quotes.length;
  const others = best(pictures.slice(LATEST), BEST_PICTURES, rest);
  return [...latest, ...others, ...quotes];
}

/** Always the same number for a text (FNV-1a) */
export function shuffled(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  // Texts that only end differently would stay close otherwise
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/** As big as possible in there, with the same proportions */
export function fitIn(size: { width: number; height: number }, width: number, height: number) {
  const scale = Math.min(width / size.width, height / size.height);
  return { width: size.width * scale, height: size.height * scale };
}
