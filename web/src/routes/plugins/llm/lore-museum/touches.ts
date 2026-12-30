// What people do to someone close. The plugin says which ones it knows

/** Same as `Touch` in `museum.rs` of the llm plugin */
export type TouchName = 'slap' | 'high_five' | 'hug' | 'kiss' | 'pat' | 'poke' | 'tuck_in';

type TouchInfo = {
  emoji: string;
  name: string;
  label: (username: string) => string;
  /** To whom it's done, after the name of who did it */
  told: string;
  /** Above the head of whom it's done to */
  reply: string | null;
  /** We step forward for it */
  isUpClose: boolean;
};

export const TOUCHES: Record<TouchName, TouchInfo> = {
  slap: {
    emoji: '🖐️',
    name: 'Slap',
    label: (username) => `Slap ${username}`,
    told: 'slapped you',
    reply: null,
    isUpClose: false
  },
  high_five: {
    emoji: '🙌',
    name: 'High five',
    label: (username) => `High five ${username}`,
    told: 'gave you a high five',
    reply: '🙌',
    isUpClose: true
  },
  hug: {
    emoji: '🤗',
    name: 'Hug',
    label: (username) => `Hug ${username}`,
    told: 'hugged you',
    reply: '💛',
    isUpClose: true
  },
  kiss: {
    emoji: '😘',
    name: 'Blow a kiss',
    label: (username) => `Blow ${username} a kiss`,
    told: 'blew you a kiss',
    reply: '💕',
    isUpClose: false
  },
  pat: {
    emoji: '😌',
    name: 'Pat',
    label: (username) => `Pat ${username} on the head`,
    told: 'patted you on the head',
    reply: '☺️',
    isUpClose: true
  },
  poke: {
    emoji: '👉',
    name: 'Poke',
    label: (username) => `Poke ${username}`,
    told: 'poked you',
    reply: '❗',
    isUpClose: true
  },
  tuck_in: {
    emoji: '🌙',
    name: 'Tuck in',
    label: (username) => `Tuck ${username} in`,
    told: 'tucked you in',
    reply: null,
    isUpClose: false
  }
};

/** From the top, clockwise. Tucking in has its own button, for who lies in a bed */
export const WHEEL: TouchName[] = ['slap', 'high_five', 'hug', 'kiss', 'pat', 'poke'];

/** In pixels. Further out when there are many, for them not to touch */
export const radiusOf = (count: number) => Math.max(112, count * 14);
const DEAD_ZONE = 36;

/** The one in that direction from the center of a wheel of `count`. Null in its middle */
export function wheelIndexAt(dx: number, dy: number, count: number): number | null {
  if (count === 0 || Math.hypot(dx, dy) < DEAD_ZONE) return null;
  const turn = Math.atan2(dx, -dy) / (2 * Math.PI);
  return (Math.round(turn * count) + count) % count;
}

export function placeOnWheel(index: number, count: number): { x: number; y: number } {
  const angle = (index / count) * 2 * Math.PI;
  const radius = radiusOf(count);
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}
