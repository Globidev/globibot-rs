// The pets of the house. They follow whoever petted them last for a bit, except for the ones with
// more pride. The llm plugin knows who that is, every page moves them by itself
import * as THREE from 'three';
import { buildBubble, buildEmote } from './character';
import { buildPartyHat } from './accessories';
import { box, mergeBoxes, setTarget } from './furniture';
import { FIRE_SPOT, isChristmas, PERCH_SPOT } from './house';
import { isSlopOff } from './slop-off';
import { place } from './living-room';
import { createRound, type RoutePoint } from './rounds';
import { createWalker, findWay } from './way';

/** Same as `Follow` in the llm plugin */
export type Follow = { pet: number; id: number; for_ms: number };
/** By the clock of the page. `petted` is when, to notice each time */
export type Following = { id: number; petted: number };

// Same in the llm plugin
export const FOLLOW_MS = 30_000;
const REACH = 2.2;
const EMOTE_SECONDS = 2;
const PARROT_HEARS = 9;
const PARROT_LINE_SECONDS = 45;
const MAX_REPEATED_CHARS = 60;

type Point = { x: number; z: number };
type PetKind = {
  name: string;
  home: { x: number; y: number; z: number; yaw: number };
  // Where bubbles are, above the ground
  height: number;
  petted: string[];
};

/** Sent by index: only ever add some at the end */
export const PETS = [
  {
    name: 'guard dog',
    // Next to the elevator
    home: { x: 11.9, y: 0, z: -11.6, yaw: Math.PI - 0.5 },
    height: 1.05,
    petted: ['Woof.', '*thump thump thump*', 'Woof! (Off duty.)']
  },
  {
    name: 'parrot',
    home: { x: PERCH_SPOT.x, y: 1.42, z: PERCH_SPOT.z, yaw: Math.PI * 0.05 },
    height: 0.75,
    petted: ['SQUAWK!', 'AGAIN! AGAIN!', 'HANDS OFF THE MERCHANDISE!']
  },
  {
    name: 'pigeon',
    home: { x: -5, y: 0, z: 18.6, yaw: 0 },
    height: 0.75,
    petted: ['Coo.', '*gets rounder*', 'Coo. (He stays right here.)']
  },
  {
    name: 'cat',
    home: { x: FIRE_SPOT.x - 1.35, y: 0, z: FIRE_SPOT.z + 0.75, yaw: 0.7 },
    height: 0.7,
    petted: ['Prrrr.', '*allows it*', '*has had enough*']
  }
] satisfies PetKind[];
const [DOG, PARROT, PIGEON, CAT] = [0, 1, 2, 3];

type Rest = 'asleep' | 'sitting';
/** `yaw` is where they look while they stay */
type Stop = Point & { yaw: number; seconds: number; rest: Rest };

const CHASE_SPEED = 4.5;
const DOG_STOPS: Stop[] = [
  { ...PETS[DOG].home, seconds: 40, rest: 'asleep' },
  // On duty in front of the elevator
  { x: 7.5, z: -10, yaw: Math.PI, seconds: 10, rest: 'sitting' },
  // Hopes that the bossman drops something
  { x: 19.5, z: -8.1, yaw: -Math.PI / 2, seconds: 14, rest: 'sitting' },
  // Under the table, nearly
  { x: 14.5, z: 6.5, yaw: -Math.PI / 2, seconds: 10, rest: 'sitting' },
  // Who comes in
  { x: 2.5, z: 12, yaw: 0, seconds: 10, rest: 'sitting' },
  { x: 7, z: -5, yaw: Math.PI / 2, seconds: 8, rest: 'sitting' }
];
const CAT_STOPS: Stop[] = [
  { ...PETS[CAT].home, seconds: 40, rest: 'asleep' },
  // The LAN party
  { x: -10.5, z: -6, yaw: Math.PI / 2, seconds: 10, rest: 'sitting' },
  { x: -17.5, z: 5, yaw: Math.PI, seconds: 8, rest: 'sitting' },
  // Stares at the parrot
  { x: -6, z: 12, yaw: Math.PI, seconds: 16, rest: 'sitting' },
  // In everyone's way
  { x: 0, z: 4.5, yaw: 0, seconds: 10, rest: 'sitting' }
];

