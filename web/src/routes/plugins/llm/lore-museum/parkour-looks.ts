// What people climb on the parkour of the arena looks like: each stage of the tower is another place,
// with something big in its middle. Only looks: what they stand on is in `parkour.ts`, whose tops stay
// flat and as wide as they are there
import * as THREE from 'three';
import { buildDoner, mesh } from './accessories';
import { atNight } from './city-life';
import { box } from './furniture';
import { buildNeon, cylinder } from './living-room';
import {
  BETWEEN,
  CHIMNEYS,
  COURSE,
  CUSHIONS,
  FIRST,
  HOPS,
  LAST,
  MIDDLE,
  MOVERS,
  SMALL,
  TOP,
  WALLS,
  type Piece
} from './parkour';

/** From the middle of its top, for how wide it is along x and z. What's under it is a bit narrower,
 * for its edge to glow */
type Look = (wide: number, deep: number) => THREE.Object3D[];
type Parts = THREE.Object3D[];

const THICK = 0.4;
const [WHITE, BLACK, STEEL, WOOD] = [0xf4f4f5, 0x18181b, 0xa1a8b3, 0xb07a45];

const slab = (wide: number, deep: number, color: number, thick = THICK, from = 0) =>
  box([wide, thick, deep], [0, -from - thick / 2, 0], color);
/** Painted on the top */
const paint = (
  [wide, deep]: [number, number],
  [x, z]: [number, number],
  color: number,
  height = 0.015
) => box([wide, height, deep], [x, height / 2, z], color);
const disc = (radius: number, [x, z]: [number, number], color: number, height = 0.015) =>
  cylinder(radius, radius, height, [x, height / 2, z], color);
const turned = (parts: Parts, angle: number) => {
  const group = new THREE.Group();
  group.add(...parts);
  group.rotation.y = angle;
  return group;
};
/** The same on its four sides: how long each is, and how far from the middle */
const onSides = (wide: number, deep: number, build: (side: number, out: number) => Parts) =>
  [0, 1, 2, 3].map((i) =>
    turned(i % 2 === 0 ? build(wide, deep / 2) : build(deep, wide / 2), (i * Math.PI) / 2)
  );
const edge = (wide: number, deep: number, line: number, color: number): Parts => [
  ...[-1, 1].map((side) => paint([wide, line], [0, side * (deep / 2 - line / 2)], color)),
  ...[-1, 1].map((side) => paint([line, deep - 2 * line], [side * (wide / 2 - line / 2), 0], color))
];
const checkers =
  (light: number, dark: number, tile = 0.5): Look =>
  (wide, deep) => {
    const [columns, rows] = [wide, deep].map((size) => Math.max(Math.round(size / tile), 1));
    const [w, d] = [wide / columns, deep / rows];
    return [
      slab(wide, deep, light),
      ...Array.from({ length: columns * rows }, (_, i) => [i % columns, Math.floor(i / columns)])
        .filter(([column, row]) => (column + row) % 2 === 1)
        .map(([column, row]) =>
          paint([w, d], [(column + 0.5) * w - wide / 2, (row + 0.5) * d - deep / 2], dark, 0.01)
        )
    ];
  };

/** To come back to: green all around, everywhere */
const ledge =
  (floor: Look): Look =>
  (wide, deep) => [
    ...floor(wide, deep),
    ...edge(wide, deep, 0.14, 0x22c55e).map((side) => {
      side.scale.y = 1.6;
      return side;
    })
  ];

// To bounce on, yellow everywhere
const cushion: Look = (wide, deep) => {
  const button = (x: number, z: number) => disc(0.08, [x, z], 0xb45309, 0.03);
  const [x, z] = [wide / 4, deep / 4];
  return [
    slab(wide, deep, 0xfacc15, 0.34, 0.03),
    slab(wide - 0.12, deep - 0.12, 0xfde047, 0.05),
    ...edge(wide, deep, 0.09, 0xf59e0b),
    button(0, 0),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => button(a * x, b * z))),
    // Its spring
    ...Array.from({ length: 4 }, (_, i) => {
      const ring = mesh(new THREE.TorusGeometry(wide * 0.26, 0.06, 6, 18), STEEL, [
        0,
        -0.52 - i * 0.2,
        0
      ]);
      ring.rotation.x = Math.PI / 2 + 0.12;
      return ring;
    }),
    cylinder(wide * 0.32, wide * 0.32, 0.1, [0, -1.3, 0], 0x52525b)
  ];
};

