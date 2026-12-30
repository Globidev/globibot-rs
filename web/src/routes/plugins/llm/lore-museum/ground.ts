// What's under people's feet: the floor, or furniture they jumped on. Heights are above the floor,
// in meters. Only for who walks: vehicles, pets and the staff go around all furniture

/** How high our feet are, and how fast they go up */
export type Height = { height: number; speed: number };

/** What people climb without a jump, also at the end of one */
export const STEP = 0.25;
const GRAVITY = 12;
export const JUMP_SPEED = 4.4;
/** In seconds: how long after an edge people can still jump, and how early before they land */
export const COYOTE = 0.12;
export const EARLY = 0.12;
/** The highest that people get on from the floor */
export const MAX_CLIMB = JUMP_SPEED ** 2 / (2 * GRAVITY) + STEP;

/** Something at one place, from where to where. Its top is infinite when nobody can stand on it */
export type Solid = { bottom: number; top: number };
/** With their hair */
const TALL = 1.9;

export const isInTheWay = (solids: Solid[], feet: number) =>
  solids.some(({ bottom, top }) => top > feet + STEP && bottom < feet + TALL);
export const groundOf = (solids: Solid[], feet: number) =>
  Math.max(0, ...solids.map(({ top }) => top).filter((top) => top <= feet + STEP));
/** How high their feet can get in a jump, below what's above them */
export const roofOf = (solids: Solid[], feet: number) =>
  Math.min(...solids.map(({ bottom }) => bottom - TALL).filter((most) => most >= feet));

/** In a jump, off an edge, or up and down a step. `most` is how high they can be there */
export function fall(
  { height, speed }: Height,
  ground: number,
  seconds: number,
  most = Infinity,
  gravity = GRAVITY
): Height {
  if (speed === 0 && height - ground <= STEP) return { height: ground, speed: 0 };
  // As high with any number of frames per second
  const next = Math.min(height + speed * seconds - (gravity * seconds ** 2) / 2, most);
  // They don't stay up there
  const upwards = next === most ? Math.min(speed, 0) : speed;
  // Never exactly 0 in the air: that's for who stands
  return next > ground
    ? { height: next, speed: upwards - gravity * seconds || -1e-6 }
    : { height: ground, speed: 0 };
}
