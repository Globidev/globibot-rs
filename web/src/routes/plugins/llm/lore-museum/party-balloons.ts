// Balloons of New Year's Eve: bunches in the house and on the terrace, and an arch around the door
// between them, with the year. With what's there for Christmas, not instead of it
import * as THREE from 'three';
import { mesh } from './accessories';
import { at, instances, pick, range } from './christmas';
import { mergeBoxes } from './furniture';
import { TERRACE_DOOR, HOUSE } from './house';
import { place } from './living-room';

const [GOLD, SILVER] = [0xf2b632, 0xd5dbe6];
const COLORS = [GOLD, SILVER, GOLD, 0xfff0c4, SILVER, 0xf7cf6a];

/** Next to where people walk: they're not solid */
export const BUNCHES: { x: number; z: number; height: number }[] = [
  // Around the dance floor
  { x: -4.1, z: 1.4, height: 2.7 },
  { x: 6.8, z: 0.7, height: 2.7 },
  { x: 4.1, z: 6.7, height: 2.8 },
  // On the terrace
  { x: -5.2, z: 15.9, height: 2.6 },
  { x: 6.4, z: 15.9, height: 2.4 },
  { x: -16, z: 44.2, height: 2.3 },
  { x: -8, z: 44.2, height: 2.6 },
  { x: 14, z: 44.2, height: 2.4 },
  { x: 19, z: 44.2, height: 2.7 }
];

const shine = () =>
  new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.15, emissive: 0x33270f });
const balloon = () => new THREE.SphereGeometry(1, 18, 14).scale(1, 1.18, 1);

function buildBunch({ x, z, height }: (typeof BUNCHES)[number], bunch: number) {
  const balloons = range(7, (i) => {
    const angle = i * 2.4 + bunch;
    const away = i === 0 ? 0 : 0.27;
    return {
      at: at(away * Math.cos(angle), height + 0.17 * (i % 3), away * Math.sin(angle)),
      size: 0.19 + 0.05 * pick(bunch * 10 + i),
      color: COLORS[(i + bunch) % COLORS.length]
    };
  });
  const strings = balloons.map(({ at: end, size }) => {
    const from = at(0, 0.1, 0);
    const to = end.clone().setY(end.y - size);
    const string = mesh(
      new THREE.CylinderGeometry(0.004, 0.004, from.distanceTo(to), 4),
      0xd8d2c0,
      from.clone().lerp(to, 0.5).toArray()
    );
    string.quaternion.setFromUnitVectors(at(0, 1, 0), to.sub(from).normalize());
    return string;
  });
  const weight = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 12), GOLD, [0, 0.06, 0]);
  const tied = mergeBoxes([...strings, weight]);
  tied.raycast = () => {};
  return place({ x, y: 0, z, rotationY: 0 }, [instances(balloon(), shine(), balloons), tied]);
}

/** Around the door, on the side of the terrace */
function buildArch() {
  const side = TERRACE_DOOR.right + 0.2;
  const [straight, round] = [3, 1];
  const along = [
    ...range(15, (i) => at(-side, (i / 15) * straight, 0)),
    ...range(39, (i) => {
      const angle = Math.PI * (1 - i / 38);
      return at(side * Math.cos(angle), straight + round * Math.sin(angle), 0);
    }),
    ...range(15, (i) => at(side, straight - ((i + 1) / 15) * straight, 0))
  ];
  const balloons = along.flatMap((spot, i) =>
    range(3, (j) => {
      const angle = (j / 3) * 2 * Math.PI + i * 0.9;
      return {
        // Towards the glass and the terrace, and over the way through only a bit
        at: spot
          .clone()
          .add(at(0.1 * Math.cos(angle), 0.1 * Math.cos(angle) + 0.12, 0.13 * Math.sin(angle))),
        size: 0.11 + 0.08 * pick(i * 3 + j + 0.4),
        color: COLORS[Math.floor(pick(i * 3 + j) * COLORS.length)]
      };
    })
  );
  return instances(balloon(), shine(), balloons);
}