// The practice course
const crate: Look = (wide, deep) => [
  slab(wide, deep, WOOD),
  ...[-0.32, 0, 0.32].map((at) => paint([wide - 0.24, 0.03], [0, at * deep], 0x6b4423)),
  ...edge(wide, deep, 0.12, 0x8a5a2e),
  slab(wide - 0.2, deep - 0.2, 0x9a6636, 0.9, THICK),
  ...onSides(wide, deep, (side, out) => {
    const plank = box([0.16, 1.1, 0.05], [0, -THICK - 0.45, out - 0.09], 0x7a4b24);
    plank.rotation.z = 0.9;
    return [plank];
  })
];
const mat: Look = (wide, deep) => [
  slab(wide, deep, 0xdb2777),
  ...edge(wide, deep, 0.1, 0xfbcfe8),
  paint([wide * 0.5, 0.12], [0, 0], 0xfbcfe8),
  paint([0.12, deep * 0.5], [0, 0], 0xfbcfe8)
];
const lift: Look = (wide, deep) => [
  slab(wide, deep, 0x334155),
  ...edge(wide, deep, 0.16, 0x22d3ee),
  slab(wide * 0.6, deep * 0.6, 0x1e293b, 0.35, THICK),
  ...onSides(wide, deep, (side, out) => [
    cylinder(0.22, 0.12, 0.3, [side * 0.32, -THICK - 0.2, side * 0.32], 0x67e8f9)
  ])
];

// The kitchen
const board: Look = (wide, deep) => [
  slab(wide, deep, 0xc98d4e),
  ...edge(wide, deep, 0.08, 0x8f5c2c),
  ...[-0.25, 0.25].map((at) => paint([wide - 0.2, 0.02], [0, at * deep], 0xa56e38)),
  // Sliced tomatoes, and what they were sliced with
  ...[0, 1, 2].flatMap((i) => [
    disc(0.17, [-wide * 0.3 + i * 0.24, -deep * 0.3], 0xdc2626, 0.02 + i * 0.008),
    disc(0.12, [-wide * 0.3 + i * 0.24, -deep * 0.3], 0xf87171, 0.026 + i * 0.008)
  ]),
  paint([wide * 0.42, 0.13], [wide * 0.05, deep * 0.32], 0xe5e7eb, 0.02),
  paint([wide * 0.2, 0.09], [wide * 0.34, deep * 0.32], BLACK, 0.03)
];
const stove: Look = (wide, deep) => [
  slab(wide, deep, 0x27272a),
  ...edge(wide, deep, 0.06, STEEL),
  ...[-1, 1].flatMap((a) =>
    [-1, 1].flatMap((b) => {
      const at: [number, number] = [(a * wide) / 4, (b * deep) / 4];
      const color = a === b ? 0xff5a2a : 0x52525b;
      return [disc(wide * 0.17, at, color), disc(wide * 0.1, at, 0x27272a, 0.02)];
    })
  ),
  slab(wide - 0.14, deep - 0.14, 0xe5e7eb, 1.1, THICK),
  ...onSides(wide, deep, (side, out) => [
    box([side * 0.62, 0.5, 0.04], [0, -1.05, out - 0.06], 0x27272a),
    box([side * 0.5, 0.34, 0.04], [0, -1.05, out - 0.045], 0xffa94d),
    ...[-0.3, -0.1, 0.1, 0.3].map((x) =>
      box([0.1, 0.1, 0.08], [x * side, -0.6, out - 0.04], 0x3f3f46)
    )
  ])
];
const toast: Look = (wide, deep) => [
  slab(wide, deep, 0x9a5b22),
  paint([wide - 0.2, deep - 0.2], [0, 0], 0xf0c987, 0.01),
  ...Array.from({ length: 9 }, (_, i) =>
    paint(
      [0.12, 0.1],
      [
        ((i * 0.37) % 1) * (wide - 0.5) - wide / 2 + 0.25,
        ((i * 0.61) % 1) * (deep - 0.5) - deep / 2 + 0.25
      ],
      0xd9a55c
    )
  )
];
const toaster: Look = (wide, deep) => [
  slab(wide, deep, 0xd4d8de),
  ...[-0.2, 0.2].flatMap((at) => [
    paint([wide * 0.74, 0.24], [0, at * deep], BLACK, 0.01),
    paint([wide * 0.62, 0.12], [0, at * deep], 0xe0a35a, 0.03)
  ]),
  slab(wide - 0.12, deep - 0.12, 0xbfc5ce, 0.8, THICK),
  slab(wide, deep, BLACK, 0.12, THICK + 0.8),
  ...onSides(wide, deep, (side, out) => [box([0.24, 0.1, 0.16], [0, -0.7, out], BLACK)])
];
const fryer: Look = (wide, deep) => [
  slab(wide, deep, 0x27272a),
  disc(wide * 0.3, [0, 0], 0x3f3f46),
  ...[0, 1, 2].map((i) => paint([wide * 0.4, 0.05], [0, (i - 1) * 0.16], BLACK, 0.022)),
  slab(wide - 0.12, deep - 0.12, BLACK, 1.3, THICK),
  ...onSides(wide, deep, (side, out) => [
    box([side * 0.3, 0.2, 0.04], [0, -0.62, out - 0.05], 0xff7a1a),
    box([side * 0.74, 0.55, 0.05], [0, -1.2, out - 0.05], 0x3f3f46),
    box([0.14, 0.14, 0.32], [0, -1.15, out + 0.05], STEEL)
  ])
];
const tray: Look = (wide, deep) => {
  const doner = buildDoner();
  doner.scale.setScalar(5.5);
  doner.position.y = -THICK - 1.35;
  return [slab(wide, deep, 0xb91c1c), ...edge(wide, deep, 0.1, 0xfca5a5), doner];
};

