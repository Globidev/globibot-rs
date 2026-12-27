<script lang="ts">
  import { hasFallen, LANES, secondsLeft, type TriviaNow } from './trivia';

  type Props = {
    trivia: TriviaNow;
    ownId: number | null;
  };
  const { trivia, ownId }: Props = $props();

  let left = $state(0);
  $effect(() => {
    const tick = () => (left = secondsLeft(trivia, performance.now()));
    tick();
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
  });
  let fell = $derived(hasFallen(trivia, ownId));
</script>

<section
  aria-label="Lore trivia"
  class="pointer-events-none absolute top-26 left-3 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-lg bg-black/75 p-3 text-xs md:top-3"
>
  <p class="flex justify-between text-amber-200">
    <span class="font-semibold">
      {#if trivia.phase === 'ready'}
        Lore trivia
      {:else if trivia.phase === 'over'}
        That's it!
      {:else}
        Whose lore is this? · {trivia.round}/{trivia.rounds}
      {/if}
    </span>
    {#if trivia.phase !== 'over'}
      <span class="tabular-nums">{left} s</span>
    {/if}
  </p>

  {#if trivia.phase === 'ready'}
    <p class="text-sm">Get on the dance floor! Each answer has its lane.</p>
  {/if}
  {#if trivia.fact}
    <p class="text-sm font-semibold wrap-anywhere">{trivia.fact}</p>
    <ol class="grid grid-cols-2 gap-1.5">
      {#each trivia.answers as { user_id, username }, lane (user_id)}
        {@const isWrong = trivia.right !== null && trivia.right !== lane}
        <li
          class="flex min-w-0 items-center gap-1.5 rounded bg-white/10 px-2 py-1.5 {isWrong
            ? 'opacity-35'
            : ''}"
        >
          <span
            style:background={LANES[lane].color}
            class="grid size-5 shrink-0 place-items-center rounded font-bold text-black"
          >
            {LANES[lane].letter}
          </span>
          <span class="truncate">{username}</span>
          {#if trivia.right === lane}<span class="sr-only">(right)</span>✅{/if}
        </li>
      {/each}
    </ol>
  {/if}
  <p role="status" class="text-sm font-semibold empty:hidden">
    {#if fell === false}Right! One point{:else if fell}Wrong lane!{/if}
  </p>

  {#if trivia.scores.length > 0}
    <ol class="flex flex-wrap gap-x-3 gap-y-1 text-gray-200">
      {#each trivia.scores.slice(0, 6) as { member, points }, i (member.user_id)}
        <li>
          {#if i === 0 && trivia.phase === 'over' && points > 0}🏆{/if}
          {member.username}
          <span class="font-bold text-white">{points}</span>
        </li>
      {/each}
    </ol>
  {/if}
</section>
