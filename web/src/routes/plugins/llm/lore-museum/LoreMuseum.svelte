<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { createLoreMuseum, type Exhibit, type Place } from './scene';

  type Props = {
    place: Place;
    error: string | undefined;
    // The controls for the clicked exhibit
    panel: Snippet<[Exhibit]>;
    // Through a door: to someone's room, or to the hall (null)
    onvisit: (userId: string | null) => void;
    onclose: () => void;
  };
  const { place, error, panel, onvisit, onclose }: Props = $props();

  let selectedKey = $state<string | null>(null);
  // Closes by itself when the exhibit is gone, e.g. an accepted suggestion
  let selected = $derived(
    place.type === 'room'
      ? place.exhibits.find((exhibit) => exhibit.key === selectedKey)
      : undefined
  );
  let sceneError = $state(false);
  let museum = $state.raw<ReturnType<typeof createLoreMuseum>>();

  function mountMuseum(canvas: HTMLCanvasElement) {
    return untrack(() => {
      try {
        const created = createLoreMuseum(canvas, (target) => {
          created.stopWalking();
          selectedKey = target.type === 'exhibit' ? target.key : null;
          if (target.type === 'door') onvisit(target.userId);
        });
        museum = created;
        return () => created.dispose();
      } catch (err) {
        console.error('Failed to open the lore museum:', err);
        sceneError = true;
      }
    });
  }

  // Compared as text: every vote reloads the whole lore book, mostly unchanged for this place
  let placeJson = $derived(JSON.stringify(place));
  $effect(() => museum?.show(JSON.parse(placeJson)));

  function onkeydown(event: KeyboardEvent) {
    if (selected || event.ctrlKey || event.metaKey || event.altKey) return;
    if (museum?.keyDown(event.code)) event.preventDefault();
  }
</script>

<svelte:window onblur={() => museum?.stopWalking()} />

<dialog
  {@attach (dialog) => dialog.showModal()}
  aria-label={place.type === 'room' ? `Lore room of ${place.member.username}` : 'Hall of lore'}
  {onclose}
  oncancel={(event) => {
    // Escape closes the panel first, then the museum
    if (!selected) return;
    event.preventDefault();
    selectedKey = null;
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
    class="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3"
  >
    <p class="rounded bg-black/60 px-3 py-2 text-xs text-gray-300">
      Drag to look around · click the floor, WASD or arrow keys to walk, Shift to run · click a {place.type ===
      'hall'
        ? 'door to go in'
        : 'frame or a statue to open it'}
    </p>
    <div class="pointer-events-auto flex shrink-0 gap-2 text-xs text-white">
      {#if place.type === 'room'}
        <button
          onclick={() => {
            selectedKey = null;
            onvisit(null);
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

  {#if selected}
    <div
      class="absolute inset-x-3 bottom-3 mx-auto flex max-h-[70dvh] max-w-xl flex-col gap-3 overflow-y-auto rounded-lg bg-gray-900 p-4 shadow-2xl ring-1 ring-gray-700"
    >
      <button
        onclick={() => (selectedKey = null)}
        class="cursor-pointer self-end text-xs text-gray-400 hover:text-white"
      >
        Close
      </button>
      {@render panel(selected)}
      {#if error}<p class="text-xs text-red-400">⚠ {error}</p>{/if}
    </div>
  {/if}
</dialog>
