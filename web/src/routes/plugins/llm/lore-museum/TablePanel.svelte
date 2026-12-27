<script lang="ts">
  import { untrack } from 'svelte';
  import { ballsLeft, shotMs, SKIP_AFTER_MS } from './billiards';
  import { DROP_MS, type ClawDrop } from './claw';
  import type { VisitorConnection } from './visitors.svelte';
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
    table: TableName;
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

  // They do nothing: we can go on without them
  let canSkip = $state(false);
  $effect(() => {
    canSkip = false;
    if (!billiards || billiards.is_over || billiards.turn === visitors.ownId) return;
    const timeout = setTimeout(() => (canSkip = true), SKIP_AFTER_MS + 500);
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

  let isOver = $derived(table === 'billiards' ? billiards?.is_over : foosball?.winner !== null);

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
    {#if table === 'billiards' && !isOver && !isRolling && billiards?.turn === visitors.ownId}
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
        Hold, then release to shoot
      </button>
    {/if}
    {#if table === 'claw' && !isClawBusy && clawTries > 0}
      <button onclick={act(() => onhold(true))} class="hidden font-semibold pointer-coarse:block">
        Drop the claw
      </button>
    {/if}
    {#if table === 'billiards' && canSkip}
      <button onclick={act(visitors.skipBilliardsTurn)}>Skip their turn</button>
    {/if}
    {#if table !== 'claw'}
      <button
        onclick={act(table === 'billiards' ? visitors.newBilliardsGame : visitors.newFoosballGame)}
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
