import * as THREE from 'three';
import { mesh } from './accessories';
import { box, mergeBoxes } from './furniture';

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
    name: 'Electric car',
    emoji: '🚗',
    speed: 18,
    acceleration: 14,
    turnSpeed: 1.9,
    eyeHeight: 1.35,
    hipHeight: 0.5,
    posture: 'sitting',
    build: (color) => ({
      body: [
        box([1.2, 0.3, 2.5], [0, 0.42, 0], color),
        // Hood, trunk and doors around the seat
        box([1.2, 0.22, 0.75], [0, 0.66, -0.87], color),
        box([1.2, 0.22, 0.6], [0, 0.66, 0.95], color),
        ...[-0.56, 0.56].map((x) => box([0.08, 0.22, 1.2], [x, 0.66, 0.05], color)),
        box([0.8, 0.5, 0.12], [0, 0.82, 0.5], BLACK),
        // Low, for its driver to look over it
        ...windshield(1.12, 0.77, 1.12, -0.52),
        // One long light at each end
        box([1.1, 0.05, 0.03], [0, 0.68, -1.25], 0xf8fafc),
        box([1.1, 0.05, 0.03], [0, 0.68, 1.26], 0xef4444),
        steeringWheel(0.92, -0.38)
      ],
      wheels: fourWheels(0.24, 0.6, 0.8),
      legs: []
    })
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
  }
];

/** Moves by itself: call `roll` with how far it went */
export function buildVehicle(index: number, color: number) {
  const { body, wheels, legs } = VEHICLES[index].build(color);
  const group = new THREE.Group();
  group.add(...mergeBoxes(body), ...wheels.map((wheel) => wheel.mesh), ...legs);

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
  wheel.rotation.x = 0.5;
  return wheel;
}

function fourWheels(radius: number, x: number, z: number, width = 0.16): Wheel[] {
  return [-x, x].flatMap((wheelX) =>
    [-z, z].map((wheelZ) => {
      const tire = mesh(new THREE.CylinderGeometry(radius, radius, width, 16), BLACK, [0, 0, 0]);
      tire.rotation.z = Math.PI / 2;
      // Without it, nobody sees it turn
      const hub = box([width + 0.02, radius, radius / 2.5], [0, 0, 0], METAL);
      const wheel = new THREE.Group();
      wheel.position.set(wheelX, radius, wheelZ);
      wheel.add(tire, hub);
      return { mesh: wheel, radius };
    })
  );
}
