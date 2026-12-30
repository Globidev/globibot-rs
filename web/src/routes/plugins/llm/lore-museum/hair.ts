// Hairstyles of `outfits.ts`, and what's worn in them. The head is a cube of 0.44 with their
// picture on its front: hair goes around it. See `BodyPart` for what hats and helmets hide.
// `tress` and `locks` start 0.2 below the middle of the head
import * as THREE from 'three';
import { mesh } from './accessories';
import { box } from './furniture';
import {
  finished,
  flare,
  GOLD,
  mixed,
  PEARL,
  shade,
  sides,
  strip,
  tilted,
  type BodyPart,
  type OutfitColors
} from './tailoring';

/** By what it moves with, and what hides it */
type Hair = Partial<Record<BodyPart, THREE.Mesh[]>>;

/** On the top and the back of the head. Thin enough for hats to go over it */
const cap = (hair: number) => [
  box([0.447, 0.1, 0.4435], [0, 0.1735, 0.0018], hair),
  box([0.447, 0.2, 0.2], [0, 0.1235, 0.1235], hair),
  box([0.447, 0.34, 0.1], [0, 0.0535, 0.1735], hair)
];
/** Next to the face and around the back, down to there. It has to fit in a helmet */
const around = (hair: number, bottom: number) => {
  const [height, middle] = [0.224 - bottom, (0.224 + bottom) / 2];
  return [
    ...sides((side) => [box([0.03, height, 0.4], [side * 0.236, middle, 0.02], hair)]),
    box([0.5, height, 0.03], [0, middle, 0.236], hair)
  ];
};
/** Over the forehead, a lock at a time */
const fringe = (hair: number) =>
  Array.from({ length: 7 }, (_, i) => {
    const length = [0.08, 0.094, 0.1, 0.096, 0.1, 0.092, 0.08][i];
    const color = [hair, shade(hair, 0.025), shade(hair, -0.02)][i % 3];
    return box([0.066, length, 0.02], [(i - 3) * 0.0655, 0.226 - length / 2, -0.231], color);
  });
const parting = (hair: number) => box([0.012, 0.006, 0.36], [0, 0.225, -0.03], shade(hair, -0.09));
const ball = (radius: number, at: [number, number, number], color: number) =>
  mesh(new THREE.SphereGeometry(radius, 8, 6), color, at);

/** Down the back, and over the shoulders on both sides of the face */
const longHair = (hair: number): Hair => {
  const [dark, light] = [shade(hair, -0.035), shade(hair, 0.03)];
  return {
    tress: [
      // High enough to stay on the head when they look down
      box([0.47, 0.51, 0.05], [0, -0.115, 0.248], hair),
      box([0.41, 0.07, 0.045], [0, -0.4, 0.248], hair),
      box([0.28, 0.05, 0.04], [0, -0.455, 0.248], dark),
      ...[-0.17, -0.09, 0, 0.08, 0.16].map((x, i) =>
        box([0.03, 0.49 + (i % 2) * 0.05, 0.012], [x, -0.125, 0.274], i % 2 ? dark : light)
      )
    ],
    locks: sides((side) => [
      strip([side * 0.225, 0.07, -0.155], [side * 0.185, -0.15, -0.19], 0.065, 0.04, hair),
      strip([side * 0.185, -0.14, -0.19], [side * 0.175, -0.36, -0.185], 0.06, 0.036, hair),
      strip([side * 0.175, -0.35, -0.185], [side * 0.165, -0.42, -0.18], 0.036, 0.03, dark)
    ])
  };
};
/** Of a head of curls, from the top to the bottom of its sides. The same for everyone */
const curls = (hair: number, bottom: number, out: number) =>
  Array.from({ length: Math.round((0.2 - bottom) / 0.095) }, (_, row) =>
    Array.from({ length: 11 }, (_, i) => {
      // From one side of the face to the other, around the back
      const angle = ((i + (row % 2) / 2) / 11) * Math.PI * 1.45 - Math.PI * 0.2;
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      // Around a cube more than around a ball
      const square = out / Math.max(Math.abs(x), Math.abs(z), 0.78);
      return ball(
        0.062 + ((i * 3 + row * 5) % 4) * 0.007,
        [x * square, 0.17 - row * 0.095, z * square],
        shade(hair, (((i + row * 2) % 3) - 1) * 0.025)
      );
    })
  ).flat();
/** On top of the head, up to `height` over it */
const crown = (hair: number, height: number) =>
  Array.from({ length: 16 }, (_, i) => {
    const [column, row] = [i % 4, Math.floor(i / 4)];
    const isInside = column % 3 !== 0 && row % 3 !== 0;
    return ball(
      0.09,
      [
        (column - 1.5) * 0.135,
        0.17 + (isInside ? height : height * 0.55),
        (row - 1.5) * 0.125 + 0.02
      ],
      shade(hair, (((column + row * 2) % 3) - 1) * 0.025)
    );
  });

