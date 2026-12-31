// The house at Christmas: a tree with presents and a train, garlands on the ceiling, snow on the
// terrace. Only there when it's the season (`isChristmas`), on every page by itself
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSantaHat, mesh } from './accessories';
import { box, canvasTexture, DETAILS_LAYER, mergeBoxes, newCanvas, setLayer } from './furniture';
import {
  BRIDGE,
  HOUSE,
  HOUSE_HEIGHT,
  PILLAR_SPOTS,
  SNOWMAN,
  STAGE_SPOT,
  MUSIC_ROOM,
  STUDIO,
  TERRACE,
  TERRACE_DOOR,
  TREE
} from './house';
import { buildNeon, cylinder, glow, place, type Moving } from './living-room';
import { madeOf } from './surfaces';

const GREENS = [0x1f5a34, 0x2b6e3f, 0x17462a];
const RED = 0xb91c2c;
const GOLD = 0xb8862f;
const SNOW = 0xf1f5f9;
const LIGHTS = [0xff4d4d, 0xffc53d, 0x4ade80, 0x60a5fa, 0xff7ad9];
const BAUBLES = [0xc81e32, 0xe0b03c, 0x2f7de1, 0x159a62, 0xe8edf5];

/** The same for everyone, from 0 to 1 */
export const pick = (n: number) => {
  const mixed = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
};
type At = THREE.Vector3;
export const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const range = <T>(count: number, make: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i));

/** Many of the same thing, not in the way of clicks */
export function instances(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  things: { at: At; color: number; size?: number; turn?: THREE.Euler }[]
) {
  const result = new THREE.InstancedMesh(geometry, material, things.length);
  const thing = new THREE.Object3D();
  const color = new THREE.Color();
  things.forEach(({ at, color: hex, size = 1, turn }, i) => {
    thing.position.copy(at);
    thing.scale.setScalar(size);
    thing.rotation.copy(turn ?? new THREE.Euler());
    thing.updateMatrix();
    result.setMatrixAt(i, thing.matrix);
    result.setColorAt(i, color.setHex(hex));
  });
  result.raycast = () => {};
  return result;
}

/** Hangs lower in its middle */
const swag = (from: At, to: At, sag: number) =>
  new THREE.QuadraticBezierCurve3(
    from,
    from
      .clone()
      .lerp(to, 0.5)
      .setY(Math.min(from.y, to.y) - 2 * sag),
    to
  );

// Between the beams of the ceiling, which are 4 m apart, from west to east
const HOUSE_ROWS = [-9.5, -3.4, 2.6, 7.6, 12.6];
const STUDIO_ROWS = [2, 7, 12];
// Not above the stage
const MUSIC_ROWS = [4.4, 8.2, 14.5];
const UNDER_BEAMS = HOUSE_HEIGHT - 0.34;

export function garlands(): THREE.Curve<At>[] {
  const spans = (z: number, from: number, count: number) =>
    range(count, (i) =>
      swag(at(from + i * 4, UNDER_BEAMS, z), at(from + i * 4 + 4, UNDER_BEAMS, z), 0.38)
    );
  // Above the jukebox and the mirror
  const pillars = PILLAR_SPOTS.map(
    ({ x, z }) =>
      new THREE.CatmullRomCurve3(
        range(21, (i) => {
          const angle = (i * Math.PI) / 4;
          return at(x + 0.33 * Math.cos(angle), 2.3 + i * 0.135, z + 0.33 * Math.sin(angle));
        })
      )
  );
  const windowZ = HOUSE.south - 0.14;
  const windows = [
    ...range(4, (i) => [MUSIC_ROOM.left + i * 2.75, MUSIC_ROOM.left + (i + 1) * 2.75]),
    ...range(7, (i) => [HOUSE.left + i * 3, HOUSE.left + i * 3 + 3]),
    [TERRACE_DOOR.left, 0],
    [0, TERRACE_DOOR.right],
    ...range(12, (i) => [TERRACE_DOOR.right + i * 3, TERRACE_DOOR.right + i * 3 + 3])
  ].filter(([, to]) => to <= STUDIO.right);
  return [
    ...HOUSE_ROWS.flatMap((z) => spans(z, -20, 10)),
    ...HOUSE_ROWS.map((z) => swag(at(HOUSE.left, UNDER_BEAMS, z), at(-20, UNDER_BEAMS, z), 0.38)),
    ...STUDIO_ROWS.flatMap((z) => spans(z, STUDIO.left, 4)),
    ...MUSIC_ROWS.flatMap((z) => spans(z, MUSIC_ROOM.left, 2)),
    ...MUSIC_ROWS.map((z) =>
      swag(at(MUSIC_ROOM.left + 8, UNDER_BEAMS, z), at(MUSIC_ROOM.right, UNDER_BEAMS, z), 0.3)
    ),
    ...pillars,
    ...windows.map(([from, to]) => swag(at(from, 3.45, windowZ), at(to, 3.45, windowZ), 0.2))
  ];
}

