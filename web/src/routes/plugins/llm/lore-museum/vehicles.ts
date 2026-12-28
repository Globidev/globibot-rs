import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh } from './accessories';
import { box, mergeBoxes } from './furniture';
import { makeShiny } from './reflections';

type Vehicle = {
  name: string;
  emoji: string;
  // In meters per second. Running is 10
  speed: number;
  acceleration: number;
  // In radians per second
  turnSpeed: number;
  // How high the eyes of its driver are
  eyeHeight: number;
  // How high their hips are, and what their legs do
  hipHeight: number;
  posture: 'sitting' | 'astride' | 'standing';
  isShiny: boolean;
  build: (color: number) => { body: THREE.Object3D[]; wheels: Wheel[]; legs: THREE.Object3D[] };
};

type Wheel = { mesh: THREE.Object3D; radius: number };
export type BuiltVehicle = ReturnType<typeof buildVehicle>;

const BLACK = 0x18181b;
const METAL = 0x9ca3af;
const GLASS = 0x93c5fd;
const PONY = 0xa8703f;
const MANE = 0xf5e6c8;

/** Sent by index: add new ones at the end. They look towards -z */
export const VEHICLES: Vehicle[] = [
  {
    name: 'Little Tesla',
    emoji: '🚗',
    speed: 18,
    acceleration: 14,
    turnSpeed: 1.9,
    eyeHeight: 1.43,
    hipHeight: 0.54,
    posture: 'sitting',
    isShiny: true,
    build: buildTesla
  },
  {
    name: 'Pony',
    emoji: '🐴',
    speed: 14,
    acceleration: 10,
    turnSpeed: 2.6,
    eyeHeight: 1.95,
    hipHeight: 1.1,
    posture: 'astride',
    isShiny: false,
    build: () => {
      const neck = box([0.24, 0.62, 0.3], [0, 1.28, -0.66], PONY);
      neck.rotation.x = -0.45;
      const tail = box([0.1, 0.55, 0.1], [0, 0.85, 0.68], MANE);
      tail.rotation.x = -0.3;
      const mane = box([0.08, 0.6, 0.12], [0, 1.38, -0.5], MANE);
      mane.rotation.x = -0.45;
      return {
        body: [
          box([0.42, 0.44, 1.2], [0, 0.86, 0], PONY),
          neck,
          mane,
          box([0.24, 0.26, 0.5], [0, 1.58, -0.98], PONY),
          box([0.2, 0.18, 0.12], [0, 1.54, -1.26], MANE),
          ...[-0.08, 0.08].map((x) => box([0.06, 0.16, 0.05], [x, 1.78, -0.8], PONY)),
          ...[-0.125, 0.125].map((x) => box([0.01, 0.05, 0.05], [x, 1.62, -1], BLACK)),
          box([0.46, 0.06, 0.5], [0, 1.09, 0.02], 0x7f1d2d),
          tail
        ],
        wheels: [],
        legs: [
          [-0.13, -0.48],
          [0.13, 0.48],
          [0.13, -0.48],
          [-0.13, 0.48]
        ].map(([x, z]) => {
          const leg = new THREE.Group();
          leg.position.set(x, 0.7, z);
          leg.add(
            box([0.13, 0.62, 0.14], [0, -0.31, 0], PONY),
            box([0.14, 0.1, 0.15], [0, -0.65, 0], BLACK)
          );
          return leg;
        })
      };
    }
  },
  {
    name: 'Little truck',
    emoji: '🚚',
    speed: 13,
    acceleration: 7,
    turnSpeed: 1.6,
    eyeHeight: 1.7,
    hipHeight: 0.85,
    posture: 'sitting',
    isShiny: true,
    build: (color) => ({
      body: [
        box([1.2, 0.2, 3], [0, 0.45, 0.25], BLACK),
        box([1.2, 0.55, 0.6], [0, 0.82, -0.95], color),
        ...[-0.57, 0.57].map((x) => box([0.06, 0.5, 0.85], [x, 0.8, -0.23], color)),
        box([1.2, 1, 0.08], [0, 1.05, 0.24], color),
        // The top is just out of its driver's view
        ...windshield(1.14, 1.08, 2.2, -0.62),
        box([0.7, 0.28, 0.04], [0, 0.78, -1.26], METAL),
        ...[-0.46, 0.46].map((x) => box([0.16, 0.16, 0.04], [x, 0.82, -1.26], 0xfef3c7)),
        // Its load
        ...[-0.57, 0.57].map((x) => box([0.06, 0.35, 1.45], [x, 0.72, 1.02], 0x8b5e34)),
        box([1.2, 0.35, 0.06], [0, 0.72, 1.73], 0x8b5e34),
        box([0.55, 0.5, 0.55], [-0.24, 0.8, 0.65], 0xc89f6a),
        box([0.45, 0.4, 0.45], [0.27, 0.75, 1.25], 0xb98a52),
        steeringWheel(1.24, -0.46)
      ],
      wheels: fourWheels(0.3, 0.6, 0.98),
      legs: []
    })
  },
  {
    name: 'Skateboard',
    emoji: '🛹',
    speed: 12,
    acceleration: 9,
    turnSpeed: 3,
    eyeHeight: 1.8,
    hipHeight: 0.83,
    posture: 'standing',
    isShiny: false,
    build: (color) => {
      const ends = [-1, 1].map((side) => {
        const end = box([0.28, 0.03, 0.2], [0, 0.165, side * 0.5], color);
        end.rotation.x = -side * 0.35;
        return end;
      });
      return {
        body: [box([0.28, 0.03, 0.85], [0, 0.135, 0], color), ...ends],
        wheels: fourWheels(0.05, 0.12, 0.3, 0.05),
        legs: []
      };
    }
  },
  {
    name: 'Go-kart',
    emoji: '🏎️',
    speed: 21,
    acceleration: 13,
    turnSpeed: 2.2,
    eyeHeight: 1.02,
    hipHeight: 0.22,
    posture: 'sitting',
    isShiny: true,
    build: buildKart
  }
];
/** What races on the circuit are driven with */
export const KART = VEHICLES.length - 1;

