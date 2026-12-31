// The Slap & Tuck, a small pub next to the terrace: the room, its barman and what he serves
import * as THREE from 'three';
import { DRINKS } from './accessories';
import { BARREL_STOOL_DISTANCE, BARREL_STOOLS } from './chairs';
import { createCharacter } from './character';
import { box, buildNamePlate, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { BAR, PUB, PUB_DOOR, PUB_STOOLS, PUB_TABLES } from './house';
import { cylinder, glow } from './living-room';
import { createRound } from './rounds';
import { madeOf } from './surfaces';
import { isSlopOff } from './slop-off';

export const PUB_HEIGHT = 3.2;
const GREEN = 0x1f4034;
const CREAM = 0xd9c7a0;
const WOOD = 0x5a3a24;
const DARK_WOOD = 0x3a2519;
const LEATHER = 0x24453d;
const BRASS = 0xb08d57;
const GOLD = 0xb8862f;
const RED = 0x9f1239;

const PUMP_EVERY = 0.9;
const SIPS = 4;
const TIPSY_PER_SIP = 0.09;
const SOBER_AFTER_SECONDS = 150;
// How often he gets the order wrong
const WRONG_SHARE = 0.35;

const { left, right, north, south } = PUB;
const MIDDLE = { x: (left + right) / 2, z: (north + south) / 2 };
const [WIDTH, DEPTH] = [right - left, south - north];

type Point = { x: number; z: number };
export const isInPub = ({ x, z }: Point) => x > left && x < right && z > north && z < south;
/** The closest one to who's at the bar, by index in `DRINKS` */
export const pumpAt = ({ z }: Point) =>
  THREE.MathUtils.clamp(
    Math.round((z - BAR.z) / PUMP_EVERY + (DRINKS.length - 1) / 2),
    0,
    DRINKS.length - 1
  );
export const isAtBar = (point: Point) => isInPub(point) && point.x < BAR.x + 2.2;

/** What the barman hears when someone asks for `asked`. `luck` goes from 0 to 1 */
export function pour(asked: number, luck: number): number {
  if (luck >= WRONG_SHARE) return asked;
  // One of the others
  const other = Math.floor((luck / WRONG_SHARE) * (DRINKS.length - 1));
  return (asked + 1 + other) % DRINKS.length;
}

/** Of one person: what's left of what they drink or eat, and what drinks do to them */
export function createSnacking() {
  // Someone can still hold one from an earlier visit
  let sips = SIPS;
  let most = SIPS;
  let tipsiness = 0;
  return {
    /** From 0 to 1 */
    get level() {
      return sips / most;
    },
    get tipsiness() {
      return tipsiness;
    },
    fill: (count = SIPS) => void (sips = most = count),
    /** Whether it's over after it */
    sip(isStrong = false): boolean {
      sips = Math.max(sips - 1, 0);
      if (isStrong) tipsiness = Math.min(tipsiness + TIPSY_PER_SIP, 1);
      return sips === 0;
    },
    update(seconds: number) {
      tipsiness = Math.max(tipsiness - seconds / SOBER_AFTER_SECONDS, 0);
    }
  };
}

const SERVED = [
  'on the house. Everything is, technically.',
  'mind the head. Yours, later.',
  'and I never saw you.',
  'that will be nothing, please.'
];
const SERVED_WRONG = [
  'There you go. No, that is what you asked for.',
  "We're out of listening. Enjoy.",
  'Close enough.',
  'Trust me on this one.'
];
const IDLE = [
  'Quiz night is every night. It is on the dance floor. Nobody told me why.',
  'House rule: you slap them, you tuck them in.',
  'The butler came in once. He dusted a customer.',
  'No doners at the bar. Fine, one doner at the bar.',
  'That glass was clean when I started wiping it.',
  'Last orders was three hours ago. What are you having?'
];

const { at: barmanAt } = createRound(
  [19.6, 22, 24, 21].map((z) => ({ x: BAR.x - 1.05, z, seconds: 9 })),
  0.8
);

export function createPub() {
  const group = new THREE.Group();
  group.add(mergeBoxes([...buildRoom(), ...buildFacade(), ...buildBar(), ...buildTables()]));
  const pumps = DRINKS.map(({ color, name }, i) => {
    const lever = mergeBoxes([
      box([0.16, 0.3, 0.12], [0, 0.15, 0], BRASS),
      box([0.05, 0.42, 0.05], [-0.02, 0.45, 0], DARK_WOOD),
      box([0.02, 0.17, 0.2], [0.05, 0.42, 0], color),
      box([0.12, 0.04, 0.05], [0.12, 0.24, 0], BRASS)
    ]);
    // For the barman to be seen
    lever.scale.setScalar(0.65);
    lever.position.set(BAR.x, 1.1, BAR.z + (i - (DRINKS.length - 1) / 2) * PUMP_EVERY);
    const label = buildNamePlate(0.62, name);
    label.position.set(BAR.x + 0.37, 0.82, lever.position.z);
    label.rotation.y = Math.PI / 2;
    for (const part of [lever, label]) setTarget(part, { type: 'pump', drink: i });
    return [lever, label];
  });
  group.add(...pumps.flat());

  // Seen from the terrace, then from the inside
  const sign = buildNamePlate(2.7, 'The Slap & Tuck', 'A small pub');
  sign.position.set(right + 0.14, 2.82, MIDDLE.z);
  sign.rotation.y = Math.PI / 2;
  const rules = buildNamePlate(1.9, 'House rules', 'You slap them, you tuck them in');
  rules.position.set(-23.2, 2, north + 0.08);
  const board = buildBoard();
  board.position.set(left + 0.08, 2.55, MIDDLE.z);
  board.rotation.y = Math.PI / 2;
  const lanterns = [PUB_DOOR.north - 0.35, PUB_DOOR.south + 0.35].map((z) => {
    const lantern = glow(new THREE.BoxGeometry(0.14, 0.26, 0.14), { color: 0xffc46b });
    lantern.position.set(right + 0.2, 1.95, z);
    return lantern;
  });
  const bulbs = PUB_TABLES.map(({ x, z }) => {
    const bulb = glow(new THREE.SphereGeometry(0.08, 10, 8), { color: 0xffe2b0 });
    bulb.position.set(x, 2.25, z);
    return bulb;
  });
  const flames = [-0.2, 0, 0.2].map((x, i) => {
    const flame = glow(new THREE.ConeGeometry(0.13, 0.5, 6), {
      color: [0xff8a1f, 0xffc046, 0xff6a1f][i]
    });
    flame.position.set(HEARTH.x + x, 0.4, HEARTH.z - 0.55);
    return flame;
  });
  group.add(sign, rules, board, ...lanterns, ...bulbs, ...flames);

  const barman = createBarman();
  group.add(barman.group);

  return {
    group,
    /** He answers someone who asked for one drink and gets another, or the same */
    serve: barman.serve,
    refuse: () => barman.say('Finish that one first.'),
    update(seconds: number, now: number, own: Point) {
      flames.forEach((flame, i) => {
        flame.scale.y = 1 + 0.25 * Math.sin(now / 90 + i * 2);
        flame.position.y = 0.17 + 0.25 * flame.scale.y;
      });
      barman.update(seconds, own);
    }
  };
}

function createBarman() {
  const character = createCharacter('6', 'The barman', buildFace());
  const { head, body, rightArm } = character.parts;
  // A flat cap, and a beard
  head.add(
    mergeBoxes([
      ...madeOf('fabric', [
        box([0.48, 0.09, 0.5], [0, 0.25, 0], 0x57534e),
        box([0.4, 0.03, 0.14], [0, 0.22, -0.29], 0x57534e)
      ]),
      box([0.4, 0.16, 0.06], [0, -0.17, -0.22], 0xb4532a)
    ])
  );
  body.add(
    mergeBoxes([
      box([0.47, 0.55, 0.28], [0, 1.03, 0], 0xf2ead8),
      box([0.4, 0.62, 0.02], [0, 0.82, -0.15], 0x1c1917)
    ])
  );
  rightArm.add(mergeBoxes([box([0.2, 0.05, 0.16], [0, -0.58, -0.04], 0xf5f5f4)]));
  let spokeAt: number | null = null;
  return {
    group: character.group,
    say: (text: string) => character.say(text),
    serve(asked: number, given: number) {
      const lines = asked === given ? SERVED : SERVED_WRONG;
      const line = lines[Math.floor(Math.random() * lines.length)];
      character.say(asked === given ? `One ${DRINKS[asked].name.toLowerCase()}, ${line}` : line);
    },
    update(seconds: number, own: Point) {
      const { x, z, yaw, round, stop } = barmanAt(Date.now() / 1000);
      const { group } = character;
      group.position.set(x, 0, z);
      const isNear = isInPub(own);
      // Towards the room, or whoever is at the bar
      const facing = isAtBar(own) ? Math.atan2(x - own.x, z - own.z) : -Math.PI / 2;
      const turn = (yaw ?? facing) - group.rotation.y;
      group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * seconds));
      // At every other stop
      if (isNear && stop !== null && stop !== spokeAt && stop % 2 === 0) {
        if (!character.isTalking()) character.say(IDLE[(round * 2 + stop / 2) % IDLE.length]);
      }
      spokeAt = stop;
      character.update(seconds, {
        speed: yaw === null ? 0 : 0.8,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: false,
        point: null
      });
      // Wipes the counter
      if (yaw === null) rightArm.rotation.set(0.95, 0, 0.25 * Math.sin(Date.now() / 260));
    }
  };
}

