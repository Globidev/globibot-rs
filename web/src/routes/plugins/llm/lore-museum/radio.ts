// The web radios of the jukeboxes, while no songs play. The plugin has which one is on, and every page
// plays it by itself, straight from the station: people may hear it a few seconds apart
import { JUKEBOXES } from './jukebox-spots';
import { SPEAKERS } from './speakers';
import type { Clips } from './clips';
import type { Member } from './furniture';

export type Station = { id: string; name: string; about: string; url: string };
export type Radio = {
  presets: Station[];
  playing: { station: Station; member: Member } | null;
};
/** By floor, in the order of `OPEN_FLOORS` */
export type Jukebox = { music: Clips; station: Radio['playing'] };

// In meters: up to where it's as loud as it gets, and from where it gets no quieter
const SOURCES = [
  ...Object.values(JUKEBOXES).map(({ x, z }) => ({ x, z, close: 10, far: 50 })),
  ...SPEAKERS.map(({ x, z }) => ({ x, z, close: 4, far: 28 }))
];
// Of the volume, from there on
const FAR_LOUDNESS = 0.5;
const RETRY_MS = 5000;
/** Of the volume of the jukebox, while someone talks */
export const DUCKED = 0.35;

/** From 0 to 1, for who stands there: from the jukebox or a speaker, whichever is the loudest */
export function loudnessAt({ x, z }: { x: number; z: number }): number {
  const closeness = Math.max(
    ...SOURCES.map(({ close, far, ...source }) => {
      const distance = Math.hypot(x - source.x, z - source.z);
      return Math.min(Math.max((far - distance) / (far - close), 0), 1);
    })
  );
  return FAR_LOUDNESS + (1 - FAR_LOUDNESS) * closeness;
}

/** Null when the plugin doesn't know who we are anymore */
export async function searchStations(text: string): Promise<Station[] | null> {
  const res = await fetch(`/plugin-api/llm/radio/search?text=${encodeURIComponent(text)}`);
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Failed to search for radios: ${res.status}`);
  return res.json();
}

/** `onproblem` says whether the station can't be heard at the moment */
export function createRadio(onproblem: (hasProblem: boolean) => void) {
  // A plain player, not Web Audio: many stations don't let pages have their sound
  const audio = new Audio();
  let url: string | null = null;
  // The one that didn't answer, and when to ask again
  let failed: string | null = null;
  let retryAt = 0;

  function stop() {
    url = null;
    audio.removeAttribute('src');
    // Else it goes on downloading
    audio.load();
  }
  function fail() {
    if (url === null) return;
    failed = url;
    stop();
    retryAt = performance.now() + RETRY_MS;
    onproblem(true);
  }
  audio.addEventListener('error', fail);
  // Stations have no end
  audio.addEventListener('ended', fail);
  audio.addEventListener('playing', () => onproblem(false));

  // Safari only lets a player start by itself once a click or a touch did something with it
  const unlock = () => {
    if (url === null) audio.load();
    else if (audio.paused) audio.play().catch(() => {});
  };
  const gestures = ['click', 'touchend'] as const;
  for (const gesture of gestures) window.addEventListener(gesture, unlock);

  return {
    /** Several times a second. `volume` is from 0 to 1, and stops it at 0 */
    update(wanted: string | null, volume: number) {
      const next = volume > 0 ? wanted : null;
      audio.volume = volume;
      if (next === null) {
        if (url !== null) stop();
        failed = null;
      } else if (next !== url && (next !== failed || performance.now() >= retryAt)) {
        url = next;
        audio.src = next;
      }
      // Browsers refuse until the first click on the page
      if (url !== null && audio.paused) audio.play().catch(() => {});
    },
    close() {
      for (const gesture of gestures) window.removeEventListener(gesture, unlock);
      stop();
    }
  };
}
