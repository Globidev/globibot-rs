<script lang="ts">
  // What the key element and the curveball of the Slop-Off can be, each with its own list. The admin
  // changes them, spins, and says which one people see and whether it's under its drape
  import type { followSlopOff } from './slop-live.svelte';
  import { RULES, slopNow } from './slop-off';
  import {
    isCovered,
    MAX_OPTION_LENGTH,
    MAX_WHEEL_OPTIONS,
    wheelKind,
    wheelShownAt
  } from './slop-wheel';

  type Props = { live: ReturnType<typeof followSlopOff>; onclose: () => void };
  const { live, onclose }: Props = $props();

  let wheel = $derived(live.slop?.wheel);
  // The one people see, by index in `RULES`
  let seen = $derived(wheelKind(wheel));
  // Null with older plugins, and for who isn't an admin
  let lists = $derived(wheel?.lists ?? null);
  // The one the admin works on. The other can stay on the wheel meanwhile
  let picked = $state<number | null>(null);
  let kind = $derived(lists ? (picked ?? seen) : seen);
  let isSeen = $derived(kind === seen);
  let rule = $derived(RULES[kind]);
  // In a sentence
  let what = $derived(rule.name.replace('The', 'the'));
  let told = $derived(live.slop?.rules?.[kind] ?? null);
  let options = $derived(lists?.[kind] ?? wheel?.options ?? []);
  let isAdmin = $derived(live.slop?.is_admin ?? false);
  let now = $state(slopNow() / 1000);
  $effect(() => {
    const interval = setInterval(() => (now = slopNow() / 1000), 1000);
    return () => clearInterval(interval);
  });
  let isHidden = $derived(isCovered(wheel, now));
  // Without anyone touching it
  let comesOff = $derived(isHidden && !wheel?.drape);
  // Older plugins send what's on it to everyone
  let shown = $derived(isHidden && !isAdmin ? [] : options);
  let shownAt = $derived(
    new Date(wheelShownAt(kind) * 1000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    })
  );
  let draft = $state('');
  let problem = $state('');
  // Asked twice
  let isSure = $state(false);

  async function add() {
    const text = draft.trim();
    if (!text) return;
    const isAdded = await live.addToWheel(kind, text);
    problem = isAdded ? '' : "It wasn't added. Is it already on the wheel, or is it spinning?";
    if (isAdded) draft = '';
  }
  async function remove(text: string) {
    problem = (await live.removeFromWheel(kind, text)) ? '' : "It wasn't removed. Is it spinning?";
  }
  async function spin() {
    if (!isSure) {
      isSure = true;
      return;
    }
    isSure = false;
    if (await live.spinWheel(kind)) onclose();
    else problem = "It can't spin right now. Is it spinning already?";
  }
  function pick(other: number) {
    picked = other;
    isSure = false;
    problem = '';
  }
  async function putOn() {
    problem = (await live.putOnWheel(kind)) ? '' : "That didn't work. Is it spinning?";
  }
  async function drape() {
    problem = (await live.drapeWheel(!isHidden)) ? '' : "That didn't work. Is it spinning?";
  }
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="wheel-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-lg rounded-lg border-2 border-fuchsia-500 bg-linear-to-br from-[#1e1040] to-[#4a1450] text-sm text-white shadow-2xl backdrop:bg-black/60"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-start justify-between gap-6">
      <div>
        <h2 id="wheel-title" class="text-2xl font-extrabold">{rule.icon} {rule.name}</h2>
        <p class="text-fuchsia-200">
          {isAdmin
            ? `What the wheel stops on is announced to everyone as ${what}.`
            : 'The admin spins the wheel. What it stops on, every game must have.'}
        </p>
      </div>
      <button onclick={onclose} class="shrink-0 cursor-pointer text-xs hover:underline">
        Close
      </button>
    </div>
    {#if isHidden && !isAdmin}
      <p>
        What's on it is a secret{comesOff ? `. The drape comes off at ${shownAt}.` : ', for now.'}
      </p>
    {/if}
    {#if problem}<p role="alert" class="text-amber-300">{problem}</p>{/if}
    {#if lists}
      <div class="flex gap-2" role="group" aria-label="Which list">
        {#each RULES as { icon, name }, i (name)}
          <button
            onclick={() => pick(i)}
            aria-pressed={kind === i}
            class="flex-1 cursor-pointer rounded px-3 py-1.5 {kind === i
              ? 'bg-fuchsia-600 font-semibold'
              : 'bg-white/10 hover:bg-white/20'}"
          >
            {icon}
            {name}
            {#if seen === i}<span class="block text-xs font-normal">on the wheel</span>{/if}
          </button>
        {/each}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 rounded bg-black/25 p-3">
        {#if isSeen}
          <p class="min-w-48 flex-1">
            {#if !isHidden}
              The drape is off: everyone sees the wheel.
            {:else if comesOff}
              The drape is on. It comes off by itself at {shownAt}.
            {:else}
              The drape is on, until you take it off or spin.
            {/if}
          </p>
          <button
            onclick={drape}
            class="cursor-pointer rounded bg-white/15 px-3 py-1.5 hover:bg-white/25"
          >
            {isHidden ? 'Take the drape off' : 'Put the drape on'}
          </button>
        {:else}
          <p class="min-w-48 flex-1">
            People don't see this one yet. Spinning puts it on the wheel too.
          </p>
          <button
            onclick={putOn}
            class="cursor-pointer rounded bg-white/15 px-3 py-1.5 hover:bg-white/25"
          >
            Put it on the wheel
          </button>
        {/if}
      </div>
    {/if}
    {#if isAdmin && told}
      <p class="wrap-anywhere">
        Announced already: <b>{told.text}</b>. Spinning again replaces it.
      </p>
    {/if}
    {#if isAdmin}
      <button
        onclick={spin}
        disabled={options.length < 2}
        class="cursor-pointer rounded bg-amber-400 px-3 py-2 text-base font-bold text-amber-950 hover:bg-amber-300 disabled:cursor-default disabled:opacity-40"
      >
        {isSure
          ? isHidden && isSeen
            ? 'Really? The drape comes off now, for everyone'
            : 'Really? Everyone will see it'
          : `Spin for ${what}`}
      </button>
      <form
        onsubmit={(event) => {
          event.preventDefault();
          void add();
        }}
        class="flex gap-2"
      >
        <input
          bind:value={draft}
          aria-label="Something to add to the wheel"
          placeholder={options.length < MAX_WHEEL_OPTIONS ? 'Add something' : 'The wheel is full'}
          disabled={options.length >= MAX_WHEEL_OPTIONS}
          maxlength={MAX_OPTION_LENGTH}
          autocomplete="off"
          class="min-w-0 flex-1 rounded border border-white/30 bg-black/40 px-2 py-1.5"
        />
        <button
          disabled={!draft.trim()}
          class="cursor-pointer rounded bg-white/15 px-3 py-1.5 hover:bg-white/25 disabled:cursor-default disabled:opacity-40"
          >Add</button
        >
      </form>
    {/if}
    <ul class="flex flex-col gap-1">
      {#each shown as option (option)}
        <li class="flex items-center justify-between gap-4 rounded bg-black/25 px-3 py-1.5">
          <span class="min-w-0 wrap-anywhere">{option}</span>
          {#if isAdmin}
            <button
              onclick={() => remove(option)}
              aria-label="Remove “{option}”"
              class="shrink-0 cursor-pointer text-xs text-fuchsia-200 underline">Remove</button
            >
          {/if}
        </li>
      {/each}
    </ul>
    {#if isAdmin}
      <p class="text-xs text-fuchsia-200">
        {options.length} of {MAX_WHEEL_OPTIONS}.
        {!isSeen || (isHidden && wheel?.is_covered)
          ? 'Only admins can read them for now.'
          : 'Everyone in the house can read them.'}
      </p>
    {/if}
  </div>
</dialog>
