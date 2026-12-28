// The elevator between the floors of the house: a cabin on each, and one for each way it goes
import * as THREE from 'three';
import { buildBubble } from './character';
import { box, buildNamePlate, mergeBoxes } from './furniture';
import {
  CABIN,
  cabinAt,
  CABINS,
  ELEVATOR_FLOORS,
  FLOOR_NAMES,
  rideAt,
  RIDES,
  type ElevatorFloor,
  type Floor
} from './floors';
import { glow, place } from './living-room';

// After a button is pressed, which closes the doors
const LEAVES_AFTER = 1;
const RIDE_SECONDS = 3.2;
const DOOR_SECONDS = 0.7;
// Of someone in front of it
const NOTICE_DISTANCE = 2.8;

const BRASS = 0xb08d57;
const DARK = 0x24262d;
const GOLD = 0xb8862f;
const WOOD = 0x5a3a24;

type Point = { x: number; z: number };

/** `goingTo` is the button they pressed */
export type Passenger = Point & { goingTo: Floor | null };

const isAbove = (floor: ElevatorFloor, other: ElevatorFloor) =>
  ELEVATOR_FLOORS.indexOf(floor) < ELEVATOR_FLOORS.indexOf(other);

/** Takes someone to the floor they pick, with everyone who's in the cabin with them */
export function createRide() {
  let goingTo: Floor | null = null;
  let waited = 0;
  let ridden = 0;
  return {
    get goingTo() {
      return goingTo;
    },
    press(own: Point, floor: Floor) {
      const current = cabinAt(own);
      // It doesn't go to the mall
      if (RIDES.some(({ from, to }) => from === current && to === floor)) goingTo ??= floor;
    },
    /** Whether they can't walk out anymore */
    isShut: (own: Point) =>
      rideAt(own) !== undefined || (goingTo !== null && cabinAt(own) !== undefined),
    /** Moves `own` to the next place */
    update(seconds: number, own: Point, others: Passenger[]) {
      const ride = rideAt(own);
      if (ride) {
        ridden += seconds;
        if (ridden >= RIDE_SECONDS) move(own, ride, CABINS[ride.to]);
        return;
      }
      ridden = 0;
      const floor = cabinAt(own);
      if (!floor) {
        goingTo = null;
        waited = 0;
        return;
      }
      // Whoever pressed first, or who already left if we came in right after
      goingTo ??=
        others.find((other) => cabinAt(other) === floor && other.goingTo)?.goingTo ?? null;
      goingTo ??= others.map(rideAt).find((ride) => ride?.from === floor)?.to ?? null;
      if (goingTo === null) return;
      waited += seconds;
      if (waited < LEAVES_AFTER) return;
      const next = RIDES.find(({ from, to }) => from === floor && to === goingTo);
      goingTo = null;
      waited = 0;
      if (next) move(own, CABINS[floor], next);
    }
  };
}

function move(own: Point, from: Point, to: Point) {
  own.x += to.x - from.x;
  own.z += to.z - from.z;
}

// Through the intercom, for whoever isn't alone in there
const SMALL_TALK = [
  'Butler: "Going up, or down. One of the two."',
  'Bossman: "Lift is long, boss. You want something for the way?"',
  'Butler: "The weather in the shaft is mild."',
  'Bossman: "Two in one lift? That is a large order."',
  'Butler: "Do not make eye contact. It only encourages them."',
  'Bossman: "I had this lift in my shop once. It was a freezer."',
  'Butler: "The music was chosen by nobody. We have asked."',
  'Bossman: "Garlic mayo on the buttons. Not me, boss."',
  'Butler: "Should we stop between floors, there is a protocol. It is waiting."',
  'Bossman: "If you smell onions, that is normal."'
];
const TALK_EVERY_SECONDS = 20;

/** The same for everyone in there */
export const smallTalkAt = (seconds: number) =>
  SMALL_TALK[Math.floor(seconds / TALK_EVERY_SECONDS) % SMALL_TALK.length];

/** What the intercom says in the cabin we're in, from floor to floor */
export function createIntercom() {
  const group = new THREE.Group();
  let bubble: THREE.Sprite | null = null;
  return {
    group,
    update(own: Point, others: Point[]) {
      const cabin = cabinOf(own);
      if (!cabin) {
        if (bubble) {
          group.remove(bubble);
          bubble.material.map?.dispose();
          bubble.material.dispose();
        }
        bubble = null;
        return;
      }
      const hasCompany = others.some((other) => {
        const place = cabinOf(other);
        return place?.x === cabin.x && place.z === cabin.z;
      });
      if (!bubble && hasCompany) {
        bubble = buildBubble(smallTalkAt(Date.now() / 1000));
        bubble.scale.multiplyScalar(0.8);
        group.add(bubble);
      }
      // Under the name plate over the doors
      group.position.set(cabin.x, 1.9, cabin.z + CABIN.depth / 2 - 0.15);
    }
  };
}

/** The middle of the one someone is in, also while it moves */
export function cabinOf(point: Point): Point | undefined {
  const floor = cabinAt(point);
  return floor ? CABINS[floor] : rideAt(point);
}

export function createElevator() {
  const group = new THREE.Group();
  const cabins = ELEVATOR_FLOORS.map((floor) => {
    const cabin = buildCabin(FLOOR_NAMES[floor], true);
    cabin.group.position.set(CABINS[floor].x, 0, CABINS[floor].z);
    group.add(cabin.group);
    return { floor, ...cabin, openness: 0 };
  });
  const rides = RIDES.map(({ from, to, x, z }) => {
    const isGoingUp = isAbove(to, from);
    const cabin = buildCabin(`${isGoingUp ? '▲' : '▼'} ${FLOOR_NAMES[to]}`, false);
    cabin.group.position.set(x, 0, z);
    group.add(cabin.group);
    return { isGoingUp, ...cabin };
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
      for (const { isGoingUp, slide } of rides) slide(isGoingUp ? -time : time);
    }
  };
}

/** `title` is what it says inside */
function buildCabin(title: string, isOnFloor: boolean) {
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

  const inside = buildNamePlate(1.5, title);
  inside.position.set(0, 2.47, d - 0.06);
  inside.rotation.y = Math.PI;
  const outside = buildNamePlate(
    1.9,
    'Elevator',
    ELEVATOR_FLOORS.map((floor) => FLOOR_NAMES[floor]).join(' · '),
    56
  );
  // Right above the doors: the ceiling of the bedrooms is low
  outside.position.set(0, 2.62, d + 0.08);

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
