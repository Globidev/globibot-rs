<script lang="ts">
  import { untrack } from 'svelte';
  import {
    CHOICES,
    choiceOf,
    isFromStarboard,
    MAX_BEDROOM_NAME_CHARS,
    POSTER_KEYS,
    type Bedroom,
    type Option
  } from './bedrooms';
  import { pictureUrl, type StarboardPost } from './starboard';

  type Props = {
    bedroom: Bedroom;
    // The latest first
    starboard: StarboardPost[];
    // Right away: everyone sees it change
    ondecorate: (name: string, choices: number[], pictures: (string | null)[]) => void;
    ongiveup: () => void;
    onclose: () => void;
  };
  const { bedroom, starboard, ondecorate, ongiveup, onclose }: Props = $props();

  // Ours from now on: what comes back from the server is always a bit late
  let name = $state(untrack(() => bedroom.name));
  let choices = $state(untrack(() => CHOICES.map(({ key }) => choiceOf(bedroom, key))));
  let pictures = $state(untrack(() => POSTER_KEYS.map((_, i) => bedroom.pictures?.[i] ?? null)));
  let isGivingUp = $state(false);

  const decorate = () => ondecorate(name, [...choices], [...pictures]);
</script>

{#snippet starboardPicker(wall: number)}
  <div class="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto rounded bg-black/40 p-1.5">
    {#each starboard as post (post.id)}
      <button
        onclick={() => {
          pictures[wall] = post.id;
          decorate();
        }}
        title={[post.author, post.text].filter(Boolean).join(': ')}
        aria-label={[`Post of ${post.author}`, post.text].filter(Boolean).join(': ')}
        aria-pressed={pictures[wall] === post.id}
        class="h-16 cursor-pointer overflow-hidden rounded bg-[#f3ead7] text-[#2b2118] hover:brightness-110 {pictures[
          wall
        ] === post.id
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
{/snippet}

<section
  aria-label="Decorate your room"
  class="absolute inset-x-3 bottom-16 flex max-h-[45dvh] flex-col rounded-lg bg-gray-900/95 text-sm shadow-2xl ring-1 ring-gray-700 sm:top-16 sm:right-3 sm:bottom-3 sm:left-auto sm:max-h-none sm:w-80"
>
  <header class="flex items-center justify-between border-b border-gray-700 px-4 py-3">
    <h2 class="font-semibold">Your room</h2>
    <button onclick={onclose} class="cursor-pointer text-xs text-gray-400 hover:text-white">
      Done
    </button>
  </header>
  <div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
    <label class="flex flex-col gap-1.5">
      <span class="text-gray-400">Neon sign above the bed</span>
      <input
        bind:value={name}
        oninput={decorate}
        maxlength={MAX_BEDROOM_NAME_CHARS}
        placeholder="Anything short"
        autocomplete="off"
        class="rounded border border-gray-600 bg-black/60 px-3 py-2 outline-none focus:border-amber-400"
      />
    </label>
    {#each CHOICES as { key, name: title, options }, i (key)}
      <div class="flex flex-col gap-1.5" role="group" aria-label={title}>
        <span class="flex justify-between gap-2">
          <span class="text-gray-400">{title}</span>
          <span class="truncate text-xs">{options[choices[i]].name}</span>
        </span>
        <div class="flex flex-wrap gap-1.5">
          {#each options as Option[] as option, index (option.name)}
            <button
              onclick={() => {
                choices[i] = index;
                decorate();
              }}
              title={option.name}
              aria-label={option.name}
              aria-pressed={choices[i] === index}
              style:background-color={option.color === undefined
                ? undefined
                : `#${option.color.toString(16).padStart(6, '0')}`}
              class="grid size-7 cursor-pointer place-items-center rounded text-base ring-offset-2 ring-offset-gray-900 {option.color ===
              undefined
                ? 'bg-white/10 hover:bg-white/20'
                : 'hover:brightness-125'} {choices[i] === index ? 'ring-2 ring-amber-400' : ''}"
            >
              {option.emoji ?? ''}
            </button>
          {/each}
        </div>
        {#each POSTER_KEYS as poster, wall (poster)}
          {#if poster === key && isFromStarboard({ choices }, poster)}
            {@render starboardPicker(wall)}
          {/if}
        {/each}
      </div>
    {/each}
    <div class="flex flex-wrap items-center gap-2 border-t border-gray-700 pt-3 text-xs">
      {#if isGivingUp}
        <span class="w-full">Its decoration will be gone, and anyone can take it.</span>
        <button
          onclick={ongiveup}
          class="cursor-pointer rounded bg-red-700 px-3 py-2 font-semibold hover:bg-red-600"
        >
          Give it up
        </button>
        <button
          onclick={() => (isGivingUp = false)}
          class="cursor-pointer rounded bg-white/10 px-3 py-2 hover:bg-white/20"
        >
          Keep it
        </button>
      {:else}
        <button
          onclick={() => (isGivingUp = true)}
          class="cursor-pointer text-gray-400 hover:text-white"
        >
          Give up this room…
        </button>
      {/if}
    </div>
  </div>
</section>
