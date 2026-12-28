// The claw machine. We move the claw, the llm plugin decides if it holds on, and everyone sees it go
// down. The plushies are the emojis of people's lore, other ones every day
import * as THREE from 'three';
import { mesh } from './accessories';
import {
  box,
  buildVoxelEmoji,
  canvasTexture,
  DETAILS_LAYER,
  disposeGroup,
  mergeBoxes,
  newCanvas,
  setLayer,
  setTarget,
  type Door
} from './furniture';
import { CLAW_SPOT } from './house';
import { cylinder, glow, place } from './living-room';
import { beep } from './sounds';
import type { TableGame } from './table-game';

/** `from` is whose lore it's from */
export type Plushie = { emoji: string; from: string };
/** By user, only who ever played. Same as `View` in the llm plugin */
export type ClawPlayers = Record<string, { day: number; tries: number; plushies: Plushie[] }>;
/** Same as in the llm plugin. `id` is a visitor, `x` and `z` are in meters from the middle */
export type ClawDrop = { id: number; x: number; z: number; prize: Plushie | null; is_won: boolean };

/** Same in the llm plugin */
export const TRIES_PER_DAY = 3;
/** Until the plushie is in the chute, or not */
export const DROP_MS = 5000;
const AIM_SECONDS = 15;
const RESTOCK_SECONDS = 2.5;

/** In UTC, since 1970: like in the plugin */
export const today = () => Math.floor(Date.now() / (24 * 60 * 60 * 1000));
export function triesLeft(players: ClawPlayers, userId: string): number {
  const player = players[userId];
  return player?.day === today() ? Math.max(TRIES_PER_DAY - player.tries, 0) : TRIES_PER_DAY;
}

// In meters. The middle of the inside is in front of the wall
const WIDTH = 1.1;
const MIDDLE = 0.52;
const FLOOR = 0.86;
const CEILING = 1.84;
const PLUSHIE = 0.21;
const REACH = { x: 0.42, z: 0.36 };
const CHUTE = { x: -0.38, z: 0.3 };
// How far from its middle a plushie can be caught
const GRIP = 0.1;
const HIGH = 1.6;
const LOW = FLOOR + 0.24;

const SLOTS = [-0.27, -0.09, 0.09, 0.27].flatMap((z, row) =>
  [-0.4, -0.2, 0, 0.2, 0.4]
    // The chute is there
    .filter((x) => row < 2 || x > -0.1)
    .map((x, column) => ({
      x: x + 0.02 * Math.sin(row * 5 + column * 3),
      z: z + 0.02 * Math.cos(row * 3 + column * 7),
      turn: 0.5 * Math.sin(row * 7 + column * 11)
    }))
);