/** From one stop to the next, around the furniture */
function roam(stops: Stop[], speed: number) {
  const route = stops.flatMap((stop, i): (RoutePoint & Partial<Stop>)[] => {
    const from = stops.at(i - 1)!;
    return [...findWay(from, stop).slice(0, -1), stop];
  });
  const { roundSeconds, at } = createRound(route, speed);
  return {
    roundSeconds,
    speed,
    /** `rest` is null while they walk */
    at(seconds: number) {
      const { x, z, yaw, stop } = at(seconds);
      const { yaw: stopYaw = 0, rest = null } = stop === null ? {} : route[stop];
      return { x, z, yaw: yaw ?? stopYaw, rest };
    }
  };
}
export const createRounds = () => ({ dog: roam(DOG_STOPS, 1.5), cat: roam(CAT_STOPS, 1.1) });

const PARROT_LINES = [
  'WHO LEFT THE FRIDGE OPEN?',
  'SKIP THE SONG! SKIP THE SONG!',
  'I KNOW WHAT YOU DID LAST MOVIE NIGHT!',
  'DONER! DONER! DONER!',
  'THE PIGEON OWES ME MONEY!'
];

const PATCH = 0.5;
// From his middle, tail included
const PIGEON_SIZE = 0.34;
const PIGEON_STEP_SECONDS = 4;
/** Around the middle of his square metre, which he never leaves */
export function pigeonAt(seconds: number): Point & { yaw: number; isWalking: boolean } {
  const step = Math.floor(seconds / PIGEON_STEP_SECONDS);
  // Looks random, but it's the same for everyone
  const spot = (n: number) => ({
    x: Math.sin(n * 12.9898) * (PATCH - PIGEON_SIZE),
    z: Math.sin(n * 78.233) * (PATCH - PIGEON_SIZE)
  });
  const [from, to] = [spot(step), spot(step + 1)];
  const share = Math.min((seconds / PIGEON_STEP_SECONDS - step) * 3, 1);
  return {
    x: from.x + (to.x - from.x) * share,
    z: from.z + (to.z - from.z) * share,
    yaw: Math.atan2(from.x - to.x, from.z - to.z),
    isWalking: share < 1
  };
}

/** Said by the parrot, who has heard `text` */
export const squawk = (text: string) => {
  const heard = text.length > MAX_REPEATED_CHARS ? `${text.slice(0, MAX_REPEATED_CHARS)}…` : text;
  return `${heard.toUpperCase()}! SQUAWK!`;
};

type State = {
  now: number;
  follows: ReadonlyMap<number, Following>;
  // On this floor, null when they aren't
  placeOf: (id: number) => Point | null;
  own: Point;
  // The last one of the chat of the house
  lastSaid: { id: number; text: string } | null;
  // For a while, for reasons of its own
  catFollowsUs?: boolean;
  /** By this visitor: one of the chores */
  dogWalker?: number | null;
  pigeonNods?: boolean;
};

function removeSprite(sprite: THREE.Sprite) {
  sprite.removeFromParent();
  sprite.material.map?.dispose();
  sprite.material.dispose();
}

