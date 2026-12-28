<script lang="ts">
  import { PAID_BACK_PER_DAY, withFee, type MallAction, type Wallet } from './shop';

  type Props = {
    wallet: Wallet | null;
    // At once
    maxLoan: number;
    onask: (action: MallAction) => void;
    onclose: () => void;
  };
  const { wallet, maxLoan, onask, onclose }: Props = $props();

  const QUICK = [10, 50, 100, 250];
  let { chips, savings, owed } = $derived(wallet ?? { chips: 0, savings: 0, owed: 0 });
  // Empty fields are null
  let saved = $state<number | null>(50);
  let lent = $state<number | null>(100);
  const isWithin = (amount: number | null, most: number): amount is number =>
    amount !== null && Number.isInteger(amount) && amount > 0 && amount <= most;
</script>

{#snippet amounts(label: string, value: number | null, most: number, set: (v: number) => void)}
  <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
    {#each QUICK.filter((quick) => quick < most) as quick (quick)}
      <button
        onclick={() => set(quick)}
        aria-pressed={value === quick}
        class="cursor-pointer rounded px-2 py-1 tabular-nums {value === quick
          ? 'bg-amber-400 font-semibold text-amber-950'
          : 'bg-white/10 hover:bg-white/20'}"
      >
        {quick}
      </button>
    {/each}
    {#if most > 0}
      <button
        onclick={() => set(most)}
        aria-pressed={value === most}
        class="cursor-pointer rounded px-2 py-1 tabular-nums {value === most
          ? 'bg-amber-400 font-semibold text-amber-950'
          : 'bg-white/10 hover:bg-white/20'}"
      >
        Max, {most}
      </button>
    {/if}
  </div>
{/snippet}

{#snippet ask(name: string, action: MallAction, isPossible: boolean)}
  <button
    onclick={() => onask(action)}
    disabled={!isPossible}
    class="cursor-pointer rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 enabled:hover:bg-amber-300 disabled:cursor-default disabled:opacity-40"
  >
    {name}
  </button>
{/snippet}

<section
  aria-label="The bank"
  class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] flex max-h-[60dvh] flex-col rounded-lg bg-gray-900/95 text-sm shadow-2xl ring-1 ring-[#b8862f] sm:top-16 sm:right-3 sm:bottom-[calc(var(--bottom)+0.5rem)] sm:left-auto sm:max-h-none sm:w-80 xl:bottom-3"
>
  <header class="flex items-center justify-between border-b border-gray-700 px-4 py-3">
    <h2 class="font-semibold">Pigeon Bank</h2>
    <button onclick={onclose} class="cursor-pointer text-xs text-gray-400 hover:text-white">
      Done
    </button>
  </header>
  <div class="flex min-h-0 flex-col gap-5 overflow-y-auto p-4">
    <dl class="grid grid-cols-3 gap-2 text-center">
      {#each [['Chips', chips], ['Savings', savings], ['You owe', owed]] as [name, amount] (name)}
        <div class="flex flex-col-reverse rounded bg-white/5 py-2">
          <dt class="text-xs text-gray-400">{name}</dt>
          <dd class="text-lg font-semibold text-amber-200 tabular-nums">{amount}</dd>
        </div>
      {/each}
    </dl>

    <div class="flex flex-col gap-2">
      <h3 class="text-gray-400">Savings</h3>
      <input
        type="number"
        bind:value={saved}
        min="1"
        step="1"
        aria-label="How many chips to deposit or withdraw"
        class="rounded border border-gray-600 bg-black/60 px-3 py-2 outline-none focus:border-amber-400"
      />
      {@render amounts('Quick amounts', saved, Math.max(chips, savings), (v) => (saved = v))}
      <div class="flex gap-2">
        {@render ask('Deposit', { do: 'deposit', chips: saved ?? 0 }, isWithin(saved, chips))}
        {@render ask('Withdraw', { do: 'withdraw', chips: saved ?? 0 }, isWithin(saved, savings))}
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <h3 class="text-gray-400">{owed > 0 ? 'Your loan' : 'Borrow'}</h3>
      {#if wallet}
        {@const most = owed > 0 ? Math.min(owed, chips) : maxLoan}
        <input
          type="number"
          bind:value={lent}
          min="1"
          max={most}
          step="1"
          aria-label={owed > 0 ? 'How many chips to pay back' : 'How many chips to borrow'}
          class="rounded border border-gray-600 bg-black/60 px-3 py-2 outline-none focus:border-amber-400"
        />
        {@render amounts('Quick amounts', lent, most, (v) => (lent = v))}
        {#if owed > 0}
          <p class="text-xs text-gray-300">
            {PAID_BACK_PER_DAY} of your 100 free chips pay it back each day you come.
          </p>
          <div>
            {@render ask('Pay back', { do: 'repay', chips: lent ?? 0 }, isWithin(lent, most))}
          </div>
        {:else}
          <p class="text-xs text-gray-300">
            {#if isWithin(lent, maxLoan)}
              You'd get {lent} and owe {withFee(lent)}, fee included. Until it's paid back,
              {PAID_BACK_PER_DAY} of your 100 free chips go to the bank each day you come.
            {:else}
              Up to {maxLoan} chips.
            {/if}
          </p>
          <div>
            {@render ask('Borrow', { do: 'borrow', chips: lent ?? 0 }, isWithin(lent, maxLoan))}
          </div>
        {/if}
      {/if}
    </div>

    <label class="flex cursor-pointer items-start gap-2">
      <input
        type="checkbox"
        checked={wallet?.is_wanted ?? false}
        disabled={!wallet}
        onchange={(event) => onask({ do: 'show_wanted', is_shown: event.currentTarget.checked })}
        class="mt-0.5 accent-amber-400"
      />
      <span>
        Put me on the wanted poster
        <span class="block text-xs text-gray-400">
          Everyone at the mall sees who owes the most, and how much. Only who agrees.
        </span>
      </span>
    </label>

    <p class="border-t border-gray-700 pt-3 text-xs text-gray-400">
      Savings grow by 2 % a day, by 10 chips at most, and not while you owe something. A loan has a
      flat fee of 10 %, and there's one at a time.
    </p>
  </div>
</section>
