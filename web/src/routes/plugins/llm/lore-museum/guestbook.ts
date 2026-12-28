/**
 * What guests leave in the bedrooms: notes and presents, on a small table next to the door. Kept
 * by the llm plugin with the room
 */
import * as THREE from 'three';
import { GUESTBOOK_SPOT, type Bedroom, type Note } from './bedrooms';
import {
  box,
  buildVoxelEmoji,
  canvasTexture,
  fitText,
  LINE_HEIGHT,
  mergeBoxes,
  newCanvas,
  setTarget
} from './furniture';
import { place } from './living-room';

/** Sent as indexes: add new ones at the end */
export const PRESENTS = [
  { emoji: '🌹', name: 'A rose' },
  { emoji: '🥙', name: 'A doner' },
  { emoji: '🍟', name: 'Fries, air fried' },
  { emoji: '🍰', name: 'Cake' },
  { emoji: '🍺', name: 'A beer' },
  { emoji: '🧸', name: 'A teddy bear' },
  { emoji: '🐈', name: 'A cat' },
  { emoji: '🦆', name: 'A duck' },
  { emoji: '🥔', name: 'A potato' },
  { emoji: '🏆', name: 'A trophy' },
  { emoji: '👑', name: 'A crown' },
  { emoji: '💩', name: 'A regret' }
];
/** Same limit in the llm plugin */
export const MAX_NOTE_CHARS = 200;
// The latest ones, as many as fit on the table
const SHOWN_PRESENTS = 4;

/** The ones its owner hasn't read yet */
export const newNotes = ({ member, guestbook = [], read_until = 0 }: Bedroom): Note[] =>
  guestbook.filter(({ id, by }) => id > read_until && by.user_id !== member.user_id);

/** For the owner, null when there's nothing new */
export function guestbookNews(bedroom: Bedroom): string | null {
  const notes = newNotes(bedroom);
  if (notes.length === 0) return null;
  const names = [...new Map(notes.map(({ by }) => [by.user_id, by.username])).values()];
  const others = names.length - 2;
  const shown = others > 1 ? [...names.slice(0, 2), `${others} others`] : names;
  const who = new Intl.ListFormat('en').format(shown);
  return notes.some(({ present }) => present !== null)
    ? `${who} left something for you in your room.`
    : `${who} wrote in your guestbook.`;
}

const TOP = 0.8;
const WOOD = 0x5a3a26;
const COVER = 0x1f3a5f;
const PAPER = 0xf3ead7;
const WRAPPINGS = [0xb91c1c, 0x1d4ed8, 0x15803d, 0x7e22ce];
const RIBBON = 0xf2c14e;

/** Seen from the door of the room */
export function buildGuestbook(bedroom: Bedroom): THREE.Group {
  const { guestbook = [], read_until = 0 } = bedroom;
  const presents = guestbook
    .filter(({ present }) => present !== null && PRESENTS[present])
    .slice(-SHOWN_PRESENTS)
    .map(({ id, present }, i) => {
      const spot = { x: [-0.36, 0.36, -0.54, 0.54][i], y: TOP, z: 0.2, rotationY: 0.3 * (i - 1.5) };
      // Its owner unwraps it by reading the guestbook
      if (id > read_until) return place(spot, [mergeBoxes(buildWrapped(WRAPPINGS[id % 4]))]);
      const { emoji } = PRESENTS[present!];
      const figure = buildVoxelEmoji(emoji, { height: 0.19, voxels: 22, isStone: false });
      if (figure) figure.position.y = 0.1;
      return place(spot, figure ? [figure] : []);
    });
  const page = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.25),
    new THREE.MeshStandardMaterial({ map: canvasTexture(drawPage(guestbook)), roughness: 0.9 })
  );
  page.rotation.x = -Math.PI / 2;
  page.position.set(0.105, 0.032, 0);
  const book = place({ x: 0, y: TOP, z: 0.2, rotationY: 0 }, [
    mergeBoxes([
      box([0.44, 0.012, 0.3], [0, 0.006, 0], COVER),
      ...[-1, 1].map((side) => box([0.205, 0.02, 0.27], [side * 0.105, 0.021, 0], PAPER)),
      // What came before, too small to read
      ...Array.from({ length: Math.min(guestbook.length, 7) }, (_, i) =>
        box([i % 3 === 2 ? 0.09 : 0.15, 0.002, 0.006], [-0.105, 0.032, -0.09 + i * 0.03], 0x8a7a63)
      ),
      // The pen
      box([0.012, 0.012, 0.16], [0.26, 0.006, 0.02], RIBBON)
    ]),
    page
  ]);
  const table = mergeBoxes([
    box([1.3, 0.04, 0.4], [0, TOP - 0.02, 0.2], WOOD),
    box([1.2, 0.1, 0.34], [0, TOP - 0.09, 0.2], WOOD),
    ...[-0.6, 0.6].flatMap((x) =>
      [0.04, 0.36].map((z) => box([0.05, TOP - 0.04, 0.05], [x, (TOP - 0.04) / 2, z], WOOD))
    )
  ]);
  const group = place(GUESTBOOK_SPOT, [table, book, ...presents]);
  setTarget(group, { type: 'guestbook' });
  return group;
}

function buildWrapped(color: number): THREE.Object3D[] {
  return [
    box([0.15, 0.13, 0.15], [0, 0.065, 0], color),
    box([0.03, 0.134, 0.154], [0, 0.067, 0], RIBBON),
    box([0.154, 0.134, 0.03], [0, 0.067, 0], RIBBON),
    box([0.07, 0.03, 0.03], [-0.035, 0.15, 0], RIBBON),
    box([0.07, 0.03, 0.03], [0.035, 0.15, 0], RIBBON)
  ];
}

/** With the last note */
function drawPage(guestbook: Note[]): HTMLCanvasElement {
  const { canvas, context } = newCanvas(304, 400);
  context.fillStyle = '#f3ead7';
  context.fillRect(0, 0, 304, 400);
  context.fillStyle = '#2b2118';
  context.textAlign = 'center';
  const last = guestbook.at(-1);
  const text = last ? last.text || PRESENTS[last.present ?? -1]?.name || '' : 'Guestbook';
  const { lines, fontSize } = fitText(context, text, {
    font: 'Georgia, serif',
    maxWidth: 264,
    maxHeight: 290,
    fontSizes: [48, 20]
  });
  lines.forEach((line, i) => context.fillText(line, 152, 60 + i * fontSize * LINE_HEIGHT));
  if (last) {
    context.font = 'italic 28px Georgia, serif';
    context.fillText(last.by.username, 152, 380, 264);
  }
  return canvas;
}

/** On the wall of the corridor, seen from its button */
export function buildDoorbell(number: number): THREE.Group {
  const button = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.03, 20),
    new THREE.MeshBasicMaterial({ color: 0xffd98a })
  );
  button.rotation.x = Math.PI / 2;
  button.position.z = 0.03;
  const group = new THREE.Group();
  group.add(mergeBoxes([box([0.13, 0.2, 0.03], [0, 0, 0.01], 0xb8862f)]), button);
  setTarget(group, { type: 'doorbell', number });
  return group;
}
