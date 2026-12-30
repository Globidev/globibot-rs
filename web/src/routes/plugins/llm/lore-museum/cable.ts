// Cable on the TVs: channels of Spelunkr (https://spelunkr.tv), one old video of the Internet Archive after
// the other. What's on comes from `plugins/llm/src/cable.rs`, every page plays it by itself from archive.org
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

/** By id. `is_default` when nobody picked it */
export type Cable = { channel: string; member: DiscordMember; is_default: boolean };
/** Times are in ms. `from_ms` is where it starts in the video */
export type Show = {
  start_ms: number;
  length_ms: number;
  from_ms: number;
  url: string;
  item: string;
  title: string;
  year: string | null;
};
export type Channel = { id: string; name: string; dial: number; shows: Show[] };
/** `at` is in seconds, in the video */
export type Airing = { show: Show; at: number };

export const SPELUNKR = 'https://spelunkr.tv';
export const itemUrl = ({ item }: Show) =>
  `https://archive.org/details/${encodeURIComponent(item)}`;

/** Null when the plugin doesn't answer. Times are by our own clock, which can be wrong */
export async function loadChannels(): Promise<Channel[] | null> {
  try {
    const response = await fetch('/plugin-api/llm/cable');
    if (!response.ok) return null;
    const { now_ms, channels }: { now_ms: number; channels: Channel[] } = await response.json();
    return byOurClock(channels, Date.now() - now_ms);
  } catch {
    return null;
  }
}

export const byOurClock = (channels: Channel[], late: number): Channel[] =>
  channels.map((channel) => ({
    ...channel,
    shows: channel.shows.map((show) => ({ ...show, start_ms: show.start_ms + late }))
  }));

/** Null in the breaks between two, and when we don't know */
export function airingOn(channel: Channel | undefined, now: number): Airing | null {
  const show = channel?.shows.find(
    ({ start_ms, length_ms }) => start_ms <= now && now < start_ms + length_ms
  );
  return show ? { show, at: (now - show.start_ms + show.from_ms) / 1000 } : null;
}

export const nextOn = (channel: Channel | undefined, now: number): Show | null =>
  channel?.shows.find(({ start_ms }) => start_ms > now) ?? null;

/** The channel before (-1) or after (1), around the end */
export function zap(channels: Channel[], id: string, by: 1 | -1): string {
  const index = channels.findIndex((channel) => channel.id === id);
  return channels[(index + by + channels.length) % channels.length].id;
}

/** From the TV, in meters: up to where it's as loud as it gets, and from where there's nothing of it */
const LOUD = 6;
export const CABLE_DISTANCE = 16;

/** From 0 to 1, for who isn't on its couches. Not as far as live streams: it's always on, like the jukebox */
export const loudnessAt = (distance: number) =>
  Math.min(Math.max((CABLE_DISTANCE - distance) / (CABLE_DISTANCE - LOUD), 0), 1) ** 1.5;

const CHECK_MS = 1000;
// It isn't exactly in time, also because looking for another moment takes a while
const MAX_DRIFT = 5;
const SEEK_AGAIN_MS = 15_000;
const RETRY_MS = 15_000;

/** A player that follows what's on, also while the page is hidden. Nothing without a channel */
export function createCableVideo() {
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  let channel: Channel | undefined;
  let volume = 0;
  let playing: string | null = null;
  let wentAt = 0;
  // Browsers want a click before there's sound
  let isBlocked = false;
  const unblock = () => (isBlocked = false);
  window.addEventListener('pointerdown', unblock);
  window.addEventListener('keydown', unblock);

  function stop() {
    if (playing === null) return;
    playing = null;
    // Or it goes on downloading
    video.removeAttribute('src');
    video.load();
  }

  function setVolume() {
    video.muted = volume === 0 || isBlocked;
    video.volume = volume;
  }

  function follow() {
    const airing = airingOn(channel, Date.now());
    if (!airing) return stop();
    const { show, at } = airing;
    const key = `${show.url} ${show.start_ms}`;
    const now = performance.now();
    const hasFailed = video.error !== null && now - wentAt > RETRY_MS;
    if (key !== playing || hasFailed) {
      playing = key;
      wentAt = now;
      // From there on, without the beginning first
      video.src = `${show.url}#t=${at.toFixed(1)}`;
    } else if (
      video.readyState >= video.HAVE_METADATA &&
      !video.seeking &&
      now - wentAt > SEEK_AGAIN_MS &&
      at < video.duration &&
      Math.abs(video.currentTime - at) > MAX_DRIFT
    ) {
      wentAt = now;
      video.currentTime = at;
    }
    setVolume();
    if (video.paused && !video.ended && !video.error)
      video.play().catch((err) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError') isBlocked = true;
      });
  }
  const interval = setInterval(follow, CHECK_MS);

  return {
    video,
    /** Without a channel it's off. `newVolume` is from 0 to 1 */
    tune(newChannel: Channel | undefined, newVolume: number) {
      const isSame = channel?.id === newChannel?.id;
      channel = newChannel;
      volume = newVolume;
      if (isSame) setVolume();
      else follow();
    },
    /** Not at the end of one that's shorter than planned */
    hasPicture: () =>
      playing !== null &&
      video.readyState >= video.HAVE_CURRENT_DATA &&
      video.videoWidth > 0 &&
      !video.ended,
    dispose() {
      clearInterval(interval);
      window.removeEventListener('pointerdown', unblock);
      window.removeEventListener('keydown', unblock);
      channel = undefined;
      stop();
      video.remove();
    }
  };
}
