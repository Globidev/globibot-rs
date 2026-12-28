// What the clothes of `outfits.ts` look like, on the blocky characters of `character.ts`. Each part
// is relative to what it moves with: the body from the ground, arms and legs from where they turn
import * as THREE from 'three';
import { mesh } from './accessories';
import { box, canvasTexture, mergeBoxes, newCanvas } from './furniture';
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
const GOLD = 0xe3b23c;
const WOOD = 0x8a5a35;
// Of the body, and how far its front is
const [WIDTH, FRONT] = [0.44, 0.12];

/** What isn't made of fabric, each in a mesh of its own */
type Finish = 'gold' | 'leather' | 'light';
const FINISHES: Record<Finish, THREE.MeshStandardMaterialParameters> = {
  // Shines a bit by itself: there's nothing around to reflect
  gold: { roughness: 0.2, metalness: 0.35, emissive: 0xc88a10, emissiveIntensity: 0.6 },
  leather: { roughness: 0.22, metalness: 0.15 },
  light: {}
};
const finished = (finish: Finish, parts: THREE.Mesh[]) => {
  for (const part of parts) part.userData.finish = finish;
  return parts;
};
/** On both sides, `build` gets -1 and 1 */
const sides = (build: (side: number) => THREE.Mesh[]) => [-1, 1].flatMap(build);
const tilted = (part: THREE.Mesh, angle: number) => {
  part.rotation.z = angle;
  return part;
};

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
const thicknessOf = (outfit: Outfit) => {
  const jacket = outfitName(outfit, 'jacket');
  if (jacket === 'No jacket') return isRobe(outfitName(outfit, 'shirt')) ? 0.146 : 0.1275;
  return { 'Puffer jacket': 0.163, Hoodie: 0.138, 'Space suit': 0.172 }[jacket] ?? 0.143;
};
/** It covers their legs too */
const isInSuit = (outfit: Outfit) => outfitName(outfit, 'jacket') === 'Space suit';
/** Folded over the chest, with a belt */
const isRobe = (shirt: string) => ['Kimono', 'Golden kimono', 'Judo gi'].includes(shirt);
/** Of the emojis, which are pinned on the jacket if there's one */
export const pinsAt = (outfit: Outfit) => -thicknessOf(outfit) - 0.005;

const isLeg = (part: BodyPart) => part === 'leftLeg' || part === 'rightLeg';

/** Petals, for a pattern. `z` is how far the front is */
const flower = (x: number, y: number, z: number, color: number, size = 1) => {
  const petal = 0.022 * size;
  const at = [
    [0, petal],
    [petal, 0],
    [0, -petal],
    [-petal, 0]
  ];
  return [
    ...at.map(([dx, dy]) => box([petal, petal, 0.004], [x + dx, y + dy, z], color)),
    box([petal, petal, 0.006], [x, y, z], GOLD)
  ];
};
/** One side over the other, from the shoulders to the belt */
const folds = (color: number, z: number, width = 0.045) => [
  tilted(box([width, 0.4, 0.008], [0.062, 1.15, z], color), -0.42),
  tilted(box([width, 0.4, 0.01], [-0.062, 1.15, z - 0.002], color), 0.42),
  box([0.26, 0.05, 0.05], [0, 1.335, 0.115], color)
];

