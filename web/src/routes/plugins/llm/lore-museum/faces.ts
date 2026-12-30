// Faces of one's own, instead of the Discord picture: drawn a part at a time on a see-through canvas,
// with the skin behind. What there is to choose from is in `outfits.ts`. The nose isn't drawn, it
// sticks out
import * as THREE from 'three';
import { mesh } from './accessories';
import { box } from './furniture';
import { outfitColor, outfitName, type Outfit } from './outfits';
import { shade, type OutfitColors } from './tailoring';

/** Of the drawing. Everything is placed on 128, from the top left */
export const FACE_PIXELS = 256;
const SIZE = 128;
const MIDDLE = SIZE / 2;
const DARK = '#2b2320';
const LIPS = '#7a2020';

export type Expression = { areEyesClosed: boolean; isMouthOpen: boolean };
export const CALM: Expression = { areEyesClosed: false, isMouthOpen: false };

export const hasOwnFace = (outfit: Outfit) => outfitName(outfit, 'face') !== 'Your Discord picture';

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Left, top, width, height */
type Rect = [number, number, number, number];
type Pen = {
  rect: (color: string, ...at: Rect) => void;
  /** On both sides. `from` is how far from the middle it starts */
  pair: (color: string, ...at: Rect) => void;
};

function penOf(context: CanvasRenderingContext2D): Pen {
  const rect: Pen['rect'] = (color, ...at) => {
    context.fillStyle = color;
    context.fillRect(...at);
  };
  return {
    rect,
    pair: (color, from, top, width, height) => {
      rect(color, MIDDLE - from - width, top, width, height);
      rect(color, MIDDLE + from, top, width, height);
    }
  };
}

type Draw = (pen: Pen, color: string) => void;

const BROWS: Record<string, Draw> = {
  Straight: ({ pair }, hair) => pair(hair, 14, 34, 24, 5),
  Thick: ({ pair }, hair) => pair(hair, 11, 30, 29, 9),
  Thin: ({ pair }, hair) => pair(hair, 14, 35, 24, 3),
  'One raised': ({ rect }, hair) => {
    rect(hair, 26, 36, 24, 5);
    rect(hair, 78, 29, 10, 5);
    rect(hair, 86, 27, 16, 5);
  },
  Angry: ({ pair }, hair) => {
    pair(hair, 10, 38, 10, 5);
    pair(hair, 18, 34, 10, 5);
    pair(hair, 26, 30, 12, 5);
  },
  Worried: ({ pair }, hair) => {
    pair(hair, 12, 29, 10, 5);
    pair(hair, 20, 32, 10, 5);
    pair(hair, 28, 36, 11, 5);
  },
  Unibrow: ({ rect }, hair) => rect(hair, 25, 33, 78, 7),
  None: () => {}
};

/** `iris` with a pupil and a glint. The same way on both sides: they look at something */
function look({ rect }: Pen, iris: string, top: number, height: number, aside = 0) {
  for (const eye of [38, 90]) {
    rect(iris, eye - 5 + aside, top, 10, height);
    rect(DARK, eye - 2.5 + aside, top + height * 0.25, 5, height * 0.5);
    rect('#ffffff', eye + 1 + aside, top + 1, 3, 3);
  }
}
const EYES: Record<string, Draw> = {
  Round: (pen, iris) => {
    pen.pair('#ffffff', 17, 44, 18, 16);
    look(pen, iris, 46, 12);
  },
  Sleepy: (pen, iris) => {
    pen.pair('#ffffff', 17, 51, 18, 9);
    look(pen, iris, 51, 8);
    pen.pair(DARK, 16, 48, 20, 3);
  },
  Almond: (pen, iris) => {
    pen.pair('#ffffff', 16, 47, 20, 10);
    look(pen, iris, 47, 10);
    pen.pair(DARK, 15, 45, 22, 2);
    pen.pair(DARK, 34, 42, 6, 4);
  },
  'With lashes': (pen, iris) => {
    pen.pair('#ffffff', 17, 45, 18, 15);
    look(pen, iris, 46, 12);
    pen.pair(DARK, 15, 42, 22, 3);
    pen.pair(DARK, 36, 39, 4, 4);
    pen.pair(DARK, 37, 45, 5, 3);
  },
  'Wide open': (pen, iris) => {
    pen.pair('#ffffff', 14, 41, 24, 23);
    look(pen, iris, 48, 9);
  },
  'Side-eye': (pen, iris) => {
    pen.pair('#ffffff', 16, 49, 20, 10);
    look(pen, iris, 49, 10, 5);
    pen.pair(DARK, 15, 46, 22, 3);
  },
  Happy: ({ pair }) => {
    pair(DARK, 16, 51, 5, 6);
    pair(DARK, 19, 47, 14, 5);
    pair(DARK, 31, 51, 5, 6);
  },
  'Tiny dots': ({ pair }, iris) => pair(iris, 22, 48, 8, 9)
};

