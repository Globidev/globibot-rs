// The marquee between the entrance and the cinema: the next movie night, planned by anyone. The llm
// plugin (`movie_nights.rs`) keeps them and who has a ticket, and calls these on Discord. With a link,
// it puts it on the TV of the cinema at the start. Otherwise the host plays the film
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { createBulbs } from './casino-hall';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { HOUSE_HEIGHT } from './house';
import { videoOf } from './karaoke';
import { parseChannel } from './tv';

/** What the TV of the cinema can play by itself. Same as in the llm plugin */
export type FilmLink = { site: 'twitch'; channel: string } | { site: 'youtube'; video: string };

/** From a link, null when the TV can't play it */
export function filmOf(text: string): FilmLink | null {
  const video = videoOf(text);
  if (video) return { site: 'youtube', video };
  // Not a name alone: any word could be one
  const channel = text.includes('/') ? parseChannel(text) : null;
  return channel ? { site: 'twitch', channel } : null;
}
export const filmUrl = (link: FilmLink) =>
  link.site === 'youtube'
    ? `https://youtu.be/${link.video}`
    : `https://www.twitch.tv/${link.channel}`;

/** Same as in the llm plugin */
export type MovieNight = {
  id: number;
  host: DiscordMember;
  title: string;
  /** Or a link. Can be empty */
  note: string;
  /** Older plugins have none */
  link?: FilmLink | null;
  /** In seconds since 1970 */
  starts_at: number;
  /** The host has the first one */
  tickets: DiscordMember[];
};
export type Plan = Pick<MovieNight, 'title' | 'note' | 'link' | 'starts_at'>;

/** Same as in the llm plugin, like all of these */
export const MAX_TITLE_CHARS = 60;
export const MAX_NOTE_CHARS = 160;
export const MAX_NIGHTS = 5;
const SHOWING_SECS = 3 * 3600;
export const MAX_AHEAD_SECS = 90 * 86_400;
/** A minute more than in the plugin, for clocks that differ */
export const MIN_AHEAD_SECS = 6 * 60;

/** `now` is in seconds, like everything here */
export const isShowing = ({ starts_at }: MovieNight, now: number) => now >= starts_at;

/** Without the ones that are over: the plugin only says so to who comes */
export const currentNights = (nights: MovieNight[], now: number) =>
  nights.filter(({ starts_at }) => now < starts_at + SHOWING_SECS);

/** What's on, or what's next. `nights` are sorted, like the plugin sends them */
export function nightOnSign(nights: MovieNight[], now: number): MovieNight | null {
  const current = currentNights(nights, now);
  return current.findLast((night) => isShowing(night, now)) ?? current[0] ?? null;
}

export const hasTicket = ({ tickets }: MovieNight, userId: string | undefined) =>
  tickets.some(({ user_id }) => user_id === userId);

export function countdown(night: Pick<MovieNight, 'starts_at'>, now: number): string {
  const left = Math.ceil(night.starts_at - now);
  if (left <= 0) return 'Now showing';
  const [hours, minutes] = [Math.floor(left / 3600), Math.floor((left % 3600) / 60)];
  if (hours >= 48) return `In ${Math.floor(hours / 24)} days`;
  if (hours > 0) return `In ${hours} h ${`${minutes}`.padStart(2, '0')}`;
  return `In ${minutes}:${`${left % 60}`.padStart(2, '0')}`;
}

/** On the clock of who looks */
export const dateOf = ({ starts_at }: { starts_at: number }) =>
  new Date(starts_at * 1000).toLocaleString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });

