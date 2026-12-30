// The events of our Discord server: their board east of the dance floor, and what
// `EventsPanel.svelte` and the phone say about each. The plugin asks Discord every few minutes, and
// leaves out what not everyone can see. Whether we're interested can only be said on Discord
import * as THREE from 'three';
import { box, canvasTexture, fitText, mergeBoxes, newCanvas, setTarget } from './furniture';
import { EVENT_BOARD } from './house';
import { dateOf } from './movie-nights';

/** Same as in the llm plugin. Times are in seconds since 1970 */
export type DiscordEvent = {
  id: string;
  name: string;
  /** As written on Discord. Can be empty */
  description: string;
  starts_at: number;
  ends_at: number | null;
  /** Someone started it, or Discord did */
  is_active: boolean;
  place: string | null;
  picture: string | null;
  interested: number;
  url: string;
};

const DAY = 86_400;
type Times = Pick<DiscordEvent, 'starts_at' | 'ends_at' | 'is_active'>;
export const isOn = ({ starts_at, is_active }: Times, now: number) => is_active || starts_at <= now;
/** On for days: no news anymore */
const isLong = ({ starts_at }: Times, now: number) => now - starts_at > DAY;

/** What's on, then what's next, then what has been on for more than a day */
export const currentEvents = (events: DiscordEvent[], now: number): DiscordEvent[] =>
  events
    .filter(({ ends_at }) => ends_at === null || ends_at > now)
    .toSorted(
      (a, b) =>
        Number(isLong(a, now)) - Number(isLong(b, now)) ||
        Number(isOn(b, now)) - Number(isOn(a, now)) ||
        a.starts_at - b.starts_at
    );

/** On the clock of whoever looks */
export function whenOf(event: Times, now: number): string {
  if (!isOn(event, now)) return dateOf(event);
  if (!isLong(event, now)) return 'Now';
  if (event.ends_at === null) return 'Ongoing';
  const until = new Date(event.ends_at * 1000);
  return `Until ${until.toLocaleDateString([], { day: 'numeric', month: 'long' })}`;
}

/** Without what only Discord knows how to show: mentions, custom emojis, bold... */
export const plainText = (text: string) =>
  text
    .replace(/<a?(:\w+:)\d+>/g, '$1')
    .replace(/<(@[!&]?|#)\d+>/g, '')
    .replace(/\*\*|__|~~|^#{1,3} /gm, '')
    .trim();

/** What the butler says about one that starts today, or is on since today */
export function eventOfTheDay(events: DiscordEvent[], now: number): string | null {
  const today = new Date(now * 1000).toDateString();
  const isToday = ({ starts_at }: DiscordEvent) =>
    new Date(starts_at * 1000).toDateString() === today;
  return currentEvents(events, now).find(isToday)?.name ?? null;
}

export const isAtEvents = ({ x, z }: { x: number; z: number }) =>
  Math.hypot(x - EVENT_BOARD.x, z - EVENT_BOARD.z) < 2.3;

const SIZE = { width: 2.5, height: 1.55 };
const PIXELS = { width: 1440, height: 893 };
const MAX_CARDS = 4;
const FRAME = 0x23253a;
const BLURPLE = '#5865f2';

export function createEventBoard() {
  const group = new THREE.Group();
  group.position.set(EVENT_BOARD.x, 0, EVENT_BOARD.z);
  group.rotation.y = EVENT_BOARD.rotationY;
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  // Lit by itself, like a screen
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE.width, SIZE.height),
    new THREE.MeshBasicMaterial({ map: texture, color: 0xdddddd })
  );
  screen.position.set(0, 1.6, 0.045);
  const [halfWidth, halfHeight] = [SIZE.width / 2, SIZE.height / 2];
  const frame = mergeBoxes([
    box([SIZE.width + 0.12, SIZE.height + 0.12, 0.08], [0, 1.6, 0], FRAME),
    ...[-1, 1].flatMap((side) => [
      box([0.07, 0.8, 0.07], [side * (halfWidth - 0.25), 0.4, 0], FRAME),
      box([0.1, 0.05, 0.62], [side * (halfWidth - 0.25), 0.025, 0], FRAME)
    ]),
    // A light over it
    box([SIZE.width * 0.7, 0.05, 0.08], [0, 1.6 + halfHeight + 0.09, 0.03], 0x5865f2)
  ]);
  group.add(frame, screen);
  setTarget(group, { type: 'events' });

  // By address, null while they load and when they can't
  const pictures = new Map<string, HTMLImageElement | null>();
  function pictureOf(url: string | null): HTMLImageElement | null {
    if (!url) return null;
    if (!pictures.has(url)) {
      pictures.set(url, null);
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        pictures.set(url, image);
        shown = '';
      };
      image.src = url;
    }
    return pictures.get(url) ?? null;
  }

  function draw(cards: DiscordEvent[], now: number) {
    const { width, height } = PIXELS;
    context.fillStyle = '#14152a';
    context.fillRect(0, 0, width, height);
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.fillStyle = '#ffffff';
    context.font = '800 60px system-ui, sans-serif';
    context.fillText('📅 DISCORD EVENTS', 40, 62, width - 80);
    if (cards.length === 0) {
      context.textAlign = 'center';
      context.fillStyle = '#c7cbf5';
      context.font = '600 50px system-ui, sans-serif';
      context.fillText('Nothing is planned. Someone should.', width / 2, height / 2, width - 80);
    }
    const columns = cards.length === 1 ? 1 : 2;
    const rows = Math.ceil(cards.length / columns);
    const [cellWidth, cellHeight] = [(width - 40) / columns, (height - 140) / rows];
    cards.forEach((event, i) => {
      context.save();
      context.translate(
        20 + (i % columns) * cellWidth + 12,
        120 + Math.floor(i / columns) * cellHeight + 8
      );
      drawCard(context, event, pictureOf(event.picture), now, cellWidth - 24, cellHeight - 20);
      context.restore();
    });
    texture.needsUpdate = true;
  }

  let shown = '';
  return {
    group,
    /** Drawn again when it says something else */
    show(events: DiscordEvent[], now: number) {
      const cards = currentEvents(events, now).slice(0, MAX_CARDS);
      const key = JSON.stringify([cards, cards.map((event) => whenOf(event, now))]);
      if (key === shown) return;
      // Before: a picture that's there at once has to be drawn again
      shown = key;
      draw(cards, now);
    }
  };
}

