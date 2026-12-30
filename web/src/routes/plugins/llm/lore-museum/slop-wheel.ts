// The wheel of what the curveball of the Slop-Off can be, in the corner of the cinema, instead of the
// popcorn. The llm plugin (`slop_off.rs`) picks where it stops, and announces it then
import * as THREE from 'three';
import { mesh } from './accessories';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { WHEEL_SPOT } from './house';
import { glow, place } from './living-room';
import { SLOP_STEPS } from './slop-off';
import type { SlopSpin, SlopWheel } from './slop-live.svelte';

/** All three same as in the llm plugin */
export const SPIN_MS = 9000;
export const MAX_WHEEL_OPTIONS = 16;
export const MAX_OPTION_LENGTH = 48;

/** Until then it's under a drape, for its admin to prepare it. In seconds, same as in the plugin */
export const WHEEL_SHOWN_AT = SLOP_STEPS[3].at - 180;
export const isCovered = (wheel: SlopWheel | undefined, now: number) =>
  now < WHEEL_SHOWN_AT && (wheel?.is_covered ?? true);
const DROP_MS = 1100;

const RADIUS = 1;
const HEIGHT = 1.78;
const PIXELS = 1024;
const TURNS = 6;
const COLORS = ['#db2777', '#7c3aed', '#0891b2', '#d97706', '#059669'];
const FONT = 'system-ui, sans-serif';
const TAU = 2 * Math.PI;

type Point = { x: number; z: number };
export const isAtWheel = ({ x, z }: Point) => Math.hypot(x - WHEEL_SPOT.x, z - WHEEL_SPOT.z) < 2.3;

/** Which option is at the pointer, on its right, once it's turned by that much to the left */
export function optionAt(angle: number, count: number): number {
  const step = TAU / count;
  return ((Math.round(angle / step) % count) + count) % count;
}

/** Where it stops for that one: not always in the middle of it */
export function restAngle({ index, at }: Pick<SlopSpin, 'index' | 'at'>, count: number): number {
  const off = ((at % 1000) / 1000 - 0.5) * 0.7;
  return (index + off) * (TAU / count);
}

/** `way` goes from 0 to 1. It turns to the right, fast at first, for a few turns whatever `from` is */
export function spinAngle(from: number, to: number, way: number): number {
  const rest = (((from - to) % TAU) + TAU) % TAU;
  return to + (rest + TURNS * TAU) * (1 - way) ** 3;
}

