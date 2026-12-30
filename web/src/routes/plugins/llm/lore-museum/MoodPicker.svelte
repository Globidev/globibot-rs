<script lang="ts">
  // The lights of the lounge, for everyone: at its lava lamp and on the phone
  import { MOODS } from './mood';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  const { visitors, onaction }: Props = $props();
</script>

<div role="group" aria-label="Mood of the lounge" class="grid grid-cols-2 gap-1.5">
  {#each MOODS as { name, icon, colors }, i (name)}
    <button
      aria-pressed={visitors.mood === i}
      onclick={() => {
        visitors.setMood(i);
        onaction();
      }}
      style:background-image="linear-gradient(to right, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.5)),
      linear-gradient(to right, {colors[0]}, {colors[1]})"
      class="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-3 font-semibold text-white ring-white hover:brightness-125 aria-pressed:ring-2"
    >
      <span aria-hidden="true">{icon}</span>{name}
    </button>
  {/each}
</div>
<p class="text-gray-300">
  The lights around the couches, for everyone. They go back to usual once the house is empty.
</p>
