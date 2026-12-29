<script lang="ts">
  import { colorOf, leftOf, ownPlayer, ranked, winnerOf, type LaserNow } from './laser-tag';
  import { BASE_SHOTS, GOAL_POINTS, MAX_SHOTS } from './laser-hall';
  import { LASER_COLORS, TEAM_NAMES } from './laser-looks';

  type Gauges = {
    energy: number;
    hasHit: boolean;
    hasHitBase: boolean;
    hasTooFew: boolean;
    home: { turn: number; distance: number };
  };
  type Props = {
    laser: LaserNow;
    ownId: number | null;
    read: () => Gauges | undefined;
    /** Like the keys, for fingers */
    onhold: (code: string, isHeld: boolean) => void;
    onfire: (isHeld: boolean) => void;
    onwin: () => void;
  };
  const { laser, ownId, read, onhold, onfire, onwin }: Props = $props();

  let own = $derived(ownPlayer(laser, ownId));
  let now = $state(performance.now());
  let gauges = $state.raw<Gauges>();
  $effect(() => {
    let frame = requestAnimationFrame(function update() {
      now = performance.now();
      gauges = read();
      frame = requestAnimationFrame(update);
    });
    return () => cancelAnimationFrame(frame);
  });

  let left = $derived(Math.ceil(leftOf(laser.left_ms, laser, now) / 1000));
  let isDown = $derived(own?.is_down ?? false);
  let isSafe = $derived(own !== null && !isDown && leftOf(own.safe_ms, laser, now) > 0);
  let isEmpty = $derived((gauges?.energy ?? MAX_SHOTS) < 1);
  let isLow = $derived((gauges?.energy ?? MAX_SHOTS) <= 5);
  // Our base was hit less than 3 seconds ago
  let isBaseHit = $derived(
    own !== null && leftOf(laser.bases_dark_ms[own.team], laser, now) > 7000
  );
  // For a moment, which team was down as a whole
  let wiped = $state<number | null>(null);
  let known = { round: -1, wipes: [0, 0] };
  $effect(() => {
    const { round, wipes } = laser;
    const team = known.round === round ? wipes.findIndex((n, i) => n > known.wipes[i]) : -1;
    known = { round, wipes };
    if (team !== -1) wiped = team;
  });
  $effect(() => {
    if (wiped === null) return;
    const timeout = setTimeout(() => (wiped = null), 3500);
    return () => clearTimeout(timeout);
  });
  let players = $derived(ranked(laser.players));
  let winner = $derived(laser.phase === 'over' ? winnerOf(laser) : null);
  let hasWon = $derived(ownId !== null && (winner?.ids.includes(ownId) ?? false));
  $effect(() => {
    if (hasWon) onwin();
  });
  const upIn = (team: number) =>
    laser.players.filter((player) => player.team === team && !player.is_down).length;
  const nameOf = (id: number) => laser.players.find((player) => player.id === id)?.name;
  const time = $derived(`${Math.floor(left / 60)}:${`${left % 60}`.padStart(2, '0')}`);

  const HOLDS = [
    { code: 'KeyA', label: 'Left', icon: 'icon-[mdi--arrow-left]' },
    { code: 'KeyW', label: 'Forward', icon: 'icon-[mdi--arrow-up]' },
    { code: 'KeyS', label: 'Back', icon: 'icon-[mdi--arrow-down]' },
    { code: 'KeyD', label: 'Right', icon: 'icon-[mdi--arrow-right]' },
    { code: 'KeyC', label: 'Crouch', icon: 'icon-[mdi--chevron-double-down]' }
  ];
</script>

