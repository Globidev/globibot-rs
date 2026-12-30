<!-- "Where to?": the map of every floor, who is around, and a search of people and places -->
<script lang="ts">
  import { untrack } from 'svelte';
  import whereTo from '$lib/assets/map/where-to.webp';
  import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
  import type { Bedrooms } from './bedrooms';
  import { layoutCity } from './city';
  import FloorPlan from './FloorPlan.svelte';
  import { FLOOR_NAMES, floorAt, OPEN_FLOORS, type Floor } from './floors';
  import type { Door } from './furniture';
  import HousePlan from './HousePlan.svelte';
  import { HOUSE_ZONES } from './house';
  import { FLOOR_ICONS, isInArea, plain, PLACES, zonesOf, type HouseArea } from './map-areas';
  import { closestFirst, onPlans, placeName, wayTo } from './minimap';
  import { DEFAULT_AVATAR } from './preview';
  import type { Destination, Position } from './scene';

  type Props = {
    doors: Door[];
    bedrooms: Bedrooms;
    ownBedroomNumber: number | null;
    // Where everyone is right now. We're the one without an id
    positions: () => Position[];
    /** On the couches, from Discord */
    loungers: DiscordMember[];
    ontravel: (to: Destination, name: string) => void;
    onclose: () => void;
  };
  const { doors, bedrooms, ownBedroomNumber, positions, loungers, ontravel, onclose }: Props =
    $props();

  const POSITIONS_MS = 250;
  const GLIDE_MS = 650;
  const MAX_RESULTS = 8;
  // On the couch. The others are in the list under it
  const MAX_SEATED = 3;
  const SHIRTS = ['#35906A', '#6F7685', '#A9742F'];
  // Of the dance floor
  const TILES = '#8ABE3A #35B06C #33AA89 #3BC1C1 #38A9BB #3286A9 #2A6091 #4B3FB0'.split(' ');
  const CINEMA = { zone: HOUSE_ZONES.find(({ name }) => name === 'Cinema')! };

  let city = $derived(layoutCity(doors));
  let rooms = $derived({ doors, city, bedrooms });
  // The one we're on at first
  let floor = $state<Floor>(untrack(() => floorAt(positions()[0]) ?? 'house'));
  let areFloorsListed = $state(false);
  let search = $state('');
  let pointedId = $state<string | null>(null);
  let pointedArea = $state<HouseArea | null>(null);
  let openGroup = $state<string | null>(null);
  let openedId = $state<string | null>(null);
  let people = $state.raw<Position[]>(untrack(() => positions()));
  let leaving = $state.raw<{ name: string; at: { x: number; z: number } } | null>(null);
  let leavingTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const interval = setInterval(() => (people = positions()), POSITIONS_MS);
    return () => {
      clearInterval(interval);
      clearTimeout(leavingTimer);
    };
  });

  /** We glide there first when it's on the plan that's shown */
  function travel(to: Destination, name: string) {
    clearTimeout(leavingTimer);
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isHere = floorAt(people[0]) === 'house' && floor === 'house';
    if (isStill || !isHere || !('zone' in to) || floorAt(to.zone) !== 'house')
      return ontravel(to, name);
    leaving = { name, at: to.zone };
    leavingTimer = setTimeout(() => ontravel(to, name), GLIDE_MS);
  }

  let shown = $derived(onPlans(people));
  const on = (floor: Floor) => shown.filter((position) => floorAt(position) === floor);
  const howMany = (floor: Floor) => {
    // We know that we're here
    const count = on(floor).filter(({ id }) => id !== null).length;
    return count > 0 ? `${count} here` : '';
  };

  type Around = {
    key: string;
    name: string;
    avatarUrl: string;
    place: string;
    way: Destination | null;
  };
  let around = $derived<Around[]>([
    ...closestFirst(people[0], people.slice(1)).map((person) => ({
      key: `${person.id}`,
      name: person.username,
      avatarUrl: person.avatarUrl,
      place: placeName(person, rooms),
      way: wayTo(person, rooms)
    })),
    ...loungers.map(({ user_id, username, avatar_url }) => ({
      key: `discord ${user_id}`,
      name: username,
      avatarUrl: avatar_url ?? DEFAULT_AVATAR,
      place: 'On the couches, from Discord',
      way: CINEMA
    }))
  ]);
  // Without the floor, for small texts
  const shortPlace = (place: string) => place.split(', ').at(-1)!;

  let query = $derived(plain(search));
  const matches = (name: string) => plain(name).includes(query);
  const isFound = ({ member }: Door) => matches(member.username);
  type Result = { key: string; name: string; about: string; picture: string; go: () => void };
  let results = $derived<Result[]>(
    query === ''
      ? []
      : [
          ...around.flatMap(({ key, name, avatarUrl, place, way }) =>
            way
              ? [{ key, name, about: place, picture: avatarUrl, go: () => travel(way, name) }]
              : []
          ),
          ...doors.map(({ userId, member }) => ({
            key: `room ${userId}`,
            name: member.username,
            about: 'Their room in the museum',
            picture: member.avatar_url,
            go: () => visit(userId, member.username)
          })),
          ...PLACES.map(({ name, floor, icon, to }) => ({
            key: `place ${floor} ${name}`,
            name,
            about: 'floor' in to ? howMany(floor) || 'Nobody there' : FLOOR_NAMES[floor],
            picture: icon,
            go: () => travel(to, name)
          }))
        ]
          .filter(({ name }) => matches(name))
          .slice(0, MAX_RESULTS)
  );

  const visit = (userId: string, name: string) => travel({ userId }, `the room of ${name}`);
  const bedroomOf = (userId: string): number | null => {
    const own = Object.entries(bedrooms).find(([, { member }]) => member.user_id === userId);
    return own ? Number(own[0]) : null;
  };
  let pending = $derived(doors.filter(({ pendingCount }) => pendingCount > 0));

  let peek = $derived.by(() => {
    if (pointedArea) {
      const area = pointedArea;
      const names = on('house')
        .filter((person) => person.id !== null && isInArea(area, person))
        .map(({ username }) => username);
      const spots = zonesOf(area).map(({ name }) => name);
      return {
        icon: area.icon,
        name: area.name,
        about:
          names.length > 0
            ? `${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} here`
            : spots.length > 1
              ? spots.join(', ')
              : 'Nobody there'
      };
    }
    return ownBedroomNumber === null
      ? { icon: FLOOR_ICONS.bedrooms, name: 'No room yet', about: 'Claim a free one upstairs' }
      : { icon: FLOOR_ICONS.house, name: 'Your room', about: 'Just how you left it' };
  });

  const GOLD_BUTTON =
    'cursor-pointer bg-[#B8862F] font-bold text-[#1F1405] shadow-[0_4px_0_#5C4014] hover:brightness-110';
  const GREY_BUTTON = 'cursor-pointer bg-[#56536E] font-semibold hover:brightness-110';