const TONGUE = '#d9606a';
const smile = ({ rect, pair }: Pen) => {
  rect(LIPS, 46, 97, 36, 4);
  pair(LIPS, 17, 93, 5, 5);
};
const MOUTHS: Record<string, Draw> = {
  Smile: smile,
  Neutral: ({ rect }) => rect(LIPS, 48, 97, 32, 4),
  Grin: ({ rect }) => {
    rect(LIPS, 42, 92, 44, 14);
    rect('#ffffff', 45, 92, 38, 6);
  },
  Smirk: ({ rect }) => {
    rect(LIPS, 48, 98, 28, 4);
    rect(LIPS, 74, 94, 9, 5);
  },
  Sad: ({ rect, pair }) => {
    rect(LIPS, 46, 95, 36, 4);
    pair(LIPS, 17, 98, 5, 5);
  },
  Amazed: ({ rect }) => {
    rect(LIPS, 53, 91, 22, 18);
    rect(TONGUE, 57, 102, 14, 7);
  },
  'Tongue out': (pen) => {
    smile(pen);
    pen.rect(TONGUE, 58, 99, 15, 14);
    pen.rect(LIPS, 65, 99, 1.5, 9);
  },
  Lipstick: ({ rect, pair }) => {
    pair('#c81e3a', 2, 91, 13, 4);
    rect('#c81e3a', 45, 94, 38, 5);
    rect('#c81e3a', 50, 99, 28, 6);
    rect('#6b0f1f', 47, 97, 34, 2);
  }
};
function talk({ rect }: Pen, mouth: string) {
  if (mouth === 'Lipstick') rect('#c81e3a', 46, 89, 36, 21);
  rect(LIPS, 50, 92, 28, 15);
  rect('#ffffff', 53, 92, 22, 4);
  rect(TONGUE, 55, 102, 18, 5);
}

const moustache: Draw = ({ rect, pair }, hair) => {
  rect(hair, 42, 82, 44, 8);
  pair(hair, 20, 85, 8, 6);
};
const BEARDS: Record<string, Draw> = {
  None: () => {},
  Stubble: ({ rect, pair }, hair) => {
    rect(`${hair}48`, 0, 112, SIZE, 16);
    rect(`${hair}48`, 40, 82, 48, 7);
    pair(`${hair}48`, 30, 80, 34, 32);
  },
  Moustache: moustache,
  Goatee: ({ rect }, hair) => {
    rect(hair, 51, 111, 26, 17);
    rect(hair, 57, 108, 14, 4);
  },
  'Full beard': (pen, hair) => {
    pen.rect(hair, 0, 110, SIZE, 18);
    pen.pair(hair, 28, 86, 36, 26);
    pen.pair(hair, 52, 60, 12, 28);
    pen.rect(hair, 36, 81, 56, 9);
  },
  Handlebar: (pen, hair) => {
    moustache(pen, hair);
    pen.pair(hair, 27, 83, 9, 5);
    pen.pair(hair, 34, 75, 5, 10);
  }
};