/** `onsound` is called with how far away it is. `isParty` on New Year's Eve */
export function createPets(onsound: (pet: number, distance: number) => void, isParty: boolean) {
  const group = new THREE.Group();
  const [dog, parrot, pigeon] = [buildDog(isParty), buildParrot(), buildPigeon()];
  const cat = buildCat(isParty);
  const pets = [dog.group, parrot.group, pigeon.group, cat.group].map((body, index) => {
    const { x, y, z, yaw } = PETS[index].home;
    body.position.set(x, y, z);
    body.rotation.y = yaw;
    setTarget(body, { type: 'pet', pet: index });
    group.add(body);
    return {
      body,
      petted: 0,
      times: 0,
      above: null as { sprite: THREE.Sprite; secondsLeft: number; rises: boolean } | null
    };
  });
  group.add(buildPerch(), buildPatch());

  const rounds = createRounds();
  const walkers = [
    { index: DOG, animal: dog, round: rounds.dog },
    { index: CAT, animal: cat, round: rounds.cat }
  ].map((pet) => ({ ...pet, walker: createWalker(CHASE_SPEED), isAway: false }));
  // Undefined at first: it's too late for what was said before
  let heard: number | null | undefined;
  let repeating: { text: string; in: number } | null = null;
  let parrotLine = Math.floor(Date.now() / 1000 / PARROT_LINE_SECONDS);

  function show(index: number, sprite: THREE.Sprite, seconds: number, rises: boolean) {
    const pet = pets[index];
    if (pet.above) removeSprite(pet.above.sprite);
    pet.above = { sprite, secondsLeft: seconds, rises };
    group.add(sprite);
  }
  const say = (index: number, text: string, isShouting = false) => {
    const sprite = buildBubble(text);
    sprite.scale.multiplyScalar(isShouting ? 0.9 : 0.6);
    show(index, sprite, 3 + text.length * 0.05, false);
  };

  function turn(body: THREE.Object3D, yaw: number, seconds: number) {
    const by = yaw - body.rotation.y;
    body.rotation.y += Math.atan2(Math.sin(by), Math.cos(by)) * (1 - Math.exp(-8 * seconds));
  }

  /** On their round, unless they follow someone, get petted or have to catch up */
  function moveWalker(
    pet: (typeof walkers)[number],
    seconds: number,
    clock: number,
    owner: Point | null,
    isPetted: boolean
  ) {
    const { index, animal, round, walker } = pet;
    const { body } = pets[index];
    const usual = round.at(clock);
    const { x, z } = body.position;
    if (owner || isPetted) pet.isAway = true;
    if (!pet.isAway) {
      body.position.set(usual.x, 0, usual.z);
      turn(body, usual.yaw, seconds);
      animal.update(seconds, clock, usual.rest ? 0 : round.speed, usual.rest);
      return;
    }
    const goal = owner ?? usual;
    const distance = Math.hypot(goal.x - x, goal.z - z);
    if (owner ? distance < 1.4 : isPetted) {
      walker.stop();
      if (owner) turn(body, Math.atan2(x - goal.x, z - goal.z), seconds);
      animal.update(seconds, clock, 0, 'sitting');
      return;
    }
    const next = walker.walk(seconds, { x, z }, goal);
    body.position.set(next.x, 0, next.z);
    if (next.yaw !== null) turn(body, next.yaw, seconds);
    animal.update(seconds, clock, next.yaw === null ? 0 : CHASE_SPEED, null);
    // Where the way ends is a bit next to it
    if (!owner && Math.hypot(usual.x - next.x, usual.z - next.z) < 0.5) pet.isAway = false;
  }

  function moveParrot(seconds: number, clock: number, owner: Point | null) {
    const { body } = pets[PARROT];
    const { home } = PETS[PARROT];
    // Around their head
    const goal = owner
      ? {
          x: owner.x + Math.cos(clock * 1.6) * 1.1,
          y: 1.75 + 0.15 * Math.sin(clock * 2.3),
          z: owner.z + Math.sin(clock * 1.6) * 1.1
        }
      : home;
    const way = new THREE.Vector3(goal.x, goal.y, goal.z).sub(body.position);
    const distance = way.length();
    const step = Math.min(7 * seconds, distance);
    if (distance > 0.001) body.position.addScaledVector(way, step / distance);
    const isFlying = owner !== null || distance > 0.05;
    turn(body, isFlying ? Math.atan2(-way.x, -way.z) : home.yaw, seconds);
    parrot.update(clock, isFlying);
  }

  return {
    group,
    dogAt: (): Point => pets[DOG].body.position,
    /** The closest one we can reach */
    near(own: Point): number | null {
      let best: number | null = null;
      let bestDistance = REACH;
      pets.forEach(({ body }, index) => {
        const distance = Math.hypot(body.position.x - own.x, body.position.z - own.z);
        if (distance < bestDistance) [best, bestDistance] = [index, distance];
      });
      return best;
    },
    update(
      seconds: number,
      {
        now,
        follows,
        placeOf,
        own,
        lastSaid,
        catFollowsUs = false,
        dogWalker = null,
        pigeonNods = false
      }: State
    ) {
      const clock = Date.now() / 1000;
      const owners = pets.map((pet, index) => {
        const follow = follows.get(index);
        if (!follow) return null;
        const distance = Math.hypot(pet.body.position.x - own.x, pet.body.position.z - own.z);
        // Not for the ones from before we came
        if (follow.petted > pet.petted && now - follow.petted < 1000) {
          const lines = PETS[index].petted;
          if (pet.times % 2 === 0) {
            const heart = buildEmote('❤️');
            heart.scale.setScalar(0.4);
            show(index, heart, EMOTE_SECONDS, true);
          } else say(index, lines[Math.floor(pet.times / 2) % lines.length], index === PARROT);
          pet.times++;
          onsound(index, distance);
        }
        pet.petted = follow.petted;
        return now - follow.petted < FOLLOW_MS ? placeOf(follow.id) : null;
      });

      const isPetted = (index: number) => now - pets[index].petted < 3000 && pets[index].times > 0;
      for (const pet of walkers) {
        // The cat follows nobody, or nearly
        const walked = dogWalker === null ? null : placeOf(dogWalker);
        const owner =
          pet.index === CAT ? (catFollowsUs ? own : null) : (walked ?? owners[pet.index]);
        moveWalker(pet, seconds, clock, owner, isPetted(pet.index));
      }
      moveParrot(seconds, clock, owners[PARROT]);

      const patch = PETS[PIGEON].home;
      const { x, z, yaw, isWalking } = pigeonAt(clock);
      pets[PIGEON].body.position.set(patch.x + x, 0, patch.z + z);
      turn(pets[PIGEON].body, yaw, seconds);
      pigeon.update(clock, isWalking && !pigeonNods, isPetted(PIGEON), pigeonNods);

      // The parrot repeats what people write, now and then says something by itself
      const isNew = heard !== undefined && lastSaid && lastSaid.id !== heard;
      if (isNew && !repeating) repeating = { text: squawk(lastSaid.text), in: 1.5 };
      heard = lastSaid?.id ?? null;
      const { x: parrotX, z: parrotZ } = pets[PARROT].body.position;
      const parrotDistance = Math.hypot(parrotX - own.x, parrotZ - own.z);
      const line = Math.floor(clock / PARROT_LINE_SECONDS);
      if (line !== parrotLine && !repeating) {
        repeating = { text: PARROT_LINES[line % PARROT_LINES.length], in: 0 };
      }
      parrotLine = line;
      if (repeating && (repeating.in -= seconds) <= 0) {
        if (parrotDistance < PARROT_HEARS) {
          say(PARROT, repeating.text, true);
          onsound(PARROT, parrotDistance);
        }
        repeating = null;
      }

      pets.forEach((pet, index) => {
        if (!pet.above) return;
        pet.above.secondsLeft -= seconds;
        const { sprite, secondsLeft, rises } = pet.above;
        const { x, y, z } = pet.body.position;
        const risen = rises ? (EMOTE_SECONDS - secondsLeft) * 0.25 : 0;
        sprite.position.set(x, y + PETS[index].height + risen, z);
        if (secondsLeft > 0) return;
        removeSprite(sprite);
        pet.above = null;
      });
    }
  };
}