// The neon strip
const neonPad =
  (color: number): Look =>
  (wide, deep) => [
    slab(wide, deep, 0x14141f),
    ...[0.94, 0.62, 0.3].flatMap((share) => edge(wide * share, deep * share, 0.07, color)),
    slab(wide * 0.5, deep * 0.5, 0x1f1f2e, 0.25, THICK),
    slab(wide * 0.36, deep * 0.36, color, 0.08, THICK + 0.25)
  ];

// The station
const trainCar: Look = (wide, deep) => [
  slab(wide, deep, 0xcbd5e1),
  ...[-0.3, 0.3].map((at) => paint([wide - 0.2, 0.06], [0, at * deep], 0x94a3b8)),
  paint([wide * 0.3, deep * 0.24], [0, 0], 0x64748b, 0.03),
  slab(wide - 0.12, deep - 0.12, 0x2563eb, 1.5, THICK),
  slab(wide - 0.06, deep - 0.06, WHITE, 0.14, THICK + 0.95),
  ...onSides(wide, deep, (side, out) => [
    ...[-0.3, 0.3].map((x) =>
      box([side * 0.26, 0.6, 0.04], [x * side, -0.85, out - 0.05], 0xffe8a3)
    ),
    box([side * 0.2, 1.15, 0.04], [0, -1.12, out - 0.05], 0x1e40af)
  ]),
  ...[-1, 1].flatMap((x) =>
    [-1, 1].map((z) => {
      const wheel = cylinder(0.26, 0.26, 0.16, [x * wide * 0.28, -2, z * deep * 0.38], 0x27272a);
      wheel.rotation.x = Math.PI / 2;
      return wheel;
    })
  )
];
const luggage =
  (color: number): Look =>
  (wide, deep) => [
    slab(wide, deep, color, 0.9),
    ...[-0.28, 0.28].flatMap((at) => [
      paint([0.16, deep], [at * wide, 0], 0x5b3412, 0.02),
      ...[-1, 1].map((side) =>
        box([0.16, 0.9, 0.03], [at * wide, -0.45, (side * deep) / 2], 0x5b3412)
      )
    ]),
    // Where it has been
    disc(0.22, [0, -deep * 0.2], 0xfde047),
    paint([0.36, 0.24], [0.05, deep * 0.22], 0x38bdf8)
  ];
const platform: Look = (wide, deep) => [
  slab(wide, deep, 0x9ca3af),
  ...edge(wide - 0.24, deep - 0.24, 0.12, 0xfacc15),
  slab(wide - 0.3, deep - 0.3, 0x6b7280, 0.3, THICK)
];

