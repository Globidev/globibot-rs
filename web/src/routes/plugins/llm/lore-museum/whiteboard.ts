// The whiteboard of the studio, on which everyone draws at once. See `plugins/llm/src/whiteboard.rs`
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { STUDIO, WHITEBOARD } from './house';
import { buildNeon, place } from './living-room';

/** What strokes are made of, over the whole board. Same in the llm plugin */
export const PIXELS = { width: 4096, height: 1024 };
/** Sent by index, same count in the llm plugin: only ever add some at the end */
export const COLORS = [
  { name: 'Eraser', color: '#ffffff' },
  { name: 'Black', color: '#1b1b1f' },
  { name: 'Red', color: '#dc2626' },
  { name: 'Orange', color: '#f97316' },
  { name: 'Yellow', color: '#facc15' },
  { name: 'Green', color: '#16a34a' },
  { name: 'Cyan', color: '#06b6d4' },
  { name: 'Blue', color: '#2563eb' },
  { name: 'Purple', color: '#7c3aed' },
  { name: 'Pink', color: '#ec4899' },
  { name: 'Brown', color: '#7c4a21' },
  { name: 'Beige', color: '#f2b58a' }
];
export const ERASER = 0;
export const WIDTHS = [
  { name: 'Thin', width: 5 },
  { name: 'Medium', width: 12 },
  { name: 'Thick', width: 32 },
  { name: 'Huge', width: 90 }
];

/** `points` are x and y of each, one after the other */
export type Line = { color: number; width: number; points: number[] };
export type Stroke = Line & { id: number; by: string };
/** As the plugin sends it */
export type Whiteboard = {
  strokes: Stroke[];
  artists: DiscordMember[];
  can_bring_back: boolean;
};
export type Drawn = { stroke: Stroke; from: number; artist: DiscordMember | null };
export type Pen = { color: number; width: number };

/** Adds what someone drew. Returns what's new on the board, null when it was there already */
export function addTo(strokes: Stroke[], { stroke, from }: Drawn): Line | null {
  // The latest ones are the ones that grow
  const known = strokes.findLast(({ id }) => id === stroke.id);
  if (!known) {
    if (from > 0) return null;
    strokes.push(stroke);
    return stroke;
  }
  if (known.points.length !== from) return null;
  const points = [...known.points.slice(-2), ...stroke.points];
  known.points.push(...stroke.points);
  return { ...known, points };
}

const [NORTH, TOP] = [WHITEBOARD.z - WHITEBOARD.width / 2, WHITEBOARD.y + WHITEBOARD.height / 2];

/** Where someone points on the board, in its pixels. Null next to it */
export function pointOnBoard({ origin, direction }: THREE.Ray): { x: number; y: number } | null {
  if (direction.x <= 0) return null;
  const distance = (WHITEBOARD.x - origin.x) / direction.x;
  const x = (origin.z + direction.z * distance - NORTH) / WHITEBOARD.width;
  const y = (TOP - origin.y - direction.y * distance) / WHITEBOARD.height;
  if (distance < 0 || x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: Math.round(x * PIXELS.width), y: Math.round(y * PIXELS.height) };
}

export const placeOnBoard = ({ x, y }: { x: number; y: number }) =>
  new THREE.Vector3(
    WHITEBOARD.x,
    TOP - (y / PIXELS.height) * WHITEBOARD.height,
    NORTH + (x / PIXELS.width) * WHITEBOARD.width
  );

export const isNearBoard = (x: number, z: number) =>
  x > STUDIO.right - 6.5 && x < STUDIO.right && z > STUDIO.north && z < STUDIO.south;

// The plugin takes messages up to 1 kB, and 40 a second
const SEND_MS = 90;
const MAX_SENT_POINTS = 75;
const MIN_PIXELS = 3;