type Animal = {
  size: number;
  fur: number;
  paws: number;
  // Of the body, the head and the tail, each around its own middle
  body: THREE.Object3D[];
  head: THREE.Object3D[];
  tail: THREE.Object3D[];
  // How much the tail goes up, and how often it wags
  tailLift: number;
  wag: number;
};

/** With the nose that goes with them. He agreed to it for a sausage */
const buildAntlers = () => [
  box([0.065, 0.055, 0.035], [0, 0.03, -0.285], 0xef2b2b),
  ...[-1, 1].flatMap((side) => {
    const parts = [
      box([0.03, 0.3, 0.03], [side * 0.08, 0.3, 0], 0x8b5e34),
      box([0.025, 0.14, 0.025], [side * 0.15, 0.36, 0], 0x8b5e34),
      box([0.025, 0.11, 0.025], [side * 0.05, 0.42, -0.02], 0x8b5e34)
    ];
    parts.forEach((part, i) => (part.rotation.z = -side * [0.3, 0.95, -0.35][i]));
    return parts;
  })
];

/** Between their ears */
function buildPetHat(color: number) {
  const hat = place({ x: 0, y: 0, z: 0, rotationY: 0 }, buildPartyHat(color));
  hat.scale.setScalar(0.75);
  return hat;
}