function buildFace(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  const rect = (color: string, ...at: [number, number, number, number]) => {
    context.fillStyle = color;
    context.fillRect(...at);
  };
  rect('#e8b48f', 0, 0, 128, 128);
  // Unimpressed
  rect('#a34a24', 24, 40, 30, 8);
  rect('#a34a24', 74, 40, 30, 8);
  for (const x of [32, 82]) {
    rect('#ffffff', x, 52, 16, 9);
    rect('#1f2937', x + 5, 53, 7, 8);
  }
  rect('#d08f6c', 56, 58, 16, 22);
  rect('#b4532a', 0, 78, 128, 50);
  rect('#7a2f22', 50, 92, 28, 5);
  return canvasTexture(canvas);
}

/** Against the south wall */
const HEARTH = { x: -23.2, z: south - 0.05 };

function buildRoom(): THREE.Object3D[] {
  const HALF = PUB_HEIGHT / 2;
  // Inside and outside of each wall but the one with the door
  const walls = (
    [
      [
        [WIDTH, PUB_HEIGHT, 0.2],
        [MIDDLE.x, HALF, north - 0.1]
      ],
      [
        [WIDTH, PUB_HEIGHT, 0.2],
        [MIDDLE.x, HALF, south + 0.1]
      ],
      [
        [0.2, PUB_HEIGHT, DEPTH + 0.4],
        [left - 0.1, HALF, MIDDLE.z]
      ]
    ] as [[number, number, number], [number, number, number]][]
  ).map(([size, position]) => box(size, position, GREEN));
  const panels = [
    box([WIDTH, 1.1, 0.05], [MIDDLE.x, 0.55, north + 0.025], WOOD),
    box([WIDTH, 1.1, 0.05], [MIDDLE.x, 0.55, south - 0.025], WOOD),
    ...[north + 0.05, south - 0.05].map((z) => box([WIDTH, 0.06, 0.1], [MIDDLE.x, 1.12, z], GOLD))
  ];
  // Two colors, for a team that nobody agrees on
  const scarf = Array.from({ length: 9 }, (_, i) =>
    box([0.2, 0.2, 0.02], [-24 + i * 0.2, 2.62, south - 0.03], i % 2 === 0 ? RED : 0xf5f5f0)
  );
  return [
    ...madeOf('plaster', walls),
    ...panels,
    ...madeOf('plaster', [
      box([WIDTH, 0.04, DEPTH], [MIDDLE.x, PUB_HEIGHT - 0.02, MIDDLE.z], CREAM)
    ]),
    ...[-28, -25.5, -23, -20.6].map((x) =>
      box([0.2, 0.22, DEPTH], [x, PUB_HEIGHT - 0.12, MIDDLE.z], DARK_WOOD)
    ),
    box([WIDTH + 0.9, 0.24, DEPTH + 0.9], [MIDDLE.x, PUB_HEIGHT + 0.12, MIDDLE.z], DARK_WOOD),
    // What it stands on
    box([WIDTH, 6, DEPTH], [MIDDLE.x, -3.05, MIDDLE.z], 0x232228),
    box([3.4, 0.012, 4.6], [-23.6, 0.012, MIDDLE.z], 0x7f1d2d),
    ...madeOf('fabric', scarf),
    // The fireplace
    box([1.7, 1.25, 0.4], [HEARTH.x, 0.62, HEARTH.z - 0.2], 0x6f6a66),
    box([1, 0.8, 0.06], [HEARTH.x, 0.45, HEARTH.z - 0.42], 0x0c0a09),
    box([1.9, 0.1, 0.55], [HEARTH.x, 1.3, HEARTH.z - 0.25], DARK_WOOD),
    box([0.8, 0.1, 0.12], [HEARTH.x, 0.12, HEARTH.z - 0.5], WOOD)
  ];
}

