<script lang="ts">
  // What's next on the TV, or on the jukebox: people vote
  import type { Snippet } from 'svelte';
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { clipUrl, type Clip } from './clips';

  type Props = {
    queue: Clip[];
    onvote: (clip: Clip['id']) => void;
    onremove: (clip: Clip['id']) => void;
    /** Instead of the list, when there's nothing */
    empty: Snippet;
  };
  const { queue, onvote, onremove, empty }: Props = $props();

  let ownId = $derived(authStore.user?.user_id ?? '');
</script>

<!-- To other websites -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->

<ol class="flex flex-col gap-1">
  {#each queue as { id, title, member, votes, site, video } (id)}
    {@const isVoted = votes.includes(ownId)}
    <li class="flex items-center gap-2 rounded bg-white/5 p-1.5">
      <button
        onclick={() => onvote(id)}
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
          onclick={() => onremove(id)}
          aria-label="Remove {title}"
          class="grid size-7 shrink-0 cursor-pointer place-items-center rounded hover:bg-white/20"
        >
          <span class="icon-[mdi--close] size-4" aria-hidden="true"></span>
        </button>
      {/if}
    </li>
  {:else}
    <li class="text-gray-300">{@render empty()}</li>
  {/each}
</ol>
