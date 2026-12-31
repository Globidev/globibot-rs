<script lang="ts">
  // The pens of the whiteboard, or of our own drawings on the easel, while we draw
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { MAX_PAINTINGS, type Painting } from './easel';
  import type { VisitorConnection } from './visitors.svelte';
  import { COLORS, ERASER, WIDTHS, type Pen } from './whiteboard';

  let {
    visitors,
    pen = $bindable(),
    easel = null,
    onleave,
    onaction
  }: {
    visitors: VisitorConnection;
    pen: Pen;
    easel?: {
      painting: Painting;
      own: Painting[];
      onpick: (id: number) => void;
      onnew: () => void;
    } | null;
    onleave: () => void;
    /** After any click */
    onaction: () => void;
  } = $props();

  // Shows what can be wiped
  let isWiping = $state(false);
  // Of our own drawing: it doesn't come back
  let removing = $state<number | null>(null);
  let hasDrawn = $derived(
    visitors.artists.some(({ user_id }) => user_id === authStore.user?.user_id)
  );

  const act = (action: () => void) => () => {
    action();
    onaction();
  };
  const wipe = (by: string | null) =>
    act(() => {
      visitors.wipeWhiteboard(by);
      isWiping = false;
    });
</script>

<div
  class="pointer-events-auto mx-auto flex max-w-full flex-col items-center gap-2 rounded-lg bg-black/70 p-2 text-xs"
>
  <div class="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Color">
    {#each COLORS as { name, color }, i (name)}
      <button
        onclick={act(() => (pen = { ...pen, color: i }))}
        aria-label={name}
        aria-pressed={pen.color === i}
        title={name}
        style:background-color={color}
        class="grid size-7 cursor-pointer place-items-center rounded-full border-2 {pen.color === i
          ? 'border-amber-400 ring-2 ring-amber-400'
          : 'border-white/30 hover:border-white'}"
      >
        {#if i === ERASER}
          <span class="icon-[mdi--eraser] size-4 text-gray-700" aria-hidden="true"></span>
        {/if}
      </button>
    {/each}
  </div>
  <div class="flex flex-wrap items-center justify-center gap-1.5">
    {#each WIDTHS as { name, width }, i (name)}
      <button
        onclick={act(() => (pen = { ...pen, width }))}
        aria-label={name}
        aria-pressed={pen.width === width}
        title={name}
        class="grid size-7 cursor-pointer place-items-center rounded {pen.width === width
          ? 'bg-amber-400 text-amber-950'
          : 'bg-white/10 hover:bg-white/20'}"
      >
        <span
          class="rounded-full bg-current"
          style:width="{4 + i * 5}px"
          style:height="{4 + i * 5}px"
        ></span>
      </button>
    {/each}
    {#if easel}
      {@const { id, is_empty } = easel.painting}
      {@render button('Undo', () => visitors.undoPainting(id), !is_empty)}
      {@render button('Clear', () => visitors.wipePainting(id), !is_empty)}
      {#if visitors.clearedPaintings.includes(id)}
        {@render button('Bring back what was cleared', () => visitors.bringBackPainting(id))}
      {/if}
      {#if removing === id}
        {@render button('Really delete it?', () => visitors.removePainting(id))}
      {:else}
        {@render button('Delete…', () => (removing = id))}
      {/if}
    {:else}
      {@render button('Undo', visitors.undoDrawing, hasDrawn)}
    {/if}
    {#if !easel && visitors.artists.length > 0}
      <button
        onclick={act(() => (isWiping = !isWiping))}
        aria-expanded={isWiping}
        class="cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
      >
        Wipe…
      </button>
    {/if}
    {#if !easel && visitors.canBringBackDrawing}
      {@render button('Bring back what was wiped', visitors.bringBackDrawing)}
    {/if}
    {@render button('Put the pen down', onleave)}
  </div>
  {#if easel}
    <div
      class="flex flex-wrap items-center justify-center gap-1.5"
      role="group"
      aria-label="Your drawings"
    >
      {#each easel.own as { id }, i (id)}
        <button
          onclick={act(() => easel?.onpick(id))}
          aria-pressed={id === easel.painting.id}
          class="cursor-pointer rounded px-2 py-1 {id === easel.painting.id
            ? 'bg-amber-400 font-semibold text-amber-950'
            : 'bg-white/10 hover:bg-white/20'}">Drawing {i + 1}</button
        >
      {/each}
      {#if easel.own.length < MAX_PAINTINGS}
        {@render button('+ New', easel.onnew, !easel.painting.is_empty)}
      {/if}
    </div>
  {:else if isWiping && visitors.artists.length > 0}
    <div class="flex max-h-24 flex-wrap justify-center gap-1.5 overflow-y-auto">
      <button
        onclick={wipe(null)}
        class="cursor-pointer rounded bg-red-700 px-2 py-1 font-semibold hover:bg-red-600"
      >
        Everything
      </button>
      {#each visitors.artists as { user_id, username, avatar_url } (user_id)}
        <button
          onclick={wipe(user_id)}
          class="flex cursor-pointer items-center gap-1.5 rounded bg-white/10 px-2 py-1 hover:bg-white/20"
        >
          {#if avatar_url}
            <img src={avatar_url} alt="" class="size-4 rounded-full" />
          {/if}
          What {username} drew
        </button>
      {/each}
    </div>
  {/if}
</div>

{#snippet button(name: string, action: () => void, isEnabled = true)}
  <button
    onclick={act(action)}
    disabled={!isEnabled}
    class="cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20 disabled:cursor-default disabled:opacity-40"
  >
    {name}
  </button>
{/snippet}