/** Everywhere below the ceiling, but where something else already hangs */
export function hangingSpots(): At[] {
  const isFree = ({ x, z }: At) =>
    // The wall of the LAN hall, the elevator, the stage and the shop of the bossman
    !(Math.abs(x + 8.5) < 1 && z < -4) &&
    !(Math.abs(x - 9.3) < 2.5 && z < -10) &&
    !(Math.abs(x - STAGE_SPOT.x) < 2.6 && Math.abs(z - STAGE_SPOT.z) < 3.2) &&
    !(x > 20 && z < -2 && x < STUDIO.left) &&
    // In front of the marquee, and behind it
    !(Math.abs(x) < 4 && Math.abs(z) < 3) &&
    // The neon above the door
    !(Math.abs(x) < 4 && z > 8) &&
    // Whoever watches TV wants to see all of it
    !(Math.abs(x) < 4.5 && z < -6);
  const grid = (xs: number[], zs: number[]) => xs.flatMap((x) => zs.map((z) => at(x, 0, z)));
  return [
    ...grid(
      range(12, (i) => -22 + i * 4),
      [-12.5, -6.5, -0.4, 5.1, 10.1]
    ),
    ...grid([26, 30, 34, 38], [4.5, 9.5, 13.6]),
    ...grid([-30, -26.5], [6, 9.5, 13])
  ]
    .flatMap((spot, i) =>
      [0, 1].map((k) =>
        spot
          .clone()
          .add(at((pick(i * 2 + k) - 0.5) * 1.4 + (k - 0.5) * 1.8, 0, (pick(i * 7 + k) - 0.5) * 2))
      )
    )
    .map((spot, i) => spot.setY(3.55 + pick(i * 3 + 1) * 0.95))
    .filter(isFree);
}

function snowflakeGeometry(): THREE.BufferGeometry {
  const bars = range(6, (i) => {
    const arm = [
      new THREE.BoxGeometry(0.035, 0.42, 0.02).translate(0, 0.21, 0),
      ...[-1, 1].flatMap((side) =>
        [0.2, 0.32].map((y) =>
          new THREE.BoxGeometry(0.026, 0.14, 0.02)
            .translate(0, 0.07, 0)
            .rotateZ(side * 0.95)
            .translate(0, y, 0)
        )
      )
    ];
    return mergeGeometries(arm).rotateZ((i * Math.PI) / 3);
  });
  return mergeGeometries(bars);
}

/** With `points` tips, around its middle */
function starGeometry(points: number, size: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(
    range(points * 2, (i) => {
      const angle = Math.PI / 2 + (i * Math.PI) / points;
      const reach = i % 2 === 0 ? size : size * 0.45;
      return new THREE.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach);
    })
  );
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(
    0,
    0,
    -depth / 2
  );
}

