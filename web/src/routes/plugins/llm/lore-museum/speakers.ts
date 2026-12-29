// The speakers on every floor of the house, which the radio of the jukebox comes from
import * as THREE from 'three';
import {
  ALLEY,
  CASINO_HALL,
  FLOODLIGHTS,
  fromCasino,
  fromRange,
  LAMP_POSTS,
  CASINO,
  RANGE,
  RING,
  RING_MASTS,
  UNIT
} from './arena';
import { CORRIDOR_WIDTH, inFrontOf, LANDING, placedFrom, SHARED_LENGTH, WINGS } from './bedrooms';
import { HUB_SIZE, MUSEUM_Z } from './city';
import { CABIN, CABINS, RIDES } from './floors';
import { HALF_HALL, LASER_Z } from './laser-hall';
import { box, DETAILS_LAYER, mergeBoxes, setLayer } from './furniture';
import type { Spot } from './geometry';
import { MALL_PLATFORM, STREET } from './mall';
import {
  HOUSE,
  KITCHEN,
  MUSIC_ROOM,
  PUB,
  SPEAKER_POLES,
  STATION_PILLARS,
  STUDIO,
  TERRACE,
  TERRACE_DOOR,
  TVS
} from './house';
import { cylinder, WOOD } from './living-room';

/** With what holds it to the wall */
export const SPEAKER = { width: 0.32, height: 0.52 };
/** They're larger where the ceiling is high, and outside */
export const sizeOf = ({ y }: Spot) => (y > 3 ? 1.4 : 1);
/** Of the middle of the ones on a wall of the house, above everything that hangs there */
const HIGH = 4.4;
/** Under the ceilings of the pub and of the bedrooms, which are low */
const LOW = 2.8;

const [EAST, SOUTH, WEST] = [Math.PI / 2, 0, -Math.PI / 2];
const NORTH = Math.PI;
/** `facing` is where it's turned to, away from its wall */
const on = (x: number, z: number, y: number, facing: number): Spot => ({
  x,
  y,
  z,
  rotationY: facing
});
/** On the side of a pole, `radius` away from its middle */
const onPole = (pole: Spot, y: number, radius: number): Spot => ({
  ...inFrontOf(pole, 0, radius),
  y,
  rotationY: pole.rotationY
});

/** Where each touches its wall or its pole. Claimed bedrooms have none: they hear the corridor's */
export const SPEAKERS: Spot[] = [
  // On both sides of the TV of the cinema, in front of the slats of its wall
  ...[-1, 1].map((side) => on(TVS[0].place.x + side * 4.6, HOUSE.north + 0.06, HIGH, SOUTH)),
  // The LAN hall, and the arcade
  on(HOUSE.left, -6.9, HIGH, EAST),
  on(HOUSE.left, 6.45, HIGH, EAST),
  // Next to the dining table, on the last post of the windows
  on(HOUSE.right, HOUSE.south - 0.05, HIGH, NORTH),
  on(KITCHEN.left + 0.2, -8.4, HIGH, EAST),
  on(33.5, STUDIO.north, HIGH, SOUTH),
  // On the wall of the arcade
  on(MUSIC_ROOM.right - 0.22, 5.7, HIGH, WEST),
  on(PUB.right - 1.8, PUB.north, LOW - 0.05, SOUTH),
  // Beside the door of the terrace, on the posts of the windows
  on(TERRACE_DOOR.left, TERRACE.north + 0.05, HIGH, SOUTH),
  on(TERRACE_DOOR.right, TERRACE.north + 0.05, HIGH, SOUTH),
  ...SPEAKER_POLES.map((pole) => onPole(pole, 2.7, 0.05)),
  // Over the platform of the train
  onPole({ ...STATION_PILLARS[1], y: 0, rotationY: SOUTH }, LOW + 0.1, 0.1),

  // Upstairs: the hall, on the wall across from the elevator, then a corridor after the other
  ...[-1, 1].map((side) => on(side * 8.8, LANDING.south - 0.02, LOW, NORTH)),
  ...WINGS.map(({ spot }) =>
    placedFrom(spot, on(-CORRIDOR_WIDTH / 2, SHARED_LENGTH - 0.6, LOW, EAST))
  ),

  // The hub of the museum, above the drawings
  on(-HUB_SIZE / 2, MUSEUM_Z - 6.8, HIGH, EAST),
  on(HUB_SIZE / 2, MUSEUM_Z + 6.8, HIGH, WEST),

  // The Arena: along the way to the circuit, around it, then the other places to play
  ...LAMP_POSTS.map((post) => ({ ...post, rotationY: post.x < 0 ? EAST : WEST }))
    // On one side, then on the other
    .filter((_, i) => i % 4 === 0 || i % 4 === 3)
    .map((post) => onPole(post, 3.3, 0.05)),
  ...FLOODLIGHTS.map((light) => onPole(light, 3.6, 0.17)),
  on(ALLEY.left + 7, ALLEY.south, 3.8, NORTH),
  { ...fromRange(-UNIT.width / 2 - 0.1, 0), y: 3.6, rotationY: RANGE.rotationY },
  { ...fromCasino(-1.2, -CASINO_HALL.depth), y: 3.7, rotationY: CASINO.rotationY },
  // At two opposite corners of the ring
  ...[RING_MASTS[0], RING_MASTS[3]].map(({ x, z }) =>
    onPole(on(x, z, 0, Math.atan2(RING.x - x, RING.z - z)), 4.2, 0.2)
  ),

  // The mall: its platform, then the walls between the shops, on one side after the other
  on(-7.5, MALL_PLATFORM.north, LOW, SOUTH),
  on(STREET.left, STREET.south - 6.5, LOW, EAST),
  on(STREET.right, STREET.south - 17, LOW, WEST),
  on(STREET.left, STREET.south - 32.5, LOW, EAST),
  on(STREET.right, STREET.south - 44, LOW, WEST),

  // The laser tag, in its corners
  ...[-1, 1].flatMap((side) =>
    [-9, 9].map((z) => on(side * HALF_HALL.x, LASER_Z + z, 3.5, side < 0 ? EAST : WEST))
  ),

  // In every elevator, also while it moves
  ...[...Object.values(CABINS), ...RIDES].map(({ x, z }) =>
    on(x - CABIN.width / 2 + 0.5, z - CABIN.depth / 2, CABIN.height - 0.4, SOUTH)
  )
];

