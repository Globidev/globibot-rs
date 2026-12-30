<script lang="ts">
  // Up close, what the board of the Slop-Off shows: every check-in, the games, and the vote
  import { untrack } from 'svelte';
  import {
    awaitedRule,
    MAX_BETS,
    oddsOf,
    ownBets,
    gameOf,
    nextStep,
    playersOf,
    rulesOf,
    slopImage,
    slopVideo,
    THROWS,
    winnerOf,
    type followSlopOff,
    type SlopEntry,
    type SlopMedia
  } from './slop-live.svelte';
  import {
    checkInOf,
    hostOf,
    isVoteOpen,
    isVoteOver,
    MAX_RULE_LENGTH,
    RULES,
    SLOP_STEPS,
    slopNow,
    slopStep,
    VOTE
  } from './slop-off';

  type Props = {
    live: ReturnType<typeof followSlopOff>;
    ownUserId: string | undefined;
    /** Null until we know */
    chips: number | null;
    /** Whose game to start with, by user. Null for all of them */
    first: string | null;
    onclose: () => void;
  };
  const { live, ownUserId, chips, first, onclose }: Props = $props();

  const BETS = [10, 50, 100];
  const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';

  let now = $state(slopNow() / 1000);
  $effect(() => {
    const interval = setInterval(() => (now = slopNow() / 1000), 1000);
    return () => clearInterval(interval);
  });
  let slop = $derived(live.slop);
  let entries = $derived(slop?.is_admin ? slop.entries : playersOf(slop));
  // Only where it opens
  let openId = $state(untrack(() => first));
  let open = $derived(entries.find(({ member }) => member.user_id === openId) ?? null);
  let large = $state<SlopMedia | null>(null);
  let winner = $derived(winnerOf(slop));
  let canVote = $derived(isVoteOpen(now) && !winner);
  let problem = $state('');
  // Asked twice
  let crowning = $state<string | null>(null);
  let step = $derived(slopStep(now));
  let next = $derived(nextStep(slop, now));
  let awaited = $derived(awaitedRule(slop, now));
  let rules = $derived(rulesOf(slop));
  // What the admin is about to announce, by index in `RULES`
  let drafts = $state(RULES.map(() => ''));
  // Asked twice too
  let announcing = $state<number | null>(null);
  const clock = (at: number) =>
    new Date(at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  async function vote(id: string) {
    problem = (await live.vote(id)) ? '' : "Your vote wasn't counted. Is the vote still open?";
  }
  async function crown(id: string | null) {
    if (crowning !== (id ?? '')) {
      crowning = id ?? '';
      return;
    }
    crowning = null;
    problem = (await live.crown(id)) ? '' : "That didn't work. Try again.";
  }
  async function announce(kind: number) {
    if (announcing !== kind) {
      announcing = kind;
      return;
    }
    announcing = null;
    const isAnnounced = await live.announce(kind, drafts[kind]);
    problem = isAnnounced ? '' : "It wasn't announced. Try again.";
    if (isAnnounced) drafts[kind] = '';
  }
  async function takeBack(kind: number) {
    problem = (await live.announce(kind, null)) ? '' : "That didn't work. Try again.";
  }
  // Until the vote opens. Who names the winner can't
  let isBetting = $derived(
    step < VOTE && !winner && slop?.is_admin === false && slop.own_won !== undefined
  );
  let betLeft = $derived(MAX_BETS - ownBets(slop));
  async function bet(id: string, amount: number) {
    problem = (await live.bet(id, amount)) ? '' : "You couldn't bet. Do you have enough chips?";
  }
  async function hide({ member, is_hidden }: SlopEntry) {
    problem = (await live.hide(member.user_id, !is_hidden)) ? '' : "That didn't work. Try again.";
  }
  const pictureOf = ({ posts }: SlopEntry) =>
    posts.findLast(({ media }) => media.length > 0)?.media[0] ?? null;
</script>

{#snippet picture(media: SlopMedia, small: boolean, className: string)}
  <span class="relative block">
    <img
      src={slopImage(media, small)}
      width={media.width}
      height={media.height}
      alt=""
      loading="lazy"
      class="rounded bg-black/40 object-contain {className}"
    />
    {#if media.is_video}
      <span
        class="absolute inset-0 m-auto flex size-10 items-center justify-center rounded-full bg-black/70"
        ><span class="icon-[mdi--play] size-6"></span><span class="sr-only">Video</span></span
      >
    {/if}
  </span>
{/snippet}

{#snippet actions(entry: SlopEntry)}
  {@const id = entry.member.user_id}
  {@const game = gameOf(entry)}
  {#if game}
    <!-- eslint-disable svelte/no-navigation-without-resolve -->
    <a
      href={game}
      target="_blank"
      rel="external noopener noreferrer"
      title={game}
      class="truncate rounded bg-fuchsia-500 px-3 py-1.5 text-center font-semibold hover:bg-fuchsia-400"
    >
      🎮 Play it on {hostOf(game)}
    </a>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  {/if}
  <div class="flex flex-wrap items-center gap-2">
    {#each THROWS as emoji, kind (emoji)}
      <button
        onclick={() => live.throwAt(id, kind)}
        aria-label="Throw {emoji} at the game of {entry.member.username}"
        class="cursor-pointer rounded bg-white/10 px-2.5 py-1.5 tabular-nums hover:bg-white/20 active:scale-95"
      >
        {emoji}
        {entry.thrown[kind]}
      </button>
    {/each}
    {#if entry.votes !== null}
      <span class="font-semibold">🗳️ {entry.votes}</span>
    {/if}
    {#if canVote && id !== ownUserId && !entry.is_hidden}
      <button
        onclick={() => vote(id)}
        aria-pressed={slop?.own_vote === id}
        class="ml-auto cursor-pointer rounded px-3 py-1.5 font-semibold {slop?.own_vote === id
          ? 'bg-emerald-500 text-emerald-950'
          : 'bg-amber-400 text-amber-950 hover:bg-amber-300'}"
      >
        {slop?.own_vote === id ? '✓ Your vote' : '🗳️ Vote'}
      </button>
    {/if}
  </div>
  {#if slop && entry.bets !== undefined && (isBetting || entry.bets > 0) && !entry.is_hidden}
    {@const odds = oddsOf(slop, entry)}
    <div class="flex flex-wrap items-center gap-2 text-xs">
      <span class="text-amber-200 tabular-nums">
        {[`🪙 ${entry.bets}`, odds && `pays ×${odds.toFixed(1)}`].filter(Boolean).join(' · ')}
        {#if entry.own_bet}<b>· yours: {entry.own_bet}</b>{/if}
      </span>
      {#if isBetting}
        <span class="ml-auto flex gap-1" role="group" aria-label="Bet on {entry.member.username}">
          {#each BETS as amount (amount)}
            <button
              onclick={() => bet(id, amount)}
              disabled={amount > (chips ?? 0) || amount > betLeft}
              aria-label="Bet {amount} chips on {entry.member.username}"
              class="cursor-pointer rounded bg-white/10 px-2 py-1 tabular-nums enabled:hover:bg-white/20 disabled:cursor-default disabled:opacity-40"
            >
              +{amount}
            </button>
          {/each}
        </span>
      {/if}
    </div>
  {/if}
  {#if slop?.is_admin}
    <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fuchsia-200">
      {#if step >= 6 && !entry.is_hidden && winner !== entry}
        <button onclick={() => crown(id)} class="cursor-pointer underline">
          {crowning === id ? 'Really? Everyone will see it' : '🏆 Name as the winner'}
        </button>
      {/if}
      <button onclick={() => hide(entry)} class="cursor-pointer underline">
        {entry.is_hidden ? 'Is a player' : 'Not a player, hide it'}
      </button>
    </div>
  {/if}
{/snippet}

{#snippet name({ member, is_hidden }: SlopEntry)}
  <img src={member.avatar_url ?? DEFAULT_AVATAR} alt="" class="size-7 rounded-full" />
  <span class="min-w-0 truncate font-bold">{member.username}</span>
  {#if winner?.member.user_id === member.user_id}<span>🏆</span>{/if}
  {#if is_hidden}<span class="text-xs text-fuchsia-200">(hidden)</span>{/if}
{/snippet}

<!-- The links are to Discord, and to the games -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  oncancel={(event) => {
    // Escape goes back first
    if (!large && !open) return;
    event.preventDefault();
    if (large) large = null;
    else openId = null;
  }}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-labelledby="slop-title"
  class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-5xl rounded-lg border-2 border-fuchsia-500 bg-linear-to-br from-[#1e1040] to-[#4a1450] text-sm text-white shadow-2xl backdrop:bg-black/60"
>
  <div class="flex flex-col gap-4 p-4 sm:p-6">
    <div class="flex items-start justify-between gap-6">
      <div>
        <h2 id="slop-title" class="text-2xl font-extrabold">
          {open ? open.member.username : 'The Slop-Off'}
        </h2>
        <p class="text-fuchsia-200" role="status">
          {#if winner}
            🏆 {winner.member.username} wins the Slop-Off, with {winner.votes ?? 0}
            {winner.votes === 1 ? 'vote' : 'votes'} in the house.
          {:else if canVote}
            The vote is open until {clock(SLOP_STEPS[7].at)}. {slop?.votes ?? 0} so far. You can change
            yours until then.
          {:else if isVoteOver(now)}
            The vote is over, the winner comes next.
          {:else if awaited}
            {awaited.name}: any moment now.
          {:else if next}
            Next: {next.name}, at {clock(next.at)}. {next.todo}.
          {/if}
        </p>
      </div>
      <div class="flex shrink-0 gap-4 text-xs">
        {#if open || large}
          <button
            onclick={() => (large ? (large = null) : (openId = null))}
            class="cursor-pointer hover:underline">Back</button
          >
        {/if}
        <button onclick={onclose} class="cursor-pointer hover:underline">Close</button>
      </div>
    </div>
    {#if problem}<p role="alert" class="text-amber-300">{problem}</p>{/if}
    {#if rules.length > 0 && !large}
      <ul class="flex flex-wrap gap-2">
        {#each rules as { icon, name, text } (name)}
          <li class="rounded bg-amber-400 px-3 py-1.5 wrap-anywhere text-amber-950">
            {icon}
            {name}: <b>{text}</b>
          </li>
        {/each}
      </ul>
    {/if}
    {#if slop?.is_admin && slop.rules && !open && !large && step < 6}
      <section class="flex flex-col gap-3 rounded-lg border border-fuchsia-400/50 p-3">
        <h3 class="font-semibold">
          Announce to the house
          <span class="text-xs font-normal text-fuchsia-200">(only admins see this)</span>
        </h3>
        {#each RULES as { icon, name }, kind (name)}
          {@const isTold = slop.rules[kind] !== null}
          <form
            onsubmit={(event) => {
              event.preventDefault();
              void announce(kind);
            }}
            class="flex flex-wrap items-center gap-2"
          >
            <label for="slop-rule-{kind}" class="w-36">{icon} {name}</label>
            <input
              id="slop-rule-{kind}"
              bind:value={drafts[kind]}
              oninput={() => (announcing = null)}
              onkeydown={(event) => {
                // Held down, it would confirm by itself
                if (event.key === 'Enter' && event.repeat) event.preventDefault();
              }}
              maxlength={MAX_RULE_LENGTH}
              autocomplete="off"
              placeholder={isTold ? 'Something else instead' : 'What every game must have'}
              class="min-w-48 flex-1 rounded border border-white/30 bg-black/40 px-2 py-1.5"
            />
            <button
              disabled={!drafts[kind].trim()}
              class="cursor-pointer rounded bg-amber-400 px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-300 disabled:cursor-default disabled:opacity-40"
            >
              {announcing === kind ? 'Really? Everyone will see it' : '📣 Announce'}
            </button>
            {#if isTold}
              <button
                type="button"
                onclick={() => takeBack(kind)}
                class="cursor-pointer text-xs text-fuchsia-200 underline">Take it back</button
              >
            {/if}
          </form>
        {/each}
      </section>
    {/if}

    {#if large}
      {#if large.is_video}
        <!-- Made by players during the evening, there are no captions -->
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          src={slopVideo(large)}
          poster={slopImage(large, false)}
          controls
          autoplay
          class="mx-auto max-h-[70dvh] max-w-full rounded bg-black"
        ></video>
      {:else}
        {@render picture(large, false, 'mx-auto max-h-[70dvh] w-auto max-w-full')}
      {/if}
    {:else if open}
      {@render actions(open)}
      {#each open.posts.toReversed() as post (post.id)}
        <section class="flex flex-col gap-2 rounded-lg bg-black/25 p-3">
          <h3 class="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold">
            {checkInOf(post.at)}
            <span class="text-xs font-normal text-fuchsia-200">
              {clock(post.at)} ·
              <a href={post.link} target="_blank" rel="noreferrer" class="underline">On Discord</a>
            </span>
          </h3>
          {#if post.text}<p class="wrap-anywhere">{post.text}</p>{/if}
          {#if post.links.length > 0 || post.has_file}
            <p class="flex flex-wrap gap-2">
              {#each post.links as link (link)}
                <a
                  href={link}
                  target="_blank"
                  rel="external noopener noreferrer"
                  title={link}
                  class="rounded bg-fuchsia-500 px-3 py-1.5 font-semibold hover:bg-fuchsia-400"
                >
                  🎮 {hostOf(link)}
                </a>
              {/each}
              {#if post.has_file}
                <a
                  href={post.link}
                  target="_blank"
                  rel="noreferrer"
                  class="rounded bg-white/10 px-3 py-1.5 hover:bg-white/20"
                >
                  📦 A file, on Discord
                </a>
              {/if}
            </p>
          {/if}
          {#if post.media.length > 0}
            <ul class="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {#each post.media as media (media.id)}
                <li>
                  <button
                    onclick={() => (large = media)}
                    aria-label="See it bigger"
                    class="w-full cursor-pointer hover:brightness-125"
                  >
                    {@render picture(media, true, 'aspect-video h-auto w-full')}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/each}
    {:else if entries.length === 0}
      <ol class="flex flex-col gap-2">
        {#each SLOP_STEPS as { at, name, todo }, i (at)}
          <li class="flex gap-4 rounded bg-black/25 p-2 {i < step ? 'opacity-50' : ''}">
            <span class="font-bold tabular-nums {i === step ? 'text-amber-300' : ''}">
              {clock(at)}
            </span>
            <span>
              <b>{name}</b><br />{rules.find((rule) => rule.step === i)?.text ?? todo}
            </span>
          </li>
        {/each}
      </ol>
      <p class="text-fuchsia-200">
        What players post in the submissions channel on Discord shows up here within seconds.
      </p>
    {:else}
      {#if isBetting}
        <p class="text-amber-200">
          🪙 Bet chips on who wins, until the vote opens at {clock(SLOP_STEPS[VOTE].at)}. Everyone
          who bet on the winner shares the pot. Bets can't be taken back. You have {chips ?? 0} chips,
          and can bet {betLeft} more.
        </p>
      {:else if slop?.own_won != null && ownBets(slop) > 0}
        <p class="text-amber-200">
          🪙 Your bets gave you {slop.own_won} chips, of the {ownBets(slop)} you put in.
        </p>
      {/if}
      <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {#each entries as entry (entry.member.user_id)}
          {@const media = pictureOf(entry)}
          <li class="flex flex-col gap-2 rounded-lg bg-black/25 p-3">
            <button
              onclick={() => (openId = entry.member.user_id)}
              class="flex cursor-pointer flex-col gap-2 text-left hover:brightness-125"
            >
              {#if media}
                {@render picture(media, true, 'aspect-video h-auto w-full')}
              {:else}
                <span
                  class="flex aspect-video items-center justify-center rounded bg-black/40 text-5xl"
                  >🎮</span
                >
              {/if}
              <span class="flex items-center gap-2">
                {@render name(entry)}
                <span class="ml-auto shrink-0 text-xs text-fuchsia-200">
                  {checkInOf(entry.posts.at(-1)!.at)}
                </span>
              </span>
            </button>
            {@render actions(entry)}
          </li>
        {/each}
      </ul>
    {/if}
    {#if slop?.is_admin && winner}
      <button onclick={() => crown(null)} class="self-start text-xs text-fuchsia-200 underline">
        {crowning === '' ? 'Really?' : 'The winner was a mistake, take it back'}
      </button>
    {/if}
  </div>
</dialog>
