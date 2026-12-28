<script lang="ts">
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { clipUrl, type ClipsNow } from './clips';
  import QueueList from './QueueList.svelte';
  import type { PageRect } from './tv';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    /** The TV it's for, and what's on it */
    tv: number;
    channel: string | null;
    clips: ClipsNow;
    /** Who decides what's on, null when we can */
    host: string | null;
    /** Null inside of another panel */
    rect: PageRect | null;
    /** The keyboard goes back to the house */
    onaction: () => void;
    onclose: () => void;
  };
  let { visitors, tv, channel, clips, host, rect, onaction, onclose }: Props = $props();

  let ownId = $derived(authStore.user?.user_id ?? '');
  const act = (action: () => void) => () => {
    action();
    onaction();
  };
  const vote = (clip: number) => act(() => visitors.voteClip(tv, clip))();
  const remove = (clip: number) => act(() => visitors.removeClip(tv, clip))();
</script>

<!-- To other websites -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->

<section
  aria-label="Clip queue"
  style:left={rect && `${rect.left}px`}
  style:top={rect && `${rect.top}px`}
  style:width={rect && `${rect.width}px`}
  style:max-height={rect && `${rect.height}px`}
  class="flex flex-col gap-2 rounded text-xs {rect
    ? 'absolute overflow-y-auto bg-[#18181b] p-2'
    : ''}"
>
  {#if rect}
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-sm font-semibold text-amber-200">Clip queue</h2>
      <button
        onclick={onclose}
        aria-label="Close the queue"
        class="grid size-6 cursor-pointer place-items-center rounded hover:bg-white/20"
      >
        <span class="icon-[mdi--close] size-4" aria-hidden="true"></span>
      </button>
    </div>
  {/if}

  {#if clips.playing}
    {@const { clip, skips } = clips.playing}
    <div class="flex items-center gap-2 rounded bg-violet-900/60 p-2">
      <div class="min-w-0 grow">
        <a
          href={clipUrl(clip)}
          target="_blank"
          rel="noopener noreferrer"
          title={clip.title}
          class="block truncate text-sm font-semibold hover:underline">{clip.title}</a
        >
        <span class="text-gray-300">Now · added by {clip.member.username}</span>
      </div>
      <button
        onclick={act(() => visitors.skipClip(tv, clip.id))}
        aria-pressed={skips.includes(ownId)}
        title="Goes on when half of you want it, or whoever added it"
        class="shrink-0 cursor-pointer rounded px-2 py-1.5 {skips.includes(ownId)
          ? 'bg-amber-400 text-amber-950'
          : 'bg-white/10 hover:bg-white/20'}"
      >
        Next{skips.length > 0 ? ` (${skips.length})` : ''}
      </button>
    </div>
  {/if}

  <QueueList queue={clips.queue} onvote={vote} onremove={remove}>
    {#snippet empty()}
      {clips.playing ? 'Nothing next.' : 'Nothing here yet.'} Paste the link of a YouTube video or a Twitch
      clip in the box {rect ? 'under the TV' : 'above'}.
    {/snippet}
  </QueueList>

  {#if host !== null}
    {#if !clips.is_on && clips.queue.length > 0}
      <p class="text-gray-300">They start when {host} wants.</p>
    {/if}
  {:else if clips.is_on}
    <button
      onclick={act(() => visitors.stopClips(tv))}
      class="cursor-pointer rounded bg-white/10 px-2 py-1.5 hover:bg-white/20"
    >
      {channel ? `Back to ${channel}` : 'Stop the clips'}
    </button>
  {:else if clips.queue.length > 0}
    <button
      onclick={act(() => visitors.playClips(tv))}
      class="cursor-pointer rounded bg-amber-400 px-2 py-1.5 font-semibold text-amber-950 hover:bg-amber-300"
    >
      Play the clips{channel ? ` instead of ${channel}` : ''}
    </button>
  {/if}
</section>
