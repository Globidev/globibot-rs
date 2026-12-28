<script lang="ts">
  import { onDestroy } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { afterNavigate, replaceState } from '$app/navigation';
  import { errorText } from '$lib/errorText';
  import { authStore, type DiscordMember } from '../../../../lib/stores/auth.svelte';
  import globibotLogo from '$lib/assets/globibot.webp';
  import type { Exhibit } from '../lore-museum/furniture';
  import type { Destination, MuseumContent } from '../lore-museum/scene';
  import HouseBanner from '../lore-museum/HouseBanner.svelte';
  import { connectVisitors } from '../lore-museum/visitors.svelte';

  type Props = {
    // Only the way into the house, for its own page
    isHouse?: boolean;
  };
  const { isHouse = false }: Props = $props();

  type Data = {
    lore_by_user: Record<string, UserLore>;
    suggestions_by_user: Record<string, UserLoreSuggestion[]>;
  };

  type UserLore = {
    member: DiscordMember;
    // Oldest first
    facts: LoreFact[];
  };

  type LoreSource = 'Web' | 'Command' | 'Chat' | 'Nightly';

  type LoreFact = {
    id: number;
    text: string;
    // Both null for older lore, from before facts
    suggested_by: DiscordMember | null;
    suggested_at: number | null;
    source: LoreSource | null;
    // Left out of the bot's prompt, still found by its lore tools
    outdated: boolean;
    // Its statue in the museum, picked by the bot a bit after the fact is added
    emoji: string | null;
  };

  type UserLoreSuggestion = {
    id: number;
    member: DiscordMember;
    suggestion: string;
    suggestion_by: DiscordMember;
    votes_by_user_id: Record<string, SuggestionVote>;
    // The fact it rewrites, null for a new fact
    fact_id: number | null;
    suggested_at: number | null;
    source: LoreSource | null;
  };

  type SuggestionVote = 'Up' | 'Down' | 'Omegalul';

  type Filter = 'all' | 'with_suggestions' | 'with_lore' | 'without_lore';

  // Same limit as /add-user-context
  const MAX_ADDITION_CHARS = 500;
  // Shown around their door in the museum
  const MAX_DOOR_EMOJIS = 6;
  const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';
  const OMEGALUL = 'https://cdn.discordapp.com/emojis/373119675829190656.webp?size=48';
  const SOURCES: Record<LoreSource, string> = {
    Web: 'on the web',
    Command: 'with a command',
    Chat: 'by the bot in chat',
    Nightly: 'by the nightly lore'
  };
  const VOTES: { vote: SuggestionVote; label: string }[] = [
    { vote: 'Up', label: '👍' },
    { vote: 'Down', label: '👎' },
    { vote: 'Omegalul', label: '' }
  ];

  let data = $state<Data | null>(null);
  // Sort order from the first load: cards don't jump around when someone suggests or votes
  let rankByUser = $state<Record<string, number>>({});
  let loadError = $state<string | null>(null);
  let searchQuery = $state('');
  let filter = $state<Filter>('all');
  let isAdmin = $state(false);
  // Per user id: the fact being typed, the last error. Per fact id: its edit, only while editing
  let additions = $state<Record<string, string>>({});
  let edits = $state<Record<number, string>>({});
  let errors = $state<Record<string, string>>({});

  let currentUserId = $derived(authStore.user?.user_id ?? '');
  let query = $derived(searchQuery.trim().toLowerCase());

  async function load(): Promise<void> {
    const res = await fetch('/plugin-api/llm/lore');
    if (!res.ok) {
      loadError = await errorText(res);
      return;
    }
    const loaded: Data = await res.json();
    if (data == null) {
      rankByUser = Object.fromEntries(sortedUserIds(loaded).map((userId, rank) => [userId, rank]));
    }
    data = loaded;
    loadError = null;
  }
  load();

  // Someone suggested, voted or accepted: what we're typing isn't in `data`, so it stays
  const visitors = connectVisitors(load);
  onDestroy(visitors.close);

  /** Suggestions first, then people with lore, then by name */
  function sortedUserIds(data: Data): string[] {
    const suggestionCount = (userId: string) => data.suggestions_by_user[userId]?.length ?? 0;
    return Object.entries(data.lore_by_user)
      .toSorted(
        ([aId, a], [bId, b]) =>
          suggestionCount(bId) - suggestionCount(aId) ||
          Number(hasLore(b)) - Number(hasLore(a)) ||
          a.member.username.localeCompare(b.member.username)
      )
      .map(([userId]) => userId);
  }

  // The plugin decides who the admin is (LLM_ADMIN_USER_ID), the settings tell us if it's us.
  // The admin endpoints check this again server side
  async function loadIsAdmin(): Promise<void> {
    const res = await fetch('/plugin-api/llm/settings');
    if (!res.ok) return;
    const settings: { allowed_to_edit?: boolean } = await res.json();
    isAdmin = settings.allowed_to_edit === true;
  }
  loadIsAdmin();

  /** Every lore endpoint answers with the whole lore book */
  async function post(path: string, body: object, userId: string): Promise<boolean> {
    delete errors[userId];
    const res = await fetch(`/plugin-api/llm/lore/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      errors[userId] = await errorText(res);
      return false;
    }
    data = await res.json();
    return true;
  }

  /** True once it's sent */
  async function suggestFact(userId: string): Promise<boolean> {
    const suggestion = additions[userId]?.trim();
    if (!suggestion) return false;
    const isSent = await post('suggest', { for_user_id: userId, suggestion }, userId);
    if (isSent) delete additions[userId];
    return isSent;
  }

  async function suggestEdit(userId: string, fact: LoreFact) {
    const suggestion = edits[fact.id]?.trim();
    if (!suggestion) return;
    const body = { for_user_id: userId, suggestion, fact_id: fact.id };
    if (await post('suggest', body, userId)) delete edits[fact.id];
  }

  function vote(userId: string, sug: UserLoreSuggestion, vote: SuggestionVote) {
    post('vote', { for_user_id: userId, suggestion_id: sug.id, vote }, userId);
  }

  function accept(userId: string, sug: UserLoreSuggestion) {
    post('accept', { for_user_id: userId, suggestion_id: sug.id }, userId);
  }

  /** Withdraws our own suggestion, or rejects one as the admin */
  function dismiss(userId: string, sug: UserLoreSuggestion) {
    post('dismiss', { for_user_id: userId, suggestion_id: sug.id }, userId);
  }

  function setOutdated(userId: string, fact: LoreFact, outdated: boolean) {
    post('outdated', { for_user_id: userId, fact_id: fact.id, outdated }, userId);
  }

  const formatDate = (secs: number) =>
    new Date(secs * 1000).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

  function voteCount(sug: UserLoreSuggestion, vote: SuggestionVote): number {
    return Object.values(sug.votes_by_user_id).filter((v) => v === vote).length;
  }

  const hasLore = (lore: UserLore) => lore.facts.length > 0;

  // The house and its museum in 3D, null when closed
  let visit = $state<{ startAt: Destination; lastRoomId: string | null } | null>(
    // The link of the nightly lore
    page.url.searchParams.has('museum') ? { startAt: { floor: 'museum' }, lastRoomId: null } : null
  );

  const enterHouse = () => (visit = { startAt: { floor: 'house' }, lastRoomId: null });
  // Straight in for who comes from our other pages. Not when it's the first page: browsers don't play
  // any sound before a click
  afterNavigate(({ type }) => {
    if (isHouse && type === 'link') enterHouse();
  });

  function leaveMuseum() {
    visit = null;
    // Reloading the page shouldn't open it again
    if (page.url.searchParams.has('museum')) replaceState(resolve('/plugins/llm#lore_book'), {});
  }

  function museumContent(data: Data, lastRoomId: string | null): MuseumContent {
    const memberOf = ({ member }: UserLore) => ({
      username: member.username,
      avatar_url: member.avatar_url ?? DEFAULT_AVATAR
    });
    const doors = Object.entries(data.lore_by_user)
      .map(([userId, lore]) => ({
        userId,
        member: memberOf(lore),
        factCount: lore.facts.length,
        pendingCount: data.suggestions_by_user[userId]?.length ?? 0,
        emojis: charmsOf(lore)
      }))
      .filter(
        // The room stays when its only suggestion goes away: someone may be in it
        ({ userId, factCount, pendingCount }) =>
          factCount > 0 || pendingCount > 0 || userId === lastRoomId
      )
      // The same for everyone, whenever they loaded the page: visitors see each other in the hall
      .toSorted(
        (a, b) =>
          a.member.username.localeCompare(b.member.username, 'en') || (a.userId < b.userId ? -1 : 1)
      );

    const rooms = Object.fromEntries(
      doors.map(({ userId, member }) => [
        userId,
        {
          userId,
          member,
          exhibits: exhibitsOf(data.lore_by_user[userId], data.suggestions_by_user[userId] ?? []),
          placeholder:
            userId === currentUserId
              ? 'Others can write about you here'
              : `Write about ${member.username}…`
        }
      ])
    );
    return { logoUrl: globibotLogo, doors, rooms };
  }

  /** The emojis of someone's latest facts, each one once */
  function charmsOf(lore: UserLore): string[] {
    const emojis = lore.facts
      .toReversed()
      .flatMap((f) => (f.emoji && !f.outdated ? [f.emoji] : []));
    return [...new Set(emojis)].slice(0, MAX_DOOR_EMOJIS);
  }

  const factKey = (fact: LoreFact) => `fact-${fact.id}`;
  const suggestionKey = (sug: UserLoreSuggestion) => `suggestion-${sug.id}`;

  function exhibitsOf(lore: UserLore, suggestions: UserLoreSuggestion[]): Exhibit[] {
    const credit = (by: DiscordMember | null, at: number | null) =>
      by ? by.username + (at ? ` · ${formatDate(at)}` : '') : 'Older lore';
    return [
      ...lore.facts.map((fact) => ({
        key: factKey(fact),
        kind: 'fact' as const,
        text: fact.text,
        caption: credit(fact.suggested_by, fact.suggested_at),
        outdated: fact.outdated,
        emoji: fact.emoji
      })),
      ...suggestions.map((sug) => ({
        key: suggestionKey(sug),
        kind: sug.fact_id == null ? ('addition' as const) : ('edit' as const),
        text: sug.suggestion,
        caption: `👍 ${voteCount(sug, 'Up')}  👎 ${voteCount(sug, 'Down')} · ${sug.suggestion_by.username}`,
        outdated: false,
        emoji: null
      }))
    ];
  }

  let entries = $derived.by(() => {
    if (data == null) return [];
    const suggestionsByUser = data.suggestions_by_user;
    return Object.entries(data.lore_by_user)
      .map(([userId, lore]) => ({ userId, lore, suggestions: suggestionsByUser[userId] ?? [] }))
      .filter(
        ({ lore }) =>
          lore.member.username.toLowerCase().includes(query) ||
          lore.facts.some((fact) => fact.text.toLowerCase().includes(query))
      )
      .filter(({ lore, suggestions }) => {
        if (filter === 'with_suggestions') return suggestions.length > 0;
        if (filter === 'with_lore') return hasLore(lore);
        if (filter === 'without_lore') return !hasLore(lore);
        return true;
      })
      .toSorted((a, b) => (rankByUser[a.userId] ?? Infinity) - (rankByUser[b.userId] ?? Infinity));
  });

  // Highlights the search in names and facts (CSS Custom Highlight API, no DOM changes).
  // Reads `entries` and `edits` to run again when the shown names and facts change
  let lorePanel = $state<HTMLElement>();
  $effect(() => {
    void entries;
    void Object.keys(edits);
    const query = searchQuery.trim();
    if (!lorePanel || !query || !CSS.highlights) return;
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const ranges: Range[] = [];
    for (const el of lorePanel.querySelectorAll('[data-search-text]')) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of node.textContent!.matchAll(pattern)) {
          const range = new Range();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          ranges.push(range);
        }
      }
    }
    CSS.highlights.set('lore-search', new Highlight(...ranges));
    return () => CSS.highlights.delete('lore-search');
  });

  let portraits = $derived(
    Object.values(data?.lore_by_user ?? {})
      .filter(hasLore)
      .toSorted((a, b) => b.facts.length - a.facts.length)
      .slice(0, 4)
  );
  let peopleWithLore = $derived(Object.values(data?.lore_by_user ?? {}).filter(hasLore).length);
  let pendingCount = $derived(
    Object.values(data?.suggestions_by_user ?? {}).reduce((count, s) => count + s.length, 0)
  );
</script>

{#snippet avatar(member: DiscordMember, size: string)}
  <img
    src={member.avatar_url ?? DEFAULT_AVATAR}
    alt=""
    loading="lazy"
    class="{size} shrink-0 rounded-full"
  />
{/snippet}

{#snippet suggestionCard(userId: string, lore: UserLore, sug: UserLoreSuggestion)}
  {@const edited = lore.facts.find((fact) => fact.id === sug.fact_id)}
  {@const isAddition = sug.fact_id == null}
  {@const isMine = sug.suggestion_by.user_id === currentUserId}
  <div
    class="flex flex-col gap-2 rounded-md border-l-2 bg-gray-950 px-3 py-2 {isAddition
      ? 'border-green-500'
      : 'border-amber-400'}"
  >
    <div class="flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
      <span class="font-medium {isAddition ? 'text-green-400' : 'text-amber-300'}">
        {isAddition ? '➕ New fact' : '✏️ Edit'}
      </span>
      by
      {@render avatar(sug.suggestion_by, 'size-4')}
      <span class="text-gray-300">{isMine ? 'you' : sug.suggestion_by.username}</span>
      {#if sug.suggested_at}<span>· {formatDate(sug.suggested_at)}</span>{/if}
    </div>
    {#if edited}
      <p class="text-xs break-words whitespace-pre-wrap text-gray-500 line-through">
        {edited.text}
      </p>
    {/if}
    <p class="text-sm break-words whitespace-pre-wrap text-gray-200">{sug.suggestion}</p>
    <div class="flex flex-wrap items-center gap-1">
      {#each VOTES as { vote: kind, label } (kind)}
        {@const voted = sug.votes_by_user_id[currentUserId] === kind}
        <button
          onclick={() => vote(userId, sug, kind)}
          disabled={isMine}
          title={isMine ? "You can't vote on your own suggestion" : kind}
          aria-pressed={voted}
          class="btn-vote {voted ? 'bg-indigo-500/30! ring-1 ring-indigo-400' : ''}"
        >
          {#if label}{label}{:else}<img class="size-4" alt="Omegalul" src={OMEGALUL} />{/if}
          <span class="tabular-nums">{voteCount(sug, kind)}</span>
        </button>
      {/each}
      <span class="ml-auto flex gap-1">
        {#if isMine || isAdmin}
          <button onclick={() => dismiss(userId, sug)} class="btn-ghost">
            {isMine ? 'Withdraw' : 'Reject'}
          </button>
        {/if}
        {#if isAdmin}
          <button
            onclick={() => accept(userId, sug)}
            class="btn-vote bg-green-600! text-white hover:bg-green-500!"
          >
            Accept
          </button>
        {/if}
      </span>
    </div>
  </div>
{/snippet}

{#snippet factDetails(userId: string, name: string, fact: LoreFact)}
  {#if fact.id in edits}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        suggestEdit(userId, fact);
      }}
      class="flex flex-col gap-2"
    >
      <textarea
        bind:value={edits[fact.id]}
        maxlength={Math.max(MAX_ADDITION_CHARS, fact.text.length)}
        aria-label="New text for this fact about {name}"
        class="w-full rounded border border-gray-700 bg-gray-950 p-2 text-sm text-white outline-none focus:border-indigo-500"
      ></textarea>
      <div class="flex justify-end gap-2">
        <button type="button" onclick={() => delete edits[fact.id]} class="btn-ghost">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!edits[fact.id].trim() || edits[fact.id].trim() === fact.text}
          class="btn-primary"
        >
          Suggest edit
        </button>
      </div>
    </form>
  {:else}
    <p
      data-search-text
      class="text-sm leading-relaxed break-words whitespace-pre-wrap {fact.outdated
        ? 'text-gray-500'
        : 'text-gray-200'}"
    >
      {fact.text}
    </p>
    <div class="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
      {#if fact.outdated}
        <span class="rounded bg-gray-800 px-1.5 text-gray-400">Outdated</span>
      {/if}
      {#if fact.suggested_by}
        {@render avatar(fact.suggested_by, 'size-4')}
        <span>
          {fact.suggested_by.username}
          {#if fact.source}{SOURCES[fact.source]}{/if}
          {#if fact.suggested_at}· {formatDate(fact.suggested_at)}{/if}
        </span>
      {:else}
        <span class="italic">Older lore</span>
      {/if}
      <!-- Shown on hover with a mouse, always on touch screens -->
      <span
        class="ml-auto flex gap-1 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100"
      >
        {#if userId !== currentUserId}
          <button
            onclick={() => (edits[fact.id] = fact.text)}
            title="Suggest new text for this fact"
            aria-label="Suggest new text for this fact"
            class="btn-ghost"
          >
            <span class="icon-[mdi--pencil-outline] size-3.5" aria-hidden="true"></span>
          </button>
        {/if}
        {#if isAdmin}
          {@const label = fact.outdated
            ? 'Mark current: use it in answers again'
            : 'Mark outdated: leave it out of answers, keep it for lookups'}
          <button
            onclick={() => setOutdated(userId, fact, !fact.outdated)}
            title={label}
            aria-label={label}
            class="btn-ghost"
          >
            <span
              class="{fact.outdated
                ? 'icon-[mdi--archive-arrow-up-outline]'
                : 'icon-[mdi--archive-outline]'} size-3.5"
              aria-hidden="true"
            ></span>
          </button>
        {/if}
      </span>
    </div>
  {/if}
{/snippet}

{#if isHouse}
  <HouseBanner members={visitors.members} onenter={enterHouse} />
{:else}
  <div class="flex w-full flex-col gap-4 text-left">
    <button
      onclick={() => (visit = { startAt: { floor: 'museum' }, lastRoomId: null })}
      class="museum-banner group flex w-full cursor-pointer flex-col items-center gap-5 overflow-hidden rounded-lg px-5 pt-7 pb-9 text-center sm:flex-row sm:px-8 sm:text-left"
    >
      <span class="flex flex-1 flex-col items-center gap-3 sm:items-start">
        <span class="font-serif text-2xl font-semibold text-amber-100 sm:text-3xl">
          The Museum of Lore
        </span>
        <span class="text-sm text-amber-100/80">
          In the basement of the Movie Night Gaming House: a room for each of us, a statue for each
          fact.
        </span>
        <span
          class="mt-1 flex items-center gap-2 rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-amber-950 transition-colors group-hover:bg-amber-300"
        >
          <span class="icon-[mdi--door-open] size-5" aria-hidden="true"></span>
          Visit the museum
        </span>
        {#if visitors.members.length > 0}
          <span class="flex items-center gap-2 text-sm text-amber-100">
            <span class="flex -space-x-2">
              {#each visitors.members.slice(0, 5) as member (member.user_id)}
                {@render avatar(member, 'size-6 ring-2 ring-[#4a2433]')}
              {/each}
            </span>
            {visitors.members.length === 1
              ? '1 person is'
              : `${visitors.members.length} people are`} here right now
          </span>
        {/if}
      </span>
      <!-- Whoever has the most lore -->
      <span class="flex h-20 shrink-0 items-center gap-3 sm:h-24 sm:gap-4" aria-hidden="true">
        {#each portraits as { member } (member.user_id)}
          <img
            src={member.avatar_url ?? DEFAULT_AVATAR}
            alt=""
            class="size-16 border-4 border-[#b8862f] shadow-lg shadow-black/50 transition-transform group-hover:-translate-y-1 sm:size-20"
          />
        {/each}
      </span>
    </button>

    <p class="text-xs text-gray-500">
      Facts about people that the bot uses for flavor in its answers. Anyone can suggest a new fact
      or an edit, everyone votes, and the admin accepts. Every night the bot also suggests facts
      from the day's messages. Outdated facts are left out of the bot's answers, but it can still
      look them up.
    </p>

    <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div class="relative w-full sm:max-w-sm">
        <span
          class="absolute inset-y-0 left-3 my-auto icon-[mdi--magnify] size-4 text-gray-500"
          aria-hidden="true"
        ></span>
        <input
          type="search"
          bind:value={searchQuery}
          placeholder="Search people or lore…"
          class="w-full rounded-lg border border-gray-700 bg-gray-900 py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-indigo-500"
        />
      </div>

      <div class="flex items-center gap-3 sm:ml-auto">
        {#if data}
          <span class="text-xs text-gray-500">
            {peopleWithLore} people with lore ·
            <button
              onclick={() => (filter = 'with_suggestions')}
              class="cursor-pointer {pendingCount > 0 ? 'text-amber-300 hover:text-amber-200' : ''}"
            >
              {pendingCount} pending {pendingCount === 1 ? 'suggestion' : 'suggestions'}
            </button>
          </span>
        {/if}
        <select
          bind:value={filter}
          aria-label="Filter"
          class="rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
        >
          <option value="all">Everyone</option>
          <option value="with_suggestions">With suggestions</option>
          <option value="with_lore">With lore</option>
          <option value="without_lore">Without lore</option>
        </select>
      </div>
    </div>

    {#if loadError}
      <div class="text-sm text-red-400">⚠ {loadError}</div>
    {:else if data == null}
      <div class="animate-pulse text-sm text-gray-400">Reading the archives...</div>
    {:else if entries.length === 0}
      <div class="text-sm text-gray-400">Nobody matches.</div>
    {:else}
      <div bind:this={lorePanel} class="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        {#each entries as { userId, lore, suggestions } (userId)}
          {@const isMe = userId === currentUserId}
          {@const name = lore.member.username}
          <article class="flex flex-col gap-3 rounded-lg bg-gray-900 p-4">
            <header class="flex items-center gap-3">
              {@render avatar(lore.member, 'size-9')}
              <div class="flex min-w-0 flex-1 flex-col">
                <h3 class="truncate text-sm font-semibold text-gray-100">
                  <span data-search-text>{name}</span>
                  {#if isMe}<span class="ml-1 text-xs font-normal text-gray-500">(you)</span>{/if}
                </h3>
                {#if suggestions.length > 0}
                  <span class="text-xs text-amber-300">
                    {suggestions.length} pending {suggestions.length === 1
                      ? 'suggestion'
                      : 'suggestions'}
                  </span>
                {/if}
              </div>
              {#if hasLore(lore) || suggestions.length > 0}
                <button
                  onclick={() => (visit = { startAt: { userId }, lastRoomId: userId })}
                  title="Walk through this lore in 3D"
                  aria-label="Visit the lore room of {name}"
                  class="btn-ghost"
                >
                  <span class="icon-[mdi--door-open] size-4" aria-hidden="true"></span>
                  Visit
                </button>
              {/if}
            </header>

            {#each suggestions as sug (sug.id)}
              {@render suggestionCard(userId, lore, sug)}
            {/each}

            {#if hasLore(lore)}
              {@const outdatedCount = lore.facts.filter((fact) => fact.outdated).length}
              <!-- Opens by itself when the search matches one of the facts -->
              <details
                open={query !== '' && lore.facts.some((f) => f.text.toLowerCase().includes(query))}
                class="group/facts"
              >
                <summary
                  class="flex cursor-pointer list-none items-center gap-2 rounded-md bg-gray-800/60 px-3 py-2 text-sm font-medium text-gray-200 transition-colors select-none hover:bg-gray-800"
                >
                  <span
                    class="icon-[mdi--book-open-variant-outline] size-4 text-indigo-300"
                    aria-hidden="true"
                  ></span>
                  {lore.facts.length}
                  {lore.facts.length === 1 ? 'fact' : 'facts'}
                  {#if outdatedCount > 0}<span class="font-normal text-gray-500"
                      >· {outdatedCount} outdated</span
                    >{/if}
                  <span
                    class="ml-auto icon-[mdi--chevron-down] size-5 text-gray-400 transition-transform group-open/facts:rotate-180"
                    aria-hidden="true"
                  ></span>
                </summary>
                <ul
                  class="mt-2 flex flex-col divide-y divide-gray-800 border-l border-gray-800 pl-3"
                >
                  {#each lore.facts as fact (fact.id)}
                    <li class="group flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                      {@render factDetails(userId, name, fact)}
                    </li>
                  {/each}
                </ul>
              </details>
            {:else}
              <p class="text-sm text-gray-500 italic">No lore yet.</p>
            {/if}

            {#if isMe}
              <p class="text-xs text-gray-500">Others can suggest facts about you here.</p>
            {:else}
              <form
                onsubmit={(e) => {
                  e.preventDefault();
                  suggestFact(userId);
                }}
                class="flex gap-2"
              >
                <input
                  bind:value={additions[userId]}
                  maxlength={MAX_ADDITION_CHARS}
                  placeholder="Add a fact about {name}…"
                  aria-label="New fact about {name}"
                  class="min-w-0 flex-1 rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-sm text-white outline-none focus:border-indigo-500"
                />
                <button type="submit" disabled={!additions[userId]?.trim()} class="btn-primary">
                  <span class="icon-[mdi--plus] size-4" aria-hidden="true"></span>
                  Suggest
                </button>
              </form>
            {/if}

            {#if errors[userId]}
              <p class="text-xs text-red-400">⚠ {errors[userId]}</p>
            {/if}
          </article>
        {/each}
      </div>
    {/if}
  </div>
{/if}

{#if visit && data}
  <!-- Loaded on the first visit: three.js is big -->
  {#await import('../lore-museum/LoreMuseum.svelte')}
    <p class="fixed inset-0 z-50 grid place-items-center bg-gray-950 text-sm text-gray-400">
      Turning the lights on...
    </p>
  {:then { default: LoreMuseum }}
    <LoreMuseum
      {isAdmin}
      content={museumContent(data, visit.lastRoomId)}
      {visitors}
      startAt={visit.startAt}
      drafts={additions}
      {errors}
      onenter={(userId) => {
        if (visit) visit.lastRoomId = userId;
      }}
      onclose={leaveMuseum}
    >
      {#snippet panel(userId, exhibit)}
        {#if data}
          {@const lore = data.lore_by_user[userId]}
          {@const fact = lore.facts.find((fact) => factKey(fact) === exhibit.key)}
          {@const sug = data.suggestions_by_user[userId]?.find(
            (sug) => suggestionKey(sug) === exhibit.key
          )}
          {#if fact}
            <div class="group flex flex-col gap-1">
              {@render factDetails(userId, lore.member.username, fact)}
            </div>
          {:else if sug}
            {@render suggestionCard(userId, lore, sug)}
          {/if}
        {/if}
      {/snippet}
      {#snippet writing(userId, onsent)}
        {#if userId === currentUserId}
          <p class="text-sm text-gray-300">
            This is your room: others can suggest facts about you at this desk.
          </p>
        {:else if data}
          {@const name = data.lore_by_user[userId].member.username}
          <form
            onsubmit={async (e) => {
              e.preventDefault();
              if (await suggestFact(userId)) onsent();
            }}
            class="flex flex-col gap-2"
          >
            <textarea
              {@attach (textarea) => textarea.focus()}
              bind:value={additions[userId]}
              onkeydown={(e) => {
                // Enter sends, Shift+Enter starts a new line
                if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }}
              maxlength={MAX_ADDITION_CHARS}
              placeholder="Something about {name}…"
              aria-label="New fact about {name}"
              class="w-full rounded border border-gray-700 bg-gray-950 p-2 text-sm text-white outline-none focus:border-amber-400"
            ></textarea>
            <div class="flex items-center justify-between gap-3 text-xs text-gray-500">
              Everyone votes on it, then the admin accepts it.
              <button
                type="submit"
                disabled={!additions[userId]?.trim()}
                class="btn-primary shrink-0"
              >
                <span class="icon-[mdi--feather] size-4" aria-hidden="true"></span>
                Suggest
              </button>
            </div>
          </form>
        {/if}
      {/snippet}
    </LoreMuseum>
  {:catch}
    <div
      class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-gray-950 text-sm"
    >
      <p class="text-red-400">⚠ The house failed to load. Reload the page and try again.</p>
      <button onclick={leaveMuseum} class="btn-ghost">Go back</button>
    </div>
  {/await}
{/if}

<style>
  @reference "../../../layout.css";

  /* The museum's wall, its gold trim and its wooden floor */
  .museum-banner {
    border-top: 6px solid #b8862f;
    background:
      linear-gradient(#0000 calc(100% - 1rem), #6b4226 0),
      radial-gradient(ellipse at 75% 0, #7a3a50, #4a2433 60%, #33161f);
  }

  .btn-primary {
    @apply flex cursor-pointer items-center gap-1 rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-indigo-600;
  }

  .btn-ghost {
    @apply flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs text-gray-400 transition-colors hover:bg-gray-800 hover:text-white;
  }

  .btn-vote {
    @apply flex cursor-pointer items-center gap-1 rounded bg-gray-800 px-2 py-1 text-xs transition-colors hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50;
  }

  :global(::highlight(lore-search)) {
    @apply bg-amber-400/40 text-white;
  }

  textarea {
    field-sizing: content;
    min-height: 5rem;
  }
</style>