// The music room
const whiteKey: Look = (wide, deep) => [
  slab(wide, deep, 0xfafaf5, 0.5),
  slab(wide - 0.14, deep - 0.14, 0xb91c1c, 0.12, 0.5),
  slab(wide - 0.2, deep - 0.2, WOOD, 0.5, 0.62)
];
const blackKey: Look = (wide, deep) => [
  slab(wide, deep, 0x26262b, 0.6),
  ...edge(wide, deep, 0.05, 0x52525b),
  slab(wide - 0.16, deep - 0.16, 0xb91c1c, 0.12, 0.6)
];
const facing = (radius: number, y: number, z: number, color: number) => {
  const cone = cylinder(radius, radius, 0.06, [0, y, z], color);
  cone.rotation.x = Math.PI / 2;
  return cone;
};
const speaker: Look = (wide, deep) => [
  slab(wide, deep, 0x27272a),
  ...edge(wide, deep, 0.07, 0x71717a),
  slab(wide - 0.08, deep - 0.08, BLACK, 1.5, THICK),
  ...onSides(wide, deep, (side, out) => [
    facing(side * 0.2, -0.75, out - 0.05, 0x9ca3af),
    facing(side * 0.12, -0.75, out - 0.03, 0x3f3f46),
    facing(side * 0.33, -1.38, out - 0.05, 0x9ca3af),
    facing(side * 0.24, -1.38, out - 0.03, 0x3f3f46)
  ])
];
const drumPads: Look = (wide, deep) => [
  slab(wide, deep, 0x3f3f46),
  ...Array.from({ length: 9 }, (_, i) =>
    paint(
      [wide * 0.26, deep * 0.26],
      [((i % 3) - 1) * wide * 0.31, (Math.floor(i / 3) - 1) * deep * 0.31],
      [0xf472b6, 0xa78bfa, 0x38bdf8, 0x4ade80, 0xfb923c][(i * 2) % 5]
    )
  )
];
const cassette: Look = (wide, deep) => [
  slab(wide, deep, 0xf59e0b),
  paint([wide * 0.8, deep * 0.5], [0, -deep * 0.1], WHITE),
  ...[-0.2, 0.2].flatMap((x) => [
    disc(wide * 0.12, [x * wide, -deep * 0.1], BLACK, 0.025),
    disc(wide * 0.05, [x * wide, -deep * 0.1], WHITE, 0.035)
  ]),
  paint([wide * 0.5, deep * 0.14], [0, deep * 0.36], 0x7c2d12)
];
/** Its keys next to each other along x */
const keyboard: Look = (wide, deep) => {
  const count = Math.round(wide / 0.62);
  const key = wide / count;
  return [
    slab(wide, deep, 0xfafaf5),
    ...Array.from({ length: count - 1 }, (_, i) =>
      paint([0.03, deep], [(i + 1) * key - wide / 2, 0], 0x71717a, 0.008)
    ),
    ...Array.from({ length: count - 1 }, (_, i) => i)
      .filter((i) => i % 7 !== 2 && i % 7 !== 6)
      .map((i) =>
        paint([key * 0.55, deep * 0.58], [(i + 1) * key - wide / 2, -deep * 0.21], BLACK, 0.02)
      ),
    slab(wide - 0.2, deep - 0.2, 0x3b1f14, 0.7, THICK)
  ];
};
const amplifier: Look = (wide, deep) => [
  ...checkers(0x4c1d95, 0x5b21b6)(wide, deep),
  slab(wide - 0.16, deep - 0.16, 0x1c1917, 1.8, THICK),
  ...onSides(wide, deep, (side, out) => [
    box([side * 0.8, 1.05, 0.05], [0, -1.55, out - 0.09], 0x8b7355),
    ...[-3, -2, -1, 0, 1, 2, 3].map((i) =>
      box([0.12, 0.12, 0.1], [i * 0.3, -0.72, out - 0.06], 0xfde68a)
    )
  ])
];

