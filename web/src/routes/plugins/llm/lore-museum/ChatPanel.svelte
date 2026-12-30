<!-- What was said in the house, to scroll through. It stays at the latest message, unless we went up -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fullTime, shortTime, whenOf, type ChatMessage } from './chat-log';

  type Props = {
    messages: ChatMessage[];
    line: Snippet<[ChatMessage]>;
    /** Whether it mentions us */
    isForUs: (message: ChatMessage) => boolean;
    /** The time of each, instead of only after some silence */
    hasTimes: boolean;
    class?: string;
  };
  const { messages, line, isForUs, hasTimes, class: size = '' }: Props = $props();

  let list = $state<HTMLElement>();
  let height = $state(0);
  let isAtEnd = $state(true);
  let lastSeen = $state<number>();
  let hasNew = $derived(!isAtEnd && messages.at(-1)?.id !== lastSeen);

  $effect(() => {
    // Also when it grows or shrinks
    void height;
    const last = messages.at(-1)?.id;
    if (!isAtEnd || !list) return;
    list.scrollTop = list.scrollHeight;
    lastSeen = last;
  });

  function onscroll() {
    if (list) isAtEnd = list.scrollTop + list.clientHeight > list.scrollHeight - 8;
  }

  export function scrollToEnd() {
    isAtEnd = true;
    if (list) list.scrollTop = list.scrollHeight;
  }
  /** With the keyboard: up is -1 */
  export function turnPage(direction: 1 | -1) {
    if (list) list.scrollTop += direction * list.clientHeight * 0.8;
  }
</script>

<div class="relative flex min-h-0 flex-col {size}">
  <!-- Not announced: that would be all of it when it comes. The new ones are, see `LoreMuseum` -->
  <ol
    bind:this={list}
    bind:clientHeight={height}
    {onscroll}
    role="log"
    aria-live="off"
    aria-label="Chat"
    class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-1.5 [scrollbar-color:#ffffff40_transparent] [scrollbar-width:thin]"
  >
    {#each messages as message, i (message.id)}
      {@const { day, time } = whenOf(message.at, messages[i - 1]?.at ?? null)}
      <li
        title={fullTime(message.at)}
        class="py-0.5 break-words [text-shadow:0_1px_2px_#000] {isForUs(message)
          ? '-mx-2.5 border-l-4 border-amber-400 bg-amber-400/20 pr-2.5 pl-1.5'
          : ''}"
      >
        {#if day}
          <span class="block py-1 text-center text-xs text-gray-300">{day}</span>
        {/if}
        {#if hasTimes}
          <span class="mr-1 text-xs text-gray-300 tabular-nums">{shortTime(message.at)}</span>
        {:else if time}
          <span class="float-right pt-0.5 pl-2 text-xs text-gray-300 tabular-nums">{time}</span>
        {/if}
        {@render line(message)}
      </li>
    {:else}
      <li class="text-gray-300">Nobody said anything lately</li>
    {/each}
  </ol>
  {#if !isAtEnd}
    <button
      onclick={scrollToEnd}
      class="absolute inset-x-0 bottom-1.5 mx-auto w-fit cursor-pointer rounded-full px-3 py-1 text-xs font-semibold shadow-lg {hasNew
        ? 'bg-amber-400 text-amber-950 hover:bg-amber-300'
        : 'bg-gray-800 hover:bg-gray-700'}"
    >
      {hasNew ? 'New messages' : 'Latest'} ↓
    </button>
  {/if}
</div>
