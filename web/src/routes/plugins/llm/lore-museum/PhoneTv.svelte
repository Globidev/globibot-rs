<script lang="ts">
  // What's on the TV of the cinema, on our phone: the picture with a row of controls under it, or a
  // card when there's nothing to play. The lights and the audience are only for the couches
  import { untrack } from 'svelte';
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { SPELUNKR } from './cable';
  import CablePlayer from './CablePlayer.svelte';
  import { clipUrl } from './clips';
  import { HOUSE_ZONES, tvOfSeat } from './house';
  import { PROBLEMS } from './living-room';
  import type { createLoreMuseum, Destination } from './scene';
  import TvPlayer from './TvPlayer.svelte';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    museum: ReturnType<typeof createLoreMuseum>;
    /** Its size, null when nothing is on or when there's no room for the player */
    picture: { width: number; height: number } | null;
    /** Of live streams, from 0 to 1 */
    volume: number;
    ontravel: (to: Destination) => void;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  let { visitors, museum, picture, volume = $bindable(), ontravel, onaction }: Props = $props();

  let screen = $derived(visitors.screens[0]);
  let onTv = $derived(screen?.onTv ?? null);
  let clip = $derived(screen?.clips?.playing?.clip);
  // The plugin only goes on to the next one for someone on the couches. After a live stream anyway
  let isWaiting = $derived(
    onTv?.site !== 'house' &&
      screen?.clips?.is_on === true &&
      !clip &&
      screen.clips.queue.length > 0
  );
  // Also when we stream with OBS: we hear it already
  let isOurs = $derived(onTv?.site === 'house' && onTv.member.user_id === authStore.user?.user_id);
  const cinema = HOUSE_ZONES.find(({ name }) => name === 'Cinema');

  const LOOK_MS = 250;
  let video = $state<HTMLVideoElement>();
  const look = () => ({
    watching: [...visitors.takenSeats()].filter((seat) => tvOfSeat(seat) === 0).length,
    problem: museum.streamProblem(),
    hasPicture: !!video && video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0
  });
  let seen = $state.raw(untrack(look));
  $effect(() => {
    const update = () => {
      seen = look();
      if (video) showSource(video);
    };
    untrack(update);
    const interval = setInterval(update, LOOK_MS);
    return () => clearInterval(interval);
  });

  /** The one of the TV, which is another one after it connected again */
  function showSource(video: HTMLVideoElement) {
    const source = museum.streamSource();
    if (video.srcObject === source) return;
    video.srcObject = source;
    video.muted = isOurs;
    // Some browsers only allow it without sound. Not awaited: the first picture may never come
    video.play().catch(() => {
      if (video.srcObject !== source) return;
      video.muted = true;
      video.play().catch(() => {});
    });
  }
  $effect(() => {
    if (video) video.volume = volume;
  });
</script>

{#snippet watching()}
  <span title="On the couches of the cinema" class="flex shrink-0 items-center gap-1 tabular-nums">
    <span class="icon-[mdi--sofa] size-4" aria-hidden="true"></span>
    {seen.watching}
    <span class="sr-only">on the couches</span>
  </span>
{/snippet}

{#if onTv && picture}
  {@const { width, height } = picture}
  <div style:width="{width}px" style:height="{height}px" class="relative shrink-0 bg-black">
    {#if onTv.site === 'house'}
      <video bind:this={video} playsinline class="size-full object-contain">
        <track kind="captions" />
      </video>
      {#if !seen.hasPicture}
        <div
          role="status"
          class="absolute inset-0 flex flex-col items-center justify-center gap-1 p-4 text-center"
        >
          {#if seen.problem}
            {@const [title, ...hints] = PROBLEMS[seen.problem]}
            <p class="text-base font-semibold">{title}</p>
            {#each hints as hint, i (i)}<p class="text-amber-300">{hint}</p>{/each}
          {:else}
            <p class="text-violet-200">Tuning in…</p>
          {/if}
        </div>
      {/if}
    {:else if onTv.site === 'cable'}
      <CablePlayer channel={onTv.cable} {volume} />
    {:else}
      <TvPlayer {visitors} tv={0} rect={{ left: 0, top: 0, width, height }} />
    {/if}
  </div>
  <div style:width="{width}px" class="flex h-9 shrink-0 items-center gap-2 px-4">
    {#if onTv.site === 'house'}
      <span class="size-2 shrink-0 rounded-full bg-red-500" aria-hidden="true"></span>
    {/if}
    <p class="min-w-0 grow truncate" title={onTv.name}>
      {#if isWaiting}
        <span class="text-amber-200">The clips wait for someone on the couches</span>
      {:else if isOurs}
        You're live, without sound here
      {:else}
        <span class="font-semibold">{onTv.name}</span>
        {onTv.site === 'house'
          ? 'is live'
          : onTv.isDefault
            ? 'on cable'
            : `· picked by ${onTv.member.username}`}
      {/if}
    </p>
    {#if onTv.site === 'cable'}
      <!-- eslint-disable svelte/no-navigation-without-resolve -- another website -->
      <a
        href={SPELUNKR}
        target="_blank"
        rel="noopener noreferrer"
        title="All the channels are on Spelunkr. This is unofficial"
        class="shrink-0 text-amber-200 underline">via Spelunkr</a
      >
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    {/if}
    {@render watching()}
    {#if (onTv.site === 'house' && !isOurs) || onTv.site === 'cable'}
      <span
        class="{volume > 0 ? 'icon-[mdi--volume-high]' : 'icon-[mdi--volume-off]'} size-4 shrink-0"
        aria-hidden="true"
      ></span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        bind:value={volume}
        onchange={onaction}
        aria-label="Volume of the TV"
        class="w-20 shrink-0 accent-amber-400"
      />
    {/if}
  </div>
{:else}
  <div class="flex flex-col items-center gap-3 rounded-lg bg-white/5 p-4 text-center">
    <span class="icon-[mdi--television] size-12 text-amber-200" aria-hidden="true"></span>
    {#if onTv}
      <p class="max-w-full font-semibold break-words">{onTv.name}</p>
      <p class="text-gray-300">It's on in the cinema, but there's no room for its player here.</p>
      {#if onTv.site !== 'house'}
        <!-- To other websites -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href={onTv.site === 'cable'
            ? SPELUNKR
            : clip
              ? clipUrl(clip)
              : `https://www.twitch.tv/${onTv.name}`}
          target="_blank"
          rel="noreferrer"
          class="rounded bg-violet-700 px-3 py-2 hover:bg-violet-600"
        >
          Watch on {{ youtube: 'YouTube', twitch: 'Twitch', cable: 'Spelunkr' }[onTv.site]}
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    {:else if isWaiting}
      <p class="text-amber-200">The clips wait for someone on the couches.</p>
    {:else}
      <p class="font-semibold">Nothing is on in the cinema</p>
      <p class="text-gray-300">Take a couch, and pick a channel or some clips for everyone.</p>
    {/if}
    {@render watching()}
    <button
      onclick={() => cinema && ontravel({ zone: cinema })}
      class="cursor-pointer rounded bg-amber-700 px-3 py-2 hover:bg-amber-600"
    >
      Go to the cinema
    </button>
  </div>
{/if}
