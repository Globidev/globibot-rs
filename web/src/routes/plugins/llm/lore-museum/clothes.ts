// What the clothes of `outfits.ts` look like, on the blocky characters of `character.ts`. Each part
// is relative to what it moves with: the body from the ground, arms and legs from where they turn
import * as THREE from 'three';
import { mesh } from './accessories';
import { box, mergeBoxes } from './furniture';
import { outfitColor, outfitName, type Outfit } from './outfits';
import { fitIn } from './starboard';
import { madeOf } from './surfaces';

export type BodyPart = 'body' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
/** Of the body itself, under the clothes */
export type OutfitColors = {
  skin: number;
  hair: number;
  shirt: number;
  jacket: number;
  trousers: number;
  shoes: number;
};
/** `texture` is the whole picture */
export type Print = { texture: THREE.Texture; width: number; height: number };

const WHITE = 0xeeeeea;
const DARK = 0x1a1a1e;
const SILVER = 0xc3c8d0;
// Of the body, and how far its front is
const [WIDTH, FRONT] = [0.44, 0.12];

const shade = (color: number, lightness: number) =>
  new THREE.Color(color).offsetHSL(0, 0, lightness).getHex();

/** `own` are the ones they have without choosing any */
export const colorsIn = (outfit: Outfit, own: OutfitColors): OutfitColors => ({
  skin: outfitColor(outfit, 'skin') ?? own.skin,
  hair: outfitColor(outfit, 'hair') ?? own.hair,
  shirt: outfitColor(outfit, 'shirtColor') ?? own.shirt,
  jacket: outfitColor(outfit, 'jacketColor') ?? own.jacket,
  trousers: outfitColor(outfit, 'trousersColor') ?? own.trousers,
  shoes: outfitColor(outfit, 'shoesColor') ?? own.shoes
});

/** What's bare: the rest of it has the color of the clothes */
export const hasBareArms = (outfit: Outfit) =>
  ['T-shirt', 'Tank top', 'Polo shirt'].includes(outfitName(outfit, 'shirt'));
export const hasBareLegs = (outfit: Outfit) =>
  ['Shorts', 'Skirt'].includes(outfitName(outfit, 'trousers'));

/** How far from the middle their front and their back are, for what's on it */
const thicknessOf = (outfit: Outfit) =>
  ({ 'No jacket': 0.1275, 'Puffer jacket': 0.163, Hoodie: 0.138 })[outfitName(outfit, 'jacket')] ??
  0.143;
/** Of the emojis, which are pinned on the jacket if there's one */
export const pinsAt = (outfit: Outfit) => -thicknessOf(outfit) - 0.005;

const isLeg = (part: BodyPart) => part === 'leftLeg' || part === 'rightLeg';

function shirtOn(part: BodyPart, outfit: Outfit, { shirt, skin }: OutfitColors) {
  if (isLeg(part)) return [];
  const name = outfitName(outfit, 'shirt');
  if (part === 'body') {
    if (name === 'Tank top') return [box([0.2, 0.09, 0.246], [0, 1.277, 0], skin)];
    if (name === 'Striped shirt') return [0.78, 0.94, 1.1, 1.26].map((y) => stripe(y));
    if (name === 'Polo shirt')
      return [
        box([0.28, 0.06, 0.262], [0, 1.31, 0], WHITE),
        box([0.05, 0.16, 0.006], [0, 1.2, -0.122], WHITE)
      ];
    if (name === 'Shirt and tie')
      return [
        box([0.28, 0.06, 0.262], [0, 1.31, 0], shade(shirt, 0.12)),
        box([0.07, 0.06, 0.02], [0, 1.27, -0.126], 0x8f1f2d),
        box([0.06, 0.34, 0.008], [0, 1.08, -0.122], 0x8f1f2d)
      ];
    return [];
  }
  const sleeve = box([0.146, 0.22, 0.176], [0, -0.105, 0], shirt);
  const hand = box([0.136, 0.09, 0.166], [0, -0.542, 0], skin);
  if (name === 'T-shirt') return [sleeve];
  if (name === 'Polo shirt') return [sleeve, box([0.15, 0.025, 0.18], [0, -0.215, 0], WHITE)];
  if (name === 'Tank top') return [];
  if (name === 'Striped shirt')
    return [
      hand,
      ...[-0.06, -0.22, -0.38].map((y) => box([0.134, 0.055, 0.164], [0, y, 0], WHITE))
    ];
  return [hand];
}
const stripe = (y: number) => box([WIDTH + 0.004, 0.055, 0.244], [0, y, 0], WHITE);

