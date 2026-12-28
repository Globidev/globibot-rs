<script lang="ts">
  import { untrack } from 'svelte';
  import { CAPSULES, RARITY_COLORS, type Capsule, type Collection } from './capsules';
  import type { Wallet } from './shop';
  import { CAPSULE_MS, type VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    wallet: Wallet | null;
    price: number;
    collection: Collection;
    hasBedroom: boolean;
    onclose: () => void;
  };
  const { visitors, wallet, price, collection, hasBedroom, onclose }: Props = $props();

  let chips = $derived(wallet?.chips ?? 0);
  // Until the plugin answers, for a second click not to pay twice
  let isAsking = $state(false);
  let askTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(askTimer));
  let isTurning = $derived(isAsking || visitors.isCapsuleComing);
  $effect(() => {
    if (visitors.isCapsuleComing) isAsking = false;
  });
  function turn() {
    isAsking = true;
    clearTimeout(askTimer);
    askTimer = setTimeout(() => (isAsking = false), 4000);
    visitors.shop({ do: 'draw_capsule' });
  }

  // Not the one from before we came to the machine
  const before = untrack(() => visitors.openedCapsule);
  let opened = $derived(visitors.openedCapsule === before ? null : visitors.openedCapsule);
  let ours = $state.raw<typeof opened>(null);
  $effect(() => {
    if (opened?.id === visitors.ownId) ours = opened;
  });
  let result = $derived(ours && !isTurning ? CAPSULES[ours.capsule] : undefined);
  let found = $derived(CAPSULES.filter((_, i) => collection[i] > 0).length);
</script>

