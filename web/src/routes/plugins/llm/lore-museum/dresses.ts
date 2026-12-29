// Dresses and skirts of `outfits.ts`. What's below the hips is one piece, in the part `skirt`: it
// starts at y = 0 and goes down, 0.68 is the floor. Its hem has to be deep enough for the steps of
// who wears it, see `SKIRT_STEPS` in `character.ts`
import * as THREE from 'three';
import { box } from './furniture';
import {
  DARK,
  darker,
  finished,
  flare,
  flower,
  GOLD,
  hand,
  mixed,
  shade,
  sides,
  strip,
  tilted,
  WHITE,
  type BodyPart,
  type OutfitColors
} from './tailoring';

/** What color the body is under a dress */
type Under = 'skin' | 'dress' | 'shirt' | 'dark';
export const DRESSES: Record<string, { chest: Under; arms: Under; hasTrousers?: boolean }> = {
  'Summer dress': { chest: 'skin', arms: 'skin' },
  'Cocktail dress': { chest: 'dress', arms: 'skin' },
  'Cottage dress': { chest: 'dress', arms: 'skin' },
  Pinafore: { chest: 'shirt', arms: 'shirt' },
  Jumpsuit: { chest: 'dress', arms: 'skin', hasTrousers: true },
  'Evening gown': { chest: 'skin', arms: 'skin' },
  'Gothic dress': { chest: 'dark', arms: 'dark' }
};
/** In one piece, unlike the halves of the plain one */
export const SKIRTS = ['Pleated skirt', 'Maxi skirt', 'Tulle skirt'];

const HIPS: [number, number] = [0.458, 0.258];
const BLACK_LACE = 0x1b1720;

/** Lines down the front, the back and the sides of a flared skirt */
function pleats(hem: [number, number], to: number, count: number, color: number): THREE.Mesh[] {
  const [top, bottom] = [HIPS, hem].map(([width, depth]) => [width / 2, depth / 2 + 0.001]);
  const shares = Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * 2 - 1);
  return sides((side) => [
    ...shares.map((share) =>
      strip(
        [share * top[0], 0, side * top[1]],
        [share * bottom[0], to, side * bottom[1]],
        0.012,
        0.008,
        color
      )
    ),
    ...[-0.5, 0, 0.5].map((share) =>
      strip(
        [side * top[0], 0, share * top[1]],
        [side * bottom[0], to, share * bottom[1]],
        0.008,
        0.012,
        color
      )
    )
  ]);
}
/** Under the edge of a flared skirt */
const hem = ([width, depth]: [number, number], y: number, color: number, height = 0.022) =>
  box([width + 0.008, height, depth + 0.008], [0, y, 0], color);
/** Around the hips, on the body */
const waist = (color: number, y = 0.76, height = 0.17) =>
  box([0.456, height, 0.256], [0, y, 0], color);
/** Pointing down from the neck */
const neckline = (skin: number, depth = 0.15) =>
  flare([0.17, 0.008], [0.02, 0.008], 1.32, 1.32 - depth, skin, [0, -0.127]);

