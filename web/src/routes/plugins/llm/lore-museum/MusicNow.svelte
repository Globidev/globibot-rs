<script lang="ts">
  // What the jukebox plays and its buttons: under its player, and on the phone
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { clipUrl, type ClipsNow } from './clips';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    music: ClipsNow;
    /** From 0 to 1 */
    volume: number;
    isOn: boolean;
    isRadioOn: boolean;
    /** Its station doesn't answer */
    hasRadioProblem: boolean;
    /** Only next to the player: it's the one that gets smaller */
    canResize?: boolean;
    isSmall?: boolean;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  let {
    visitors,
    music,
    volume = $bindable(),
    isOn = $bindable(),
    isRadioOn = $bindable(),
    hasRadioProblem,
    canResize = false,
    isSmall = $bindable(false),
    onaction
  }: Props = $props();

  let ownId = $derived(authStore.user?.user_id ?? '');
  let radio = $derived(visitors.radio);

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

{#if music.playing}
  {@const { clip, skips } = music.playing}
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
      {:else if canResize}
        {@render iconButton('icon-[mdi--arrow-collapse]', 'Smaller', () => (isSmall = true))}
      {/if}
    </div>
  {/if}
{:else if radio?.playing}
  {@const { station, member } = radio.playing}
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
{/if}
