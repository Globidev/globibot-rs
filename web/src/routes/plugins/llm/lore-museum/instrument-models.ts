// What the instruments of the music room look like, on their stands and in people's hands
import * as THREE from 'three';
import { mesh } from './accessories';
import { buildPiano } from './bedroom-furniture';
import { box, mergeBoxes, setTarget } from './furniture';
import { INSTRUMENT_SPOTS, MUSIC_ROOM } from './house';
import { BASS, GUITAR, SAXOPHONE, type Players } from './instruments';
import { buildNeon, cylinder, place } from './living-room';

const BLACK = 0x18181b;
const METAL = 0x9ca3af;
const BRASS = 0xb8862f;
const WOOD = 0x8b5e34;
const DARK_WOOD = 0x3a2217;
const RED = 0x9f1239;
const WHITE = 0xe7e5e4;

/** From one point to another */
function tube(
  from: [number, number, number],
  to: [number, number, number],
  [start, end]: [number, number],
  color: number
) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const result = cylinder(end, start, a.distanceTo(b), [0, 0, 0], color);
  result.position.lerpVectors(a, b, 0.5);
  result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return result;
}

/** Around its body, seen from -z, with its neck towards -x */
function buildGuitar(isBass: boolean): THREE.Object3D[] {
  const color = isBass ? 0x1d4ed8 : 0xdc2626;
  const neck = isBass ? 0.78 : 0.62;
  const strings = isBass ? 4 : 6;
  const round = (radius: number, x: number, y = 0) => {
    const part = cylinder(radius, radius, 0.055, [x, y, 0], color);
    part.rotation.x = Math.PI / 2;
    return part;
  };
  const end = -0.16 - neck;
  return [
    round(0.17, 0.12),
    round(0.13, -0.07),
    // Its horns
    round(0.05, -0.17, 0.1),
    round(0.05, -0.15, -0.1),
    box([0.24, 0.12, 0.008], [0.04, -0.02, -0.031], WHITE),
    ...[-0.03, 0.08].map((x) => box([0.03, 0.09, 0.012], [x, 0, -0.036], BLACK)),
    box([0.025, 0.1, 0.02], [0.17, 0, -0.035], METAL),
    box([neck, 0.052, 0.028], [-0.16 - neck / 2, 0, -0.026], WOOD),
    box([neck + 0.05, 0.05, 0.006], [-0.14 - neck / 2, 0, -0.042], DARK_WOOD),
    box([0.17, 0.085, 0.024], [end - 0.08, 0.008, -0.022], color),
    ...Array.from({ length: strings }, (_, i) =>
      box(
        [neck + 0.4, 0.0025, 0.0025],
        [0.17 - (neck + 0.4) / 2, (i / (strings - 1) - 0.5) * 0.038, -0.048],
        METAL
      )
    ),
    ...Array.from({ length: strings }, (_, i) => {
      const [column, side] = [Math.floor(i / 2), i % 2 === 0 ? 1 : -1];
      return box([0.018, 0.03, 0.012], [end - 0.03 - column * 0.05, side * 0.06, -0.022], METAL);
    })
  ];
}

/** Around its middle, with its bell towards -z and its mouthpiece towards z */
function buildSaxophone(): THREE.Object3D[] {
  const bow = mesh(new THREE.TorusGeometry(0.06, 0.036, 8, 16, Math.PI), BRASS, [0, -0.28, -0.06]);
  bow.rotation.set(Math.PI, Math.PI / 2, 0);
  return [
    tube([0, 0.3, 0], [0, -0.28, 0], [0.02, 0.036], BRASS),
    bow,
    tube([0, -0.28, -0.12], [0, -0.08, -0.15], [0.036, 0.05], BRASS),
    tube([0, -0.08, -0.15], [0, 0.02, -0.19], [0.05, 0.1], BRASS),
    tube([0, 0.3, 0], [0, 0.38, 0.06], [0.02, 0.016], BRASS),
    tube([0, 0.38, 0.06], [0, 0.37, 0.15], [0.016, 0.014], BRASS),
    tube([0, 0.37, 0.15], [0, 0.36, 0.21], [0.018, 0.012], BLACK),
    ...[0.2, 0.12, 0.04, -0.06, -0.14, -0.22].map((y) => {
      const pad = cylinder(0.02, 0.02, 0.012, [0, y, -0.04], WHITE);
      pad.rotation.x = Math.PI / 2;
      return pad;
    }),
    tube([0.03, 0.22, 0], [0.04, -0.22, 0], [0.005, 0.005], METAL)
  ];
}