/** On the body and the arms, then below the hips */
export function dressOn(name: string, part: BodyPart, { dress, skin }: OutfitColors): THREE.Mesh[] {
  const isArm = part === 'leftArm' || part === 'rightArm';
  const [dark, light] = [darker(dress), shade(dress, 0.12)];
  switch (name) {
    case 'Summer dress': {
      const petals = mixed(dress, 0xffffff, 0.75);
      if (part === 'body')
        return [
          box([0.452, 0.38, 0.254], [0, 0.98, 0], dress),
          waist(dress),
          box([0.462, 0.035, 0.264], [0, 0.835, 0], light),
          // Gathered at the top, and its straps
          box([0.458, 0.02, 0.26], [0, 1.165, 0], light),
          ...sides((side) => [box([0.045, 0.165, 0.25], [side * 0.14, 1.245, 0], dress)]),
          ...flower(-0.12, 1.07, -0.13, petals),
          ...flower(0.07, 0.98, -0.13, petals, 1.2),
          ...flower(0.15, 1.1, -0.13, petals, 0.8),
          ...flower(-0.08, 0.9, -0.13, petals, 0.8),
          ...flower(0.1, 1.05, 0.13, petals, 1.2),
          ...flower(-0.11, 0.94, 0.13, petals)
        ];
      if (part === 'skirt')
        return [
          flare(HIPS, [0.62, 0.48], 0.02, -0.34, dress),
          hem([0.62, 0.48], -0.335, light),
          ...sides((side) =>
            [
              [-0.17, -0.09, 1],
              [0.06, -0.13, 1.3],
              [-0.06, -0.23, 1.2],
              [0.2, -0.25, 1],
              [-0.22, -0.28, 1.3]
            ].flatMap(([x, y, size]) =>
              // As far as the skirt is there
              flower(side * x, y, side * (0.136 - 0.308 * (y - 0.02)), petals, size)
            )
          )
        ];
      return [];
    }
    case 'Cocktail dress':
      if (part === 'body')
        return [
          box([0.26, 0.09, 0.248], [0, 1.278, 0], skin),
          waist(dress, 0.75, 0.15),
          ...finished('satin', [
            box([0.464, 0.05, 0.264], [0, 0.85, 0], dark),
            tilted(box([0.1, 0.05, 0.02], [0.12, 0.865, -0.138], dark), 0.4),
            tilted(box([0.1, 0.05, 0.02], [0.2, 0.865, -0.138], dark), -0.4)
          ])
        ];
      if (part === 'skirt') return [flare(HIPS, [0.5, 0.41], 0.02, -0.29, dress)];
      return [];
    case 'Cottage dress': {
      const LINEN = 0xf3ead8;
      if (part === 'body')
        return [
          box([0.24, 0.09, 0.248], [0, 1.278, 0], skin),
          box([0.27, 0.02, 0.262], [0, 1.232, 0], LINEN),
          waist(dress),
          // The apron, tied in the back
          box([0.24, 0.3, 0.01], [0, 1.0, -0.126], LINEN),
          box([0.464, 0.04, 0.264], [0, 0.83, 0], LINEN),
          ...sides((side) => [
            tilted(box([0.12, 0.07, 0.02], [side * 0.065, 0.845, 0.142], LINEN), side * 0.35),
            tilted(box([0.035, 0.2, 0.012], [side * 0.04, 0.73, 0.14], LINEN), side * 0.2)
          ]),
          ...[1.08, 1.02, 0.96].map((y) => box([0.016, 0.016, 0.008], [0, y, -0.133], dress))
        ];
      if (isArm)
        return [
          flare([0.15, 0.18], [0.2, 0.23], 0.01, -0.12, dress),
          flare([0.2, 0.23], [0.148, 0.178], -0.12, -0.18, dress),
          box([0.156, 0.025, 0.186], [0, -0.185, 0], LINEN)
        ];
      if (part === 'skirt')
        return [
          flare(HIPS, [0.58, 0.43], 0.02, -0.23, dress),
          flare([0.6, 0.45], [0.7, 0.57], -0.22, -0.46, dress),
          hem([0.59, 0.44], -0.225, dark, 0.014),
          hem([0.7, 0.57], -0.462, LINEN, 0.03),
          strip([0, 0.01, -0.138], [0, -0.34, -0.265], 0.3, 0.016, LINEN),
          strip([0, -0.31, -0.262], [0, -0.35, -0.277], 0.32, 0.016, shade(LINEN, -0.08))
        ];
      return [];
    }
    case 'Pinafore':
      if (part === 'body')
        return [
          ...sides((side) => [
            // A round collar
            box([0.12, 0.06, 0.262], [side * 0.075, 1.305, 0], WHITE),
            strip([side * 0.13, 1.32, -0.126], [side * 0.1, 1.05, -0.126], 0.05, 0.012, dress),
            strip([side * 0.13, 1.32, 0.126], [-side * 0.12, 0.84, 0.126], 0.05, 0.012, dress),
            box([0.05, 0.012, 0.262], [side * 0.13, 1.324, 0], dress),
            box([0.05, 0.05, 0.012], [side * 0.14, 0.93, -0.132], dark)
          ]),
          box([0.26, 0.24, 0.014], [0, 0.96, -0.126], dress),
          waist(dress, 0.765, 0.18),
          ...finished(
            'gold',
            sides((side) => [box([0.026, 0.026, 0.01], [side * 0.1, 1.05, -0.136], GOLD)])
          )
        ];
      if (isArm) return [hand(skin), box([0.142, 0.03, 0.172], [0, -0.485, 0], WHITE)];
      if (part === 'skirt')
        return [
          flare(HIPS, [0.6, 0.47], 0.02, -0.31, dress),
          hem([0.6, 0.47], -0.29, dark, 0.012),
          ...pleats([0.6, 0.47], -0.31, 5, dark)
        ];
      return [];
    case 'Jumpsuit':
      if (part === 'body')
        return [
          neckline(skin),
          ...sides((side) => [
            strip([side * 0.1, 1.325, -0.128], [0, 1.16, -0.128], 0.03, 0.012, light)
          ]),
          waist(dress),
          box([0.466, 0.05, 0.266], [0, 0.85, 0], dark),
          box([0.06, 0.06, 0.025], [0.08, 0.85, -0.14], dark),
          strip([0.08, 0.84, -0.14], [0.05, 0.68, -0.145], 0.03, 0.012, dark),
          strip([0.08, 0.84, -0.14], [0.13, 0.7, -0.145], 0.03, 0.012, dark)
        ];
      return wideLeg(part, dress);
    case 'Evening gown':
      if (part === 'body')
        return [
          ...finished('satin', [
            box([0.452, 0.5, 0.254], [0, 0.905, 0], dress),
            // Over one shoulder
            strip([0.2, 1.08, -0.122], [-0.13, 1.33, -0.122], 0.13, 0.014, dress),
            strip([0.2, 1.08, 0.122], [-0.13, 1.33, 0.122], 0.13, 0.014, dress),
            box([0.14, 0.016, 0.26], [-0.14, 1.326, 0], dress),
            // Draped to its other side
            ...[0, 1, 2].map((i) =>
              strip(
                [-0.2, 1.1 - i * 0.07, -0.13],
                [0.2, 0.9 - i * 0.05, -0.13],
                0.03,
                0.01,
                i % 2 ? light : dark
              )
            )
          ]),
          ...finished('crystal', [
            box([0.05, 0.05, 0.02], [0.17, 0.87, -0.142], WHITE),
            box([0.025, 0.025, 0.02], [0.17, 0.82, -0.142], WHITE)
          ])
        ];
      if (part === 'skirt')
        return finished('satin', [
          flare(HIPS, [0.5, 0.42], 0.04, -0.3, dress),
          flare([0.5, 0.42], [0.72, 0.74], -0.3, -0.65, dress),
          // Longer in the back
          flare([0.48, 0.02], [0.64, 0.7], -0.32, -0.67, dress, [0, 0.2]),
          ...sides((side) =>
            [0.35, 0.75].flatMap((share) => [
              strip(
                [side * share * 0.2, 0, -0.13],
                [side * share * 0.24, -0.3, -0.212],
                0.014,
                0.008,
                dark
              ),
              strip(
                [side * share * 0.24, -0.3, -0.212],
                [side * share * 0.35, -0.65, -0.372],
                0.014,
                0.008,
                dark
              )
            ])
          )
        ]);
      return [];
    case 'Gothic dress':
      if (part === 'body')
        return [
          box([0.3, 0.07, 0.262], [0, 1.325, 0], BLACK_LACE),
          box([0.31, 0.014, 0.27], [0, 1.362, 0], dress),
          waist(BLACK_LACE),
          // The corset and its laces
          ...finished('satin', [
            box([0.464, 0.3, 0.266], [0, 0.95, 0], dress),
            ...sides((side) => [box([0.02, 0.3, 0.27], [side * 0.15, 0.95, 0], dark)])
          ]),
          box([0.09, 0.3, 0.27], [0, 0.95, 0], BLACK_LACE),
          ...[1.05, 0.98, 0.91, 0.84].flatMap((y) =>
            sides((side) => [tilted(box([0.1, 0.01, 0.006], [0, y, -0.139], WHITE), side * 0.5)])
          ),
          ...flower(0, 1.17, -0.128, dress, 1.4)
        ];
      if (isArm)
        return [
          hand(skin),
          box([0.146, 0.03, 0.176], [0, -0.28, 0], dress),
          flare([0.14, 0.17], [0.22, 0.27], -0.29, -0.47, BLACK_LACE),
          box([0.226, 0.018, 0.276], [0, -0.472, 0], dress)
        ];
      if (part === 'skirt')
        return [
          flare(HIPS, [0.56, 0.4], 0.02, -0.16, BLACK_LACE),
          hem([0.56, 0.4], -0.165, dress),
          flare([0.53, 0.38], [0.66, 0.5], -0.16, -0.31, dark),
          hem([0.66, 0.5], -0.315, BLACK_LACE),
          flare([0.62, 0.47], [0.76, 0.6], -0.31, -0.46, BLACK_LACE),
          hem([0.76, 0.6], -0.465, dress),
          // Pulled up on both sides
          ...finished(
            'satin',
            sides((side) => [
              tilted(box([0.09, 0.05, 0.03], [side * 0.18 - 0.04, -0.17, -0.215], dress), 0.4),
              tilted(box([0.09, 0.05, 0.03], [side * 0.18 + 0.04, -0.17, -0.215], dress), -0.4)
            ])
          )
        ];
      return [];
    default:
      return [];
  }
}