// Space
const rock: Look = (wide, deep) => {
  const under = mesh(new THREE.SphereGeometry(wide * 0.5, 7, 5), 0x78716c, [
    0,
    -THICK - wide * 0.3,
    0
  ]);
  under.scale.set(0.98, 0.9, (0.98 * deep) / wide);
  return [
    slab(wide, deep, 0xa8a29e),
    disc(wide * 0.16, [-wide * 0.2, -deep * 0.18], 0x78716c),
    disc(wide * 0.1, [wide * 0.24, deep * 0.05], 0x78716c),
    disc(wide * 0.07, [-wide * 0.1, deep * 0.3], 0x78716c),
    under
  ];
};
const satellite: Look = (wide, deep) => [
  slab(wide, deep, 0x1d4ed8),
  ...[-0.25, 0, 0.25].flatMap((at) => [
    paint([wide, 0.03], [0, at * deep], 0x93c5fd),
    paint([0.03, deep], [at * wide, 0], 0x93c5fd, 0.016)
  ]),
  ...edge(wide, deep, 0.06, 0xe5e7eb),
  slab(wide * 0.5, deep * 0.5, 0xd4a017, 0.9, THICK),
  cylinder(0.05, 0.05, 0.6, [0, -THICK - 1.2, 0], STEEL),
  cylinder(0.12, 0.45, 0.25, [0, -THICK - 1.5, 0], WHITE)
];
const shuttle: Look = (wide, deep) => [
  slab(wide, deep, 0xe5e7eb),
  ...edge(wide, deep, 0.14, 0x22d3ee),
  cylinder(wide * 0.46, wide * 0.3, 0.5, [0, -THICK - 0.25, 0], STEEL),
  cylinder(wide * 0.2, wide * 0.12, 0.3, [0, -THICK - 0.6, 0], 0x22d3ee)
];
const landingPad: Look = (wide, deep) => [
  slab(wide, deep, 0x3f3f46, 0.6),
  ...edge(wide, deep, 0.25, 0xf97316),
  disc(3, [0, 0], 0xf97316, 0.01),
  disc(2.8, [0, 0], 0x52525b, 0.015),
  slab(wide - 1, deep - 1, 0x27272a, 0.4, 0.6)
];

/** A guitar's, or padded on the practice course. `rising` is their height, `thick` along x */
function buildWall({ left, right, north, south, bottom, top }: Piece, isGuitar: boolean): Parts {
  const [thick, deep, rising] = [right - left, south - north, top - bottom];
  const onFaces = (size: [number, number], y: number, z: number, color: number, out = 0.015) =>
    [-1, 1].map((side) =>
      box([out, size[0], size[1]], [(side * (thick + out)) / 2, y - rising / 2, z], color)
    );
  if (!isGuitar) {
    return [
      box([thick, rising, deep], [0, -rising / 2, 0], 0x7e22ce),
      ...[-1, 0, 1].flatMap((i) =>
        onFaces([rising - 0.2, deep / 3 - 0.1], 0, (i * deep) / 3, 0xa855f7)
      )
    ];
  }
  const frets = Math.floor(rising / 0.55);
  return [
    box([thick, rising, deep], [0, -rising / 2, 0], 0x5b3418),
    ...Array.from({ length: frets }, (_, i) =>
      onFaces([0.06, deep], rising / 2 - (i + 0.5) * (rising / frets), 0, 0xd4d8de, 0.025)
    ).flat(),
    ...[1, 3, 5].flatMap((i) =>
      i < frets ? onFaces([0.2, 0.2], rising / 2 - i * (rising / frets), 0, 0xfafaf5) : []
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      onFaces([rising, 0.025], 0, ((i - 2.5) * deep) / 6.6, 0xf5deb3, 0.045)
    ).flat()
  ];
}

const START_FLOOR = checkers(0x166534, 0x15803d);
/** One look after the other, for each part of the way. Cushions and ledges are the same everywhere, but
 * for the floor of these */
const PLACES: { pieces: Piece[]; looks: Look[]; floor: Look }[] = [
  { pieces: COURSE.slice(0, 4), looks: [crate], floor: START_FLOOR },
  { pieces: COURSE.slice(4, 7), looks: [mat], floor: START_FLOOR },
  { pieces: COURSE.slice(7), looks: [crate, lift, crate], floor: checkers(WHITE, 0xef4444) },
  {
    pieces: FIRST,
    looks: [board, stove, toast, fryer, tray, toaster],
    floor: checkers(0x312e81, 0x1e1b4b)
  },
  {
    pieces: HOPS,
    looks: [neonPad(0xec4899), neonPad(0x22d3ee), neonPad(0xa78bfa)],
    floor: checkers(0x7c2d12, 0x9a3412)
  },
  { pieces: CUSHIONS, looks: [], floor: checkers(0x9ca3af, 0x6b7280) },
  {
    pieces: MOVERS,
    looks: [trainCar, luggage(0xb45309), trainCar, platform, trainCar, trainCar, luggage(0x0f766e)],
    floor: checkers(0x4c1d95, 0x5b21b6)
  },
  { pieces: SMALL, looks: [whiteKey, blackKey, speaker, whiteKey, drumPads], floor: amplifier },
  { pieces: CHIMNEYS.map(({ from }) => from), looks: [keyboard], floor: amplifier },
  { pieces: CHIMNEYS.map(({ to }) => to), looks: [], floor: amplifier },
  { pieces: BETWEEN, looks: [speaker, cassette, whiteKey, blackKey, drumPads], floor: amplifier },
  { pieces: LAST, looks: [rock, rock, satellite, satellite, shuttle, rock], floor: rock },
  { pieces: [TOP], looks: [], floor: landingPad }
];