function buildDog(isParty: boolean) {
  const [FUR, DARK] = [0xb98a55, 0x2f2620];
  return buildAnimal({
    size: 1,
    fur: FUR,
    paws: FUR,
    body: [
      box([0.28, 0.28, 0.68], [0, 0, 0], FUR),
      box([0.285, 0.1, 0.5], [0, 0.1, 0.04], DARK),
      // On duty
      box([0.3, 0.06, 0.07], [0, 0.06, -0.29], 0xb91c1c),
      box([0.05, 0.06, 0.02], [0, 0, -0.35], 0xe0b03c)
    ],
    head: [
      box([0.25, 0.24, 0.24], [0, 0.04, 0], FUR),
      box([0.14, 0.12, 0.17], [0, -0.02, -0.19], DARK),
      box([0.05, 0.04, 0.02], [0, 0.03, -0.28], 0x111111),
      box([0.06, 0.02, 0.08], [0, -0.09, -0.2], 0xd98a8a),
      ...[-1, 1].flatMap((side) => [
        box([0.07, 0.15, 0.05], [side * 0.09, 0.2, 0.03], DARK),
        box([0.035, 0.035, 0.02], [side * 0.07, 0.07, -0.12], 0x111111)
      ]),
      ...(isParty ? [buildPetHat(0x2563eb)] : isChristmas(Date.now()) ? buildAntlers() : [])
    ],
    tail: [box([0.06, 0.06, 0.28], [0, 0, 0.13], DARK)],
    tailLift: 0.7,
    wag: 14
  });
}

function buildCat(isParty: boolean) {
  const [FUR, STRIPE, WHITE] = [0xd98236, 0x9a4f1c, 0xf2ead8];
  return buildAnimal({
    size: 0.68,
    fur: FUR,
    paws: WHITE,
    body: [
      box([0.24, 0.25, 0.62], [0, 0, 0], FUR),
      box([0.16, 0.16, 0.02], [0, -0.03, -0.315], WHITE),
      ...[-0.14, 0.04, 0.22].map((z) => box([0.25, 0.14, 0.06], [0, 0.06, z], STRIPE))
    ],
    head: [
      box([0.3, 0.25, 0.23], [0, 0.05, 0], FUR),
      box([0.16, 0.09, 0.05], [0, -0.02, -0.13], WHITE),
      box([0.04, 0.03, 0.02], [0, 0.025, -0.155], 0xe58a8a),
      ...[-0.07, 0, 0.07].map((x) => box([0.03, 0.02, 0.14], [x, 0.18, -0.045], STRIPE)),
      ...[-1, 1].flatMap((side) => [
        box([0.1, 0.07, 0.05], [side * 0.095, 0.2, 0.02], FUR),
        box([0.055, 0.06, 0.05], [side * 0.105, 0.26, 0.02], FUR),
        box([0.05, 0.05, 0.02], [side * 0.095, 0.2, -0.008], 0xe58a8a),
        box([0.055, 0.055, 0.02], [side * 0.08, 0.08, -0.11], 0x86c232),
        box([0.018, 0.05, 0.02], [side * 0.08, 0.08, -0.115], 0x111111),
        // Whiskers
        box([0.13, 0.008, 0.008], [side * 0.15, 0, -0.13], WHITE)
      ]),
      ...(isParty ? [buildPetHat(0x10b981)] : [])
    ],
    tail: [
      box([0.055, 0.055, 0.34], [0, 0, 0.16], FUR),
      box([0.06, 0.06, 0.06], [0, 0, 0.2], STRIPE),
      box([0.057, 0.057, 0.06], [0, 0, 0.35], WHITE)
    ],
    tailLift: 1.1,
    wag: 2.5
  });
}

