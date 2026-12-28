<script lang="ts">
  import { DISHES, SAUCES, type Order } from './orders';

  type Props = {
    queue: Order[];
    ownId: number | null;
    /** He doesn't bring it to where we are */
    isTooFar?: boolean;
    onorder: (dish: number, sauce: number) => void;
    oncancel: () => void;
    /** Null without one */
    ongiveback: (() => void) | null;
    /** Null on the phone, which it fills */
    onclose: (() => void) | null;
  };
  const {
    queue,
    ownId,
    isTooFar = false,
    onorder,
    oncancel,
    ongiveback,
    onclose
  }: Props = $props();

  let dish = $state(0);
  let sauce = $state(0);
  // How many he makes before ours, -1 when we didn't order
  let before = $derived(queue.findIndex(({ customer }) => customer === ownId));
</script>

{#snippet choice(name: string, isPicked: boolean, onclick: () => void)}
  <button
    type="button"
    {onclick}
    aria-pressed={isPicked}
    class="cursor-pointer rounded px-2 py-1.5 text-left {isPicked
      ? 'bg-amber-400 font-semibold text-amber-950'
      : 'bg-white/10 hover:bg-white/20'}"
  >
    {name}
  </button>
{/snippet}

<section
  aria-label="The bossman's menu"
  class="flex flex-col gap-2 text-xs {onclose
    ? 'absolute top-26 right-3 w-64 rounded-lg bg-black/80 p-3 md:top-16'
    : ''}"
>
  {#if before !== -1}
    <p class="text-sm font-semibold text-amber-200" role="status">
      You're number {queue[before].number}
    </p>
    <p class="text-gray-300">
      {before === 0 ? "He's on it. He'll bring it to you." : `${before} before you, boss.`}
      Stay in the house, or it ends up in the bin.
    </p>
  {:else}
    <p class="text-sm font-semibold text-amber-200">What can I get you, boss?</p>
    <div class="flex flex-col gap-1">
      {#each DISHES as { name }, i (name)}
        {@render choice(name, dish === i, () => (dish = i))}
      {/each}
    </div>
    <p class="text-gray-300">Sauce?</p>
    <div class="grid grid-cols-2 gap-1">
      {#each SAUCES as name, i (name)}
        {@render choice(name, sauce === i, () => (sauce = i))}
      {/each}
    </div>
  {/if}
  <div class="mt-1 flex gap-2">
    {#if before !== -1}
      <button
        type="button"
        onclick={oncancel}
        class="flex-1 cursor-pointer rounded bg-white/10 px-2 py-2 hover:bg-white/20"
      >
        Cancel it
      </button>
    {:else}
      <button
        type="button"
        onclick={() => onorder(dish, sauce)}
        disabled={isTooFar}
        class="flex-1 cursor-pointer rounded bg-red-600 px-2 py-2 font-semibold enabled:hover:bg-red-500 disabled:cursor-default disabled:opacity-40"
      >
        Order
      </button>
      {#if ongiveback}
        <button
          type="button"
          onclick={ongiveback}
          class="cursor-pointer rounded bg-white/10 px-2 py-2 hover:bg-white/20"
        >
          Give it back
        </button>
      {/if}
    {/if}
    {#if onclose}
      <button
        type="button"
        onclick={onclose}
        class="cursor-pointer rounded bg-white/10 px-3 py-2 hover:bg-white/20"
      >
        Close
      </button>
    {/if}
  </div>
</section>
