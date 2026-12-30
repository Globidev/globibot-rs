<script lang="ts">
  import type { Snippet } from 'svelte';
  import {
    countdown,
    dateOf,
    filmUrl,
    hasTicket,
    isShowing,
    type MovieNight
  } from './movie-nights';

  type Props = {
    night: MovieNight;
    ownUserId: string | undefined;
    onhold: (id: number, isHeld: boolean) => void;
    /** What else can be done with it */
    children?: Snippet;
  };
  const { night, ownUserId, onhold, children }: Props = $props();

  const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';
  const SHOWN = 8;
  let now = $state(Date.now() / 1000);
  $effect(() => {
    const interval = setInterval(() => (now = Date.now() / 1000), 1000);
    return () => clearInterval(interval);
  });
  let isHeld = $derived(hasTicket(night, ownUserId));
  let isHost = $derived(night.host.user_id === ownUserId);
  // With the spaces between them, which would get lost around links
  let words = $derived(night.note.split(/( )/));
</script>

<!-- Ours is made of paper, the others are only a poster -->
<article
  class="ticket flex flex-col gap-2 px-5 py-3 {isHeld
    ? 'bg-amber-100 text-amber-950'
    : 'bg-white/10 text-white'}"
>
  <div class="flex items-baseline justify-between gap-3 text-xs">
    <span class="font-semibold">{dateOf(night)}</span>
    <span class="shrink-0 font-bold tabular-nums {isShowing(night, now) ? 'text-red-500' : ''}">
      {countdown(night, now)}
    </span>
  </div>
  <h3 class="text-lg leading-tight font-extrabold wrap-anywhere">{night.title}</h3>
  {#if night.note}
    <p class="text-xs wrap-anywhere">
      {#each words as word, i (i)}
        {#if /^https?:\/\/\S/.test(word)}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- not one of our pages -->
          <a href={word} target="_blank" rel="external noopener noreferrer" class="underline"
            >{word}</a
          >
        {:else}
          {word}
        {/if}
      {/each}
    </p>
  {/if}
  <p class="text-xs opacity-80">
    Hosted by {night.host.username}{#if night.link}, plays by itself:
      <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another website -->
      <a href={filmUrl(night.link)} target="_blank" rel="noopener noreferrer" class="underline"
        >{night.link.site === 'youtube' ? 'on YouTube' : `${night.link.channel} on Twitch`}</a
      >{/if}
  </p>
  <div
    class="flex items-center justify-between gap-3 border-t border-dashed border-current/40 pt-2"
  >
    <div
      class="flex items-center gap-2 text-xs"
      title={night.tickets.map(({ username }) => username).join(', ')}
    >
      <span class="flex -space-x-1.5">
        {#each night.tickets.slice(0, SHOWN) as { user_id, username, avatar_url } (user_id)}
          <img
            src={avatar_url ?? DEFAULT_AVATAR}
            alt={username}
            class="size-5 rounded-full ring-1 ring-black/40"
          />
        {/each}
      </span>
      {night.tickets.length}
      <span class="sr-only">coming</span>
    </div>
    {#if isHost}
      <span class="text-xs font-semibold">🎟️ You host it</span>
    {:else}
      <button
        onclick={() => onhold(night.id, !isHeld)}
        class="shrink-0 cursor-pointer rounded px-2.5 py-1.5 text-xs font-semibold {isHeld
          ? 'bg-amber-950/10 hover:bg-amber-950/20'
          : 'bg-amber-400 text-amber-950 hover:bg-amber-300'}"
      >
        {isHeld ? 'Give it back' : '🎟️ Take a ticket'}
      </button>
    {/if}
  </div>
  {@render children?.()}
</article>

<style>
  /* Bitten on both sides */
  .ticket {
    border-radius: 0.4rem;
    mask:
      radial-gradient(circle 0.55rem at 0 50%, #0000 98%, #000) left / 51% 100% no-repeat,
      radial-gradient(circle 0.55rem at 100% 50%, #0000 98%, #000) right / 51% 100% no-repeat;
  }
</style>