/** Snowflakes, stars and baubles on threads. They turn slowly */
function createHanging(): Moving {
  const spots = hangingSpots();
  const kinds = [
    {
      geometry: snowflakeGeometry(),
      material: new THREE.MeshBasicMaterial({ color: 0xc9dcf2 }),
      of: spots.filter((_, i) => i % 2 === 0)
    },
    {
      geometry: starGeometry(5, 0.3, 0.05),
      material: new THREE.MeshStandardMaterial({
        color: 0xf2c14e,
        emissive: 0x6b4a10,
        roughness: 0.4
      }),
      of: spots.filter((_, i) => i % 4 === 1)
    }
  ].map(({ geometry, material, of }) => ({
    of,
    mesh: instances(
      geometry,
      material,
      of.map((at) => ({ at, color: 0xffffff }))
    )
  }));
  const balls = spots.filter((_, i) => i % 4 === 3);
  const baubles = instances(
    new THREE.SphereGeometry(0.19, 20, 14),
    new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.2 }),
    balls.map((at, i) => ({ at, color: BAUBLES[i % BAUBLES.length], size: 0.8 + pick(i) * 0.5 }))
  );
  const threads = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(
      spots.flatMap((spot) => [spot, spot.clone().setY(HOUSE_HEIGHT)])
    ),
    new THREE.LineBasicMaterial({ color: 0x8a8f99 })
  );
  threads.raycast = () => {};
  const group = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
    ...kinds.map(({ mesh }) => mesh),
    baubles,
    threads
  ]);
  const thing = new THREE.Object3D();
  return {
    group,
    update(seconds) {
      for (const { mesh, of } of kinds) {
        of.forEach((spot, i) => {
          thing.position.copy(spot);
          thing.rotation.y = pick(i) * 6 + seconds * (0.2 + 0.3 * pick(i + 50)) * (i % 2 ? 1 : -1);
          thing.updateMatrix();
          mesh.setMatrixAt(i, thing.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}

/** Its layers of branches, from the ground up: how high, how wide, how tall */
const LAYERS = range(6, (i) => {
  const share = i / 6;
  return {
    y: 0.55 + share * 3.2,
    radius: TREE.radius * (1 - share * 0.86),
    height: 1.05 - share * 0.25
  };
});
const TREE_TOP = 4.55;

/** On the outside of the tree, all around it */
const onTree = (count: number, out: number) =>
  range(count, (i) => {
    const share = (i + 0.5) / count;
    const y = 0.65 + share * 3.5;
    const radius = TREE.radius * (1 - share) ** 0.9 * out + 0.06;
    const angle = i * 2.39996;
    return at(TREE.x + radius * Math.cos(angle), y, TREE.z + radius * Math.sin(angle));
  });

function buildTree(): THREE.Object3D[] {
  return [
    cylinder(0.12, 0.16, 0.7, [0, 0.35, 0], 0x5a3a24),
    cylinder(0.34, 0.28, 0.32, [0, 0.16, 0], GOLD),
    ...LAYERS.map(({ y, radius, height }, i) =>
      mesh(new THREE.ConeGeometry(radius * 0.93, height, 14), GREENS[i % 3], [0, y + height / 2, 0])
    )
  ];
}

function buildPresents(): THREE.Object3D[] {
  const colors = [RED, 0x1d4e89, 0x17663f, 0xe8e0cf, 0x6d3b8f];
  // Within the rails
  return range(9, (i) => {
    const angle = (i / 9) * 2 * Math.PI + 0.2;
    const [width, height, depth] = [0, 1, 2].map((k) => 0.2 + 0.16 * pick(i * 5 + k));
    const ribbon = i % 5 === 3 ? RED : 0xe0b03c;
    return place(
      { x: Math.cos(angle) * 0.68, y: 0, z: Math.sin(angle) * 0.68, rotationY: angle * 3 },
      [
        ...madeOf('fabric', [box([width, height, depth], [0, height / 2, 0], colors[i % 5])]),
        box([width + 0.01, height + 0.01, 0.045], [0, height / 2, 0], ribbon),
        box([0.045, height + 0.01, depth + 0.01], [0, height / 2, 0], ribbon),
        ...[-1, 1].map((side) => {
          const loop = mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12), ribbon, [
            side * 0.045,
            height + 0.03,
            0
          ]);
          loop.rotation.z = side * 0.5;
          return loop;
        })
      ]
    );
  });
}

const RAILS = TREE.radius - 0.08;

function buildRails(): THREE.Object3D[] {
  const rails = [-0.05, 0.05].map((way) => {
    const rail = mesh(new THREE.TorusGeometry(RAILS + way, 0.008, 5, 72), 0x9ca3af, [0, 0.05, 0]);
    rail.rotation.x = Math.PI / 2;
    return rail;
  });
  const sleepers = range(48, (i) => {
    const angle = (i / 48) * 2 * Math.PI;
    return place(
      { x: Math.cos(angle) * RAILS, y: 0.03, z: Math.sin(angle) * RAILS, rotationY: -angle },
      [box([0.17, 0.02, 0.04], [0, 0, 0], 0x5a3a24)]
    );
  });
  return [...rails, ...sleepers];
}

/** Goes around the tree, an engine and its wagons full of presents */
function createTrain(): Moving {
  const wheels = (z: number) =>
    [-0.06, 0.06].map((x) => box([0.02, 0.06, 0.07], [x, 0.03, z], 0x17181c));
  const engine = [
    box([0.12, 0.07, 0.28], [0, 0.085, 0], 0x17181c),
    box([0.12, 0.17, 0.1], [0, 0.18, 0.09], RED),
    box([0.15, 0.02, 0.13], [0, 0.275, 0.09], GOLD),
    ...[mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.19, 14), RED, [0, 0.16, -0.05])].map(
      (boiler) => {
        boiler.rotation.x = Math.PI / 2;
        return boiler;
      }
    ),
    mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.09, 10), GOLD, [0, 0.24, -0.1]),
    ...wheels(-0.09),
    ...wheels(0.09)
  ];
  const wagon = (color: number, load: number) => [
    box([0.12, 0.09, 0.22], [0, 0.1, 0], color),
    box([0.08, 0.09, 0.09], [0, 0.18, -0.05], load),
    box([0.085, 0.07, 0.08], [0, 0.17, 0.055], 0xe8e0cf),
    ...wheels(-0.07),
    ...wheels(0.07)
  ];
  const cars = [engine, wagon(0x17663f, RED), wagon(0x1d4e89, 0xe0b03c), wagon(RED, 0x17663f)].map(
    (parts) => mergeBoxes(parts)
  );
  const group = place({ ...TREE, y: 0.045, rotationY: 0 }, cars);
  return {
    group,
    update(seconds) {
      cars.forEach((car, i) => {
        const angle = seconds * 0.55 - (i * 0.3) / RAILS;
        car.position.set(Math.cos(angle) * RAILS, 0, Math.sin(angle) * RAILS);
        // Its front is towards -z
        car.rotation.y = Math.PI - angle;
      });
    }
  };
}

