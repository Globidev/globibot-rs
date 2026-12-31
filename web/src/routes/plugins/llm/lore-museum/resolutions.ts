// The board of resolutions, just inside the house next to the door of the terrace: one per person,
// signed. The llm plugin (`resolutions.rs`) keeps them
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { RESOLUTION_BOARD } from './house';
import { createFaces, drawNote } from './ideas';
import { shuffled } from './starboard';

/** The one they're for */
export const RESOLUTION_YEAR = 2027;

/** Same as in the llm plugin */
export type Resolution = {
  member: DiscordMember;
  text: string;
  /** In seconds since 1970 */
  written_at: number;
};
/** Same as in the llm plugin */
export const MAX_RESOLUTION_CHARS = 140;

export const isAtResolutions = ({ x, z }: { x: number; z: number }) =>
  Math.abs(x - RESOLUTION_BOARD.x) < 2 && z < RESOLUTION_BOARD.z && RESOLUTION_BOARD.z - z < 2.4;

const SIZE = { width: 3.4, height: 2.1 };
const PIXELS = { width: 2380, height: 1470 };
const TOP = 190;
const MARGIN = 40;
/** Columns and rows: smaller notes when there are more */
const GRIDS = [
  [4, 2],
  [5, 3],
  [6, 4],
  [7, 4],
  [8, 5],
  [9, 6]
];
const MOST = 9 * 6;
export const gridFor = (count: number) =>
  GRIDS.find(([columns, rows]) => columns * rows >= count) ?? GRIDS[GRIDS.length - 1];
/** When there are too many: the latest */
export const pickResolutions = (all: Resolution[]) =>
  all.length <= MOST ? all : all.toSorted((a, b) => b.written_at - a.written_at).slice(0, MOST);

const [NIGHT, GOLD] = ['#1b1440', '#f2b632'];
// What a note is drawn at, before it's made to fit
const NOTE_WIDTH = 282;

export function createResolutionBoard() {
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE.width, SIZE.height),
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.9,
      // For the notes to be readable in the evening light
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.45
    })
  );
  const MIDDLE = 1.62;
  const FRAME = 0xc8962a;
  board.position.set(0, MIDDLE, 0.035);
  const [halfWidth, halfHeight] = [SIZE.width / 2, SIZE.height / 2];
  const frame = mergeBoxes([
    box([SIZE.width, SIZE.height, 0.05], [0, MIDDLE, 0], 0x2a1d14),
    ...[-1, 1].flatMap((side) => [
      box([SIZE.width + 0.14, 0.07, 0.09], [0, MIDDLE + side * (halfHeight + 0.035), 0], FRAME),
      box([0.07, SIZE.height, 0.09], [side * (halfWidth + 0.035), MIDDLE, 0], FRAME),
      box([0.07, 0.56, 0.07], [side * (halfWidth - 0.2), 0.28, 0], FRAME),
      box([0.09, 0.06, 0.5], [side * (halfWidth - 0.2), 0.03, 0], FRAME)
    ])
  ]);
  const group = new THREE.Group().add(frame, board);
  group.position.set(RESOLUTION_BOARD.x, 0, RESOLUTION_BOARD.z);
  group.rotation.y = RESOLUTION_BOARD.rotationY;
  setTarget(group, { type: 'resolutions' });

  let shown: Resolution[] | undefined;
  const faceOf = createFaces(() => shown && draw(shown));
  function draw(all: Resolution[]) {
    const { width, height } = PIXELS;
    context.fillStyle = NIGHT;
    context.fillRect(0, 0, width, height);
    // Always the same stars
    for (let i = 0; i < 160; i++) {
      const [x, y] = [shuffled(`x${i}`) % width, shuffled(`y${i}`) % height];
      context.fillStyle = i % 3 === 0 ? GOLD : 'rgb(255 255 255 / 0.5)';
      context.fillRect(x, y, 4, 4);
    }
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = GOLD;
    context.font = '800 110px system-ui, sans-serif';
    context.fillText(`✨ OUR RESOLUTIONS FOR ${RESOLUTION_YEAR} ✨`, width / 2, 100, width - 120);
    if (all.length === 0) {
      context.fillStyle = '#ffffff';
      context.font = '600 76px system-ui, sans-serif';
      context.fillText('Nobody has promised anything yet. Go first.', width / 2, height / 2);
    }
    const picked = pickResolutions(all);
    const [columns, rows] = gridFor(picked.length);
    const cellWidth = (width - 2 * MARGIN) / columns;
    const cellHeight = (height - TOP - MARGIN) / rows;
    const scale = (cellWidth - 34) / NOTE_WIDTH;
    picked.forEach(({ member, text }, i) => {
      // Always the same paper, as crooked
      const id = shuffled(member.user_id);
      context.save();
      context.translate(
        MARGIN + ((i % columns) + 0.5) * cellWidth,
        TOP + (Math.floor(i / columns) + 0.5) * cellHeight
      );
      context.rotate(((id % 5) - 2) * 0.014);
      context.scale(scale, scale);
      drawNote(
        context,
        { id, member, text },
        faceOf(member),
        NOTE_WIDTH,
        (cellHeight - 36) / scale
      );
      context.restore();
    });
    texture.needsUpdate = true;
  }

  return {
    group,
    /** Undefined when the plugin doesn't know about them. Drawn again when it's another list */
    show(resolutions: Resolution[] | undefined) {
      group.visible = resolutions !== undefined;
      if (resolutions === shown) return;
      shown = resolutions;
      if (resolutions) draw(resolutions);
    }
  };
}
