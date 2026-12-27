<script lang="ts">
  import { formatTime, type BestLaps, type RaceNow } from './grand-prix';
  import { VEHICLES } from './vehicles';

  type Props = {
    race: RaceNow;
    bestLaps: BestLaps;
    ownId: number | null;
    onstart: () => void;
    onleave: () => void;
  };
  const { race, bestLaps, ownId, onstart, onleave }: Props = $props();

  let now = $state(performance.now());
  $effect(() => {
    const interval = setInterval(() => (now = performance.now()), 100);
    return () => clearInterval(interval);
  });
  let own = $derived(race.racers.find(({ id }) => id === ownId));
  let left = $derived(Math.max(Math.ceil((race.until - now) / 1000), 0));
  const sum = (times: number[]) => times.reduce((total, ms) => total + ms, 0);
  let best = $derived(bestLaps[race.vehicle]?.best[0]);
</script>

{#if own && race.phase === 'ready' && left <= 5}
  <p
    class="pointer-events-none absolute inset-x-0 top-1/4 text-center text-8xl font-black text-amber-300 drop-shadow-lg"
  >
    {left}
  </p>
{:else if own && race.phase === 'racing' && now - race.startedAt < 1200}
  <p
    class="pointer-events-none absolute inset-x-0 top-1/4 text-center text-8xl font-black text-green-400 drop-shadow-lg"
  >
    GO!
  </p>
{/if}

<section
  aria-label="Grand Prix"
  class="pointer-events-none absolute top-26 right-3 flex w-56 flex-col gap-2 rounded-lg bg-black/75 p-3 text-xs md:top-16"
>
  <p class="flex justify-between font-semibold text-amber-200">
    <span>{VEHICLES[race.vehicle]?.emoji} Grand Prix</span>
    {#if race.phase === 'ready'}
      <span class="tabular-nums">Starts in {left} s</span>
    {:else if own && race.phase === 'racing' && own.total_ms === null}
      <span>Lap {own.laps_ms.length + 1}/{race.laps}</span>
    {/if}
  </p>

  {#if own && race.phase === 'racing' && own.total_ms === null}
    <p class="text-2xl font-bold tabular-nums">
      {formatTime(Math.max(now - race.startedAt - sum(own.laps_ms), 0))}
    </p>
  {/if}

  <ol class="flex flex-col gap-1">
    {#each race.racers as { id, member, laps_ms, total_ms, has_bonus }, i (id)}
      <li class="flex items-center gap-1.5 {id === ownId ? 'font-bold text-amber-200' : ''}">
        <span class="w-4 text-gray-400">{i + 1}</span>
        <span class="min-w-0 flex-1 truncate">{member.username}</span>
        {#if has_bonus}
          <span title="Drove around the fire pit: 8 seconds less" aria-label="8 seconds less">
            🔥
          </span>
        {/if}
        <span class="tabular-nums">
          {#if total_ms !== null}
            {i === 0 ? '🏆 ' : ''}{formatTime(total_ms)}
          {:else if race.phase === 'over'}
            –
          {:else if laps_ms.length > 0}
            {formatTime(laps_ms[laps_ms.length - 1])}
          {/if}
        </span>
      </li>
    {/each}
  </ol>

  {#if best}
    <p class="text-gray-300">
      Best lap: <span class="tabular-nums">{formatTime(best.ms)}</span>
      by {best.member.username}
    </p>
  {/if}
  {#if own && race.phase === 'ready'}
    <p class="text-gray-300">
      Follow the arrows. A full circle around the fire pit takes 8 seconds off.
    </p>
  {/if}
  {#if own && race.phase !== 'over' && own.total_ms === null}
    <div class="pointer-events-auto flex gap-2">
      {#if race.phase === 'ready' && left > 5}
        <button
          onclick={onstart}
          class="flex-1 cursor-pointer rounded bg-amber-400 px-2 py-1.5 font-semibold text-amber-950 hover:bg-amber-300"
        >
          Start now
        </button>
      {/if}
      <button
        onclick={onleave}
        class="flex-1 cursor-pointer rounded bg-white/15 px-2 py-1.5 hover:bg-white/25"
      >
        Leave
      </button>
    </div>
  {/if}
</section>
