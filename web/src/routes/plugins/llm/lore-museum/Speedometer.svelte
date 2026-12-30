<script lang="ts">
  // Of our kart, or of us on the parkour. Its needle goes all the way around but for the bottom of the dial
  type Props = {
    /** In meters per second, with every frame. Null when there's none */
    read: () => { speed: number; isBoosted: boolean; height?: number } | null;
  };
  const { read }: Props = $props();

  // In km/h. Karts do 76, 102 after a boost pad
  const MAX = 120;
  const FROM = -130;
  const angleOf = (kmh: number) => FROM + (Math.min(kmh, MAX) / MAX) * -2 * FROM;
  const at = (kmh: number, radius: number) => {
    const angle = (angleOf(kmh) * Math.PI) / 180;
    return { x: 50 + Math.sin(angle) * radius, y: 50 - Math.cos(angle) * radius };
  };
  function arc(from: number, to: number) {
    const [a, b] = [at(from, 42), at(to, 42)];
    const isLong = angleOf(to) - angleOf(from) > 180 ? 1 : 0;
    return `M ${a.x} ${a.y} A 42 42 0 ${isLong} 1 ${b.x} ${b.y}`;
  }

  let kmh = $state<number | null>(null);
  let isBoosted = $state(false);
  // In meters, instead of the unit
  let height = $state<number | null>(null);
  $effect(() => {
    let frame = requestAnimationFrame(function update() {
      const now = read();
      kmh = now && Math.round(Math.abs(now.speed) * 3.6);
      isBoosted = now?.isBoosted ?? false;
      height = now?.height === undefined ? null : Math.round(now.height);
      frame = requestAnimationFrame(update);
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

{#if kmh !== null}
  <svg
    viewBox="0 0 100 100"
    role="img"
    aria-label="Speedometer"
    class="pointer-events-none absolute right-3 bottom-[calc(var(--bottom)+0.5rem)] size-28 rounded-full bg-black/75 md:size-36"
  >
    <path d={arc(0, MAX)} fill="none" stroke="#3f3f46" stroke-width="5" />
    <path d={arc(100, MAX)} fill="none" stroke="#dc2626" stroke-width="5" />
    {#if kmh > 0}
      <path
        d={arc(0, kmh)}
        fill="none"
        stroke={isBoosted ? '#22d3ee' : '#fbbf24'}
        stroke-width="5"
      />
    {/if}
    {#each [0, 20, 40, 60, 80, 100, 120] as mark (mark)}
      {@const { x, y } = at(mark, 31)}
      <text {x} {y} fill="#d4d4d8" font-size="7" text-anchor="middle" dominant-baseline="central">
        {mark}
      </text>
    {/each}
    <line
      x1="50"
      y1="54"
      x2="50"
      y2="17"
      stroke="#f87171"
      stroke-width="2"
      stroke-linecap="round"
      transform="rotate({angleOf(kmh)} 50 50)"
    />
    <circle cx="50" cy="50" r="4" fill="#e4e4e7" />
    <text x="50" y="76" fill="white" font-size="17" font-weight="800" text-anchor="middle"
      >{kmh}</text
    >
    <text x="50" y="85" fill={isBoosted ? '#22d3ee' : '#a1a1aa'} font-size="7" text-anchor="middle">
      {height !== null ? `${height} m up` : isBoosted ? 'BOOST' : 'km/h'}
    </text>
  </svg>
{/if}
