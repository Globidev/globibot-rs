<script lang="ts">
  import { untrack } from 'svelte';
  import { PAPERS } from './ideas';
  import { DEFAULT_AVATAR } from './preview';
  import { MAX_RESOLUTION_CHARS, RESOLUTION_YEAR, type Resolution } from './resolutions';
  import { shuffled } from './starboard';

  type Props = {
    resolutions: Resolution[];
    ownUserId: string | undefined;
    /** They can remove the ones of others */
    isAdmin: boolean;
    onwrite: (text: string) => void;
    onremove: (userId: string) => void;
    onclose: () => void;
  };
  const { resolutions, ownUserId, isAdmin, onwrite, onremove, onclose }: Props = $props();

  let own = $derived(resolutions.find(({ member }) => member.user_id === ownUserId));
  let text = $state(untrack(() => own?.text ?? ''));
  // Asked twice
  let removing = $state<string | null>(null);
  let canWrite = $derived(text.trim() !== '' && text.trim() !== own?.text);

  function write(event: SubmitEvent) {
    event.preventDefault();
    if (canWrite) onwrite(text.trim());
  }
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="resolutions-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-4xl rounded-lg border-8 border-[#c8962a] bg-[#1b1440] text-sm text-[#2b2118] shadow-2xl backdrop:bg-black/50"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-center justify-between gap-6 text-[#f2b632]">
      <h2 id="resolutions-title" class="text-2xl font-extrabold">
        Our resolutions for {RESOLUTION_YEAR}
      </h2>
      <button onclick={onclose} class="cursor-pointer text-xs hover:underline">Close</button>
    </div>

    <form onsubmit={write} class="flex flex-col gap-2 rounded bg-[#fffbeb] p-3 shadow-md">
      <label for="resolution" class="font-semibold">
        {own ? 'Your resolution' : `In ${RESOLUTION_YEAR}, I will…`}
      </label>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea
        id="resolution"
        bind:value={text}
        maxlength={MAX_RESOLUTION_CHARS}
        rows="2"
        autofocus
        placeholder="Eat fewer doners. Or more."
        onkeydown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }}
        class="w-full resize-none rounded border border-[#cdb98f] bg-white p-2 text-base"
      ></textarea>
      <div class="flex items-center justify-between gap-4 text-xs">
        <span>
          {text.length}/{MAX_RESOLUTION_CHARS} · One each, signed with your name. You can change it later.
        </span>
        <button
          disabled={!canWrite}
          class="shrink-0 cursor-pointer rounded bg-[#1b1440] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#33287a] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {own ? '✍️ Change it' : '✍️ Sign it'}
        </button>
      </div>
    </form>

    <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {#each resolutions as { member, text: written } (member.user_id)}
        {@const isOwn = member.user_id === ownUserId}
        <li
          style:background-color={PAPERS[shuffled(member.user_id) % PAPERS.length]}
          class="flex flex-col gap-2 p-3 shadow-md {isOwn ? 'ring-4 ring-[#f2b632]' : ''}"
        >
          <p class="font-serif text-base break-words">{written}</p>
          <div class="mt-auto flex items-center justify-between gap-2 text-xs">
            <span class="flex min-w-0 items-center gap-1.5 font-semibold text-black/60">
              <img
                src={member.avatar_url ?? DEFAULT_AVATAR}
                alt=""
                class="size-6 shrink-0 rounded-full ring-2 ring-white"
              />
              <span class="truncate">{member.username}</span>
            </span>
            {#if isOwn || isAdmin}
              <button
                onclick={() => {
                  if (removing === member.user_id) {
                    onremove(member.user_id);
                    if (isOwn) text = '';
                  }
                  removing = removing === member.user_id ? null : member.user_id;
                }}
                class="shrink-0 cursor-pointer hover:underline"
              >
                {removing === member.user_id ? 'Really?' : isOwn ? 'Take back' : 'Remove'}
              </button>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
    {#if resolutions.length === 0}
      <p class="py-6 text-center font-semibold text-white">
        Nobody has promised anything yet. Go first.
      </p>
    {/if}
  </div>
</dialog>
