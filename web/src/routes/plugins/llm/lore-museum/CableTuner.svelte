<script lang="ts">
  // The channels of cable, for everyone in front of that TV
  import { airingOn, itemUrl, SPELUNKR, zap } from './cable';
  import type { ScreenNow, VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    /** By index in `TVS` */
    tv: number;
    screen: ScreenNow | undefined;
    /** Who decides what's on, null when we can */
    host: string | null;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  let { visitors, tv, screen, host, onaction }: Props = $props();

  let now = $state(Date.now());
  $effect(() => {
    const interval = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(interval);
  });
  // Null while something else is on
  let isOn = $derived(screen?.onTv?.site === 'cable');
  let id = $derived(isOn ? (screen?.cable?.channel ?? '') : '');
  let show = $derived(airingOn(isOn ? screen?.onTv?.cable : undefined, now)?.show);
  function tune(channel: string) {
    visitors.tuneCable(tv, channel);
    onaction();
  }
</script>

<!-- To other websites -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->

{#if screen?.cable !== undefined && visitors.channels.length > 0}
  {#if host === null}
    <span class="flex min-w-0 items-stretch overflow-hidden rounded bg-black/60">
      {#if isOn}
        <button
          onclick={() => tune(zap(visitors.channels, id, -1))}
          aria-label="Previous channel"
          class="grid w-8 shrink-0 cursor-pointer place-items-center hover:bg-white/20"
        >
          <span class="icon-[mdi--chevron-left] size-5" aria-hidden="true"></span>
        </button>
      {/if}
      <select
        value={id}
        onchange={({ currentTarget }) => tune(currentTarget.value)}
        aria-label="Channel of cable, for everyone"
        class="w-44 min-w-0 cursor-pointer bg-transparent px-2 *:bg-gray-900"
      >
        {#if !isOn}<option value="">Cable: pick a channel</option>{/if}
        {#each visitors.channels as channel (channel.id)}
          {@const title = airingOn(channel, now)?.show.title}
          <option value={channel.id}>
            {channel.dial}
            {channel.name}{title ? `: ${title}` : ''}
          </option>
        {/each}
      </select>
      {#if isOn}
        <button
          onclick={() => tune(zap(visitors.channels, id, 1))}
          aria-label="Next channel"
          class="grid w-8 shrink-0 cursor-pointer place-items-center hover:bg-white/20"
        >
          <span class="icon-[mdi--chevron-right] size-5" aria-hidden="true"></span>
        </button>
      {/if}
    </span>
  {/if}
  {#if isOn}
    <span class="flex min-w-0 items-center gap-1.5 rounded bg-black/60 px-3">
      {#if show}
        <a
          href={itemUrl(show)}
          target="_blank"
          rel="noopener noreferrer"
          title="{show.title}, on the Internet Archive"
          class="max-w-48 truncate hover:underline"
        >
          {show.title}{show.year && !show.title.includes(show.year) ? ` (${show.year})` : ''}
        </a>
      {/if}
      <a
        href={SPELUNKR}
        target="_blank"
        rel="noopener noreferrer"
        title="All the channels are on Spelunkr. This is unofficial"
        class="shrink-0 text-amber-200 underline"
      >
        via Spelunkr
      </a>
    </span>
  {/if}
{/if}
