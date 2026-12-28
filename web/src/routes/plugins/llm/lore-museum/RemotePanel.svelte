<script lang="ts">
  // Of the big remote next to the TV of the cinema: what the couches have under the TV, and how to
  // stream with OBS
  import type { Snippet } from 'svelte';
  import ClipQueue from './ClipQueue.svelte';
  import type { ScreenNow, VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    screen: ScreenNow | undefined;
    /** The buttons and the box under the TV */
    controls: Snippet;
    /** The keyboard goes back to the house */
    onaction: () => void;
    onclose: () => void;
  };
  const { visitors, screen, controls, onaction, onclose }: Props = $props();

  const server = `${location.origin}/plugin-api/llm/stream/whip`;
  // Never shown: it could be in a stream
  let key = $state<string | null>(null);
  let problem = $state('');
  // What was just copied
  let copied = $state<'server' | 'key' | null>(null);

  /** `method` is POST for another one than the one we have */
  async function getKey(method: 'GET' | 'POST') {
    problem = '';
    copied = null;
    try {
      const response = await fetch('/plugin-api/llm/stream/key', { method });
      if (!response.ok) throw new Error((await response.text()) || `Error ${response.status}`);
      key = (await response.json()).key;
    } catch (err) {
      problem = (err as Error).message;
    }
  }
  async function copy(what: 'server' | 'key', text: string) {
    await navigator.clipboard.writeText(text);
    copied = what;
  }
</script>

{#snippet copyButton(what: 'server' | 'key', text: string)}
  <button
    onclick={() => copy(what, text)}
    aria-label="Copy the {what}"
    class="shrink-0 cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
  >
    {copied === what ? 'Copied' : 'Copy'}
  </button>
{/snippet}

<section
  aria-label="Remote of the TV"
  class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] flex max-h-[45dvh] flex-col rounded-lg bg-gray-900/95 text-xs shadow-2xl ring-1 ring-[#b8862f] sm:top-16 sm:right-3 sm:bottom-auto sm:left-auto sm:max-h-[calc(100dvh-var(--bottom)-5rem)] sm:w-88 xl:max-h-[calc(100dvh-5rem)]"
>
  <header class="flex items-center justify-between border-b border-gray-700 px-4 py-3">
    <h2 class="text-sm font-semibold">Remote</h2>
    <button onclick={onclose} class="cursor-pointer text-gray-400 hover:text-white">Close</button>
  </header>
  <div class="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
    <p class="text-gray-300">
      {#if screen?.onTv}
        On now: <strong class="text-white">{screen.onTv.name}</strong>{screen.onTv.site === 'house'
          ? ', live'
          : ''}
      {:else}
        Nothing on
      {/if}
    </p>
    <div class="flex flex-wrap gap-2 *:h-9">{@render controls()}</div>

    {#if screen?.clips}
      <h3 class="text-sm font-semibold text-amber-200">Clips</h3>
      <ClipQueue
        {visitors}
        tv={0}
        channel={screen.tv?.channel ?? null}
        clips={screen.clips}
        host={null}
        rect={null}
        {onaction}
        {onclose}
      />
    {/if}

    {#if visitors.hasScreenSharing}
      <details class="rounded bg-white/5 p-3">
        <summary class="cursor-pointer text-sm font-semibold text-amber-200">
          Stream with OBS
        </summary>
        <p class="mt-2 text-gray-300">
          For games and better quality than sharing your screen. Everyone in the house sees it.
        </p>
        <ol class="mt-2 flex list-decimal flex-col gap-2 pl-4">
          <li>In OBS 30 or later, open Settings, then Stream, and pick the service <b>WHIP</b>.</li>
          <li>
            Paste the server:
            <span class="mt-1 flex items-center gap-2">
              <code class="min-w-0 grow truncate rounded bg-black/50 px-2 py-1" title={server}
                >{server}</code
              >
              {@render copyButton('server', server)}
            </span>
          </li>
          <li>
            Paste your key as the <b>Bearer Token</b>:
            <span class="mt-1 flex items-center gap-2">
              {#if key}
                <code class="min-w-0 grow truncate rounded bg-black/50 px-2 py-1">••••••••••••</code
                >
                {@render copyButton('key', key)}
                <button
                  onclick={() => getKey('POST')}
                  title="The one you have stops working"
                  class="shrink-0 cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
                >
                  New key
                </button>
              {:else}
                <button
                  onclick={() => getKey('GET')}
                  class="cursor-pointer rounded bg-amber-400 px-3 py-1 font-semibold text-amber-950 hover:bg-amber-300"
                >
                  Get my key
                </button>
              {/if}
            </span>
            {#if problem}
              <span role="alert" class="mt-1 block text-red-400">{problem}</span>
            {/if}
            <span class="mt-1 block text-gray-400">
              It's only yours: whoever has it streams under your name.
            </span>
          </li>
          <li>
            In Output, use H.264 at about 6000 kbps, with a keyframe every 1 or 2 seconds and no
            B-frames.
          </li>
          <li>
            Start streaming: the TV follows in a few seconds. When someone is live already, yours
            comes after theirs.
          </li>
        </ol>
      </details>
    {/if}
  </div>
</section>
