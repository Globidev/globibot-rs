// The boxing ring of the arena. The plugin (`boxing.rs`) decides what hits and who wins, and moves
// the bot. The website moves who fights, sends what they do, and shows it
import * as THREE from 'three';
import { ARM_LENGTH } from './acts';
import { HALF_RING, RING } from './arena';
import { createRingLooks, CORNER_COLORS } from './boxing-ring';
import { createCharacter } from './character';
import { box, disposeGroup } from './furniture';
import { beep, playSlap } from './sounds';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

export type Stance = 'open' | 'guard' | 'duck';
export type Boxer = {
  /** Of their connection, null for the bot, and for who left */
  id: number | null;
  member: DiscordMember;
  /** From the middle of the ring */
  at: [x: number, z: number];
  stance: Stance;
  health: number;
  stamina: number;
  downs: number;
  presses_left: number;
  points: number;
};
export type BoxingNow = {
  boxers: [Boxer | null, Boxer | null];
  phase: 'waiting' | 'ready' | 'fighting' | 'down' | 'break' | 'over';
  /** Until the next phase, in seconds */
  left: number;
  round: number;
  rounds: number;
  winner: number | null;
  ending: 'knockout' | 'points' | 'left' | null;
};
/** What someone did. `side` is theirs */
export type BoxingMove = {
  side: number;
  move: 'jab' | 'heavy' | 'missed' | 'blocked' | 'hit' | 'hit_hard' | 'knocked_down';
};

/** Same in the plugin, in seconds */
export const PUNCHES = {
  jab: { seconds: 0.13, rest: 0.38, stamina: 9 },
  heavy: { seconds: 0.55, rest: 1.15, stamina: 24 }
};
const CORNER = 2.2;
const SPEED = { open: 2.7, guard: 1.5, duck: 1.2 };
/** Between two boxers. Punches go further */
const CLOSEST = 1;
const NEAR = 1.7;
const FALL_SECONDS = 0.5;

type Point = { x: number; z: number };

export const cornerOf = (side: number): Point & { yaw: number } => {
  const at = side === 0 ? -CORNER : CORNER;
  // Towards the middle
  return { x: at, z: at, yaw: Math.atan2(at, at) };
};

export const sideOf = (boxing: BoxingNow | null, id: number | null) => {
  const side = id === null ? -1 : (boxing?.boxers.findIndex((boxer) => boxer?.id === id) ?? -1);
  return side === -1 ? null : side;
};

export const isNearRing = ({ x, z }: Point) =>
  Math.max(Math.abs(x - RING.x), Math.abs(z - RING.z)) < RING.size / 2 + NEAR;

/** Between the ropes, and not through each other. From the middle of the ring */
export function keepInRing(at: Point, other: Point | null): Point {
  let { x, z } = at;
  if (other) {
    const [dx, dz] = [x - other.x, z - other.z];
    const distance = Math.hypot(dx, dz);
    if (distance < CLOSEST) {
      // Away from them, whatever way when they're at the same place
      const [ux, uz] = distance > 0.001 ? [dx / distance, dz / distance] : [1, 0];
      [x, z] = [other.x + ux * CLOSEST, other.z + uz * CLOSEST];
    }
  }
  const clamp = (value: number) => Math.min(Math.max(value, -HALF_RING), HALF_RING);
  return { x: clamp(x), z: clamp(z) };
}

/** One step of who fights: `ahead` is towards the other one, `aside` around them */
export function stepAround(
  at: Point,
  other: Point,
  [aside, ahead]: [number, number],
  stance: Stance,
  seconds: number
): Point {
  const [dx, dz] = [other.x - at.x, other.z - at.z];
  const distance = Math.hypot(dx, dz) || 1;
  const [ux, uz] = [dx / distance, dz / distance];
  const step = (SPEED[stance] * seconds) / Math.max(Math.hypot(aside, ahead), 1);
  return keepInRing(
    { x: at.x + (ux * ahead - uz * aside) * step, z: at.z + (uz * ahead + ux * aside) * step },
    other
  );
}

type Body = Pick<ReturnType<typeof createCharacter>, 'group' | 'parts'>;
/** How someone moves right now */
type Motion = {
  punch: { isHeavy: boolean; age: number } | null;
  hitAge: number;
  wasHard: boolean;
  // From 0 to 1
  guard: number;
  fallen: number;
};
const still = (): Motion => ({ punch: null, hitAge: 9, wasHard: false, guard: 0, fallen: 0 });

