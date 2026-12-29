<script lang="ts">
  import { colorOf, leftOf, ownPlayer, ranked, winnerOf, type LaserNow } from './laser-tag';
  import { LASER_COLORS, TEAM_NAMES } from './laser-looks';

  type Props = {
    laser: LaserNow;
    ownId: number | null;
    read: () => { heat: number; isTooHot: boolean; base: number; hasHit: boolean } | undefined;
    /** Like the keys, for fingers */
    onhold: (code: string, isHeld: boolean) => void;
    onfire: (isHeld: boolean) => void;
    onwin: () => void;
  };
  const { laser, ownId, read, onhold, onfire, onwin }: Props = $props();

  let own = $derived(ownPlayer(laser, ownId));
  let now = $state(performance.now());
  let gauges = $state.raw<ReturnType<Props['read']>>();
  $effect(() => {
    let frame = requestAnimationFrame(function update() {
      now = performance.now();
      gauges = read();
      frame = requestAnimationFrame(update);
    });
    return () => cancelAnimationFrame(frame);
  });

  let left = $derived(Math.ceil(leftOf(laser.left_ms, laser, now) / 1000));
  let dark = $derived(own ? leftOf(own.dark_ms, laser, now) : 0);
  let isSafe = $derived(own !== null && dark === 0 && leftOf(own.safe_ms, laser, now) > 0);
  let players = $derived(ranked(laser.players));
  let winner = $derived(laser.phase === 'over' ? winnerOf(laser) : null);
  let hasWon = $derived(ownId !== null && (winner?.ids.includes(ownId) ?? false));
  $effect(() => {
    if (hasWon) onwin();
  });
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
  <!-- What shots go to, with how hot the blaster is around it -->
  <svg
    viewBox="-30 -30 60 60"
    class="pointer-events-none absolute inset-0 m-auto size-15"
    aria-hidden="true"
  >
    <circle r="22" fill="none" stroke="rgb(0 0 0 / 0.35)" stroke-width="4" pathLength="100" />
    <circle
      r="22"
      fill="none"
      stroke={gauges?.isTooHot ? '#ef4444' : '#fde047'}
      stroke-width="3"
      pathLength="100"
      stroke-dasharray="{(gauges?.heat ?? 0) * 100} 100"
      transform="rotate(-90)"
    />
    {#if gauges && gauges.base > 0}
      <circle
        r="27"
        fill="none"
        stroke="#ffffff"
        stroke-width="3"
        pathLength="100"
        stroke-dasharray="{gauges.base * 100} 100"
        transform="rotate(-90)"
      />
    {/if}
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
    {#if laser.has_teams}
      <span class="text-3xl font-black tabular-nums" style:color={LASER_COLORS[0]}>
        <span class="sr-only">{TEAM_NAMES[0]}:</span>
        {laser.team_scores[0]}
      </span>
    {:else}
      <span class="max-w-40 truncate text-sm" style:color={colorOf(players[0])}>
        1. {players[0].name}
        <b class="tabular-nums">{players[0].score}</b>
      </span>
    {/if}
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
    {#if laser.has_teams}
      <span class="text-3xl font-black tabular-nums" style:color={LASER_COLORS[1]}>
        <span class="sr-only">{TEAM_NAMES[1]}:</span>
        {laser.team_scores[1]}
      </span>
    {:else}
      <span class="text-sm whitespace-nowrap">
        {players.findIndex(({ id }) => id === own.id) + 1} of {players.length}
      </span>
    {/if}
  </div>
{/if}

<div
  role="status"
  class="pointer-events-none absolute inset-x-0 top-[62%] flex flex-col items-center gap-2 px-4 text-center"
>
  {#if laser.phase === 'playing' && dark > 0}
    <p class="rounded bg-black/70 px-4 py-2 text-2xl font-black text-red-400">
      You're hit! Back in {Math.ceil(dark / 1000)}
    </p>
  {:else if laser.phase === 'playing' && isSafe}
    <p class="rounded bg-black/60 px-3 py-1 text-sm text-emerald-300">
      Nobody can hit you for a moment
    </p>
  {:else if gauges && gauges.base > 0}
    <p class="rounded bg-black/60 px-3 py-1 text-sm">Keep aiming at their base…</p>
  {:else if gauges?.isTooHot}
    <p class="rounded bg-black/60 px-3 py-1 text-sm text-red-300">Too hot! Let it cool down</p>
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
      Hit people: 100 points. With more than 3 of you there are two teams: aim at the light of the
      other base for 3 seconds for 500 more. Don't shoot too fast, or your blaster overheats.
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
    {#if laser.has_teams}
      <p class="mb-2 text-center text-xl font-bold tabular-nums">
        <span style:color={LASER_COLORS[0]}>{laser.team_scores[0]}</span> –
        <span style:color={LASER_COLORS[1]}>{laser.team_scores[1]}</span>
      </p>
    {/if}
    <table class="w-full text-left">
      <thead class="text-xs text-gray-400">
        <tr>
          <th class="font-normal">Player</th>
          <th class="px-1 text-right font-normal">Points</th>
          <th class="px-1 text-right font-normal">Hits</th>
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
            <td class="px-1 text-right tabular-nums">
              {player.shots > 0 ? `${Math.round((100 * player.hits) / player.shots)}%` : '–'}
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
