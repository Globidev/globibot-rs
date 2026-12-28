<script lang="ts">
  // What the jukebox plays, everywhere in the house. YouTube wants its player to be seen, in at
  // least 200 x 200 pixels: who doesn't want to see it doesn't hear it either
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { clipSong, clipUrl, MAX_CLIPS, MAX_CLIPS_EACH, type ClipsNow } from './clips';
  import { followSong, lookUpVideo, playerUrl, searchUrl, videoOf } from './karaoke';
  import QueueList from './QueueList.svelte';
  import { DUCKED, searchStations, type Station } from './radio';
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
    /** There's something at the bottom, as wide as a phone */
    hasNews: boolean;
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
    hasNews,
    onaction
  }: Props = $props();

  let ownId = $derived(authStore.user?.user_id ?? '');
  // Every vote sends all of it again, which would start the player over otherwise
  let playedId = $derived(music.playing?.clip.id);
  let playedVideo = $derived(music.playing?.clip.video);
  const follow = (id: number) =>
    followSong({
      karaoke: () => visitors.music && clipSong(visitors.music, performance.now()),
      isOurs: () => false,
      onlength: (seconds) => visitors.musicLength(id, seconds),
      volume: () => volume * (isSomeoneTalking() ? DUCKED : 1)
    });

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
      radioHint = found.length > 0 ? '' : 'No station like that. Try a genre, or a shorter name';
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

{#snippet iconButton(icon: string, name: string, action: () => void)}
  <button
    onclick={act(action)}
    title={name}
    aria-label={name}
    class="grid size-6 shrink-0 cursor-pointer place-items-center rounded bg-white/10 hover:bg-white/20"
  >
    <span class="{icon} size-4" aria-hidden="true"></span>
  </button>
{/snippet}

{#snippet stationButton({ id, name, about }: Station)}
  {@const isPlaying = radio?.playing?.station.id === id}
  <button
    onclick={act(() => visitors.tuneRadio(isPlaying ? null : id))}
    aria-pressed={isPlaying}
    class="flex w-full min-w-0 cursor-pointer flex-col rounded px-2 py-1 text-left {isPlaying
      ? 'bg-amber-400 text-amber-950'
      : 'bg-white/10 hover:bg-white/20'}"
  >
    <span class="w-full truncate font-semibold">{name}</span>
    <span class="w-full truncate {isPlaying ? '' : 'text-gray-300'}">{about}</span>
  </button>
{/snippet}

{#snippet volumeSlider()}
  <input
    type="range"
    min="0"
    max="1"
    step="0.05"
    bind:value={volume}
    onchange={onaction}
    aria-label="Volume of the music"
    class="min-w-0 grow accent-amber-400"
  />
{/snippet}

<!-- To other websites -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->

<div
  class="pointer-events-none absolute right-3 flex max-h-[calc(100dvh-9rem)] w-72 max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 text-xs *:pointer-events-auto lg:bottom-3 {hasNews
    ? 'bottom-40'
    : 'bottom-16'} {hasSidePanel ? 'max-sm:hidden sm:right-86' : ''}"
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
          <label for="jukebox-station" aria-live="polite" class={radioHint ? 'text-amber-200' : ''}>
            {radioHint || 'Plays on this floor while no songs are queued'}
          </label>
          <div class="flex gap-1">
            <input
              id="jukebox-station"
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
        {#if found && found.length > 0}
          <button
            onclick={() => (found = null)}
            class="cursor-pointer self-start text-gray-300 hover:underline"
          >
            Back to our stations
          </button>
        {/if}
        <div
          class="grid min-h-0 gap-1 overflow-y-auto {found && found.length > 0
            ? ''
            : 'grid-cols-2'}"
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
          <label for="jukebox-song" aria-live="polite" class={hint ? 'text-amber-200' : ''}>
            {hint || 'Look for a song on YouTube, or paste its link. The whole house hears it'}
          </label>
          <div class="flex gap-1">
            <input
              id="jukebox-song"
              bind:value={text}
              {@attach (input) => input.focus()}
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
    </section>
  {/if}

  {#if music.playing && playedId !== undefined && playedVideo}
    {@const { clip, skips } = music.playing}
    <section
      aria-label="Music"
      class="flex {isSmall
        ? 'w-53'
        : 'w-full'} shrink-0 flex-col gap-1.5 rounded-lg bg-black/70 p-1.5"
    >
      {#if isOn}
        {#key playedId}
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
      {#if !isSmall || !isOn}
        <div class="flex items-center gap-1.5">
          <span class="icon-[mdi--music] size-4 shrink-0 text-amber-300" aria-hidden="true"></span>
          <a
            href={clipUrl(clip)}
            target="_blank"
            rel="noopener noreferrer"
            title="{clip.title}, picked by {clip.member.username}"
            class="min-w-0 grow truncate hover:underline">{clip.title}</a
          >
          <button
            onclick={act(() => (isOn = !isOn))}
            class="shrink-0 cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
          >
            {isOn ? 'Mute' : 'Listen'}
          </button>
        </div>
      {/if}
      {#if isOn}
        {@const wantsNext = skips.includes(ownId)}
        <div class="flex items-center gap-1.5">
          {#if isSmall}
            {@render iconButton('icon-[mdi--volume-off]', 'Mute', () => (isOn = false))}
          {:else}
            <span class="icon-[mdi--volume-high] size-4 shrink-0" aria-hidden="true"></span>
          {/if}
          {@render volumeSlider()}
          <button
            onclick={act(() => visitors.skipMusic(clip.id))}
            aria-pressed={wantsNext}
            title="Goes on when half of the house wants it, or whoever picked it"
            class="shrink-0 cursor-pointer rounded px-2 py-1 {wantsNext
              ? 'bg-amber-400 text-amber-950'
              : 'bg-white/10 hover:bg-white/20'}"
          >
            Next{skips.length > 0 ? ` (${skips.length})` : ''}
          </button>
          {#if isSmall}
            {@render iconButton('icon-[mdi--arrow-expand]', 'Bigger', () => (isSmall = false))}
          {:else}
            {@render iconButton('icon-[mdi--arrow-collapse]', 'Smaller', () => (isSmall = true))}
          {/if}
        </div>
      {/if}
    </section>
  {:else if radio?.playing}
    {@const { station, member } = radio.playing}
    <section
      aria-label="Radio"
      class="flex w-full shrink-0 flex-col gap-1.5 rounded-lg bg-black/70 p-1.5"
    >
      <div class="flex items-center gap-1.5">
        <span class="icon-[mdi--radio] size-4 shrink-0 text-amber-300" aria-hidden="true"></span>
        <span title="{station.name}, picked by {member.username}" class="min-w-0 grow truncate">
          {station.name}{isRadioOn && hasRadioProblem ? " doesn't answer" : ''}
        </span>
        <button
          onclick={act(() => (isRadioOn = !isRadioOn))}
          class="shrink-0 cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
        >
          {isRadioOn ? 'Mute' : 'Listen'}
        </button>
      </div>
      {#if isRadioOn}
        <div class="flex items-center gap-1.5">
          <span class="icon-[mdi--volume-high] size-4 shrink-0" aria-hidden="true"></span>
          {@render volumeSlider()}
          <button
            onclick={act(() => visitors.tuneRadio(null))}
            title="For everyone"
            class="shrink-0 cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
          >
            Turn off
          </button>
        </div>
      {/if}
    </section>
  {/if}
</div>