/** How far the fist is: back before a heavy one, then ahead, from -1 to 1 */
export function reachOf({ isHeavy, age }: NonNullable<Motion['punch']>): number {
  const { seconds } = isHeavy ? PUNCHES.heavy : PUNCHES.jab;
  if (isHeavy && age < seconds * 0.8) {
    return -THREE.MathUtils.smoothstep(age, 0, seconds * 0.5);
  }
  const from = isHeavy ? seconds * 0.8 : 0;
  if (age < seconds) return THREE.MathUtils.mapLinear(age, from, seconds, isHeavy ? -1 : 0, 1);
  return 1 - THREE.MathUtils.smoothstep(age, seconds + 0.05, seconds + 0.3);
}

export function createBoxing(callbacks: {
  ownId: () => number | null;
  /** Of the others */
  bodyOf: (id: number) => Body | null;
  loadAvatar: (member: DiscordMember) => THREE.Texture;
  onpunch: (isHeavy: boolean) => void;
  onstance: (stance: Stance) => void;
  /** Also without motion */
  isStill: () => boolean;
  /** From 0 to 1, with how far we are */
  loudness: () => number;
}) {
  const group = new THREE.Group();
  group.position.set(RING.x, 0, RING.z);
  const looks = createRingLooks();
  group.add(looks.group);

  let boxing: BoxingNow | null = null;
  const motions = [still(), still()];
  // What we see of ourselves
  const ownGloves = new THREE.Group();
  const fists = [-1, 1].map((side) => {
    const fist = buildGlove(0xffffff);
    fist.scale.setScalar(0.72);
    ownGloves.add(fist);
    return { fist, side };
  });
  ownGloves.visible = false;

  let bot: (ReturnType<typeof createCharacter> & { userId: string }) | null = null;
  // Those who wear gloves, by side
  const dressed: ({ body: Body; gloves: THREE.Object3D[] } | null)[] = [null, null];

  const own = () => sideOf(boxing, callbacks.ownId());
  const other = () => {
    const side = own();
    return side === null ? null : (boxing?.boxers[1 - side] ?? null);
  };
  /** Of someone who fights, where we see them */
  function placeOf(boxer: Boxer): Point {
    const body = boxer.id === null ? bot : callbacks.bodyOf(boxer.id);
    // Before we know where their body is
    if (!body) return { x: boxer.at[0], z: boxer.at[1] };
    const { x, z } = body.group.position;
    return keepInRing({ x: x - RING.x, z: z - RING.z }, null);
  }

  let restsFor = 0;
  let sentStance: Stance = 'open';

  function undress(side: number) {
    for (const glove of dressed[side]?.gloves ?? []) {
      glove.removeFromParent();
      disposeGroup(glove as THREE.Group, new Set());
    }
    dressed[side] = null;
  }

  function dress(side: number, body: Body | null) {
    if (dressed[side]?.body === body) return;
    undress(side);
    if (!body) return;
    const gloves = [body.parts.leftArm, body.parts.rightArm].map((arm) => {
      const glove = buildGlove(CORNER_COLORS[side]);
      glove.position.y = -ARM_LENGTH;
      glove.rotation.x = -Math.PI / 2;
      arm.add(glove);
      return glove;
    });
    dressed[side] = { body, gloves };
  }

  function removeBot() {
    if (!bot) return;
    group.parent?.remove(bot.group);
    disposeGroup(bot.group, new Set());
    bot = null;
  }

  function updateBot(boxer: Boxer | null, seconds: number) {
    if (!boxer || boxing?.phase === 'waiting') return removeBot();
    if (bot?.userId !== boxer.member.user_id) removeBot();
    const [x, z] = [RING.x + boxer.at[0], RING.z + boxer.at[1]];
    if (!bot) {
      const { user_id, username } = boxer.member;
      bot = {
        ...createCharacter(user_id, username, callbacks.loadAvatar(boxer.member)),
        userId: user_id
      };
      bot.group.position.set(x, RING.height, z);
      group.parent?.add(bot.group);
    }
    const before = bot.group.position.clone();
    const share = 1 - Math.exp(-12 * seconds);
    bot.group.position.lerp(new THREE.Vector3(x, RING.height, z), share);
    const opponent = boxing?.boxers.find((someone) => someone && someone !== boxer);
    if (opponent) {
      const isUs = opponent.id === callbacks.ownId();
      const at = isUs ? { x: opponent.at[0], z: opponent.at[1] } : placeOf(opponent);
      const { position } = bot.group;
      bot.group.rotation.y = Math.atan2(position.x - RING.x - at.x, position.z - RING.z - at.z);
    }
    bot.update(seconds, {
      speed: seconds > 0 ? before.distanceTo(bot.group.position) / seconds : 0,
      pitch: 0,
      isWriting: false,
      isCrouching: boxer.stance === 'duck',
      isSitting: false,
      point: null
    });
  }

  /** After the character moved by itself */
  function pose(body: Body, motion: Motion) {
    const { leftArm, rightArm, body: upper, head } = body.parts;
    const { guard, punch, fallen } = motion;
    // Hands up, higher in front of the face with the guard
    const height = THREE.MathUtils.lerp(1.8, 2.3, guard);
    const inwards = THREE.MathUtils.lerp(0.25, 0.42, guard);
    leftArm.rotation.set(height, 0, inwards);
    rightArm.rotation.set(height - 0.15 * (1 - guard), 0, -inwards);
    if (punch) {
      const reach = reachOf(punch);
      const arm = punch.isHeavy ? rightArm : leftArm;
      const side = punch.isHeavy ? 1 : -1;
      const angle = reach < 0 ? height + reach * 1.7 : THREE.MathUtils.lerp(height, 1.75, reach);
      arm.rotation.set(angle, 0, side * -inwards * (1 - Math.max(reach, 0)));
      upper.rotation.y += side * reach * (punch.isHeavy ? 0.55 : 0.25);
      upper.rotation.x -= Math.max(reach, 0) * 0.12;
    }
    const hit = Math.exp(-motion.hitAge * 7) * (motion.wasHard ? 1 : 0.5);
    head.rotation.x += 0.7 * hit;
    upper.rotation.x += 0.3 * hit;
    const flat = fallen * fallen;
    body.group.rotation.x = (flat * Math.PI) / 2;
    body.group.position.y += flat * 0.14;
    if (flat > 0.5) {
      leftArm.rotation.set(0.2, 0, -1.1);
      rightArm.rotation.set(0.2, 0, 1.1);
    }
  }

  function showOwnGloves(motion: Motion) {
    const { guard, punch } = motion;
    for (const { fist, side } of fists) {
      const isPunching = punch !== null && punch.isHeavy === side > 0;
      const reach = isPunching ? reachOf(punch) : 0;
      const ahead = Math.max(reach, 0);
      const back = Math.max(-reach, 0);
      const x = THREE.MathUtils.lerp(0.34, 0.16, guard) + back * 0.12;
      fist.position.set(
        side * THREE.MathUtils.lerp(x, 0.02, ahead),
        THREE.MathUtils.lerp(-0.3, -0.13, guard) + ahead * 0.22 - back * 0.05,
        -0.62 - ahead * 0.45 + back * 0.2 + guard * 0.12
      );
      fist.rotation.set(0.15 + guard * 0.9 * (1 - ahead), side * 0.25 * (1 - ahead), 0);
    }
  }

  /** `at` is in the scene, like every place from outside */
  const play = (sound: () => void) => {
    if (callbacks.loudness() > 0) sound();
  };
  const bell = (times: number) => {
    const volume = 0.05 * callbacks.loudness();
    for (let i = 0; i < times; i++) {
      setTimeout(() => play(() => beep([1240, 1180, 0.7], volume)), i * 260);
    }
  };

  return {
    group,
    ownGloves,
    side: own,
    other,
    /** What's new from the plugin. `moves` are since the last time */
    show(now: BoxingNow | null, moves: BoxingMove[]) {
      const before = boxing?.phase;
      boxing = now;
      looks.show(now);
      if (now && before && before !== now.phase) {
        if (now.phase === 'fighting' && before !== 'down') bell(1);
        if (now.phase === 'break' || now.phase === 'over') bell(3);
        if (now.phase === 'over') looks.cheer(1);
      }
      for (const { side, move } of moves) {
        const [by, whom] = [motions[side], motions[1 - side]];
        const loudness = callbacks.loudness();
        if (move === 'jab' || move === 'heavy') {
          // Ours started when we pressed
          if (side !== own()) by.punch = { isHeavy: move === 'heavy', age: 0 };
        } else if (move === 'missed') {
          play(() => beep([260, 120, 0.09], 0.012 * loudness));
        } else if (move === 'blocked') {
          play(() => beep([150, 70, 0.08], 0.06 * loudness));
        } else {
          whom.hitAge = 0;
          whom.wasHard = move !== 'hit';
          whom.punch = null;
          play(() => playSlap((move === 'hit' ? 0.25 : 0.6) * loudness));
          looks.cheer({ hit: 0.25, hit_hard: 0.7, knocked_down: 1 }[move]);
        }
      }
    },
    /** Our punch. Nothing when we can't yet */
    punch(isHeavy: boolean) {
      const side = own();
      const boxer = side === null ? null : boxing?.boxers[side];
      const { rest, stamina } = isHeavy ? PUNCHES.heavy : PUNCHES.jab;
      const canPunch = boxing?.phase === 'fighting' && restsFor <= 0;
      if (side === null || !boxer || !canPunch || boxer.stamina < stamina) return;
      restsFor = rest;
      motions[side].punch = { isHeavy, age: 0 };
      callbacks.onpunch(isHeavy);
    },
    /** Where we are after a moment, in the scene. `keys` go from -1 to 1 */
    move(
      at: Point,
      keys: [number, number],
      stance: Stance,
      seconds: number
    ): Point & { yaw: number } {
      const side = own();
      const opponent = other();
      const from = { x: at.x - RING.x, z: at.z - RING.z };
      if (stance !== sentStance) {
        sentStance = stance;
        callbacks.onstance(stance);
      }
      let to = from;
      if (boxing?.phase !== 'fighting' && boxing?.phase !== 'down') {
        to = boxing?.phase === 'over' ? from : cornerOf(side ?? 0);
      } else if (opponent && boxing.phase === 'fighting') {
        to = stepAround(from, placeOf(opponent), keys, stance, seconds);
      }
      const target = opponent ? placeOf(opponent) : { x: 0, z: 0 };
      return {
        x: RING.x + to.x,
        z: RING.z + to.z,
        yaw: Math.atan2(to.x - target.x, to.z - target.z)
      };
    },
    /** After the others moved */
    update(seconds: number, clock: number) {
      restsFor -= seconds;
      const boxers = boxing?.boxers ?? [null, null];
      const isBot = (boxer: Boxer | null) => boxer !== null && boxer.id === null;
      updateBot(boxing?.ending === 'left' ? null : (boxers.find(isBot) ?? null), seconds);
      const side = own();
      boxers.forEach((boxer, i) => {
        const motion = motions[i];
        if (motion.punch) {
          motion.punch.age += seconds;
          const { rest } = motion.punch.isHeavy ? PUNCHES.heavy : PUNCHES.jab;
          if (motion.punch.age > rest) motion.punch = null;
        }
        motion.hitAge += seconds;
        const share = 1 - Math.exp(-16 * seconds);
        motion.guard += (Number(boxer?.stance === 'guard') - motion.guard) * share;
        const isDown = boxer !== null && boxer.health <= 0;
        const change = callbacks.isStill() ? 1 : seconds / FALL_SECONDS;
        motion.fallen = THREE.MathUtils.clamp(motion.fallen + (isDown ? change : -change), 0, 1);

        const body =
          !boxer || i === side ? null : boxer.id === null ? bot : callbacks.bodyOf(boxer.id);
        dress(i, body);
        // In their corner people look around as they like
        if (body && boxing?.phase !== 'waiting') pose(body, motion);
      });
      ownGloves.visible = side !== null;
      if (side !== null) {
        for (const { fist } of fists) paint(fist, CORNER_COLORS[side]);
        showOwnGloves(motions[side]);
      }
      looks.update(callbacks.isStill() ? 9 : seconds, clock);
    },
    /** What happens to our eyes: how much lower they are, and how far they roll */
    eye(): { drop: number; roll: number; pitch: number } {
      const side = own();
      if (side === null || callbacks.isStill()) return { drop: 0, roll: 0, pitch: 0 };
      const { hitAge, wasHard, fallen } = motions[side];
      const hit = Math.exp(-hitAge * 7) * (wasHard ? 0.16 : 0.06);
      return { drop: 1.3 * fallen * fallen, roll: hit + 0.7 * fallen * fallen, pitch: hit };
    },
    dispose() {
      [0, 1].forEach(undress);
      removeBot();
      disposeGroup(ownGloves, new Set());
    }
  };
}

function buildGlove(color: number): THREE.Group {
  const glove = new THREE.Group();
  const fist = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 18, 14),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
  );
  fist.scale.set(0.95, 0.95, 1.2);
  const thumb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
  );
  thumb.position.set(0.1, 0.05, 0);
  glove.add(fist, thumb, box([0.17, 0.17, 0.1], [0, 0, 0.17], 0xf5f5f4));
  return glove;
}

/** Not its cuff */
function paint(glove: THREE.Group, color: number) {
  for (const part of glove.children.slice(0, 2)) {
    ((part as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(color);
  }
}
