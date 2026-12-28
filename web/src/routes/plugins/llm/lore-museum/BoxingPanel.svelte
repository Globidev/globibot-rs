<script lang="ts">
  import type { BoxingNow } from './boxing';

  type Props = {
    boxing: BoxingNow;
    /** Ours */
    side: number;
    onbot: () => void;
    onleave: () => void;
    onbox: (isHeavy: boolean) => void;
    /** Like the key on a keyboard, for fingers */
    onhold: (code: string, isHeld: boolean) => void;
    onwin: () => void;
  };
  const { boxing, side, onbot, onleave, onbox, onhold, onwin }: Props = $props();

  let own = $derived(boxing.boxers[side]);
  let opponent = $derived(boxing.boxers[1 - side]);
  let left = $derived(Math.max(Math.ceil(boxing.left), 0));
  let isDown = $derived(boxing.phase === 'down' && own?.health === 0);
  let hasWon = $derived(boxing.phase === 'over' && boxing.winner === side);
  $effect(() => {
    if (hasWon) onwin();
  });

  // Red around the screen when we're hit
  let hits = $state(0);
  let health = 100;
  $effect(() => {
    const now = own?.health ?? 100;
    if (now < health) hits++;
    health = now;
  });

  const HOLDS = [
    { code: 'KeyW', label: 'Closer', icon: 'icon-[mdi--arrow-up]' },
    { code: 'KeyS', label: 'Back', icon: 'icon-[mdi--arrow-down]' },
    { code: 'Space', label: 'Guard', icon: 'icon-[mdi--shield]' },
    { code: 'KeyC', label: 'Duck', icon: 'icon-[mdi--chevron-double-down]' }
  ];
</script>

