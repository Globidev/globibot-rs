<script lang="ts">
  import { floorAt } from './floors';
  import { COOKS, DISHES, dishOf, orderedBy, presentFor, SAUCES, type Order } from './orders';
  import type { Position } from './scene';

  type Props = {
    /** Whose food there is */
    cooks: typeof COOKS;
    queue: Order[];
    ownId: number | null;
    /** He doesn't bring it to where we are */
    isTooFar?: boolean;
    /** Who we can order for too. Only on the phone */
    others?: Position[];
    /** `to` is a visitor, null for ourselves */
    onorder: (dish: number, sauce: number, to: number | null) => void;
    oncancel: (number: number) => void;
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
    others = [],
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
  // Of ours, null when we didn't order
  let ordered = $derived(orderedBy(queue, ownId) ?? null);
  // How many are made before it
  let before = $derived(ordered ? queue.indexOf(ordered) : -1);
  let present = $derived(presentFor(queue, ownId));
  let recipientId = $state<number | null>(null);
  // Null for ourselves, also once they left
  let recipient = $derived(others.find(({ id }) => id === recipientId) ?? null);
  /** Why nothing can be brought to them. Null when it can */
  const whyNot = (person: Position) =>
    floorAt(person) !== 'house'
      ? 'On another floor'
      : presentFor(queue, person.id)
        ? 'Has one coming'
        : null;
  let canOrder = $derived(recipient ? whyNot(recipient) === null : !isTooFar);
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
  {#if present}
    <div class="flex items-center gap-2 rounded-lg bg-amber-950/80 p-2">
      <p class="grow" role="status">
        {present.from?.username} sends you: {dishOf(present).name}
      </p>
      <button
        type="button"
        onclick={() => oncancel(present.number)}
        class="shrink-0 cursor-pointer rounded bg-white/10 px-2 py-1.5 hover:bg-white/20"
      >
        No, thanks
      </button>
    </div>
  {/if}
  {#if ordered}
    <p class="text-sm font-semibold text-amber-200" role="status">
      {#if ordered.from}
        Number {ordered.number}, for {ordered.member.username}
      {:else}
        You're number {ordered.number}
      {/if}
    </p>
    <p class="text-gray-300">
      {#if ordered.from}
        {before === 0 ? "It's on its way soon." : `${before} before it.`}
        They hear who sent it.
      {:else}
        {before === 0 ? "It's on its way to you soon." : `${before} before you.`}
        Stay in the house, or it ends up in the bin.
      {/if}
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
      {#if others.length > 0}
        <p class="text-gray-300">For whom?</p>
        <div class="-m-0.5 grid max-h-32 shrink-0 grid-cols-2 gap-1 overflow-y-auto p-0.5">
          {@render choice('Me', recipient === null, () => (recipientId = null))}
          {#each others as person (person.id)}
            {@const problem = whyNot(person)}
            <button
              type="button"
              disabled={problem !== null}
              aria-pressed={recipient === person}
              onclick={() => (recipientId = person.id)}
              class="flex min-w-0 items-center gap-1.5 rounded px-2 py-1 text-left enabled:cursor-pointer disabled:opacity-50 {recipient ===
              person
                ? 'bg-amber-400 font-semibold text-amber-950'
                : 'bg-white/10 enabled:hover:bg-white/20'}"
            >
              <img src={person.avatarUrl} alt="" class="size-5 shrink-0 rounded-full" />
              <span class="min-w-0">
                <span class="block truncate">{person.username}</span>
                {#if problem}<span class="block text-[0.65rem]">{problem}</span>{/if}
              </span>
            </button>
          {/each}
        </div>
      {/if}
      <p class="text-gray-300">
        {cook.name} brings it to {recipient
          ? `${recipient.username}, and says it's from you`
          : 'you'}.
      </p>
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
    {#if ordered}
      <button
        type="button"
        onclick={() => oncancel(ordered.number)}
        class="flex-1 cursor-pointer rounded bg-white/10 px-2 py-2 hover:bg-white/20"
      >
        Cancel it
      </button>
    {:else}
      <button
        type="button"
        onclick={() => onorder(dish, hasSauce ? sauce : NO_SAUCE, recipient?.id ?? null)}
        disabled={!canOrder}
        class="min-w-0 flex-1 cursor-pointer truncate rounded bg-red-600 px-2 py-2 font-semibold enabled:hover:bg-red-500 disabled:cursor-default disabled:opacity-40"
      >
        {recipient ? `Order for ${recipient.username}` : 'Order'}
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
