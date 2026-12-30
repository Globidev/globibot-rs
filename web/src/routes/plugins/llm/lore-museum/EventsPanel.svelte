<script lang="ts">
  import EventCards from './EventCards.svelte';
  import type { DiscordEvent } from './events';

  type Props = { events: DiscordEvent[]; onclose: () => void };
  const { events, onclose }: Props = $props();
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="events-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-lg rounded-lg border-2 border-[#5865f2] bg-[#14152a] text-sm text-white shadow-2xl backdrop:bg-black/50"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-center justify-between gap-6">
      <h2 id="events-title" class="text-2xl font-extrabold">Discord events</h2>
      <button onclick={onclose} class="cursor-pointer text-xs hover:underline">Close</button>
    </div>
    <EventCards {events} />
  </div>
</dialog>