{#snippet bars(name: string, health: number, stamina: number, points: number, isRight: boolean)}
  <div class="flex min-w-0 flex-1 flex-col gap-1 {isRight ? 'items-end' : ''}">
    <p class="max-w-full truncate font-semibold">
      {name} <span class="font-normal text-gray-300 tabular-nums">{points}</span>
    </p>
    <div
      class="flex h-3 w-full overflow-hidden rounded bg-white/15 {isRight ? 'justify-end' : ''}"
      role="meter"
      aria-label="Health of {name}"
      aria-valuenow={Math.round(health)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        class="h-full {isRight === (side === 0) ? 'bg-blue-500' : 'bg-red-500'}"
        style:width="{health}%"
      ></div>
    </div>
    <div
      class="flex h-1.5 w-full overflow-hidden rounded bg-white/15 {isRight ? 'justify-end' : ''}"
      role="meter"
      aria-label="Breath of {name}"
      aria-valuenow={Math.round(stamina)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div class="h-full bg-amber-400" style:width="{stamina}%"></div>
    </div>
  </div>
{/snippet}

{#key hits}
  {#if hits > 0}
    <div class="hit pointer-events-none absolute inset-0" aria-hidden="true"></div>
  {/if}
{/key}

{#if own && boxing.phase !== 'waiting'}
  <div
    class="pointer-events-none absolute top-26 left-1/2 flex w-[min(36rem,94vw)] -translate-x-1/2 items-start gap-3 rounded-lg bg-black/70 p-3 text-xs md:top-16"
  >
    {@render bars(own.member.username, own.health, own.stamina, own.points, false)}
    <p class="shrink-0 text-center text-amber-200">
      <span class="block text-2xl leading-none font-black tabular-nums">
        {boxing.phase === 'fighting' ? left : '–'}
      </span>
      Round {boxing.round}/{boxing.rounds}
    </p>
    {#if opponent}
      {@render bars(
        opponent.member.username,
        opponent.health,
        opponent.stamina,
        opponent.points,
        true
      )}
    {/if}
  </div>
{/if}

<div
  role="status"
  class="pointer-events-none absolute inset-x-0 top-1/3 flex flex-col items-center gap-3 px-4 text-center drop-shadow-lg"
>
  {#if boxing.phase === 'ready' || boxing.phase === 'break'}
    <p class="text-7xl font-black text-amber-300">{left}</p>
    <p class="rounded bg-black/70 px-3 py-2 text-sm">
      A jab stops a heavy punch. A guard stops jabs. A heavy punch goes through a guard. Ducking
      makes it miss.
      <span class="mt-1 block pointer-coarse:hidden">
        <kbd>Click</kbd>/<kbd>J</kbd> jab · <kbd>Right click</kbd>/<kbd>K</kbd> heavy ·
        <kbd>Space</kbd> guard · <kbd>C</kbd> duck
      </span>
    </p>
  {:else if boxing.phase === 'down'}
    <p class="text-8xl font-black text-white">{10 - left}</p>
    {#if isDown}
      <p class="text-3xl font-black text-amber-300">
        GET UP! {own?.presses_left}
      </p>
      <p class="rounded bg-black/70 px-3 py-2 text-sm pointer-coarse:hidden">
        Press Space or click, again and again
      </p>
    {:else}
      <p class="text-2xl font-bold">{opponent?.member.username} is down!</p>
    {/if}
  {:else if boxing.phase === 'over'}
    <p class="text-6xl font-black {hasWon ? 'text-amber-300' : 'text-white'}">
      {boxing.winner === null ? 'A DRAW' : hasWon ? 'YOU WIN!' : 'YOU LOSE'}
    </p>
    <p class="text-xl font-semibold">
      {boxing.ending === 'knockout'
        ? 'By knockout'
        : boxing.ending === 'left'
          ? `${opponent?.member.username} left the ring`
          : `${own?.points} points to ${opponent?.points}`}
    </p>
  {/if}
</div>

<div
  class="absolute flex max-w-[94vw] flex-col items-center gap-2 rounded-lg bg-black/70 text-xs {boxing.phase ===
  'waiting'
    ? 'bottom-[calc(var(--bottom)+1.5rem)] left-1/2 -translate-x-1/2 p-3'
    : 'right-3 bottom-[calc(var(--bottom)+1.5rem)] p-1 pointer-coarse:right-1/2 pointer-coarse:translate-x-1/2 pointer-coarse:p-3'}"
>
  {#if boxing.phase === 'waiting'}
    <p class="font-semibold text-amber-200">Waiting for someone who dares…</p>
  {:else if boxing.phase !== 'over'}
    <div class="hidden flex-wrap justify-center gap-2 pointer-coarse:flex">
      {#each HOLDS as { code, label, icon } (code)}
        <button
          onpointerdown={() => onhold(code, true)}
          onpointerup={() => onhold(code, false)}
          onpointercancel={() => onhold(code, false)}
          onpointerleave={() => onhold(code, false)}
          class="flex touch-none items-center gap-1 rounded bg-white/15 px-3 py-3 select-none"
        >
          <span class="{icon} size-4" aria-hidden="true"></span>
          {label}
        </button>
      {/each}
      <button
        onpointerdown={() => onbox(false)}
        class="touch-none rounded bg-amber-400 px-4 py-3 font-semibold text-amber-950 select-none"
      >
        {isDown ? 'Get up!' : 'Jab'}
      </button>
      <button
        onpointerdown={() => onbox(true)}
        class="touch-none rounded bg-red-500 px-4 py-3 font-semibold select-none"
      >
        {isDown ? 'Get up!' : 'Heavy'}
      </button>
    </div>
  {/if}
  <div class="flex gap-2">
    {#if boxing.phase === 'waiting'}
      <button
        onclick={onbot}
        class="cursor-pointer rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 hover:bg-amber-300"
      >
        Fight Globibot instead
      </button>
    {/if}
    <button
      onclick={onleave}
      class="cursor-pointer rounded bg-white/15 px-3 py-2 hover:bg-white/25"
    >
      Leave the ring
    </button>
  </div>
</div>

<style>
  .hit {
    box-shadow: inset 0 0 9rem 2rem rgb(220 38 38 / 0.75);
    opacity: 0;
    animation: hit 0.45s ease-out;
  }
  @keyframes hit {
    from {
      opacity: 1;
    }
  }
</style>