function drawCard(
  context: CanvasRenderingContext2D,
  event: DiscordEvent,
  picture: HTMLImageElement | null,
  now: number,
  width: number,
  height: number
) {
  context.beginPath();
  context.roundRect(0, 0, width, height, 22);
  context.clip();
  context.fillStyle = '#2b2d4a';
  context.fillRect(0, 0, width, height);

  // Under the picture. A single event has the whole board
  const textHeight = 168;
  const pictureHeight = height - textHeight;
  if (picture) {
    // All of the place, from the middle of the picture
    const scale = Math.max(width / picture.width, pictureHeight / picture.height);
    const [w, h] = [width / scale, pictureHeight / scale];
    context.drawImage(
      picture,
      ...[(picture.width - w) / 2, (picture.height - h) / 2, w, h],
      ...[0, 0, width, pictureHeight]
    );
  } else {
    const gradient = context.createLinearGradient(0, 0, width, pictureHeight);
    gradient.addColorStop(0, BLURPLE);
    gradient.addColorStop(1, '#eb459e');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, pictureHeight);
  }

  const when = whenOf(event, now);
  context.font = '800 34px system-ui, sans-serif';
  const badge = context.measureText(when).width + 36;
  context.fillStyle = when === 'Now' ? '#23a55a' : 'rgb(10 10 25 / 0.82)';
  context.beginPath();
  context.roundRect(16, 16, badge, 54, 27);
  context.fill();
  context.fillStyle = '#ffffff';
  context.fillText(when, 34, 45);

  const { lines, fontSize } = fitText(context, event.name, {
    font: 'system-ui, sans-serif',
    maxWidth: width - 44,
    maxHeight: 104,
    fontSizes: [46, 28]
  });
  context.font = `800 ${fontSize}px system-ui, sans-serif`;
  const top = pictureHeight + 12;
  lines.forEach((line, i) =>
    context.fillText(line, 22, top + (i + 0.5) * fontSize * 1.25, width - 44)
  );
  context.fillStyle = '#c7cbf5';
  context.font = '600 28px system-ui, sans-serif';
  const interested = `⭐ ${event.interested}`;
  const right = context.measureText(interested).width;
  context.fillText(interested, width - 22 - right, height - 28);
  if (event.place) context.fillText(event.place, 22, height - 28, width - 70 - right);
}