</script>

<!-- On phones: the search, the map, then people -->
<div
  class="where-to grid border-8 border-[#492C21] border-t-[#6B4430] bg-[#2C2B39] text-base text-[#F5F1E6] md:min-h-[min(50rem,calc(100dvh-1.5rem))] md:grid-cols-[19rem_minmax(0,1fr)] md:grid-rows-[auto_1fr]"
>
  <div class="flex flex-col gap-3 bg-[#383748] p-4 pb-2 md:px-5">
    <h2 id="museum-map-title">
      <img
        src={whereTo}
        alt="Where to?"
        width="720"
        height="234"
        class="-mt-1 h-auto w-52 md:w-full"
      />
    </h2>
    <form
      onsubmit={(event) => {
        event.preventDefault();
        results[0]?.go();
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
        placeholder="Find a person or a place"
        aria-label="Find a person or a place"
        autocomplete="off"
        class="h-11 w-full border border-[#A5A1BB] bg-[#2C2B39] px-3 placeholder:text-[#D3CFDE]"
      />
    </form>
    {#if query}
      <ul class="flex flex-col">
        {#each results as { key, name, about, picture, go } (key)}
          <li>
            <button
              onclick={go}
              class="flex w-full cursor-pointer items-center gap-3 px-2 py-1.5 text-left hover:bg-[#454359]"
            >
              <img src={picture} alt="" class="size-9 shrink-0 object-contain" />
              <span class="min-w-0 grow">
                <span class="block truncate font-semibold">{name}</span>
                <span class="block truncate text-sm text-[#D3CFDE]">{about}</span>
              </span>
            </button>
          </li>
        {:else}
          <li class="px-2 py-1.5 text-[#D3CFDE]">Nothing by that name</li>
        {/each}
      </ul>
    {/if}
  </div>

  <div class="flex min-w-0 flex-col gap-3 p-4 md:col-start-2 md:row-span-2 md:row-start-1 md:p-5">
    <div class="flex items-center gap-3">
      <div class="relative z-10">
        <button
          onclick={() => (areFloorsListed = !areFloorsListed)}
          aria-expanded={areFloorsListed}
          class="flex h-11 cursor-pointer items-center gap-2 border border-[#A5A1BB] bg-[#383748] px-3 hover:brightness-110"
        >
          <span class="font-bold whitespace-nowrap md:text-lg">{FLOOR_NAMES[floor]}</span>
          <span class="hidden text-sm whitespace-nowrap text-[#D3CFDE] sm:inline"
            >{howMany(floor)}</span
          >
          <span
            class="icon-[mdi--chevron-down] size-5 {areFloorsListed ? 'rotate-180' : ''}"
            aria-hidden="true"
          ></span>
        </button>
        {#if areFloorsListed}
          <div
            class="absolute top-13 left-0 flex w-72 flex-col border border-[#A5A1BB] bg-[#454359] p-2 shadow-[6px_6px_0_rgb(0_0_0/0.45)]"
          >
            {#each floor === 'laser' ? [...OPEN_FLOORS, floor] : OPEN_FLOORS as other (other)}
              <button
                onclick={() => {
                  floor = other;
                  areFloorsListed = false;
                }}
                aria-pressed={floor === other}
                class="flex h-12 cursor-pointer items-center gap-3 px-2 text-left {floor === other
                  ? 'bg-[#67638A]'
                  : 'hover:bg-[#56536E]'}"
              >
                <img src={FLOOR_ICONS[other]} alt="" class="size-10" />
                <span class="grow font-semibold">{FLOOR_NAMES[other]}</span>
                <span class="text-sm text-[#DEDAE8]">{howMany(other)}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      {#if floor !== 'laser'}
        <button
          onclick={() => travel({ floor }, FLOOR_NAMES[floor])}
          aria-label="Go to: {FLOOR_NAMES[floor]}"
          class="h-11 px-5 {GREY_BUTTON}"
        >
          Go
        </button>
      {/if}
      <button
        onclick={onclose}
        aria-label="Close"
        class="ml-auto grid size-11 cursor-pointer place-items-center hover:bg-[#454359]"
      >
        <span class="icon-[mdi--close] size-6" aria-hidden="true"></span>
      </button>
    </div>

    {#if floor === 'house'}
      <HousePlan
        people={on('house')}
        everyMs={POSITIONS_MS}
        leavingFor={leaving?.at ?? null}
        glideMs={GLIDE_MS}
        bind:pointed={pointedArea}
        ontravel={travel}
      />
    {:else}
      <FloorPlan
        {floor}
        {doors}
        {city}
        {bedrooms}
        {ownBedroomNumber}
        people={on(floor)}
        everyMs={POSITIONS_MS}
        {isFound}
        bind:pointedId
        ontravel={travel}
      />
    {/if}

    <div class="flex h-6 items-center justify-center gap-4">
      <p role="status" class="font-semibold text-[#FFB900]">
        {leaving ? `Off to ${leaving.name}` : ''}
      </p>
      {#if leaving}
        <div class="flex gap-0.5 bg-[#1B1924] p-0.5" aria-hidden="true">
          {#each TILES as color, i (color)}
            <span
              class="tile h-4 w-6"
              style:background={color}
              style:animation-delay="{(i * GLIDE_MS) / TILES.length}ms"
            ></span>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <div class="flex flex-col gap-3 bg-[#383748] p-4 pt-2 md:col-start-1 md:px-5 md:pb-5">
    {#if !query}
      <h3 class="font-semibold text-[#D3CFDE]">Around now</h3>
      <div class="relative flex justify-center gap-1 px-5 pb-11">
        <div
          class="absolute inset-x-2 bottom-0 h-24 border-t-[7px] border-[#456052] bg-[#33473D]"
          aria-hidden="true"
        ></div>
        {#each around.slice(0, MAX_SEATED) as { key, name, avatarUrl, place, way }, i (key)}
          <button
            onclick={() => way && travel(way, name)}
            disabled={way === null}
            title={place}
            aria-label="Join {name}: {place}"
            class="relative z-1 flex min-w-0 flex-1 flex-col items-center enabled:cursor-pointer enabled:hover:brightness-110"
          >
            <span
              class="mb-1 max-w-full truncate rounded-md bg-[#0B0B12]/85 px-1.5 text-sm font-bold"
            >
              {name}
            </span>
            <img src={avatarUrl} alt="" class="size-13" />
            <span
              class="h-5 w-15 border-x-[10px] border-black/20 bg-clip-border"
              style:background={SHIRTS[i]}
            ></span>
            <span class="absolute top-full mt-2.5 max-w-full truncate text-xs">
              {shortPlace(place)}
            </span>
          </button>
        {/each}
        {#if around.length < MAX_SEATED}
          <button
            onclick={() => travel(CINEMA, 'Cinema')}
            aria-label="Take a seat in the cinema"
            class="relative mt-14 mb-2 h-11 flex-1 {GOLD_BUTTON}"
          >
            Sit
          </button>
        {/if}
        <div
          class="absolute inset-x-0 bottom-0 grid h-10 place-items-center border-x-16 border-t-[7px] border-[#33473D] bg-[#2C3D35] text-sm font-semibold"
        >
          {around.length === 0 ? 'Nobody else yet' : ''}
        </div>
      </div>

      <div class="flex items-center gap-3">
        <img src={FLOOR_ICONS.bedrooms} alt="" class="size-14" />
        <span class="grow">
          <span class="block text-lg font-bold">Bedrooms</span>
          <span class="block text-sm text-[#D3CFDE]">{howMany('bedrooms') || 'Nobody there'}</span>
        </span>
        <button
          onclick={() => (floor = 'bedrooms')}
          aria-label="See the bedrooms"
          class="h-11 cursor-pointer border border-[#A5A1BB] px-4 font-semibold hover:bg-[#454359]"
        >
          See
        </button>
      </div>

      <div class="flex flex-col">
        {#if around.length > MAX_SEATED}
          {#snippet everyoneAround()}
            {#each around as { key, name, avatarUrl, place, way } (key)}
              {@render person(name, avatarUrl, shortPlace(place), () => way && travel(way, name))}
            {/each}
          {/snippet}
          {@render group('Here now', around.length, everyoneAround)}
        {/if}
        {#if pending.length > 0}
          {#snippet everyPending()}{@render owners(pending)}{/snippet}
          {@render group('Pending', pending.length, everyPending)}
        {/if}
        {#snippet everyone()}{@render owners(doors)}{/snippet}
        {@render group('Everyone', doors.length, everyone)}
      </div>
    {/if}

    <div class="mt-auto flex flex-col gap-2">
      {#if !query && !openGroup}
        <div class="hidden min-h-24 items-center gap-3 md:flex">
          <img src={peek.icon} alt="" class="size-24" />
          <span class="min-w-0">
            <span class="block font-serif text-xl leading-tight font-bold">{peek.name}</span>
            <span class="mt-1 line-clamp-3 text-sm text-[#D3CFDE]">{peek.about}</span>
          </span>
        </div>
      {/if}
      <button
        onclick={() =>
          ownBedroomNumber === null
            ? (floor = 'bedrooms')
            : travel({ bedroom: ownBedroomNumber }, 'your room')}
        class="flex h-12 items-center justify-center gap-2 {GREY_BUTTON}"
      >
        <span class="icon-[mdi--home-outline] size-5" aria-hidden="true"></span>
        {ownBedroomNumber === null ? 'Find a free room' : 'Go home'}
      </button>
    </div>
  </div>
</div>

{#snippet group(name: string, count: number, list: import('svelte').Snippet)}
  {@const isOpen = openGroup === name}
  <div class="border-b border-[#504E64]">
    <button
      onclick={() => {
        openGroup = isOpen ? null : name;
        openedId = null;
      }}
      aria-expanded={isOpen}
      class="flex h-11 w-full cursor-pointer items-center gap-2 text-left font-semibold hover:bg-[#454359]"
    >
      <span class="grow">{name}</span>
      <span class={name === 'Pending' ? 'text-[#FFB900]' : 'text-[#D3CFDE]'}>{count}</span>
      <span class="icon-[mdi--chevron-down] size-5 {isOpen ? 'rotate-180' : ''}" aria-hidden="true"
      ></span>
    </button>
    {#if isOpen}
      <ul class="flex max-h-52 flex-col overflow-y-auto pb-2">{@render list()}</ul>
    {/if}
  </div>
{/snippet}

{#snippet person(name: string, avatarUrl: string, about: string, go: () => void)}
  <li>
    <button
      onclick={go}
      class="flex w-full cursor-pointer items-center gap-3 px-2 py-1.5 text-left hover:bg-[#454359]"
    >
      <img src={avatarUrl} alt="" class="size-8 shrink-0" />
      <span class="grow truncate">{name}</span>
      <span class="max-w-28 shrink-0 truncate text-sm text-[#D3CFDE]">{about}</span>
    </button>
  </li>
{/snippet}

<!-- Straight to their room of the museum, unless they also have a bedroom -->
{#snippet owners(list: Door[])}
  {#each list as { userId, member, pendingCount } (userId)}
    {@const bedroom = bedroomOf(userId)}
    {@const isOpen = openedId === userId}
    <li class={isOpen ? 'bg-[#454359]' : ''}>
      <button
        onclick={() =>
          bedroom === null ? visit(userId, member.username) : (openedId = isOpen ? null : userId)}
        onpointerenter={() => (pointedId = userId)}
        onpointerleave={() => (pointedId = null)}
        onfocus={() => (pointedId = userId)}
        onblur={() => (pointedId = null)}
        aria-expanded={bedroom === null ? undefined : isOpen}
        class="flex w-full cursor-pointer items-center gap-3 px-2 py-1.5 text-left hover:bg-[#454359]"
      >
        <img src={member.avatar_url} alt="" class="size-8 shrink-0" />
        <span class="grow truncate">{member.username}</span>
        {#if pendingCount > 0}
          <span class="shrink-0 text-sm font-semibold text-[#FFB900]">{pendingCount} pending</span>
        {/if}
      </button>
      {#if isOpen && bedroom !== null}
        <div class="flex gap-2 px-2 pt-1 pb-3">
          <button onclick={() => visit(userId, member.username)} class="h-10 flex-1 {GOLD_BUTTON}">
            Lore room
          </button>
          <button
            onclick={() => travel({ bedroom }, `the bedroom of ${member.username}`)}
            class="h-10 flex-1 border border-[#A5A1BB] {GREY_BUTTON}"
          >
            Bedroom
          </button>
        </div>
      {/if}
    </li>
  {/each}
{/snippet}

<style>
  .where-to :is(button, input):focus-visible {
    outline: 3px solid #ffb900;
    outline-offset: 2px;
  }
  .tile {
    animation: light 1ms both;
  }
  @keyframes light {
    from {
      opacity: 0.2;
    }
  }
</style>