/** Around its middle, seen from +z */
function wreathTufts(center: At): At[] {
  return range(34, (i) => {
    const angle = (i / 34) * 2 * Math.PI;
    return at(center.x + 0.3 * Math.cos(angle), center.y + 0.3 * Math.sin(angle), center.z);
  });
}
const buildBow = ({ x, y, z }: At, front: number): THREE.Object3D[] => [
  ...[-1, 1].flatMap((side) => {
    const loop = box([0.17, 0.1, 0.05], [x + side * 0.09, y - 0.28, z + front * 0.1], RED);
    loop.rotation.z = side * 0.35;
    const end = box([0.06, 0.22, 0.03], [x + side * 0.06, y - 0.42, z + front * 0.1], RED);
    end.rotation.z = side * 0.25;
    return [loop, end];
  }),
  box([0.07, 0.08, 0.07], [x, y - 0.28, z + front * 0.11], GOLD)
];

/** With its hook towards +x */
function buildCandyCane(): THREE.Object3D[] {
  const curve = new THREE.CurvePath<At>();
  curve.add(new THREE.LineCurve3(at(0, 0, 0), at(0, 1.25, 0)));
  curve.add(
    new THREE.CubicBezierCurve3(
      at(0, 1.25, 0),
      at(0, 1.72, 0),
      at(0.44, 1.72, 0),
      at(0.44, 1.25, 0)
    )
  );
  const points = curve.getSpacedPoints(19);
  return points.slice(1).map((to, i) => {
    const from = points[i];
    const piece = mesh(
      new THREE.CylinderGeometry(0.062, 0.062, from.distanceTo(to) + 0.02, 12),
      i % 2 === 0 ? 0xf5f5f4 : RED,
      from.clone().lerp(to, 0.5).toArray()
    );
    piece.quaternion.setFromUnitVectors(at(0, 1, 0), to.clone().sub(from).normalize());
    return piece;
  });
}

/** Looks towards +z */
function buildSnowman(): THREE.Object3D[] {
  const ball = (radius: number, y: number) =>
    mesh(new THREE.SphereGeometry(radius, 22, 16), SNOW, [0, y, 0]);
  const nose = mesh(new THREE.ConeGeometry(0.035, 0.24, 10), 0xea7a1f, [0, 1.42, 0.32]);
  nose.rotation.x = Math.PI / 2;
  const arms = [-1, 1].map((side) => {
    const arm = cylinder(0.014, 0.02, 0.6, [side * 0.5, 1.12, 0], 0x5a3a24);
    arm.rotation.z = -side * 1.05;
    return arm;
  });
  const hat = place({ x: 0, y: 1.42, z: 0, rotationY: Math.PI }, buildSantaHat());
  return [
    ball(0.48, 0.4),
    ball(0.35, 0.98),
    ball(0.25, 1.42),
    nose,
    ...arms,
    hat,
    ...[-0.09, 0.09].map((x) =>
      mesh(new THREE.SphereGeometry(0.03, 8, 6), 0x17181c, [x, 1.49, 0.22])
    ),
    ...[0.88, 1.05].map((y) =>
      mesh(new THREE.SphereGeometry(0.032, 8, 6), 0x17181c, [0, y, 0.345])
    ),
    ...madeOf('fabric', [
      cylinder(0.25, 0.27, 0.11, [0, 1.23, 0], 0x17663f),
      box([0.11, 0.42, 0.05], [0.13, 1.02, 0.33], 0x17663f)
    ])
  ];
}

