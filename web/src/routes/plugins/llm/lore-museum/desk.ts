import * as THREE from 'three';
import { DESK_SPOT, revealLines } from './geometry';
import {
  box,
  buildNamePlate,
  canvasTexture,
  fitText,
  LINE_HEIGHT,
  newCanvas,
  setTarget
} from './furniture';

const TOP_HEIGHT = 0.95;
const PARCHMENT = { width: 0.84, height: 0.56 };
const PARCHMENT_PIXELS = { width: 1200, height: 800 };
const MARGIN = 90;
const HANDWRITING = '"Snell Roundhand", "Segoe Script", "Apple Chancery", cursive';
// The quill keeps up with fast typing and pasted text by going faster the further behind it is
const MIN_CHARS_PER_SECOND = 14;
const CATCH_UP_PER_SECOND = 4;

/** Where the draft is written by a quill as it's typed */
export function createDesk(options: { placeholder: string; draft: string }) {
  const group = new THREE.Group();
  group.position.set(DESK_SPOT.x, DESK_SPOT.y, DESK_SPOT.z);
  group.rotation.y = DESK_SPOT.rotationY;

  const wood = 0x5b3420;
  for (const x of [-0.58, 0.58]) {
    for (const z of [-0.3, 0.3]) group.add(box([0.07, 0.86, 0.07], [x, 0.43, z], wood));
  }
  group.add(box([1.2, 0.26, 0.62], [0, 0.74, 0], wood));
  const sign = buildNamePlate(0.9, 'Suggest some lore');
  sign.position.set(0, 0.74, 0.32);
  group.add(sign);

  // Tilted towards the writer
  const top = new THREE.Group();
  top.position.y = TOP_HEIGHT;
  top.rotation.x = 0.15;
  group.add(top);
  top.add(box([1.34, 0.05, 0.8], [0, -0.03, 0], 0x6f4329));

  const { canvas, context } = newCanvas(PARCHMENT_PIXELS.width, PARCHMENT_PIXELS.height);
  const texture = canvasTexture(canvas);
  const parchment = new THREE.Mesh(
    new THREE.PlaneGeometry(PARCHMENT.width, PARCHMENT.height),
    new THREE.MeshBasicMaterial({ map: texture })
  );
  parchment.rotation.x = -Math.PI / 2;
  parchment.position.set(-0.1, 0.003, 0);
  top.add(parchment);

  const inkwell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x1c2333, roughness: 0.2 })
  );
  inkwell.position.set(0.5, 0.035, -0.2);
  top.add(inkwell);
  const quill = buildQuill();
  const quillAtRest = new THREE.Vector3(0.5, 0.03, -0.2);
  quill.position.copy(quillAtRest);
  top.add(quill);
  setTarget(group, { type: 'desk' });

  let layout: { lines: string[]; fontSize: number };
  let charCount = 0;
  // Characters on the parchment so far, with a fraction while writing
  let written = 0;
  // Where the last one ends, in pixels
  const caret = { x: MARGIN, y: MARGIN };

  function setDraft(draft: string) {
    layout = fitText(context, draft.trimEnd(), {
      font: HANDWRITING,
      maxWidth: PARCHMENT_PIXELS.width - 2 * MARGIN,
      maxHeight: PARCHMENT_PIXELS.height - 2 * MARGIN,
      fontSizes: [92, 32]
    });
    charCount = layout.lines.reduce((count, line) => count + Array.from(line).length, 0);
    written = Math.min(written, charCount);
    draw();
  }

  function draw() {
    const { width, height } = PARCHMENT_PIXELS;
    const paper = context.createRadialGradient(
      width / 2,
      height / 2,
      height / 4,
      width / 2,
      height / 2,
      width * 0.62
    );
    paper.addColorStop(0, '#f6ebcd');
    paper.addColorStop(1, '#d9bd86');
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);
    context.textBaseline = 'alphabetic';

    if (charCount === 0) {
      context.font = `52px ${HANDWRITING}`;
      context.fillStyle = 'rgba(60, 38, 20, 0.45)';
      context.fillText(options.placeholder, MARGIN, MARGIN + 52, width - 2 * MARGIN);
    }
    const { lines, fontSize } = layout;
    context.font = `${fontSize}px ${HANDWRITING}`;
    context.fillStyle = '#2a1a5e';
    const shown = revealLines(lines, Math.floor(written));
    const baseline = (i: number) => MARGIN + fontSize + i * fontSize * LINE_HEIGHT;
    shown.forEach((line, i) => context.fillText(line, MARGIN, baseline(i)));
    caret.x = MARGIN + context.measureText(shown.at(-1) ?? '').width;
    caret.y = baseline(Math.max(0, shown.length - 1));
    texture.needsUpdate = true;
  }

  const quillTarget = new THREE.Vector3();
  function update(seconds: number, writer: 'us' | 'someone else' | null, reducedMotion: boolean) {
    const missing = charCount - written;
    if (missing > 0) {
      const speed = Math.max(MIN_CHARS_PER_SECOND, missing * CATCH_UP_PER_SECOND);
      const before = Math.floor(written);
      written = reducedMotion ? charCount : Math.min(charCount, written + speed * seconds);
      if (Math.floor(written) !== before) draw();
    }

    if (writer === null) {
      quillTarget.copy(quillAtRest);
    } else if (writer === 'someone else') {
      // Line after line. What they write stays between them and the desk until it's sent
      const now = performance.now() / 1000;
      const line = Math.floor(now / 3) % 4;
      quillTarget.set(
        parchment.position.x + ((now % 3) / 3 - 0.5) * PARCHMENT.width * 0.8,
        0.006,
        (line / 4 - 0.35) * PARCHMENT.height + Math.sin(now * 30) * 0.012
      );
    } else {
      quillTarget.set(
        parchment.position.x + (caret.x / PARCHMENT_PIXELS.width - 0.5) * PARCHMENT.width,
        0.006,
        (caret.y / PARCHMENT_PIXELS.height - 0.5) * PARCHMENT.height
      );
      if (missing > 0 && !reducedMotion) {
        // Up and down the letters
        const now = performance.now() / 1000;
        quillTarget.z -= 0.012 + Math.sin(now * 38) * 0.014;
        quillTarget.x += Math.sin(now * 23) * 0.006;
      } else {
        // Lifted, waiting for the next word
        quillTarget.x += 0.02;
        quillTarget.y += 0.025;
      }
    }
    quill.position.lerp(quillTarget, reducedMotion ? 1 : 1 - Math.exp(-seconds * 20));
  }

  setDraft(options.draft);
  written = charCount;
  draw();

  return { group, setDraft, update };
}

/** The feather leans to the right, its nib at the origin */
function buildQuill(): THREE.Group {
  const quill = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.0015, 0.36, 6),
    new THREE.MeshBasicMaterial({ color: 0xb9ad94 })
  );
  shaft.position.y = 0.18;

  const outline = new THREE.Shape();
  outline.moveTo(0, 0.1);
  outline.bezierCurveTo(0.06, 0.14, 0.055, 0.32, 0.015, 0.42);
  outline.bezierCurveTo(-0.02, 0.36, -0.045, 0.22, 0, 0.1);
  const feather = new THREE.Mesh(
    new THREE.ShapeGeometry(outline),
    // Unlit: seen from above it would be in the shade
    new THREE.MeshBasicMaterial({ color: 0xf3f0fa, side: THREE.DoubleSide })
  );
  quill.add(shaft, feather);
  quill.rotation.set(0.3, 0, -0.6);
  return quill;
}