/** Without a target, for hands */
export function buildHeld(instrument: number): THREE.Group {
  const parts = instrument === SAXOPHONE ? buildSaxophone() : buildGuitar(instrument === BASS);
  const group = new THREE.Group();
  group.add(mergeBoxes(parts));
  return group;
}

/** Who plays them sits behind, at -z */
function buildDrums(): THREE.Object3D[] {
  /** `position` is the middle of its top */
  const drum = (radius: number, height: number, [x, y, z]: [number, number, number], tilt = 0) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.x = -tilt;
    group.add(
      cylinder(radius, radius, height, [0, -height / 2, 0], RED),
      cylinder(radius + 0.008, radius + 0.008, 0.02, [0, -0.01, 0], METAL),
      cylinder(radius - 0.004, radius - 0.004, 0.012, [0, 0, 0], WHITE),
      cylinder(radius + 0.008, radius + 0.008, 0.02, [0, -height + 0.01, 0], METAL)
    );
    return group;
  };
  const cymbal = (radius: number, [x, y, z]: [number, number, number], tilt: number) => {
    const plate = cylinder(0.02, radius, 0.02, [x, y, z], BRASS);
    plate.rotation.x = -tilt;
    return [plate, cylinder(0.012, 0.012, y, [x, y / 2, z], METAL)];
  };
  const kick = drum(0.3, 0.42, [0, 0.31, 0.42]);
  kick.rotation.x = Math.PI / 2;
  return [
    cylinder(1.15, 1.15, 0.02, [0, 0.01, 0], 0x5b2333),
    kick,
    drum(0.17, 0.14, [0.42, 0.68, -0.22]),
    cylinder(0.02, 0.02, 0.55, [0.42, 0.28, -0.22], METAL),
    drum(0.15, 0.18, [0.17, 0.92, 0.16], 0.35),
    drum(0.17, 0.2, [-0.18, 0.92, 0.16], 0.35),
    drum(0.22, 0.38, [-0.5, 0.64, -0.18]),
    ...[-0.62, -0.38].map((x) => cylinder(0.01, 0.01, 0.3, [x, 0.15, -0.18], METAL)),
    // The hi-hat is two of them
    ...cymbal(0.18, [0.72, 0.86, -0.05], 0),
    mesh(new THREE.CylinderGeometry(0.18, 0.02, 0.02, 20), BRASS, [0.72, 0.83, -0.05]),
    ...cymbal(0.24, [0.55, 1.2, 0.32], 0.3),
    ...cymbal(0.27, [-0.58, 1.12, 0.3], 0.3),
    // The stool
    cylinder(0.18, 0.18, 0.08, [0, 0.46, -0.85], BLACK),
    cylinder(0.02, 0.02, 0.42, [0, 0.21, -0.85], METAL),
    cylinder(0.16, 0.18, 0.02, [0, 0.03, -0.85], METAL),
    // Its sticks
    tube([0.36, 0.695, -0.36], [0.44, 0.7, -0.02], [0.008, 0.006], WOOD),
    tube([0.47, 0.695, -0.36], [0.4, 0.7, -0.04], [0.008, 0.006], WOOD)
  ];
}

function buildAmp(): THREE.Object3D[] {
  return [
    box([0.72, 0.66, 0.34], [0, 0.35, 0.2], BLACK),
    box([0.64, 0.44, 0.02], [0, 0.29, 0.375], 0x57534e),
    box([0.64, 0.09, 0.02], [0, 0.59, 0.375], BRASS),
    ...[0, 1, 2, 3].map((i) => box([0.03, 0.03, 0.02], [-0.18 + i * 0.12, 0.59, 0.39], BLACK))
  ];
}

const buildStand = (): THREE.Object3D[] => [
  tube([0, 0.02, 0.28], [0, 0.8, 0.12], [0.012, 0.012], BLACK),
  ...[-0.2, 0.2].map((x) => tube([x, 0.02, 0.05], [0, 0.42, 0.18], [0.01, 0.01], BLACK)),
  box([0.26, 0.02, 0.1], [0, 0.32, 0.24], BLACK)
];

