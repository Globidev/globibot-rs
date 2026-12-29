// What's under people's feet: the floor, or furniture they jumped on. Heights are above the floor,
// in meters. Only for who walks: vehicles, pets and the staff go around all furniture

/** How high our feet are, and how fast they go up */
export type Height = { height: number; speed: number };

/** What people climb without a jump, also at the end of one */
export const STEP = 0.25;
const GRAVITY = 12;
export const JUMP_SPEED = 4.4;
/** The highest that people get on from the floor */
export const MAX_CLIMB = JUMP_SPEED ** 2 / (2 * GRAVITY) + STEP;

/** `tops` are the heights of all that's at one place: infinite for what nobody can stand on */
export const isInTheWay = (tops: number[], feet: number) => tops.some((top) => top > feet + STEP);
export const groundOf = (tops: number[], feet: number) =>
  Math.max(0, ...tops.filter((top) => top <= feet + STEP));

/** In a jump, off an edge, or up and down a step. `most` is how high they can be there */
export function fall(
  { height, speed }: Height,
  ground: number,
  seconds: number,
  most = Infinity
): Height {
  if (speed === 0 && height - ground <= STEP) return { height: ground, speed: 0 };
  const next = Math.min(height + speed * seconds, most);
  return next > ground
    ? { height: next, speed: speed - GRAVITY * seconds }
    : { height: ground, speed: 0 };
}
