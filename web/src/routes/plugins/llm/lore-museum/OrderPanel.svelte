<script lang="ts">
  import { DISHES, SAUCES, type Order } from './orders';

  type Props = {
    queue: Order[];
    ownId: number | null;
    hasDoner: boolean;
    onorder: (dish: number, sauce: number) => void;
    oncancel: () => void;
    ongiveback: () => void;
    onclose: () => void;
  };
  const { queue, ownId, hasDoner, onorder, oncancel, ongiveback, onclose }: Props = $props();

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
  class="absolute top-26 right-3 flex w-64 flex-col gap-2 rounded-lg bg-black/80 p-3 text-xs md:top-16"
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
        class="flex-1 cursor-pointer rounded bg-red-600 px-2 py-2 font-semibold hover:bg-red-500"
      >
        Order
      </button>
      {#if hasDoner}
        <button
          type="button"
          onclick={ongiveback}
          class="cursor-pointer rounded bg-white/10 px-2 py-2 hover:bg-white/20"
        >
          Give it back
        </button>
      {/if}
    {/if}
    <button
      type="button"
      onclick={onclose}
      class="cursor-pointer rounded bg-white/10 px-3 py-2 hover:bg-white/20"
    >
      Close
    </button>
  </div>
</section>