export function hairOf(name: string, hair: number, tie: number): Hair {
  const [dark, light] = [shade(hair, -0.04), shade(hair, 0.03)];
  switch (name) {
    case 'Bob':
      return {
        head: [
          ...cap(hair),
          ...around(hair, -0.2),
          ...fringe(hair),
          ...sides((side) => [box([0.034, 0.03, 0.404], [side * 0.236, -0.205, 0.02], dark)]),
          box([0.504, 0.03, 0.034], [0, -0.205, 0.236], dark)
        ]
      };
    case 'Long':
      return {
        head: [...cap(hair), ...around(hair, -0.2), parting(hair)],
        ...longHair(hair)
      };
    case 'Long with a fringe':
      return {
        head: [...cap(hair), ...around(hair, -0.2), ...fringe(hair)],
        ...longHair(hair)
      };
    case 'Ponytail':
      return {
        head: [
          ...cap(hair),
          ...sides((side) => [
            box([0.008, 0.2, 0.3], [side * 0.225, 0.12, 0.06], hair),
            strip([side * 0.228, 0.2, -0.2], [side * 0.232, -0.13, -0.19], 0.02, 0.03, light)
          ])
        ],
        hairSides: [
          box([0.09, 0.08, 0.06], [0, 0.13, 0.25], tie),
          strip([0, 0.14, 0.27], [0, 0.07, 0.37], 0.12, 0.09, hair),
          strip([0, 0.1, 0.36], [0, -0.22, 0.38], 0.15, 0.1, hair),
          strip([0, -0.21, 0.38], [0, -0.4, 0.33], 0.12, 0.08, hair),
          strip([0, -0.39, 0.335], [0, -0.47, 0.3], 0.07, 0.05, dark),
          ...[-0.045, 0.04].map((x, i) =>
            strip([x, 0.09, 0.415], [x, -0.22, 0.433], 0.02, 0.012, i ? dark : light)
          )
        ]
      };
    case 'Space buns':
      return {
        head: [
          ...cap(hair),
          parting(hair),
          ...sides((side) => [
            box([0.008, 0.2, 0.3], [side * 0.225, 0.12, 0.06], hair),
            strip([side * 0.226, 0.21, -0.205], [side * 0.235, -0.2, -0.195], 0.03, 0.03, light)
          ])
        ],
        hairTop: sides((side) => [
          mesh(new THREE.SphereGeometry(0.095, 14, 10), hair, [side * 0.15, 0.285, 0.04]),
          mesh(new THREE.TorusGeometry(0.078, 0.02, 6, 16).rotateX(Math.PI / 2), tie, [
            side * 0.15,
            0.235,
            0.04
          ]),
          mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 16).rotateX(Math.PI / 2), dark, [
            side * 0.15,
            0.335,
            0.04
          ])
        ])
      };
    case 'Braids':
      return {
        head: [...cap(hair), ...around(hair, -0.12), parting(hair)],
        locks: sides((side) => [
          strip([side * 0.232, 0.1, -0.1], [side * 0.2, -0.05, -0.185], 0.05, 0.05, hair),
          ...Array.from({ length: 7 }, (_, i) =>
            tilted(
              box(
                [0.075 - i * 0.003, 0.048, 0.052],
                [side * (0.2 - i * 0.003), -0.05 - i * 0.045, -0.195],
                i % 2 ? dark : hair
              ),
              i % 2 ? 0.45 : -0.45
            )
          ),
          box([0.05, 0.03, 0.058], [side * 0.18, -0.365, -0.195], tie),
          flare([0.035, 0.03], [0.06, 0.04], -0.375, -0.44, light, [side * 0.18, -0.195])
        ])
      };
    case 'Curls':
      return {
        head: cap(hair),
        hairSides: curls(hair, -0.3, 0.235),
        hairTop: crown(hair, 0.06)
      };
    case 'Afro':
      return {
        head: cap(hair),
        hairSides: [box([0.5, 0.26, 0.36], [0, 0.08, 0.09], hair), ...curls(hair, -0.1, 0.27)],
        hairTop: [box([0.44, 0.16, 0.38], [0, 0.23, 0.02], hair), ...crown(hair, 0.12)]
      };
    case 'Mermaid waves': {
      // Pink on the way: most colors would turn grey
      const at = (i: number) =>
        i < 4 ? mixed(hair, 0xf2a7cf, i / 4) : mixed(0xf2a7cf, 0x5fe0d2, (i - 3) / 3);
      /** Goes from side to side on its way down */
      const wave = (x: number, z: number, width: number, turn: number) =>
        Array.from({ length: 7 }, (_, i) => {
          const bend = (step: number) => x + (step % 2 ? 0.018 : -0.018) * turn;
          return strip(
            [bend(i), 0.055 - i * 0.082, z],
            [bend(i + 1), -0.035 - i * 0.082, z],
            width * (i === 6 ? 0.6 : 1),
            0.045,
            at(i)
          );
        });
      return {
        head: [...cap(hair), ...around(hair, -0.2), parting(hair)],
        tress: [
          box([0.46, 0.12, 0.05], [0, 0.08, 0.25], hair),
          ...[-0.18, -0.06, 0.06, 0.18].flatMap((x, i) => wave(x, 0.25, 0.15, i % 2 ? 1 : -1))
        ],
        locks: [
          ...sides((side) => wave(side * 0.2, -0.185, 0.065, side)),
          ...finished(
            'crystal',
            sides((side) => [
              ball(0.014, [side * 0.2, -0.05, -0.212], PEARL),
              ball(0.014, [side * 0.19, -0.2, -0.212], PEARL)
            ])
          )
        ]
      };
    }
    // Gone at the temples, still brave in the middle
    case 'Norwood 3':
      return {
        head: [
          box([0.447, 0.1, 0.24], [0, 0.1735, 0.1035], hair),
          box([0.447, 0.2, 0.2], [0, 0.1235, 0.1235], hair),
          box([0.447, 0.34, 0.1], [0, 0.0535, 0.1735], hair),
          // What's left in front, down to a peak on the forehead
          box([0.23, 0.008, 0.1], [0, 0.2225, -0.06], hair),
          box([0.17, 0.008, 0.13], [0, 0.2225, -0.165], hair),
          box([0.15, 0.022, 0.016], [0, 0.2155, -0.228], hair),
          box([0.07, 0.04, 0.016], [0, 0.2065, -0.2285], dark)
        ],
        hairTop: [
          box([0.42, 0.03, 0.2], [0, 0.236, 0.11], hair),
          box([0.21, 0.04, 0.12], [0, 0.24, -0.04], hair),
          tilted(box([0.15, 0.045, 0.13], [0.004, 0.242, -0.155], hair), 0.08),
          ...[-0.05, 0.005, 0.055].map((x, i) =>
            strip([x, 0.268, 0.06], [x * 0.8, 0.262, -0.215], 0.02, 0.014, i % 2 ? dark : light)
          )
        ]
      };
    default:
      return { head: cap(hair) };
  }
}

