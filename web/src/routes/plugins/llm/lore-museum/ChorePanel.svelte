<script lang="ts">
  // The small games of the chores: a plate to scrub, a bed to make, pins to set up. A new one for each chore
  import { onMount } from 'svelte';
  import {
    createStains,
    isClean,
    LEAST_CHORE_MS,
    markerAt,
    scrub,
    STEPS,
    zoneOf,
    type Chore
  } from './chores';
  import { beep } from './sounds';

  type Props = {
    chore: Extract<Chore, { kind: 'plate' | 'bed' | 'pins' }>;
    /** Whose bed */
    owner: string;
    /** In the sink, this one included */
    plates: number;
    hasSounds: boolean;
    onfinish: () => void;
    onclose: () => void;
  };
  const { chore, owner, plates, hasSounds, onfinish, onclose }: Props = $props();

  const startedAt = performance.now();
  let isDone = $state(false);
  let timer: ReturnType<typeof setTimeout>;
  function finish() {
    if (isDone) return;
    isDone = true;
    if (hasSounds) beep([700, 1400, 0.18]);
    // For it to be seen, too
    timer = setTimeout(onfinish, Math.max(LEAST_CHORE_MS - (performance.now() - startedAt), 450));
  }
  onMount(() => () => clearTimeout(timer));

  // The dishes
  const SIZE = 300;
  const RADIUS = 132;
  const stains = createStains();
  let share = $state(0);
  let context: CanvasRenderingContext2D | null = null;
  let sponge: { x: number; y: number } | null = null;
  let bubbles: { x: number; y: number; radius: number }[] = [];
  let squeakedAt = 0;

  function draw() {
    if (!context) return;
    const disc = (x: number, y: number, radius: number, color: string) => {
      context!.fillStyle = color;
      context!.beginPath();
      context!.arc(x, y, radius, 0, 2 * Math.PI);
      context!.fill();
    };
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.clearRect(0, 0, SIZE, SIZE);
    const middle = SIZE / 2;
    disc(middle, middle + 5, RADIUS + 6, 'rgb(0 0 0 / 0.35)');
    disc(middle, middle, RADIUS + 6, '#f8f5ec');
    disc(middle, middle, RADIUS, '#e6e0d0');
    disc(middle, middle, RADIUS * 0.72, '#f8f5ec');
    for (const { x, y, radius, color, left } of stains) {
      if (left === 0) continue;
      context.globalAlpha = 0.15 + 0.8 * left;
      const [cx, cy, r] = [middle + x * RADIUS, middle + y * RADIUS, radius * RADIUS];
      disc(cx, cy, r, color);
      for (let i = 0; i < 5; i++) {
        disc(
          cx + r * 0.95 * Math.cos(i * 1.3 + x * 9),
          cy + r * 0.95 * Math.sin(i * 1.3 + x * 9),
          r * (0.25 + 0.08 * i),
          color
        );
      }
    }
    context.globalAlpha = 0.75;
    for (const { x, y, radius } of bubbles) disc(x, y, radius, '#ffffff');
    context.globalAlpha = 1;
    if (isDone) {
      context.font = '44px system-ui';
      context.textAlign = 'center';
      context.fillText('✨', middle - 60, middle - 40);
      context.fillText('✨', middle + 55, middle + 60);
    } else if (sponge) {
      context.fillStyle = '#facc15';
      context.beginPath();
      context.roundRect(sponge.x - 27, sponge.y - 18, 54, 36, 8);
      context.fill();
      context.fillStyle = '#15803d';
      context.fillRect(sponge.x - 27, sponge.y + 8, 54, 9);
    }
  }

  function wipe(to: { x: number; y: number }) {
    if (isDone) return;
    const unit = ({ x, y }: { x: number; y: number }) => ({
      x: (x - SIZE / 2) / RADIUS,
      y: (y - SIZE / 2) / RADIUS
    });
    if (sponge) scrub(stains, unit(sponge), unit(to));
    sponge = to;
    const spread = () => (Math.random() - 0.5) * 60;
    bubbles = [
      ...bubbles.slice(-28),
      { x: to.x + spread(), y: to.y + spread(), radius: 2 + Math.random() * 6 }
    ];
    share = 1 - stains.reduce((sum, { left }) => sum + left, 0) / stains.length;
    if (hasSounds && performance.now() - squeakedAt > 190) {
      squeakedAt = performance.now();
      beep([500 + Math.random() * 250, 800 + Math.random() * 300, 0.06], 0.012);
    }
    if (isClean(stains)) {
      bubbles = [];
      finish();
    }
    draw();
  }
  const placeOf = (event: PointerEvent) => {
    const { left, top, width } = (event.currentTarget as Element).getBoundingClientRect();
    const scale = SIZE / width;
    return { x: (event.clientX - left) * scale, y: (event.clientY - top) * scale };
  };
  /** With the keyboard: a stroke over what's dirtiest */
  function wipeWorst() {
    const worst = stains.toSorted((a, b) => b.left - a.left)[0];
    const at = (side: number) => ({
      x: SIZE / 2 + worst.x * RADIUS + side * 28,
      y: SIZE / 2 + worst.y * RADIUS
    });
    wipe(at(-1));
    wipe(at(1));
  }

  // The bed and the pins
  let steps = $derived(chore.kind === 'pins' ? STEPS.pins : STEPS.bed);
  let step = $state(0);
  let zone = $state.raw(zoneOf(0));
  let marker = $state(0);
  let hasMissed = $state(false);
  let stepAt = performance.now();
  $effect(() => {
    if (chore.kind === 'plate' || isDone) return;
    let frame = requestAnimationFrame(function move(now) {
      marker = markerAt(Math.max(now - stepAt, 0));
      frame = requestAnimationFrame(move);
    });
    return () => cancelAnimationFrame(frame);
  });
  function tuck() {
    if (isDone) return;
    hasMissed = marker < zone.from || marker > zone.from + zone.width;
    if (hasSounds) beep(hasMissed ? [220, 140, 0.15] : [500 + step * 150, 800 + step * 150, 0.1]);
    if (hasMissed) {
      // The last row falls over
      if (chore.kind === 'pins' && step > 0) zone = zoneOf(--step);
      return;
    }
    step++;
    if (step === steps.length) return finish();
    zone = zoneOf(step);
    stepAt = performance.now();
  }

  /** Ten of them, the ones in the back first. `row` is the step that sets it up */
  const pins = [4, 3, 2, 1].flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => ({
      row,
      x: 100 + (i - (count - 1) / 2) * 40,
      y: 62 + row * 24
    }))
  );
  const VERDICTS = [
    'Sir Globington is watching',
    '“Adequate.”',
    '“I have seen worse. Yesterday.”',
    '“Do not breathe now.”'
  ];

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') return;
    // The house doesn't hear it
    event.stopPropagation();
    const isUse = event.code === 'Space' || event.code === 'KeyE';
    if (!isUse || (event.target as Element).closest('[data-leave]')) return;
    event.preventDefault();
    if (event.repeat) return;
    if (chore.kind === 'plate') wipeWorst();
    else tuck();
  }