/** On what's flat outside. Not where people walk */
function buildSnowCover(): THREE.Object3D[] {
  const { left, right, north, south } = TERRACE;
  const drift = (x: number, z: number, size: number) => {
    const heap = mesh(new THREE.SphereGeometry(size, 18, 10), SNOW, [x, -size * 0.1, z]);
    heap.scale.y = 0.38;
    return heap;
  };
  return [
    box([right - left, 0.07, 0.13], [0, 1.06, south], SNOW),
    // From the station on
    box([0.13, 0.07, south - 20.9], [right, 1.06, (south + 20.9) / 2], SNOW),
    box([0.13, 0.07, south - 26], [left, 1.06, (south + 26) / 2], SNOW),
    ...[
      [left + 0.3, south - 0.3, 1],
      [right - 0.3, south - 0.3, 1.2],
      [right - 0.3, north + 0.5, 0.9],
      [right - 0.2, BRIDGE.north + 1.5, 0.6],
      [left + 0.2, 34, 0.7],
      [-9, south - 0.1, 0.6],
      [10.6, south, 0.5],
      [SNOWMAN.x + 0.5, SNOWMAN.z - 0.35, 0.6]
    ].map(([x, z, size]) => drift(x, z, size))
  ];
}

const SNOW_HEIGHT = 9;

/** On the terrace. `draw` paints a flake, on 32 by 32 pixels */
type Falling = {
  count: number;
  // Not at the same places as others that fall
  seed: number;
  color: number;
  size: number;
  draw: (context: CanvasRenderingContext2D) => void;
};
/** Twice the same flakes, one above the other, for them to fall forever. The floor hides the rest */
export function createFalling({ count, seed, color, size, draw }: Falling): Moving {
  // Not on the pub nor the station, which have a roof but no snow in it
  const [west, east, north, south] = [
    TERRACE.left + 0.4,
    TERRACE.right,
    HOUSE.south + 1,
    TERRACE.south + 10
  ];
  const flakes = range(count, (i) =>
    at(
      west + pick(seed + i) * (east - west),
      pick(seed + i + 0.33) * SNOW_HEIGHT,
      north + pick(seed + i + 0.66) * (south - north)
    )
  );
  const { canvas, context } = newCanvas(32, 32);
  context.fillStyle = 'white';
  draw(context);
  const points = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints([
      ...flakes,
      ...flakes.map((flake) => flake.clone().setY(flake.y + SNOW_HEIGHT))
    ]),
    new THREE.PointsMaterial({
      color,
      size,
      map: canvasTexture(canvas),
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    })
  );
  points.raycast = () => {};
  // What's below the terrace is hidden, but we would see it from its edge
  points.frustumCulled = false;
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [points]),
    update(seconds) {
      points.position.set(0.25 * Math.sin(seconds * 0.4), -((seconds * 0.75) % SNOW_HEIGHT), 0);
    }
  };
}

const createSnow = () =>
  createFalling({
    count: 2600,
    seed: 0,
    color: 0xe8f0fa,
    size: 0.09,
    draw(context) {
      const gradient = context.createRadialGradient(16, 16, 4, 16, 16, 16);
      gradient.addColorStop(0, 'white');
      gradient.addColorStop(1, 'transparent');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 32, 32);
    }
  });

