<script lang="ts">
  // What there is to do in the house, and who did the most today: on the board of the kitchen, and
  // the Chores app of the phone
  import { CHIPS_PER_DAY, PAY, type Chores } from './chores';
  import type { Bedrooms } from './bedrooms';
  import type { Destination } from './scene';
  import { HOUSE_ZONES } from './house';

  type Props = {
    chores: Chores;
    bedrooms: Bedrooms;
    ownUserId: string | undefined;
    ontravel: (to: Destination) => void;
  };
  const { chores, bedrooms, ownUserId, ontravel }: Props = $props();

  const zone = (name: string): Destination => ({
    zone: HOUSE_ZONES.find((zone) => zone.name === name)!
  });
  let beds = $derived(chores.beds.filter((number) => bedrooms[number]));
  let earned = $derived(
    chores.helpers.find(({ member }) => member.user_id === ownUserId)?.chips ?? 0
  );
</script>

{#snippet row(icon: string, name: string, about: string, to: Destination | null)}
  <li class="flex items-center gap-2 rounded-lg bg-white/5 p-2">
    <span class="text-xl" aria-hidden="true">{icon}</span>
    <span class="min-w-0 flex-1">
      <span class="block truncate font-semibold">{name}</span>
      <span class="block text-xs text-gray-300">{about}</span>
    </span>
    {#if to}
      <button
        onclick={() => ontravel(to)}
        aria-label="Go there: {name}"
        class="cursor-pointer rounded bg-amber-700 px-2.5 py-1 text-xs font-semibold hover:bg-amber-600"
      >
        Go
      </button>
    {:else}
      <span class="px-2 text-green-400">✓</span>
    {/if}
  </li>
{/snippet}

<div class="flex flex-col gap-3 text-sm">
  <p class="text-gray-300">
    You earned <strong class="text-amber-300">{earned} of {CHIPS_PER_DAY} chips</strong> today
  </p>
  <ul class="flex flex-col gap-1.5">
    {@render row(
      '🍽️',
      chores.plates === 0
        ? 'The dishes are done'
        : `${chores.plates} dirty ${chores.plates === 1 ? 'plate' : 'plates'}`,
      `In the kitchen, ${PAY.plate} chips each`,
      chores.plates > 0 ? zone('Kitchen') : null
    )}
    {@render row(
      '🐦',
      chores.droppings.length === 0
        ? 'The terrace is clean'
        : `${chores.droppings.length}× what pigeons do`,
      `On the terrace, ${PAY.dropping} chips each`,
      chores.droppings.length > 0 ? zone('Terrace') : null
    )}
    {#each beds as number (number)}
      {@const { member } = bedrooms[number]}
      {@const isOwn = member.user_id === ownUserId}
      {@render row(
        '🛏️',
        isOwn ? 'Your own bed' : `${member.username}'s bed`,
        isOwn ? 'Nobody pays you for that one' : `Upstairs, ${PAY.bed} chips`,
        { bedroom: number }
      )}
    {:else}
      {@render row('🛏️', 'All the beds are made', `Upstairs, ${PAY.bed} chips each`, null)}
    {/each}
  </ul>
  <section class="flex flex-col gap-1">
    <h3 class="font-semibold">Today's help</h3>
    {#if chores.helpers.length === 0}
      <p class="text-gray-300">Nobody yet. The butler sighs.</p>
    {:else}
      <ol class="flex flex-col gap-1">
        {#each chores.helpers as { member, chips, done } (member.user_id)}
          <li class="flex justify-between gap-3">
            <span class="truncate">{member.username}</span>
            <span class="shrink-0 text-gray-300 tabular-nums">
              {done}
              {done === 1 ? 'chore' : 'chores'}, <span class="text-amber-300">{chips} chips</span>
            </span>
          </li>
        {/each}
      </ol>
    {/if}
  </section>
</div>
