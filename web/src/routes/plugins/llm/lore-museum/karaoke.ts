// The karaoke of the Movie House. Songs are videos on YouTube: the player of the singer says where
// the song is, ours follows a bit later, for their voice to be in time with the music.
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

/** Same as `View` in the llm plugin */
export type Karaoke = {
  // The first one is on stage. `singer` is a visitor
  songs: { id: number; singer: number; member: DiscordMember; video: string }[];
  // Null until the singer starts
  playing: { at: number; is_playing: boolean; changes: number } | null;
  applause: number;
  last: { member: DiscordMember; applause: number } | null;
  skip_in_ms: number;
};
/** With when it was true, by the clock of the page */
export type KaraokeNow = Karaoke & { receivedAt: number };

const ORIGIN = 'https://www.youtube-nocookie.com';
// About as long as a voice needs to get here
const VOICE_DELAY_SECONDS = 0.3;
const MAX_DRIFT_SECONDS = 0.4;
// It has to load what's there first
const SEEK_EVERY_MS = 4000;
const CHECK_MS = 500;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

/** The id in a link to YouTube, or alone. Null when it's something else */
export function videoOf(text: string): string | null {
  const isId = (id: string | null | undefined) => (id && /^[\w-]{11}$/.test(id) ? id : null);
  let url: URL;
  try {
    url = new URL(/^https?:\/\//.test(text.trim()) ? text.trim() : `https://${text.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  if (host === 'youtu.be') return isId(url.pathname.slice(1));
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  const inPath = /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
  return isId(url.searchParams.get('v') ?? inPath);
}

export const searchUrl = (song: string) =>
  `https://www.youtube.com/results?${new URLSearchParams({ search_query: song })}`;

/** `problem` is null when it can be played here: its owner may only allow YouTube */
export async function lookUpVideo(
  video: string
): Promise<{ title: string | null; problem: string | null }> {
  const url = `https://www.youtube.com/watch?v=${video}`;
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url })}`
    );
    const { status } = response;
    if (status === 401 || status === 403) return { title: null, problem: NOT_ALLOWED };
    if (status === 400 || status === 404)
      return { title: null, problem: "This video doesn't exist" };
    return { title: (await response.json()).title ?? null, problem: null };
  } catch {
    // The player will tell
    return { title: null, problem: null };
  }
}
export const NOT_ALLOWED = 'The owner of this video only lets YouTube play it. Pick another one';

/** What a player follows */
type Song = Pick<KaraokeNow, 'playing' | 'receivedAt'>;

/** Where the song of the singer is at `now`, in seconds */
export function songAt({ playing, receivedAt }: Song, now: number): number {
  if (!playing) return 0;
  return playing.at + (playing.is_playing ? (now - receivedAt) / 1000 : 0);
}

export const playerUrl = (video: string) =>
  `${ORIGIN}/embed/${video}?${new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    origin: location.origin
  })}`;

/**
 * For the iframe of the player. YouTube's own script (youtube.com/iframe_api) sends it the same
 * messages, and would do more on our page than we need
 */
export function followSong(options: {
  karaoke: () => Song | null;
  /** Whether it's our song: the others follow our player */
  isOurs: () => boolean;
  onplay?: (at: number, isPlaying: boolean) => void;
  onend?: () => void;
  /** Our song can't be played */
  onerror?: () => void;
  /** In seconds, once the player knows */
  onlength?: (seconds: number) => void;
  /** From 0 to 1. The one of the player otherwise */
  volume?: () => number;
}) {
  return (iframe: HTMLIFrameElement) => {
    let state: number | null = null;
    let at = 0;
    let soughtAt = -Infinity;
    // The change of the singer's player we already did the same for
    let followed = 0;
    let hasStarted = false;
    let length = 0;
    // Then its time is the one of the stream, and it has no length
    let isLive = false;
    let sentVolume: number | undefined;

    const post = (message: object) =>
      iframe.contentWindow?.postMessage(JSON.stringify({ id: 1, ...message }), ORIGIN);
    const command = (func: string, ...args: unknown[]) =>
      post({ event: 'command', func, args, channel: 'widget' });

    function lead(karaoke: Song) {
      if (!hasStarted) {
        hasStarted = true;
        command('playVideo');
      }
      const { playing } = karaoke;
      if (state === ENDED) options.onend?.();
      else if (state === PAUSED && playing?.is_playing) options.onplay?.(at, false);
      else if (state === PLAYING) {
        const drift = Math.abs(songAt(karaoke, performance.now()) - at);
        if (!playing?.is_playing || drift > MAX_DRIFT_SECONDS) options.onplay?.(at, true);
      }
    }

    function follow(karaoke: Song) {
      const { playing } = karaoke;
      if (!playing) return;
      const now = performance.now();
      if (playing.changes !== followed) {
        // Only once: whoever pauses theirs doesn't want it
        followed = playing.changes;
        command(playing.is_playing ? 'playVideo' : 'pauseVideo');
      }
      const wanted = Math.max(songAt(karaoke, now) - VOICE_DELAY_SECONDS, 0);
      const isOff = Math.abs(wanted - at) > MAX_DRIFT_SECONDS;
      if (
        isLive ||
        state !== PLAYING ||
        !playing.is_playing ||
        !isOff ||
        now - soughtAt < SEEK_EVERY_MS
      )
        return;
      soughtAt = now;
      command('seekTo', wanted, true);
    }

    function update() {
      const karaoke = options.karaoke();
      // Not ready yet
      if (state === null) {
        post({ event: 'listening', channel: 'widget' });
        command('addEventListener', 'onError');
        return;
      }
      const volume = options.volume && Math.round(options.volume() * 100);
      // Before it plays
      if (volume !== undefined && volume !== sentVolume) {
        sentVolume = volume;
        command('setVolume', volume);
      }
      if (!karaoke) return;
      if (options.isOurs()) lead(karaoke);
      else follow(karaoke);
    }

    function onmessage({ source, origin, data }: MessageEvent) {
      if (source !== iframe.contentWindow || origin !== ORIGIN || typeof data !== 'string') return;
      const { event, info } = JSON.parse(data);
      if (event === 'onError' && options.isOurs()) options.onerror?.();
      if (event !== 'initialDelivery' && event !== 'infoDelivery') return;
      state = info?.playerState ?? state ?? -1;
      isLive = info?.videoData?.isLive ?? isLive;
      if (info?.duration > 0 && !length && !isLive) {
        length = info.duration;
        options.onlength?.(length);
      }
      if (typeof info?.currentTime !== 'number') return;
      at = info.currentTime;
      update();
    }

    window.addEventListener('message', onmessage);
    const interval = setInterval(update, CHECK_MS);
    return () => {
      window.removeEventListener('message', onmessage);
      clearInterval(interval);
    };
  };
}
