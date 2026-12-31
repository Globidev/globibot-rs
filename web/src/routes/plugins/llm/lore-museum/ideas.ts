// The board of ideas near the entrance of the house: what people would like to have in it. The llm
// plugin (`ideas.rs`) keeps them, with who else wants them and what the admin answered. Which ones
// are built is in `BUILT`, for it to be on the board as soon as the website with them is
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, fitText, mergeBoxes, newCanvas, setTarget } from './furniture';
import { IDEA_BOARD } from './house';
import { DEFAULT_AVATAR } from './preview';

/** By id, the version it came with. Added in the same commit as what was asked for. The page of the
 * admin tells the plugin, so they can go from here a while after */
export const BUILT: Record<number, string> = {
  1: '1.58.0',
  5: '1.59.0',
  7: '1.112.0',
  8: '1.60.0',
  9: '1.89.0',
  11: '1.64.0',
  12: '1.91.0',
  14: '1.110.0',
  15: '1.90.0',
  17: '1.70.0',
  19: '1.101.0',
  20: '1.114.0',
  21: '1.104.0'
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
export const PAPERS = ['#fde68a', '#fbcfe8', '#bfdbfe', '#bbf7d0', '#fed7aa'];
// Handwritten, where there's such a font that is easy to read
const HANDWRITING = "'Chalkboard SE', 'Segoe Print', 'Comic Neue', 'Comic Sans MS', Georgia, serif";
const WOOD = 0x6b4226;

/** The Discord pictures of people, to draw on a canvas. Null until one is there: `onload` tells */
export function createFaces(onload: () => void) {
  const faces = new Map<string, HTMLImageElement>();
  return ({ avatar_url }: DiscordMember) => {
    const url = avatar_url ?? DEFAULT_AVATAR;
    let face = faces.get(url);
    if (!face) {
      face = new Image();
      // Browsers don't let us show a picture made with someone else's otherwise
      face.crossOrigin = 'anonymous';
      face.onload = onload;
      face.src = url;
      faces.set(url, face);
    }
    return face.complete && face.naturalWidth > 0 ? face : null;
  };
}

export function createIdeaBoard() {
  const group = new THREE.Group();
  group.position.set(IDEA_BOARD.x, 0, IDEA_BOARD.z);
  group.rotation.y = IDEA_BOARD.rotationY;
  const cork = drawCork();
  const { canvas, context } = newCanvas(PIXELS.width * SHARPNESS, PIXELS.height * SHARPNESS);
  context.scale(SHARPNESS, SHARPNESS);
  const texture = canvasTexture(canvas);
  const board = new THREE.Mesh(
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
  board.position.set(0, 1.55, 0.035);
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
  group.add(frame, board);
  setTarget(group, { type: 'ideas' });

  let shown: Idea[] | null = null;
  const faceOf = createFaces(() => shown && draw(pickForBoard(shown)));
  function draw(ideas: Idea[]) {
    const { width, height } = PIXELS;
    context.drawImage(cork, 0, 0, width, height);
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
      drawNote(context, idea, faceOf(idea.member), cellWidth - 24, cellHeight - 26);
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

/** Once, for it to stay the same when the notes change */
function drawCork(): HTMLCanvasElement {
  const { width, height } = PIXELS;
  const { canvas, context } = newCanvas(width, height);
  context.fillStyle = '#b98a5a';
  context.fillRect(0, 0, width, height);
  for (let i = 0; i < 2600; i++) {
    context.fillStyle = i % 2 === 0 ? 'rgb(90 56 26 / 0.25)' : 'rgb(240 205 155 / 0.3)';
    context.fillRect(Math.random() * width, Math.random() * height, 4, 3);
  }
  return canvas;
}

const PINS = ['#dc2626', '#2563eb', '#16a34a', '#d97706'];

/** A sticky note, whose bottom comes off the board a bit. Also for `resolutions.ts` */
export function drawNote(
  context: CanvasRenderingContext2D,
  idea: Pick<Idea, 'id' | 'member' | 'text'> & Partial<Idea>,
  face: HTMLImageElement | null,
  width: number,
  height: number
) {
  const [left, top, right, bottom] = [-width / 2, -height / 2, width / 2, height / 2];
  const outline = new Path2D();
  outline.moveTo(left, top);
  outline.lineTo(right, top);
  outline.quadraticCurveTo(right - 1, bottom - 50, right + 2, bottom - 9);
  outline.quadraticCurveTo(0, bottom + 5, left, bottom);
  outline.closePath();
  context.save();
  context.shadowColor = 'rgb(40 20 5 / 0.5)';
  context.shadowBlur = 14;
  context.shadowOffsetX = 5;
  context.shadowOffsetY = 9;
  context.fillStyle = PAPERS[idea.id % PAPERS.length];
  context.fill(outline);
  context.restore();
  // Darker where it sticks, lighter where it bends
  const light = context.createLinearGradient(0, top, 0, bottom);
  light.addColorStop(0, 'rgb(90 60 20 / 0.16)');
  light.addColorStop(0.16, 'rgb(90 60 20 / 0.03)');
  light.addColorStop(0.75, 'rgb(255 255 255 / 0)');
  light.addColorStop(0.93, 'rgb(255 255 255 / 0.4)');
  light.addColorStop(1, 'rgb(90 60 20 / 0.12)');
  context.fillStyle = light;
  context.fill(outline);
  const disc = (x: number, y: number, radius: number, color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  };
  disc(4, top + 18, 8, 'rgb(40 20 5 / 0.3)');
  disc(0, top + 12, 9, PINS[(idea.id * 3) % PINS.length]);
  disc(-3, top + 9, 3, 'rgb(255 255 255 / 0.65)');

  context.textAlign = 'left';
  context.textBaseline = 'top';
  const { lines, fontSize } = fitText(context, idea.text, {
    font: HANDWRITING,
    maxWidth: width - 30,
    maxHeight: height - 82,
    fontSizes: [28, 16]
  });
  context.fillStyle = '#2b2118';
  lines.forEach((line, i) => context.fillText(line, left + 15, top + 28 + i * fontSize * 1.3));

  // Who had it, then what became of it
  const RADIUS = 17;
  const middle = bottom - 30;
  disc(left + 15 + RADIUS, middle, RADIUS + 2, '#ffffff');
  disc(left + 15 + RADIUS, middle, RADIUS, '#a89a86');
  if (face) {
    context.save();
    context.clip();
    context.drawImage(face, left + 15, middle - RADIUS, 2 * RADIUS, 2 * RADIUS);
    context.restore();
  }

  context.textBaseline = 'middle';
  const [label, background, color] = {
    new: [idea.votes?.length ? `👍 ${idea.votes.length}` : '', '#ffffff8c', '#2b2118'],
    planned: ['Planned', '#1d4ed8', '#ffffff'],
    declined: ['', '', ''],
    done: [`✓ ${idea.note || 'Done'}`, '#15803d', '#ffffff']
  }[idea.status ?? 'new'];
  context.font = '700 17px system-ui, sans-serif';
  const labelWidth = label ? context.measureText(label).width + 18 : 0;
  if (label) {
    const labelLeft = right - 11 - labelWidth;
    context.fillStyle = background;
    context.beginPath();
    context.roundRect(labelLeft, middle - 14, labelWidth, 28, 14);
    context.fill();
    context.fillStyle = color;
    context.fillText(label, labelLeft + 9, middle + 1);
  }
  const nameLeft = left + 15 + 2 * RADIUS + 8;
  const room = right - 18 - labelWidth - nameLeft;
  context.font = '600 18px system-ui, sans-serif';
  context.fillStyle = '#4a3c2a';
  let name = idea.member.username;
  while (context.measureText(name).width > room && name.length > 2) {
    name = `${[...name.replace('…', '')].slice(0, -1).join('')}…`;
  }
  context.fillText(name, nameLeft, middle + 1);
}
