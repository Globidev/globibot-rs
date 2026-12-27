<script lang="ts">
  import { pictureUrl, type StarboardPost } from './starboard';

  type Props = {
    posts: StarboardPost[];
    picked: string | null;
    onpick: (id: string) => void;
  };
  const { posts, picked, onpick }: Props = $props();
</script>

<div class="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto rounded bg-black/40 p-1.5">
  {#each posts as post (post.id)}
    <button
      onclick={() => onpick(post.id)}
      title={[post.author, post.text].filter(Boolean).join(': ')}
      aria-label={[`Post of ${post.author}`, post.text].filter(Boolean).join(': ')}
      aria-pressed={picked === post.id}
      class="h-16 cursor-pointer overflow-hidden rounded bg-[#f3ead7] text-[#2b2118] hover:brightness-110 {picked ===
      post.id
        ? 'ring-2 ring-amber-400'
        : ''}"
    >
      {#if post.image}
        <img
          src={pictureUrl(post, true)}
          alt=""
          loading="lazy"
          class="size-full bg-gray-800 object-cover"
        />
      {:else}
        <span class="line-clamp-3 p-1 font-serif text-xs break-words">{post.text}</span>
      {/if}
    </button>
  {:else}
    <p class="col-span-3 p-2 text-xs text-gray-400">Nothing from the starboard yet.</p>
  {/each}
</div>
