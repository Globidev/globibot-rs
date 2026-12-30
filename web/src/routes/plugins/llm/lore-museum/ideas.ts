// The board of ideas near the entrance of the house: what people would like to have in it. The llm
// plugin (`ideas.rs`) keeps them, with who else wants them and what the admin answered. Which ones
// are built is in `BUILT`, for it to be on the board as soon as the website with them is
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, fitText, mergeBoxes, newCanvas, setTarget } from './furniture';
import { IDEA_BOARD } from './house';

/** By id, the version it came with. Added in the same commit as what was asked for. The page of the
 * admin tells the plugin, so they can go from here a while after */
export const BUILT: Record<number, string> = {
  1: '1.58.0',
  5: '1.59.0',
  8: '1.60.0',
  9: '1.89.0',
  11: '1.64.0',
  12: '1.91.0',
  15: '1.90.0',
  17: '1.70.0',
  19: '1.101.0'
};

export type IdeaStatus = 'new' | 'planned' | 'declined' | 'done';
/** Same as in the llm plugin */
export type Idea = {
  id: number;
  member: DiscordMember;
  text: string;
  /** By user, others than its author */
  votes: string[];
  status: IdeaStatus;
  /** What the admin has to say about it, or the version it came with. Can be empty */
  note: string;
  /** When it got its status, in seconds since 1970 */
  since: number;
};

/** Same as in the llm plugin */
export const MAX_IDEA_CHARS = 200;
export const MAX_NEW_IDEAS = 3;

const ORDER: IdeaStatus[] = ['planned', 'new', 'done', 'declined'];

/** With what's built, in the order people see them: the most wanted first, the latest answers first */
export function sortIdeas(ideas: Idea[], built = BUILT): Idea[] {
  return ideas
    .map(
      (idea): Idea => (built[idea.id] ? { ...idea, status: 'done', note: built[idea.id] } : idea)
    )
    .toSorted((a, b) => {
      if (a.status !== b.status) return ORDER.indexOf(a.status) - ORDER.indexOf(b.status);
      const isOver = a.status === 'done' || a.status === 'declined';
      return (isOver ? b.since - a.since : b.votes.length - a.votes.length) || a.id - b.id;
    });
}

/** The ones for the plugin to know that they're done */
export const newlyBuilt = (ideas: Idea[], built = BUILT) =>
  ideas.filter(({ id, status }) => built[id] && status !== 'done');

/** What the butler says to who had it */
export const builtLine = ({ text, member }: Idea) =>
  `${member.username}, your idea has been built: “${text}”. I was against it. It is rather good.`;

const COLUMNS = 5;
const ROWS = 3;
const MIN_DONE = 5;
/** On the board, sorted: the latest that are done have what's left, and always a few places */
export function pickForBoard(ideas: Idea[]): Idea[] {
  const places = COLUMNS * ROWS;
  const done = ideas.filter(({ status }) => status === 'done');
  const open = ideas
    .filter(({ status }) => status === 'new' || status === 'planned')
    .slice(0, places - Math.min(done.length, MIN_DONE));
  return [...open, ...done.slice(0, places - open.length)];
}

export const isAtIdeas = ({ x, z }: { x: number; z: number }) =>
  Math.hypot(x - IDEA_BOARD.x, z - IDEA_BOARD.z) < 2.3;

const SIZE = { width: 2.3, height: 1.5 };
const PIXELS = { width: 1472, height: 960 };
/** Sharper than that: the notes are small */
const SHARPNESS = 1.5;
export const PAPERS = ['#fde68a', '#fbcfe8', '#bfdbfe', '#bbf7d0'];
const WOOD = 0x6b4226;

