<script lang="ts">
  // What the jukebox of our floor plays, everywhere on it. YouTube wants its player to be seen, in at
  // least 200 x 200 pixels: who doesn't want to see it doesn't hear it either
  import { clipSong, type ClipsNow } from './clips';
  import { followSong, playerUrl } from './karaoke';
  import MusicNow from './MusicNow.svelte';
  import MusicPicker from './MusicPicker.svelte';
  import { DUCKED } from './radio';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    music: ClipsNow;
    /** We're in front of it, and want to */
    canPick: boolean;
    isPicking: boolean;
    /** From 0 to 1 */
    volume: number;
    isOn: boolean;
    isRadioOn: boolean;
    /** Only the player, and one row of buttons */
    isSmall: boolean;
    /** Its station doesn't answer */
    hasRadioProblem: boolean;
    isSomeoneTalking: () => boolean;
    /** There's something else on the right */
    hasSidePanel: boolean;
    /** Or our phone, which its player stays next to: above it on small pages */
    hasPhone: boolean;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  let {
    visitors,
    music,
    canPick,
    isPicking = $bindable(),
    volume = $bindable(),
    isOn = $bindable(),
    isRadioOn = $bindable(),
    isSmall = $bindable(),
    hasRadioProblem,
    isSomeoneTalking,
    hasSidePanel,
    hasPhone,
    onaction
  }: Props = $props();

  let radio = $derived(visitors.radio);
  // Every vote sends all of it again, which would start the player over otherwise
  let playedId = $derived(music.playing?.clip.id);
  // Each jukebox counts its songs by itself
  let player = $derived(`${visitors.heardFloor} ${playedId}`);
  let playedVideo = $derived(music.playing?.clip.video);
  const follow = (id: number) =>
    followSong({
      karaoke: () => visitors.music && clipSong(visitors.music, performance.now()),
      isOurs: () => false,
      onlength: (seconds) => visitors.musicLength(id, seconds),
      volume: () => volume * (isSomeoneTalking() ? DUCKED : 1)
    });

  const act = (action: () => void) => () => {
    action();
    onaction();
  };
</script>

<div
  class="pointer-events-none absolute right-3 bottom-[calc(var(--bottom)+0.5rem)] flex max-h-[calc(100dvh-var(--bottom)-5.5rem)] w-72 max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 text-xs *:pointer-events-auto {hasSidePanel
    ? 'max-sm:hidden min-[1750px]:bottom-3 sm:right-86'
    : hasPhone
      ? 'max-sm:top-28 max-sm:bottom-auto min-[1750px]:bottom-3 sm:right-72.5'
      : 'xl:bottom-3'}"
>
  {#if canPick}
    <section
      aria-label="Jukebox"
      class="flex min-h-0 w-full flex-col gap-2 rounded-lg bg-black/80 p-2"
    >
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-amber-200">Jukebox</h2>
        <button
          onclick={act(() => (isPicking = false))}
          aria-label="Close the jukebox"
          class="grid size-6 cursor-pointer place-items-center rounded hover:bg-white/20"
        >
          <span class="icon-[mdi--close] size-4" aria-hidden="true"></span>
        </button>
      </div>
      <MusicPicker {visitors} {music} takesFocus {onaction} />
    </section>
  {/if}

  {#if music.playing && playedId !== undefined && playedVideo}
    {@const { clip } = music.playing}
    <section
      aria-label="Music"
      class="flex {isSmall
        ? 'w-53'
        : 'w-full'} shrink-0 flex-col gap-1.5 rounded-lg bg-black/70 p-1.5"
    >
      {#if isOn}
        {#key player}
          <!-- Nothing can be over it -->
          <iframe
            title="{clip.title}, on YouTube"
            src={playerUrl(playedVideo)}
            allow="autoplay; encrypted-media"
            referrerpolicy="strict-origin-when-cross-origin"
            {@attach follow(playedId)}
            class="h-50 w-full rounded bg-black"
          ></iframe>
        {/key}
      {/if}
      <MusicNow
        {visitors}
        {music}
        bind:volume
        bind:isOn
        bind:isRadioOn
        bind:isSmall
        canResize
        {hasRadioProblem}
        {onaction}
      />
    </section>
  {:else if radio?.playing}
    <section
      aria-label="Radio"
      class="flex w-full shrink-0 flex-col gap-1.5 rounded-lg bg-black/70 p-1.5"
    >
      <MusicNow
        {visitors}
        {music}
        bind:volume
        bind:isOn
        bind:isRadioOn
        {hasRadioProblem}
        {onaction}
      />
    </section>
  {/if}
</div>
