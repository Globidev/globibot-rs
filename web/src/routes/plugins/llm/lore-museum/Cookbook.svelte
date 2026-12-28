<script lang="ts">
  import { NO_RECIPE, type FoodPost } from './food';
  import { pictureUrl } from './starboard';

  type Props = {
    posts: FoodPost[];
    /** The post it opens at, else at the first one */
    startAt: string | null;
    /** The one it lies open at on the table, for everyone. Undefined when it can't be changed */
    left: string | null | undefined;
    onleave: (id: string) => void;
    onclose: () => void;
  };
  const { posts, startAt, left, onleave, onclose }: Props = $props();

  const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

  // svelte-ignore state_referenced_locally
  let shownId = $state(startAt);
  // Not kept as a number: newer posts can come before it
  let page = $derived(
    Math.max(
      0,
      posts.findIndex(({ id }) => id === shownId)
    )
  );
  let post = $derived(posts.at(page));

  function turn(by: number) {
    shownId = posts[page + by]?.id ?? shownId;
  }

  /** Any page but this one */
  function turnToAny() {
    const by = 1 + Math.floor(Math.random() * (posts.length - 1));
    shownId = posts[(page + by) % posts.length].id;
  }
</script>

{#snippet bookButton(label: string, onclick: () => void, isDisabled: boolean)}
  <button
    {onclick}
    disabled={isDisabled}
    class="cursor-pointer rounded border border-[#8a5f3c] px-3 py-1 font-semibold hover:bg-[#e6d5b4] disabled:cursor-not-allowed disabled:opacity-40"
  >
    {label}
  </button>
{/snippet}

<!-- The only link is to Discord -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  onkeydown={(event) => {
    if (event.key === 'ArrowLeft') turn(-1);
    else if (event.key === 'ArrowRight') turn(1);
  }}
  aria-labelledby="cookbook-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-5xl rounded-lg border-8 border-[#7f1d1d] bg-[#f3ead7] text-sm text-[#2b2118] shadow-2xl backdrop:bg-black/50"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-center justify-between gap-6">
      <h2 id="cookbook-title" class="font-serif text-2xl font-semibold">
        The Movie Night Cookbook
      </h2>
      <button onclick={onclose} class="cursor-pointer text-xs text-[#6b5a45] hover:text-black">
        Close
      </button>
    </div>
    {#if post}
      <div class="grid gap-4 sm:h-[62dvh] sm:grid-cols-[3fr_2fr] sm:gap-8">
        <!-- Not the previous picture while the next one loads -->
        {#key post.id}
          <img
            src={pictureUrl(post, false, 'food')}
            width={post.image.width}
            height={post.image.height}
            alt="Food shared by {post.author}"
            class="m-auto h-auto max-h-[45dvh] w-auto max-w-full rounded object-contain shadow-md sm:max-h-[62dvh]"
          />
        {/key}
        <div class="flex min-h-0 flex-col gap-3 sm:border-l sm:border-[#cdb98f] sm:pl-8">
          <div>
            <p class="font-serif text-xl font-semibold break-words">{post.author}</p>
            <p class="text-xs text-[#6b5a45]">
              {DATE.format(post.posted_at * 1000)}{post.stars > 0
                ? ` · ${post.stars} ${post.stars === 1 ? 'reaction' : 'reactions'}`
                : ''}
            </p>
          </div>
          <p class="min-h-0 overflow-y-auto font-serif text-lg break-words whitespace-pre-line">
            {post.text || NO_RECIPE}
          </p>
          <a
            href={post.link}
            target="_blank"
            rel="noreferrer"
            class="text-xs text-[#7f1d1d] underline hover:text-black"
          >
            See it on Discord
          </a>
        </div>
      </div>
      <div class="flex items-center justify-between gap-4">
        {@render bookButton('← Newer', () => turn(-1), page === 0)}
        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <span aria-live="polite">Page {page + 1} of {posts.length}</span>
          {@render bookButton('🎲 Random', turnToAny, posts.length < 2)}
          {#if left !== undefined}
            {@render bookButton(
              left === post.id ? '📖 Open here for everyone' : '📖 Leave it open here',
              () => onleave(post.id),
              left === post.id
            )}
          {/if}
        </div>
        {@render bookButton('Older →', () => turn(1), page === posts.length - 1)}
      </div>
    {:else}
      <p class="py-16 text-center font-serif text-lg">
        Nothing in it yet. Pictures from the food channel of Discord go here.
      </p>
    {/if}
  </div>
</dialog>