const at = (piece: Piece, parts: Parts) => {
  const group = new THREE.Group();
  group.add(...parts);
  group.position.set((piece.left + piece.right) / 2, piece.top, (piece.north + piece.south) / 2);
  return group;
};

/** What each piece looks like, where it is */
export const LOOKS = new Map<Piece, () => THREE.Object3D>([
  ...PLACES.flatMap(({ pieces, looks, floor }) =>
    pieces.map((piece, i): [Piece, () => THREE.Object3D] => {
      const look = piece.bounce ? cushion : piece.isLedge ? ledge(floor) : looks[i % looks.length];
      return [piece, () => at(piece, look(piece.right - piece.left, piece.south - piece.north))];
    })
  ),
  ...[WALLS, ...CHIMNEYS.map(({ walls }) => walls)].flatMap((walls, i) =>
    walls.map((wall): [Piece, () => THREE.Object3D] => [
      wall,
      () => at(wall, buildWall(wall, i > 0))
    ])
  )
]);

/** Over the ledge before each stage, towards who gets there */
const SIGNS: { name: string; color: string; before: Piece[]; first: Piece }[] = [
  { name: 'KITCHEN', color: '#fb923c', before: COURSE, first: FIRST[0] },
  { name: 'NEON STRIP', color: '#ec4899', before: FIRST, first: HOPS[0] },
  { name: 'LOUNGE', color: '#facc15', before: HOPS, first: CUSHIONS[0] },
  { name: 'STATION', color: '#38bdf8', before: CUSHIONS, first: MOVERS[0] },
  { name: 'MUSIC ROOM', color: '#a78bfa', before: MOVERS, first: SMALL[0] },
  { name: 'SPACE', color: '#7dffb0', before: [CHIMNEYS[1].to], first: LAST[0] }
];
export const buildStageSigns = () =>
  SIGNS.map(({ name, color, before, first }) => {
    const on = before[before.length - 1];
    const sign = buildNeon(name, 4.6, color, '#ffffff');
    const [x, z] = [(on.left + on.right) / 2, (on.north + on.south) / 2];
    const [nextX, nextZ] = [(first.left + first.right) / 2, (first.north + first.south) / 2];
    sign.position.set(x, on.top + 3.1, z);
    sign.rotation.y = Math.atan2(x - nextX, z - nextZ);
    return sign;
  });

