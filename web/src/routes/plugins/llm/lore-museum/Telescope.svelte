<script lang="ts">
  // What the telescope of the stargazing room shows. Turned by dragging, or with the arrows
  import { KEEP_SECONDS, keepInMiddle, SKY_REACH, STARS, wandererAt } from './telescope';

  type Props = {
    /** The one that isn't a star was in the middle for long enough */
    onfound: () => void;
    onclose: () => void;
  };
  const { onfound, onclose }: Props = $props();

  const SIZE = 640;
  const KEY_STEP = 0.03;
  // Where the middle of the view is
  const view = { x: 0, y: 0 };
  let isFound = $state(false);

  function turn(x: number, y: number) {
    view.x = Math.max(-SKY_REACH, Math.min(view.x + x, SKY_REACH));
    view.y = Math.max(-SKY_REACH, Math.min(view.y + y, SKY_REACH));
  }
  function onpointermove(event: PointerEvent & { currentTarget: HTMLCanvasElement }) {
    if (event.buttons === 0) return;
    const half = event.currentTarget.clientWidth / 2;
    turn(-event.movementX / half, -event.movementY / half);
  }
  const KEYS: Record<string, [number, number]> = {
    ArrowLeft: [-KEY_STEP, 0],
    ArrowRight: [KEY_STEP, 0],
    ArrowUp: [0, -KEY_STEP],
    ArrowDown: [0, KEY_STEP]
  };
  function onkeydown(event: KeyboardEvent) {
    // Nobody walks behind it
    event.stopPropagation();
    const step = KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    turn(...step);
  }

  function watch(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')!;
    const start = performance.now();
    let last = start;
    let kept = 0;
    let foundAt = 0;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const seconds = Math.min((now - last) / 1000, 0.1);
      last = now;
      const star = wandererAt((now - start) / 1000);
      const [dx, dy] = [star.x - view.x, star.y - view.y];
      if (!isFound) {
        kept = keepInMiddle(kept, Math.hypot(dx, dy), seconds);
        if (kept >= KEEP_SECONDS) {
          isFound = true;
          foundAt = now;
          onfound();
        }
      }
      context.setTransform(SIZE / 2, 0, 0, SIZE / 2, SIZE / 2, SIZE / 2);
      context.fillStyle = '#060a1c';
      context.fillRect(-1, -1, 2, 2);
      if (isFound) {
        drawPod(context, (now - foundAt) / 1000);
        return;
      }
      for (const { x, y, size, color } of STARS) {
        dot(context, x - view.x, y - view.y, size * 0.0045, color);
      }
      dot(context, dx, dy, 0.0085, '#d9ffe0');
      // The cross in the middle fills up while it's there
      context.lineWidth = 0.004;
      context.strokeStyle = 'rgb(255 255 255 / 0.25)';
      context.beginPath();
      for (const [x, y] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1]
      ]) {
        context.moveTo(x * 0.2, y * 0.2);
        context.lineTo(x * 0.28, y * 0.28);
      }
      context.stroke();
      context.strokeStyle = '#9fe04a';
      context.beginPath();
      context.arc(0, 0, 0.2, -Math.PI / 2, -Math.PI / 2 + (kept / KEEP_SECONDS) * 2 * Math.PI);
      context.stroke();
    });
    return () => cancelAnimationFrame(frame);
  }

  function dot(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string
  ) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  }

  /** A sleeping pod on its way somewhere, with someone at its window */
  function drawPod(context: CanvasRenderingContext2D, age: number) {
    for (const { x, y, size, color } of STARS) dot(context, x * 0.6, y * 0.6, size * 0.004, color);
    context.save();
    context.scale(Math.min(0.1 + age, 1), Math.min(0.1 + age, 1));
    context.rotate(0.08 * Math.sin(age * 0.8));
    context.fillStyle = '#cbd5e1';
    context.beginPath();
    context.roundRect(-0.62, -0.3, 1.24, 0.6, 0.3);
    context.fill();
    context.fillStyle = '#64748b';
    context.fillRect(-0.7, -0.12, 0.1, 0.24);
    context.fillRect(0.3, -0.3, 0.03, 0.6);
    dot(context, 0, 0, 0.24, '#334155');
    dot(context, 0, 0, 0.21, '#1e3a5f');
    // Small and green, and glad that someone looks
    context.save();
    context.beginPath();
    context.arc(0, 0, 0.21, 0, 2 * Math.PI);
    context.clip();
    context.fillStyle = '#7bc96f';
    context.beginPath();
    context.ellipse(0, 0.05, 0.1, 0.12, 0, 0, 2 * Math.PI);
    context.ellipse(0, 0.24, 0.13, 0.1, 0, 0, 2 * Math.PI);
    context.fill();
    for (const side of [-1, 1]) {
      context.beginPath();
      context.ellipse(side * 0.042, 0.03, 0.022, 0.034, side * 0.3, 0, 2 * Math.PI);
      context.fillStyle = '#0b1020';
      context.fill();
    }
    context.strokeStyle = '#7bc96f';
    context.lineCap = 'round';
    context.lineWidth = 0.035;
    const wave = 0.05 * Math.sin(age * 9);
    context.beginPath();
    context.moveTo(0.1, 0.17);
    context.lineTo(0.15 + wave, -0.04);
    context.stroke();
    context.restore();
    context.restore();
  }
</script>

<dialog
  {@attach (dialog) => dialog.showModal()}
  {onclose}
  {onkeydown}
  onclick={(event) => {
    // The backdrop
    if (event.target === event.currentTarget) onclose();
  }}
  aria-label="Telescope"
  class="m-auto bg-transparent text-center text-xs text-gray-200 backdrop:bg-black/85"
>
  <div class="flex flex-col items-center gap-3 p-2.5">
    <canvas
      {@attach watch}
      width={SIZE}
      height={SIZE}
      onpointerdown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      {onpointermove}
      aria-label="The stars. Turn the telescope with the arrows"
      class="size-[min(90vw,75dvh)] cursor-grab touch-none rounded-full ring-8 ring-[#7a5a24] active:cursor-grabbing"
    ></canvas>
    <p role="status">
      {isFound ? 'It waves back.' : 'Drag to look around, or use the arrows.'}
    </p>
    <button
      onclick={onclose}
      class="cursor-pointer rounded bg-white/10 px-3 py-2 font-semibold hover:bg-white/20"
    >
      Step back
    </button>
  </div>
</dialog>
