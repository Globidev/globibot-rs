// The lore trivia of the Movie House: a question on the TV, an answer on each lane of the dance
// floor. The llm plugin asks, and sees who stands where when the time is up
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { DANCE_FLOOR } from './house';

/** Same as `View` in `house_trivia.rs` of the llm plugin */
export type Trivia = {
  phase: 'ready' | 'asking' | 'revealing' | 'over';
  left_ms: number;
  // From 1
  round: number;
  rounds: number;
  fact: string | null;
  answers: DiscordMember[];
  // The lane, only while it's revealed
  right: number | null;
  // The lanes people were on, by visitor
  stood: Record<number, number>;
  scores: { member: DiscordMember; points: number }[];
};
/** `until` is by the clock of the page */
export type TriviaNow = Trivia & { until: number };

/** From west to east */
export const LANES = [
  { letter: 'A', color: '#ef4444' },
  { letter: 'B', color: '#3b82f6' },
  { letter: 'C', color: '#eab308' },
  { letter: 'D', color: '#22c55e' }
];
/** Without lore from that many people there are no questions */
export const MIN_PEOPLE = LANES.length;

const WIDTH = DANCE_FLOOR.columns * DANCE_FLOOR.tile;
const DEPTH = DANCE_FLOOR.rows * DANCE_FLOOR.tile;

/** Same as in the llm plugin */
export function laneAt(x: number, z: number): number | null {
  const across = (x - DANCE_FLOOR.x) / WIDTH + 0.5;
  const isOnIt = across >= 0 && across < 1 && Math.abs(z - DANCE_FLOOR.z) <= DEPTH / 2;
  return isOnIt ? Math.floor(across * LANES.length) : null;
}

/** In meters */
const SEEN_FROM = 6;
/** Whether the middle of the view is on the dance floor. `y` is the height of our eyes */
export function seesDanceFloor(
  { x, y, z }: { x: number; y: number; z: number },
  yaw: number,
  pitch: number
): boolean {
  if (pitch >= 0) return false;
  const away = y / Math.tan(-pitch);
  return away < SEEN_FROM && laneAt(x - away * Math.sin(yaw), z - away * Math.cos(yaw)) !== null;
}

/** The middle of a lane, from the middle of the dance floor */
export const laneX = (lane: number) => ((lane + 0.5) / LANES.length - 0.5) * WIDTH;

export const secondsLeft = ({ until }: TriviaNow, now: number) =>
  Math.max(Math.ceil((until - now) / 1000), 0);

/** Whether we were on the wrong lane. Null when we weren't on any */
export function hasFallen({ right, stood }: Trivia, ownId: number | null): boolean | null {
  const lane = stood[ownId ?? -1];
  return right === null || lane === undefined ? null : lane !== right;
}
