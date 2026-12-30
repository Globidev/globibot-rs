<script lang="ts">
  import { COOKS, DISHES, SAUCES, type Order } from './orders';

  type Props = {
    /** Whose food there is */
    cooks: typeof COOKS;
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
    cooks,
    queue,
    ownId,
    isTooFar = false,
    onorder,
    oncancel,
    ongiveback,
    onclose
  }: Props = $props();

  const NO_SAUCE = SAUCES.length - 1;
  let isAtCounter = $derived(cooks.length === 1);
  let picked = $state(0);
  let cook = $derived(cooks[picked]);
  // By index
  let dishes = $derived(
    DISHES.flatMap((dish, i) => (dish.cook === cook.cook ? [{ name: dish.name, i }] : []))
  );
  let dish = $state(0);
  let sauce = $state(0);
  let hasSauce = $derived(cook.cook === 'bossman');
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
  aria-label={isAtCounter ? "The bossman's menu" : 'Menu'}
  class="flex flex-col gap-2 text-xs {onclose
    ? 'absolute top-26 right-3 w-64 rounded-lg bg-black/80 p-3 md:top-16'
    : ''}"
>
  {#if before !== -1}
    <p class="text-sm font-semibold text-amber-200" role="status">
      You're number {queue[before].number}
    </p>
    <p class="text-gray-300">
      {before === 0 ? "It's on its way to you soon." : `${before} before you.`}
      Stay in the house, or it ends up in the bin.
    </p>
  {:else}
    {#if isAtCounter}
      <p class="text-sm font-semibold text-amber-200">What can I get you, boss?</p>
    {:else}
      <div class="grid grid-cols-3 gap-1">
        {#each cooks as { cook: id, food, emoji }, i (id)}
          <button
            type="button"
            aria-pressed={picked === i}
            onclick={() => {
              picked = i;
              dish = DISHES.findIndex(({ cook }) => cook === id);
            }}
            class="flex cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 {picked === i
              ? 'bg-amber-400 font-semibold text-amber-950'
              : 'bg-white/10 hover:bg-white/20'}"
          >
            <span class="text-xl leading-none" aria-hidden="true">{emoji}</span>
            {food}
          </button>
        {/each}
      </div>
      <p class="text-gray-300">{cook.name} brings it to you.</p>
    {/if}
    <div class={isAtCounter ? 'flex flex-col gap-1' : 'grid grid-cols-2 gap-1'}>
      {#each dishes as { name, i } (i)}
        {@render choice(name, dish === i, () => (dish = i))}
      {/each}
    </div>
    {#if hasSauce}
      <p class="text-gray-300">Sauce?</p>
      <div class="grid grid-cols-2 gap-1">
        {#each SAUCES as name, i (name)}
          {@render choice(name, sauce === i, () => (sauce = i))}
        {/each}
      </div>
    {/if}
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
        onclick={() => onorder(dish, hasSauce ? sauce : NO_SAUCE)}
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