/** With what's in the room around them */
export function createInstruments() {
  const [drums, piano, ...stands] = INSTRUMENT_SPOTS;
  const group = new THREE.Group();
  const solids = [
    place(drums, buildDrums()),
    place(piano, buildPiano()),
    ...stands.map((spot) => place(spot, buildStand()))
  ].map((parts, instrument) => {
    const solid = mergeBoxes([parts]);
    setTarget(solid, { type: 'instrument', instrument });
    return solid;
  });
  const held = [GUITAR, BASS, SAXOPHONE].map((instrument) => {
    const model = buildHeld(instrument);
    const isSaxophone = instrument === SAXOPHONE;
    // Straight up, a bit back, with its front to the room
    if (isSaxophone) model.rotation.set(0.1, Math.PI, 0, 'YXZ');
    else model.rotation.set(0.14, Math.PI, -Math.PI / 2, 'YXZ');
    model.position.set(0, isSaxophone ? 0.68 : 0.62, 0.27);
    const onStand = place(INSTRUMENT_SPOTS[instrument], [model]);
    setTarget(onStand, { type: 'instrument', instrument });
    return { instrument, onStand };
  });
  const neon = buildNeon('JAM SESSION', 4.4, '#fb923c', '#fff1e0');
  neon.position.set((MUSIC_ROOM.left + MUSIC_ROOM.right) / 2 + 1, 3.3, MUSIC_ROOM.north + 0.05);
  // For the sound, along the two walls around the drums
  const panels = Array.from({ length: 5 }, (_, i) =>
    box(
      [0.9, 0.9, 0.06],
      [-34.3 + i * 1.02, 2.1, MUSIC_ROOM.north + 0.03],
      [0x1f2937, BLACK][i % 2]
    )
  );
  const amps = [
    place({ x: -25.6, y: 0, z: MUSIC_ROOM.north, rotationY: 0 }, buildAmp()),
    place({ x: -31.2, y: 0, z: MUSIC_ROOM.north, rotationY: 0 }, buildAmp())
  ];
  const rug = box([4.6, 0.012, 3.2], [-28.6, 0.006, 6.6], 0x7a2f45);
  const cables = [
    tube([-25.6, 0.012, 3.4], [-24.7, 0.012, 4.4], [0.012, 0.012], BLACK),
    tube([-25.4, 0.012, 3.4], [-24.7, 0.012, 5.7], [0.012, 0.012], BLACK)
  ];
  group.add(...solids, ...held.map(({ onStand }) => onStand), neon);
  group.add(mergeBoxes([...panels, ...amps, rug, ...cables]));

  return {
    group,
    show(players: Players | null) {
      for (const { instrument, onStand } of held) onStand.visible = players?.[instrument] == null;
    }
  };
}

type Arm = { x: number; z: number };
type Hold = {
  position: [number, number, number];
  rotation: [number, number, number];
  leftArm: Arm;
  rightArm: Arm;
};
const GUITAR_HOLD: Hold = {
  position: [0.12, 0.92, -0.17],
  rotation: [0, 0, -0.35],
  leftArm: { x: 1.32, z: -0.36 },
  rightArm: { x: 0.75, z: -0.45 }
};
type Point = [number, number, number];
/** Where our own hands are on the ones we hold in front of our eyes: left, then right */
export const GRIPS: Record<number, [left: Point, right: Point]> = {
  [GUITAR]: [
    [-0.42, -0.02, 0.02],
    [0.03, -0.04, 0.03]
  ],
  [BASS]: [
    [-0.5, -0.02, 0.02],
    [0.03, -0.04, 0.03]
  ],
  [SAXOPHONE]: [
    [0, 0.14, 0.03],
    [0, -0.14, 0.03]
  ]
};
/** In the hands of a character who looks towards -z, whose arms turn around their shoulders */
export const HOLDS: Record<number, Hold> = {
  [GUITAR]: GUITAR_HOLD,
  [BASS]: GUITAR_HOLD,
  [SAXOPHONE]: {
    position: [0, 1.13, -0.45],
    rotation: [0, 0, 0],
    leftArm: { x: 1.25, z: 0.4 },
    rightArm: { x: 0.95, z: -0.4 }
  }
};