/** For `<input type="datetime-local">`, which has no time zone */
export function toField(seconds: number): string {
  const date = new Date(seconds * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
export const fromField = (value: string) => Math.floor(new Date(value).getTime() / 1000);

/** The next time it's nine in the evening */
export function nextEvening(now: number): number {
  const evening = new Date(now * 1000);
  evening.setHours(21, 0, 0, 0);
  if (evening.getTime() / 1000 < now + MIN_AHEAD_SECS) evening.setDate(evening.getDate() + 1);
  return evening.getTime() / 1000;
}

/** Hangs from the ceiling, higher than what the lanes of the trivia say and lower than the disco
 * ball, for who arrives to see the TV below it */
export const MARQUEE = { x: 0, y: 3.86, z: 0.05, width: 5.6, height: 1.3 };

/** From where it's easy to read: the whole dance floor, up to where people arrive */
export const isAtMarquee = ({ x, z }: { x: number; z: number }) =>
  Math.abs(x - MARQUEE.x) < 5 && z > MARQUEE.z - 2.2 && z < MARQUEE.z + 9;

const PIXELS = { width: 2048, height: 476 };
const RED = 0x8f1420;
const GOLD = 0xc9973a;
const DEPTH = 0.34;

export function createMarquee() {
  const { width, height } = MARQUEE;
  const group = new THREE.Group();
  group.position.set(MARQUEE.x, MARQUEE.y, MARQUEE.z);
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  const lit = new THREE.MeshBasicMaterial({ map: texture });
  const top = HOUSE_HEIGHT - MARQUEE.y;
  const frame = mergeBoxes([
    box([width + 0.24, height + 0.24, DEPTH], [0, 0, 0], RED),
    ...[-1, 1].flatMap((side) => [
      box([width + 0.34, 0.05, DEPTH + 0.06], [0, side * (height / 2 + 0.14), 0], GOLD),
      box([0.05, height + 0.3, DEPTH + 0.06], [side * (width / 2 + 0.14), 0, 0], GOLD),
      box([0.05, top - height / 2, 0.05], [side * 2, (top + height / 2) / 2, 0], GOLD)
    ])
  ]);
  // The same on its back, for who comes out of the cinema
  const faces = [0, Math.PI].map((angle) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), lit);
    face.position.z = Math.cos(angle) * (DEPTH / 2 + 0.005);
    face.rotation.y = angle;
    return face;
  });
  setTarget(group.add(frame, ...faces), { type: 'marquee' });
  const [right, up] = [width / 2 + 0.06, height / 2 + 0.06];
  const along = (from: number, to: number, count: number) =>
    Array.from({ length: count }, (_, i) => from + ((to - from) * i) / count);
  const bulbs = createBulbs(
    [1, -1].flatMap((side) =>
      [
        ...along(-right, right, 24).map((x) => [x, up]),
        ...along(up, -up, 6).map((y) => [right, y]),
        ...along(right, -right, 24).map((x) => [x, -up]),
        ...along(-up, up, 6).map((y) => [-right, y])
      ].map(([x, y]): [number, number, number] => [side * x, y, side * (DEPTH / 2 + 0.01)])
    ),
    0.042
  );
  group.add(bulbs.mesh);

  let shown = '';
  function draw([above, title, below]: string[], isOn: boolean) {
    const { width, height } = PIXELS;
    const background = context.createRadialGradient(1024, 238, 100, 1024, 238, 1100);
    background.addColorStop(0, '#fffaf0');
    background.addColorStop(1, '#ecd6a4');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    // The rails that hold the letters
    context.fillStyle = 'rgb(80 50 20 / 0.28)';
    for (const y of [104, 356]) context.fillRect(0, y, width, 5);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const letters = (text: string, y: number, size: number, color: string) => {
      context.fillStyle = color;
      context.font = `900 ${size}px 'Arial Narrow', Impact, system-ui, sans-serif`;
      // Shorter ones aren't stretched, longer ones are made smaller
      const { width: needed } = context.measureText(text);
      const share = Math.min(1, (width - 120) / needed);
      context.font = context.font.replace(/\d+px/, `${Math.floor(size * Math.max(share, 0.5))}px`);
      context.fillText(text, width / 2, y, width - 120);
    };
    letters(above, 56, 68, isOn ? '#c01525' : '#3b2a1a');
    letters(title, 234, 200, '#17110c');
    letters(below, 420, 78, '#c01525');
    texture.needsUpdate = true;
  }

  return {
    group,
    /** `now` is in milliseconds, `clock` too, but still for who wants less motion. `other` is what
     * it says instead of the nights */
    update(nights: MovieNight[] | undefined, now: number, clock: number, other: string[] | null) {
      group.visible = nights !== undefined || other !== null;
      if (!group.visible) return;
      bulbs.update(clock);
      const night = nightOnSign(nights ?? [], now / 1000);
      const lines = other ?? signLines(night, now / 1000);
      const key = lines.join('\n');
      if (key === shown) return;
      shown = key;
      draw(lines, other !== null || (night !== null && isShowing(night, now / 1000)));
    }
  };
}

export function signLines(night: MovieNight | null, now: number): string[] {
  if (!night) return ['Movie nights', 'What are we watching?', 'Plan one here'].map(upper);
  const { title, tickets } = night;
  const taken = `${tickets.length} ${tickets.length === 1 ? 'ticket' : 'tickets'} taken`;
  const when = countdown(night, now);
  return (
    isShowing(night, now)
      ? [`★ ${when} ★`, title, `Hosted by ${night.host.username}`]
      : [`Next: ${dateOf(night)}`, title, `${when}  ·  ${taken}`]
  ).map(upper);
}
const upper = (text: string) => text.toLocaleUpperCase();