/** The same for everyone on the same day */
export function plushiesOf(doors: Pick<Door, 'userId' | 'emojis'>[], day: number): Plushie[] {
  // Only has to look random
  const order = ({ emoji, from }: Plushie) => {
    let hash = day;
    for (const char of `${emoji}${from}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x9e3779b1);
    return (hash ^ (hash >>> 15)) >>> 0;
  };
  return doors
    .flatMap(({ userId, emojis }) => [...new Set(emojis)].map((emoji) => ({ emoji, from: userId })))
    .toSorted((a, b) => order(a) - order(b))
    .slice(0, SLOTS.length);
}

/** The index of the slot under the claw, and from 0 to 1 how well it's above it */
export function underClaw(x: number, z: number, count: number) {
  const distances = SLOTS.slice(0, count).map((slot) => Math.hypot(slot.x - x, slot.z - z));
  const distance = Math.min(...distances);
  if (distance > GRIP) return null;
  return { slot: distances.indexOf(distance), accuracy: 1 - distance / GRIP };
}

const share = (age: number, from: number, to: number) =>
  THREE.MathUtils.smoothstep((age - from) / (to - from), 0, 1);

/** Where the claw is `age` seconds into a drop, and from 0 to 1 how closed it is */
export function clawAt(
  age: number,
  from: { x: number; z: number },
  drop: { x: number; z: number }
) {
  const aside = share(age, 0, 0.4);
  const back = share(age, 3, 4.2);
  const at = (axis: 'x' | 'z') =>
    THREE.MathUtils.lerp(THREE.MathUtils.lerp(from[axis], drop[axis], aside), CHUTE[axis], back);
  const down = share(age, 0.4, 1.4) - share(age, 1.9, 3);
  return {
    x: at('x'),
    y: THREE.MathUtils.lerp(HIGH, LOW, down),
    z: at('z'),
    closed: share(age, 1.4, 1.8) - share(age, 4.2, 4.4)
  };
}

export function createClaw(callbacks: {
  isPlaying: () => boolean;
  triesLeft: () => number;
  ondrop: (drop: { x: number; z: number; prize: Plushie | null; accuracy: number }) => void;
  hasSound: () => boolean;
}) {
  const machine = place(CLAW_SPOT, [mergeBoxes(buildMachine())]);
  const glass = glow(new THREE.BoxGeometry(WIDTH - 0.04, CEILING - FLOOR, 0.96), {
    color: 0xbfe3ff,
    transparent: true,
    opacity: 0.06,
    depthWrite: false
  });
  glass.position.set(0, (CEILING + FLOOR) / 2, MIDDLE);
  const lights = [-1, 1].map((side) => {
    const light = glow(new THREE.BoxGeometry(0.03, CEILING - FLOOR, 0.03), { color: 0xff7ac8 });
    light.position.set(side * (WIDTH / 2 - 0.03), (CEILING + FLOOR) / 2, 1);
    return light;
  });
  const { canvas, context } = newCanvas(512, 128);
  const signTexture = canvasTexture(canvas);
  const sign = glow(new THREE.PlaneGeometry(1.02, 0.255), { map: signTexture });
  sign.position.set(0, 2, 1.032);
  machine.add(glass, ...lights, sign);

  const claw = new THREE.Group();
  const cable = cylinder(0.006, 0.006, 1, [0, 0, 0], 0x9ca3af);
  const carriage = box([0.16, 0.06, 0.16], [0, CEILING - 0.03, 0], 0x4b5563);
  const fingers = [0, 1, 2].map((i) => {
    const finger = new THREE.Group();
    const upper = box([0.022, 0.09, 0.014], [0, -0.04, 0.035], 0xd5d9e0);
    upper.rotation.x = -0.7;
    const lower = box([0.022, 0.08, 0.014], [0, -0.105, 0.055], 0xd5d9e0);
    lower.rotation.x = 0.35;
    finger.add(upper, lower);
    const turned = new THREE.Group();
    turned.rotation.y = (i / 3) * 2 * Math.PI;
    turned.add(finger);
    claw.add(turned);
    return finger;
  });
  claw.add(cylinder(0.035, 0.045, 0.06, [0, 0, 0], 0xd5d9e0));
  // Where it would go down
  const spot = glow(new THREE.RingGeometry(0.05, 0.062, 24), {
    color: 0xff4fa3,
    transparent: true,
    opacity: 0.8,
    depthTest: false
  });
  spot.rotation.x = -Math.PI / 2;
  const inside = new THREE.Group();
  inside.position.z = MIDDLE;
  inside.add(claw, cable, carriage, spot);
  machine.add(inside);
  setTarget(machine, { type: 'table', table: 'claw' });

  let stocked = '';
  let plushies: Plushie[] = [];
  let figures: (THREE.Object3D | null)[] = [];

  let aim = { x: 0, z: 0 };
  const rail = { x: CHUTE.x, z: CHUTE.z };
  // It swings under its rail
  const swing = { x: CHUTE.x, z: CHUTE.z, speedX: 0, speedZ: 0 };
  let secondsLeft = AIM_SECONDS;
  let wasPlaying = false;
  // Until the plugin answers, or for a while
  let askedFor = Infinity;
  let shown: ClawDrop | null = null;
  let drop: { drop: ClawDrop; from: { x: number; z: number }; slot: number | null } | null = null;
  let age = 0;
  let said = '';

  const canAim = () =>
    callbacks.isPlaying() && drop === null && askedFor > 2 && callbacks.triesLeft() > 0;

  function say(text: string, color = '#fde047') {
    if (text === said) return;
    said = text;
    context.fillStyle = '#160b26';
    context.fillRect(0, 0, 512, 128);
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '900 58px system-ui, sans-serif';
    context.fillText(text, 256, 68, 480);
    signTexture.needsUpdate = true;
  }

  function play(sound: readonly [number, number, number]) {
    if (callbacks.isPlaying() && callbacks.hasSound()) beep(sound, 0.03);
  }

  function restore() {
    figures.forEach((figure, i) => {
      if (!figure) return;
      const { x, z, turn } = SLOTS[i];
      figure.position.set(x, FLOOR + PLUSHIE / 2 + 0.01, z);
      figure.rotation.set(-0.25, turn, 0);
      figure.scale.setScalar(1);
    });
  }

  function askToDrop() {
    if (!canAim()) return;
    const under = underClaw(swing.x, swing.z, plushies.length);
    askedFor = 0;
    callbacks.ondrop({
      x: swing.x,
      z: swing.z,
      prize: under && plushies[under.slot],
      accuracy: under?.accuracy ?? 0
    });
  }

  function updateDrop(seconds: number) {
    if (!drop) return;
    const before = age;
    age += seconds;
    const passed = (at: number) => before < at && age >= at;
    const { drop: of, from, slot } = drop;
    const at = clawAt(age, from, of);
    Object.assign(rail, { x: at.x, z: at.z });
    Object.assign(swing, { x: at.x, z: at.z, speedX: 0, speedZ: 0 });
    claw.position.set(at.x, at.y, at.z);
    close(at.closed);
    if (passed(0.4)) play([300, 160, 0.9]);
    if (passed(1.9)) play([160, 300, 0.9]);

    const figure = slot === null ? null : figures[slot];
    // It slips on the way up, unless it's won
    const letGoAt = of.is_won ? 4.3 : 2.5;
    if (figure && slot !== null) {
      const start = SLOTS[slot];
      const floor = FLOOR + PLUSHIE / 2 + 0.01;
      if (age > 1.8 && age < letGoAt) {
        figure.position.set(at.x, Math.max(at.y - 0.17, floor), at.z);
      } else if (age >= letGoAt) {
        const fallen = 4.9 * (age - letGoAt) ** 2;
        if (of.is_won) {
          figure.position.set(CHUTE.x, HIGH - 0.17 - fallen, CHUTE.z);
          figure.visible = figure.position.y > 0.6;
        } else {
          const { y } = clawAt(letGoAt, from, of);
          figure.position.set(start.x, Math.max(y - 0.17 - fallen, floor), start.z);
        }
      }
    }
    if (age * 1000 < DROP_MS) return say('…');
    if (before * 1000 < DROP_MS) play(of.is_won ? [520, 1560, 0.5] : [240, 90, 0.5]);
    if (of.is_won) say('WINNER!', '#86efac');
    else say(slot === null ? 'NOTHING THERE' : 'SO CLOSE!', '#fca5a5');
    if (age * 1000 < DROP_MS + RESTOCK_SECONDS * 1000) return;
    // Another one, for the next player
    if (figure) figure.visible = true;
    restore();
    drop = null;
    secondsLeft = AIM_SECONDS;
  }

  function close(closed: number) {
    for (const finger of fingers) finger.rotation.x = THREE.MathUtils.lerp(-0.55, 0.12, closed);
  }

  function updateAim(seconds: number, right: number, forward: number) {
    const isAiming = canAim();
    if (isAiming) {
      aim = {
        x: THREE.MathUtils.clamp(aim.x + right * 0.5 * seconds, -REACH.x, REACH.x),
        z: THREE.MathUtils.clamp(aim.z - forward * 0.5 * seconds, -REACH.z, REACH.z)
      };
      secondsLeft -= seconds;
    }
    const goal = isAiming ? aim : askedFor < 2 ? rail : CHUTE;
    const [dx, dz] = [goal.x - rail.x, goal.z - rail.z];
    const step = Math.min(1, (0.45 * seconds) / Math.max(Math.hypot(dx, dz), 0.0001));
    rail.x += dx * step;
    rail.z += dz * step;
    // In small steps: springs explode in slow frames
    for (let left = seconds; left > 0; left -= 0.01) {
      const time = Math.min(left, 0.01);
      swing.speedX += ((rail.x - swing.x) * 45 - swing.speedX * 1.3) * time;
      swing.speedZ += ((rail.z - swing.z) * 45 - swing.speedZ * 1.3) * time;
      swing.x += swing.speedX * time;
      swing.z += swing.speedZ * time;
    }
    claw.position.set(swing.x, HIGH, swing.z);
    close(0);
    if (isAiming && secondsLeft <= 0) askToDrop();
    if (!callbacks.isPlaying()) say('THE CLAW');
    else if (callbacks.triesLeft() === 0) say('BACK TOMORROW');
    else say(`${Math.max(Math.ceil(secondsLeft), 0)}`);
  }

  const table: TableGame & {
    stock: (doors: Door[]) => void;
    show: (newDrop: ClawDrop | null) => void;
  } = {
    group: machine,
    stock(doors) {
      const wanted = plushiesOf(doors, today());
      const json = JSON.stringify(wanted);
      if (json === stocked) return;
      stocked = json;
      for (const figure of figures) {
        if (!figure) continue;
        inside.remove(figure);
        disposeGroup(new THREE.Group().add(figure), new Set());
      }
      plushies = wanted;
      figures = plushies.map(({ emoji }) => {
        const figure = buildVoxelEmoji(emoji, { height: PLUSHIE, voxels: 22, isStone: false });
        if (!figure) return null;
        // The machine is lit inside
        figure.material.emissive.set(0xffffff);
        figure.material.emissiveIntensity = 0.02;
        // Too small for the mirror on the floor
        setLayer(figure, DETAILS_LAYER);
        setTarget(figure, { type: 'table', table: 'claw' });
        inside.add(figure);
        return figure;
      });
      restore();
    },
    show(newDrop) {
      if (newDrop === shown) return;
      shown = newDrop;
      if (!newDrop) return;
      restore();
      const { prize } = newDrop;
      const slot = plushies.findIndex((p) => p.emoji === prize?.emoji && p.from === prize?.from);
      drop = {
        drop: newDrop,
        from: { x: swing.x, z: swing.z },
        slot: prize && slot !== -1 ? slot : null
      };
      age = 0;
      askedFor = Infinity;
    },
    spot: () =>
      callbacks.isPlaying()
        ? { x: CLAW_SPOT.x + 1.7, z: CLAW_SPOT.z, yaw: CLAW_SPOT.rotationY }
        : null,
    update(seconds, [right, forward]) {
      const isPlaying = callbacks.isPlaying();
      if (isPlaying && !wasPlaying) secondsLeft = AIM_SECONDS;
      wasPlaying = isPlaying;
      askedFor += seconds;
      if (drop) updateDrop(seconds);
      else updateAim(seconds, right, forward);
      const { x, y, z } = claw.position;
      carriage.position.set(rail.x, CEILING - 0.03, rail.z);
      cable.position.set((x + rail.x) / 2, (y + CEILING) / 2, (z + rail.z) / 2);
      cable.scale.y = CEILING - y;
      cable.rotation.set((z - rail.z) / -0.24, 0, (x - rail.x) / 0.24);
      spot.visible = canAim();
      spot.position.set(x, FLOOR + PLUSHIE, z);
      return null;
    },
    pointAt(x, z) {
      aim = {
        x: THREE.MathUtils.clamp(x, -REACH.x, REACH.x),
        z: THREE.MathUtils.clamp(z, -REACH.z, REACH.z)
      };
    },
    press: askToDrop,
    release() {},
    view(fov, aspect) {
      const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const distance = Math.max(0.68 / (half * aspect), 0.88 / half);
      const pitch = -0.42;
      const eye = new THREE.Vector3(
        0,
        1.44 - Math.sin(pitch) * distance,
        MIDDLE + 0.15 + Math.cos(pitch) * distance
      );
      return { eye: machine.localToWorld(eye), yaw: CLAW_SPOT.rotationY, pitch, near: 0.05 };
    },
    toTable(ray) {
      const inverse = machine.matrixWorld.clone().invert();
      const { origin, direction } = ray.clone().applyMatrix4(inverse);
      if (direction.y >= 0) return null;
      const at = origin.addScaledVector(direction, (FLOOR + PLUSHIE - origin.y) / direction.y);
      return { x: at.x, z: at.z - MIDDLE };
    },
    isNear: (x, z) => x > CLAW_SPOT.x && x < CLAW_SPOT.x + 3 && Math.abs(z - CLAW_SPOT.z) < 0.9
  };
  return table;
}

function buildMachine(): THREE.Object3D[] {
  const PINK = 0xdb2777;
  const DARK = 0x6d3bb5;
  const BLACK = 0x18181b;
  const [front, back] = [1, 0.04];
  const chuteWalls = [
    box([0.02, 0.12, 0.26], [CHUTE.x + 0.13, FLOOR + 0.05, MIDDLE + CHUTE.z], 0xfbcfe8),
    box([0.26, 0.12, 0.02], [CHUTE.x, FLOOR + 0.05, MIDDLE + CHUTE.z - 0.13], 0xfbcfe8)
  ];
  return [
    box([WIDTH, FLOOR - 0.02, front - 0.02], [0, (FLOOR - 0.02) / 2, front / 2 + 0.02], PINK),
    box([WIDTH + 0.02, 0.1, front], [0, 0.05, front / 2 + 0.02], BLACK),
    box([WIDTH - 0.06, 0.02, 0.92], [0, FLOOR - 0.005, MIDDLE], 0x4c2a85),
    box([0.24, 0.01, 0.24], [CHUTE.x, FLOOR + 0.007, MIDDLE + CHUTE.z], 0x050505),
    ...chuteWalls,
    // Where plushies come out, the panel and its button
    box([0.32, 0.3, 0.02], [CHUTE.x + 0.04, 0.36, front + 0.005], 0x050505),
    box([0.36, 0.03, 0.05], [CHUTE.x + 0.04, 0.52, front + 0.01], 0xd5d9e0),
    box([0.5, 0.05, 0.2], [0.2, 0.8, front + 0.08], BLACK),
    cylinder(0.012, 0.012, 0.12, [0.08, 0.87, front + 0.09], 0x9ca3af),
    mesh(new THREE.SphereGeometry(0.03, 10, 8), 0xdc2626, [0.08, 0.94, front + 0.09]),
    cylinder(0.035, 0.035, 0.03, [0.3, 0.835, front + 0.09], 0xfacc15),
    // Behind, the posts and the top
    box([WIDTH, CEILING - FLOOR, 0.03], [0, (CEILING + FLOOR) / 2, back], DARK),
    ...[-1, 1].map((side) =>
      box([0.05, CEILING - FLOOR, 0.05], [side * (WIDTH / 2 - 0.025), 1.35, front], PINK)
    ),
    box([WIDTH, 0.36, front - 0.02], [0, CEILING + 0.18, front / 2 + 0.02], PINK)
  ];
}

/** On a wall of a bedroom: what its owner won, the latest ones */
export function buildShelf(plushies: Plushie[]): THREE.Object3D[] {
  if (plushies.length === 0) return [];
  const rows = plushies.length > 4 ? 2 : 1;
  const boards = Array.from({ length: rows }, (_, row) =>
    box([1.1, 0.03, 0.22], [0, 1.2 + row * 0.42, 0.11], 0x8b5e34)
  );
  const figures = plushies.flatMap(({ emoji }, i) => {
    const figure = buildVoxelEmoji(emoji, { height: 0.2, voxels: 22, isStone: false });
    if (!figure) return [];
    figure.position.set(-0.4 + (i % 4) * 0.267, 1.32 + Math.floor(i / 4) * 0.42, 0.12);
    figure.rotation.y = 0.25 * Math.sin(i * 5);
    return [figure];
  });
  return [mergeBoxes(boards), ...figures];
}
