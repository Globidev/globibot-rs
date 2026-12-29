<!-- The map of a floor, but the ground floor: `HousePlan.svelte` -->
<script lang="ts">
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
  import type { City, Rect } from './city';
  import { HALF_WIDTH, TRACK } from './circuit';
  import { FLOOR_NAMES, type Floor } from './floors';
  import { LASER_AREAS } from './laser-hall';
  import { planOf } from './minimap';
  import { MALL_FURNITURE, MALL_PLATFORM, MALL_ZONES, shopRect, SHOPS, STREET } from './mall';
  import { DEFAULT_AVATAR } from './preview';
  import { COUNTERS } from './shop';
  import type { Door } from './furniture';
  import type { Destination, Position } from './scene';
  import { SHARED_ROOMS, SHARED_ZONES, sharedDoorOf } from './shared-rooms';

  type Props = {
    floor: Exclude<Floor, 'house'>;
    doors: Door[];
    /** Of these doors */
    city: City;
    bedrooms: Bedrooms;
    ownBedroomNumber: number | null;
    /** The ones on this floor. We're the first, without an id */
    people: Position[];
    /** How often they move */
    everyMs: number;
    /** The others are dimmed */
    isFound: (door: Door) => boolean;
    /** Whose room is under the pointer, here or in a list */
    pointedId: string | null;
    ontravel: (to: Destination, name: string) => void;
  };
  let {
    floor,
    doors,
    city,
    bedrooms,
    ownBedroomNumber,
    people,
    everyMs,
    isFound,
    pointedId = $bindable(),
    ontravel
  }: Props = $props();

  let count = $derived(bedroomCount(bedrooms));
  let upstairs = $derived.by((): Rect => {
    const [south, west, east] = corridorsOf(count);
    return { left: west.left, right: east.right, north: LANDING.north, south: south.south };
  });
  let bounds = $derived(
    {
      museum: city.bounds,
      bedrooms: upstairs,
      arena: { ...GROUNDS, left: LANES.left },
      mall: { left: -34, right: 34, north: SHOPS.bank.back.z - 1, south: MALL_PLATFORM.south + 4 },
      laser: LASER_AREAS[0]
    }[floor]
  );
  // In a part of the map 50 m wide, for every floor to have markers of the same size
  let size = $derived(Math.max(bounds.right - bounds.left, bounds.south - bounds.north) / 110);
</script>

<svg
  viewBox="{bounds.left} {bounds.north} {bounds.right - bounds.left} {bounds.south - bounds.north}"
  class="max-h-[80dvh] w-full border-8 border-[#1B1924] font-serif md:h-[calc(100dvh-13rem)] {floor ===
  'museum'
    ? 'bg-[#f3ead7]'
    : 'bg-[#141a2c]'}"
  role="group"
  aria-label="Map: {FLOOR_NAMES[floor]}"
>
  {#if floor === 'arena'}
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
      transform="translate({LASER_DOOR.x} {LASER_DOOR.z}) rotate({(-LASER_DOOR.rotationY * 180) /
        Math.PI})"
    />
    {#each ARENA_ZONES as zone (zone.name)}
      <!-- The way there without a pointer is to walk -->
      <text
        onclick={() => ontravel({ zone }, zone.name)}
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
        onclick={() => ontravel({ zone }, zone.name)}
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
        onclick={() => ontravel({ zone: SHARED_ZONES[i] }, room.name)}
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
        onclick={() =>
          ontravel(
            { bedroom: number },
            bedroom ? `the bedroom of ${bedroom.member.username}` : 'a free bedroom'
          )}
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
        onclick={() => ontravel({ userId: door.userId }, `the room of ${door.member.username}`)}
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
  {#each people.toReversed() as { id, x, z, username, avatarUrl } (id)}
    <g
      style:transform="translate({x}px, {z}px)"
      style:transition="transform {everyMs}ms linear"
      class="pointer-events-none motion-reduce:transition-none!"
    >
      <g style:transform="scale({size})">
        <rect x="-3" y="-3" width="6" height="6" fill={id === null ? '#FFB900' : '#05DF72'} />
        <image href={avatarUrl} x="-2.5" y="-2.5" width="5" height="5" />
        {@render label(0, -3.2, username)}
      </g>
    </g>
  {/each}
</svg>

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
