<script lang="ts">
  import { currentNights, hasTicket, type MovieNight } from './movie-nights';
  import MovieTicket from './MovieTicket.svelte';

  type Props = {
    nights: MovieNight[];
    ownUserId: string | undefined;
    onhold: (id: number, isHeld: boolean) => void;
    /** To plan one, or change it */
    onmarquee: () => void;
  };
  const { nights, ownUserId, onhold, onmarquee }: Props = $props();

  let current = $derived(currentNights(nights, Date.now() / 1000));
  let groups = $derived([
    { name: 'Your tickets', nights: current.filter((night) => hasTicket(night, ownUserId)) },
    { name: 'Coming up', nights: current.filter((night) => !hasTicket(night, ownUserId)) }
  ]);
</script>

{#each groups as { name, nights } (name)}
  {#if nights.length > 0}
    <section class="flex flex-col gap-2">
      <h3 class="font-semibold">{name}</h3>
      {#each nights as night (night.id)}
        <MovieTicket {night} {ownUserId} {onhold} />
      {/each}
    </section>
  {/if}
{/each}
{#if current.length === 0}
  <p class="p-4 text-center text-gray-300">No movie night is planned. Pick the film.</p>
{/if}
<button
  onclick={onmarquee}
  class="cursor-pointer rounded-lg bg-white/10 px-3 py-2 font-semibold hover:bg-white/20"
>
  Plan a movie night
</button>
