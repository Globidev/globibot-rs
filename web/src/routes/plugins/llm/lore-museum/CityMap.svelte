<script lang="ts">
  import { untrack } from 'svelte';
  import {
    bedroomCount,
    bedroomRect,
    corridorsOf,
    LANDING,
    optionOf,
    roomRect,
    SHARED_WIDTH,
    type Bedrooms
  } from './bedrooms';
  import {
    ALLEY,
    ARENA_FURNITURE,
    ARENA_ZONES,
    CIRCUIT,
    GROUNDS,
    LANE_SPOTS,
    LANES,
    CASINO,
    CASINO_HALL,
    RANGE,
    RINGSIDE_MAT,
    UNIT,
    LASER_DOOR,
    UNIT_DOOR
  } from './arena';
  import { layoutCity, type Rect } from './city';
  import { HALF_WIDTH, TRACK } from './circuit';
  import { FLOOR_NAMES, floorAt, OPEN_FLOORS, type Floor } from './floors';
  import { LASER_AREAS } from './laser-hall';
  import { planOf } from './minimap';
  import { MALL_FURNITURE, MALL_PLATFORM, MALL_ZONES, shopRect, SHOPS, STREET } from './mall';
  import { DEFAULT_AVATAR } from './preview';
  import { COUNTERS } from './shop';
  import type { Door } from './furniture';
  import {
    HOUSE,
    HOUSE_AREAS,
    HOUSE_FURNITURE,
    HOUSE_ZONES,
    POOLS,
    MUSIC_ROOM,
    STUDIO,
    TERRACE
  } from './house';
  import type { Destination, Position } from './scene';
  import { SHARED_ROOMS, SHARED_ZONES, sharedDoorOf } from './shared-rooms';

  type Props = {
    doors: Door[];
    bedrooms: Bedrooms;
    ownBedroomNumber: number | null;
    // Where everyone is right now. We're the one without an id
    positions: () => Position[];
    ontravel: (to: Destination) => void;
  };
  const { doors, bedrooms, ownBedroomNumber, positions, ontravel }: Props = $props();

  const POSITIONS_MS = 250;

  let city = $derived(layoutCity(doors));
  // The one we're on at first
  let floor = $state<Floor>(untrack(() => floorAt(positions()[0]) ?? 'house'));
  let count = $derived(bedroomCount(bedrooms));
  let upstairs = $derived.by((): Rect => {
    const [south, west, east] = corridorsOf(count);
    return { left: west.left, right: east.right, north: LANDING.north, south: south.south };
  });
  let bounds = $derived(
    {
      museum: city.bounds,
      house: {
        left: MUSIC_ROOM.left,
        right: STUDIO.right,
        north: HOUSE.north,
        south: TERRACE.south
      },
      bedrooms: upstairs,
      arena: { ...GROUNDS, left: LANES.left },
      mall: { left: -34, right: 34, north: SHOPS.bank.back.z - 1, south: MALL_PLATFORM.south + 4 },
      laser: LASER_AREAS[0]
    }[floor]
  );
  // In a part of the map 50 m wide, for both floors to have markers of the same size
  let size = $derived(Math.max(bounds.right - bounds.left, bounds.south - bounds.north) / 110);
  let search = $state('');
  // Under the pointer, in the list or on the map
  let pointedId = $state<string | null>(null);
  let people = $state.raw<Position[]>([]);
  const on = (floor: Floor) => people.filter((position) => floorAt(position) === floor);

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
        if (search.trim() && found.length > 0) ontravel({ userId: found[0].userId });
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
        {#each OPEN_FLOORS as floor (floor)}
          <li>
            <button
              onclick={() => ontravel({ floor })}
              class="w-full cursor-pointer rounded px-2 py-1.5 text-left text-amber-200 hover:bg-white/10"
            >
              Go to: {FLOOR_NAMES[floor]}
            </button>
          </li>
        {/each}
        {#if ownBedroomNumber !== null}
          <li>
            <button
              onclick={() => ontravel({ bedroom: ownBedroomNumber })}
              class="w-full cursor-pointer rounded px-2 py-1.5 text-left text-amber-200 hover:bg-white/10"
            >
              Go to: Your room
            </button>
          </li>
        {/if}
      {/if}
      {#each found as { userId, member, pendingCount } (userId)}
        <li>
          <button
            onclick={() => ontravel({ userId })}
            onpointerenter={() => {
              pointedId = userId;
              floor = 'museum';
            }}
            onpointerleave={() => (pointedId = null)}
            onfocus={() => {
              pointedId = userId;
              floor = 'museum';
            }}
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

  <div class="flex min-h-0 w-full flex-col gap-2">
    <div class="flex gap-2" role="group" aria-label="Floor">
      {#each floor === 'laser' ? [...OPEN_FLOORS, floor] : OPEN_FLOORS as other (other)}
        <button
          onclick={() => (floor = other)}
          aria-pressed={floor === other}
          class="flex cursor-pointer items-center gap-2 rounded px-3 py-1.5 {floor === other
            ? 'bg-amber-400 font-semibold text-amber-950'
            : 'bg-white/10 hover:bg-white/20'}"
        >
          {FLOOR_NAMES[other]}
          {#if on(other).length > 0}
            <span class="text-xs tabular-nums opacity-80">{on(other).length} here</span>
          {/if}
        </button>
      {/each}
    </div>
    <svg
      viewBox="{bounds.left} {bounds.north} {bounds.right - bounds.left} {bounds.south -
        bounds.north}"
      class="min-h-0 w-full rounded sm:h-[66dvh] {floor === 'museum'
        ? 'bg-[#f3ead7]'
        : 'bg-[#141a2c]'}"
      role="group"
      aria-label="Map: {FLOOR_NAMES[floor]}"
    >
      {#if floor === 'house'}
        {#each HOUSE_AREAS as area, i (i)}
          {@render rect(
            area,
            area === HOUSE ? '#6f4a2f' : area === TERRACE ? '#4b4a4d' : '#6f4a2f'
          )}
        {/each}
        {#each HOUSE_FURNITURE as furniture, i (i)}
          {@render rect(furniture, 'rgb(0 0 0 / 0.3)')}
        {/each}
        {#each POOLS as pool, i (i)}
          {@render rect(pool, '#2bb8d6')}
        {/each}
        {#each HOUSE_ZONES as zone (zone.name)}
          <!-- The way there without a pointer is to walk -->
          <text
            onclick={() => ontravel({ zone })}
            x={zone.x}
            y={zone.z}
            text-anchor="middle"
            font-size="1.5"
            font-weight="600"
            aria-hidden="true"
            class="cursor-pointer fill-[#fde9c8] hover:fill-amber-400"
          >
            {zone.name}
          </text>
        {/each}
      {:else if floor === 'arena'}
        {@render rect(GROUNDS, '#2b3047')}
        {@render rect({ ...ALLEY, left: LANES.left }, '#3b2370')}
        {@render rect(RINGSIDE_MAT, '#5c2329')}
        {#each LANE_SPOTS as { x, z }, i (i)}
          {@render rect({ left: x - 19, right: x, north: z - 0.6, south: z + 0.6 }, '#cf9c5b')}
        {/each}
        <polygon
          points={TRACK.map(({ x, z }) => `${CIRCUIT.x + x},${CIRCUIT.z + z}`).join(' ')}
          fill="none"
          stroke="#11131b"
          stroke-width={2 * HALF_WIDTH}
          stroke-linejoin="round"
        />
        {#each ARENA_FURNITURE as furniture, i (i)}
          {@render rect(furniture, 'rgb(0 0 0 / 0.3)')}
        {/each}
        <rect
          x={-UNIT.width / 2}
          y={-UNIT.depth}
          width={UNIT.width}
          height={UNIT.depth}
          fill="#0e5a6b"
          transform="translate({RANGE.x} {RANGE.z}) rotate({(-RANGE.rotationY * 180) / Math.PI})"
        />
        <rect
          x={-CASINO_HALL.width / 2}
          y={-CASINO_HALL.depth}
          width={CASINO_HALL.width}
          height={CASINO_HALL.depth}
          fill="#6b4a12"
          transform="translate({CASINO.x} {CASINO.z}) rotate({(-CASINO.rotationY * 180) / Math.PI})"
        />
        <rect
          x={-UNIT_DOOR.width / 2}
          y={-UNIT_DOOR.depth}
          width={UNIT_DOOR.width}
          height={UNIT_DOOR.depth}
          fill="#4c2f9e"
          transform="translate({LASER_DOOR.x} {LASER_DOOR.z}) rotate({(-LASER_DOOR.rotationY *
            180) /
            Math.PI})"
        />
        {#each ARENA_ZONES as zone (zone.name)}
          <!-- The way there without a pointer is to walk -->
          <text
            onclick={() => ontravel({ zone })}
            x={{ Bowling: -45, Boxing: 27 }[zone.name] ?? zone.x}
            y={zone.z}
            text-anchor="middle"
            font-size="3.4"
            font-weight="600"
            stroke="#141a2c"
            stroke-width="0.8"
            paint-order="stroke"
            aria-hidden="true"
            class="cursor-pointer fill-[#fde9c8] hover:fill-amber-400"
          >
            {zone.name}
          </text>
        {/each}
      {:else if floor === 'laser'}
        {#each planOf(floor, { doors, city, bedrooms }).shapes as shape, i (i)}
          {@render rect(shape.rect, shape.color)}
        {/each}
      {:else if floor === 'mall'}
        {@render rect(MALL_PLATFORM, '#6b7280')}
        {@render rect(STREET, '#8a7a62')}
        {#each COUNTERS as shop (shop)}
          {@render rect(shopRect(shop), '#6f4a2f')}
        {/each}
        {#each MALL_FURNITURE as furniture, i (i)}
          {@render rect(furniture, 'rgb(0 0 0 / 0.3)')}
        {/each}
        <!-- The train -->
        {@render rect(
          {
            left: -6.6,
            right: 6.6,
            north: MALL_PLATFORM.south + 0.2,
            south: MALL_PLATFORM.south + 2.9
          },
          '#c8432b'
        )}
        {#each MALL_ZONES as zone (zone.name)}
          <!-- The way there without a pointer is to walk -->
          <text
            onclick={() => ontravel({ zone })}
            x={zone.x}
            y={zone.z}
            text-anchor="middle"
            font-size="2"
            font-weight="600"
            stroke="#141a2c"
            stroke-width="0.5"
            paint-order="stroke"
            aria-hidden="true"
            class="cursor-pointer fill-[#fde9c8] hover:fill-amber-400"
          >
            {zone.name}
          </text>
        {/each}
      {:else if floor === 'bedrooms'}
        {#each [LANDING, ...corridorsOf(count)] as area, i (i)}
          {@render rect(area, '#6f4a2f')}
        {/each}
        {#each SHARED_ROOMS as room, i (room.name)}
          {@const { left, right, north, south } = roomRect(sharedDoorOf(room), SHARED_WIDTH)}
          <g
            onclick={() => ontravel({ zone: SHARED_ZONES[i] })}
            class="cursor-pointer hover:brightness-125"
            aria-hidden="true"
          >
            {@render rect({ left, right, north, south }, '#8a6a35')}
            {#each room.name.split(' ') as word, line (line)}
              <text
                x={(left + right) / 2}
                y={(north + south) / 2 + 0.4 + (line - (room.name.split(' ').length - 1) / 2) * 1.4}
                text-anchor="middle"
                font-size="1.2"
                font-weight="600"
                fill="#fde9c8"
              >
                {word}
              </text>
            {/each}
          </g>
        {/each}
        {#each { length: count }, number (number)}
          {@const bedroom = bedrooms[number]}
          {@const { left, right, north, south } = bedroomRect(number)}
          {@const walls = bedroom && optionOf(bedroom, 'walls').color?.toString(16)}
          <!-- The way there without a pointer is to walk -->
          <g
            onclick={() => ontravel({ bedroom: number })}
            class="cursor-pointer hover:brightness-125"
            aria-hidden="true"
          >
            <rect
              x={left}
              y={north}
              width={right - left}
              height={south - north}
              rx="0.3"
              fill={walls ? `#${walls.padStart(6, '0')}` : '#2b3144'}
              stroke={number === ownBedroomNumber ? '#fbbf24' : 'none'}
              stroke-width="0.25"
            />
            {#if bedroom}
              <image
                href={bedroom.member.avatar_url ?? DEFAULT_AVATAR}
                x={(left + right) / 2 - 1.5}
                y={(north + south) / 2 - 2}
                width="3"
                height="3"
                style:clip-path="circle(50%)"
              />
            {/if}
            <text
              x={(left + right) / 2}
              y={(north + south) / 2 + (bedroom ? 2.3 : 0.3)}
              text-anchor="middle"
              font-size="0.9"
              fill={bedroom ? '#ffffff' : '#8b93ab'}
              textLength={bedroom && bedroom.member.username.length > 11 ? 5.6 : undefined}
              lengthAdjust="spacingAndGlyphs"
            >
              {bedroom?.member.username ?? 'Free'}
            </text>
          </g>
        {/each}
      {:else}
        {#each city.streets as street, i (i)}
          {@render rect(street, '#d9c5a0')}
        {/each}

        <!-- The list next to it does the same for keyboards and screen readers -->
        {#each doors as door, i (door.userId)}
          {@const { left, right, north, south } = city.rooms[i]}
          {@const isPointed = pointedId === door.userId}
          {@const center = { x: (left + right) / 2, y: (north + south) / 2 }}
          <g
            onclick={() => ontravel({ userId: door.userId })}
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
      {/if}
      <!-- We're the first, drawn last to be on top -->
      {#each on(floor).toReversed() as { id, x, z, username, avatarUrl } (id)}
        <g
          style:transform="translate({x}px, {z}px)"
          style:transition="transform {POSITIONS_MS}ms linear"
          class="pointer-events-none motion-reduce:transition-none!"
        >
          <g style:transform="scale({size})">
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
        </g>
      {/each}
    </svg>
  </div>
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

{#snippet rect({ left, right, north, south }: Rect, fill: string)}
  <rect x={left} y={north} width={right - left} height={south - north} {fill} />
{/snippet}