/** With the door and two windows, towards the terrace */
function buildFacade(): THREE.Object3D[] {
  const x = right - 0.1;
  const wall = (from: number, to: number, bottom: number, top: number) =>
    box([0.2, top - bottom, to - from], [x, (bottom + top) / 2, (from + to) / 2], GREEN);
  const doorTop = 2.4;
  const windows: [number, number][] = [
    [north + 0.9, PUB_DOOR.north - 0.8],
    [PUB_DOOR.south + 0.8, south - 0.9]
  ];
  return [
    ...madeOf('plaster', [
      wall(north - 0.2, south + 0.2, doorTop, PUB_HEIGHT),
      wall(north - 0.2, windows[0][0], 0, doorTop),
      wall(windows[0][1], PUB_DOOR.north, 0, doorTop),
      wall(PUB_DOOR.south, windows[1][0], 0, doorTop),
      wall(windows[1][1], south + 0.2, 0, doorTop),
      ...windows.map(([from, to]) => wall(from, to, 0, 0.95))
    ]),
    ...windows.flatMap(([from, to]) => [
      box([0.24, 0.07, to - from], [x, 0.97, (from + to) / 2], GOLD),
      box([0.08, 0.05, to - from], [x, 1.7, (from + to) / 2], DARK_WOOD),
      ...[1, 2].map((i) =>
        box([0.08, doorTop - 0.95, 0.05], [x, 1.67, from + ((to - from) * i) / 3], DARK_WOOD)
      )
    ]),
    ...[PUB_DOOR.north, PUB_DOOR.south].map((z) =>
      box([0.28, doorTop, 0.12], [x, doorTop / 2, z], DARK_WOOD)
    ),
    box([0.28, 0.12, PUB_DOOR.south - PUB_DOOR.north + 0.12], [x, doorTop, MIDDLE.z], DARK_WOOD)
  ];
}