/** The lines of each digit, 0.56 wide and 1 high, from its bottom left */
type Line = [number, number][];
const SIX: Line = [
  [0.45, 1],
  [0.12, 0.6],
  [0.03, 0.25],
  [0.28, 0],
  [0.53, 0.27],
  [0.28, 0.52],
  [0.06, 0.3]
];
const DIGITS: Line[][] = [
  [range(17, (i) => [0.28 + 0.26 * Math.sin(i * 0.3927), 0.5 + 0.5 * Math.cos(i * 0.3927)])],
  [
    [
      [0.08, 0.75],
      [0.32, 1]
    ],
    [
      [0.32, 1],
      [0.32, 0]
    ]
  ],
  [
    [
      [0.04, 0.74],
      [0.12, 0.94],
      [0.3, 1],
      [0.48, 0.9],
      [0.5, 0.68],
      [0.32, 0.38],
      [0.03, 0]
    ],
    [
      [0.03, 0],
      [0.55, 0]
    ]
  ],
  [
    [
      [0.05, 0.9],
      [0.3, 1],
      [0.5, 0.75],
      [0.25, 0.53]
    ],
    [
      [0.25, 0.53],
      [0.54, 0.28],
      [0.28, 0],
      [0.03, 0.1]
    ]
  ],
  [
    [
      [0.4, 0],
      [0.4, 1]
    ],
    [
      [0.4, 1],
      [0.02, 0.3]
    ],
    [
      [0.02, 0.3],
      [0.56, 0.3]
    ]
  ],
  [
    [
      [0.5, 1],
      [0.1, 1]
    ],
    [
      [0.1, 1],
      [0.07, 0.57]
    ],
    [
      [0.07, 0.57],
      [0.35, 0.62],
      [0.54, 0.32],
      [0.3, 0],
      [0.03, 0.08]
    ]
  ],
  [SIX],
  [
    [
      [0.03, 1],
      [0.54, 1]
    ],
    [
      [0.54, 1],
      [0.2, 0]
    ]
  ],
  [
    [
      [0.28, 0.53],
      [0.06, 0.77],
      [0.28, 1],
      [0.5, 0.77],
      [0.28, 0.53]
    ],
    [
      [0.28, 0.53],
      [0.02, 0.26],
      [0.28, 0],
      [0.54, 0.26],
      [0.28, 0.53]
    ]
  ],
  [SIX.map(([x, y]) => [0.56 - x, 1 - y])]
];

/** Of foil, like the ones people hold by the hand */
function buildYear(year: number) {
  const height = 0.78;
  const thick = 0.1;
  const step = 0.72 * height + 2 * thick;
  return [...String(year)].flatMap((digit, i, { length }) =>
    DIGITS[Number(digit)].flatMap((line) => {
      const points = line.map(([x, y]) =>
        at((x - 0.28) * height + (i - (length - 1) / 2) * step, y * height, 0)
      );
      const tube = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),
        6 * points.length,
        thick,
        12
      );
      return [
        mesh(tube, GOLD, [0, 0, 0]),
        ...[points[0], points[points.length - 1]].map((end) =>
          mesh(new THREE.SphereGeometry(thick, 14, 10), GOLD, end.toArray())
        )
      ];
    })
  );
}

export function createBalloons(year: number) {
  const bunches = BUNCHES.map(buildBunch);
  const arch = buildArch();
  arch.position.set(0, 0, HOUSE.south + 0.3);
  const digits = mergeBoxes(buildYear(year));
  digits.material.roughness = 0.2;
  // It's dark under the roof
  digits.material.emissive.setHex(0x6b4708);
  digits.raycast = () => {};
  digits.position.set(0, 4.22, HOUSE.south + 0.62);
  const group = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [...bunches, arch, digits]);
  return {
    group,
    /** `clock` is in seconds, 0 for nothing to move */
    update(clock: number) {
      bunches.forEach(({ rotation }, i) => {
        rotation.x = 0.02 * Math.sin(clock * 0.9 + i * 2);
        rotation.z = 0.025 * Math.sin(clock * 0.7 + i);
      });
    }
  };
}
