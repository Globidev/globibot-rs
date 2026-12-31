// What's on the TVs of the house on New Year's Eve while nobody picked anything: the pictures of the
// starboard and of the food channel fly by, slow down, and one wins an award. Only depends on the
// time, so everyone sees the same
import * as THREE from 'three';
import type { FoodPost } from './food';
import { canvasTexture, newCanvas } from './furniture';
import { clockText, isCelebrating, type NewYear } from './newyear';
import { pictureUrl, shuffled, type Board, type StarboardPost } from './starboard';

const EVERY_SECONDS = 9;
const SPIN_SECONDS = 4.8;
/** How many go by each time. A prime number, for all of them to win at some point */
export const PER_SPIN = 29;
const [STARRED, FOOD] = [22, 14];

type Slot = { board: Board; post: StarboardPost } | { emoji: string; title: string; by: string };

const JOKES: Slot[] = [
  { emoji: '🥙', title: 'ONE (1) FREE DONER', by: '* not free' },
  { emoji: '🐦', title: 'PIGEON OF THE YEAR', by: 'Unanimous. The pigeon was on the jury' }
];
const FOOD_AWARDS = [
  'Dish of the year',
  'Illegal in Italy',
  'Would eat again',
  'Legally, this is a soup',
  'Best supporting potato',
  'The bossman is jealous',
  'Needs more garlic sauce',
  '3 a.m. energy',
  'The butler asked for seconds',
  'Contains one (1) vegetable, probably',
  'Three stars, all from the pigeon'
];
const AWARDS = [
  'Moment of the year',
  'Context not included',
  'Certified banger',
  'Museum quality',
  'Exhibit A',
  'Nobody remembers why',
  'Peer reviewed',
  'Best picture: it is a picture',
  'Do not explain this to your parents',
  'The butler denies everything',
  'Coming with us to the new year'
];

/** Of the ones that have the most stars, both kinds mixed. The same for everyone */
export function reelOf(posts: StarboardPost[], food: FoodPost[], year: number): Slot[] {
  const best = (among: StarboardPost[], board: Board, count: number) =>
    among
      .filter(({ image, stars }) => image && stars > 0)
      .toSorted((a, b) => b.stars - a.stars)
      .slice(0, count)
      .map((post) => ({ board, post }));
  const pictures = [...best(posts, 'starboard', STARRED), ...best(food, 'food', FOOD)].toSorted(
    (a, b) => shuffled(`${year} ${a.post.id}`) - shuffled(`${year} ${b.post.id}`)
  );
  if (pictures.length < 6) return [];
  const slots: Slot[] = [...pictures];
  slots.splice(Math.floor(slots.length / 3), 0, JOKES[0]);
  slots.splice(Math.floor((2 * slots.length) / 3), 0, JOKES[1]);
  // The same one would win every time
  return slots.length % PER_SPIN === 0 ? slots.slice(1) : slots;
}

/** Where a spin stops: not always in the middle of the picture */
const stopOf = (spin: number) => spin * PER_SPIN + 0.7 * (shuffled(`stop ${spin}`) / 2 ** 32 - 0.5);

/** What's in the middle at a time in seconds: `position` is in pictures */
export function reelAt(seconds: number, isStill = false) {
  const spin = Math.floor(seconds / EVERY_SECONDS);
  const age = seconds - spin * EVERY_SECONDS;
  const share = isStill ? 1 : Math.min(age / SPIN_SECONDS, 1);
  const position = THREE.MathUtils.lerp(stopOf(spin - 1), stopOf(spin), 1 - (1 - share) ** 3.4);
  // For how long it has been there, null until it is
  const stopped = share === 1 ? age - (isStill ? 0 : SPIN_SECONDS) : null;
  return { spin, position, stopped };
}

/** Like in the games: the more stars, the rarer */
const RARITIES = [
  { name: 'LEGENDARY', color: '#fbbf24', share: 0.12 },
  { name: 'EPIC', color: '#e879f9', share: 0.35 },
  { name: 'RARE', color: '#60a5fa', share: 0.7 },
  { name: 'COMMON', color: '#a1a1aa', share: 1 }
];

const [WIDTH, HEIGHT] = [1024, 576];
const BAND = { top: 84, height: 270 };
const PICTURE_WIDTH = 360;
const STEP = PICTURE_WIDTH + 12;