export function createWheel() {
  const { canvas, context } = newCanvas(PIXELS, PIXELS);
  const texture = canvasTexture(canvas);
  const face = glow(new THREE.CircleGeometry(RADIUS, 64), { map: texture });
  face.position.z = 0.05;
  const rim = mesh(new THREE.TorusGeometry(RADIUS, 0.05, 10, 64), 0xfbbf24, [0, 0, 0.03]);
  const back = mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, 0.06, 48), 0x2a1a4a, [0, 0, 0]);
  back.rotation.x = Math.PI / 2;
  const hub = mesh(new THREE.SphereGeometry(0.11, 16, 12), 0xfbbf24, [0, 0, 0.05]);
  const turning = new THREE.Group().add(face);
  turning.position.y = HEIGHT;
  // On the right, where what's written reads from left to right
  const pointer = glow(new THREE.ConeGeometry(0.19, 0.46, 4), { color: 0xffffff });
  pointer.position.set(RADIUS + 0.11, HEIGHT, 0.13);
  pointer.rotation.z = Math.PI / 2;
  pointer.scale.z = 0.5;
  const drape = buildDrape();
  const still = new THREE.Group().add(rim, back, hub);
  still.position.y = HEIGHT;
  const stand = [
    ...[-0.42, 0.42].map((x) => {
      const leg = box([0.12, HEIGHT, 0.1], [x, HEIGHT / 2, -0.1], 0x6d28d9);
      leg.rotation.z = x * 0.5;
      return leg;
    }),
    box([1.5, 0.12, 0.7], [0, 0.06, 0], 0xfbbf24)
  ];
  const group = place(WHEEL_SPOT, [mergeBoxes(stand), still, turning, pointer, drape]);
  setTarget(group, { type: 'wheel' });

  function draw(options: string[]) {
    const middle = PIXELS / 2;
    context.clearRect(0, 0, PIXELS, PIXELS);
    // Nothing until we know what's on it
    const shown = options.length > 0 ? options : Array.from({ length: 10 }, () => '?');
    const step = TAU / shown.length;
    shown.forEach((option, i) => {
      context.save();
      context.translate(middle, middle);
      // The first one is on the right
      context.rotate(i * step);
      // The last one is next to the first one
      const isSame = i > 0 && i === shown.length - 1 && i % COLORS.length === 0;
      context.fillStyle = COLORS[isSame ? 2 : i % COLORS.length];
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, middle, -step / 2, step / 2);
      context.fill();
      context.strokeStyle = 'rgb(255 255 255 / 0.5)';
      context.lineWidth = 4;
      context.stroke();
      context.fillStyle = '#ffffff';
      context.textAlign = 'right';
      context.textBaseline = 'middle';
      const lines = twoLines(option);
      const size = Math.min(44, (step * 230) / lines.length);
      context.font = `800 ${size}px ${FONT}`;
      lines.forEach((line, k) =>
        context.fillText(line, middle - 34, (k - (lines.length - 1) / 2) * size * 1.08, 330)
      );
      context.restore();
    });
    texture.needsUpdate = true;
  }

  let shownOptions: string[] | undefined;
  let shownSpin: number | null | undefined;
  let spin: { from: number; startedAt: number; ms: number } | null = null;
  let angle = 0;
  // Undefined until we saw it once
  let wasCovered: boolean | undefined;
  let droppedAt = -Infinity;
  return {
    group,
    /** `now` is in milliseconds. Returns whether one of its pins just passed the pointer */
    update(
      wheel: SlopWheel | undefined,
      isHidden: boolean,
      now: number,
      isStill: boolean
    ): boolean {
      if (wasCovered && !isHidden && !isStill) droppedAt = now;
      wasCovered = isHidden;
      // It falls to the floor around the wheel
      const fallen = isHidden ? 0 : Math.min((now - droppedAt) / DROP_MS, 1);
      drape.visible = fallen < 1;
      // It would go through it
      pointer.visible = fallen > 0.5;
      drape.scale.set(1 + fallen * 0.15, 1 - 0.97 * fallen ** 2, 1 + fallen * 0.6);
      const options = wheel?.options ?? [];
      if (options.join('\n') !== shownOptions?.join('\n')) draw(options);
      shownOptions = options;
      const latest = wheel?.spin ?? null;
      if ((latest?.at ?? null) !== shownSpin) {
        shownSpin = latest?.at ?? null;
        const ms = SPIN_MS - (latest?.age ?? SPIN_MS);
        spin = ms > 0 ? { from: angle, startedAt: now, ms } : null;
      }
      if (!latest || options.length === 0) {
        angle = 0;
      } else {
        const to = restAngle(latest, options.length);
        const way = spin ? Math.min((now - spin.startedAt) / spin.ms, 1) : 1;
        const before = optionAt(angle, options.length);
        if (way === 1) spin = null;
        // It only turns at once for who wants less motion
        if (way === 1) angle = to;
        else if (!isStill) angle = spinAngle(spin!.from, to, way);
        turning.rotation.z = angle;
        return way < 1 && optionAt(angle, options.length) !== before;
      }
      turning.rotation.z = angle;
      return false;
    }
  };
}

/** Over the wheel, down to its foot, with folds that get deeper on the way */
function buildDrape() {
  const TOP = HEIGHT + RADIUS + 0.12;
  const WIDTH = RADIUS + 0.16;
  const ROWS = 28;
  const AROUND = 120;
  const geometry = new THREE.CylinderGeometry(1, 1, 1, AROUND, ROWS, true);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    // From its top to its hem
    const down = Math.floor(i / (AROUND + 1)) / ROWS;
    const turn = ((i % (AROUND + 1)) / AROUND) * TAU;
    // Round like the wheel in its upper half, then straight down
    const dome = Math.sin(Math.min(down / 0.42, 1) * (Math.PI / 2));
    const y =
      down < 0.42
        ? HEIGHT + (TOP - HEIGHT) * Math.cos((down / 0.42) * (Math.PI / 2))
        : HEIGHT * (1 - (down - 0.42) / 0.58) + 0.05;
    const fold = 1 + 0.07 * down * Math.cos(turn * 15 + Math.sin(turn * 3) * 1.5);
    const deep = dome * (0.36 + 0.24 * down) * (fold + (fold - 1) * 2);
    at.setXYZ(i, Math.sin(turn) * WIDTH * dome * fold, y, Math.cos(turn) * deep);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: 0x9d174d,
    roughness: 0.75,
    side: THREE.DoubleSide
  });
  return new THREE.Mesh(geometry, material);
}

/** Cut at the space closest to its middle, when it's long */
export function twoLines(text: string): string[] {
  if (text.length <= 16 || !text.includes(' ')) return [text];
  const spaces = [...text.matchAll(/ /g)].map(({ index }) => index);
  const middle = text.length / 2;
  const cut = spaces.toSorted((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  return [text.slice(0, cut), text.slice(cut + 1)];
}
