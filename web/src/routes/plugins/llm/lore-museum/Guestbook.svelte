<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Bedroom } from './bedrooms';
  import { splitEmojis, withEmojis, type Emojis, type ShownEmoji } from './chat-emojis';
  import { MAX_NOTE_CHARS, newNotes, PRESENTS } from './guestbook';

  type Props = {
    bedroom: Bedroom;
    ownUserId: string | undefined;
    emojis: Emojis;
    customEmoji: Snippet<[ShownEmoji, string]>;
    onwrite: (text: string, present: number | null) => void;
    onremove: (id: number) => void;
    /** We're the owner, and saw everything in it */
    onread: () => void;
    onclose: () => void;
  };
  const { bedroom, ownUserId, emojis, customEmoji, onwrite, onremove, onread, onclose }: Props =
    $props();

  const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

  let isOwn = $derived(bedroom.member.user_id === ownUserId);
  let notes = $derived((bedroom.guestbook ?? []).toReversed());
  // They're only new once, but stay marked until it's closed
  const readBefore = untrack(() => bedroom.read_until ?? 0);
  const isNew = (note: (typeof notes)[number]) =>
    isOwn && note.id > readBefore && note.by.user_id !== ownUserId;
  $effect(() => {
    if (isOwn && newNotes(bedroom).length > 0) onread();
  });

  let text = $state('');
  let present = $state<number | null>(null);
  let canLeave = $derived(text.trim() !== '' || present !== null);

  function leave(event: SubmitEvent) {
    event.preventDefault();
    if (!canLeave) return;
    onwrite(text, present);
    text = '';
    present = null;
  }
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="guestbook-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-xl rounded-lg border-8 border-[#1f3a5f] bg-[#f3ead7] text-sm text-[#2b2118] shadow-2xl backdrop:bg-black/50"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-center justify-between gap-6">
      <h2 id="guestbook-title" class="min-w-0 font-serif text-2xl font-semibold break-words">
        {isOwn ? 'Your guestbook' : `${bedroom.member.username}'s guestbook`}
      </h2>
      <button onclick={onclose} class="cursor-pointer text-xs text-[#6b5a45] hover:text-black">
        Close
      </button>
    </div>

    <form onsubmit={leave} class="flex flex-col gap-3 border-b border-[#cdb98f] pb-4">
      <input
        bind:value={text}
        maxlength={MAX_NOTE_CHARS}
        aria-label="Your note"
        placeholder={isOwn ? 'Answer your guests' : 'Leave a note'}
        autocomplete="off"
        class="rounded border border-[#8a5f3c] bg-white/50 px-3 py-2 font-serif text-base outline-none focus:border-[#1f3a5f] focus:bg-white/80"
      />
      <div class="flex flex-wrap items-center justify-between gap-3">
        {#if !isOwn}
          <div class="flex flex-wrap gap-1" role="group" aria-label="Add a present">
            {#each PRESENTS as { emoji, name }, i (name)}
              <button
                type="button"
                onclick={() => (present = present === i ? null : i)}
                title={name}
                aria-label={name}
                aria-pressed={present === i}
                class="grid size-8 cursor-pointer place-items-center rounded text-lg {present === i
                  ? 'bg-[#1f3a5f]'
                  : 'bg-[#e6d5b4] hover:bg-[#dcc79d]'}"
              >
                {emoji}
              </button>
            {/each}
          </div>
        {/if}
        <button
          disabled={!canLeave}
          class="ml-auto cursor-pointer rounded bg-[#1f3a5f] px-4 py-2 font-semibold text-white hover:bg-[#2c5185] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {present === null ? 'Write it' : 'Leave it'}
        </button>
      </div>
    </form>

    <ul class="flex flex-col gap-4">
      {#each notes as note (note.id)}
        <li class="flex items-start gap-3">
          {#if note.present !== null && PRESENTS[note.present]}
            <span
              role="img"
              aria-label={PRESENTS[note.present].name}
              title={PRESENTS[note.present].name}
              class="text-3xl leading-none">{PRESENTS[note.present].emoji}</span
            >
          {/if}
          <div class="min-w-0 flex-1">
            {#if note.text}
              <p class="font-serif text-lg break-words">
                {#each splitEmojis(withEmojis(note.text, emojis)) as part, i (i)}
                  {#if typeof part === 'string'}{part}{:else}
                    {@render customEmoji(part, 'size-6')}
                  {/if}
                {/each}
              </p>
            {:else if note.present !== null}
              <p class="font-serif text-lg italic">{PRESENTS[note.present]?.name}</p>
            {/if}
            <p class="text-xs text-[#6b5a45]">
              {note.by.username}, {DATE.format(note.at * 1000)}
              {#if isNew(note)}
                <span class="ml-1 rounded bg-[#b91c1c] px-1.5 py-0.5 font-semibold text-white">
                  New
                </span>
              {/if}
            </p>
          </div>
          {#if isOwn || note.by.user_id === ownUserId}
            <button
              onclick={() => onremove(note.id)}
              aria-label="Remove the note of {note.by.username}"
              class="cursor-pointer text-xs text-[#6b5a45] hover:text-black"
            >
              Remove
            </button>
          {/if}
        </li>
      {:else}
        <li class="py-6 text-center font-serif text-lg">
          {isOwn ? 'Nobody wrote in it yet.' : 'Nobody wrote in it yet. Be the first.'}
        </li>
      {/each}
    </ul>
  </div>
</dialog>