function robeOn(part: BodyPart, outfit: Outfit, { shirt, skin }: OutfitColors): THREE.Mesh[] {
  const name = outfitName(outfit, 'shirt');
  const hasJacket = outfitName(outfit, 'jacket') !== 'No jacket';
  const isGolden = name === 'Golden kimono';
  const isGi = name === 'Judo gi';
  const cloth = isGi ? WHITE : isGolden ? GOLD : shirt;
  const petals = isGolden ? 0xfff4d0 : 0xf7d3dd;
  const dress = (parts: THREE.Mesh[]) => (isGolden ? finished('gold', parts) : parts);
  const outside = part === 'leftLeg' || part === 'leftArm' ? -1 : 1;

  if (isLeg(part)) {
    // Down to the ankles, unless trousers are worn over it
    const isCovered = outfitName(outfit, 'trousers') === 'Hakama' || isInSuit(outfit);
    if (isGi || isCovered) return [];
    return [
      ...dress([box([0.226, 0.57, 0.256], [outside * 0.002, -0.28, 0], cloth)]),
      box([0.23, 0.03, 0.26], [outside * 0.002, -0.555, 0], isGolden ? WHITE : shade(shirt, 0.2)),
      ...flower(outside * 0.05, -0.47, -0.13, petals, 1.3),
      ...flower(outside * -0.03, -0.36, -0.13, petals),
      ...flower(outside * 0.06, -0.25, -0.13, petals, 0.8),
      ...flower(outside * 0.03, -0.44, 0.13, petals, 1.3)
    ];
  }
  if (part !== 'body') {
    const hand = box([0.136, 0.09, 0.166], [0, -0.542, 0], skin);
    if (hasJacket) return [hand];
    if (isGi)
      return [
        hand,
        box([0.152, 0.4, 0.186], [0, -0.2, 0], cloth),
        box([0.156, 0.025, 0.19], [0, -0.39, 0], shade(WHITE, -0.1))
      ];
    return [
      hand,
      ...dress([
        box([0.148, 0.24, 0.182], [0, -0.12, 0], cloth),
        // Its sleeves hang behind the hand
        box([0.156, 0.26, 0.34], [0, -0.355, 0.07], cloth)
      ]),
      box([0.16, 0.026, 0.344], [0, -0.478, 0.07], isGolden ? WHITE : shade(shirt, 0.2)),
      ...[0.0, 0.15].flatMap((z, i) => {
        const [y, x] = [-0.3 - i * 0.08, outside * 0.0795];
        return [
          box([0.004, 0.06, 0.022], [x, y, z], petals),
          box([0.004, 0.022, 0.06], [x, y, z], petals),
          box([0.006, 0.02, 0.02], [x, y, z], GOLD)
        ];
      })
    ];
  }
  const belt = isGi ? shirt : isGolden ? 0x9c1f2e : shade(shirt, shirt > 0x888888 ? -0.25 : 0.25);
  const skinAtNeck = tilted(box([0.1, 0.1, 0.006], [0, 1.29, -0.122], skin), Math.PI / 4);
  const body = [
    ...dress([box([0.452, 0.64, 0.254], [0, 1.0, 0], cloth)]),
    skinAtNeck,
    ...folds(isGi ? shade(WHITE, -0.06) : isGolden ? WHITE : petals, -0.13)
  ];
  if (isGi)
    return [
      ...body,
      box([0.47, 0.05, 0.27], [0, 0.83, 0], belt),
      box([0.07, 0.06, 0.03], [0, 0.83, -0.14], shade(belt, 0.06)),
      tilted(box([0.035, 0.17, 0.012], [-0.05, 0.74, -0.14], belt), -0.25),
      tilted(box([0.035, 0.17, 0.012], [0.05, 0.74, -0.14], belt), 0.25)
    ];
  return [
    ...body,
    // The obi, its cord, and its knot in the back
    box([0.468, 0.17, 0.272], [0, 0.88, 0], belt),
    box([0.474, 0.022, 0.278], [0, 0.88, 0], isGolden ? WHITE : GOLD),
    ...(hasJacket
      ? []
      : [
          box([0.3, 0.2, 0.07], [0, 0.91, 0.17], belt),
          box([0.09, 0.22, 0.085], [0, 0.91, 0.17], shade(belt, 0.08)),
          ...flower(0.13, 1.02, -0.13, petals),
          ...flower(-0.16, 1.2, -0.13, petals, 0.8),
          ...flower(-0.1, 1.13, 0.13, petals, 1.6),
          ...flower(0.11, 1.23, 0.13, petals, 1.2)
        ])
  ];
}

