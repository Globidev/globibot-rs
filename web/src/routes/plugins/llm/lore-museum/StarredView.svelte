<script lang="ts">
  import { pictureUrl, type Board, type StarboardPost } from './starboard';

  type Props = { post: StarboardPost; board: Board; onclose: () => void };
  const { post, board, onclose }: Props = $props();

  const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
</script>

<!-- The only link is to Discord -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-label="{{ food: 'Food', slop: 'Slop', starboard: 'Starred message' }[
    board
  ]} of {post.author}"
  class="m-auto max-h-[calc(100dvh-1.5rem)] max-w-[min(56rem,calc(100vw-1.5rem))] rounded-lg bg-gray-900/95 text-sm text-white shadow-2xl ring-1 ring-[#b8862f] backdrop:bg-black/50"
>
  <div class="flex flex-col gap-3 p-4">
    <div class="flex items-center justify-between gap-6">
      <h2 class="font-serif text-xl font-semibold break-words text-amber-100">{post.author}</h2>
      <button onclick={onclose} class="cursor-pointer text-xs text-gray-400 hover:text-white">
        Close
      </button>
    </div>
    {#if post.reply_to}
      <p class="border-l-2 border-gray-600 pl-3 break-words text-gray-400">
        <span class="font-semibold">{post.reply_to.author}</span>
        {post.reply_to.text}
      </p>
    {/if}
    {#if post.text}
      <p
        class="break-words {board === 'food' ? 'whitespace-pre-line' : ''} {post.image
          ? ''
          : 'font-serif text-2xl'}"
      >
        {post.text}
      </p>
    {/if}
    {#if post.image}
      <img
        src={pictureUrl(post, false, board)}
        width={post.image.width}
        height={post.image.height}
        alt="Shared by {post.author}"
        class="mx-auto h-auto max-h-[65dvh] w-auto max-w-full rounded object-contain"
      />
    {/if}
    <p class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-gray-400">
      <span
        >{{ food: '👍', slop: '🔥', starboard: '⭐' }[board]}
        {post.stars} · {DATE.format(post.posted_at * 1000)}</span
      >
      <a
        href={post.link}
        target="_blank"
        rel="noreferrer"
        class="text-indigo-300 underline hover:text-indigo-200"
      >
        See it on Discord
      </a>
    </p>
  </div>
</dialog>
