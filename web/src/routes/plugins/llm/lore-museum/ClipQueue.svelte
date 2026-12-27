<script lang="ts">
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { clipUrl, type ClipsNow } from './clips';
  import type { PageRect } from './tv';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    visitors: VisitorConnection;
    clips: ClipsNow;
    rect: PageRect;
    /** The keyboard goes back to the house */
    onaction: () => void;
    onclose: () => void;
  };
  let { visitors, clips, rect, onaction, onclose }: Props = $props();

  let ownId = $derived(authStore.user?.user_id ?? '');
  const act = (action: () => void) => () => {
    action();
    onaction();
  };
</script>

<!-- To other websites -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->

<section
  aria-label="Clip queue"
  style:left="{rect.left}px"
  style:top="{rect.top}px"
  style:width="{rect.width}px"
  style:max-height="{rect.height}px"
  class="absolute flex flex-col gap-2 overflow-y-auto rounded bg-[#18181b] p-2 text-xs"
>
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
        onclick={act(() => visitors.skipClip(clip.id))}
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

  <ol class="flex flex-col gap-1">
    {#each clips.queue as { id, title, member, votes, site, video } (id)}
      {@const isVoted = votes.includes(ownId)}
      <li class="flex items-center gap-2 rounded bg-white/5 p-1.5">
        <button
          onclick={act(() => visitors.voteClip(id))}
          aria-pressed={isVoted}
          aria-label="Vote for {title}: {votes.length} so far"
          class="flex w-10 shrink-0 cursor-pointer flex-col items-center rounded py-0.5 font-semibold {isVoted
            ? 'bg-amber-400 text-amber-950'
            : 'bg-white/10 hover:bg-white/20'}"
        >
          <span class="icon-[mdi--chevron-up] size-4" aria-hidden="true"></span>
          {votes.length}
        </button>
        <div class="min-w-0 grow">
          <a
            href={clipUrl({ site, video })}
            target="_blank"
            rel="noopener noreferrer"
            {title}
            class="block truncate hover:underline">{title}</a
          >
          <span class="text-gray-400">{member.username}</span>
        </div>
        {#if member.user_id === ownId}
          <button
            onclick={act(() => visitors.removeClip(id))}
            aria-label="Remove {title}"
            class="grid size-7 shrink-0 cursor-pointer place-items-center rounded hover:bg-white/20"
          >
            <span class="icon-[mdi--close] size-4" aria-hidden="true"></span>
          </button>
        {/if}
      </li>
    {:else}
      <li class="text-gray-300">
        {clips.playing ? 'Nothing next.' : 'Nothing here yet.'} Paste the link of a YouTube video or a
        Twitch clip in the box under the TV.
      </li>
    {/each}
  </ol>

  {#if clips.is_on}
    <button
      onclick={act(visitors.stopClips)}
      class="cursor-pointer rounded bg-white/10 px-2 py-1.5 hover:bg-white/20"
    >
      {visitors.tv ? `Back to ${visitors.tv.channel}` : 'Stop the clips'}
    </button>
  {:else if clips.queue.length > 0}
    <button
      onclick={act(visitors.playClips)}
      class="cursor-pointer rounded bg-amber-400 px-2 py-1.5 font-semibold text-amber-950 hover:bg-amber-300"
    >
      Play the clips{visitors.tv ? ` instead of ${visitors.tv.channel}` : ''}
    </button>
  {/if}
</section>
