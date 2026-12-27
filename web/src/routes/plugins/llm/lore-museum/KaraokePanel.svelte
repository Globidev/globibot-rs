<script lang="ts">
  import { untrack } from 'svelte';
  import { followSong, NOT_ALLOWED, lookUpVideo, playerUrl, searchUrl, videoOf } from './karaoke';
  import type { VisitorConnection } from './visitors.svelte';
  import type { Voices } from './voice.svelte';

  type Props = {
    visitors: VisitorConnection;
    voices: Voices;
    /** While picking a song */
    isPicking: boolean;
    /** We start: up to the microphone */
    onstage: () => void;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  let { visitors, voices, isPicking = $bindable(), onstage, onaction }: Props = $props();

  let text = $state('');
  let hint = $state('');
  let songs = $derived(visitors.karaoke?.songs ?? []);
  // Compared by id: every clap sends all of it again
  let songId = $derived(songs[0]?.id);
  let video = $derived(songs[0]?.video);
  let isOurs = $derived(songs[0]?.singer === visitors.ownId);
  let isQueued = $derived(songs.some(({ singer }) => singer === visitors.ownId));
  let hasStarted = $derived(visitors.karaoke?.playing != null);
  // The song we started, before anyone else can see it
  let startedId = $state<number | null>(null);
  let isSinging = $derived(isOurs && songId !== undefined && startedId === songId);
  let isGrowling = $state(false);

  $effect(() => {
    if (!isSinging) return;
    // It would start over with everything that happens to the microphone
    untrack(() => voices.setSinging(true));
    return () => {
      voices.setSinging(false);
      isGrowling = false;
    };
  });
  $effect(() => {
    const growls = isGrowling;
    untrack(() => voices.setGrowling(growls));
  });

  // They don't start, or don't stop
  let canSkip = $state(false);
  $effect(() => {
    const karaoke = visitors.karaoke;
    canSkip = false;
    if (!karaoke || karaoke.songs.length === 0 || isOurs) return;
    const left = karaoke.receivedAt + karaoke.skip_in_ms + 200 - performance.now();
    const timeout = setTimeout(() => (canSkip = true), left);
    return () => clearTimeout(timeout);
  });

  let isChecking = $state(false);
  async function pick() {
    const picked = videoOf(text);
    if (picked) {
      if (isChecking) return;
      isChecking = true;
      const { problem } = await lookUpVideo(picked);
      isChecking = false;
      // Cancelled meanwhile
      if (!isPicking) return;
      if (problem) {
        hint = problem;
        text = '';
        return;
      }
      visitors.queueKaraoke(picked);
      text = hint = '';
      isPicking = false;
      onaction();
    } else if (text.trim()) {
      window.open(searchUrl(`${text.trim()} karaoke`), '_blank', 'noopener');
      text = '';
      hint = 'Copy the link of the video you like, and paste it here';
    }
  }

  const act = (action: () => void) => () => {
    action();
    onaction();
  };
</script>

<section
  aria-label="Karaoke"
  class="absolute top-26 left-3 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-lg bg-black/75 p-2 text-xs md:top-3"
>
  {#if songs.length > 0}
    <p role="status" class="truncate text-sm font-semibold text-amber-200">
      {#if isOurs}
        {isSinging ? "You're on stage!" : "It's your turn!"}
      {:else}
        🎤 {songs[0].member.username}
        {hasStarted ? 'sings' : 'is up next'}
      {/if}
      {#if hasStarted}
        <span class="font-normal text-white">· {visitors.karaoke?.applause} 👏</span>
      {/if}
    </p>
  {/if}

  {#if video && (isSinging || (hasStarted && !isOurs))}
    {#key songId}
      <!-- Nothing can be over it, like on Twitch -->
      <iframe
        title="The song, on YouTube"
        src={playerUrl(video)}
        allow="autoplay; encrypted-media"
        referrerpolicy="strict-origin-when-cross-origin"
        {@attach followSong({
          karaoke: () => visitors.karaoke,
          isOurs: () => isSinging,
          onplay: visitors.playKaraoke,
          onend: visitors.leaveKaraoke,
          onerror: () => {
            visitors.leaveKaraoke();
            hint = NOT_ALLOWED;
            isPicking = true;
          }
        })}
        class="aspect-video min-h-50 w-full rounded bg-black"
      ></iframe>
    {/key}
  {/if}

  {#if isPicking && !isQueued}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        pick();
      }}
      class="flex flex-col gap-1.5"
    >
      <label for="karaoke-song" aria-live="polite">
        {hint || 'Look for a song on YouTube, or paste the link of a karaoke video'}
      </label>
      <div class="flex gap-1">
        <input
          id="karaoke-song"
          bind:value={text}
          {@attach (input) => input.focus()}
          placeholder="Country Roads"
          autocomplete="off"
          spellcheck="false"
          class="min-w-0 grow rounded border border-gray-600 bg-black/80 px-2 py-1.5 outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={isChecking}
          class="cursor-pointer rounded bg-amber-400 px-3 font-semibold text-amber-950 hover:bg-amber-300"
        >
          {videoOf(text) ? 'Sing it' : 'Search'}
        </button>
        <button
          type="button"
          onclick={act(() => (isPicking = false))}
          class="cursor-pointer rounded bg-white/10 px-2 hover:bg-white/20"
        >
          Cancel
        </button>
      </div>
    </form>
  {/if}

  {#if songs.length > 1}
    <p class="truncate text-gray-300">
      Next: {songs
        .slice(1)
        .map(({ member }) => member.username)
        .join(', ')}
    </p>
  {/if}

  <div
    class="flex flex-wrap gap-1.5 *:cursor-pointer *:rounded *:bg-white/10 *:px-2 *:py-1 empty:hidden *:hover:bg-white/20"
  >
    {#if isOurs && !isSinging}
      <button
        onclick={act(() => {
          startedId = songId ?? null;
          onstage();
        })}
        class="bg-amber-400! font-semibold text-amber-950"
      >
        Start singing
      </button>
      <span class="cursor-default! bg-transparent! text-gray-300">
        Turns on your microphone. Better with headphones!
      </span>
    {/if}
    {#if isSinging}
      {#if voices.isSupported}
        <button onclick={act(voices.toggleSinging)} aria-pressed={voices.isTalking}>
          Microphone {voices.isTalking ? 'on' : 'off'}
        </button>
        <button
          onclick={act(() => (isGrowling = !isGrowling))}
          aria-pressed={isGrowling}
          class={isGrowling ? 'bg-red-700!' : ''}
        >
          🤘 Death metal
        </button>
      {:else}
        <span class="cursor-default!">This browser can't send your voice</span>
      {/if}
    {/if}
    {#if isQueued}
      <button onclick={act(visitors.leaveKaraoke)}>
        {isSinging ? 'Stop singing' : "Don't sing"}
      </button>
    {/if}
    {#if canSkip}
      <button onclick={act(visitors.skipKaraoke)}>
        {songs.length > 1 ? 'Next singer' : 'Clear the stage'}
      </button>
    {/if}
  </div>
</section>