/** On four legs. Everyone looks towards -z */
function buildAnimal({
  size,
  fur,
  paws,
  body,
  head: face,
  tail: tailParts,
  tailLift,
  wag
}: Animal) {
  const group = new THREE.Group();
  const animal = new THREE.Group();
  animal.scale.setScalar(size);
  group.add(animal);
  const upper = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  upper.add(mergeBoxes(body), head, tail);
  head.position.set(0, 0.2, -0.38);
  head.add(mergeBoxes(face));
  tail.position.set(0, 0.1, 0.33);
  tail.add(mergeBoxes(tailParts));
  const isSlopDay = isSlopOff(Date.now());
  if (isSlopDay) {
    const other = tail.children[0].clone();
    other.rotation.y = 0.9;
    tail.add(other);
  }
  const legs = [-1, 1].flatMap((side) =>
    (isSlopDay ? [-0.25, 0, 0.25] : [-0.25, 0.25]).map((z) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.09, 0.32, z);
      leg.add(
        mergeBoxes([
          box([0.08, 0.26, 0.09], [0, -0.13, 0], fur),
          box([0.085, 0.06, 0.11], [0, -0.29, -0.01], paws)
        ])
      );
      return { leg, isBack: z > 0, phase: side * z > 0 ? 0 : Math.PI };
    })
  );
  animal.add(upper, ...legs.map(({ leg }) => leg));
  // From 0 to 1
  let [sleep, sit, stride] = [0, 0, 0];
  return {
    group,
    update(seconds: number, clock: number, speed: number, rest: Rest | null) {
      const share = 1 - Math.exp(-6 * seconds);
      sleep += (Number(rest === 'asleep') - sleep) * share;
      sit += (Number(rest === 'sitting') - sit) * share;
      stride += ((speed * seconds) / size) * 4;
      // Breathes
      upper.position.y = 0.42 - 0.27 * sleep - 0.07 * sit + 0.008 * Math.sin(clock * 2);
      upper.rotation.x = 0.6 * sit;
      // On its paws when it sleeps, looks around when it sits
      head.position.y = 0.2 - 0.14 * sleep;
      head.rotation.set(-0.6 * sit, 0.5 * sit * Math.sin(clock * 0.7), 0.12 * sleep);
      const nod = speed > 0 ? 0.03 * Math.sin(stride * 2) : 0;
      head.position.y += nod;
      tail.rotation.x = -tailLift * (1 - sleep) * (1 - 0.6 * sit);
      tail.rotation.y = 0.9 * sleep + Math.sin(clock * wag) * 0.5 * (1 - sleep);
      for (const { leg, isBack, phase } of legs) {
        leg.scale.y = 1 - 0.75 * sleep - (isBack ? 0.65 * sit : 0);
        leg.position.y = 0.32 * leg.scale.y;
        leg.rotation.x = speed > 0 ? Math.sin(stride + phase) * 0.6 : 0;
      }
    }
  };
}