function shirtOn(part: BodyPart, outfit: Outfit, colors: OutfitColors): THREE.Mesh[] {
  const { shirt, skin } = colors;
  const name = outfitName(outfit, 'shirt');
  if (isRobe(name)) return robeOn(part, outfit, colors);
  if (isLeg(part)) return [];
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

/** The last of them come from the mall */
function premiumJacketOn(part: BodyPart, name: string, { jacket }: OutfitColors): THREE.Mesh[] {
  const dark = shade(jacket, -0.07);
  if (name === 'Space suit') {
    const outside = part === 'leftLeg' ? -1 : 1;
    const joint = shade(WHITE, -0.22);
    if (isLeg(part))
      return [
        box([0.216, 0.52, 0.25], [outside * 0.003, -0.25, 0], WHITE),
        box([0.222, 0.03, 0.256], [outside * 0.003, -0.3, 0], joint),
        box([0.224, 0.04, 0.258], [outside * 0.003, -0.13, 0], jacket)
      ];
    if (part !== 'body')
      return [
        box([0.18, 0.47, 0.212], [0, -0.225, 0], WHITE),
        box([0.186, 0.04, 0.218], [0, -0.12, 0], jacket),
        box([0.186, 0.022, 0.218], [0, -0.26, 0], joint),
        // Gloves
        ...finished('leather', [box([0.186, 0.035, 0.218], [0, -0.455, 0], SILVER)]),
        box([0.15, 0.13, 0.18], [0, -0.53, 0], shade(jacket, 0.05))
      ];
    const ring = mesh(
      new THREE.TorusGeometry(0.225, 0.03, 8, 28).rotateX(Math.PI / 2),
      SILVER,
      [0, 1.345, 0]
    );
    return [
      box([0.49, 0.64, 0.33], [0, 1.0, 0], WHITE),
      box([0.496, 0.045, 0.336], [0, 0.72, 0], jacket),
      ...finished('leather', [ring]),
      // What keeps them alive
      box([0.36, 0.5, 0.13], [0, 1.05, 0.225], shade(WHITE, -0.05)),
      box([0.28, 0.05, 0.02], [0, 1.2, 0.295], jacket),
      box([0.24, 0.13, 0.03], [0, 0.85, -0.176], SILVER),
      ...finished('light', [
        box([0.03, 0.03, 0.012], [-0.07, 0.87, -0.194], 0xef4444),
        box([0.03, 0.03, 0.012], [-0.02, 0.87, -0.194], 0x22c55e),
        box([0.06, 0.045, 0.012], [0.055, 0.86, -0.194], 0x38bdf8)
      ]),
      ...sides((side) => [box([0.05, 0.03, 0.34], [side * 0.17, 1.318, 0], joint)])
    ];
  }
  if (isLeg(part)) return [];
  if (part !== 'body') {
    if (name === 'Happi coat')
      return [
        // Wide, and short enough to work
        box([0.17, 0.34, 0.24], [0, -0.17, 0.015], jacket),
        box([0.176, 0.045, 0.246], [0, -0.32, 0.015], WHITE)
      ];
    if (name === 'Sukajan') {
      const outside = part === 'leftArm' ? -1 : 1;
      return [
        ...finished('leather', [box([0.156, 0.47, 0.19], [0, -0.235, 0], WHITE)]),
        ...[-0.03, 0.03].map((z) =>
          box([0.006, 0.47, 0.018], [outside * 0.08, -0.235, z], z < 0 ? jacket : GOLD)
        ),
        box([0.162, 0.05, 0.196], [0, -0.475, 0], jacket),
        box([0.166, 0.012, 0.2], [0, -0.475, 0], GOLD)
      ];
    }
    return [
      box([0.15, 0.48, 0.182], [0, -0.24, 0], jacket),
      box([0.146, 0.035, 0.178], [0, -0.488, 0], WHITE),
      box([0.012, 0.018, 0.018], [part === 'leftArm' ? -0.075 : 0.075, -0.488, 0], GOLD)
    ];
  }

  const isHappi = name === 'Happi coat';
  const isTuxedo = name === 'Tuxedo';
  const [height, middle] = isHappi || isTuxedo ? [0.68, 0.98] : [0.56, 1.04];
  const panels = [
    box([0.47, height, 0.02], [0, middle, 0.132], jacket),
    ...sides((side) => [
      box([0.018, height, 0.28], [side * 0.232, middle, 0], jacket),
      box([0.11, 0.02, 0.28], [side * 0.186, 1.33, 0], jacket)
    ])
  ];
  if (isHappi)
    return [
      ...panels,
      ...sides((side) => [
        box([0.125, height, 0.02], [side * 0.176, middle, -0.13], jacket),
        box([0.05, height, 0.014], [side * 0.112, middle, -0.139], DARK),
        // Letters nobody can read from there
        ...[1.2, 1.12, 1.04, 0.96].map((y, i) =>
          box([0.024, i % 2 ? 0.03 : 0.045, 0.004], [side * 0.112, y, -0.147], WHITE)
        ),
        // Waves
        ...[0, 1, 2].map((i) =>
          box(
            [0.05, 0.03, 0.006],
            [side * (0.13 + i * 0.045), 0.68 + (i % 2) * 0.03, -0.142],
            WHITE
          )
        )
      ]),
      box([0.3, 0.05, 0.05], [0, 1.335, 0.125], DARK),
      box([0.474, 0.03, 0.006], [0, 0.69, 0.143], WHITE)
    ];
  if (isTuxedo)
    return [
      ...panels,
      box([0.24, 0.5, 0.012], [0, 1.09, -0.124], WHITE),
      ...[1.17, 1.08, 0.99].map((y) => box([0.014, 0.014, 0.008], [0, y, -0.132], DARK)),
      ...sides((side) => [
        box([0.125, height, 0.02], [side * 0.17, middle, -0.13], jacket),
        // Closed at the waist
        tilted(box([0.13, 0.26, 0.016], [side * 0.065, 0.78, -0.134], jacket), side * 0.12),
        ...finished('leather', [
          tilted(box([0.055, 0.36, 0.012], [side * 0.098, 1.14, -0.145], DARK), side * 0.2)
        ]),
        ...finished('leather', [
          tilted(box([0.06, 0.055, 0.02], [side * 0.036, 1.305, -0.135], DARK), side * 0.18)
        ])
      ]),
      box([0.028, 0.036, 0.024], [0, 1.305, -0.138], shade(DARK, 0.1)),
      box([0.022, 0.022, 0.01], [0, 0.86, -0.146], shade(DARK, 0.1)),
      box([0.065, 0.03, 0.008], [-0.185, 1.12, -0.143], WHITE),
      box([0.3, 0.05, 0.05], [0, 1.335, 0.125], DARK)
    ];
  return [
    ...finished('leather', panels),
    ...finished(
      'leather',
      sides((side) => [box([0.125, height, 0.02], [side * 0.176, middle, -0.13], jacket)])
    ),
    ...sides((side) => [
      box([0.012, height, 0.026], [side * 0.112, middle, -0.13], GOLD),
      ...flower(side * 0.175, 1.15, -0.143, side < 0 ? 0xf7a8c0 : 0xfff1c9, 1.5),
      ...flower(side * 0.19, 1.05, -0.143, 0xf7a8c0, 0.9)
    ]),
    box([0.476, 0.055, 0.288], [0, 0.745, 0.004], dark),
    box([0.48, 0.012, 0.292], [0, 0.745, 0.004], GOLD),
    box([0.3, 0.05, 0.05], [0, 1.335, 0.125], dark)
  ];
}

const PREMIUM_JACKETS = ['Happi coat', 'Sukajan', 'Tuxedo', 'Space suit'];

function jacketOn(part: BodyPart, outfit: Outfit, colors: OutfitColors): THREE.Mesh[] {
  const name = outfitName(outfit, 'jacket');
  if (PREMIUM_JACKETS.includes(name)) return premiumJacketOn(part, name, colors);
  const { jacket } = colors;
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

function trousersOn(
  part: BodyPart,
  outfit: Outfit,
  { trousers, skin }: OutfitColors
): THREE.Mesh[] {
  if (part === 'body' && outfitName(outfit, 'trousers') === 'Hakama')
    return [
      box([0.476, 0.11, 0.28], [0, 0.74, 0], trousers),
      box([0.48, 0.03, 0.284], [0, 0.775, 0], shade(trousers, 0.12)),
      box([0.09, 0.035, 0.02], [0, 0.775, -0.146], shade(trousers, 0.18)),
      box([0.24, 0.12, 0.02], [0, 0.83, 0.143], trousers)
    ];
  if (part === 'body') return [box([0.446, 0.05, 0.246], [0, 0.7, 0], shade(trousers, -0.05))];
  if (!isLeg(part) || isInSuit(outfit)) return [];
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
    case 'Hakama':
      // Wider towards the ground, with its folds
      return [
        box([0.234, 0.3, 0.27], [outside * 0.004, -0.13, 0], trousers),
        box([0.25, 0.32, 0.32], [outside * 0.012, -0.43, 0], trousers),
        ...[-0.075, -0.025, 0.025, 0.075].flatMap((x) => [
          box([0.008, 0.3, 0.006], [x, -0.13, -0.136], shade(trousers, -0.08)),
          box([0.008, 0.32, 0.006], [x * 1.15, -0.43, -0.161], shade(trousers, -0.08))
        ])
      ];
    case 'Leather trousers':
      return [
        ...finished('leather', [box([0.2, 0.6, 0.22], [outside * 0.001, -0.31, 0], trousers)]),
        ...[-0.29, -0.33, -0.37].map((y) =>
          box([0.13, 0.008, 0.006], [0, y, -0.112], shade(trousers, 0.14))
        ),
        box([0.006, 0.5, 0.012], [outside * 0.102, -0.28, 0], SILVER)
      ];
    default:
      return [];
  }
}

/** Laces included. The sole can be apart */
const sneaker = (upper: number, laces: number) => [
  box([0.204, 0.09, 0.3], [0, -0.605, -0.04], upper),
  ...[-0.09, -0.13].map((z) => box([0.1, 0.008, 0.016], [0, -0.558, z], laces))
];
const SOLE = [0.212, 0.035, 0.316] as [number, number, number];

function shoesOn(part: BodyPart, outfit: Outfit, { shoes, skin }: OutfitColors): THREE.Mesh[] {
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
    case 'Geta':
      return [
        // A sock with its big toe apart
        box([0.198, 0.09, 0.222], [0, -0.575, 0], WHITE),
        ...[-0.035, 0.055].map((x, i) =>
          box([i ? 0.05 : 0.11, 0.05, 0.13], [part === 'leftLeg' ? -x : x, -0.6, -0.15], WHITE)
        ),
        box([0.21, 0.022, 0.36], [0, -0.632, -0.045], WOOD),
        // The leg goes on behind its teeth
        box([0.194, 0.045, 0.214], [0, -0.664, 0], DARK),
        ...[-0.125, 0.065].map((z) => box([0.21, 0.042, 0.04], [0, -0.661, z], shade(WOOD, -0.06))),
        ...sides((side) => {
          const strap = box([0.022, 0.018, 0.15], [side * 0.05, -0.57, -0.13], shoes);
          strap.rotation.y = side * 0.5;
          return [strap];
        })
      ];
    case 'Light-up sneakers':
      return [
        ...sneaker(shoes, WHITE),
        ...finished('light', [
          box(SOLE, [0, -0.663, -0.04], 0x22d3ee),
          box([0.216, 0.014, 0.32], [0, -0.652, -0.04], 0xe879f9),
          box([0.21, 0.03, 0.012], [0, -0.6, 0.112], 0xe879f9)
        ])
      ];
    case 'Golden sneakers':
      return [
        ...finished('gold', sneaker(GOLD, WHITE)),
        box(SOLE, [0, -0.663, -0.04], WHITE),
        ...finished('gold', [box([0.216, 0.01, 0.32], [0, -0.655, -0.04], GOLD)])
      ];
    default:
      return [...sneaker(shoes, WHITE), box(SOLE, [0, -0.663, -0.04], WHITE)];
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

/** Sewn on the back of some jackets. Drawn once, for everyone */
const emblems = new Map<string, THREE.Texture>();
function emblemOf(jacket: string): THREE.Texture {
  const known = emblems.get(jacket);
  if (known) return known;
  const { canvas, context } = newCanvas(256, 256);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const emojis = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  if (jacket === 'Happi coat') {
    context.beginPath();
    context.arc(128, 128, 118, 0, 2 * Math.PI);
    context.fillStyle = '#f5f2ea';
    context.fill();
    // A festival
    context.fillStyle = '#c3272b';
    context.font = 'bold 160px "Hiragino Mincho ProN", "Yu Mincho", serif';
    context.fillText('祭', 128, 136);
  } else {
    context.lineJoin = 'round';
    context.font = 'bold 40px Georgia, serif';
    context.lineWidth = 8;
    for (const [text, y] of [
      ['MOVIE', 26],
      ['HOUSE', 232]
    ] as const) {
      context.strokeStyle = '#3b1420';
      context.strokeText(text, 128, y);
      context.fillStyle = '#f2c14e';
      context.fillText(text, 128, y);
    }
    context.font = `150px ${emojis}`;
    context.fillText('🐅', 128, 134);
    context.font = `44px ${emojis}`;
    for (const [x, y] of [
      [32, 66],
      [226, 62],
      [30, 196],
      [224, 200]
    ])
      context.fillText('🌸', x, y);
  }
  const texture = canvasTexture(canvas);
  emblems.set(jacket, texture);
  return texture;
}
/** Null under a picture, which goes there too */
function buildEmblem(outfit: Outfit): THREE.Mesh | null {
  const jacket = outfitName(outfit, 'jacket');
  const isCovered = outfit.picture !== null && outfitName(outfit, 'print') === 'On the back';
  if (isCovered || !['Happi coat', 'Sukajan'].includes(jacket)) return null;
  const size = jacket === 'Sukajan' ? 0.42 : 0.3;
  const emblem = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ map: emblemOf(jacket), roughness: 0.5, alphaTest: 0.5 })
  );
  emblem.position.set(0, 1.06, 0.1435);
  return emblem;
}