/** Under everything else */
const DETAILS: Record<string, Draw> = {
  None: () => {},
  Freckles: ({ pair }) => {
    for (const [from, top] of [
      [16, 67],
      [23, 71],
      [30, 66],
      [36, 72],
      [28, 77]
    ])
      pair('#8a4b2aa0', from, top, 3, 3);
  },
  Blush: ({ pair }) => {
    pair('#ef5a6f66', 26, 67, 22, 10);
    pair('#ef5a6f66', 30, 69, 14, 6);
  },
  Scar: ({ rect }) => {
    for (let i = 0; i < 6; i++) rect('#b5505a', 96 - i * 2.5, 24 + i * 9, 4, 10);
  },
  Tears: ({ pair }) => {
    pair('#5db4f0d0', 22, 60, 8, 24);
    pair('#d6efff', 24, 64, 2, 12);
  },
  'Eye bags': ({ pair }) => {
    pair('#3a204060', 17, 62, 18, 3);
    pair('#3a204040', 20, 65, 13, 3);
  }
};

/** By name, for a test to see that each option has its drawing */
export const FACE_PARTS = {
  brows: BROWS,
  eyes: EYES,
  mouth: MOUTHS,
  beard: BEARDS,
  faceDetail: DETAILS
};

/** On a canvas of `FACE_PIXELS`, without the skin */
export function drawFace(
  context: CanvasRenderingContext2D,
  outfit: Outfit,
  colors: OutfitColors,
  { areEyesClosed, isMouthOpen }: Expression
) {
  const pen = penOf(context);
  context.setTransform(FACE_PIXELS / SIZE, 0, 0, FACE_PIXELS / SIZE, 0, 0);
  context.clearRect(0, 0, SIZE, SIZE);
  const hair = css(colors.hair);
  const [eyes, mouth] = [outfitName(outfit, 'eyes'), outfitName(outfit, 'mouth')];
  DETAILS[outfitName(outfit, 'faceDetail')](pen, '');
  BEARDS[outfitName(outfit, 'beard')](pen, hair);
  if (areEyesClosed && eyes !== 'Happy') {
    pen.pair(DARK, 17, 54, 18, 3);
    if (eyes === 'With lashes') pen.pair(DARK, 34, 56, 6, 3);
  } else EYES[eyes](pen, css(outfitColor(outfit, 'eyeColor')!));
  BROWS[outfitName(outfit, 'brows')](pen, hair);
  if (isMouthOpen) talk(pen, mouth);
  else MOUTHS[mouth](pen, '');
}

/** On the head, whose front is at -0.22. Between the glasses and the moustache */
export function noseOf(outfit: Outfit, skin: number): THREE.Mesh[] {
  if (!hasOwnFace(outfit)) return [];
  const [color, under] = [shade(skin, -0.05), shade(skin, -0.12)];
  switch (outfitName(outfit, 'nose')) {
    case 'Small':
      return [box([0.055, 0.05, 0.03], [0, -0.025, -0.235], color)];
    case 'Wide':
      return [
        box([0.06, 0.05, 0.03], [0, 0.005, -0.235], color),
        box([0.125, 0.045, 0.045], [0, -0.035, -0.24], color)
      ];
    case 'Long':
      return [
        box([0.045, 0.06, 0.03], [0, 0.02, -0.235], color),
        box([0.05, 0.05, 0.06], [0, -0.03, -0.25], color),
        box([0.05, 0.012, 0.06], [0, -0.056, -0.25], under)
      ];
    case 'Button':
      return [mesh(new THREE.SphereGeometry(0.03, 10, 8), color, [0, -0.025, -0.232])];
    case 'Clown':
      return [mesh(new THREE.SphereGeometry(0.048, 14, 10), 0xdc2626, [0, -0.02, -0.245])];
    default:
      return [];
  }
}
