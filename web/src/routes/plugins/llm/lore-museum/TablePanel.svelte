<script lang="ts">
  import { untrack } from 'svelte';
  import { ballsLeft, shotMs, SKIP_AFTER_MS } from './billiards';
  import { FRAME_COUNT, marksOf, praise, SKIP_TURN_AFTER_MS, throwMs } from './bowling';
  import type { CasinoTable } from './casino';
  import { DROP_MS, type ClawDrop } from './claw';
  import { EMOTES, type VisitorConnection } from './visitors.svelte';
  import type { TableName } from './table-game';

  let {
    table,
    visitors,
    hasSounds = $bindable(),
    clawTries,
    nameOf: nameOfUser,
    onhold,
    onleave,
    onaction
  }: {
    // The one we play at
    table: Exclude<TableName, CasinoTable>;
    visitors: VisitorConnection;
    hasSounds: boolean;
    /** Of today, that we have left */
    clawTries: number;
    /** Of someone with lore, by user */
    nameOf: (userId: string) => string | undefined;
    onleave: () => void;
    /** The button for touch screens */
    onhold: (isHeld: boolean) => void;
    /** After any click */
    onaction: () => void;
  } = $props();

  // Not before the balls lie still: it would tell how the shot ends
  let billiards = $state.raw(untrack(() => visitors.billiards));
  let isRolling = $state(false);
  let rollsUntil = 0;
  let seenShot = untrack(() => visitors.billiardsShot);
  $effect(() => {
    const { billiards: game, billiardsShot: shot } = visitors;
    if (shot && shot !== seenShot) rollsUntil = performance.now() + shotMs(shot);
    seenShot = shot;
    isRolling = performance.now() < rollsUntil;
    const show = () => {
      billiards = game;
      isRolling = false;
    };
    if (!isRolling) return show();
    const timeout = setTimeout(show, rollsUntil - performance.now());
    return () => clearTimeout(timeout);
  });

  // Same for the pins
  let ownLane = $derived(
    visitors.bowling?.findIndex(({ players }) => players.some(({ id }) => id === visitors.ownId)) ??
      -1
  );
  let bowling = $state.raw(untrack(() => visitors.bowling?.[ownLane] ?? null));
  let lastThrower = $state<number | null>(null);
  let pinsUntil = 0;
  let isBallRolling = $state(false);
  let seenThrow = untrack(() => visitors.bowlingThrows[ownLane]);
  $effect(() => {
    const [game, thrown] = [visitors.bowling?.[ownLane] ?? null, visitors.bowlingThrows[ownLane]];
    if (thrown && thrown !== seenThrow) {
      pinsUntil = performance.now() + throwMs(thrown);
      lastThrower = untrack(() => bowling?.turn ?? null);
    }
    seenThrow = thrown;
    isBallRolling = performance.now() < pinsUntil;
    const show = () => {
      bowling = game;
      isBallRolling = false;
    };
    if (!isBallRolling) return show();
    const timeout = setTimeout(show, pinsUntil - performance.now());
    return () => clearTimeout(timeout);
  });
  let cheer = $derived.by(() => {
    const player = bowling?.players.find(({ id }) => id === lastThrower);
    const words = player && praise(player);
    return words ? `${player.member.username}: ${words}` : null;
  });
  // For everyone to see
  $effect(() => {
    if (cheer && lastThrower === untrack(() => visitors.ownId) && /rike|Turkey/.test(cheer))
      untrack(() => visitors.emote(EMOTES.indexOf('🎉')));
  });
  let bowlingWinner = $derived(
    bowling && bowling.turn === null
      ? bowling.players.toSorted((a, b) => (b.totals.at(-1) ?? 0) - (a.totals.at(-1) ?? 0))[0]
      : null
  );

  // They do nothing: we can go on without them
  let canSkip = $state(false);
  $effect(() => {
    canSkip = false;
    const turn = table === 'bowling' ? bowling?.turn : billiards?.is_over ? null : billiards?.turn;
    if (turn == null || turn === visitors.ownId) return;
    const wait = table === 'bowling' ? SKIP_TURN_AFTER_MS : SKIP_AFTER_MS;
    const timeout = setTimeout(() => (canSkip = true), wait + 500);
    return () => clearTimeout(timeout);
  });

  const nameOf = (id: number | null) =>
    billiards?.players.find((player) => player.id === id)?.member.username;
  let foosball = $derived(visitors.foosball);
  const SIDES = ['bg-red-600', 'bg-blue-600'];
  // Ours, or someone else's, while the claw is on its way
  let isClawBusy = $state(false);
  let clawResult = $state.raw<ClawDrop | null>(null);
  $effect(() => {
    const drop = visitors.clawDrop;
    if (!drop || drop === untrack(() => firstDrop)) return;
    isClawBusy = true;
    clawResult = null;
    const timeout = setTimeout(() => {
      isClawBusy = false;
      clawResult = drop.id === visitors.ownId ? drop : null;
    }, DROP_MS);
    return () => clearTimeout(timeout);
  });
  let hasBedroom = $derived(
    Object.values(visitors.bedrooms).some(
      ({ member }) => member.user_id === visitors.ownMember()?.user_id
    )
  );
  // From before we came
  const firstDrop = untrack(() => visitors.clawDrop);

  let range = $derived(table === 'shooting' ? visitors.shooting : null);
  let shooter = $derived(range?.shooters.find(({ id }) => id === visitors.ownId));
  let now = $state(performance.now());
  $effect(() => {
    if (table !== 'shooting') return;
    const interval = setInterval(() => (now = performance.now()), 200);
    return () => clearInterval(interval);
  });
  let rangeLeft = $derived(Math.max(Math.ceil(((range?.until ?? 0) - now) / 1000), 0));
  let hasWonRange = $derived(
    range?.phase === 'over' && range.shooters.length > 1 && range.shooters[0].id === visitors.ownId
  );
  $effect(() => {
    if (hasWonRange) untrack(() => visitors.emote(EMOTES.indexOf('🎉')));
  });

  let isOver = $derived(
    table === 'billiards'
      ? billiards?.is_over
      : table === 'bowling'
        ? bowling?.turn === null
        : foosball?.winner !== null
  );

  const act = (action: () => void) => () => {
    action();
    onaction();
  };
