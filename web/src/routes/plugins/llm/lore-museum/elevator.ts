// The elevator between the floors of the house: a cabin on each, and one for each way it goes
import * as THREE from 'three';
import { box, buildNamePlate, mergeBoxes } from './furniture';
import { CABIN, cabinAt, CABINS, FLOORS, otherFloor, ridingTo, SHAFTS, type Floor } from './floors';
import { glow, place } from './living-room';

// Of someone who stands in it
const CLOSES_AFTER = 1;
const LEAVES_AFTER = 1.9;
const RIDE_SECONDS = 3.2;
const DOOR_SECONDS = 0.7;
// Of someone in front of it
const NOTICE_DISTANCE = 2.8;

const BRASS = 0xb08d57;
const DARK = 0x24262d;
const GOLD = 0xb8862f;
const WOOD = 0x5a3a24;

type Point = { x: number; z: number };

const NAMES: Record<Floor, string> = { house: 'The house', museum: 'Museum of Lore' };
const arrowTo = (floor: Floor) => (floor === 'museum' ? '▼' : '▲');

/** Where someone who rides it goes, without anything to press: there are two floors */
export function createRide() {
  let waited = 0;
  let ridden = 0;
  // They have to walk out before it takes them back
  let hasArrived = false;
  return {
    /** Whether they can still walk out */
    isShut: (own: Point) =>
      ridingTo(own) !== undefined ||
      (cabinAt(own) !== undefined && !hasArrived && waited > CLOSES_AFTER),
    /** Moves `own` to the next place. `others` who leave take whoever is in the cabin along */
    update(seconds: number, own: Point, others: Point[]) {
      const goal = ridingTo(own);
      if (goal) {
        ridden += seconds;
        if (ridden < RIDE_SECONDS) return;
        move(own, SHAFTS[goal], CABINS[goal]);
        hasArrived = true;
        return;
      }
      ridden = 0;
      const floor = cabinAt(own);
      if (!floor) {
        waited = 0;
        hasArrived = false;
        return;
      }
      if (hasArrived) return;
      waited += seconds;
      const to = otherFloor(floor);
      if (others.some((other) => ridingTo(other) === to)) waited = Math.max(waited, CLOSES_AFTER);
      if (waited < LEAVES_AFTER) return;
      waited = 0;
      move(own, CABINS[floor], SHAFTS[to]);
    }
  };
}

function move(own: Point, from: Point, to: Point) {
  own.x += to.x - from.x;
  own.z += to.z - from.z;
}

export function createElevator() {
  const group = new THREE.Group();
  const cabins = FLOORS.map((floor) => {
    const cabin = buildCabin(otherFloor(floor), true);
    cabin.group.position.set(CABINS[floor].x, 0, CABINS[floor].z);
    group.add(cabin.group);
    return { floor, ...cabin, openness: 0 };
  });
  const shafts = FLOORS.map((floor) => {
    const cabin = buildCabin(floor, false);
    cabin.group.position.set(SHAFTS[floor].x, 0, SHAFTS[floor].z);
    group.add(cabin.group);
    return { floor, ...cabin };
  });

  return {
    group,
    /** `time` stands still for who doesn't want motion */
    update(seconds: number, time: number, own: Point, others: Point[], isOwnShut: boolean) {
      for (const cabin of cabins) {
        const { x, z } = CABINS[cabin.floor];
        const isInside = cabinAt(own) === cabin.floor;
        const isAwaited = [own, ...others].some(
          (person) =>
            cabinAt(person) !== cabin.floor &&
            Math.hypot(person.x - x, person.z - z - CABIN.depth / 2 - 0.8) < NOTICE_DISTANCE
        );
        const isOpening = isInside ? !isOwnShut : isAwaited;
        const change = seconds / DOOR_SECONDS;
        cabin.openness = THREE.MathUtils.clamp(
          cabin.openness + (isOpening ? change : -change),
          0,
          1
        );
        cabin.open(THREE.MathUtils.smoothstep(cabin.openness, 0, 1));
      }
      for (const { floor, slide } of shafts) slide(floor === 'museum' ? time : -time);
    }
  };
}

