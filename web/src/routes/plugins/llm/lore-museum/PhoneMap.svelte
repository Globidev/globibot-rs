<script lang="ts">
  // Around us: we're in the middle, and it turns with us. The big one is `CityMap.svelte`
  import { floorAt, FLOOR_NAMES } from './floors';
  import { onPlans, planOf, turnMap, type Rooms } from './minimap';
  import type { Position } from './scene';

  type Props = {
    /** We're the first. A few times a second */
    people: Position[];
    staff: { name: string; emoji: string; x: number; z: number }[];
    /** Right now */
    own: () => { x: number; z: number; yaw: number };
    rooms: Rooms;
    onmap: () => void;
  };
  const { people, staff, own, rooms, onmap }: Props = $props();

  const POSITIONS_MS = 250;
  // How big a meter is, on a map 200 wide and high
  const ZOOMS = [1.5, 3, 5, 8, 12];
  let zoomIndex = $state(2);
  let zoom = $derived(ZOOMS[zoomIndex]);
  let floor = $derived(floorAt(people[0]));
  let plan = $derived(floor && planOf(floor, rooms));
  // The others would only be more to turn
  let labels = $derived(
    plan && zoom >= plan.minZoomOfLabels
      ? plan.labels.filter(({ x, z }) => Math.hypot(x - people[0].x, z - people[0].z) * zoom < 170)
      : []
  );
  const isHere = (at: { x: number; z: number }) => floorAt(at) === floor;

  /** With every frame, but only when we moved */
  function follow(map: SVGGElement) {
    let shown = '';
    let frame = 0;
    const update = () => {
      frame = requestAnimationFrame(update);
      const at = own();
      const transform = turnMap(at, zoom);
      if (transform === shown) return;
      shown = map.style.transform = transform;
      // For what stays upright, and as big
      map.style.setProperty('--upright', `scale(${1 / zoom}) rotate(${-at.yaw}rad)`);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }
</script>

{#snippet marker(
  { x, z }: { x: number; z: number },
  name: string,
  color: string,
  picture: { emoji: string } | { url: string }
)}
  <g
    style:transform="translate({x}px, {z}px)"
    style:transition="transform {POSITIONS_MS}ms linear"
    class="motion-reduce:transition-none!"
  >
    <g class="upright">
      <circle r="6.5" fill={color} />
      {#if 'url' in picture}
        <image
          href={picture.url}
          x="-5.5"
          y="-5.5"
          width="11"
          height="11"
          style:clip-path="circle(50%)"
        />
      {:else}
        <text text-anchor="middle" dominant-baseline="central" font-size="8">{picture.emoji}</text>
      {/if}
      <text
        y="-8.5"
        text-anchor="middle"
        font-size="6"
        font-weight="600"
        fill="#ffffff"
        stroke="#141a2c"
        stroke-width="1.8"
        paint-order="stroke">{name}</text
      >
    </g>
  </g>
{/snippet}

{#snippet zoomButton(icon: string, name: string, by: number)}
  <button
    onclick={() => (zoomIndex += by)}
    disabled={ZOOMS[zoomIndex + by] === undefined}
    aria-label={name}
    class="grid size-8 cursor-pointer place-items-center rounded bg-black/70 enabled:hover:bg-black disabled:cursor-default disabled:opacity-40"
  >
    <span class="{icon} size-5" aria-hidden="true"></span>
  </button>
{/snippet}

<div class="relative min-h-0 grow bg-[#141a2c]">
  {#if floor && plan}
    <svg
      viewBox="-100 -100 200 200"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Map of what's around you: {FLOOR_NAMES[floor]}"
      class="absolute inset-0 size-full"
    >
      <g {@attach follow}>
        {#each plan.shapes as { rect, color, at }, i (i)}
          <rect
            x={rect.left}
            y={rect.north}
            width={rect.right - rect.left}
            height={rect.south - rect.north}
            fill={color}
            transform={at &&
              `translate(${at.x} ${at.z}) rotate(${(-at.rotationY * 180) / Math.PI})`}
          />
        {/each}
        {#if plan.track}
          <polygon
            points={plan.track.points}
            fill="none"
            stroke="#11131b"
            stroke-width={plan.track.width}
            stroke-linejoin="round"
          />
        {/if}
        {#each labels as label (label)}
          <g style:transform="translate({label.x}px, {label.z}px)">
            <text class="upright" text-anchor="middle" font-size="5.5" fill="#fde9c8"
              >{label.name}</text
            >
          </g>
        {/each}
        {#each staff.filter(isHere) as one (one.name)}
          {@render marker(one, one.name, '#b8862f', { emoji: one.emoji })}
        {/each}
        {#each onPlans(people).slice(1).filter(isHere) as person (person.id)}
          {@render marker(person, person.username, '#16a34a', { url: person.avatarUrl })}
        {/each}
      </g>
      <!-- Us -->
      <path
        d="M0 -8 L6 6 L0 3 L-6 6 Z"
        fill="#fbbf24"
        stroke="#231509"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
    </svg>
    <span class="absolute top-2 left-2 rounded bg-black/70 px-2 py-1">{FLOOR_NAMES[floor]}</span>
  {:else}
    <p class="grid h-full place-items-center p-6 text-center text-gray-300">
      No signal between two floors.
    </p>
  {/if}

  <div class="absolute right-2 bottom-2 flex flex-col gap-1.5">
    {@render zoomButton('icon-[mdi--plus]', 'Closer', 1)}
    {@render zoomButton('icon-[mdi--minus]', 'Further away', -1)}
  </div>
  <button
    onclick={onmap}
    class="absolute bottom-2 left-2 flex cursor-pointer items-center gap-1.5 rounded bg-black/70 px-2 py-1.5 hover:bg-black"
  >
    <span class="icon-[mdi--map-outline] size-4" aria-hidden="true"></span>
    Big map
  </button>
</div>

<style>
  .upright {
    transform: var(--upright);
  }
</style>
