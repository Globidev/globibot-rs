<script lang="ts">
  type Props = {
    /** Whether that's its code */
    onunlock: (digits: number[]) => boolean;
    onclose: () => void;
  };
  const { onunlock, onclose }: Props = $props();

  let digits = $state([0, 0, 0]);
  let isWrong = $state(false);

  function turn(place: number, by: number) {
    digits[place] = (digits[place] + by + 10) % 10;
    isWrong = false;
  }
  function pull() {
    if (onunlock($state.snapshot(digits))) onclose();
    else isWrong = true;
  }
</script>

{#snippet wheelButton(place: number, by: number, icon: string)}
  <button
    onclick={() => turn(place, by)}
    aria-label="{by > 0 ? 'Next' : 'Previous'} number of wheel {place + 1}"
    class="flex h-9 cursor-pointer items-center justify-center rounded bg-white/10 hover:bg-white/20"
  >
    <span class="size-5 {icon}" aria-hidden="true"></span>
  </button>
{/snippet}

<section
  aria-label="Padlock"
  class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] mx-auto flex max-w-64 flex-col gap-3 rounded-lg bg-gray-900/95 p-4 text-xs shadow-2xl ring-1 ring-[#b8862f]"
>
  <header class="flex items-center justify-between">
    <h2 class="text-sm font-semibold">Padlock</h2>
    <button onclick={onclose} class="cursor-pointer text-gray-400 hover:text-white">Close</button>
  </header>
  <div class="grid grid-cols-3 gap-2">
    {#each digits as digit, place (place)}
      <div class="flex flex-col gap-1">
        {@render wheelButton(place, 1, 'icon-[mdi--chevron-up]')}
        <output
          aria-label="Wheel {place + 1}"
          class="rounded bg-[#e0ae2f] py-2 text-center text-2xl font-bold text-[#2b1d0c] tabular-nums"
        >
          {digit}
        </output>
        {@render wheelButton(place, -1, 'icon-[mdi--chevron-down]')}
      </div>
    {/each}
  </div>
  <button
    onclick={pull}
    class="cursor-pointer rounded bg-white/10 px-3 py-2 font-semibold hover:bg-white/20"
  >
    Pull
  </button>
  <p role="status" class="min-h-4 text-center text-gray-300">
    {isWrong ? "It doesn't move." : ''}
  </p>
</section>
