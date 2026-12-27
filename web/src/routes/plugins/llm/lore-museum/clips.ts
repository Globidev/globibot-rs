// The clips on the TV of the gaming house: the llm plugin has the queue, the votes and the time.
// Videos of YouTube follow it. Clips of Twitch play by themselves: their player doesn't talk to us
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { lookUpVideo, videoOf } from './karaoke';

/** Same as `View` in `clips.rs` of the llm plugin */
export type Clips = {
  // The next one first
  queue: Clip[];
  /** Whether the TV plays them, instead of the channel */
  is_on: boolean;
  /** `at` is in seconds, negative while it loads. `skips` are the users who want the next one */
  playing: { clip: Clip; at: number; skips: string[] } | null;
};
export type Clip = ClipLink & {
  id: number;
  title: string;
  member: DiscordMember;
  /** By user */
  votes: string[];
};
/** With when it was true, by the clock of the page */
export type ClipsNow = Clips & { receivedAt: number };
export type ClipLink = { site: 'youtube' | 'twitch'; video: string };

// Same in the llm plugin
export const MAX_CLIPS = 30;
export const MAX_CLIPS_EACH = 5;

const SLUG = /^[\w-]{1,100}$/;

/** From a link to a video of YouTube or a clip of Twitch. Null when it's something else */
export function clipOf(text: string): ClipLink | null {
  const video = videoOf(text);
  if (video) return { site: 'youtube', video };
  const path = /^(?:https?:\/\/)?(?:www\.|m\.)?(clips\.)?twitch\.tv\/([^?#]+)/i.exec(text.trim());
  if (!path) return null;
  const parts = path[2].split('/').filter((part) => part !== '');
  // clips.twitch.tv/slug, or twitch.tv/channel/clip/slug
  const slug = path[1] ? parts[0] : parts[1] === 'clip' ? parts[2] : undefined;
  return slug && slug !== 'embed' && SLUG.test(slug) ? { site: 'twitch', video: slug } : null;
}

/** Twitch doesn't tell the titles, but the ids of clips are words: "FunnyCatDance-x8d" */
export const slugTitle = (slug: string) =>
  slug
    .replace(/-.*/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim() || 'A clip';

export async function lookUpClip({
  site,
  video
}: ClipLink): Promise<{ title: string; problem: string | null }> {
  if (site === 'twitch') return { title: slugTitle(video), problem: null };
  const { title, problem } = await lookUpVideo(video);
  return { title: title ?? 'A video', problem };
}

export const clipUrl = ({ site, video }: ClipLink) =>
  site === 'youtube' ? `https://youtu.be/${video}` : `https://clips.twitch.tv/${video}`;

export const twitchClipPlayerUrl = (slug: string) =>
  `https://clips.twitch.tv/embed?${new URLSearchParams({
    clip: slug,
    parent: location.hostname,
    autoplay: 'true'
  })}`;

/** What the player of a video has to follow, like the one of a karaoke song */
export function clipSong({ playing, receivedAt }: ClipsNow, now: number) {
  if (!playing) return null;
  const at = playing.at + (now - receivedAt) / 1000;
  // Loads until then
  return { playing: at < 0 ? null : { at, is_playing: true, changes: 1 }, receivedAt: now };
}