function jacketOn(part: BodyPart, outfit: Outfit, { jacket }: OutfitColors) {
  const name = outfitName(outfit, 'jacket');
  if (name === 'No jacket' || isLeg(part)) return [];
  const [dark, light] = [shade(jacket, -0.07), shade(jacket, 0.1)];
  if (part !== 'body') {
    if (name === 'Vest') return [];
    if (name === 'Puffer jacket')
      return [-0.07, -0.21, -0.35, -0.47].map((y, i) =>
        box([0.18, 0.125, 0.21], [0, y, 0], i % 2 ? dark : jacket)
      );
    const sleeve = name === 'Varsity jacket' ? WHITE : jacket;
    return [
      box([0.15, 0.49, 0.182], [0, -0.245, 0], sleeve),
      box([0.156, 0.045, 0.188], [0, -0.475, 0], name === 'Varsity jacket' ? jacket : dark)
    ];
  }
  if (name === 'Hoodie')
    return [
      box([0.47, 0.6, 0.272], [0, 1.02, 0], jacket),
      box([0.476, 0.05, 0.278], [0, 0.735, 0], dark),
      // The hood, down
      box([0.38, 0.13, 0.14], [0, 1.3, 0.17], jacket),
      box([0.28, 0.06, 0.29], [0, 1.325, 0], dark),
      box([0.28, 0.14, 0.012], [0, 0.85, -0.138], dark),
      ...[-0.06, 0.06].map((x) => box([0.012, 0.14, 0.01], [x, 1.22, -0.14], WHITE))
    ];
  if (name === 'Puffer jacket')
    return [
      box([0.48, 0.58, 0.3], [0, 1.0, 0], dark),
      ...[0.78, 0.93, 1.08, 1.23].map((y, i) =>
        box([0.5, 0.138, 0.32], [0, y, 0], i % 2 ? dark : jacket)
      ),
      box([0.3, 0.09, 0.3], [0, 1.32, 0], jacket),
      box([0.014, 0.6, 0.006], [0, 1, -0.162], SILVER)
    ];

  // Open in the front
  const isLong = name === 'Blazer';
  const [height, middle] = isLong ? [0.68, 0.98] : [0.58, 1.03];
  const collar = name === 'Vest' ? jacket : isLong ? light : dark;
  return [
    box([0.47, height, 0.02], [0, middle, 0.132], jacket),
    ...[-1, 1].flatMap((side) => [
      box([0.018, height, 0.28], [side * 0.232, middle, 0], jacket),
      box([0.125, height, 0.02], [side * 0.176, middle, -0.13], jacket),
      box([0.11, 0.02, 0.28], [side * 0.186, 1.33, 0], jacket),
      // Lapels, or the edge of the zip
      isLong
        ? box([0.045, 0.3, 0.012], [side * 0.125, 1.17, -0.142], collar)
        : box([0.014, height, 0.026], [side * 0.112, middle, -0.13], collar),
      ...(name === 'Vest' ? [box([0.09, 0.08, 0.01], [side * 0.18, 1.14, -0.142], light)] : [])
    ]),
    ...(isLong
      ? [box([0.07, 0.035, 0.008], [-0.18, 1.12, -0.143], WHITE)]
      : [
          box([0.474, 0.05, 0.286], [0, 0.745, 0.004], name === 'Vest' ? jacket : dark),
          box([0.3, 0.05, 0.05], [0, 1.335, 0.125], collar)
        ])
  ];
}

function trousersOn(part: BodyPart, outfit: Outfit, { trousers, skin }: OutfitColors) {
  if (part === 'body') return [box([0.446, 0.05, 0.246], [0, 0.7, 0], shade(trousers, -0.05))];
  if (!isLeg(part)) return [];
  const outside = part === 'leftLeg' ? -1 : 1;
  switch (outfitName(outfit, 'trousers')) {
    case 'Shorts':
      return [box([0.212, 0.32, 0.232], [outside * 0.004, -0.15, 0], trousers)];
    case 'Skirt':
      // Both halves meet in the middle
      return [
        box([0.232, 0.17, 0.26], [0, -0.07, 0], trousers),
        box([0.246, 0.17, 0.3], [outside * 0.007, -0.22, 0], trousers),
        box([0.25, 0.02, 0.304], [outside * 0.007, -0.295, 0], shade(trousers, 0.12))
      ];
    case 'Track pants':
      return [-0.03, 0.03].map((z) =>
        box([0.006, 0.66, 0.022], [outside * 0.097, -0.33, z], WHITE)
      );
    case 'Cargo pants':
      return [
        box([0.03, 0.15, 0.15], [outside * 0.105, -0.33, 0], shade(trousers, -0.04)),
        box([0.036, 0.04, 0.156], [outside * 0.106, -0.265, 0], shade(trousers, 0.06))
      ];
    case 'Ripped jeans':
      return [
        box([0.12, 0.045, 0.006], [0.01, -0.33, -0.106], skin),
        box([0.09, 0.025, 0.006], [-0.02, -0.4, -0.106], skin),
        ...(outside < 0 ? [box([0.08, 0.03, 0.006], [0.01, -0.17, -0.106], skin)] : [])
      ];
    default:
      return [];
  }
}

