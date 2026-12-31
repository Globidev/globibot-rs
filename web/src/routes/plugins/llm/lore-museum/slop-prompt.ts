// The terminal of the Slop-Off, on the wall between the TV and the elevator: what people typed and
// what a small model answered. The llm plugin (`slop_prompt.rs`) asks it, and counts
// ponytail: only for one day, delete it afterwards, see `slop-off.ts`
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { wrapText } from './geometry';
import { HOUSE } from './house';
import { glow, place } from './living-room';
import { typedPart, type SlopLine, type SlopPrompt } from './slop-live.svelte';

export const SLOP_PROMPT = { x: 5.7, y: 2.45, z: HOUSE.north + 0.14, width: 2.5, height: 2.6 };
const PIXELS = { width: 1250, height: 1300 };
const HEADER = 84;
const FOOTER = 96;
const MARGIN = 32;
const FONT_SIZE = 40;
const LINE_HEIGHT = 54;
const FONT = `600 ${FONT_SIZE}px ui-monospace, Menlo, Consolas, monospace`;

export const isAtPrompt = ({ x, z }: { x: number; z: number }) =>
  Math.hypot(x - SLOP_PROMPT.x, z - SLOP_PROMPT.z) < 3;

type Row = { text: string; kind: 'asked' | 'answer' | 'gap' };
/** From top to bottom, as many of the last ones as there's room for. `measure` is a width */
export function rowsOf(
  lines: SlopLine[],
  shownOf: (line: SlopLine) => string,
  measure: (text: string) => number,
  count = Math.floor((PIXELS.height - HEADER - FOOTER) / LINE_HEIGHT)
): Row[] {
  const width = PIXELS.width - 2 * MARGIN;
  const rows = lines.flatMap((line): Row[] => [
    ...wrapText(`${line.member.username}> ${line.text}`, width, measure).map(
      (text): Row => ({ text, kind: 'asked' })
    ),
    ...wrapText(shownOf(line), width, measure).map((text): Row => ({ text, kind: 'answer' })),
    { text: '', kind: 'gap' }
  ]);
  return rows.slice(-count);
}

const COLORS = { asked: '#e9d5ff', answer: '#4ade80', gap: '' };

export function createSlopPrompt() {
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  const { width, height } = SLOP_PROMPT;
  const face = glow(new THREE.PlaneGeometry(width, height), { map: texture });
  face.position.z = 0.055;
  const group = place({ ...SLOP_PROMPT, rotationY: 0 }, [
    mergeBoxes([
      box([width + 0.14, height + 0.14, 0.1], [0, 0, 0], 0x2a1a4a),
      box([width + 0.18, 0.05, 0.13], [0, height / 2 + 0.09, 0], 0xa855f7),
      box([width + 0.18, 0.05, 0.13], [0, -height / 2 - 0.09, 0], 0xa855f7)
    ]),
    face
  ]);
  setTarget(group, { type: 'slopPrompt' });

  let shownKey = '';
  let shown: SlopPrompt | null = null;
  function draw(prompt: SlopPrompt, now: number, hasCursor: boolean) {
    const { width, height } = PIXELS;
    context.fillStyle = '#120c22';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#3b2368';
    context.fillRect(0, 0, width, HEADER - 16);
    ['#f87171', '#fbbf24', '#4ade80'].forEach((dot, i) => {
      context.fillStyle = dot;
      context.beginPath();
      context.arc(44 + i * 44, (HEADER - 16) / 2, 14, 0, 2 * Math.PI);
      context.fill();
    });
    context.textBaseline = 'middle';
    context.font = FONT;
    context.textAlign = 'right';
    context.fillStyle = '#d8b4fe';
    context.fillText(`SLOP-1 · ${prompt.left} prompts left`, width - MARGIN, (HEADER - 16) / 2 + 2);
    context.textAlign = 'left';
    const rows = rowsOf(
      prompt.lines,
      (line) => typedPart(line, now),
      (text) => context.measureText(text).width
    );
    rows.forEach(({ text, kind }, i) => {
      context.fillStyle = COLORS[kind];
      context.fillText(text, MARGIN, HEADER + (i + 0.5) * LINE_HEIGHT);
    });
    context.fillStyle = '#3b2368';
    context.fillRect(0, height - FOOTER, width, 4);
    context.fillStyle = '#fbbf24';
    const ready = prompt.left > 0 ? 'Type something' : 'Out of tokens. Thank you.';
    const waiting = prompt.is_open ? ready : 'Boots on Saturday, January 2';
    const cursor = hasCursor ? ' ▌' : '';
    context.fillText(`> ${waiting}${cursor}`, MARGIN, height - FOOTER / 2 + 4);
    texture.needsUpdate = true;
  }

  return {
    group,
    /** Null with an older plugin. `now` is of `performance`, `isSeen` when we're on that floor */
    update(prompt: SlopPrompt | null, now: number, isSeen: boolean, isStill: boolean) {
      group.visible = prompt !== null;
      if (!prompt || !isSeen) return;
      const hasCursor = isStill || Math.floor(now / 530) % 2 === 0;
      // Only the last ones can still be typed
      const typed = prompt.lines.slice(-8).map((line) => typedPart(line, now).length);
      const key = `${hasCursor} ${typed}`;
      if (prompt === shown && key === shownKey) return;
      [shown, shownKey] = [prompt, key];
      draw(prompt, now, hasCursor);
    }
  };
}