/** These are larger than a head: what's worn in them goes further out */
const BIG_HAIR = ['Curls', 'Afro'];

/** For `hairTop` */
export function inHairOf(
  name: string,
  hairstyle: string,
  { inHair }: Pick<OutfitColors, 'inHair'>
): THREE.Mesh[] {
  const builders: Record<string, () => THREE.Mesh[]> = {
    Bow: () => [
      box([0.065, 0.06, 0.07], [0, 0.275, 0], shade(inHair, -0.08)),
      ...sides((side) => {
        // Wider away from the knot
        const wing = flare([0.15, 0.07], [0.05, 0.05], 0.075, -0.075, inHair);
        wing.rotation.z = (-side * Math.PI) / 2;
        wing.position.set(side * 0.1, 0.28, 0);
        return [
          wing,
          tilted(box([0.045, 0.11, 0.03], [side * 0.05, 0.245, 0.05], inHair), side * 0.6)
        ];
      })
    ],
    'Flower crown': () => {
      const petals = [0xf7b6c8, 0xfdf3e3, 0xf2c14e, 0xc9b3e6, 0xf08a8a];
      const places = Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * 2 * Math.PI;
        const [x, z] = [Math.sin(angle), -Math.cos(angle)];
        const square = 0.24 / Math.max(Math.abs(x), Math.abs(z));
        return { x: x * square, z: z * square };
      });
      return places.flatMap(({ x, z }, i) => [
        ball(i % 2 ? 0.032 : 0.045, [x, 0.215 + (i % 3) * 0.008, z], petals[i % petals.length]),
        ball(0.016, [x * 1.14, 0.222 + (i % 3) * 0.008, z * 1.14], i % 5 === 2 ? 0xfdf3e3 : GOLD),
        box([0.05, 0.02, 0.05], [x * 0.98, 0.19, z * 0.98], i % 2 ? 0x5f8f4e : 0x7fa868)
      ]);
    },
    Tiara: () => [
      ...finished('gold', [
        box([0.46, 0.022, 0.016], [0, 0.236, -0.228], GOLD),
        ...sides((side) => [box([0.014, 0.022, 0.2], [side * 0.229, 0.236, -0.13], GOLD)]),
        ...[-0.16, -0.08, 0, 0.08, 0.16].map((x) => {
          const height = 0.1 - Math.abs(x) * 0.35;
          return flare([0.008, 0.012], [0.05, 0.016], 0.24 + height, 0.24, GOLD, [x, -0.228]);
        })
      ]),
      ...finished('crystal', [
        ball(0.02, [0, 0.268, -0.242], 0xe8f4ff),
        ...[-0.16, -0.08, 0, 0.08, 0.16].map((x) =>
          ball(0.012, [x, 0.35 - Math.abs(x) * 0.35, -0.228], 0xe8f4ff)
        ),
        ...sides((side) => [ball(0.013, [side * 0.08, 0.258, -0.24], 0xf7b6d8)])
      ])
    ]
  };
  const parts = builders[name]?.() ?? [];
  if (BIG_HAIR.includes(hairstyle)) for (const { position } of parts) position.multiplyScalar(1.22);
  return parts;
}
