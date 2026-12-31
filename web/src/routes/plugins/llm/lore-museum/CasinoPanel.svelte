<script lang="ts">
  import { untrack } from 'svelte';
  import {
    type CasinoTable,
    CHIPS,
    currentHand,
    handsOf,
    nameOfSpot,
    pointsOf,
    REELS_MS,
    shownByDealer,
    shownNumbers,
    stakeOf,
    wonBy
  } from './casino';
  import { EMOTES, type VisitorConnection } from './visitors.svelte';

  let {
    table,
    visitors,
    chip = $bindable(),
    hasSounds = $bindable(),
    onleave,
    onaction
  }: {
    // The one we play at
    table: CasinoTable;
    visitors: VisitorConnection;
    /** What we put down each time */
    chip: number;
    hasSounds: boolean;
    onleave: () => void;
    /** After any click */
    onaction: () => void;
  } = $props();

  let now = $state(performance.now());
  $effect(() => {
    const interval = setInterval(() => (now = performance.now()), 100);
    return () => clearInterval(interval);
  });

  let casino = $derived(visitors.casino);
  let userId = $derived(visitors.ownMember()?.user_id ?? '');
  let machine = $derived(casino?.machines.findIndex((p) => p?.id === visitors.ownId) ?? -1);
  // Only ours, not the one of who sat there before
  let spin = $derived.by(() => {
    const last = casino?.spins[machine];
    return last?.id === visitors.ownId ? last : null;
  });
  let isSpinning = $derived(spin !== null && now - spin.at < REELS_MS);
  // What the reels are about to give stays a secret
  let chips = $derived((casino?.purses[userId] ?? 0) - (isSpinning ? spin!.won : 0));

  let roulette = $derived(casino?.roulette);
  let ownBets = $derived(roulette?.bets.filter(({ user_id }) => user_id === userId) ?? []);
  let betSum = $derived(ownBets.reduce((sum, bet) => sum + bet.chips, 0));
  let number = $derived(roulette?.phase === 'over' ? roulette.numbers.at(-1) : undefined);
  let canBet = $derived(roulette?.phase === 'waiting' || roulette?.phase === 'betting');

  let blackjack = $derived(casino?.blackjack);
  let seat = $derived(blackjack?.seats.find((other) => other?.id === visitors.ownId));
  // The one we play, when it's our turn
  let hand = $derived(seat && handsOf(seat)[currentHand(seat)]);
  let isOurTurn = $derived(
    blackjack?.turn != null && blackjack.seats[blackjack.turn]?.id === visitors.ownId
  );
  let canStake = $derived(blackjack?.phase === 'waiting' || blackjack?.phase === 'betting');
  let shownCards = $derived(casino ? shownByDealer(casino, now) : 0);
  let dealer = $derived(blackjack?.dealer.slice(0, shownCards) ?? []);
  let won = $derived(seat ? wonBy(seat) : null);
  /** 21 with the first two cards */
  const isBlackjack = (cards: number[]) => cards.length === 2 && pointsOf(cards) === 21;
  let isRevealed = $derived(blackjack?.phase === 'over' && shownCards === blackjack.dealer.length);

  let secondsLeft = $derived.by(() => {
    if (!casino) return 0;
    const until = table === 'roulette' ? casino.rouletteUntil : casino.blackjackUntil;
    return Math.max(Math.ceil((until - now) / 1000), 0);
  });

  let isBigWin = $derived(
    table === 'slots'
      ? spin !== null && !isSpinning && spin.won >= spin.chips * 14
      : table === 'roulette'
        ? number !== undefined && ownBets.some(({ spot }) => spot === number)
        : isRevealed && seat != null && (won ?? 0) > stakeOf(seat) * 2
  );
  // For everyone to see
  $effect(() => {
    if (isBigWin) untrack(() => visitors.emote(EMOTES.indexOf('🎉')));
  });

  const result = (won: number, staked: number) =>
    won > staked ? `+${won - staked}` : won === staked ? 'even' : `-${staked - won}`;

  const act = (action: () => void) => () => {
    action();
    onaction();
  };
</script>

<div
  class="mx-auto flex max-w-full flex-col items-center gap-1.5 rounded-lg bg-black/70 p-2 text-xs"