</script>

<dialog
  {@attach (dialog) => {
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-play]')?.focus();
  }}
  {onclose}
  {onkeydown}
  aria-labelledby="chore-title"
  class="m-auto w-[calc(100vw-1.5rem)] max-w-sm rounded-xl border-2 border-sky-300/60 bg-slate-800 text-sm text-white shadow-2xl backdrop:bg-black/40"
>
  <div class="flex flex-col items-center gap-3 p-4">
    <div class="flex w-full items-center justify-between gap-4">
      <h2 id="chore-title" class="truncate text-lg font-bold">
        {{ plate: 'The dishes', bed: `${owner}'s bed`, pins: 'The spare pins' }[chore.kind]}
      </h2>
      <button data-leave onclick={onclose} class="cursor-pointer text-xs hover:underline">
        Leave it
      </button>
    </div>
    {#if chore.kind === 'plate'}
      <canvas
        width={SIZE * 2}
        height={SIZE * 2}
        aria-label="A dirty plate"
        tabindex="0"
        data-play
        class="w-full max-w-[300px] cursor-none touch-none rounded-lg bg-gradient-to-b from-sky-900 to-sky-950"
        {@attach (canvas) => {
          context = canvas.getContext('2d');
          draw();
        }}
        onpointerdown={(event) => {
          sponge = placeOf(event);
          event.currentTarget.setPointerCapture(event.pointerId);
          draw();
        }}
        onpointermove={(event) => {
          if (event.buttons > 0) wipe(placeOf(event));
          else {
            sponge = placeOf(event);
            draw();
          }
        }}
        onpointerleave={() => {
          sponge = null;
          draw();
        }}
      ></canvas>
      <div class="h-2 w-full overflow-hidden rounded bg-black/40">
        <div class="h-full bg-sky-400" style:width="{share * 100}%"></div>
      </div>
      <p class="text-center text-gray-300" role="status">
        {isDone ? 'Spotless!' : 'Hold and scrub, or press Space'} ·
        {plates}
        {plates === 1 ? 'plate' : 'plates'} left
      </p>
    {:else}
      {#if chore.kind === 'pins'}
        <svg viewBox="0 0 200 150" class="w-full max-w-[300px]" aria-hidden="true">
          <path d="M22 26 L178 26 L200 150 L0 150 Z" fill="#d6a560" />
          {#each pins as { row, x, y }, i (i)}
            <g
              class="bed"
              style:transform={row < step ? 'none' : `rotate(${i % 2 ? 84 : -78}deg)`}
              opacity={row <= step ? 1 : 0.45}
            >
              <path
                d="M{x - 5} {y} q-6 -14 1 -23 q2 -5 0 -9 q0 -7 4 -7 q4 0 4 7 q-2 4 0 9 q7 9 1 23 Z"
                fill="#fffdf5"
                stroke="#94a3b8"
                stroke-width="0.8"
              />
              <path
                d="M{x - 4} {y - 26} h8 M{x - 4} {y - 29} h8"
                stroke="#dc2626"
                stroke-width="1.6"
              />
            </g>
          {/each}
        </svg>
        <p class="text-gray-300 italic">
          {isDone
            ? '“…Quite straight. I am almost moved.”'
            : hasMissed
              ? '“Gravity wins again, I see.”'
              : VERDICTS[step]}
        </p>
      {:else}
        <svg viewBox="0 0 200 150" class="w-full max-w-[300px]" aria-hidden="true">
          <rect x="35" y="6" width="130" height="10" rx="3" fill="#6b4a2f" />
          <rect x="40" y="14" width="120" height="130" rx="6" fill="#f1ede2" />
          {#each [0, 1] as i (i)}
            <rect
              x={i === 0 ? 46 : 104}
              y="20"
              width="50"
              height="26"
              rx="8"
              fill="#ffffff"
              stroke="#cbd5e1"
              class="bed"
              style:transform={step > 2
                ? 'none'
                : `translate(${i * 14 - 8}px, 9px) rotate(${i ? 24 : -17}deg)`}
            />
          {/each}
          <path
            d={step > 0
              ? 'M40 58 L160 58 L160 144 L40 144 Z'
              : 'M66 74 L120 60 L182 82 L170 112 L188 140 L110 128 L78 146 L88 108 Z'}
            fill="#60a5fa"
          />
          {#if step > 0}<rect x="40" y="58" width="120" height="13" fill="#bfdbfe" />{/if}
          {#if step === 1}
            <path d="M160 144 L182 148 L168 124 Z M40 144 L20 148 L32 124 Z" fill="#3b82f6" />
          {/if}
        </svg>
      {/if}
      <button
        data-play
        onclick={tuck}
        class="flex w-full cursor-pointer flex-col items-center gap-2 rounded-lg bg-white/10 p-3 hover:bg-white/15"
      >
        <span class="font-semibold" role="status">
          {isDone
            ? chore.kind === 'pins'
              ? 'Ten out of ten!'
              : 'Like in a hotel!'
            : `${steps[step]}${hasMissed ? '… almost!' : ''}`}
        </span>
        <span class="relative block h-5 w-full overflow-hidden rounded bg-black/40">
          <span
            class="absolute inset-y-0 bg-green-500"
            style:left="{zone.from * 100}%"
            style:width="{zone.width * 100}%"
          ></span>
          <span
            class="absolute inset-y-0 w-1 -translate-x-1/2 bg-white"
            style:left="{marker * 100}%"
          ></span>
        </span>
        <span class="text-xs text-gray-300">
          Click, or press <kbd>E</kbd>, when it's in the green
        </span>
      </button>
    {/if}
  </div>
</dialog>

<style>
  .bed {
    transform-box: fill-box;
    transform-origin: center;
    transition: transform 0.25s;
  }
</style>