/** Our hand: draws `Line`s from where the pointer goes, and sends them in parts */
export function createPenLine(
  pen: Pen,
  ondraw: (line: Line & { is_new: boolean }) => void,
  now: number
) {
  let isNew = true;
  let sentAt = now;
  let unsent: number[] = [];
  let last: { x: number; y: number } | null = null;
  function flush() {
    if (unsent.length === 0) return;
    ondraw({ ...pen, is_new: isNew, points: unsent });
    isNew = false;
    unsent = [];
  }
  return {
    /** Returns what to draw right away, before the plugin answers */
    add(at: { x: number; y: number }): Line | null {
      if (last && Math.hypot(at.x - last.x, at.y - last.y) < MIN_PIXELS) return null;
      const points = last ? [last.x, last.y, at.x, at.y] : [at.x, at.y];
      last = at;
      unsent.push(at.x, at.y);
      if (unsent.length >= 2 * MAX_SENT_POINTS) flush();
      return { ...pen, points };
    },
    /** With every frame */
    update(now: number) {
      if (now - sentAt < SEND_MS) return;
      sentAt = now;
      flush();
    },
    finish: flush
  };
}

// The board is made of several pictures: only the ones someone draws on go to the graphics card
const PANELS = 4;
const PANEL_WIDTH = PIXELS.width / PANELS;

/** Also a dot, when there's only one point */
export function drawLine(context: CanvasRenderingContext2D, { color, width, points }: Line) {
  context.strokeStyle = COLORS[color]?.color ?? '#000000';
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(points[0], points[1]);
  for (let k = 0; k < points.length; k += 2) context.lineTo(points[k], points[k + 1]);
  context.stroke();
}

/** On New Year's Eve it's for resolutions, of that `year` */
export function createWhiteboard(year: number | null) {
  const panels = Array.from({ length: PANELS }, () => {
    const { canvas, context } = newCanvas(PANEL_WIDTH, PIXELS.height);
    context.lineCap = context.lineJoin = 'round';
    return { context, texture: canvasTexture(canvas) };
  });
  const { width, height } = WHITEBOARD;
  const pictures = panels.map(({ texture }, i) => {
    const picture = new THREE.Mesh(
      new THREE.PlaneGeometry(width / PANELS, height),
      // Not as bright as a screen
      new THREE.MeshBasicMaterial({ map: texture, color: 0xd4d4d4 })
    );
    picture.position.x = ((i + 0.5) / PANELS - 0.5) * width;
    return picture;
  });
  const FRAME = 0x9ca3af;
  const frame = mergeBoxes([
    ...[-1, 1].flatMap((side) => [
      box([width + 0.16, 0.08, 0.06], [0, side * (height / 2 + 0.04), -0.01], FRAME),
      box([0.08, height, 0.06], [side * (width / 2 + 0.04), 0, -0.01], FRAME)
    ]),
    // The pens
    box([3, 0.03, 0.14], [0, -height / 2 - 0.09, 0.07], FRAME),
    ...COLORS.map(({ color }, i) =>
      box(
        [0.16, 0.03, 0.03],
        [(i - 5.5) * 0.23, -height / 2 - 0.06, 0.08],
        Number(`0x${color.slice(1)}`)
      )
    )
  ]);
  const neon = buildNeon(
    year ? `RESOLUTIONS ${year}` : 'DRAW SOMETHING',
    5.6,
    '#fb923c',
    '#fff1e0'
  );
  neon.position.set(0, height / 2 + 0.6, 0);
  const group = place({ ...WHITEBOARD, rotationY: -Math.PI / 2 }, [...pictures, frame, neon]);
  setTarget(group, { type: 'whiteboard' });

  function draw(line: Line) {
    const { width, points } = line;
    const xs = points.filter((_, i) => i % 2 === 0);
    const [left, right] = [Math.min(...xs) - width, Math.max(...xs) + width];
    panels.forEach(({ context, texture }, i) => {
      if (right < i * PANEL_WIDTH || left > (i + 1) * PANEL_WIDTH) return;
      context.setTransform(1, 0, 0, 1, -i * PANEL_WIDTH, 0);
      drawLine(context, line);
      texture.needsUpdate = true;
    });
  }

  function redraw(strokes: Line[]) {
    for (const { context, texture } of panels) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = COLORS[ERASER].color;
      context.fillRect(0, 0, PANEL_WIDTH, PIXELS.height);
      texture.needsUpdate = true;
    }
    strokes.forEach(draw);
  }
  redraw([]);

  return { group, draw, redraw };
}
