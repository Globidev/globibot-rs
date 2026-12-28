<script lang="ts">
  import type { SecretsCard } from './secrets-card';

  type Props = {
    /** Null until it comes */
    card: SecretsCard | null;
  };
  const { card }: Props = $props();

  const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  let found = $derived(card?.secrets.filter(({ stamp }) => stamp).length ?? 0);
  /** Without saying what it is */
  let nextReward = $derived(card?.rewards.find((needed) => needed > found) ?? null);
  // By number, from 0. The one that's open
  let shown = $state(0);
  let secret = $derived(card?.secrets.at(shown));
</script>

{#if card}
  <div>
    <p class="font-semibold">
      {found} of {card.secrets.length} found
    </p>
    <p class="text-gray-400">
      {#if nextReward !== null}
        {nextReward - found} more, and something is yours.
      {:else}
        You know everything. Act normal.
      {/if}
    </p>
  </div>
  <ul class="grid grid-cols-5 gap-1.5" aria-label="Stamps">
    {#each card.secrets as { stamp }, i (i)}
      <li>
        <button
          onclick={() => (shown = i)}
          aria-pressed={shown === i}
          aria-label="Number {i + 1}, {stamp ? 'found' : 'not found yet'}"
          class="flex aspect-square w-full cursor-pointer items-center justify-center rounded-full border-2 font-bold aria-pressed:ring-2 aria-pressed:ring-white {stamp
            ? '-rotate-12 border-amber-400 bg-amber-400/15 text-amber-300'
            : 'border-dashed border-gray-600 text-gray-500 hover:border-gray-400'}"
        >
          {stamp ? i + 1 : '?'}
        </button>
      </li>
    {/each}
  </ul>
  {#if secret}
    <div class="flex flex-col gap-1.5 rounded-lg bg-white/5 p-3" aria-live="polite">
      <p class="font-semibold">Number {shown + 1}</p>
      <p class="text-gray-300 italic">{secret.riddle}</p>
      {#if secret.stamp}
        {@const { at, first, whose, fact } = secret.stamp}
        {#if fact}
          <blockquote class="border-l-2 border-amber-400 pl-2 break-words">
            {fact}
            {#if whose}<footer class="mt-1 text-gray-400">The lore of {whose}</footer>{/if}
          </blockquote>
        {/if}
        <p class="text-gray-400">
          Found on {DATE.format(at * 1000)}.
          {#if first}First found by {first}.{/if}
        </p>
      {/if}
      <p class="text-gray-400">
        {secret.found_by} of {card.explorers}
        {card.explorers === 1 ? 'person has' : 'people have'} this one.
      </p>
    </div>
  {/if}
{:else}
  <p role="status" class="p-4 text-center text-gray-300">Looking into it…</p>
{/if}