function buildKart(color: number): ReturnType<Vehicle['build']> {
  const seat = box([0.46, 0.55, 0.08], [0, 0.42, 0.34], BLACK);
  seat.rotation.x = 0.25;
  const nose = box([0.7, 0.08, 0.5], [0, 0.3, -0.86], color);
  nose.rotation.x = -0.3;
  return {
    body: [
      box([0.62, 0.05, 1.75], [0, 0.13, 0], BLACK),
      box([1.1, 0.14, 0.14], [0, 0.17, -1.06], color),
      nose,
      ...[-0.56, 0.56].map((x) => box([0.2, 0.2, 0.72], [x, 0.2, 0], color)),
      box([1.1, 0.07, 0.08], [0, 0.24, 0.96], METAL),
      seat,
      // The engine, and its exhaust
      box([0.32, 0.26, 0.34], [0.32, 0.32, 0.66], METAL),
      box([0.26, 0.1, 0.28], [0.32, 0.5, 0.66], BLACK),
      box([0.07, 0.07, 0.5], [-0.3, 0.3, 0.76], METAL),
      steeringWheel(0.62, -0.36),
      box([0.05, 0.4, 0.05], [0, 0.42, -0.45], BLACK),
      // What its driver sees of it, with its number in front
      box([0.62, 0.24, 0.22], [0, 0.44, -0.98], color),
      box([0.14, 0.012, 0.22], [0, 0.566, -0.98], 0xffffff),
      box([0.3, 0.18, 0.02], [0, 0.44, -1.1], 0xffffff)
    ],
    wheels: fourWheels(0.15, 0.58, 0.66, 0.22),
    legs: []
  };
}

