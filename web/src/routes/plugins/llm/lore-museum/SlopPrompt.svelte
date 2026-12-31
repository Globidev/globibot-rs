<script lang="ts">
  // The terminal on the wall next to the TV, to type in it. Everyone reads what's said there
  import { MAX_PROMPT_CHARS, typedPart, type followSlopOff } from './slop-live.svelte';

  type Props = {
    live: ReturnType<typeof followSlopOff>;
    ownUserId: string | undefined;
    onclose: () => void;
  };
  const { live, ownUserId, onclose }: Props = $props();

  let prompt = $derived(live.prompt);
  let lines = $derived(prompt?.lines ?? []);
  let isWaiting = $derived(
    lines.some(({ member, answer }) => member.user_id === ownUserId && answer === null)
  );
  let canType = $derived(
    prompt !== null && prompt.is_open && prompt.own_left > 0 && prompt.left > 0
  );
  let text = $state('');
  let problem = $state('');
  let now = $state(performance.now());
  $effect(() => {
    const interval = setInterval(() => (now = performance.now()), 50);
    return () => clearInterval(interval);
  });

  let log = $state<HTMLElement>();
  let typed = $derived(lines.reduce((sum, line) => sum + typedPart(line, now).length, 0));
  // The last line is always there to be seen
  $effect(() => {
    void typed;
    if (log) log.scrollTop = log.scrollHeight;
  });

  async function ask(event: SubmitEvent) {
    event.preventDefault();
    const asked = text.trim();
    if (!asked || isWaiting || !canType) return;
    text = '';
    problem = (await live.ask(asked)) ?? '';
    // Not lost, unless they typed something else
    if (problem) text ||= asked;
  }
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="slop-prompt-title"
  class="m-auto w-[calc(100vw-1.5rem)] max-w-3xl overflow-hidden rounded-lg border-2 border-[#a855f7] bg-[#120c22] font-mono text-sm text-[#e9d5ff] shadow-2xl backdrop:bg-black/50"
>
  <div class="flex h-[min(80dvh,40rem)] flex-col">
    <div class="flex items-center gap-3 bg-[#3b2368] px-4 py-2">
      <span aria-hidden="true" class="flex gap-1.5">
        <span class="size-3 rounded-full bg-red-400"></span>
        <span class="size-3 rounded-full bg-amber-400"></span>
        <span class="size-3 rounded-full bg-green-400"></span>
      </span>
      <h2 id="slop-prompt-title" class="font-bold">SLOP-1</h2>
      {#if prompt}
        <span class="text-xs text-[#d8b4fe]">
          {prompt.own_left} left for you, {prompt.left} for everyone
        </span>
      {/if}
      <button onclick={onclose} class="ml-auto cursor-pointer text-xs hover:underline">Close</button
      >
    </div>

    <div bind:this={log} class="flex-1 overflow-y-auto p-4 leading-relaxed" role="log">
      <p class="mb-4 text-[#9ca3af]">
        SLOP-1, the cheapest model in stock. Everyone in the house reads what's said here.
      </p>
      {#each lines as line (line.id)}
        <div class="mb-4 break-words">
          <p>
            <span class="font-bold text-[#c084fc]">{line.member.username}&gt;</span>
            {line.text}
          </p>
          <p class="text-green-400">{typedPart(line, now)}</p>
        </div>
      {/each}
    </div>

    <form onsubmit={ask} class="border-t-2 border-[#3b2368] px-4 py-3">
      <label class="flex items-center gap-2 text-base">
        <span aria-hidden="true" class="font-bold text-amber-400">&gt;</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          bind:value={text}
          maxlength={MAX_PROMPT_CHARS}
          autofocus
          autocomplete="off"
          disabled={!canType}
          aria-label="What you type in the terminal"
          placeholder={canType ? 'make the pigeon multiplayer' : ''}
          class="w-full bg-transparent text-amber-100 caret-amber-400 outline-none placeholder:text-[#6b5a8e]"
        />
      </label>
      <p class="mt-1 min-h-4 text-xs text-[#d8b4fe]" role="status">
        {#if problem}
          {problem}
        {:else if !prompt}
          The terminal doesn't answer.
        {:else if !prompt.is_open}
          It boots on the day of the Slop-Off, Saturday, January 2.
        {:else if prompt.left === 0}
          The whole budget is gone. It was beautiful.
        {:else if prompt.own_left === 0}
          You've used all of yours. Whisper your ideas to someone else.
        {:else if isWaiting}
          Thinking…
        {:else}
          Enter to send
        {/if}
      </p>
    </form>
  </div>
</dialog>
