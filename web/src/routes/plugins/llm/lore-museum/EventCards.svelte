<script lang="ts">
  // The events of Discord, on their board up close and on the phone
  import { currentEvents, plainText, whenOf, type DiscordEvent } from './events';

  const { events }: { events: DiscordEvent[] } = $props();

  let now = $state(Date.now() / 1000);
  $effect(() => {
    const interval = setInterval(() => (now = Date.now() / 1000), 5000);
    return () => clearInterval(interval);
  });
  let current = $derived(currentEvents(events, now));
</script>

{#each current as event (event.id)}
  {@const when = whenOf(event, now)}
  {@const description = plainText(event.description)}
  <article class="flex flex-col overflow-hidden rounded-lg bg-[#2b2d4a] text-white">
    {#if event.picture}
      <img src={event.picture} alt="" class="aspect-5/2 w-full object-cover" />
    {/if}
    <div class="flex flex-col gap-2 p-3">
      <div class="flex items-center justify-between gap-3 text-xs">
        <span
          class="rounded-full px-2 py-0.5 font-bold {when === 'Now'
            ? 'bg-green-700'
            : 'bg-black/40'}">{when}</span
        >
        <span class="shrink-0 text-indigo-200">⭐ {event.interested} interested</span>
      </div>
      <h3 class="text-base leading-tight font-extrabold wrap-anywhere">{event.name}</h3>
      {#if event.place}
        <p class="text-xs wrap-anywhere text-indigo-200">{event.place}</p>
      {/if}
      {#if description}
        <p class="max-h-40 overflow-y-auto text-xs wrap-anywhere whitespace-pre-line">
          {description}
        </p>
      {/if}
      <!-- eslint-disable svelte/no-navigation-without-resolve -- not one of our pages -->
      <a
        href={event.url}
        target="_blank"
        rel="external noopener noreferrer"
        class="self-start rounded bg-[#5865f2] px-3 py-1.5 text-xs font-semibold hover:bg-[#4752c4]"
      >
        Open in Discord
      </a>
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    </div>
  </article>
{:else}
  <p class="p-4 text-center text-gray-300">No event is planned on Discord.</p>
{/each}
