<script lang="ts">
  // The instrument in our hands: its keys, for the keyboard and for fingers
  import { onDestroy } from 'svelte';
  import {
    DRUMS,
    GUITAR,
    HIGHER_KEY,
    INSTRUMENTS,
    keysOf,
    LOWER_KEY,
    MAX_OCTAVES,
    SOLO_PITCH,
    type Key
  } from './instruments';

  type Props = {
    instrument: number;
    onnote: (pitch: number, isOn: boolean) => void;
    onputdown: () => void;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  const { instrument, onnote, onputdown, onaction }: Props = $props();

  // Someone else may want it
  const IDLE_MS = 5 * 60_000;

  let octaves = $state(0);
  let keys = $derived(keysOf(instrument, octaves));
  let white = $derived(keys.filter(({ isBlack }) => !isBlack));
  let isDrums = $derived(instrument === DRUMS);
  // The pitch by key or finger: it stays the same when the octave changes meanwhile
  const pressed = $state<Record<string, number>>({});
  let playing = $derived(Object.values(pressed));

  let idle: ReturnType<typeof setTimeout>;
  function wake() {
    clearTimeout(idle);
    idle = setTimeout(() => onputdown(), IDLE_MS);
  }
  wake();

  function press(by: string, pitch: number) {
    release(by);
    pressed[by] = pitch;
    onnote(pitch, true);
    wake();
  }
  function release(by: string) {
    const pitch = pressed[by];
    if (pitch === undefined) return;
    delete pressed[by];
    // Also held by something else
    if (!Object.values(pressed).includes(pitch)) onnote(pitch, false);
  }
  export function releaseAll() {
    for (const by of Object.keys(pressed)) release(by);
  }
  function shift(by: number) {
    octaves = Math.min(Math.max(octaves + by, -MAX_OCTAVES), MAX_OCTAVES);
  }

  /** True when the key does something here. Every letter does, but the one of the map */
  export function keyDown({ code, repeat }: KeyboardEvent): boolean {
    const key = keys.find((key) => key.code === code);
    if (!key && (!code.startsWith('Key') || code === 'KeyM')) return false;
    if (repeat) return true;
    if (key) press(code, key.pitch);
    else if (!isDrums && code === LOWER_KEY) shift(-1);
    else if (!isDrums && code === HIGHER_KEY) shift(1);
    return true;
  }
  export const keyUp = (code: string) => release(code);

  onDestroy(() => {
    clearTimeout(idle);
    releaseAll();
  });

  // What's written on the keys, where the browser knows: they aren't the same everywhere
  let labels = $state.raw<{ get(code: string): string | undefined }>(new Map());
  type Keyboard = { getLayoutMap?: () => Promise<typeof labels> };
  (navigator as Navigator & { keyboard?: Keyboard }).keyboard
    ?.getLayoutMap?.()
    .then((layout) => (labels = layout))
    .catch(() => {});
  const PLAIN: Record<string, string> = { Semicolon: ';', Quote: "'" };
  const labelOf = (code: string) =>
    (labels.get(code) ?? PLAIN[code] ?? code.replace('Key', '')).toUpperCase();

  /** Where a black key is: on the line after the white one before it, in shares of the width */
  const leftOf = (key: Key) =>
    (white.filter(({ pitch }) => pitch < key.pitch).length / white.length) * 100;
  let hint = $derived(
    instrument === GUITAR
      ? white[0].pitch < SOLO_PITCH
        ? `Power chords. ${labelOf(HIGHER_KEY)} for solos`
        : `One string at a time. ${labelOf(LOWER_KEY)} for power chords`
      : ''
  );
</script>

{#snippet playedKey(key: Key, style: string, left: number | null)}
  <button
    onpointerdown={(event) => {
      // Fingers can slide from one to the other
      event.currentTarget.releasePointerCapture(event.pointerId);
      press(`pointer ${event.pointerId}`, key.pitch);
    }}
    onpointerenter={(event) => {
      if (event.buttons > 0) press(`pointer ${event.pointerId}`, key.pitch);
    }}
    onpointerleave={(event) => release(`pointer ${event.pointerId}`)}
    onpointerup={(event) => {
      release(`pointer ${event.pointerId}`);
      onaction();
    }}
    onpointercancel={(event) => release(`pointer ${event.pointerId}`)}
    style:left={left === null ? null : `${left}%`}
    aria-label={key.name}
    class="flex cursor-pointer touch-none flex-col items-center justify-end rounded-b pb-1.5 select-none {style} {playing.includes(
      key.pitch
    )
      ? 'bg-amber-400 text-amber-950'
      : key.isBlack
        ? 'bg-gray-950 text-gray-300'
        : 'bg-gray-100 text-gray-600'}"
  >
    {#if isDrums}<span class="text-[0.65rem] leading-tight">{key.name}</span>{/if}
    <kbd class="font-semibold pointer-coarse:hidden">{labelOf(key.code)}</kbd>
  </button>
{/snippet}

<section
  aria-label="Your {INSTRUMENTS[instrument].name}"
  class="pointer-events-auto mx-auto flex w-[min(34rem,100%)] flex-col gap-2 rounded-lg bg-black/75 p-3 text-xs"
>
  <div class="flex flex-wrap items-center gap-2">
    <span class="font-semibold text-amber-200">
      {INSTRUMENTS[instrument].emoji}
      {INSTRUMENTS[instrument].name}
    </span>
    <span class="min-w-0 flex-1 truncate text-gray-300">{hint}</span>
    {#if !isDrums}
      {#each [[-1, 'Lower', LOWER_KEY], [1, 'Higher', HIGHER_KEY]] as const as [by, name, code] (by)}
        <button
          onclick={() => {
            shift(by);
            onaction();
          }}
          disabled={octaves === by * MAX_OCTAVES}
          class="cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20 disabled:cursor-default disabled:opacity-40"
        >
          {name} <kbd class="pointer-coarse:hidden">{labelOf(code)}</kbd>
        </button>
      {/each}
    {/if}
    <button
      onclick={() => {
        onputdown();
        onaction();
      }}
      class="cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
    >
      {INSTRUMENTS[instrument].isHeld ? 'Put it down' : 'Stop playing'}
      <kbd class="pointer-coarse:hidden">Esc</kbd>
    </button>
  </div>
  <div class="relative flex h-24 gap-0.5">
    {#each white as key (key.code)}
      {@render playedKey(key, 'min-w-0 flex-1', null)}
    {/each}
    {#each keys.filter(({ isBlack }) => isBlack) as key (key.code)}
      {@render playedKey(key, 'absolute top-0 h-14 w-[6%] -translate-x-1/2', leftOf(key))}
    {/each}
  </div>
</section>
