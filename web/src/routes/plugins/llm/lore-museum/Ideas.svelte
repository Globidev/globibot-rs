<script lang="ts">
  import { DEFAULT_AVATAR } from './preview';
  import { MAX_IDEA_CHARS, MAX_NEW_IDEAS, PAPERS, type Idea, type IdeaStatus } from './ideas';

  type Props = {
    /** Sorted */
    ideas: Idea[];
    ownUserId: string | undefined;
    /** For the admin */
    canAnswer: boolean;
    onsuggest: (text: string) => void;
    onvote: (id: number, isWanted: boolean) => void;
    onanswer: (id: number, status: IdeaStatus, note: string) => void;
    onremove: (id: number) => void;
    onclose: () => void;
  };
  const { ideas, ownUserId, canAnswer, onsuggest, onvote, onanswer, onremove, onclose }: Props =
    $props();

  const STATUSES: { status: IdeaStatus; name: string }[] = [
    { status: 'planned', name: '🛠️ Planned' },
    { status: 'new', name: '💡 Ideas' },
    { status: 'done', name: '⭐ Done' },
    { status: 'declined', name: '🕊️ Not this time' }
  ];

  let text = $state('');
  // What the admin has to say, by id
  let notes = $state<Record<number, string>>({});
  // Asked twice
  let removing = $state<number | null>(null);
  let waiting = $derived(
    ideas.filter(({ member, status }) => member.user_id === ownUserId && status === 'new').length
  );
  let isFull = $derived(waiting >= MAX_NEW_IDEAS);

  function suggest(event: SubmitEvent) {
    event.preventDefault();
    if (isFull || !text.trim()) return;
    onsuggest(text.trim());
    text = '';
  }
</script>

{#snippet answerButton(idea: Idea, status: IdeaStatus, name: string)}
  <button
    onclick={() => onanswer(idea.id, status, notes[idea.id] ?? idea.note)}
    class="cursor-pointer rounded bg-black/10 px-2 py-1 hover:bg-black/20"
  >
    {name}
  </button>
{/snippet}

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="ideas-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-4xl rounded-lg border-8 border-[#6b4226] bg-[#c39867] text-sm text-[#2b2118] shadow-2xl backdrop:bg-black/50"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-center justify-between gap-6">
      <h2 id="ideas-title" class="text-2xl font-extrabold">What should we build next?</h2>
      <button onclick={onclose} class="cursor-pointer text-xs hover:underline">Close</button>
    </div>

    <form onsubmit={suggest} class="flex flex-col gap-2 rounded bg-[#fffbeb] p-3 shadow-md">
      <label for="idea" class="font-semibold">Your idea for the house</label>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea
        id="idea"
        bind:value={text}
        maxlength={MAX_IDEA_CHARS}
        rows="2"
        autofocus
        disabled={isFull}
        placeholder={isFull ? '' : 'A bigger pigeon?'}
        onkeydown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }}
        class="w-full resize-none rounded border border-[#cdb98f] bg-white p-2 text-base disabled:bg-black/5"
      ></textarea>
      <div class="flex items-center justify-between gap-4 text-xs">
        <span>
          {#if isFull}
            {MAX_NEW_IDEAS} of yours are waiting for an answer. Take one back to pin another.
          {:else}
            {text.length}/{MAX_IDEA_CHARS}
          {/if}
        </span>
        <button
          disabled={isFull || !text.trim()}
          class="shrink-0 cursor-pointer rounded bg-[#6b4226] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#87542f] disabled:cursor-not-allowed disabled:opacity-40"
        >
          📌 Pin it
        </button>
      </div>
    </form>

    {#each STATUSES as { status, name } (status)}
      {@const shown = ideas.filter((idea) => idea.status === status)}
      {#if shown.length > 0}
        <section class="flex flex-col gap-2">
          <h3 class="text-base font-bold">{name}</h3>
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {#each shown as idea (idea.id)}
              {@const isOwn = idea.member.user_id === ownUserId}
              {@const isWanted = idea.votes.includes(ownUserId ?? '')}
              {@const isOpen = status === 'new' || status === 'planned'}
              <li
                style:background-color={PAPERS[idea.id % PAPERS.length]}
                class="flex flex-col gap-2 p-3 shadow-md {status === 'declined'
                  ? 'opacity-80'
                  : ''}"
              >
                <p class="font-serif text-base break-words">{idea.text}</p>
                {#if idea.note}
                  <p class="text-xs break-words italic">
                    {status === 'done' ? `Came with version ${idea.note}` : `“${idea.note}”`}
                  </p>
                {/if}
                <div class="mt-auto flex items-center justify-between gap-2 text-xs">
                  <span class="flex min-w-0 items-center gap-1.5 font-semibold text-black/60">
                    <img
                      src={idea.member.avatar_url ?? DEFAULT_AVATAR}
                      alt=""
                      class="size-6 shrink-0 rounded-full ring-2 ring-white"
                    />
                    <span class="truncate">{idea.member.username}</span>
                    {#if canAnswer}<span class="font-normal">#{idea.id}</span>{/if}
                  </span>
                  <span class="flex shrink-0 items-center gap-2">
                    {#if (isOwn && isOpen) || canAnswer}
                      <button
                        onclick={() => {
                          if (removing === idea.id) onremove(idea.id);
                          removing = removing === idea.id ? null : idea.id;
                        }}
                        class="cursor-pointer hover:underline"
                      >
                        {removing === idea.id ? 'Really?' : isOwn ? 'Take back' : 'Remove'}
                      </button>
                    {/if}
                    {#if isOpen}
                      <button
                        onclick={() => onvote(idea.id, !isWanted)}
                        disabled={isOwn}
                        aria-pressed={isWanted}
                        aria-label="I want this too"
                        title={isOwn ? 'How many others want it' : 'I want this too'}
                        class="cursor-pointer rounded-full px-2.5 py-1 font-bold tabular-nums disabled:cursor-default {isWanted
                          ? 'bg-[#6b4226] text-white'
                          : 'bg-black/10 enabled:hover:bg-black/20'}"
                      >
                        👍 {idea.votes.length}
                      </button>
                    {/if}
                  </span>
                </div>
                {#if canAnswer && status !== 'done'}
                  <div class="flex flex-wrap gap-1.5 border-t border-black/15 pt-2 text-xs">
                    <input
                      aria-label="Your answer"
                      placeholder="Your answer, if any"
                      maxlength={MAX_IDEA_CHARS}
                      value={notes[idea.id] ?? idea.note}
                      oninput={(event) => (notes[idea.id] = event.currentTarget.value)}
                      class="w-full rounded border border-black/20 bg-white/70 px-2 py-1"
                    />
                    {@render answerButton(idea, 'planned', 'Planned')}
                    {@render answerButton(idea, 'declined', 'Not this time')}
                    {#if status !== 'new'}
                      {@render answerButton(idea, 'new', 'Back to ideas')}
                    {/if}
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/each}
    {#if ideas.length === 0}
      <p class="py-6 text-center font-semibold">Nobody has had an idea yet. Be the first.</p>
    {/if}
  </div>
</dialog>