function buildParrot() {
  const [RED, BLUE, YELLOW] = [0xdc2626, 0x2563eb, 0xfacc15];
  const group = new THREE.Group();
  group.add(
    mergeBoxes([
      box([0.17, 0.27, 0.17], [0, 0.16, 0], RED),
      box([0.16, 0.15, 0.17], [0, 0.36, -0.02], RED),
      box([0.1, 0.1, 0.02], [0, 0.36, -0.11], 0xf8f8f5),
      box([0.06, 0.09, 0.08], [0, 0.345, -0.14], 0x1c1917),
      box([0.09, 0.3, 0.03], [0, -0.03, 0.1], BLUE),
      ...[-1, 1].flatMap((side) => [
        box([0.02, 0.03, 0.03], [side * 0.082, 0.39, -0.05], 0x111111),
        box([0.03, 0.05, 0.05], [side * 0.04, 0.02, -0.02], 0x57534e)
      ])
    ])
  );
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.09, 0.27, 0);
    wing.add(
      mergeBoxes([
        box([0.03, 0.12, 0.15], [side * 0.015, -0.05, 0.01], YELLOW),
        box([0.03, 0.15, 0.13], [side * 0.015, -0.18, 0.03], BLUE)
      ])
    );
    group.add(wing);
    return { wing, side };
  });
  return {
    group,
    update(clock: number, isFlying: boolean) {
      const open = isFlying ? 1.3 + 0.8 * Math.sin(clock * 22) : 0;
      for (const { wing, side } of wings) wing.rotation.z = side * open;
      group.rotation.x = isFlying ? -0.5 : 0;
      // Impatient
      group.rotation.z = isFlying ? 0 : 0.09 * Math.sin(clock * 3);
    }
  };
}

function buildPigeon() {
  const [GREY, DARK, NECK] = [0x8b93a1, 0x4b5260, 0x2f8f7a];
  const group = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  // Chonky
  body.add(
    mergeBoxes([
      box([0.34, 0.28, 0.36], [0, 0.24, 0], GREY),
      box([0.28, 0.2, 0.08], [0, 0.23, -0.2], GREY),
      box([0.36, 0.05, 0.26], [0, 0.25, 0.04], DARK),
      box([0.2, 0.04, 0.2], [0, 0.28, 0.24], DARK)
    ])
  );
  head.position.set(0, 0.36, -0.14);
  head.add(
    mergeBoxes([
      box([0.16, 0.08, 0.15], [0, 0.03, 0], NECK),
      box([0.13, 0.13, 0.13], [0, 0.12, -0.01], GREY),
      box([0.04, 0.03, 0.07], [0, 0.1, -0.1], 0x1c1917),
      ...[-1, 1].map((side) => box([0.02, 0.03, 0.03], [side * 0.066, 0.14, -0.03], 0xea580c))
    ])
  );
  const feet = mergeBoxes(
    [-1, 1].map((side) => box([0.05, 0.1, 0.07], [side * 0.08, 0.05, 0], 0xf08a8a))
  );
  group.add(body, head, feet);
  return {
    group,
    update(clock: number, isWalking: boolean, isPuffed: boolean, isNodding: boolean) {
      const size = isPuffed ? 1.25 + 0.03 * Math.sin(clock * 9) : 1;
      body.scale.set(size, isPuffed ? 1.1 : 1, size);
      // Nods with every step, and looks for crumbs when he stops
      head.position.z = -0.14 + (isWalking ? 0.04 * Math.sin(clock * 16) : 0);
      const peck = isWalking || isPuffed || isNodding ? 0 : Math.max(Math.sin(clock * 5), 0);
      head.rotation.x = isNodding ? -0.4 * Math.max(Math.sin(clock * 5), 0) : -1.1 * peck;
      head.position.y = 0.36 - 0.1 * peck;
    }
  };
}

function buildPerch() {
  const perch = mergeBoxes([
    box([0.46, 0.05, 0.46], [0, 0.025, 0], 0x3a2217),
    box([0.07, 1.4, 0.07], [0, 0.7, 0], 0x5a3a24),
    box([0.6, 0.05, 0.05], [0, 1.4, 0], 0x5a3a24),
    box([0.1, 0.09, 0.1], [0.27, 1.45, 0], 0xb0b6c0)
  ]);
  perch.position.set(PERCH_SPOT.x, 0, PERCH_SPOT.z);
  return perch;
}

/** The square metre of the pigeon, drawn with chalk */
function buildPatch() {
  const patch = mergeBoxes(
    [-1, 1].flatMap((side) => [
      box([2 * PATCH + 0.04, 0.008, 0.04], [0, 0.006, side * PATCH], 0xf8f8f5),
      box([0.04, 0.008, 2 * PATCH], [side * PATCH, 0.006, 0], 0xf8f8f5)
    ])
  );
  const { x, z } = PETS[PIGEON].home;
  patch.position.set(x, 0, z);
  return patch;
}