/** Down to the shoes, for one leg */
export function wideLeg(part: BodyPart, color: number): THREE.Mesh[] {
  if (part !== 'leftLeg' && part !== 'rightLeg') return [];
  const outside = part === 'leftLeg' ? -1 : 1;
  return [
    flare([0.226, 0.25], [0.24, 0.32], 0.01, -0.63, color, [outside * 0.004, 0]),
    // Ironed
    strip(
      [outside * 0.01, 0, -0.127],
      [outside * 0.01, -0.63, -0.162],
      0.008,
      0.008,
      darker(color)
    ),
    strip([outside * 0.01, 0, 0.127], [outside * 0.01, -0.63, 0.162], 0.008, 0.008, darker(color))
  ];
}

/** One of `SKIRTS`, on the body and below the hips */
export function skirtOn(name: string, part: BodyPart, color: number): THREE.Mesh[] {
  const [dark, light] = [darker(color), shade(color, 0.1)];
  if (part === 'body') {
    const band = box([0.464, 0.05, 0.264], [0, 0.8, 0], name === 'Tulle skirt' ? light : dark);
    return [
      waist(color, 0.735, 0.12),
      ...(name === 'Tulle skirt' ? finished('satin', [band]) : [band])
    ];
  }
  if (part !== 'skirt') return [];
  if (name === 'Pleated skirt')
    return [
      flare(HIPS, [0.6, 0.47], 0.02, -0.3, color),
      ...pleats([0.6, 0.47], -0.3, 7, dark),
      hem([0.6, 0.47], -0.27, light, 0.012)
    ];
  if (name === 'Maxi skirt')
    return [
      flare(HIPS, [0.58, 0.46], 0.02, -0.3, color),
      flare([0.58, 0.46], [0.68, 0.68], -0.3, -0.62, color),
      hem([0.58, 0.46], -0.3, dark, 0.014),
      hem([0.68, 0.68], -0.615, light),
      ...finished(
        'leather',
        [0.06, 0, -0.06].map((_, i) =>
          box([0.022, 0.022, 0.012], [0, -0.05 - i * 0.08, -0.152 - i * 0.026], DARK)
        )
      )
    ];
  // Layers of tulle, each lighter than the one over it
  return [0, 1, 2, 3].flatMap((i) => {
    const to = -0.2 - i * 0.055;
    const edge: [number, number] = [0.68 + i * 0.03, 0.52 + i * 0.03];
    return [
      flare(HIPS, edge, 0.02 - i * 0.02, to, mixed(color, 0xffffff, i * 0.16)),
      hem(edge, to, mixed(color, 0xffffff, 0.3 + i * 0.12), 0.01)
    ];
  });
}