function buildCabin(to: Floor, isOnFloor: boolean) {
  const { width, depth, height, opening } = CABIN;
  const [w, d] = [width / 2, depth / 2];
  const side = (width - opening) / 2;
  const solid = [
    box([width, 0.03, depth], [0, 0.015, 0], WOOD),
    box([width + 0.2, 0.1, depth + 0.1], [0, height + 0.05, 0], DARK),
    // A slit in the back, to see the floors pass by
    ...[-1, 1].flatMap((way) => [
      box([w - 0.3, height, 0.1], [way * (w / 2 + 0.15), height / 2, -d - 0.05], BRASS),
      box([0.1, height, depth], [way * (w + 0.05), height / 2, 0], BRASS),
      box([side, height, 0.1], [way * (opening / 2 + side / 2), height / 2, d], BRASS),
      box([0.05, 0.06, depth - 0.5], [way * (w - 0.08), 1, 0], GOLD),
      box([0.02, 0.9, depth - 0.3], [way * (w - 0.01), 0.5, 0], WOOD)
    ]),
    box([1.6, height, 0.04], [0, height / 2, -d - 0.3], DARK),
    box([opening, height - 2.25, 0.1], [0, (height + 2.25) / 2, d], BRASS),
    // Around the doors, outside
    ...[-1, 1].map((way) =>
      box([0.08, 2.3, 0.06], [way * (opening / 2 + 0.04), 1.15, d + 0.07], GOLD)
    ),
    box([opening + 0.24, 0.08, 0.06], [0, 2.29, d + 0.07], GOLD)
  ];
  if (isOnFloor) {
    // Up to the ceiling, as if it went on behind it
    solid.push(box([width + 0.2, 4, depth + 0.1], [0, height + 2.1, 0], WOOD));
  }
  const lamp = glow(new THREE.PlaneGeometry(1.6, 1.6), { color: 0xffedd0 });
  lamp.rotation.x = Math.PI / 2;
  lamp.position.y = height - 0.01;

  const inside = buildNamePlate(1.5, `${arrowTo(to)} ${NAMES[to]}`);
  inside.position.set(0, 2.47, d - 0.06);
  inside.rotation.y = Math.PI;
  const outside = buildNamePlate(
    1.9,
    `${arrowTo(to)} ${NAMES[to]}`,
    'Step in, it leaves by itself'
  );
  outside.position.set(0, height + 0.35, d + 0.08);

  const leaves = [-1, 1].map((way) => {
    const leaf = mergeBoxes([
      box([opening / 2, 2.25, 0.05], [(way * opening) / 4, 1.125, 0], 0xa7adb8),
      box([0.03, 2.25, 0.055], [way * 0.03, 1.125, 0], DARK)
    ]);
    leaf.position.z = d - 0.08;
    return { leaf, way };
  });
  const strips = isOnFloor
    ? []
    : [0, 1, 2].map(() => {
        const strip = glow(new THREE.PlaneGeometry(0.56, 0.3), { color: 0xffc46b });
        strip.position.z = -d - 0.27;
        return strip;
      });
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
      mergeBoxes(solid),
      lamp,
      inside,
      outside,
      ...leaves.map(({ leaf }) => leaf),
      ...strips
    ]),
    open(share: number) {
      // Behind the sides, which are narrower: they get thinner instead of sticking out
      for (const { leaf, way } of leaves) {
        leaf.position.x = way * share * (opening / 2);
        leaf.scale.x = 1 - 0.5 * share;
      }
    },
    slide(time: number) {
      strips.forEach((strip, i) => {
        const share = (((time * 0.9 + i / strips.length) % 1) + 1) % 1;
        strip.position.y = share * height;
      });
    }
  };
}
