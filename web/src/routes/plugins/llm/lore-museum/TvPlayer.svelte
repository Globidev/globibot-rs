<script lang="ts">
  // The clip or the channel a TV is on, for its couches and for our phone. Not the live streams of
  // members. Nothing can be over it, or Twitch stops playing
  import { clipSong, clipUrl, twitchClipPlayerUrl } from './clips';
  import { followSong, playerUrl } from './karaoke';
  import { watchPlayer } from './player-problems';
  import type { PageRect } from './tv';
  import { keepPlaying } from './twitch';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    /** By index in `TVS` */
    tv: number;
    rect: PageRect;
  };
  let { visitors, tv, rect }: Props = $props();

  let screen = $derived(visitors.screens[tv]);
  let clip = $derived(screen?.clips?.playing?.clip);
  // Every vote sends all of it again, which would start the player over otherwise
  let videoClipId = $derived(clip?.site === 'youtube' ? clip.id : null);
  let problem = $state<string | null>(null);
  const onproblem = (newProblem: string | null) => (problem = newProblem);
  // Under the player, which gets smaller: nothing can be over it
  const PROBLEM_HEIGHT = 44;
  let height = $derived(rect.height - (problem ? PROBLEM_HEIGHT : 0));
  let link = $derived(
    clip ? clipUrl(clip) : screen?.tv ? `https://www.twitch.tv/${screen.tv.channel}` : null
  );
  const followClip = (tv: number, id: number) =>
    followSong({
      karaoke: () => {
        const clips = visitors.screens[tv]?.clips;
        return clips ? clipSong(clips, performance.now()) : null;
      },
      isOurs: () => false,
      onlength: (seconds) => visitors.clipLength(tv, id, seconds)
    });
</script>

{#if clip}
  <!-- Compared by id, for the same reason -->
  {#key clip.id}
    <iframe
      title="{clip.title}, on {clip.site === 'youtube' ? 'YouTube' : 'Twitch'}"
      src={clip.site === 'youtube' ? playerUrl(clip.video) : twitchClipPlayerUrl(clip.video)}
      allow="autoplay; fullscreen; encrypted-media"
      allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin"
      {@attach videoClipId !== null && followClip(tv, videoClipId)}
      {@attach videoClipId !== null && watchPlayer('youtube', onproblem)}
      style:left="{rect.left}px"
      style:top="{rect.top}px"
      style:width="{rect.width}px"
      style:height="{height}px"
      class="absolute bg-black"
    ></iframe>
  {/key}
{:else if screen?.tv}
  {#key screen.tv.channel}
    <iframe
      title="{screen.tv.channel} on Twitch"
      src="https://player.twitch.tv/?{new URLSearchParams({
        channel: screen.tv.channel,
        parent: location.hostname
      })}"
      allow="autoplay; fullscreen"
      allowfullscreen
      {@attach keepPlaying}
      {@attach watchPlayer('twitch', onproblem)}
      style:left="{rect.left}px"
      style:top="{rect.top}px"
      style:width="{rect.width}px"
      style:height="{height}px"
      class="absolute bg-black"
    ></iframe>
  {/key}
{/if}

{#if problem && link}
  <p
    role="status"
    style:left="{rect.left}px"
    style:top="{rect.top + height}px"
    style:width="{rect.width}px"
    style:height="{PROBLEM_HEIGHT}px"
    class="absolute flex items-center justify-center gap-3 bg-zinc-900 px-3 text-xs text-amber-200"
  >
    <span class="line-clamp-2">{problem}</span>
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another website -->
    <a href={link} target="_blank" rel="noopener noreferrer" class="shrink-0 underline"
      >Open it there</a
    >
  </p>
{/if}
