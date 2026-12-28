<script lang="ts">
  // Only to look at it: everything else is done at the bank, in the mall
  import type { Wallet } from './shop';

  type Props = {
    /** Null until it comes */
    wallet: Wallet | null;
    /** Older plugins have no mall, and no wallets */
    hasMall: boolean;
    /** How many different ones we have */
    capsuleCount: number;
    onbank: () => void;
  };
  const { wallet, hasMall, capsuleCount, onbank }: Props = $props();
</script>

{#if wallet}
  <div class="rounded-xl bg-linear-to-br from-amber-300 to-amber-600 p-4 text-amber-950">
    <p class="font-semibold">Your chips</p>
    <p class="text-3xl font-bold tabular-nums">{wallet.chips}</p>
  </div>
  <dl class="flex flex-col gap-1.5">
    {#each [['Savings', wallet.savings], ['You owe the bank', wallet.owed], ['Bought at the mall', wallet.owned.length], ['Kinds of capsules', capsuleCount]] as [name, amount] (name)}
      <div class="flex justify-between rounded-lg bg-white/5 px-3 py-2">
        <dt class="text-gray-300">{name}</dt>
        <dd class="font-semibold tabular-nums">{amount}</dd>
      </div>
    {/each}
  </dl>
{:else}
  <p role="status" class="p-4 text-center text-gray-300">
    {hasMall ? 'Asking the bank…' : "The bank doesn't answer. Try again later."}
  </p>
{/if}
{#if hasMall}
  <p class="text-gray-400">
    Only you see this. To save, borrow or pay back, go to the bank: it's at the mall.
  </p>
  <button
    onclick={onbank}
    class="cursor-pointer rounded-lg bg-white/10 px-3 py-2 font-semibold hover:bg-white/20"
  >
    Go to the bank
  </button>
{/if}