/** Like the ones for children: their seat and steering wheel come out of the roof */
function buildTesla(): ReturnType<Vehicle['build']> {
  const WHITE = 0xf1f2f4;
  const TINTED = 0x24272c;
  const [axle, arch] = [0.82, 0.3];

  // From the side, with the front towards +x
  const bottom = new THREE.Shape();
  bottom.moveTo(-1.26, 0.2);
  bottom.quadraticCurveTo(-1.34, 0.45, -1.27, 0.7);
  bottom.quadraticCurveTo(-1.2, 0.76, -0.95, 0.76);
  bottom.lineTo(0.6, 0.68);
  bottom.quadraticCurveTo(1.12, 0.65, 1.28, 0.47);
  bottom.quadraticCurveTo(1.34, 0.36, 1.28, 0.2);
  for (const x of [axle, -axle]) bottom.absarc(x, 0.25, arch, -0.17, Math.PI + 0.17, false);
  const roof = () => {
    const shape = new THREE.Shape();
    shape.moveTo(0.74, 0.62);
    shape.quadraticCurveTo(0.38, 0.99, 0, 1);
    shape.quadraticCurveTo(-0.55, 1.02, -1.08, 0.7);
    return shape;
  };
  const windows = new THREE.Path();
  windows.moveTo(0.46, 0.73);
  windows.quadraticCurveTo(0.24, 0.94, -0.02, 0.94);
  windows.quadraticCurveTo(-0.46, 0.95, -0.86, 0.78);
  const sides = roof();
  sides.holes.push(windows);

  // Rounder at both ends, seen from above
  const roundEnds = (_: number, z: number) => 1 - Math.max(Math.abs(z) - 0.85, 0) ** 2 * 0.9;
  const leanIn = (y: number) => 1 - Math.max(y - 0.66, 0) * 0.7;
  const wheel = steeringWheel(1.13, -0.4);
  const seat = box([0.42, 0.5, 0.1], [0, 1.14, 0.3], BLACK);
  seat.rotation.x = 0.2;

  return {
    body: [
      extrude(bottom, -0.6, 0.6, WHITE, roundEnds),
      // Behind the wheels
      box([0.8, 0.4, 2.3], [0, 0.4, 0], BLACK),
      extrude(roof(), -0.55, 0.55, TINTED, leanIn),
      extrude(sides, 0.55, 0.58, WHITE, leanIn),
      extrude(sides, -0.58, -0.55, WHITE, leanIn),
      wheel,
      box([0.07, 0.2, 0.07], [0, 1.03, -0.43], BLACK),
      seat,
      ...[-1, 1].flatMap((side) => {
        const headlight = box([0.3, 0.07, 0.12], [side * 0.37, 0.5, -1.22], TINTED);
        const beam = box([0.2, 0.025, 0.12], [side * 0.37, 0.485, -1.235], 0xffffff);
        for (const light of [headlight, beam]) light.rotation.set(0.5, -side * 0.35, side * 0.12);
        const taillight = box([0.26, 0.09, 0.08], [side * 0.36, 0.64, 1.25], 0xb91c1c);
        taillight.rotation.y = side * 0.3;
        return [
          headlight,
          beam,
          taillight,
          // Mirrors, doors and their handles
          box([0.14, 0.1, 0.1], [side * 0.66, 0.76, -0.42], WHITE),
          ...[-0.48, 0.08].map((z) => box([0.01, 0.42, 0.012], [side * 0.6, 0.48, z], METAL)),
          ...[-0.02, 0.48].map((z) => box([0.02, 0.02, 0.13], [side * 0.6, 0.6, z], METAL)),
          box([0.04, 0.25, 0.05], [side * 0.525, 0.84, 0.08], TINTED)
        ];
      }),
      box([0.75, 0.07, 0.04], [0, 0.27, -1.29], TINTED),
      box([0.7, 0.01, 0.05], [0, 0.27, -1.292], METAL),
      // Its T
      box([0.09, 0.018, 0.02], [0, 0.44, -1.3], METAL),
      box([0.018, 0.075, 0.02], [0, 0.405, -1.308], METAL)
    ],
    wheels: fourWheels(0.25, 0.51, axle, 0.16, 0x4b4f57),
    legs: []
  };
}