/** In the middle of each stage, too far to jump to. They turn */
function buildLandmarks(): { height: number; parts: Parts; brightness?: number }[] {
  const middleOf = (pieces: Piece[]) => (pieces[0].top + pieces[pieces.length - 1].top) / 2;
  const ball = (radius: number, y: number, color: number) =>
    mesh(new THREE.SphereGeometry(radius, 20, 14), color, [0, y, 0]);
  const ring = (radius: number, thick: number, color: number) =>
    mesh(new THREE.TorusGeometry(radius, thick, 8, 40), color, [0, 0, 0]);
  const flat = (part: THREE.Object3D, tilt = 0) => {
    part.rotation.x = Math.PI / 2 + tilt;
    return part;
  };
  const fries = Array.from({ length: 22 }, (_, i) => {
    const [angle, far] = [i * 2.4, 0.35 + (i % 5) * 0.32];
    const fry = box(
      [0.26, 2.2, 0.26],
      [Math.cos(angle) * far, 1.3 + (i % 3) * 0.3, Math.sin(angle) * far],
      i % 2 === 0 ? 0xfbbf24 : 0xf59e0b
    );
    fry.rotation.set(Math.sin(angle) * 0.25, angle, -Math.cos(angle) * 0.25);
    return fry;
  });
  const clock = [-1, 1].flatMap((side) => {
    const face = turned(
      [
        flat(cylinder(2.3, 2.3, 0.1, [0, 0, 0.3], WHITE)),
        ...Array.from({ length: 12 }, (_, i) => {
          const angle = (i * Math.PI) / 6;
          const mark = box(
            [0.12, 0.4, 0.05],
            [Math.sin(angle) * 1.95, Math.cos(angle) * 1.95, 0.38],
            BLACK
          );
          mark.rotation.z = -angle;
          return mark;
        }),
        // Always time for a doner
        box([0.18, 1.2, 0.05], [0, 0.55, 0.4], BLACK),
        box([1.6, 0.12, 0.05], [0.75, 0, 0.42], 0xdc2626)
      ],
      side === 1 ? 0 : Math.PI
    );
    return [face];
  });
  return [
    // Fresh out of an air fryer
    { height: middleOf(FIRST), parts: [cylinder(2.1, 1.5, 2.6, [0, -0.7, 0], 0xdc2626), ...fries] },
    {
      height: middleOf(HOPS) + 1,
      brightness: 1.5,
      parts: [ring(3, 0.12, 0xec4899), ring(2.4, 0.12, 0x22d3ee), ring(1.8, 0.12, 0xa78bfa)].map(
        (part, i) => {
          part.rotation.set(i * 1.05, i * 0.7, 0);
          return part;
        }
      )
    },
    // A lava lamp, like the one of the lounge
    {
      height: middleOf(CUSHIONS),
      parts: [
        cylinder(1, 1.7, 1.2, [0, -3, 0], STEEL),
        cylinder(0.9, 1.5, 4.8, [0, 0, 0], 0x6d28d9),
        cylinder(0.6, 0.9, 0.7, [0, 2.75, 0], STEEL),
        ...[
          [0.75, -1.6, 0.8],
          [0.6, 0.1, -0.8],
          [0.45, 1.5, 0.7]
        ].map(([radius, y, x]) => {
          const blob = ball(radius, y, 0xfb7185);
          blob.position.x = x;
          return blob;
        })
      ]
    },
    {
      height: middleOf(MOVERS),
      parts: [flat(cylinder(2.6, 2.6, 0.6, [0, 0, 0], 0x1e3a8a)), ...clock]
    },
    // A record
    {
      height: (SMALL[0].top + BETWEEN[BETWEEN.length - 1].top) / 2,
      parts: [
        flat(cylinder(3, 3, 0.12, [0, 0, 0], BLACK)),
        flat(cylinder(1.1, 1.1, 0.18, [0, 0, 0], 0xf97316)),
        flat(cylinder(0.14, 0.14, 0.22, [0, 0, 0], WHITE)),
        ...[1.5, 1.9, 2.3, 2.7].flatMap((radius) =>
          [-1, 1].map((side) => {
            const groove = ring(radius, 0.02, 0x52525b);
            groove.position.z = side * 0.06;
            return groove;
          })
        )
      ]
    },
    {
      height: middleOf(LAST) - 1,
      parts: [
        ball(2, 0, 0xe0a458),
        ...[0.7, -0.5].map((y) => {
          const band = flat(ring(Math.sqrt(4 - y * y) - 0.05, 0.12, 0xb45309));
          band.position.y = y;
          return band;
        }),
        ...[2.7, 3.1].map((radius, i) => {
          const part = flat(ring(radius, 0.16, i === 0 ? 0xf5deb3 : 0xc4a882), 0.35);
          part.scale.z = 0.25;
          return part;
        })
      ]
    }
  ];
}

export function createLandmarks() {
  const group = new THREE.Group();
  const landmarks = buildLandmarks().map(({ height, parts, brightness = 1.1 }) => {
    const landmark = atNight(parts, brightness);
    landmark.position.set(MIDDLE.x, height, MIDDLE.z);
    group.add(landmark);
    return landmark;
  });
  return {
    group,
    update(now: number) {
      landmarks.forEach((landmark, i) => {
        landmark.rotation.y = (now * (0.15 + 0.03 * i) * (i % 2 === 0 ? 1 : -1)) % (2 * Math.PI);
      });
    }
  };
}
