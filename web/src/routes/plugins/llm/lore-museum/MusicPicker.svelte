<script lang="ts">
  // What to play on the jukebox, songs or a radio: at the jukebox, and on the phone
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { MAX_CLIPS, MAX_CLIPS_EACH, type ClipsNow } from './clips';
  import { lookUpVideo, searchUrl, videoOf } from './karaoke';
  import QueueList from './QueueList.svelte';
  import { searchStations, type Station } from './radio';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    music: ClipsNow;
    /** The keyboard is for its field right away */
    takesFocus: boolean;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  const { visitors, music, takesFocus, onaction }: Props = $props();

  // It can be there twice
  const id = $props.id();
  let ownId = $derived(authStore.user?.user_id ?? '');

  let text = $state('');
  let hint = $state('');
  let isChecking = $state(false);
  async function add() {
    const video = videoOf(text);
    if (!video) {
      if (!text.trim()) return;
      window.open(searchUrl(text.trim()), '_blank', 'noopener');
      text = '';
      hint = 'Copy the link of the video you like, and paste it here';
      return;
    }
    if (isChecking) return;
    const { queue } = music;
    if (!queue.some((clip) => clip.video === video)) {
      const own = queue.filter(({ member }) => member.user_id === ownId);
      if (own.length >= MAX_CLIPS_EACH) {
        hint = `You have ${MAX_CLIPS_EACH} songs in the queue already`;
        return;
      }
      if (queue.length >= MAX_CLIPS) {
        hint = 'The queue is full';
        return;
      }
    }
    isChecking = true;
    const { title, problem } = await lookUpVideo(video);
    isChecking = false;
    text = '';
    hint = problem ?? '';
    if (!problem) visitors.addMusic(video, title ?? 'A song');
  }

  let isOnRadio = $state(false);
  let radio = $derived(visitors.radio);
  let stationText = $state('');
  // Null before the first search
  let found = $state.raw<Station[] | null>(null);
  let radioHint = $state('');
  let isSearching = $state(false);
  async function search() {
    const text = stationText.trim();
    if (!text || isSearching) return;
    isSearching = true;
    try {
      found = await searchStations(text);
      if (!found) radioHint = 'You were logged out: load the page again';
      else if (found.length === 0)
        radioHint = 'No station like that. Try a genre, or a shorter name';
      else radioHint = '';
    } catch (err) {
      console.error(err);
      radioHint = "The list of stations doesn't answer. Try again later";
    }
    isSearching = false;
  }

  const act = (action: () => void) => () => {
    action();
    onaction();
  };
</script>

{#snippet stationButton({ id, name, about }: Station)}
  {@const isPlaying = radio?.playing?.station.id === id}
  <!-- Again doesn't turn it off: that's for everyone, and has its own button -->
  <button
    onclick={act(() => visitors.tuneRadio(id))}
    aria-pressed={isPlaying}
    class="flex w-full min-w-0 cursor-pointer flex-col rounded px-2 py-1 text-left {isPlaying
      ? 'bg-amber-400 text-amber-950'
      : 'bg-white/10 hover:bg-white/20'}"
  >
    <span class="w-full truncate font-semibold">{name}</span>
    <span class="w-full truncate {isPlaying ? '' : 'text-gray-300'}">{about}</span>
  </button>
{/snippet}

<div class="flex min-h-0 flex-col gap-2">
  {#if radio}
    <div class="grid grid-cols-2 gap-1">
      {#each ['Songs', 'Radio'] as name, i (name)}
        <button
          onclick={() => (isOnRadio = i === 1)}
          aria-pressed={isOnRadio === (i === 1)}
          class="cursor-pointer rounded py-1 font-semibold {isOnRadio === (i === 1)
            ? 'bg-white/25'
            : 'bg-white/5 hover:bg-white/15'}"
        >
          {name}
        </button>
      {/each}
    </div>
  {/if}
  {#if radio && isOnRadio}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        search();
      }}
      class="flex flex-col gap-1.5"
    >
      <label for="{id}-station" aria-live="polite" class={radioHint ? 'text-amber-200' : ''}>
        {radioHint || 'Everyone on this floor hears it while no songs are queued'}
      </label>
      <div class="flex gap-1">
        <input
          id="{id}-station"
          bind:value={stationText}
          placeholder="Name, or genre"
          maxlength="60"
          autocomplete="off"
          spellcheck="false"
          class="min-w-0 grow rounded border border-gray-600 bg-black/80 px-2 py-1.5 outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={isSearching}
          class="cursor-pointer rounded bg-amber-400 px-3 font-semibold text-amber-950 hover:bg-amber-300"
        >
          {isSearching ? '…' : 'Search'}
        </button>
      </div>
    </form>
    {#if radio.playing}
      <button
        onclick={act(() => visitors.tuneRadio(null))}
        class="flex cursor-pointer items-center justify-center gap-1.5 rounded bg-red-500/25 py-1 hover:bg-red-500/45"
      >
        <span class="icon-[mdi--power] size-4" aria-hidden="true"></span>
        Turn the radio off for everyone here
      </button>
    {/if}
    {#if found && found.length > 0}
      <button
        onclick={() => (found = null)}
        class="cursor-pointer self-start text-gray-300 hover:underline"
      >
        Back to our stations
      </button>
    {/if}
    <div
      class="grid min-h-0 gap-1 overflow-y-auto {found && found.length > 0 ? '' : 'grid-cols-2'}"
    >
      {#each found && found.length > 0 ? found : radio.presets as station (station.id)}
        {@render stationButton(station)}
      {/each}
    </div>
  {:else}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        add();
      }}
      class="flex flex-col gap-1.5"
    >
      <label for="{id}-song" aria-live="polite" class={hint ? 'text-amber-200' : ''}>
        {hint || 'Look for a song on YouTube, or paste its link. Everyone on this floor hears it'}
      </label>
      <div class="flex gap-1">
        <input
          id="{id}-song"
          bind:value={text}
          {@attach (input) => {
            if (takesFocus) input.focus();
          }}
          placeholder="Song, or link"
          autocomplete="off"
          spellcheck="false"
          class="min-w-0 grow rounded border border-gray-600 bg-black/80 px-2 py-1.5 outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={isChecking}
          class="cursor-pointer rounded bg-amber-400 px-3 font-semibold text-amber-950 hover:bg-amber-300"
        >
          {videoOf(text) ? 'Add' : 'Search'}
        </button>
      </div>
    </form>
    <div class="min-h-0 overflow-y-auto">
      <QueueList
        queue={music.queue}
        onvote={(id) => act(() => visitors.voteMusic(id))()}
        onremove={(id) => act(() => visitors.removeMusic(id))()}
      >
        {#snippet empty()}
          Nothing next.
        {/snippet}
      </QueueList>
    </div>
  {/if}
</div>
