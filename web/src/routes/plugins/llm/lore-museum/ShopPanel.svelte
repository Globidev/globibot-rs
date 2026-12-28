<script lang="ts">
  import { pictureOfCase } from './phone-cases';
  import { FREE_CASES, GOODS, type Counter, type Good, type Wallet } from './shop';

  type Props = {
    counter: Counter;
    // By key. What has none isn't sold yet, or is free
    prices: Record<string, number>;
    wallet: Wallet | null;
    // What we see ourselves with, null for what we really wear
    tried: Good | null;
    // Shows us with it. Null for furniture
    mountPreview: ((canvas: HTMLCanvasElement) => void) | null;
    hasBedroom: boolean;
    // The one we have, by index in `PHONE_CASES`
    phoneCase: number;
    onbuy: (good: Good) => void;
    onwear: (good: Good) => void;
    onclose: () => void;
  };
  let {
    counter,
    prices,
    wallet,
    tried = $bindable(),
    mountPreview,
    hasBedroom,
    phoneCase,
    onbuy,
    onwear,
    onclose
  }: Props = $props();

  const TITLES: Partial<Record<Counter, string>> = {
    clothes: 'Clothes',
    accessories: 'Accessories',
    furniture: 'Furniture',
    phones: 'Phone cases'
  };
  let goods = $derived([
    ...(counter === 'phones' ? FREE_CASES : []),
    ...GOODS.filter((good) => good.counter === counter && prices[good.key] !== undefined).toSorted(
      (a, b) => prices[a.key] - prices[b.key]
    )
  ]);
  const caseOf = ({ unlocks }: Good) => ('outfit' in unlocks ? unlocks.option : 0);
  let chips = $derived(wallet?.chips ?? 0);
  let picked = $state.raw<Good | null>(null);
  // A second click buys it
  let isConfirming = $state(false);

  function pick(good: Good | null) {
    picked = good;
    isConfirming = false;
    if (mountPreview) tried = good;
  }
</script>

<section
  aria-label={TITLES[counter]}
  class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] flex max-h-[60dvh] flex-col rounded-lg bg-gray-900/95 text-sm shadow-2xl ring-1 ring-[#b8862f] sm:top-16 sm:right-3 sm:bottom-[calc(var(--bottom)+0.5rem)] sm:left-auto sm:max-h-none sm:w-80 xl:bottom-3"
>
  <header class="flex items-center justify-between gap-3 border-b border-gray-700 px-4 py-3">
    <h2 class="font-semibold">{TITLES[counter]}</h2>
    <span class="ml-auto text-amber-200 tabular-nums">🪙 {chips} chips</span>
    <button onclick={onclose} class="cursor-pointer text-xs text-gray-400 hover:text-white">
      Done
    </button>
  </header>
  {#if counter === 'phones'}
    {@const shown = picked ?? goods.find((good) => caseOf(good) === phoneCase) ?? goods[0]}
    <!-- In someone's hand it would be too small to see -->
    <img
      src={pictureOfCase(caseOf(shown))}
      alt="The back of a phone, in the case {shown.name}"
      class="mx-auto mt-4 h-48 shrink-0 rounded-xl shadow-lg ring-1 ring-white/20 max-sm:h-28"
    />
  {:else if mountPreview}
    <canvas
      {@attach mountPreview}
      aria-label="Your character, with what you try on"
      class="mx-auto shrink-0 max-sm:h-28! max-sm:w-auto!"
    ></canvas>
  {/if}
  <ul class="flex min-h-0 flex-col gap-1.5 overflow-y-auto p-4">
    {#each goods as good (good.key)}
      {@const price = prices[good.key]}
      {@const isFree = FREE_CASES.includes(good)}
      {@const isOwned = isFree || (wallet?.owned.includes(good.key) ?? false)}
      {@const isPicked = picked?.key === good.key}
      <li class="rounded {isPicked ? 'bg-white/10 ring-1 ring-amber-400' : 'bg-white/5'}">
        <button
          onclick={() => pick(isPicked ? null : good)}
          aria-expanded={isPicked}
          class="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-3 py-2 text-left hover:bg-white/10"
        >
          {#if counter === 'phones'}
            <img src={pictureOfCase(caseOf(good))} alt="" class="h-10 rounded" />
          {/if}
          <span class="mr-auto font-semibold">{good.name}</span>
          {#if isOwned}
            <span class="text-xs text-green-400">{isFree ? 'Free' : 'Yours'}</span>
          {:else}
            <span class="tabular-nums {chips < price ? 'text-gray-400' : 'text-amber-200'}">
              {price} chips
            </span>
          {/if}
        </button>
        {#if isPicked}
          <div class="flex flex-wrap items-center gap-2 px-3 pb-3 text-xs">
            {#if isOwned && counter === 'furniture'}
              <p>
                {hasBedroom
                  ? 'It waits in your bedroom: decorate it to choose where it goes.'
                  : "It's yours. Claim a bedroom upstairs to put it somewhere."}
              </p>
            {:else if isOwned}
              <button
                onclick={() => {
                  onwear(good);
                  pick(null);
                }}
                class="cursor-pointer rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 hover:bg-amber-300"
              >
                {counter === 'phones' ? 'Put it on your phone' : 'Wear it now'}
              </button>
              <span class="text-gray-400">
                {counter === 'phones'
                  ? 'All of yours are in your wardrobe, at any mirror.'
                  : 'Its colors are in your wardrobe, at any mirror.'}
              </span>
            {:else if chips < price}
              <p class="text-gray-300">
                {price - chips} chips short. There are free ones every day, the casino, and the bank.
              </p>
            {:else if isConfirming}
              <button
                onclick={() => {
                  onbuy(good);
                  isConfirming = false;
                }}
                class="cursor-pointer rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 hover:bg-amber-300"
              >
                Yes, for {price} chips
              </button>
              <button
                onclick={() => (isConfirming = false)}
                class="cursor-pointer rounded bg-white/10 px-3 py-2 hover:bg-white/20"
              >
                Not now
              </button>
              <span class="text-gray-400">You'd have {chips - price} left.</span>
            {:else}
              <button
                onclick={() => (isConfirming = true)}
                class="cursor-pointer rounded bg-white/10 px-3 py-2 font-semibold hover:bg-white/20"
              >
                Buy it
              </button>
              {#if mountPreview}
                <span class="text-gray-400">You're trying it on: only you see it.</span>
              {:else if !hasBedroom}
                <span class="text-gray-400">You need a bedroom to put it in.</span>
              {/if}
            {/if}
          </div>
        {/if}
      </li>
    {:else}
      <li class="text-gray-400">Nothing for sale yet.</li>
    {/each}
  </ul>
</section>
