<script lang="ts">
  import { placeOnWheel, radiusOf, wheelIndexAt } from './touches';

  type Props = {
    options: { emoji: string; name: string; label: string }[];
    /** In its middle, before anything is picked */
    title: string;
    label: string;
    /** Of its center, on the page */
    x: number;
    y: number;
    picked: number | null;
    /** Null closes it */
    onpick: (index: number | null) => void;
  };
  let { options, title, label, x, y, picked = $bindable(), onpick }: Props = $props();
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
  onclick={(event) => onpick(wheelIndexAt(event.clientX - x, event.clientY - y, options.length))}
>
  <div
    class="wheel absolute size-0"
    style:left="{x}px"
    style:top="{y}px"
    role="group"
    aria-label={label}
  >
    <div
      style:width="{2 * radiusOf(options.length) + 96}px"
      class="absolute aspect-square -translate-1/2 rounded-full bg-black/80 ring-1 ring-white/15"
    ></div>
    <p class="absolute w-24 -translate-1/2 truncate text-center text-sm font-semibold">
      {options[picked ?? -1]?.name ?? title}
    </p>
    {#each options as option, i (option.name)}
      {@const place = placeOnWheel(i, options.length)}
      <button
        onclick={(event) => {
          event.stopPropagation();
          onpick(i);
        }}
        style:left="{place.x}px"
        style:top="{place.y}px"
        aria-label={option.label}
        class="absolute flex size-20 -translate-1/2 cursor-pointer flex-col items-center justify-center rounded-full text-3xl transition-transform {picked ===
        i
          ? 'scale-115 bg-amber-400 text-amber-950'
          : 'bg-white/10'}"
      >
        {option.emoji}
        <span class="text-[0.65rem] leading-tight font-semibold">
          {option.name}
          <!-- Only ten keys -->
          {#if i < 10}<kbd class="opacity-60 pointer-coarse:hidden">{(i + 1) % 10}</kbd>{/if}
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