const [CASE, BLACK, CONE, BRASS] = [WOOD, 0x141416, 0x3a3a40, 0xb08d57];
// Down, towards people
const TILT = 0.22;
const FRONT = 0.32;
const CONES = [
  { y: -0.08, radius: 0.115 },
  { y: 0.15, radius: 0.055 }
];

/** Seen from the wall, towards +z */
function buildCase(): THREE.Object3D[] {
  const { width, height } = SPEAKER;
  const depth = 0.22;
  const tilted = new THREE.Group();
  tilted.rotation.x = TILT;
  tilted.add(
    box([width, height, depth], [0, 0, FRONT - depth / 2], CASE),
    box([width - 0.04, height - 0.04, 0.01], [0, 0, FRONT + 0.003], BLACK),
    ...CONES.map(({ y, radius }) => {
      const ring = cylinder(radius + 0.018, radius + 0.018, 0.012, [0, y, FRONT + 0.01], BRASS);
      ring.rotation.x = Math.PI / 2;
      return ring;
    })
  );
  return [
    box([0.12, 0.2, 0.03], [0, 0, 0.015], BLACK),
    box([0.05, 0.05, 0.14], [0, 0, 0.08], BLACK),
    tilted
  ];
}

function buildCones(): THREE.Object3D[] {
  const tilted = new THREE.Group();
  tilted.rotation.x = TILT;
  for (const { y, radius } of CONES) {
    const cone = cylinder(radius, radius, 0.012, [0, y, FRONT + 0.013], CONE);
    const cap = cylinder(radius * 0.4, radius * 0.45, 0.012, [0, y, FRONT + 0.022], BLACK);
    for (const part of [cone, cap]) part.rotation.x = Math.PI / 2;
    tilted.add(cone, cap);
  }
  return [tilted];
}

export function createSpeakers() {
  // All of them at once, whatever the floor: two things to draw
  const [cases, cones] = [buildCase(), buildCones()].map((parts) => {
    const { geometry, material } = mergeBoxes(parts);
    const result = new THREE.InstancedMesh(geometry, material, SPEAKERS.length);
    // Around every floor
    result.frustumCulled = false;
    result.raycast = () => {};
    return result;
  });
  const at = new THREE.Object3D();
  /** `out` is how far they are from their wall, in meters */
  function put(mesh: THREE.InstancedMesh, out: number) {
    SPEAKERS.forEach((spot, i) => {
      const { x, z } = inFrontOf(spot, 0, out);
      at.position.set(x, spot.y, z);
      at.rotation.y = spot.rotationY;
      at.scale.setScalar(sizeOf(spot));
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  put(cases, 0);
  put(cones, 0);
  const group = new THREE.Group();
  group.add(cases, cones);
  setLayer(group, DETAILS_LAYER);
  let wasOut = 0;

  return {
    group,
    /** `isPlaying` is false for who doesn't want motion */
    update(seconds: number, isPlaying: boolean) {
      // ponytail: they don't hear the music, like the bars of the jukebox
      const out = isPlaying ? 0.014 * Math.max(Math.sin(seconds * 12.5), 0) ** 3 : 0;
      if (out !== wasOut) put(cones, out);
      wasOut = out;
    }
  };
}
