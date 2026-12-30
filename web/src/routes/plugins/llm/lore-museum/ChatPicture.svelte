<script lang="ts">
  // The pictures of a message from Discord. The plugin asks for the ones of older messages again, which
  // takes a moment
  import type { Snippet } from 'svelte';
  import type { ChatMessage } from './chat-log';

  type Props = { message: ChatMessage; line: Snippet<[ChatMessage]>; onclose: () => void };
  const { message, line, onclose }: Props = $props();

  let states = $state<Record<number, 'loaded' | 'failed'>>({});
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-label="Pictures of {message.member.username}"
  class="m-auto max-h-[calc(100dvh-1.5rem)] max-w-[min(72rem,calc(100vw-1.5rem))] rounded-lg bg-gray-900/95 text-sm text-white shadow-2xl ring-1 ring-[#b8862f] backdrop:bg-black/60"
>
  <div class="flex flex-col gap-3 p-3">
    <div class="flex items-start justify-between gap-6">
      <p class="min-w-0 break-words">{@render line(message)}</p>
      <button
        onclick={onclose}
        class="shrink-0 cursor-pointer text-xs text-gray-400 hover:text-white"
      >
        Close
      </button>
    </div>
    {#each { length: message.pictures ?? 0 }, index (index)}
      {#if states[index] !== 'loaded'}
        <p role="status" class="grid h-40 w-72 max-w-full place-items-center text-gray-300">
          {states[index] === 'failed' ? "Discord doesn't have it anymore" : 'Loading…'}
        </p>
      {/if}
      <img
        src="/plugin-api/llm/chat/picture?message={message.discordId}&index={index}"
        alt="Shared by {message.member.username}"
        onload={() => (states[index] = 'loaded')}
        onerror={() => (states[index] = 'failed')}
        class="mx-auto h-auto max-h-[80dvh] w-auto max-w-full rounded object-contain {states[
          index
        ] === 'loaded'
          ? ''
          : 'hidden'}"
      />
    {/each}
  </div>
</dialog>
