<script lang="ts">
  // The washing machine: see `laundry.ts`
  import { onMount } from 'svelte';
  import { catchAt, createDrum, HATCH, isPink, placeOf, redLeft, RED_SOCKS, turn } from './laundry';
  import { beep } from './sounds';

  type Props = {
    /** Whose sheets */
    owner: string;
    hasSounds: boolean;
    /** Whether they're pink now */
    onfinish: (arePink: boolean) => void;
    onclose: () => void;
  };
  const { owner, hasSounds, onfinish, onclose }: Props = $props();

  const SIZE = 320;
  const MIDDLE = SIZE / 2;
  const RADIUS = 128;
  const drum = createDrum();
  let left = $state(RED_SOCKS);
  let pink = $state(0);
  let line = $state('');
  let isDone = $derived(left === 0);
  let context: CanvasRenderingContext2D | null = null;
  let timer: ReturnType<typeof setTimeout>;

  onMount(() => {
    let before = performance.now();
    let frame = requestAnimationFrame(function move(now) {
      // Not all at once after another tab
      turn(drum, Math.min((now - before) / 1000, 0.1));
      before = now;
      pink = drum.pink;
      draw();
      frame = requestAnimationFrame(move);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  });

  function drawSock(x: number, y: number, angle: number, color: string) {
    if (!context) return;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.beginPath();
    context.moveTo(-9, -22);
    context.lineTo(9, -22);
    context.lineTo(9, 2);
    context.quadraticCurveTo(26, 5, 24, 14);
    context.quadraticCurveTo(22, 21, 8, 20);
    context.quadraticCurveTo(-9, 20, -9, 6);
    context.closePath();
    context.fillStyle = color;
    context.fill();
    context.strokeStyle = 'rgb(15 23 42 / 0.5)';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = 'rgb(255 255 255 / 0.6)';
    context.fillRect(-9, -18, 18, 4);
    context.restore();
  }

  function draw() {
    if (!context) return;
    const disc = (radius: number, color: string) => {
      context!.fillStyle = color;
      context!.beginPath();
      context!.arc(MIDDLE, MIDDLE, radius, 0, 2 * Math.PI);
      context!.fill();
    };
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.clearRect(0, 0, SIZE, SIZE);
    disc(RADIUS + 26, '#cbd5e1');
    disc(RADIUS + 14, '#64748b');
    disc(RADIUS + 4, '#1e3a5f');
    // The sheets, from white to pink
    const color = `hsl(340 ${Math.round(90 * drum.pink)}% ${Math.round(94 - 18 * drum.pink)}%)`;
    for (let i = 0; i < 5; i++) {
      const at = drum.turned * 0.9 + (i * 2 * Math.PI) / 5;
      context.save();
      context.translate(MIDDLE + 58 * Math.cos(at), MIDDLE + 58 * Math.sin(at));
      context.rotate(at + 0.5 * Math.sin(drum.turned + i));
      context.fillStyle = color;
      context.strokeStyle = 'rgb(100 116 139 / 0.35)';
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(0, 0, 66, 40, 0, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
      context.restore();
    }
    for (const sock of drum.socks) {
      if (sock.isOut) continue;
      const { x, y } = placeOf(sock, drum);
      drawSock(
        MIDDLE + x * RADIUS,
        MIDDLE + y * RADIUS,
        drum.turned * sock.speed + sock.angle,
        sock.color
      );
    }
    context.strokeStyle = '#fbbf24';
    context.lineWidth = 3;
    context.setLineDash([7, 6]);
    context.beginPath();
    context.arc(
      MIDDLE + HATCH.x * RADIUS,
      MIDDLE + HATCH.y * RADIUS,
      HATCH.reach * RADIUS,
      0,
      2 * Math.PI
    );
    context.stroke();
    context.setLineDash([]);
    // On the glass
    context.fillStyle = 'rgb(255 255 255 / 0.13)';
    context.beginPath();
    context.ellipse(MIDDLE - 48, MIDDLE - 58, 46, 22, -0.7, 0, 2 * Math.PI);
    context.fill();
  }

  function grab(point: { x: number; y: number }, reach?: number) {
    if (isDone) return;
    const result = catchAt(drum, point, reach);
    left = redLeft(drum);
    line = {
      caught: '🧦 Got it!',
      wrong: 'That one belongs there',
      missed: 'Only water'
    }[result];
    if (hasSounds) {
      beep(result === 'caught' ? [700, 1300, 0.14] : [240, 150, 0.12]);
    }
    if (left > 0) return;
    const arePink = isPink(drum);
    line = arePink ? '🩷 Clean. Also pink.' : '✨ White as snow';
    // For it to be read, too
    timer = setTimeout(() => onfinish(arePink), 1300);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') return;
    // The house doesn't hear it
    event.stopPropagation();
    const isUse = event.code === 'Space' || event.code === 'KeyE';
    if (!isUse || (event.target as Element).closest('[data-leave]')) return;
    event.preventDefault();
    if (!event.repeat) grab(HATCH, HATCH.reach);
  }
</script>

<dialog
  {@attach (dialog) => {
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-play]')?.focus();
  }}
  {onclose}
  {onkeydown}
  aria-labelledby="laundry-title"
  class="m-auto w-[calc(100vw-1.5rem)] max-w-sm rounded-xl border-2 border-sky-300/60 bg-slate-800 text-sm text-white shadow-2xl backdrop:bg-black/40"
>
  <div class="flex flex-col items-center gap-3 p-4">
    <div class="flex w-full items-center justify-between gap-4">
      <h2 id="laundry-title" class="truncate text-lg font-bold">{owner}'s sheets</h2>
      <button data-leave onclick={onclose} class="cursor-pointer text-xs hover:underline">
        Stop the machine
      </button>
    </div>
    <p class="text-center text-gray-200">
      Red socks got in! Catch all three before everything is pink.
    </p>
    <canvas
      width={SIZE * 2}
      height={SIZE * 2}
      aria-label="The drum of the washing machine"
      tabindex="0"
      data-play
      class="w-full max-w-[320px] cursor-pointer touch-none rounded-lg bg-slate-200"
      {@attach (canvas) => {
        context = canvas.getContext('2d');
        draw();
      }}
      onpointerdown={(event) => {
        const { left, top, width } = event.currentTarget.getBoundingClientRect();
        const inDrum = (at: number, from: number) =>
          (((at - from) * SIZE) / width - MIDDLE) / RADIUS;
        grab({ x: inDrum(event.clientX, left), y: inDrum(event.clientY, top) });
      }}
    ></canvas>
    <div class="flex w-full items-center gap-2 text-xs">
      <span>White</span>
      <span class="h-2 flex-1 overflow-hidden rounded bg-white">
        <span class="block h-full bg-pink-400" style:width="{pink * 100}%"></span>
      </span>
      <span>Pink</span>
    </div>
    <p class="font-semibold" role="status">
      {line || 'The machine is on'} · {RED_SOCKS - left} of {RED_SOCKS}
    </p>
    <p class="text-center text-xs text-gray-300">
      Click a red sock, or press <kbd>E</kbd> when one is in the yellow ring
    </p>
  </div>
</dialog>
