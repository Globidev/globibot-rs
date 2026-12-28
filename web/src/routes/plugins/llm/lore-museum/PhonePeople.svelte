<script lang="ts">
  import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
  import { closestFirst, placeName, wayTo, type Rooms } from './minimap';
  import { DEFAULT_AVATAR } from './preview';
  import type { Destination, Position } from './scene';

  type Props = {
    /** We're the first */
    people: Position[];
    /** On the couches, from Discord */
    loungers: DiscordMember[];
    rooms: Rooms;
    ontravel: (to: Destination) => void;
    /** Writes to them in the chat */
    onmention: (username: string) => void;
  };
  const { people, loungers, rooms, ontravel, onmention }: Props = $props();

  let others = $derived(closestFirst(people[0], people.slice(1)));
</script>

{#snippet row(name: string, avatarUrl: string, place: string, way: Destination | null)}
  <li class="flex items-center gap-2 rounded-lg bg-white/5 p-2">
    <img src={avatarUrl} alt="" class="size-8 shrink-0 rounded-full" />
    <span class="min-w-0 grow">
      <span class="block truncate font-semibold">{name}</span>
      <span class="block text-gray-400">{place}</span>
    </span>
    <button
      onclick={() => onmention(name)}
      aria-label="Mention {name} in the chat"
      title="Mention in the chat"
      class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20"
    >
      <span class="icon-[mdi--at] size-4" aria-hidden="true"></span>
    </button>
    {#if way}
      <button
        onclick={() => ontravel(way)}
        aria-label="Go to {name}"
        class="shrink-0 cursor-pointer rounded-full bg-amber-400 px-2.5 py-1.5 font-semibold text-amber-950 hover:bg-amber-300"
      >
        Go to
      </button>
    {/if}
  </li>
{/snippet}

<ul class="flex flex-col gap-1.5">
  {#each others as person (person.id)}
    {@render row(person.username, person.avatarUrl, placeName(person, rooms), wayTo(person, rooms))}
  {/each}
  {#each loungers as { user_id, username, avatar_url } (user_id)}
    {@render row(username, avatar_url ?? DEFAULT_AVATAR, 'On the couches, from Discord', null)}
  {/each}
  {#if others.length + loungers.length === 0}
    <li class="p-4 text-center text-gray-300">Nobody else is here right now.</li>
  {/if}
</ul>
