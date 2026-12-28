// What the hall upstairs and the shared rooms are furnished with, by the names of `PIECES`. Everything
// has its back at z = 0 and faces +z
import * as THREE from 'three';
import { mesh } from './accessories';
import {
  buildBookshelf,
  buildMirror,
  buildTelescope,
  buildThing,
  type Built
} from './bedroom-furniture';
import { box } from './furniture';
import { buildCouch, buildPouf, cylinder, DARK_WOOD, glow, STONE, WOOD } from './living-room';
import { FILM_GAP, PIECES, type PieceName } from './shared-rooms';
import { madeOf } from './surfaces';

const BLACK = 0x18181b;
const METAL = 0x9ca3af;
const BRASS = 0xb8862f;
const WHITE = 0xf1efe9;
const LEATHER = 0x24453d;
const CLOTHES = [0x9f1239, 0x1d4ed8, 0xd97706, 0x17663f, 0x7443b0, 0xe6e2da, 0x26262b, 0xd96a9f];
const BEANBAG_THING = 9;

type Position = [number, number, number];

function see(geometry: THREE.BufferGeometry, position: Position, color: number, opacity: number) {
  const result = glow(geometry, { color, transparent: true, opacity, depthWrite: false });
  result.position.set(...position);
  return result;
}
function lit(geometry: THREE.BufferGeometry, position: Position, color: number) {
  const result = glow(geometry, { color });
  result.position.set(...position);
  return result;
}
const row = <T>(count: number, build: (i: number) => T[]): T[] =>
  Array.from({ length: count }, (_, i) => build(i)).flat();

