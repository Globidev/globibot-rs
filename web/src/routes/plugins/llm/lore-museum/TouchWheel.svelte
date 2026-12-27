<script lang="ts">
  import { placeOnWheel, TOUCHES, wheelIndexAt, type TouchName } from './touches';

  type Props = {
    options: TouchName[];
    username: string;
    /** Of its center, on the page */
    x: number;
    y: number;
    picked: number | null;
    /** Null closes it */
    onpick: (touch: TouchName | null) => void;
  };
  let { options, username, x, y, picked = $bindable(), onpick }: Props = $props();
</script>

<svelte:window
  onpointermove={(event) => {
    if (event.pointerType === 'mouse')
      picked = wheelIndexAt(event.clientX - x, event.clientY - y, options.length);
  }}
/>

<!-- Keys are handled by the house -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  class="absolute inset-0 z-10 touch-none select-none"
  onclick={(event) =>
    onpick(
      options[wheelIndexAt(event.clientX - x, event.clientY - y, options.length) ?? -1] ?? null
    )}
>
  <div
    class="wheel absolute size-0"
    style:left="{x}px"
    style:top="{y}px"
    role="group"
    aria-label="What to do to {username}"
  >
    <div
      class="absolute size-80 -translate-1/2 rounded-full bg-black/80 ring-1 ring-white/15"
    ></div>
    <p class="absolute w-24 -translate-1/2 truncate text-center text-sm font-semibold">
      {picked === null ? username : TOUCHES[options[picked]].name}
    </p>
    {#each options as touch, i (touch)}
      {@const place = placeOnWheel(i, options.length)}
      <button
        onclick={(event) => {
          event.stopPropagation();
          onpick(touch);
        }}
        style:left="{place.x}px"
        style:top="{place.y}px"
        aria-label={TOUCHES[touch].label(username)}
        class="absolute flex size-20 -translate-1/2 cursor-pointer flex-col items-center justify-center rounded-full text-3xl transition-transform {picked ===
        i
          ? 'scale-115 bg-amber-400 text-amber-950'
          : 'bg-white/10'}"
      >
        {TOUCHES[touch].emoji}
        <span class="text-[0.65rem] leading-tight font-semibold">
          {TOUCHES[touch].name}
          <kbd class="opacity-60 pointer-coarse:hidden">{i + 1}</kbd>
        </span>
      </button>
    {/each}
  </div>
</div>

<style>
  .wheel {
    animation: open 0.12s ease-out;
  }

  @keyframes open {
    from {
      transform: scale(0.6);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .wheel {
      animation: none;
    }
  }
</style>
