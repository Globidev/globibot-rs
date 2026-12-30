<script lang="ts">
  // What's on cable, on our phone. The TVs have their own player, see `cable-screen.ts`
  import { untrack } from 'svelte';
  import { createCableVideo, type Channel } from './cable';

  type Props = { channel: Channel | undefined; volume: number };
  let { channel, volume }: Props = $props();

  let hasPicture = $state(false);
  let player: ReturnType<typeof createCableVideo> | null = null;
  function mount(element: HTMLElement) {
    const created = (player = createCableVideo());
    created.video.className = 'size-full object-contain';
    element.append(created.video);
    untrack(() => created.tune(channel, volume));
    const interval = setInterval(() => (hasPicture = created.hasPicture()), 250);
    return () => {
      clearInterval(interval);
      created.dispose();
      player = null;
    };
  }
  $effect(() => player?.tune(channel, volume));
</script>

<div {@attach mount} class="size-full"></div>
{#if !hasPicture}
  <p role="status" class="absolute inset-0 grid place-items-center text-violet-200">Tuning in…</p>
{/if}
