<script lang="ts">
  // Of the lap we drive, and how far we are from the best ones at the same place of the track. Also of
  // the parkour we climb
  import { formatDiff, formatTime, type LapTime } from './grand-prix';

  type Props = {
    /** With every frame. Null when we don't drive a lap */
    read: () => LapTime | null;
  };
  const { read }: Props = $props();

  let time = $state.raw<LapTime | null>(null);
  $effect(() => {
    // Not with every frame: nobody could read the differences
    const interval = setInterval(() => (time = read()), 100);
    return () => clearInterval(interval);
  });
</script>

{#snippet difference(label: string, diff: number)}
  <p class="flex justify-between gap-2">
    <span class="min-w-0 truncate text-gray-300">{label}</span>
    <span class="font-bold {diff < 0 ? 'text-green-400' : 'text-red-400'}">{formatDiff(diff)}</span>
  </p>
{/snippet}

{#if time}
  <section
    aria-label="Time"
    class="pointer-events-none absolute top-36 left-3 w-34 rounded-lg bg-black/75 px-2 py-2 text-xs tabular-nums md:top-16 md:left-1/2 md:w-52 md:-translate-x-1/2 md:px-3 md:text-sm"
  >
    <p class="text-center text-3xl font-black md:text-4xl {time.isDone ? 'text-amber-300' : ''}">
      {formatTime(time.ms)}
    </p>
    {#if time.note}
      <p class="text-center text-gray-300">{time.note}</p>
    {/if}
    {#if time.toOwn !== null}
      {@render difference('Your best', time.toOwn)}
    {/if}
    {#if time.toFastest}
      {@const { username, isOurs, diff } = time.toFastest}
      {@render difference(isOurs ? 'Your record' : `🏆 ${username}`, diff)}
    {/if}
    {#if time.isPractice}
      <p class="text-center text-gray-400">Practice, doesn't count</p>
    {/if}
  </section>
{/if}
