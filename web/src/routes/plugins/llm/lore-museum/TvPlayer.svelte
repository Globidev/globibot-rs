<script lang="ts">
  // The clip or the channel a TV is on, for its couches and for our phone. Not the live streams of
  // members. Nothing can be over it, or Twitch stops playing
  import { clipSong, twitchClipPlayerUrl } from './clips';
  import { followSong, playerUrl } from './karaoke';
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
      style:left="{rect.left}px"
      style:top="{rect.top}px"
      style:width="{rect.width}px"
      style:height="{rect.height}px"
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
      style:left="{rect.left}px"
      style:top="{rect.top}px"
      style:width="{rect.width}px"
      style:height="{rect.height}px"
      class="absolute bg-black"
    ></iframe>
  {/key}
{/if}