export function createNewYearReel() {
  const { canvas, context } = newCanvas(WIDTH, HEIGHT);
  const texture = canvasTexture(canvas);
  // Drawn again all the time
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  let slots: Slot[] = [];
  // As big as they're shown, once they're there
  let pictures: (HTMLCanvasElement | null)[] = [];
  let rarities: (typeof RARITIES)[number][] = [];
  let posts: { starboard: StarboardPost[]; food: FoodPost[] } = { starboard: [], food: [] };
  let shown = '';
  let asked = '';

  async function load(slot: Slot, i: number, into: typeof pictures) {
    const { canvas, context } = newCanvas(PICTURE_WIDTH, BAND.height);
    if ('emoji' in slot) {
      context.fillStyle = '#4c1d95';
      context.fillRect(0, 0, PICTURE_WIDTH, BAND.height);
      context.font = '170px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(slot.emoji, PICTURE_WIDTH / 2, BAND.height / 2 + 8);
    } else {
      const image = new Image();
      image.src = pictureUrl(slot.post, true, slot.board);
      await image.decode();
      const scale = Math.max(PICTURE_WIDTH / image.width, BAND.height / image.height);
      const [width, height] = [image.width * scale, image.height * scale];
      context.drawImage(
        image,
        (PICTURE_WIDTH - width) / 2,
        (BAND.height - height) / 2,
        width,
        height
      );
    }
    into[i] = canvas;
  }

  /** Each asks Discord for a picture: a few at a time */
  async function loadAll(all: Slot[], into: typeof pictures) {
    const left = all.entries();
    const loadNext = async () => {
      for (const [i, slot] of left) {
        if (into !== pictures) return;
        await load(slot, i, into).catch(() => {});
      }
    };
    await Promise.all(Array.from({ length: 4 }, loadNext));
  }

  function write(text: string, font: string, color: string, y: number) {
    context.font = `${font} system-ui, sans-serif`;
    context.fillStyle = color;
    context.fillText(text, WIDTH / 2, y, WIDTH - 60);
  }

  function draw(newYear: NewYear, { spin, position, stopped }: ReturnType<typeof reelAt>) {
    const { year, next, latest } = newYear;
    const winner = Math.round(position);
    const indexOf = (n: number) => ((n % slots.length) + slots.length) % slots.length;
    const won = slots[indexOf(winner)];
    const rarity = rarities[indexOf(winner)];
    context.fillStyle = '#1b1440';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    write(`🏆 THE ${year - 1} AWARDS 🏆`, '800 44px', '#fcd34d', 44);

    context.fillStyle = '#0c0820';
    context.fillRect(0, BAND.top - 8, WIDTH, BAND.height + 16);
    const drawSlot = (n: number, scale: number) => {
      const i = indexOf(n);
      const [width, height] = [PICTURE_WIDTH * scale, BAND.height * scale];
      const x = WIDTH / 2 + (n - position) * STEP - width / 2;
      const y = BAND.top + (BAND.height - height) / 2;
      const picture = pictures[i];
      context.fillStyle = '#2e2660';
      context.fillRect(x, y, width, height);
      if (picture) context.drawImage(picture, x, y, width, height);
      context.fillStyle = rarities[i].color;
      context.fillRect(x, y + height - 10, width, 10);
      return { x, y, width, height };
    };
    for (let n = winner - 2; n <= winner + 2; n++) drawSlot(n, 1);
    if (stopped === null) {
      context.fillStyle = '#fcd34d';
      context.fillRect(WIDTH / 2 - 3, BAND.top - 8, 6, BAND.height + 16);
      write('And the award goes to…', '600 40px', '#ddd6fe', 410);
    } else {
      context.fillStyle = 'rgb(12 8 32 / 0.65)';
      context.fillRect(0, BAND.top - 8, WIDTH, BAND.height + 16);
      const { x, y, width, height } = drawSlot(winner, 1 + 0.08 * Math.min(stopped / 0.2, 1));
      context.strokeStyle = rarity.color;
      context.lineWidth = 8;
      context.strokeRect(x, y, width, height);
      const isJoke = 'emoji' in won;
      const awards = !isJoke && won.board === 'food' ? FOOD_AWARDS : AWARDS;
      const title = isJoke ? won.title : awards[shuffled(`award ${spin}`) % awards.length];
      write(title, '800 48px', rarity.color, 404);
      const by = isJoke ? won.by : `${won.post.author} · ${won.post.stars} ⭐`;
      write(`${rarity.name} · ${by}`, '500 30px', '#ddd6fe', 452);
    }

    context.fillStyle = '#f2b632';
    context.fillRect(0, 488, WIDTH, HEIGHT - 488);
    const line =
      latest && (isCelebrating(newYear) || !next)
        ? `Happy ${year}, ${latest.city}!`
        : next
          ? `${year} in ${next.city} in ${clockText(next.seconds)}`
          : '';
    write(line, '800 58px', '#1b1440', 534);
    texture.needsUpdate = true;
  }

  return {
    texture,
    setPosts(change: Partial<typeof posts>) {
      posts = { ...posts, ...change };
    },
    /** False when the countdown has to be in big instead. `seconds` are the ones of the clock */
    update(newYear: NewYear | null, seconds: number, isStill: boolean): boolean {
      if (!newYear) return false;
      const { year, next, latest } = newYear;
      const key = JSON.stringify([year, posts.starboard.length, posts.food.length]);
      if (key !== asked) {
        asked = key;
        slots = reelOf(posts.starboard, posts.food, year);
        const stars = slots
          .map((slot) => ('emoji' in slot ? Infinity : slot.post.stars))
          .toSorted((a, b) => b - a);
        rarities = slots.map((slot) => {
          const rank = 'emoji' in slot ? 0 : stars.indexOf(slot.post.stars) / slots.length;
          return RARITIES.find(({ share }) => rank < share)!;
        });
        pictures = slots.map(() => null);
        void loadAll(slots, pictures);
      }
      if ((next && next.seconds <= 60) || (latest && latest.seconds < 30)) return false;
      if (pictures.filter(Boolean).length < Math.max(6, slots.length / 2)) return false;
      const at = reelAt(seconds, isStill);
      // Once it stopped, only the countdown changes
      const text =
        at.stopped === null || (at.stopped < 0.3 && !isStill)
          ? ''
          : `${at.spin} ${Math.ceil(next?.seconds ?? 0)} ${pictures.filter(Boolean).length}`;
      if (text === '' || text !== shown) draw(newYear, at);
      shown = text;
      return true;
    }
  };
}
