// What racers throw at each other on the circuit. Everyone gets one of each per lap, from the boxes
// across the track: the llm plugin counts them and tells everyone what's on the track, every page
// moves the shells by the clock, and says when its own racer is hit. Positions are in meters from the
// middle of the circuit
import { alongBarrier, alongTrack, placeOnTrack, TRACK_LENGTH } from './circuit';
import { GATES } from './grand-prix';

type Point = { x: number; z: number };

export type ItemKind = 'banana' | 'shell';
/** Same as `ItemView` in `grand_prix.rs` of the llm plugin, in centimeters */
export type SentItem = {
  id: number;
  kind: ItemKind;
  /** The id of who threw it */
  by: number;
  x: number;
  z: number;
  age_ms: number;
};
/** By the clock of the page */
export type Item = SentItem & { thrownAt: number };
export type SentHit = { kind: ItemKind; by: number; racer: number; age_ms: number };

/** Same as `ITEM_GATE` in the llm plugin: everyone gets theirs there */
export const ITEM_BOXES: Point & { heading: number } = alongTrack(placeOnTrack(GATES[1]));

/** Same as in the llm plugin */
const SHELL_MS = 3000;
/** In meters per second. Karts do 21, 28 after a boost pad */
const SHELL_SPEED = 34;
/** From the middle of who throws them */
const AHEAD = 2.2;
const BEHIND = 2.2;
/** From the middle of a kart, which is 1.2 m wide */
const HIT_RADIUS: Record<ItemKind, number> = { banana: 1.3, shell: 1.6 };

/** A hit costs about two seconds. Then nothing gets them for a while */
export const SPIN_SECONDS = 1.2;
export const SAFE_MS = 4500;
export const SPIN_SLOWDOWN = 0.25;

/** Where it is for the plugin: behind us for a banana, but never in the barrier */
export function throwFrom(kind: ItemKind, at: Point, heading: number) {
  const back = kind === 'banana' ? BEHIND : 0;
  const to = { x: at.x + Math.sin(heading) * back, z: at.z + Math.cos(heading) * back };
  const { x, z } = alongBarrier(at, to);
  return { kind, x: Math.round(x * 100), z: Math.round(z * 100) };
}

/** Shells keep their distance to the middle of the track, whatever way we looked. Null once gone */
export function itemAt(item: Item, now: number): Point | null {
  const thrown = { x: item.x / 100, z: item.z / 100 };
  if (item.kind === 'banana') return thrown;
  const age = now - item.thrownAt;
  if (age > SHELL_MS) return null;
  const { along, aside } = placeOnTrack(thrown);
  return alongTrack({ along: along + AHEAD + (Math.max(age, 0) / 1000) * SHELL_SPEED, aside });
}

/** From the middle of what moved from `from` to `to`, which may be a long way in one frame */
function distanceOnWay(at: Point, from: Point, to: Point) {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const share = ((at.x - from.x) * dx + (at.z - from.z) * dz) / (dx * dx + dz * dz || 1);
  const t = Math.min(Math.max(share, 0), 1);
  return Math.hypot(from.x + dx * t - at.x, from.z + dz * t - at.z);
}

type Move = { from: Point; to: Point };
/** The first one that gets us, on our way since the last frame. Never our own shell */
export const itemThatHits = (
  items: Item[],
  ownId: number | null,
  { from, to }: Move,
  now: number
) =>
  items.find((item) => {
    if (item.kind === 'shell' && item.by === ownId) return false;
    const at = itemAt(item, now);
    return at !== null && distanceOnWay(at, from, to) < HIT_RADIUS[item.kind];
  });

/** The one that stops this shell */
export function bananaInTheWay(items: Item[], shell: Item, before: number, now: number) {
  const [from, to] = [itemAt(shell, before), itemAt(shell, now)];
  if (!from || !to) return undefined;
  return items.find(
    ({ kind, x, z }) =>
      kind === 'banana' && distanceOnWay({ x: x / 100, z: z / 100 }, from, to) < HIT_RADIUS.banana
  );
}

/** One that comes from behind and is close: we look ahead, so we have to be told */
export const isShellBehind = (items: Item[], ownId: number | null, at: Point, now: number) =>
  items.some((item) => {
    if (item.kind !== 'shell' || item.by === ownId) return false;
    const shell = itemAt(item, now);
    if (!shell) return false;
    const gap = placeOnTrack(at).along - placeOnTrack(shell).along;
    return (gap + TRACK_LENGTH) % TRACK_LENGTH < 30;
  });
