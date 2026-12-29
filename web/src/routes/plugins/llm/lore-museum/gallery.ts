// The posts of the starboard, framed: on the wall of the house, and in the bedrooms
import * as THREE from 'three';
import { box, canvasTexture, fitText, LINE_HEIGHT, newCanvas, setTarget } from './furniture';
import { buildNeon, glow, place } from './living-room';
import {
  fitIn,
  GALLERY,
  GALLERY_SPOTS,
  picksOfTheDay,
  pictureUrl,
  type Board,
  type StarboardPost
} from './starboard';

const GOLD = 0xb8862f;
const BLACK = 0x18181b;
// It isn't a screen
const PRINTED = 0xd0d0d0;
const DAY_MS = 24 * 3600 * 1000;

type LoadTexture = (url: string) => THREE.Texture;

/** Around its middle, at most `width` by `height`, with what was said under it. Clickable */
export function buildStarred(
  post: StarboardPost,
  loadTexture: LoadTexture,
  width: number,
  height: number,
  board: Board = 'starboard'
): THREE.Group {
  const result = new THREE.Group();
  const size = fitIn(post.image ?? { width: 4, height: 3 }, width, height);
  const picture = glow(new THREE.PlaneGeometry(size.width, size.height), {
    map: post.image
      ? loadTexture(pictureUrl(post, true, board))
      : canvasTexture(drawQuote(post.text)),
    color: PRINTED
  });
  picture.position.z = 0.062;
  const plateWidth = Math.min(1.5, width);
  const plate = glow(new THREE.PlaneGeometry(plateWidth, plateWidth * PLATE_RATIO), {
    map: canvasTexture(drawPlate(post, board)),
    color: PRINTED
  });
  // Right under the picture, however high that is
  const y = -size.height / 2 - 0.1 - (plateWidth * PLATE_RATIO) / 2;
  plate.position.set(0, y, 0.032);
  result.add(
    box([size.width + 0.12, size.height + 0.12, 0.06], [0, 0, 0.03], post.image ? BLACK : GOLD),
    picture,
    box([plateWidth, plateWidth * PLATE_RATIO, 0.03], [0, y, 0.015], GOLD),
    plate
  );
  setTarget(result, { type: 'starred', board, id: post.id });
  return result;
}

const PLATE = { width: 1024, height: 250 };
const PLATE_RATIO = PLATE.height / PLATE.width;

function drawPlate({ author, text, stars, image }: StarboardPost, board: Board): HTMLCanvasElement {
  const { width, height } = PLATE;
  const { canvas, context } = newCanvas(width, height);
  context.fillStyle = '#b8862f';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#231509';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const maxWidth = width - 48;
  const by = board === 'slop' ? author : `${author} · ⭐ ${stars}`;
  // Quotes are already in the frame
  if (!text || !image) {
    context.font = '600 92px Georgia, serif';
    context.fillText(by, width / 2, height / 2, maxWidth);
    return canvas;
  }
  const { lines, fontSize } = fitText(context, text, {
    font: 'Georgia, serif',
    maxWidth,
    maxHeight: 158,
    fontSizes: [84, 52]
  });
  const lineHeight = fontSize * LINE_HEIGHT;
  lines.forEach((line, i) =>
    context.fillText(line, width / 2, 88 + (i - (lines.length - 1) / 2) * lineHeight, maxWidth)
  );
  context.font = '600 50px system-ui, sans-serif';
  context.fillText(by, width / 2, 210, maxWidth);
  return canvas;
}

function drawQuote(text: string): HTMLCanvasElement {
  const { canvas, context } = newCanvas(768, 576);
  context.fillStyle = '#f3ead7';
  context.fillRect(0, 0, 768, 576);
  context.fillStyle = '#2b2118';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const { lines, fontSize } = fitText(context, `“${text}”`, {
    font: 'Georgia, serif',
    maxWidth: 680,
    maxHeight: 490,
    fontSizes: [92, 32]
  });
  const lineHeight = fontSize * LINE_HEIGHT;
  lines.forEach((line, i) =>
    context.fillText(line, 384, 288 + (i - (lines.length - 1) / 2) * lineHeight, 680)
  );
  return canvas;
}

/** On the wall next to the elevator. Nothing at all when there's nothing to hang. `slop` hangs
 * instead of them, if there's any */
export function buildGallery(
  posts: StarboardPost[],
  slop: StarboardPost[],
  loadTexture: LoadTexture
): THREE.Group {
  const isSlop = slop.length > 0;
  const picks = isSlop
    ? slop.slice(0, GALLERY_SPOTS.length)
    : picksOfTheDay(posts, Math.floor(Date.now() / DAY_MS));
  const board = isSlop ? 'slop' : 'starboard';
  const result = new THREE.Group();
  if (picks.length === 0) return result;
  const neon = buildNeon(isSlop ? 'HALL OF SLOP' : 'HALL OF FAME', 4.4, '#ffb020', '#fff4d6');
  result.add(
    place({ x: GALLERY.x, y: 4.5, z: GALLERY.z + 0.05, rotationY: 0 }, [neon]),
    ...picks.map((post, i) =>
      place(GALLERY_SPOTS[i], [buildStarred(post, loadTexture, 1.75, 1.1, board)])
    )
  );
  return result;
}