>
  <p role="status" class="text-center text-sm font-semibold text-amber-200">
    {#if table === 'slots'}
      {#if isSpinning}
        …
      {:else if spin}
        {spin.won > 0 ? `You won ${spin.won} chips!` : 'Nothing. It was so close'}
      {:else}
        Click, or press Space, to spin
      {/if}
    {:else if table === 'roulette' && roulette}
      {#if roulette.phase === 'waiting'}
        Click the table to bet
      {:else if roulette.phase === 'betting'}
        Bets are open: {secondsLeft} s
      {:else if roulette.phase === 'playing'}
        No more bets…
      {:else if number !== undefined}
        {number}!
        {#if betSum > 0}
          {ownBets.some(({ spot }) => spot === number) ? 'Right on it!' : ''}
        {/if}
      {/if}
    {:else if blackjack}
      {#if canStake}
        {seat && seat.chips > 0 ? 'The cards come' : 'Put some chips down'}
        {#if blackjack.phase === 'betting'}in {secondsLeft} s{/if}
      {:else if blackjack.phase === 'playing'}
        {#if isOurTurn}
          {seat?.split ? (hand === seat.split ? 'Second hand' : 'First hand') : 'Your turn'}:
          {pointsOf(hand?.cards ?? [])} against {pointsOf(dealer)} ({secondsLeft} s)
        {:else if blackjack.turn !== null}
          {blackjack.seats[blackjack.turn]?.member.username}'s turn ({secondsLeft} s)
        {/if}
      {:else}
        The dealer has {isBlackjack(dealer) ? 'a blackjack' : pointsOf(dealer)}{isRevealed &&
        pointsOf(dealer) > 21
          ? ': too many!'
          : ''}
        {#if isRevealed && seat && won !== null}
          · {!seat.split && isBlackjack(seat.cards) ? 'Your blackjack: ' : ''}{result(
            won,
            stakeOf(seat)
          )}
        {/if}
      {/if}
    {/if}
  </p>

  {#if table === 'roulette' && casino && roulette}
    <ul class="flex flex-wrap justify-center gap-1.5">
      {#each roulette.players as { id, member } (id)}
        <li
          class="flex items-center gap-1.5 rounded px-2 py-1 {id === visitors.ownId
            ? 'bg-amber-400 text-amber-950'
            : 'bg-white/10'}"
        >
          <span class="max-w-24 truncate">{member.username}</span>
          <span class="font-bold tabular-nums">
            {roulette.bets
              .filter(({ user_id }) => user_id === member.user_id)
              .reduce((sum, bet) => sum + bet.chips, 0)}
          </span>
          {#if roulette.ready.includes(member.user_id)}<span title="Ready">✓</span>{/if}
        </li>
      {/each}
    </ul>
    {#if ownBets.length > 0}
      <p class="max-w-md text-center">
        {ownBets.map(({ spot, chips: bet }) => `${nameOfSpot(spot)}: ${bet}`).join(' · ')}
      </p>
    {/if}
    <p class="sr-only">Last numbers: {shownNumbers(casino, now).join(', ')}</p>
  {:else if table === 'blackjack' && blackjack}
    <ul class="flex flex-wrap justify-center gap-1.5">
      {#each blackjack.seats as player, i (i)}
        {#if player}
          <li
            aria-current={i === blackjack.turn}
            class="flex items-center gap-1.5 rounded px-2 py-1 {i === blackjack.turn
              ? 'bg-amber-400 text-amber-950'
              : 'bg-white/10'}"
          >
            <span class="max-w-24 truncate">{player.member.username}</span>
            {#if player.cards.length > 0}
              <span class="font-bold tabular-nums">
                {handsOf(player)
                  .map(({ cards }) => pointsOf(cards))
                  .join(' and ')}
              </span>
            {/if}
            <span class="tabular-nums">
              {isRevealed && player.won !== null
                ? result(wonBy(player) ?? 0, stakeOf(player))
                : player.chips > 0
                  ? `(${stakeOf(player)})`
                  : ''}
            </span>
            {#if player.is_ready && canStake}<span title="Ready">✓</span>{/if}
          </li>
        {/if}
      {/each}
    </ul>
  {/if}

  <div
    class="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 *:rounded *:px-2 *:py-1 [&>button]:cursor-pointer [&>button]:bg-white/10 [&>button]:hover:bg-white/20 [&>button]:disabled:cursor-default [&>button]:disabled:opacity-40"
  >
    <span class="font-bold text-amber-200 tabular-nums">🪙 {chips}</span>
    {#each CHIPS as value (value)}
      <button
        onclick={act(() => {
          chip = value;
          if (table === 'blackjack') visitors.gamble({ do: 'stake', chips: value });
        })}
        disabled={chips < value || (table === 'blackjack' && !canStake)}
        aria-pressed={table === 'blackjack' ? undefined : chip === value}
        class="font-semibold aria-pressed:bg-amber-400! aria-pressed:text-amber-950"
      >
        {table === 'blackjack' ? `+${value}` : value}
      </button>
    {/each}
    {#if table === 'slots'}
      <button
        onclick={act(() => visitors.gamble({ do: 'spin', chips: chip }))}
        disabled={isSpinning || chips < chip}
        class="font-semibold"
      >
        Spin
      </button>
    {:else if (table === 'roulette' && canBet && betSum > 0) || (table === 'blackjack' && canStake && seat && seat.chips > 0)}
      <button onclick={act(() => visitors.gamble({ do: 'take_back' }))}>Take back</button>
      <button onclick={act(() => visitors.gamble({ do: 'ready' }))} class="font-semibold">
        {table === 'roulette' ? 'Roll the ball' : 'Deal'}
      </button>
    {:else if table === 'blackjack' && isOurTurn && hand}
      <button onclick={act(() => visitors.gamble({ do: 'hit' }))} class="font-semibold">Hit</button>
      <button onclick={act(() => visitors.gamble({ do: 'stand' }))} class="font-semibold">
        Stand
      </button>
      {#if hand.cards.length === 2}
        <button
          onclick={act(() => visitors.gamble({ do: 'double' }))}
          disabled={chips < hand.chips}
          class="font-semibold"
        >
          Double
        </button>
      {/if}
      {#if blackjack?.can_split}
        <button
          onclick={act(() => visitors.gamble({ do: 'split' }))}
          title="Two hands, for {hand.chips} more chips"
          class="font-semibold"
        >
          Split
        </button>
      {/if}
    {/if}
    <button onclick={act(() => (hasSounds = !hasSounds))} aria-pressed={hasSounds}>
      Sound {hasSounds ? 'on' : 'off'}
    </button>
    <button onclick={act(onleave)}>Leave the game</button>
  </div>
  {#if chips < CHIPS[0] && betSum === 0 && !seat?.chips && !isSpinning}
    <p>No chips left: the house gives you more tomorrow</p>
  {/if}
</div>