/** `isNewYear` for the neon: what we wish for once Christmas is over */
export function createChristmas(isNewYear: boolean): Moving {
  const curves = garlands();
  const wreaths = [
    ...PILLAR_SPOTS.map(({ x, z }) => ({ center: at(x, 3.1, z + 0.42), front: 1 })),
    ...[TERRACE_DOOR.left, TERRACE_DOOR.right].map((x) => ({
      center: at(x, 2.35, HOUSE.south - 0.16),
      front: -1
    }))
  ];
  const needles = [
    ...curves.flatMap((curve) => curve.getSpacedPoints(Math.round(curve.getLength() * 11))),
    ...wreaths.flatMap(({ center }) => wreathTufts(center))
  ].map((at, i) => ({ at, size: 0.85 + 0.4 * pick(i) }));
  const branches = LAYERS.flatMap(({ y, radius }, layer) =>
    [1, 0.72].flatMap((out, ring) => {
      const count = Math.round(radius * out * 26) + 5;
      return range(count, (i) => {
        const angle = ((i + ring * 0.5) / count) * 2 * Math.PI + layer;
        const reach = radius * out;
        return {
          at: at(
            TREE.x + reach * Math.cos(angle),
            y + 0.05 + (1 - out) * 1.05,
            TREE.z + reach * Math.sin(angle)
          ),
          size: 1.9 - layer * 0.12
        };
      });
    })
  );
  const tufts = instances(
    new THREE.ConeGeometry(0.075, 0.2, 5),
    new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    [...needles, ...branches].map((tuft, i) => ({
      ...tuft,
      color: GREENS[Math.floor(pick(i + 0.5) * 3)],
      turn: new THREE.Euler(pick(i) * 6.3, pick(i + 0.2) * 6.3, pick(i + 0.4) * 6.3)
    }))
  );
  const bulbs = [
    ...curves.flatMap((curve) =>
      curve
        .getSpacedPoints(Math.max(2, Math.round(curve.getLength() / 0.55)))
        .slice(1)
        .map((point, i) => point.add(at(0, -0.09, i % 2 === 0 ? 0.07 : -0.07)))
    ),
    ...onTree(110, 1.04)
  ].map((at, i) => ({ at, color: LIGHTS[i % LIGHTS.length] }));
  const lights = instances(
    new THREE.SphereGeometry(0.042, 8, 6),
    new THREE.MeshBasicMaterial(),
    bulbs
  );
  const treeBaubles = instances(
    new THREE.SphereGeometry(0.085, 14, 10),
    new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.2 }),
    onTree(46, 1.1).map((at, i) => ({ at, color: BAUBLES[(i * 3) % BAUBLES.length] }))
  );
  const star = glow(starGeometry(5, 0.3, 0.07), { color: 0xffe28a });
  star.position.set(TREE.x, TREE_TOP, TREE.z);
  const solid = mergeBoxes([
    place({ ...TREE, y: 0, rotationY: 0 }, [...buildTree(), ...buildPresents(), ...buildRails()]),
    ...wreaths.flatMap(({ center, front }) => buildBow(center, front)),
    ...[-1, 1].map((side) =>
      place(
        { x: side * 3.45, y: 0, z: TERRACE.north + 0.55, rotationY: side < 0 ? Math.PI : 0 },
        buildCandyCane()
      )
    ),
    place({ ...SNOWMAN, y: 0, rotationY: SNOWMAN.yaw }, buildSnowman()),
    ...buildSnowCover()
  ]);
  solid.raycast = () => {};
  const neon = place({ x: 0, y: 4.35, z: HOUSE.south - 0.2, rotationY: Math.PI }, [
    isNewYear
      ? buildNeon('HAPPY NEW YEAR', 5.6, '#facc15', '#fffbeb')
      : buildNeon('MERRY CHRISTMAS', 5.6, '#22c55e', '#eafff0')
  ]);
  const moving = [createHanging(), createTrain(), createSnow()];
  const group = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
    solid,
    tufts,
    lights,
    treeBaubles,
    star,
    neon,
    ...moving.map((part) => part.group)
  ]);
  // Too small for the mirror on the floor
  setLayer(moving[2].group, DETAILS_LAYER);
  setLayer(tufts, DETAILS_LAYER);

  const color = new THREE.Color();
  return {
    group,
    update(seconds, people) {
      for (const part of moving) part.update(seconds, people);
      star.rotation.y = seconds * 0.5;
      bulbs.forEach((bulb, i) => {
        // Each color shines in turn
        const wave = 0.5 + 0.5 * Math.sin(seconds * 1.6 + (i % LIGHTS.length) * 1.26);
        lights.setColorAt(i, color.setHex(bulb.color).multiplyScalar(0.45 + 0.55 * wave));
      });
      lights.instanceColor!.needsUpdate = true;
    }
  };
}
