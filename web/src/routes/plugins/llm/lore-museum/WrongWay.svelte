<script lang="ts">
  // A sign for who drives a kart the wrong way around the circuit
  type Props = {
    /** For how long we do, in milliseconds. Null when we don't */
    read: () => number | null;
  };
  const { read }: Props = $props();

  // The last ones are for who insists
  const LINES = [
    { from: 0, text: 'Turn around!' },
    { from: 5000, text: 'The other way. Any other way.' },
    { from: 10_000, text: 'Even an AI would have turned around by now' },
    { from: 20_000, text: 'Fine. Laps still only count forwards.' }
  ];
  let line = $state<string | null>(null);
  $effect(() => {
    const interval = setInterval(() => {
      const ms = read();
      line = ms === null ? null : LINES.findLast(({ from }) => ms >= from)!.text;
    }, 100);
    return () => clearInterval(interval);
  });
</script>

{#if line !== null}
  <div
    role="alert"
    class="pointer-events-none absolute top-1/3 left-1/2 flex w-max max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-xl border-4 border-white bg-red-600 px-4 py-2 text-white"
  >
    <span
      class="icon-[mdi--u-turn-left] size-10 shrink-0 motion-safe:animate-pulse md:size-14"
      aria-hidden="true"
    ></span>
    <div>
      <p class="text-2xl font-black md:text-4xl">WRONG WAY</p>
      <p class="text-sm md:text-base">{line}</p>
    </div>
  </div>
{/if}