function buildBar(): THREE.Object3D[] {
  const GLASS = [0x3f7d4a, 0x8a4b1f, 0xc9b26a, 0x7f1d1d, 0x2f5f8a, 0xdfe7ee];
  const bottles = [1.35, 1.8].flatMap((y, row) =>
    Array.from({ length: 20 }, (_, i) =>
      bottle(y, BAR.z - 2.7 + i * 0.285, GLASS[(i * 5 + row * 3) % GLASS.length])
    ).flat()
  );
  const stools = PUB_STOOLS.flatMap((z) => stool(BAR.x + 0.95, BAR.z + z));
  return [
    box([BAR.width - 0.1, 1.05, BAR.depth], [BAR.x, 0.52, BAR.z], WOOD),
    box([BAR.width + 0.1, 0.06, BAR.depth + 0.1], [BAR.x, 1.08, BAR.z], DARK_WOOD),
    // For the feet
    cylinderAlong(BAR.depth, [BAR.x + 0.42, 0.2, BAR.z]),
    box([0.06, 2.3, BAR.depth], [left + 0.03, 1.15, BAR.z], DARK_WOOD),
    ...[1.33, 1.78].map((y) => box([0.34, 0.04, BAR.depth - 0.2], [left + 0.18, y, BAR.z], WOOD)),
    box([0.5, 0.95, BAR.depth], [left + 0.25, 0.47, BAR.z], WOOD),
    ...bottles,
    ...stools
  ];
}

