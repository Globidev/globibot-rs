// The sky in the telescope of the stargazing room, see `Telescope.svelte`. Everything is in shares of
// half of what we see, around the middle of the sky
export type Star = { x: number; y: number; size: number; color: string };

/** How far the telescope turns to each side */
export const SKY_REACH = 2.2;
/** How close to the middle the star has to be, and for how long */
export const AIM = 0.2;
export const KEEP_SECONDS = 10;

const COLORS = ['#ffffff', '#dbe7ff', '#ffe9c9', '#ffd7c2'];
/** Looks random, but it's the same sky for everyone */
const pick = (n: number) => {
  const mixed = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
};
export const STARS: Star[] = Array.from({ length: 420 }, (_, i) => ({
  x: (pick(i) * 2 - 1) * (SKY_REACH + 1.4),
  y: (pick(i + 1000) * 2 - 1) * (SKY_REACH + 1.4),
  size: 0.5 + 1.6 * pick(i + 2000) ** 3,
  color: COLORS[Math.floor(pick(i + 3000) * COLORS.length)]
}));

/** The one that isn't a star: slow enough to follow, never still */
export const wandererAt = (seconds: number) => ({
  x: 1.7 * Math.sin(seconds * 0.071 + 1.9),
  y: 1.5 * Math.sin(seconds * 0.053 + 4.1) + 0.12 * Math.sin(seconds * 0.6)
});

/** How long it has been in the middle: lost twice as fast */
export const keepInMiddle = (kept: number, distance: number, seconds: number) =>
  distance < AIM ? Math.min(kept + seconds, KEEP_SECONDS) : Math.max(kept - 2 * seconds, 0);