</script>

<div
  class="mx-auto flex max-w-full flex-col items-center gap-1.5 rounded-lg bg-black/70 p-2 text-xs"
>
  {#if table === 'claw'}
    <p role="status" class="text-center text-sm font-semibold text-amber-200">
      {#if isClawBusy}
        …
      {:else if clawResult?.is_won && clawResult.prize}
        You won {nameOfUser(clawResult.prize.from) ?? 'someone'}'s {clawResult.prize.emoji}!
        {hasBedroom ? "It's on the shelf in your bedroom" : 'Claim a bedroom upstairs to show it'}
      {:else if clawResult}
        {clawResult.prize ? 'It slipped!' : 'Nothing there!'}
        {clawTries > 0 ? 'Again?' : 'Come back tomorrow'}
      {:else if clawTries === 0}
        No tries left today: come back tomorrow
      {:else}
        <span class="pointer-coarse:hidden">Move the mouse, wait for it to hang still, click</span>
        <span class="hidden pointer-coarse:inline">Drag, and wait for it to hang still</span>
      {/if}
    </p>
    <p>{clawTries} {clawTries === 1 ? 'try' : 'tries'} left today</p>
  {:else if table === 'billiards' && billiards}
    {@const { players, turn, is_over, winner } = billiards}
    <p role="status" class="text-center text-sm font-semibold text-amber-200">
      {#if isRolling}
        …
      {:else if is_over}
        {winner === null ? 'The 8 went in too early' : `${nameOf(winner)} wins`}
      {:else if turn === visitors.ownId}
        <span class="pointer-coarse:hidden">Your turn: hold to pull back, release to shoot</span>
        <span class="hidden pointer-coarse:inline">Your turn: drag to aim</span>
      {:else}
        {nameOf(turn)}'s turn
      {/if}
    </p>
    <ul class="flex flex-wrap justify-center gap-1.5">
      {#each players as { id, member, group } (id)}
        <li
          aria-current={id === turn}
          class="flex items-center gap-1.5 rounded px-2 py-1 {id === (is_over ? winner : turn)
            ? 'bg-amber-400 text-amber-950'
            : 'bg-white/10'}"
        >
          <span class="max-w-24 truncate">{member.username}</span>
          {#if group}
            {@const left = ballsLeft(billiards, group)}
            <span class="font-bold">{left === 0 ? 'the 8' : `${left} ${group}`}</span>
          {/if}
        </li>
      {/each}
      {#if players.length === 1}
        <li class="px-2 py-1 text-gray-300">Someone else can join</li>
      {/if}
    </ul>
  {:else if table === 'bowling' && bowling}
    {@const { players, turn } = bowling}
    <p role="status" class="text-center text-sm font-semibold text-amber-200">
      {#if isBallRolling}
        …
      {:else if bowlingWinner}
        🏆 {bowlingWinner.member.username}
        {players.length > 1 ? 'wins with' : 'made'}
        {bowlingWinner.totals.at(-1) ?? 0}
      {:else}
        {#if cheer}<span class="text-white">{cheer}</span>{/if}
        {#if turn === visitors.ownId}
          <span class="pointer-coarse:hidden">Aim, hold for power, move aside for spin</span>
          <span class="hidden pointer-coarse:inline">Your turn: drag to aim</span>
        {:else}
          {players.find(({ id }) => id === turn)?.member.username}'s turn
        {/if}
      {/if}
    </p>
    <div class="max-w-full overflow-x-auto">
      <table class="border-separate border-spacing-0.5 text-center tabular-nums">
        <thead class="sr-only">
          <tr>
            <th>Player</th>
            {#each { length: FRAME_COUNT }, frame (frame)}<th>{frame + 1}</th>{/each}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {#each players as { id, member, frames, totals } (id)}
            <tr aria-current={id === turn}>
              <th
                class="max-w-24 truncate rounded px-2 text-left font-semibold {id === turn
                  ? 'bg-amber-400 text-amber-950'
                  : 'bg-white/10'}"
              >
                {member.username}
              </th>
              {#each { length: FRAME_COUNT }, frame (frame)}
                <td class="h-8 min-w-8 rounded bg-white/10 px-1 leading-tight">
                  <span class="block">{marksOf(frames[frame] ?? []).join(' ')}</span>
                  <span class="block text-cyan-300">{totals[frame] ?? ''}</span>
                </td>
              {/each}
              <td class="rounded bg-white/10 px-2 text-sm font-bold">{totals.at(-1) ?? 0}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if table === 'shooting'}
    {#if range && shooter}
      <p role="status" class="text-center text-sm font-semibold text-amber-200">
        {#if range.phase === 'ready'}
          Ducks and bullseyes: yes. The golden doner: please. Pigeons: never
        {:else if range.phase === 'over'}
          {range.shooters.length > 1 ? `🏆 ${range.shooters[0].member.username} wins` : 'Time!'} ·
          {shooter.hits}/{shooter.shots} hit
          {#if shooter.reaction_ms !== null}· fastest: {shooter.reaction_ms} ms{/if}
        {:else}
          {shooter.streak > 1 ? `${shooter.streak} in a row!` : 'The faster, the more points'}
        {/if}
      </p>
      <ul class="flex flex-wrap justify-center gap-1.5">
        <li class="rounded bg-white/10 px-2 py-1 font-bold tabular-nums">⏱ {rangeLeft} s</li>
        {#each range.shooters as { id, member, score } (id)}
          <li
            class="flex items-center gap-1.5 rounded px-2 py-1 {id === visitors.ownId
              ? 'bg-amber-400 text-amber-950'
              : 'bg-white/10'}"
          >
            <span class="max-w-24 truncate">{member.username}</span>
            <span class="text-sm font-bold tabular-nums">{score}</span>
          </li>
        {/each}
      </ul>
    {/if}
  {:else if foosball}
    <p role="status" class="text-center text-sm font-semibold text-amber-200">
      {#if foosball.winner !== null}
        {foosball.players[foosball.winner]?.member.username ?? 'The house'} wins
      {:else}
        <span class="pointer-coarse:hidden">Move the mouse to slide, click to kick</span>
        <span class="hidden pointer-coarse:inline">Drag to slide, tap to kick</span>
      {/if}
    </p>
    <ul class="flex items-center gap-1.5">
      {#each foosball.players as player, side (side)}
        <li class="flex items-center gap-1.5 rounded px-2 py-1 {SIDES[side]}">
          <span class="max-w-24 truncate">{player?.member.username ?? 'The house'}</span>
          <span class="text-sm font-bold tabular-nums">{foosball.score[side]}</span>
        </li>
      {/each}
    </ul>
  {/if}
  <div
    class="pointer-events-auto flex flex-wrap justify-center gap-1.5 *:cursor-pointer *:rounded *:bg-white/10 *:px-2 *:py-1 *:hover:bg-white/20"
  >
    {#if (table === 'billiards' && !isOver && !isRolling && billiards?.turn === visitors.ownId) || (table === 'bowling' && !isBallRolling && bowling?.turn === visitors.ownId)}
      <button
        onpointerdown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          onhold(true);
        }}
        onlostpointercapture={() => {
          onhold(false);
          onaction();
        }}
        oncontextmenu={(event) => event.preventDefault()}
        class="hidden touch-none font-semibold select-none pointer-coarse:block"
      >
        Hold, then release to {table === 'bowling' ? 'throw' : 'shoot'}
      </button>
    {/if}
    {#if table === 'claw' && !isClawBusy && clawTries > 0}
      <button onclick={act(() => onhold(true))} class="hidden font-semibold pointer-coarse:block">
        Drop the claw
      </button>
    {/if}
    {#if canSkip}
      <button
        onclick={act(table === 'bowling' ? visitors.skipBowlingTurn : visitors.skipBilliardsTurn)}
      >
        Skip their turn
      </button>
    {/if}
    {#if range?.phase === 'ready' && rangeLeft > 3}
      <button onclick={act(visitors.startShooting)} class="font-semibold">Start now</button>
    {:else if range?.phase === 'over'}
      <button onclick={act(visitors.joinShooting)} class="font-semibold">Another round</button>
    {/if}
    {#if table !== 'claw' && table !== 'shooting'}
      <button
        onclick={act(
          {
            billiards: visitors.newBilliardsGame,
            bowling: visitors.newBowlingGame,
            foosball: visitors.newFoosballGame
          }[table]
        )}
      >
        {isOver ? 'Play again' : 'Start over'}
      </button>
    {/if}
    <button onclick={act(() => (hasSounds = !hasSounds))} aria-pressed={hasSounds}>
      Sound {hasSounds ? 'on' : 'off'}
    </button>
    <button onclick={act(onleave)}>Leave the game</button>
  </div>
</div>