const BUILDERS: Record<PieceName, () => Built> = {
  couch: () => ({ solid: buildCouch(1) }),
  lowTable: () => ({
    solid: [
      cylinder(0.55, 0.55, 0.05, [0, 0.4, 0.55], WOOD),
      cylinder(0.07, 0.3, 0.38, [0, 0.19, 0.55], DARK_WOOD),
      box([0.3, 0.03, 0.22], [0.14, 0.44, 0.6], 0x1d4ed8),
      box([0.26, 0.03, 0.2], [0.15, 0.47, 0.59], 0xd97706),
      cylinder(0.05, 0.04, 0.09, [-0.2, 0.47, 0.42], WHITE)
    ]
  }),
  pillar: () => ({ solid: [box([0.36, 3.2, 0.36], [0, 1.6, 0.18], WOOD)] }),
  tree: () => {
    const leaves = row(14, (i) => {
      const [angle, height] = [i * 2.4, 1.55 + ((i * 5) % 7) * 0.14];
      const distance = 0.16 + ((i * 3) % 5) * 0.12;
      const at: Position = [distance * Math.cos(angle), height, 0.85 + distance * Math.sin(angle)];
      const color = [0x2f6b3f, 0x3b7d4a, 0x27593a][i % 3];
      return [mesh(new THREE.SphereGeometry(0.33 - (i % 3) * 0.04, 7, 5), color, at)];
    });
    return {
      solid: [
        box([1.7, 0.42, 1.7], [0, 0.21, 0.85], STONE),
        box([1.5, 0.02, 1.5], [0, 0.425, 0.85], 0x3b2a1e),
        cylinder(0.06, 0.1, 1.4, [0, 1.05, 0.85], DARK_WOOD),
        ...leaves
      ]
    };
  },

  sinks: () => {
    const { mirror } = PIECES.sinks;
    const { solid, apart } = buildMirror(mirror);
    const lamp = lit(new THREE.BoxGeometry(3.1, 0.05, 0.06), [0, 2.45, 0.1], 0xfff3dd);
    return {
      solid: [
        ...solid,
        box([3.4, 0.1, 0.58], [0, 0.85, 0.31], STONE),
        box([3.3, 0.5, 0.5], [0, 0.55, 0.27], WOOD),
        ...[-1.1, 0, 1.1].flatMap((x, i) => [
          cylinder(0.24, 0.17, 0.12, [x, 0.95, 0.33], WHITE),
          cylinder(0.2, 0.2, 0.01, [x, 1.007, 0.33], 0xa9d3dc),
          cylinder(0.018, 0.018, 0.24, [x, 1.02, 0.1], METAL),
          box([0.03, 0.03, 0.17], [x, 1.14, 0.18], METAL),
          // Toothbrushes, and soap
          cylinder(0.035, 0.03, 0.1, [x + 0.4, 0.95, 0.2], CLOTHES[i]),
          box([0.012, 0.17, 0.012], [x + 0.39, 1.02, 0.2], WHITE),
          box([0.09, 0.03, 0.06], [x - 0.36, 0.915, 0.3], 0xf0b7c6)
        ])
      ],
      apart: [...apart, lamp]
    };
  },
  bathtub: () => {
    const foam = row(12, (i) => [
      lit(
        new THREE.SphereGeometry(0.07 + (i % 3) * 0.02, 8, 6),
        [0.05 + ((i * 7) % 12) * 0.055, 0.47, 0.25 + ((i * 5) % 8) * 0.065],
        0xe9f3f5
      )
    ]);
    return {
      solid: [
        ...[0.05, 0.9].map((z) => box([1.9, 0.6, 0.09], [0, 0.3, z], WHITE)),
        ...[-0.91, 0.91].map((x) => box([0.09, 0.6, 0.94], [x, 0.3, 0.475], WHITE)),
        box([1.8, 0.12, 0.85], [0, 0.06, 0.475], WHITE),
        cylinder(0.02, 0.02, 0.3, [0.86, 0.74, 0.475], BRASS),
        box([0.2, 0.03, 0.03], [0.77, 0.88, 0.475], BRASS),
        // The duck
        mesh(new THREE.SphereGeometry(0.06, 10, 8).scale(1.3, 0.9, 1), 0xfacc15, [0.4, 0.55, 0.5]),
        mesh(new THREE.SphereGeometry(0.04, 10, 8), 0xfacc15, [0.35, 0.62, 0.5]),
        box([0.03, 0.012, 0.03], [0.305, 0.615, 0.5], 0xf97316)
      ],
      apart: [
        ...foam,
        see(new THREE.BoxGeometry(1.74, 0.01, 0.78), [0, 0.45, 0.475], 0x7cc6d6, 0.55)
      ]
    };
  },
  toilet: () => ({
    solid: [
      box([0.44, 0.38, 0.18], [0, 0.6, 0.1], WHITE),
      box([0.48, 0.04, 0.21], [0, 0.81, 0.1], WHITE),
      cylinder(0.03, 0.03, 0.02, [0, 0.84, 0.1], METAL),
      cylinder(0.2, 0.14, 0.36, [0, 0.18, 0.42], WHITE),
      cylinder(0.23, 0.22, 0.05, [0, 0.4, 0.43], WHITE),
      // Around it
      ...[-0.62, 0.62].map((x) => box([0.04, 1.9, 1.35], [x, 1.1, 0.68], 0x5a8f98)),
      cylinder(0.055, 0.055, 0.1, [0.53, 0.8, 0.6], WHITE)
    ]
  }),
  shower: () => ({
    solid: [
      box([1.1, 0.04, 1.1], [0, 0.02, 0.55], WHITE),
      cylinder(0.016, 0.016, 2, [0, 1.2, 0.06], METAL),
      box([0.03, 0.03, 0.36], [0, 2.2, 0.22], METAL),
      cylinder(0.05, 0.13, 0.05, [0, 2.17, 0.4], METAL),
      ...[-0.55, 0.55].map((x) => box([0.03, 2.1, 0.03], [x, 1.05, 1.1], METAL))
    ],
    apart: [
      ...[-0.55, 0.55].map((x) =>
        see(new THREE.BoxGeometry(0.015, 2.05, 1.08), [x, 1.05, 0.55], 0xbfe4ec, 0.2)
      ),
      ...row(9, (i) => [
        see(
          new THREE.BoxGeometry(0.008, 2.05, 0.008),
          [-0.08 + (i % 3) * 0.08, 1.1, 0.32 + Math.floor(i / 3) * 0.08],
          0xd9f3fa,
          0.4
        )
      ])
    ]
  }),

  washers: () => {
    const doors = row(8, (i) => {
      const [x, y] = [-1.08 + (i % 4) * 0.72, i < 4 ? 0.42 : 1.3];
      const glass = lit(new THREE.CircleGeometry(0.19, 24), [x, y, 0.661], 0x34536b);
      const load = lit(new THREE.CircleGeometry(0.13, 7), [x, y - 0.04, 0.664], CLOTHES[i]);
      const light = lit(
        new THREE.CircleGeometry(0.018, 10),
        [x + 0.26, y + 0.36, 0.661],
        i % 3 === 1 ? 0xff5c5c : 0x5cff8a
      );
      return i === 6 ? [glass, light] : [glass, load, light];
    });
    return {
      solid: row(8, (i) => {
        const [x, y] = [-1.08 + (i % 4) * 0.72, i < 4 ? 0.42 : 1.3];
        const ring = mesh(new THREE.TorusGeometry(0.21, 0.028, 8, 24), METAL, [x, y, 0.655]);
        return [
          box([0.7, 0.86, 0.64], [x, y + 0.01, 0.33], WHITE),
          box([0.66, 0.1, 0.01], [x, y + 0.36, 0.651], 0xcfd4d8),
          ring
        ];
      }),
      apart: doors
    };
  },
  detergents: () => ({
    solid: [
      ...[0.5, 1.05, 1.6].map((y) => box([1.5, 0.04, 0.36], [0, y, 0.2], WOOD)),
      ...[-0.72, 0.72].map((x) => box([0.05, 1.7, 0.36], [x, 0.85, 0.2], WOOD)),
      ...row(15, (i) => {
        const [x, y] = [-0.55 + (i % 5) * 0.27, [0.52, 1.07, 1.62][Math.floor(i / 5)]];
        const height = 0.22 + ((i * 3) % 4) * 0.03;
        return [
          box([0.15, height, 0.13], [x, y + height / 2, 0.2], CLOTHES[(i * 3) % 6]),
          cylinder(0.03, 0.03, 0.05, [x, y + height + 0.025, 0.2], WHITE)
        ];
      }),
      // The socks nobody came back for
      box([0.7, 0.34, 0.34], [0, 0.17, 0.2], 0xb08a5a),
      ...row(6, (i) => [
        box([0.1, 0.06, 0.2], [-0.25 + i * 0.1, 0.36, 0.16 + (i % 2) * 0.1], CLOTHES[i])
      ])
    ]
  }),
  foldingTable: () => ({
    solid: [
      box([2, 0.06, 0.8], [0, 0.87, 0.4], WOOD),
      ...[-0.92, 0.92].map((x) => box([0.07, 0.84, 0.7], [x, 0.42, 0.4], DARK_WOOD)),
      ...row(3, (stack) =>
        row(3 + stack, (i) => [
          box(
            [0.38, 0.045, 0.3],
            [-0.62 + stack * 0.55, 0.925 + i * 0.048, 0.4],
            CLOTHES[(i + stack * 3) % 8]
          )
        ])
      ),
      box([0.24, 0.1, 0.12], [0.8, 0.95, 0.5], 0x1d4ed8)
    ]
  }),
  // It opens: see `secret-things.ts`
  closet: () => ({}),
  clothesLine: () => ({
    solid: [
      box([4.4, 0.012, 0.012], [0, 2.3, 0.2], WHITE),
      ...row(6, (i) => {
        const [x, isTowel] = [-1.75 + i * 0.7, i % 3 === 2];
        return isTowel
          ? [box([0.45, 0.7, 0.02], [x, 1.95, 0.2], CLOTHES[i])]
          : [
              box([0.4, 0.52, 0.03], [x, 2.02, 0.2], CLOTHES[i]),
              ...[-0.24, 0.24].map((side) =>
                box([0.13, 0.22, 0.03], [x + side, 2.16, 0.2], CLOTHES[i])
              )
            ];
      })
    ]
  }),
  bench: () => ({
    solid: [
      box([1.9, 0.07, 0.46], [0, 0.44, 0.25], WOOD),
      ...[-0.8, 0.8].map((x) => box([0.08, 0.41, 0.4], [x, 0.205, 0.25], DARK_WOOD))
    ]
  }),

  bookshelf: () => ({ solid: buildBookshelf() }),
  /** Of films, with a hole where one is missing */
  films: () => {
    const { shelf, x: gap } = FILM_GAP;
    const shelves = [0.08, 0.5, 0.92, 1.34, 1.76, 2.16];
    return {
      solid: [
        ...shelves.map((y) => box([2.2, 0.04, 0.3], [0, y, 0.16], DARK_WOOD)),
        ...[-1.1, 0, 1.1].map((x) => box([0.05, 2.18, 0.3], [x, 1.09, 0.16], DARK_WOOD)),
        box([2.2, 2.18, 0.02], [0, 1.09, 0.02], BLACK),
        ...shelves.slice(0, -1).flatMap((y, row_) =>
          row(56, (i) => {
            const x = -1.06 + i * 0.0375;
            const isGone = Math.abs(x) < 0.03 || (row_ === shelf && Math.abs(x - gap) < 0.025);
            // They all come in the same blue
            const color = [0x1d4e9e, 0x2360bd, 0x1a4488, 0x2b6cc9][(i * 7 + row_ * 3) % 4];
            return isGone ? [] : [box([0.028, 0.3, 0.2], [x, y + 0.17, 0.2], color)];
          })
        )
      ]
    };
  },
  fireplace: () => {
    const flames = row(5, (i) => [
      lit(
        new THREE.ConeGeometry(0.09 - (i % 2) * 0.02, 0.34 + ((i * 3) % 4) * 0.06, 6),
        [-0.26 + i * 0.13, 0.36 + ((i * 3) % 4) * 0.03, 0.27 + (i % 2) * 0.05],
        [0xff7a1a, 0xffb52e, 0xff5a0a][i % 3]
      )
    ]);
    return {
      solid: [
        ...[-0.72, 0.72].map((x) => box([0.44, 1.15, 0.46], [x, 0.575, 0.23], STONE)),
        box([1.88, 0.3, 0.46], [0, 1.2, 0.23], STONE),
        box([2.05, 0.08, 0.56], [0, 1.39, 0.27], DARK_WOOD),
        box([1.3, 1.8, 0.3], [0, 2.3, 0.15], STONE),
        box([1, 1.05, 0.04], [0, 0.55, 0.03], BLACK),
        box([1, 0.05, 0.6], [0, 0.03, 0.3], BLACK),
        ...[-0.12, 0.1].map((x, i) => {
          const log = cylinder(0.06, 0.06, 0.66, [x, 0.12 + i * 0.08, 0.28], DARK_WOOD);
          log.rotation.z = Math.PI / 2 + (i - 0.5) * 0.3;
          return log;
        }),
        // On the mantel
        cylinder(0.05, 0.07, 0.24, [-0.7, 1.55, 0.27], 0x305a50),
        box([0.26, 0.32, 0.05], [0.6, 1.59, 0.2], BRASS)
      ],
      apart: flames
    };
  },
  armchair: () => ({
    solid: madeOf('leather', [
      box([0.94, 0.34, 0.8], [0, 0.2, 0.47], LEATHER),
      box([0.94, 1.05, 0.2], [0, 0.55, 0.12], LEATHER),
      box([0.62, 0.12, 0.62], [0, 0.42, 0.55], 0x305a50),
      ...[-0.4, 0.4].map((x) => box([0.15, 0.62, 0.8], [x, 0.33, 0.47], LEATHER))
    ])
  }),
  readingLamp: () => ({
    solid: [
      cylinder(0.2, 0.2, 0.04, [0, 0.55, 0.2], WOOD),
      cylinder(0.03, 0.14, 0.53, [0, 0.27, 0.2], DARK_WOOD),
      cylinder(0.015, 0.05, 0.3, [0, 0.72, 0.2], BRASS)
    ],
    apart: [lit(new THREE.CylinderGeometry(0.1, 0.17, 0.2, 20), [0, 0.95, 0.2], 0xffd08a)]
  }),
  rug: () => ({
    solid: madeOf('carpet', [
      cylinder(1.7, 1.7, 0.024, [0, 0.012, 1.7], 0x7f1d2d),
      cylinder(1.5, 1.5, 0.032, [0, 0.016, 1.7], 0xd6b98c),
      cylinder(1.38, 1.38, 0.04, [0, 0.02, 1.7], 0x7f1d2d)
    ])
  }),

  telescope: () => {
    const telescope = new THREE.Group();
    telescope.add(...buildTelescope());
    telescope.scale.setScalar(1.35);
    return { solid: [telescope] };
  },
  beanbag: () => buildThing(BEANBAG_THING, 0x3b3f8f),
  planets: () => {
    const planets = row(6, (i) => {
      const angle = i * 1.9;
      const distance = 0.55 + i * 0.27;
      const size = [0.1, 0.13, 0.16, 0.12, 0.26, 0.2][i];
      const at: Position = [
        distance * Math.cos(angle),
        2.62 - (i % 3) * 0.12,
        distance * Math.sin(angle)
      ];
      const color = [0xc9a27a, 0xe8c27a, 0x4f8fe0, 0xd9603a, 0xd9a066, 0xe6cf94][i];
      const planet = [lit(new THREE.SphereGeometry(size, 20, 14), at, color)];
      if (i < 5) return planet;
      const ring = lit(new THREE.TorusGeometry(0.32, 0.03, 4, 32).scale(1, 1, 0.2), at, 0xb99b6a);
      ring.rotation.x = 1.2;
      return [...planet, ring];
    });
    return {
      solid: row(6, (i) => {
        const [angle, distance] = [i * 1.9, 0.55 + i * 0.27];
        const at: Position = [distance * Math.cos(angle), 2.95, distance * Math.sin(angle)];
        return [cylinder(0.004, 0.004, 0.5, at, METAL)];
      }),
      apart: [lit(new THREE.SphereGeometry(0.3, 24, 16), [0, 2.6, 0], 0xffc94d), ...planets]
    };
  },

  mirrorWall: () => {
    const { mirror } = PIECES.mirrorWall;
    const { solid, apart } = buildMirror(mirror);
    // To hold on to
    const bar = box([5, 0.05, 0.05], [0, 0.95, 0.22], WOOD);
    const holders = [-2.2, 0, 2.2].map((x) => box([0.03, 0.03, 0.2], [x, 0.93, 0.12], METAL));
    return { solid: [...solid, bar, ...holders], apart };
  },
  treadmill: () => ({
    solid: [
      box([0.72, 0.12, 1.75], [0, 0.08, 0.88], BLACK),
      box([0.5, 0.012, 1.6], [0, 0.147, 0.86], 0x3f3f46),
      ...[-0.33, 0.33].flatMap((x) => [
        box([0.05, 1.15, 0.06], [x, 0.68, 1.68], METAL),
        box([0.04, 0.04, 0.6], [x, 0.98, 1.4], METAL)
      ]),
      box([0.72, 0.3, 0.08], [0, 1.28, 1.68], BLACK)
    ],
    apart: [lit(new THREE.BoxGeometry(0.42, 0.16, 0.01), [0, 1.3, 1.635], 0x4fd1c5)]
  }),
  benchPress: () => {
    const plates = [-1, 1].flatMap((side) =>
      [0.62, 0.68].map((x, i) => {
        const plate = cylinder(
          0.22 - i * 0.05,
          0.22 - i * 0.05,
          0.05,
          [side * x, 1.06, 0.28],
          [0x9f1239, 0x1d4ed8][i]
        );
        plate.rotation.z = Math.PI / 2;
        return plate;
      })
    );
    const bar = cylinder(0.016, 0.016, 1.6, [0, 1.06, 0.28], METAL);
    bar.rotation.z = Math.PI / 2;
    return {
      solid: [
        box([0.36, 0.09, 1.25], [0, 0.42, 0.85], 0x7f1d1d),
        ...[0.4, 1.35].map((z) => box([0.3, 0.38, 0.07], [0, 0.19, z], BLACK)),
        ...[-0.45, 0.45].map((x) => box([0.06, 1.05, 0.08], [x, 0.525, 0.24], BLACK)),
        bar,
        ...plates
      ]
    };
  },
  dumbbells: () => ({
    solid: [
      ...[0.35, 0.8].map((y) => box([1.8, 0.05, 0.36], [0, y, 0.24], BLACK)),
      ...[-0.86, 0.86].map((x) => box([0.06, 0.9, 0.4], [x, 0.45, 0.24], METAL)),
      ...row(10, (i) => {
        const [x, y] = [-0.66 + (i % 5) * 0.33, i < 5 ? 0.45 : 0.9];
        const size = 0.05 + (i % 5) * 0.008;
        return [
          box([0.03, 0.03, 0.26], [x, y, 0.24], METAL),
          ...[0.13, 0.35].map((z) => {
            const end = cylinder(size, size, 0.08, [x, y, z], CLOTHES[i % 5]);
            end.rotation.x = Math.PI / 2;
            return end;
          })
        ];
      })
    ]
  }),
  punchingBag: () => ({
    solid: [
      cylinder(0.01, 0.01, 0.95, [0, 2.72, 0.2], METAL),
      cylinder(0.19, 0.19, 1.15, [0, 1.68, 0.2], 0x7f1d1d),
      cylinder(0.195, 0.195, 0.08, [0, 1.9, 0.2], WHITE)
    ]
  }),
  gymBall: () => ({
    solid: [mesh(new THREE.SphereGeometry(0.31, 22, 16), 0x2f8f9f, [0, 0.31, 0.3])]
  }),

  bigMirror: () => {
    const { mirror } = PIECES.bigMirror;
    const { solid, apart } = buildMirror(mirror);
    const bulbs = row(14, (i) => [
      lit(
        new THREE.SphereGeometry(0.045, 12, 8),
        [i < 7 ? -1.42 : 1.42, 0.45 + (i % 7) * 0.3, 0.1],
        0xfff0cf
      )
    ]);
    return { solid, apart: [...apart, ...bulbs] };
  },
  clothesRail: () => ({
    solid: [
      box([1.9, 0.035, 0.035], [0, 1.72, 0.3], BRASS),
      ...[-0.93, 0.93].flatMap((x) => [
        box([0.04, 1.72, 0.04], [x, 0.86, 0.3], BRASS),
        box([0.05, 0.05, 0.55], [x, 0.03, 0.3], BRASS)
      ]),
      ...row(11, (i) => {
        const [x, height] = [-0.78 + i * 0.156, 0.7 + ((i * 3) % 4) * 0.1];
        const color = CLOTHES[(i * 5) % CLOTHES.length];
        return [
          box([0.08, height, 0.42], [x, 1.62 - height / 2, 0.3], color),
          box([0.01, 0.08, 0.01], [x, 1.67, 0.3], METAL)
        ];
      }),
      ...row(4, (i) => [box([0.2, 0.09, 0.28], [-0.6 + i * 0.4, 0.05, 0.3], CLOTHES[i + 2])])
    ]
  }),
  hats: () => ({
    solid: [
      ...[0.7, 1.2, 1.7].map((y) => box([1.5, 0.04, 0.36], [0, y, 0.19], WOOD)),
      ...row(9, (i) => {
        const [x, y] = [-0.48 + (i % 3) * 0.48, [0.72, 1.22, 1.72][Math.floor(i / 3)]];
        const color = CLOTHES[(i * 3) % CLOTHES.length];
        return [
          cylinder(0.18, 0.18, 0.02, [x, y + 0.01, 0.2], color),
          cylinder(0.1, 0.115, i % 2 === 0 ? 0.2 : 0.11, [x, y + 0.09, 0.2], color)
        ];
      })
    ]
  }),
  pouf: () => {
    const pouf = buildPouf(0x7443b0);
    pouf.position.z = 0.32;
    return { solid: [pouf] };
  }
};

export const buildPiece = (name: PieceName): Built => BUILDERS[name]();
