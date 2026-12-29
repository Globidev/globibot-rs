<!-- The ground floor on the map, one color and one picture per area. Lit where someone is -->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Rect } from './city';
  import { POOLS } from './house';
  import { HOUSE_AREAS_ON_MAP, isInArea, MAP_BOUNDS, zonesOf, type HouseArea } from './map-areas';
  import type { Destination, Position } from './scene';

  type Props = {
    /** The ones on this floor. We're the first, without an id */
    people: Position[];
    /** How often they move */
    everyMs: number;
    /** Where we're about to go: we glide there */
    leavingFor: { x: number; z: number } | null;
    glideMs: number;
    /** Under the pointer, or with the focus */
    pointed: HouseArea | null;
    ontravel: (to: Destination, name: string) => void;
  };
  let { people, everyMs, leavingFor, glideMs, pointed = $bindable(), ontravel }: Props = $props();

  const { left, right, north, south } = MAP_BOUNDS;
  const [WIDTH, HEIGHT] = [right - left, south - north];
  const toX = (x: number) => ((x - left) / WIDTH) * 100;
  const toY = (z: number) => ((z - north) / HEIGHT) * 100;
  const placed = (rect: Rect) =>
    `left: ${toX(rect.left)}%; top: ${toY(rect.north)}%; width: ${((rect.right - rect.left) / WIDTH) * 100}%; height: ${((rect.south - rect.north) / HEIGHT) * 100}%`;

  // Whose spots are listed
  let opened = $state<HouseArea | null>(null);
  let marked = $derived(
    people.map((person) => ({
      ...person,
      ...(person.id === null && leavingFor ? leavingFor : {})
    }))
  );
  const isLit = (area: HouseArea) =>
    pointed === area || opened === area || marked.some((person) => isInArea(area, person));

  function pick(area: HouseArea) {
    const zones = zonesOf(area);
    if (zones.length === 1) ontravel({ zone: zones[0] }, zones[0].name);
    else opened = opened === area ? null : area;
  }
</script>

<div
  {@attach (view) => {
    // Phones only see a part of it: ours at first
    const own = untrack(() => people.find(({ id }) => id === null));
    if (!own) return;
    // Once the dialog is open
    requestAnimationFrame(() => {
      view.scrollLeft = (toX(own.x) / 100) * view.scrollWidth - view.clientWidth / 2;
    });
  }}
  class="my-auto overflow-x-auto"
>
  <div
    class="relative mx-auto w-full max-w-[max(36rem,min(56rem,calc((100dvh-13rem)*1.25)))] min-w-xl"
    style:aspect-ratio="{WIDTH} / {HEIGHT}"
  >
    <svg
      viewBox="{left} {north} {WIDTH} {HEIGHT}"
      aria-hidden="true"
      class="absolute inset-0 size-full"
    >
      {#each HOUSE_AREAS_ON_MAP as area (area.name)}
        {@const fill = isLit(area) ? area.color : area.faded}
        {@render rect(area.rect, fill, '#5E5A73')}
        {#if area.opening}{@render rect(area.opening, fill)}{/if}
        {#if area.name === 'Outside'}
          {#each POOLS as pool, i (i)}
            {@render rect(pool, isLit(area) ? '#38A9BB' : '#447589')}
          {/each}
        {/if}
      {/each}
    </svg>

    {#each HOUSE_AREAS_ON_MAP as area (area.name)}
      {@const isOpen = opened === area}
      {@const hasMany = zonesOf(area).length > 1}
      <button
        onclick={() => pick(area)}
        onpointerenter={() => (pointed = area)}
        onpointerleave={() => (pointed = null)}
        onfocus={() => (pointed = area)}
        onblur={() => (pointed = null)}
        aria-expanded={hasMany ? isOpen : undefined}
        style={placed(area.rect)}
        class="absolute flex cursor-pointer items-center justify-center gap-1.5 border-4 outline-offset-2 focus-visible:outline-3 focus-visible:outline-[#FFB900] {area.name ===
        'Station'
          ? 'flex-row'
          : 'flex-col'} {isOpen || marked.some((person) => isInArea(area, person))
          ? 'border-[#FFB900]'
          : 'border-transparent'} {isOpen ? 'bg-[#FFB900]/15' : ''}"
      >
        <img
          src={area.icon}
          alt=""
          style:width="{(area.iconSize / 836) *
            100 *
            (WIDTH / (area.rect.right - area.rect.left))}%"
          class="shrink"
        />
        <span
          class="flex shrink-0 items-center gap-1 border-3 px-1.5 pb-0.5 font-serif text-sm font-bold whitespace-nowrap lg:text-base {isOpen
            ? 'border-[#492C21] bg-[#FFB900] text-[#1F1405]'
            : pointed === area
              ? 'border-[#492C21] bg-[#B8862F] text-[#1F1405]'
              : 'border-transparent'}"
        >
          {area.name}
          {#if hasMany}
            <span class="icon-[mdi--chevron-down] size-4" aria-hidden="true"></span>
          {/if}
        </span>
      </button>
    {/each}

    {#each marked.toReversed() as { id, x, z, username, avatarUrl } (id)}
      {@const isOwn = id === null}
      {@const ms = isOwn && leavingFor ? glideMs : everyMs}
      <div
        style:left="{toX(x)}%"
        style:top="{toY(z)}%"
        style:transition="left {ms}ms, top {ms}ms"
        style:transition-timing-function={isOwn && leavingFor ? 'ease-in-out' : 'linear'}
        class="pointer-events-none absolute flex -translate-1/2 flex-col items-center gap-1 motion-reduce:transition-none!"
      >
        <img
          src={avatarUrl}
          alt=""
          class="size-8 shadow-[3px_3px_0_#1B1924] outline-2 {isOwn
            ? 'outline-[#FFB900]'
            : 'outline-[#05DF72]'}"
        />
        <span
          class="max-w-28 truncate rounded-md bg-[#0B0B12]/85 px-1.5 text-xs font-bold {isOwn
            ? 'text-[#FFB900]'
            : ''}"
        >
          {isOwn ? 'you' : username}
        </span>
      </div>
    {/each}

    {#if opened}
      {@const zones = zonesOf(opened)}
      <div
        style:left="min({toX(opened.rect.left) + 1}%, 100% - 13.5rem)"
        style:top="min({toY((opened.rect.north + opened.rect.south) / 2) + 4}%, 100% - {zones.length *
          2.5 +
          1.5}rem)"
        class="absolute flex w-52 flex-col border border-[#FFB900] bg-[#454359] p-2 shadow-[6px_6px_0_rgb(0_0_0/0.45)]"
      >
        {#each zones as zone (zone.name)}
          <button
            onclick={() => ontravel({ zone }, zone.name)}
            class="h-10 cursor-pointer px-3 text-left font-semibold hover:bg-[#67638A] focus-visible:outline-3 focus-visible:outline-[#FFB900]"
          >
            {zone.name}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

{#snippet rect({ left, right, north, south }: Rect, fill: string, stroke = 'none')}
  <rect
    x={left}
    y={north}
    width={right - left}
    height={south - north}
    {fill}
    {stroke}
    stroke-width="0.27"
    class="transition-[fill] duration-200"
  />
{/snippet}