function bottle(y: number, z: number, color: number): THREE.Object3D[] {
  return [
    cylinder(0.05, 0.05, 0.22, [left + 0.22, y + 0.13, z], color),
    cylinder(0.018, 0.022, 0.1, [left + 0.22, y + 0.28, z], color)
  ];
}

function cylinderAlong(length: number, position: [number, number, number]) {
  const rail = cylinder(0.03, 0.03, length, position, BRASS);
  rail.rotation.x = Math.PI / 2;
  return rail;
}

export function stool(x: number, z: number, height = 0.72): THREE.Object3D[] {
  return [
    cylinder(0.19, 0.19, 0.08, [x, height, z], LEATHER),
    cylinder(0.03, 0.03, height, [x, height / 2, z], BRASS),
    cylinder(0.17, 0.19, 0.03, [x, 0.015, z], BRASS)
  ];
}

/** Barrels, with stools around them */
function buildTables(): THREE.Object3D[] {
  return PUB_TABLES.flatMap(({ x, z }, table) => [
    cylinder(0.3, 0.26, 0.9, [x, 0.45, z], WOOD),
    ...[0.2, 0.7].map((y) => cylinder(0.305, 0.305, 0.05, [x, y, z], 0x17181c)),
    cylinder(0.5, 0.5, 0.05, [x, 0.93, z], DARK_WOOD),
    ...BARREL_STOOLS.flatMap((angle) => {
      const [dx, dz] = [Math.cos(table + angle), Math.sin(table + angle)];
      return stool(x + dx * BARREL_STOOL_DISTANCE, z + dz * BARREL_STOOL_DISTANCE, 0.62);
    }),
    // Their lamps
    cylinder(0.008, 0.008, 0.85, [x, 2.75, z], 0x17181c),
    cylinder(0.05, 0.22, 0.18, [x, 2.32, z], GOLD)
  ]);
}

/** Behind the bar, written with chalk */
function buildBoard(): THREE.Mesh {
  const { canvas, context } = newCanvas(1024, 320);
  context.fillStyle = '#1b211e';
  context.fillRect(0, 0, 1024, 320);
  context.strokeStyle = '#8a5f3c';
  context.lineWidth = 18;
  context.strokeRect(9, 9, 1006, 302);
  context.textAlign = 'center';
  context.fillStyle = '#f5e6c8';
  context.font = '700 76px "Chalkboard SE", "Comic Sans MS", cursive';
  context.fillText('ASK FOR ANYTHING', 512, 130);
  context.fillStyle = '#e8a9a0';
  context.font = '54px "Chalkboard SE", "Comic Sans MS", cursive';
  const small = isSlopOff(Date.now()) ? "as a language model, I can't pour" : 'you may even get it';
  context.fillText(small, 512, 230, 940);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.75),
    new THREE.MeshStandardMaterial({ map: canvasTexture(canvas), roughness: 0.9 })
  );
  return board;
}