{#snippet picture({ emoji, isGolden, isCrowned }: Capsule, isMissing: boolean)}
  <span class="relative inline-block" class:golden={isGolden} class:missing={isMissing}>
    {emoji}
    {#if isCrowned}<span class="absolute -top-[0.45em] left-[0.25em] text-[0.55em]">👑</span>{/if}
  </span>
{/snippet}

<section
  aria-label="Capsule machine"
  class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] flex max-h-[60dvh] flex-col rounded-lg bg-gray-900/95 text-sm shadow-2xl ring-1 ring-[#b8862f] sm:top-16 sm:right-3 sm:bottom-[calc(var(--bottom)+0.5rem)] sm:left-auto sm:max-h-none sm:w-80 xl:bottom-3"
>
  <header class="flex items-center justify-between gap-3 border-b border-gray-700 px-4 py-3">
    <h2 class="font-semibold">Capsules</h2>
    <span class="ml-auto text-amber-200 tabular-nums">🪙 {chips} chips</span>
    <button onclick={onclose} class="cursor-pointer text-xs text-gray-400 hover:text-white">
      Done
    </button>
  </header>
  <div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
    <div class="flex items-center gap-4">
      <svg
        viewBox="0 0 100 130"
        class="h-36 shrink-0"
        style:--capsule-ms="{CAPSULE_MS}ms"
        class:turning={visitors.isCapsuleComing}
        aria-hidden="true"
      >
        <rect x="14" y="4" width="72" height="8" rx="3" fill="#c3272b" />
        <rect x="18" y="12" width="64" height="50" rx="4" fill="#dbeafe" opacity="0.25" />
        {#each ['#f87171', '#60a5fa', '#facc15', '#4ade80', '#f472b6', '#a78bfa', '#fb923c'] as color, i (color)}
          {@const x = i < 4 ? 27 + i * 15.5 : 35 + (i - 4) * 15.5}
          <circle cx={x} cy={i < 4 ? 54 : 41} r="7.5" fill={color} />
        {/each}
        <rect x="14" y="62" width="72" height="62" rx="4" fill="#c3272b" />
        <circle cx="50" cy="80" r="13" fill="#f5f2ea" />
        <rect class="crank" x="39" y="77" width="22" height="6" rx="2" fill="#6b7280" />
        <rect x="35" y="100" width="30" height="20" rx="3" fill="#1f1416" />
        {#if visitors.isCapsuleComing}
          <g class="capsule">
            <path d="M42 110a8 8 0 0 1 16 0z" fill="#facc15" />
            <path d="M42 110a8 8 0 0 0 16 0z" fill="#f5f2ea" />
          </g>
        {/if}
      </svg>
      <div class="flex min-w-0 flex-1 flex-col items-center gap-2 text-center" aria-live="polite">
        {#if result && ours}
          <span class="text-5xl leading-tight">{@render picture(result, false)}</span>
          <span class="font-semibold">{result.name}</span>
          <span class="text-xs" style:color={RARITY_COLORS[result.rarity]}>
            {result.rarity}{ours.isNew ? ', new!' : ''}
          </span>
        {:else if isTurning}
          <span class="text-gray-300">What will it be…</span>
        {:else}
          <span class="text-gray-300">A surprise in each, for your bedroom's shelf.</span>
        {/if}
        <button
          onclick={turn}
          disabled={isTurning || chips < price}
          class="cursor-pointer rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 enabled:hover:bg-amber-300 disabled:cursor-default disabled:opacity-40"
        >
          Turn it, {price} chips
        </button>
        {#if chips < price}
          <span class="text-xs text-gray-400">Not enough chips: more free ones tomorrow.</span>
        {/if}
      </div>
    </div>
    {#if opened && opened.id !== visitors.ownId && CAPSULES[opened.capsule]}
      <p class="truncate text-xs text-gray-400">
        {opened.name} got: {CAPSULES[opened.capsule].name}
      </p>
    {/if}

    <div class="flex flex-col gap-2">
      <h3 class="flex justify-between text-gray-400">
        Your collection <span class="tabular-nums">{found} of {CAPSULES.length}</span>
      </h3>
      <ul class="grid grid-cols-4 gap-1.5">
        {#each CAPSULES as capsule, i (capsule.name)}
          {@const count = collection[i] ?? 0}
          <li
            title={count > 0 ? `${capsule.name}, ${capsule.rarity}` : `Missing, ${capsule.rarity}`}
            style:border-color={RARITY_COLORS[capsule.rarity]}
            class="relative grid place-items-center rounded border-b-2 bg-white/5 pt-2 pb-1.5 text-2xl"
          >
            {@render picture(capsule, count === 0)}
            <span class="sr-only">{count > 0 ? capsule.name : 'Missing'}</span>
            {#if count > 0}
              <span class="absolute right-1 bottom-0 text-xs text-gray-300">×{count}</span>
            {/if}
          </li>
        {/each}
      </ul>
      <p class="text-xs text-gray-400">
        {hasBedroom
          ? 'They stand in your bedroom, for whoever visits.'
          : 'Claim a bedroom upstairs to show them.'}
      </p>
    </div>
  </div>
</section>

<style>
  .golden {
    filter: sepia(1) saturate(4) hue-rotate(-8deg) brightness(1.1);
  }
  /* Only its shape */
  .missing {
    filter: brightness(0) invert(0.35);
  }
  .crank {
    transform-box: fill-box;
    transform-origin: center;
  }
  .turning .crank {
    animation: crank calc(var(--capsule-ms) * 0.4) ease-in-out;
  }
  .capsule {
    animation: drop var(--capsule-ms) linear both;
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes crank {
    to {
      transform: rotate(720deg);
    }
  }
  @keyframes drop {
    0%,
    40% {
      opacity: 0;
      transform: translateY(-14px);
    }
    48% {
      opacity: 1;
      transform: translateY(2px);
    }
    54% {
      transform: translateY(-3px);
    }
    60%,
    70% {
      transform: none;
    }
    75%,
    85%,
    95% {
      transform: rotate(-16deg);
    }
    80%,
    90% {
      transform: rotate(16deg);
    }
    100% {
      transform: scale(1.5);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .turning .crank,
    .capsule {
      animation: none;
    }
  }
</style>