{#if own && laser.phase !== 'over'}
  <!-- What shots go to, with how many we have left around it -->
  <svg
    viewBox="-30 -30 60 60"
    class="pointer-events-none absolute inset-0 m-auto size-15"
    aria-hidden="true"
  >
    <circle r="22" fill="none" stroke="rgb(0 0 0 / 0.35)" stroke-width="4" pathLength="100" />
    <circle
      r="22"
      fill="none"
      stroke={isLow ? '#ef4444' : '#fde047'}
      stroke-width="3"
      pathLength="100"
      stroke-dasharray="{((gauges?.energy ?? 0) / MAX_SHOTS) * 100} 100"
      transform="rotate(-90)"
    />
    {#each [0, 90, 180, 270] as angle (angle)}
      <line
        x1="6"
        x2={gauges?.hasHit ? 16 : 11}
        stroke={gauges?.hasHit ? '#ffffff' : colorOf(own)}
        stroke-width={gauges?.hasHit ? 4 : 2.5}
        transform="rotate({angle + (gauges?.hasHit ? 45 : 0)})"
      />
    {/each}
  </svg>
{/if}

{#if own && laser.phase === 'playing'}
  <div
    class="pointer-events-none absolute top-26 left-1/2 flex max-w-[94vw] -translate-x-1/2 items-center gap-4 rounded-lg bg-black/70 px-4 py-2 md:top-16"
  >
    <span
      class="text-center text-3xl leading-none font-black tabular-nums"
      style:color={LASER_COLORS[0]}
    >
      <span class="sr-only">{TEAM_NAMES[0]}:</span>
      {laser.team_scores[0]}
      <span class="block text-[10px] font-normal text-gray-300">
        {upIn(0)} up
      </span>
    </span>
    <span class="text-center text-xs text-gray-300">
      <span
        class="block text-2xl leading-none font-black tabular-nums {left <= 10
          ? 'text-red-400'
          : 'text-white'}"
      >
        {time}
      </span>
      You: <b class="tabular-nums" style:color={colorOf(own)}>{own.score}</b>
    </span>
    <span
      class="text-center text-3xl leading-none font-black tabular-nums"
      style:color={LASER_COLORS[1]}
    >
      <span class="sr-only">{TEAM_NAMES[1]}:</span>
      {laser.team_scores[1]}
      <span class="block text-[10px] font-normal text-gray-300">
        {upIn(1)} up
      </span>
    </span>
  </div>
{/if}

<div
  role="status"
  class="pointer-events-none absolute inset-x-0 top-[62%] flex flex-col items-center gap-2 px-4 text-center pointer-coarse:top-[54%]"
>
  {#if laser.phase === 'playing'}
    {#if wiped !== null}
      <p
        class="rounded bg-black/70 px-4 py-2 text-2xl font-black"
        style:color={LASER_COLORS[1 - wiped]}
      >
        {wiped === own?.team ? 'Your whole team is down!' : 'Their whole team is down! +30'}
      </p>
    {/if}
    {#if isDown || isEmpty}
      <p
        class="flex items-center gap-3 rounded bg-black/70 px-4 py-2 text-lg font-black text-red-400"
      >
        {#if gauges}
          <span
            class="icon-[mdi--arrow-up-bold] size-8 shrink-0"
            style:rotate="{gauges.home.turn}rad"
            aria-hidden="true"
          ></span>
        {/if}
        <span>
          {isDown ? "You're hit! Run back to your base" : 'No shots left! Your base has more'}
          {#if gauges}
            <span class="font-normal tabular-nums">{Math.round(gauges.home.distance)} m</span>
          {/if}
        </span>
      </p>
    {:else if gauges?.hasHitBase}
      <p class="rounded bg-black/70 px-4 py-2 text-xl font-black text-emerald-300">
        You hit their base! +10
      </p>
    {:else if gauges?.hasTooFew}
      <p class="rounded bg-black/70 px-4 py-2 text-lg font-bold text-amber-300">
        Their base takes {BASE_SHOTS} shots: get more at yours
      </p>
    {:else if isBaseHit}
      <p class="rounded bg-black/70 px-4 py-2 text-xl font-black text-amber-300">
        Your base was hit!
      </p>
    {:else if isSafe}
      <p class="rounded bg-black/60 px-3 py-1 text-sm text-emerald-300">
        Nobody can hit you, until you shoot
      </p>
    {/if}
  {/if}
</div>

{#if laser.phase === 'ready'}
  <div
    role="status"
    class="pointer-events-none absolute top-26 left-1/2 w-[min(28rem,94vw)] -translate-x-1/2 rounded-lg bg-black/75 p-3 text-center text-sm md:top-16"
  >
    <p class="text-2xl font-black text-amber-300 tabular-nums">Starts in {left}</p>
    <p class="text-gray-200">
      {laser.players.map(({ name }) => name).join(', ')}. Bots fill the empty places.
    </p>
    <p class="mt-2 text-xs text-gray-300">
      Hit someone: 5 points. The light that flies around the other base: 10, for {BASE_SHOTS} of your
      {MAX_SHOTS} shots. Their whole team down at once: 30. First to {GOAL_POINTS}. When you're hit,
      or out of shots, go back to your own base.
      <span class="mt-1 block pointer-coarse:hidden">
        <kbd>Click</kbd> shoot · <kbd>Shift</kbd> run · <kbd>C</kbd> crouch · <kbd>Space</kbd> jump
      </span>
    </p>
  </div>
{:else if laser.phase === 'over'}
  <div
    class="absolute top-1/2 left-1/2 max-h-[70dvh] w-[min(34rem,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-black/85 p-4 text-sm"
  >
    <h2 class="mb-1 text-center text-3xl font-black" style:color={winner?.color ?? '#ffffff'}>
      {winner ? (hasWon ? 'You win!' : `${winner.name} wins`) : 'A draw'}
    </h2>
    <p class="mb-2 text-center text-xl font-bold tabular-nums">
      <span style:color={LASER_COLORS[0]}>{laser.team_scores[0]}</span> –
      <span style:color={LASER_COLORS[1]}>{laser.team_scores[1]}</span>
    </p>

    <table class="w-full text-left">
      <thead class="text-xs text-gray-400">
        <tr>
          <th class="font-normal">Player</th>
          <th class="px-1 text-right font-normal">Points</th>
          <th class="px-1 text-right font-normal">Hits</th>
          <th class="px-1 text-right font-normal">Base</th>
          <th class="px-1 text-right font-normal">Aim</th>
          <th class="px-1 text-right font-normal">Was hit</th>
          <th class="pl-2 font-normal max-sm:hidden">Hit the most</th>
        </tr>
      </thead>
      <tbody>
        {#each players as player (player.id)}
          <tr class={player.id === ownId ? 'bg-white/15 font-semibold' : ''}>
            <td class="max-w-36 truncate py-0.5" style:color={colorOf(player)}>
              {player.user_id === null ? '🤖 ' : ''}{player.name}
            </td>
            <td class="px-1 text-right tabular-nums">{player.score}</td>
            <td class="px-1 text-right tabular-nums">{player.hits}</td>
            <td class="px-1 text-right tabular-nums">{player.bases}</td>
            <td class="px-1 text-right tabular-nums">
              {player.shots > 0
                ? `${Math.round((100 * (player.hits + player.bases)) / player.shots)}%`
                : '–'}
            </td>
            <td class="px-1 text-right tabular-nums">{player.tagged}</td>
            <td class="max-w-32 truncate pl-2 max-sm:hidden">
              {player.favorite
                ? `${nameOf(player.favorite[0]) ?? 'Someone who left'} ×${player.favorite[1]}`
                : ''}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="mt-2 text-center text-xs text-gray-400">The hall closes in {left} s</p>
  </div>
{/if}

{#if laser.phase !== 'over'}
  <div
    class="absolute inset-x-3 bottom-[calc(var(--bottom)+4.5rem)] hidden items-end justify-between gap-2 pointer-coarse:flex"
  >
    <div class="flex flex-wrap gap-1">
      {#each HOLDS as { code, label, icon } (code)}
        <button
          onpointerdown={() => onhold(code, true)}
          onpointerup={() => onhold(code, false)}
          onpointercancel={() => onhold(code, false)}
          onpointerleave={() => onhold(code, false)}
          aria-label={label}
          class="flex size-12 touch-none items-center justify-center rounded bg-black/60 select-none"
        >
          <span class="{icon} size-6" aria-hidden="true"></span>
        </button>
      {/each}
    </div>
    <button
      onpointerdown={() => onfire(true)}
      onpointerup={() => onfire(false)}
      onpointercancel={() => onfire(false)}
      onpointerleave={() => onfire(false)}
      class="size-20 shrink-0 touch-none rounded-full bg-red-600/90 font-black select-none"
    >
      Shoot
    </button>
  </div>
{/if}
