<script lang="ts">
  import { lookUpVideo } from './karaoke';
  import {
    currentNights,
    dateOf,
    filmOf,
    filmUrl,
    fromField,
    isShowing,
    MAX_AHEAD_SECS,
    MAX_NIGHTS,
    MAX_NOTE_CHARS,
    MAX_TITLE_CHARS,
    MIN_AHEAD_SECS,
    nextEvening,
    toField,
    type MovieNight,
    type Plan
  } from './movie-nights';
  import MovieTicket from './MovieTicket.svelte';

  type Props = {
    /** The next one first */
    nights: MovieNight[];
    ownUserId: string | undefined;
    /** Can change all of them */
    isAdmin: boolean;
    /** Whether the TV can play them by itself */
    hasLinks: boolean;
    onplan: (plan: Plan) => void;
    onchange: (id: number, plan: Plan) => void;
    oncancel: (id: number) => void;
    onhold: (id: number, isHeld: boolean) => void;
    onclose: () => void;
  };
  const {
    nights,
    ownUserId,
    isAdmin,
    hasLinks,
    onplan,
    onchange,
    oncancel,
    onhold,
    onclose
  }: Props = $props();

  let now = $state(Date.now() / 1000);
  $effect(() => {
    const interval = setInterval(() => (now = Date.now() / 1000), 1000);
    return () => clearInterval(interval);
  });
  let current = $derived(currentNights(nights, now));
  let own = $derived(
    current.find((night) => night.host.user_id === ownUserId && !isShowing(night, now))
  );

  let title = $state('');
  let note = $state('');
  let link = $state('');
  let film = $derived(filmOf(link));
  // What its owner says about playing it here
  let refused = $state<{ video: string; problem: string } | null>(null);
  $effect(() => {
    if (film?.site !== 'youtube') return;
    const { video } = film;
    void lookUpVideo(video).then(({ problem }) => {
      if (problem) refused = { video, problem };
    });
  });
  let linkProblem = $derived.by(() => {
    if (!link.trim()) return null;
    if (!film) return 'Only a Twitch channel or a YouTube video, by its link.';
    return film.site === 'youtube' && refused?.video === film.video ? refused.problem : null;
  });
  let startsAt = $state(toField(nextEvening(Date.now() / 1000)));
  // The one we change, null for a new one
  let changedId = $state<number | null>(null);
  let changed = $derived(current.find(({ id }) => id === changedId));
  // Asked twice
  let cancelling = $state<number | null>(null);
  let time = $derived(fromField(startsAt));
  let hasMoved = $derived(!changed || toField(changed.starts_at) !== startsAt);
  let isInTime = $derived(
    !hasMoved || (time >= now + MIN_AHEAD_SECS && time <= now + MAX_AHEAD_SECS)
  );
  let isFormShown = $derived(changed ? true : !own && current.length < MAX_NIGHTS);

  let canSubmit = $derived(isInTime && title.trim() !== '' && !linkProblem);

  function reset() {
    changedId = null;
    [title, note, link, startsAt] = ['', '', '', toField(nextEvening(Date.now() / 1000))];
  }
  function change(night: MovieNight) {
    changedId = night.id;
    [title, note, startsAt] = [night.title, night.note, toField(night.starts_at)];
    link = night.link ? filmUrl(night.link) : '';
  }
  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    const starts_at = changed && !hasMoved ? changed.starts_at : time;
    const plan = { title: title.trim(), note: note.trim(), link: film, starts_at };
    if (changed) onchange(changed.id, plan);
    else onplan(plan);
    reset();
  }
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="nights-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-3xl rounded-lg border-4 border-[#c9973a] bg-[#3a0a12] text-sm text-amber-50 shadow-2xl backdrop:bg-black/50"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-center justify-between gap-6">
      <h2 id="nights-title" class="text-2xl font-extrabold">Movie nights</h2>
      <button onclick={onclose} class="cursor-pointer text-xs hover:underline">Close</button>
    </div>

    {#if current.length > 0}
      <ul class="grid gap-3 sm:grid-cols-2">
        {#each current as night (night.id)}
          <li>
            <MovieTicket {night} {ownUserId} {onhold}>
              {#if night.host.user_id === ownUserId || isAdmin}
                <div class="flex justify-end gap-3 text-xs">
                  {#if !isShowing(night, now)}
                    <button onclick={() => change(night)} class="cursor-pointer hover:underline">
                      Change
                    </button>
                  {/if}
                  <button
                    onclick={() => {
                      if (cancelling === night.id) oncancel(night.id);
                      cancelling = cancelling === night.id ? null : night.id;
                    }}
                    class="cursor-pointer hover:underline"
                  >
                    {#if cancelling === night.id}
                      Really?
                    {:else}
                      {isShowing(night, now) ? "It's over" : 'Cancel it'}
                    {/if}
                  </button>
                </div>
              {/if}
            </MovieTicket>
          </li>
        {/each}
      </ul>
      <p class="text-xs text-amber-100/80">
        Whoever has a ticket is called on Discord 10 minutes before, and when it starts. Tickets are
        free.
      </p>
    {/if}

    {#if isFormShown}
      <form onsubmit={submit} class="flex flex-col gap-3 rounded bg-black/25 p-3 *:shrink-0">
        <h3 class="text-base font-bold">
          {changed ? `Change “${changed.title}”` : 'Plan one'}
        </h3>
        <label class="flex flex-col gap-1">
          What are we watching?
          <!-- svelte-ignore a11y_autofocus -->
          <input
            bind:value={title}
            maxlength={MAX_TITLE_CHARS}
            required
            autofocus={current.length === 0}
            placeholder="A film, a game jam, anything to watch together"
            class="rounded border border-amber-200/30 bg-black/30 p-2 text-base"
          />
        </label>
        <label class="flex flex-col gap-1">
          When does it start?
          <input
            type="datetime-local"
            bind:value={startsAt}
            min={toField(now)}
            max={toField(now + MAX_AHEAD_SECS)}
            required
            aria-describedby="nights-time"
            class="rounded border border-amber-200/30 bg-black/30 p-2 text-base scheme-dark"
          />
          <span id="nights-time" class="text-xs {isInTime ? 'text-amber-100/80' : 'text-red-300'}">
            {isInTime
              ? 'On your clock. Everyone sees it on theirs.'
              : 'In 6 minutes at the earliest, and within 3 months.'}
          </span>
        </label>
        <label class="flex flex-col gap-1">
          A note, if you like
          <input
            bind:value={note}
            maxlength={MAX_NOTE_CHARS}
            placeholder="Its trailer, or what to bring"
            class="rounded border border-amber-200/30 bg-black/30 p-2 text-base"
          />
        </label>
        {#if hasLinks}
          <label class="flex flex-col gap-1">
            A Twitch or YouTube link, if you like
            <input
              bind:value={link}
              type="url"
              placeholder="https://www.twitch.tv/…"
              aria-describedby="nights-link"
              aria-invalid={linkProblem !== null}
              class="rounded border border-amber-200/30 bg-black/30 p-2 text-base"
            />
            <span
              id="nights-link"
              class="text-xs {linkProblem ? 'text-red-300' : 'text-amber-100/80'}"
            >
              {linkProblem ??
                'The TV of the cinema plays it by itself when it starts, instead of what is on.'}
            </span>
          </label>
        {/if}
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span class="text-amber-100/80">
            {changed
              ? 'If the time changes, whoever has a ticket is told on Discord.'
              : film
                ? 'It gets posted on Discord.'
                : 'It gets posted on Discord. You play it: stream or share your screen on the TV of the cinema.'}
          </span>
          <span class="ml-auto flex gap-2">
            {#if changed}
              <button
                type="button"
                onclick={reset}
                class="cursor-pointer rounded px-3 py-1.5 text-sm hover:bg-white/10"
              >
                Never mind
              </button>
            {/if}
            <button
              disabled={!canSubmit}
              class="cursor-pointer rounded bg-amber-400 px-3 py-1.5 text-sm font-semibold text-amber-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {changed ? 'Save' : '🎬 Put it on the marquee'}
            </button>
          </span>
        </div>
      </form>
    {:else}
      <p class="text-amber-100/80">
        {#if own}
          Yours is on {dateOf(own)}. You can plan another one once it has started.
        {:else}
          {MAX_NIGHTS} are planned already. Come back after the next one to plan yours.
        {/if}
      </p>
    {/if}
  </div>
</dialog>