/** Fabric in one mesh, and one for each finish */
function sew(boxes: THREE.Mesh[]): THREE.Mesh[] {
  const fabric = boxes.filter(({ userData }) => !userData.finish);
  const others = (Object.keys(FINISHES) as Finish[]).flatMap((finish) => {
    const parts = boxes.filter(({ userData }) => userData.finish === finish);
    if (parts.length === 0) return [];
    if (finish !== 'light') {
      const sewn = mergeBoxes(parts);
      sewn.material.setValues(FINISHES[finish]);
      return [sewn];
    }
    // Each of its own color
    for (const { material } of parts as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >[])
      material.emissive.copy(material.color);
    return parts;
  });
  return [...(fabric.length > 0 ? [mergeBoxes(madeOf('fabric', fabric))] : []), ...others];
}

/** For each part of the body, as few meshes as there can be */
export function buildClothes(outfit: Outfit, colors: OutfitColors) {
  const parts: BodyPart[] = ['body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
  const dressed = parts.flatMap((part) => {
    const boxes = [shirtOn, jacketOn, trousersOn, shoesOn].flatMap((on) =>
      on(part, outfit, colors)
    );
    const emblem = part === 'body' ? buildEmblem(outfit) : null;
    return [...sew(boxes), ...(emblem ? [emblem] : [])].map((clothes) => ({ part, clothes }));
  });
  return [...dressed, { part: 'head' as const, clothes: buildHair(colors.hair) }];
}

/** What sticks out there: a knot, or air to breathe */
const backOf = (outfit: Outfit) => {
  const jacket = outfitName(outfit, 'jacket');
  if (jacket === 'Space suit') return 0.12;
  const shirt = outfitName(outfit, 'shirt');
  return jacket === 'No jacket' && isRobe(shirt) && shirt !== 'Judo gi' ? 0.07 : 0;
};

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
  const jacket = outfitName(outfit, 'jacket');
  const isOpen = !['No jacket', 'Hoodie', 'Puffer jacket', 'Space suit'].includes(jacket);
  const inFront =
    isRobe(outfitName(outfit, 'shirt')) || jacket === 'Tuxedo' ? 0.146 : FRONT + 0.0075;
  const away =
    isOpen && !isBehind ? inFront : thicknessOf(outfit) + (isBehind ? backOf(outfit) : 0);
  print.position.set(0, isAllOver ? 1.0 : isBehind ? 1.02 : 1.1, isBehind ? away : -away);
  if (!isBehind) print.rotation.y = Math.PI;
  return print;
}
