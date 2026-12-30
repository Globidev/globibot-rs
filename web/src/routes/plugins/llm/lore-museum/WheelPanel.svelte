<script lang="ts">
  // What the curveball of the Slop-Off can be. The admin changes it, and spins
  import type { followSlopOff } from './slop-live.svelte';
  import { slopNow } from './slop-off';
  import { isCovered, MAX_OPTION_LENGTH, MAX_WHEEL_OPTIONS, WHEEL_SHOWN_AT } from './slop-wheel';

  type Props = { live: ReturnType<typeof followSlopOff>; onclose: () => void };
  const { live, onclose }: Props = $props();

  let options = $derived(live.slop?.wheel?.options ?? []);
  let isAdmin = $derived(live.slop?.is_admin ?? false);
  let now = $state(slopNow() / 1000);
  $effect(() => {
    const interval = setInterval(() => (now = slopNow() / 1000), 1000);
    return () => clearInterval(interval);
  });
  let isHidden = $derived(isCovered(live.slop?.wheel, now));
  // Older plugins send what's on it to everyone
  let shown = $derived(isHidden && !isAdmin ? [] : options);
  const shownAt = new Date(WHEEL_SHOWN_AT * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
  let draft = $state('');
  let problem = $state('');
  // Asked twice
  let isSure = $state(false);

  async function add() {
    const text = draft.trim();
    if (!text) return;
    const isAdded = await live.addToWheel(text);
    problem = isAdded ? '' : "It wasn't added. Is it already on the wheel, or is it spinning?";
    if (isAdded) draft = '';
  }
  async function remove(text: string) {
    problem = (await live.removeFromWheel(text)) ? '' : "It wasn't removed. Is it spinning?";
  }
  async function spin() {
    if (!isSure) {
      isSure = true;
      return;
    }
    isSure = false;
    if (await live.spinWheel()) onclose();
    else problem = "It can't spin right now. Is it spinning already?";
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
        <h2 id="wheel-title" class="text-2xl font-extrabold">🌀 The curveball wheel</h2>
        <p class="text-fuchsia-200">
          {isAdmin
            ? 'What it stops on is announced to everyone as the curveball.'
            : 'The admin spins it. What it stops on, every game must have.'}
        </p>
      </div>
      <button onclick={onclose} class="shrink-0 cursor-pointer text-xs hover:underline">
        Close
      </button>
    </div>
    {#if isHidden && !isAdmin}
      <p>What's on it is a secret. The drape comes off at {shownAt}.</p>
    {/if}
    {#if problem}<p role="alert" class="text-amber-300">{problem}</p>{/if}
    {#if isAdmin}
      <button
        onclick={spin}
        disabled={options.length < 2}
        class="cursor-pointer rounded bg-amber-400 px-3 py-2 text-base font-bold text-amber-950 hover:bg-amber-300 disabled:cursor-default disabled:opacity-40"
      >
        {isSure
          ? isHidden
            ? 'Really? The drape comes off now, for everyone'
            : 'Really? Everyone will see it'
          : 'Spin the wheel'}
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
        {isHidden && live.slop?.wheel?.is_covered
          ? `Only admins can read them until ${shownAt}, when the drape comes off.`
          : 'Everyone in the house can read them.'}
      </p>
    {/if}
  </div>
</dialog>