export function createIdeaBoard() {
  const group = new THREE.Group();
  group.position.set(IDEA_BOARD.x, 0, IDEA_BOARD.z);
  group.rotation.y = IDEA_BOARD.rotationY;
  const { canvas, context } = newCanvas(PIXELS.width * SHARPNESS, PIXELS.height * SHARPNESS);
  context.scale(SHARPNESS, SHARPNESS);
  const texture = canvasTexture(canvas);
  const cork = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE.width, SIZE.height),
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.9,
      // For the notes to be readable in the evening light
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.3
    })
  );
  cork.position.set(0, 1.55, 0.035);
  const [halfWidth, halfHeight] = [SIZE.width / 2, SIZE.height / 2];
  const frame = mergeBoxes([
    box([SIZE.width, SIZE.height, 0.05], [0, 1.55, 0], WOOD),
    ...[-1, 1].flatMap((side) => [
      box([SIZE.width + 0.14, 0.07, 0.09], [0, 1.55 + side * (halfHeight + 0.035), 0], WOOD),
      box([0.07, SIZE.height, 0.09], [side * (halfWidth + 0.035), 1.55, 0], WOOD),
      // Its stand
      box([0.07, 0.8, 0.07], [side * (halfWidth - 0.2), 0.4, 0], WOOD),
      box([0.09, 0.06, 0.62], [side * (halfWidth - 0.2), 0.03, 0], WOOD)
    ]),
    // For a pencil
    box([SIZE.width * 0.6, 0.03, 0.12], [0, 0.72, 0.08], WOOD),
    box([0.16, 0.02, 0.02], [0.2, 0.745, 0.09], 0xf0c13a)
  ]);
  group.add(frame, cork);
  setTarget(group, { type: 'ideas' });

  let shown: Idea[] | null = null;
  function draw(ideas: Idea[]) {
    const { width, height } = PIXELS;
    context.fillStyle = '#b98a5a';
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 2600; i++) {
      context.fillStyle = i % 2 === 0 ? 'rgb(90 56 26 / 0.25)' : 'rgb(240 205 155 / 0.3)';
      context.fillRect(Math.random() * width, Math.random() * height, 4, 3);
    }
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#2b1a0c';
    context.font = '800 62px system-ui, sans-serif';
    context.fillText('WHAT SHOULD WE BUILD NEXT?', width / 2, 60, width - 80);
    if (ideas.length === 0) {
      context.font = '600 52px system-ui, sans-serif';
      context.fillText('Nobody has had an idea yet. Be the first.', width / 2, height / 2, 1300);
    }
    const [cellWidth, cellHeight] = [(width - 60) / COLUMNS, (height - 125) / ROWS];
    ideas.forEach((idea, i) => {
      const x = 30 + ((i % COLUMNS) + 0.5) * cellWidth;
      const y = 112 + (Math.floor(i / COLUMNS) + 0.5) * cellHeight;
      context.save();
      context.translate(x, y);
      // Always as crooked
      context.rotate((((idea.id * 7) % 5) - 2) * 0.018);
      drawNote(context, idea, cellWidth - 22, cellHeight - 24);
      context.restore();
    });
    texture.needsUpdate = true;
  }

  return {
    group,
    /** Sorted. Drawn again when it's another list */
    show(ideas: Idea[]) {
      if (ideas === shown) return;
      shown = ideas;
      draw(pickForBoard(ideas));
    }
  };
}

function drawNote(context: CanvasRenderingContext2D, idea: Idea, width: number, height: number) {
  const [left, top] = [-width / 2, -height / 2];
  context.fillStyle = 'rgb(0 0 0 / 0.25)';
  context.fillRect(left + 5, top + 6, width, height);
  context.fillStyle = idea.status === 'done' ? '#fff7d6' : PAPERS[idea.id % PAPERS.length];
  context.fillRect(left, top, width, height);
  context.fillStyle = '#dc2626';
  context.beginPath();
  context.arc(0, top + 11, 8, 0, 2 * Math.PI);
  context.fill();

  context.textAlign = 'left';
  context.textBaseline = 'top';
  const { lines, fontSize } = fitText(context, idea.text, {
    font: 'Georgia, serif',
    maxWidth: width - 28,
    maxHeight: height - 82,
    fontSizes: [28, 16]
  });
  context.fillStyle = '#2b2118';
  lines.forEach((line, i) => context.fillText(line, left + 14, top + 26 + i * fontSize * 1.3));

  context.textBaseline = 'middle';
  context.font = '600 18px system-ui, sans-serif';
  context.fillStyle = '#6b5a45';
  context.fillText(idea.member.username, left + 14, top + height - 43, width - 28);
  const status = {
    new: '',
    planned: '🛠️ Planned',
    declined: '',
    done: `⭐ Done${idea.note && ` in ${idea.note}`}`
  }[idea.status];
  context.font = '700 19px system-ui, sans-serif';
  context.fillStyle = '#2b2118';
  context.fillText(status, left + 14, top + height - 19, width - 80);
  if (idea.status === 'done' || idea.votes.length === 0) return;
  context.textAlign = 'right';
  context.fillText(`👍 ${idea.votes.length}`, left + width - 12, top + height - 19);
}
