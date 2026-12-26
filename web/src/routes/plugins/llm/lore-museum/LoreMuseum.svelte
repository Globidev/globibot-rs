<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Exhibit } from './furniture';
  import { createLoreMuseum, type MuseumContent } from './scene';

  type Props = {
    content: MuseumContent;
    // What the quill writes on the desk
    draft: string;
    error: string | undefined;
    // The controls for the clicked exhibit
    panel: Snippet<[Exhibit]>;
    // The form to write the draft, given what to call once it's sent
    writing: Snippet<[() => void]>;
    // A door opens: `content` needs that person's room
    onopen: (userId: string) => void;
    onclose: () => void;
  };
  const { content, draft, error, panel, writing, onopen, onclose }: Props = $props();

  let selectedKey = $state<string | null>(null);
  // Closes by itself when the exhibit is gone, e.g. an accepted suggestion
  let selected = $derived(content.room?.exhibits.find((exhibit) => exhibit.key === selectedKey));
  let isWriting = $state(false);
  // Whose room we're in, null in the hall
  let insideId = $state<string | null>(null);
  let sceneError = $state(false);
  let museum = $state.raw<ReturnType<typeof createLoreMuseum>>();

  function mountMuseum(canvas: HTMLCanvasElement) {
    return untrack(() => {
      try {
        const created = createLoreMuseum(canvas, {
          onselect: (target) => {
            created.stopWalking();
            isWriting = target.type === 'desk';
            selectedKey = target.type === 'exhibit' ? target.key : null;
          },
          onopen,
          onenter: (userId) => {
            insideId = userId;
            selectedKey = null;
          },
          onstopwriting: () => (isWriting = false)
        });
        museum = created;
        return () => created.dispose();
      } catch (err) {
        console.error('Failed to open the lore museum:', err);
        sceneError = true;
      }
    });
  }

  $effect(() => museum?.setDraft(draft));
  $effect(() => museum?.setWriting(isWriting));
  // Compared as text: every vote reloads the whole lore book, mostly unchanged
  let contentJson = $derived(JSON.stringify(content));
  $effect(() => museum?.show(JSON.parse(contentJson)));

  function closePanel() {
    selectedKey = null;
    isWriting = false;
  }

  function onkeydown(event: KeyboardEvent) {
    if (selected || isWriting || event.ctrlKey || event.metaKey || event.altKey) return;
    if (museum?.keyDown(event.code)) event.preventDefault();
  }
</script>

<svelte:window onblur={() => museum?.stopWalking()} />

<dialog
  {@attach (dialog) => dialog.showModal()}
  aria-label={insideId && content.room
    ? `Lore room of ${content.room.member.username}`
    : 'Hall of lore'}
  {onclose}
  oncancel={(event) => {
    // Escape closes the panel first, then the museum
    if (!selected && !isWriting) return;
    event.preventDefault();
    closePanel();
  }}
  {onkeydown}
  onkeyup={(event) => museum?.keyUp(event.code)}
  class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-gray-950 text-left text-white outline-none"
>
  <canvas {@attach mountMuseum} class="block size-full touch-none"></canvas>

  {#if sceneError}
    <p class="absolute inset-0 m-auto h-fit w-fit p-4 text-sm text-red-400">
      ⚠ This browser can't show the museum (it needs WebGL 2). The lore book has the same lore.
    </p>
  {/if}

  <div
    class="pointer-events-none absolute inset-x-0 top-0 flex flex-col-reverse items-end justify-between gap-3 p-3 sm:flex-row sm:items-start"
  >
    <p class="rounded bg-black/60 px-3 py-2 text-xs text-gray-300 {isWriting ? 'invisible' : ''}">
      Drag to look around · click the floor<span class="pointer-coarse:hidden"
        >, WASD or arrow keys to walk, Shift to run · E</span
      > or click a door to open or close it
    </p>
    <div class="pointer-events-auto flex shrink-0 flex-wrap justify-end gap-2 text-xs text-white">
      {#if insideId && !isWriting}
        <button
          onclick={() => {
            selectedKey = null;
            museum?.stopWalking();
            isWriting = true;
          }}
          class="flex cursor-pointer items-center gap-1 rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 hover:bg-amber-300"
        >
          <span class="icon-[mdi--feather] size-4" aria-hidden="true"></span>
          Suggest lore
        </button>
        <button
          onclick={() => {
            closePanel();
            museum?.leaveRoom();
          }}
          class="cursor-pointer rounded bg-black/60 px-3 py-2 hover:bg-black/80"
        >
          To the hall
        </button>
      {/if}
      <button
        onclick={(event) => event.currentTarget.closest('dialog')?.close()}
        class="cursor-pointer rounded bg-black/60 px-3 py-2 hover:bg-black/80"
      >
        Leave
      </button>
    </div>
  </div>

  {#if selected || isWriting}
    <div
      class="absolute inset-x-3 bottom-3 mx-auto flex max-h-[70dvh] max-w-xl flex-col gap-3 overflow-y-auto rounded-lg bg-gray-900 p-4 shadow-2xl ring-1 ring-gray-700"
    >
      <button
        onclick={closePanel}
        class="cursor-pointer self-end text-xs text-gray-400 hover:text-white"
      >
        Close
      </button>
      {#if selected}
        {@render panel(selected)}
      {:else}
        {@render writing(() => (isWriting = false))}
      {/if}
      {#if error}<p class="text-xs text-red-400">⚠ {error}</p>{/if}
    </div>
  {/if}
</dialog>