function shoesOn(part: BodyPart, outfit: Outfit, { shoes, skin }: OutfitColors) {
  if (!isLeg(part)) return [];
  const foot = box([0.18, 0.06, 0.29], [0, -0.64, -0.035], skin);
  switch (outfitName(outfit, 'shoes')) {
    case 'Boots':
      return [
        box([0.212, 0.27, 0.232], [0, -0.51, 0], shoes),
        box([0.212, 0.1, 0.13], [0, -0.6, -0.125], shoes),
        box([0.22, 0.035, 0.32], [0, -0.663, -0.04], DARK),
        box([0.22, 0.03, 0.24], [0, -0.385, 0], shade(shoes, 0.07))
      ];
    case 'Sandals':
      return [
        foot,
        box([0.21, 0.03, 0.32], [0, -0.665, -0.04], shoes),
        box([0.2, 0.03, 0.045], [0, -0.61, -0.12], shoes),
        box([0.212, 0.035, 0.232], [0, -0.57, 0], shoes)
      ];
    case 'Smart shoes':
      return [
        box([0.2, 0.075, 0.222], [0, -0.625, 0], shoes),
        box([0.17, 0.055, 0.16], [0, -0.637, -0.15], shoes),
        box([0.205, 0.018, 0.34], [0, -0.671, -0.06], DARK)
      ];
    case 'Bunny slippers':
      return [
        box([0.214, 0.11, 0.33], [0, -0.62, -0.05], shoes),
        ...[-0.05, 0.05].flatMap((x) => [
          box([0.04, 0.14, 0.03], [x, -0.51, -0.1], shoes),
          box([0.02, 0.1, 0.006], [x, -0.51, -0.117], 0xf9a8d4),
          box([0.022, 0.022, 0.006], [x, -0.6, -0.217], DARK)
        ]),
        mesh(new THREE.SphereGeometry(0.018, 6, 5), 0xf9a8d4, [0, -0.63, -0.217])
      ];
    case 'Barefoot':
      return [box([0.194, 0.09, 0.214], [0, -0.63, 0], skin), foot];
    default:
      return [
        box([0.204, 0.09, 0.3], [0, -0.605, -0.04], shoes),
        box([0.212, 0.035, 0.316], [0, -0.663, -0.04], WHITE),
        ...[-0.09, -0.13].map((z) => box([0.1, 0.008, 0.016], [0, -0.558, z], WHITE))
      ];
  }
}

/** Short, on the top and the back of the head. Thin enough for hats to go over it */
const buildHair = (hair: number) =>
  mergeBoxes(
    madeOf('fabric', [
      box([0.447, 0.1, 0.4435], [0, 0.1735, 0.0018], hair),
      box([0.447, 0.2, 0.2], [0, 0.1235, 0.1235], hair),
      box([0.447, 0.34, 0.1], [0, 0.0535, 0.1735], hair)
    ])
  );

/** One mesh for each part of the body */
export function buildClothes(outfit: Outfit, colors: OutfitColors) {
  const parts: BodyPart[] = ['body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
  const dressed = parts.flatMap((part) => {
    const boxes = [shirtOn, jacketOn, trousersOn, shoesOn].flatMap((on) =>
      on(part, outfit, colors)
    );
    return boxes.length > 0 ? [{ part, clothes: mergeBoxes(madeOf('fabric', boxes)) }] : [];
  });
  return [...dressed, { part: 'head' as const, clothes: buildHair(colors.hair) }];
}

/** On the body. The front is towards -z */
export function buildPrint(outfit: Outfit, { texture, width, height }: Print): THREE.Mesh {
  const place = outfitName(outfit, 'print');
  const isAllOver = place === 'All over the front';
  const isBehind = place === 'On the back';
  const size = isAllOver
    ? { width: WIDTH, height: 0.6 }
    : fitIn({ width, height }, isBehind ? 0.4 : 0.32, isBehind ? 0.44 : 0.32);
  const geometry = new THREE.PlaneGeometry(size.width, size.height);
  if (isAllOver) {
    // The middle of it, without stretching it
    const scale = Math.max(size.width / width, size.height / height);
    const [x, y] = [size.width / (width * scale), size.height / (height * scale)];
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * x, 0.5 + (uv.getY(i) - 0.5) * y);
  }
  const print = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8, alphaTest: 0.5 })
  );
  // On the shirt under an open jacket, but on the back of any
  const isOpen = !['No jacket', 'Hoodie', 'Puffer jacket'].includes(outfitName(outfit, 'jacket'));
  const away = isOpen && !isBehind ? FRONT + 0.0075 : thicknessOf(outfit);
  print.position.set(0, isAllOver ? 1.0 : isBehind ? 1.02 : 1.1, isBehind ? away : -away);
  if (!isBehind) print.rotation.y = Math.PI;
  return print;
}
