// The easel of the studio, above the paints: everyone has their own drawings, which nobody else can
// change (`plugins/llm/src/paintings.rs`). It shows ours while we draw, or the one of whoever draws,
// or else all of them, one after the other by the clock
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { EASEL } from './house';
import { createFaces } from './ideas';
import { place } from './living-room';
import { COLORS, drawLine, ERASER, type Line } from './whiteboard';

/** Within what the plugin takes for the whiteboard */
export const EASEL_PIXELS = { width: 1536, height: 1024 };
/** Same in the llm plugin */
export const MAX_PAINTINGS = 5;
const SHOWN_MS = 15_000;
/** Who holds the pen for longer without drawing isn't waited for */
const IDLE_MS = 90_000;

export type Painting = { id: number; artist: DiscordMember; is_empty: boolean };
/** As the plugin sends it. The ones in `open` are being drawn */
export type Paintings = { list: Painting[]; open: number[] };

/**
 * The one everyone sees. `drawnAt` is when each was last opened or drawn on, on the same clock as
 * `now`
 */
export function shownPainting(
  { list, open }: Paintings,
  drawnAt: ReadonlyMap<number, number>,
  now: number
): { painting: Painting; isBusy: boolean } | null {
  const busy = list.filter(
    ({ id }) => open.includes(id) && now - (drawnAt.get(id) ?? -Infinity) < IDLE_MS
  );
  const shown = busy.length > 0 ? busy : list.filter(({ is_empty }) => !is_empty);
  if (shown.length === 0) return null;
  return { painting: shown[Math.floor(now / SHOWN_MS) % shown.length], isBusy: busy.length > 0 };
}

const LEFT = EASEL.x - EASEL.width / 2;
const TOP = EASEL.y + EASEL.height / 2;

/** Where someone points on it, in its pixels. Null next to it */
export function pointOnEasel({ origin, direction }: THREE.Ray): { x: number; y: number } | null {
  if (direction.z >= 0) return null;
  const distance = (EASEL.z - origin.z) / direction.z;
  const x = (origin.x + direction.x * distance - LEFT) / EASEL.width;
  const y = (TOP - origin.y - direction.y * distance) / EASEL.height;
  if (distance < 0 || x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: Math.round(x * EASEL_PIXELS.width), y: Math.round(y * EASEL_PIXELS.height) };
}

export const placeOnEasel = ({ x, y }: { x: number; y: number }) =>
  new THREE.Vector3(
    LEFT + (x / EASEL_PIXELS.width) * EASEL.width,
    TOP - (y / EASEL_PIXELS.height) * EASEL.height,
    EASEL.z
  );

export const isNearEasel = (x: number, z: number) =>
  Math.abs(x - EASEL.x) < 2.6 && z > EASEL.z && z < EASEL.z + 3.2;

const LABEL = { width: 1024, height: 104 };
const FACE_RADIUS = 42;

export function createEasel() {
  const { width, height } = EASEL;
  const { canvas, context } = newCanvas(EASEL_PIXELS.width, EASEL_PIXELS.height);
  context.lineCap = context.lineJoin = 'round';
  const texture = canvasTexture(canvas);
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    // Like the whiteboard
    new THREE.MeshBasicMaterial({ map: texture, color: 0xd4d4d4 })
  );
  const sign = newCanvas(LABEL.width, LABEL.height);
  const signTexture = canvasTexture(sign.canvas);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * LABEL.height) / LABEL.width),
    new THREE.MeshBasicMaterial({ map: signTexture })
  );
  label.position.set(0, height / 2 + 0.29, 0.02);
  const WOOD = 0x8a5a33;
  const frame = mergeBoxes([
    ...[-1, 1].flatMap((side) => [
      box([width + 0.2, 0.1, 0.07], [0, side * (height / 2 + 0.05), -0.01], WOOD),
      box([0.1, height, 0.07], [side * (width / 2 + 0.05), 0, -0.01], WOOD)
    ])
  ]);
  const group = place({ ...EASEL, rotationY: 0 }, [picture, label, frame]);
  setTarget(group, { type: 'easel' });

  function redraw(lines: Line[]) {
    context.fillStyle = COLORS[ERASER].color;
    context.fillRect(0, 0, EASEL_PIXELS.width, EASEL_PIXELS.height);
    lines.forEach((line) => drawLine(context, line));
    texture.needsUpdate = true;
  }
  let written: string | null = null;
  const faceOf = createFaces(() => (written = null));
  /** What's above it, with the picture of the artist. With every frame */
  function write(text: string, artist: DiscordMember | null = null) {
    const key = `${artist?.user_id} ${text}`;
    if (key === written) return;
    written = key;
    const face = artist && faceOf(artist);
    const { context } = sign;
    context.fillStyle = '#2b2018';
    context.fillRect(0, 0, LABEL.width, LABEL.height);
    context.fillStyle = '#fde8c8';
    context.font = '700 54px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const middle = LABEL.height / 2;
    // Both in the middle, next to each other
    const taken = face ? 2 * FACE_RADIUS + 22 : 0;
    const textWidth = Math.min(context.measureText(text).width, LABEL.width - 40 - taken);
    context.fillText(text, (LABEL.width + taken) / 2, middle, textWidth);
    if (face) {
      const x = (LABEL.width - textWidth - taken) / 2 + FACE_RADIUS;
      context.save();
      context.beginPath();
      context.arc(x, middle, FACE_RADIUS, 0, 2 * Math.PI);
      context.clip();
      context.drawImage(
        face,
        x - FACE_RADIUS,
        middle - FACE_RADIUS,
        2 * FACE_RADIUS,
        2 * FACE_RADIUS
      );
      context.restore();
    }
    signTexture.needsUpdate = true;
  }
  redraw([]);
  write('');

  return {
    group,
    draw(line: Line) {
      drawLine(context, line);
      texture.needsUpdate = true;
    },
    redraw,
    write
  };
}
