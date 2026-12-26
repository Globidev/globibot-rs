<script lang="ts">
  import { ARRIVAL, layoutCity } from './city';
  import type { Door } from './furniture';
  import type { Position } from './scene';

  type Props = {
    doors: Door[];
    // Where everyone is right now. We're the one without an id
    positions: () => Position[];
    // To someone's door, or back to the lounge with null
    ontravel: (userId: string | null) => void;
  };
  const { doors, positions, ontravel }: Props = $props();

  const POSITIONS_MS = 250;

  let city = $derived(layoutCity(doors));
  let search = $state('');
  // Under the pointer, in the list or on the map
  let pointedId = $state<string | null>(null);
  let people = $state.raw<Position[]>([]);

  const plain = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const isFound = ({ member }: Door) => plain(member.username).includes(plain(search.trim()));
  let found = $derived(doors.filter(isFound));

  $effect(() => {
    people = positions();
    const interval = setInterval(() => (people = positions()), POSITIONS_MS);
    return () => clearInterval(interval);
  });
</script>

<div class="flex min-h-0 flex-col gap-4 sm:flex-row">
  <div class="flex min-h-0 flex-col gap-2 sm:w-56 sm:shrink-0">
    <form
      onsubmit={(event) => {
        event.preventDefault();
        if (search.trim() && found.length > 0) ontravel(found[0].userId);
      }}
    >
      <input
        {@attach (input) => {
          // Phones would cover the map with their keyboard
          const hasKeyboard = window.matchMedia('(pointer: fine)').matches;
          // Once the dialog is open: it focuses its first button
          if (hasKeyboard) requestAnimationFrame(() => input.focus());
        }}
        bind:value={search}
        type="search"
        placeholder="Find someone…"
        aria-label="Find someone"
        autocomplete="off"
        class="w-full rounded border border-gray-600 bg-black/60 px-3 py-2 outline-none focus:border-amber-400"
      />
    </form>
    <ul class="max-h-32 min-h-0 flex-1 overflow-y-auto sm:max-h-none sm:basis-0">
      {#if !search.trim()}
        <li>
          <button
            onclick={() => ontravel(null)}
            class="w-full cursor-pointer rounded px-2 py-1.5 text-left text-amber-200 hover:bg-white/10"
          >
            The lounge
          </button>
        </li>
      {/if}
      {#each found as { userId, member, pendingCount } (userId)}
        <li>
          <button
            onclick={() => ontravel(userId)}
            onpointerenter={() => (pointedId = userId)}
            onpointerleave={() => (pointedId = null)}
            onfocus={() => (pointedId = userId)}
            onblur={() => (pointedId = null)}
            class="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-white/10"
          >
            <img src={member.avatar_url} alt="" class="size-5 shrink-0 rounded-full" />
            <span class="truncate">{member.username}</span>
            {#if pendingCount > 0}
              <span class="ml-auto shrink-0 text-xs text-amber-400">{pendingCount} pending</span>
            {/if}
          </button>
        </li>
      {:else}
        <li class="px-2 py-1.5 text-gray-400">Nobody by that name</li>
      {/each}
    </ul>
  </div>

  <svg
    viewBox="{city.bounds.left} {city.bounds.north} {city.bounds.right - city.bounds.left} {city
      .bounds.south - city.bounds.north}"
    class="min-h-0 w-full rounded bg-[#f3ead7] sm:h-[70dvh]"
    role="group"
    aria-label="Map of the museum"
  >
    {#each city.streets as { left, right, north, south }, i (i)}
      <rect x={left} y={north} width={right - left} height={south - north} fill="#d9c5a0" />
    {/each}
    <text x={ARRIVAL.x} y="1.4" text-anchor="middle" font-size="4" fill="#3a2217">Lounge</text>

    <!-- The list next to it does the same for keyboards and screen readers -->
    {#each doors as door, i (door.userId)}
      {@const { left, right, north, south } = city.rooms[i]}
      {@const isPointed = pointedId === door.userId}
      {@const center = { x: (left + right) / 2, y: (north + south) / 2 }}
      <g
        onclick={() => ontravel(door.userId)}
        onpointerenter={() => (pointedId = door.userId)}
        onpointerleave={() => (pointedId = null)}
        opacity={isFound(door) ? 1 : 0.2}
        class="cursor-pointer"
        aria-hidden="true"
      >
        <rect
          x={left + 0.3}
          y={north + 0.3}
          width={right - left - 0.6}
          height={south - north - 0.6}
          rx="0.6"
          fill={isPointed ? '#b8862f' : '#7a3a50'}
        />
        <image
          href={door.member.avatar_url}
          x={center.x - 3.2}
          y={center.y - 3.2}
          width="6.4"
          height="6.4"
          style:clip-path="circle(50%)"
        />
      </g>
    {/each}

    {#each doors as { userId, member }, i (userId)}
      {#if pointedId === userId}
        {@const { left, right, north } = city.rooms[i]}
        {@render label((left + right) / 2, north, member.username)}
      {/if}
    {/each}
    <!-- We're the first, drawn last to be on top -->
    {#each people.toReversed() as { id, x, z, username, avatarUrl } (id)}
      <g
        style:transform="translate({x}px, {z}px)"
        style:transition="transform {POSITIONS_MS}ms linear"
        class="pointer-events-none motion-reduce:transition-none!"
      >
        <circle r="3.2" fill={id === null ? '#dc2626' : '#16a34a'} />
        <circle r="2.7" fill="white" />
        <image
          href={avatarUrl}
          x="-2.5"
          y="-2.5"
          width="5"
          height="5"
          style:clip-path="circle(50%)"
        />
        {@render label(0, -3.2, username)}
      </g>
    {/each}
  </svg>
</div>

{#snippet label(x: number, y: number, text: string)}
  <text
    {x}
    y={y - 0.6}
    text-anchor="middle"
    font-size="3.6"
    font-weight="600"
    fill="#231509"
    stroke="#f3ead7"
    stroke-width="1"
    paint-order="stroke"
    class="pointer-events-none"
  >
    {text}
  </text>
{/snippet}