/**
 * A shape seen from the side, with its front towards +x, made as wide as from `left` to `right`.
 * `narrow` says how much of that width is left at a height and a depth
 */
function extrude(
  shape: THREE.Shape,
  left: number,
  right: number,
  color: number,
  narrow: (y: number, z: number) => number
): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: right - left,
    bevelEnabled: false,
    curveSegments: 16
  });
  geometry.rotateY(Math.PI / 2).translate(left, 0, 0);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    position.setX(i, position.getX(i) * narrow(position.getY(i), position.getZ(i)));
  }
  // With an index, like the boxes it's merged with
  return mesh(mergeVertices(toCreasedNormals(geometry, 0.6)), color, [0, 0, 0]);
}

/** Moves by itself: call `roll` with how far it went. Shiny ones reflect `surroundings` */
export function buildVehicle(index: number, color: number, surroundings: THREE.Texture | null) {
  const { build, isShiny } = VEHICLES[index];
  const { body, wheels, legs } = build(color);
  const group = new THREE.Group();
  const frame = mergeBoxes(body);
  if (isShiny && surroundings) makeShiny(frame, surroundings, 0.6);
  group.add(frame, ...wheels.map((wheel) => wheel.mesh), ...legs);

  let distance = 0;
  let swing = 0;
  return {
    group,
    roll(meters: number, seconds: number) {
      distance += meters;
      for (const wheel of wheels) wheel.mesh.rotation.x = -distance / wheel.radius;
      // Standing straight when it stops
      const wanted = Math.min(Math.abs(meters) / Math.max(seconds, 0.001) / 6, 1) * 0.6;
      swing += (wanted - swing) * (1 - Math.exp(-seconds * 10));
      legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(distance * 1.7) * swing * (i < 2 ? 1 : -1);
      });
    }
  };
}

function windshield(width: number, bottom: number, top: number, z: number): THREE.Mesh[] {
  const middle = (bottom + top) / 2;
  return [
    ...[-1, 1].map((side) =>
      box([0.05, top - bottom, 0.05], [(side * width) / 2, middle, z], BLACK)
    ),
    box([width + 0.05, 0.02, 0.02], [0, top, z], BLACK),
    // Only a strip: nobody wants to look through a colored pane
    box([width, 0.04, 0.03], [0, bottom + 0.02, z], GLASS)
  ];
}

function steeringWheel(y: number, z: number): THREE.Mesh {
  const wheel = mesh(new THREE.TorusGeometry(0.15, 0.02, 6, 20), BLACK, [0, y, z]);
  wheel.rotation.x = -0.6;
  return wheel;
}

function fourWheels(radius: number, x: number, z: number, width = 0.16, rims = METAL): Wheel[] {
  return [-x, x].flatMap((wheelX) =>
    [-z, z].map((wheelZ) => {
      const tire = mesh(new THREE.CylinderGeometry(radius, radius, width, 24), BLACK, [0, 0, 0]);
      tire.rotation.z = Math.PI / 2;
      // Without it, nobody sees it turn
      const spokes = [0, 1, 2].map((i) => {
        const spoke = box([width + 0.02, radius * 1.5, radius / 5], [0, 0, 0], rims);
        spoke.rotation.x = (i * Math.PI) / 3;
        return spoke;
      });
      const wheel = new THREE.Group();
      wheel.position.set(wheelX, radius, wheelZ);
      wheel.add(mergeBoxes([tire, ...spokes]));
      return { mesh: wheel, radius };
    })
  );
}
