/**
 * The bot in the house. For now it's always the bossman of a doner shop, whatever its
 * personality is.
 */
import * as THREE from 'three';
import { madeOf } from './surfaces';
import { DONER, mesh } from './accessories';
import { createCharacter } from './character';
import { SHOP_DEPTH, SHOP_SPOT, SHOP_WIDTH } from './house';
import { box, buildNamePlate, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { cylinder, glow, place, type Moving } from './living-room';

const WALK_SPEED = 1.7;
// How close someone has to be for him to turn to them
const NOTICE_DISTANCE = 5;
const SHOP_SHOUTS = [
  'NEXT PLEASE, BOSS!',
  'SALAD, CHILLI SAUCE, BOSS?',
  'OPEN OR WRAPPED, BOSS?',
  'CHILLI SAUCE? BIT OF GARLIC MAYO?'
];
const DELIVERY_SHOUTS = [
  'WHO HAD THE LARGE DONER?!',
  'LARGE DONER, EXTRA CHILLI! WHOSE IS IT?!',
  "IT'S GETTING COLD, BOSS!",
  'WHO HAD THE LARGE DONER?!',
  'SOMEONE ORDERED A DONER, YEAH?!',
  'NUMBER 47! LARGE DONER!'
];

/** Where he goes, over and over. He stays a while where there are `seconds` */
const ROUTE: { x: number; z: number; seconds?: number }[] = [
  // Behind the counter
  { x: 22.9, z: -6, seconds: 24 },
  { x: 22.9, z: -3.6 },
  { x: 20.2, z: -3.3 },
  { x: 14, z: -1.4 },
  // The couches
  { x: 6.7, z: -4.2, seconds: 9 },
  { x: 5.6, z: -0.8 },
  { x: 0, z: -0.8, seconds: 8 },
  { x: -9.8, z: -2.2 },
  // The LAN party
  { x: -10.6, z: -6.4, seconds: 9 },
  { x: -10.4, z: -1.4 },
  // The arcade
  { x: -14.8, z: 3.6, seconds: 8 },
  { x: -6, z: 7 },
  // Where visitors arrive
  { x: 1.8, z: 9, seconds: 9 },
  { x: 0, z: 13 },
  { x: 0, z: 17.6 },
  // The terrace
  { x: -4, z: 21, seconds: 8 },
  { x: 0, z: 17.6 },
  { x: 0, z: 13 },
  // Between the dance floor and the stage
  { x: 6.2, z: 9.6 },
  { x: 6.2, z: -1 },
  { x: 13, z: -0.6 },
  { x: 20.2, z: -3.3 },
  { x: 22.9, z: -3.6 }
];
const LEGS = ROUTE.map((from, i) => {
  const to = ROUTE[(i + 1) % ROUTE.length];
  const walk = Math.hypot(to.x - from.x, to.z - from.z) / WALK_SPEED;
  return { from, to, stay: from.seconds ?? 0, walk };
});
export const ROUND_SECONDS = LEGS.reduce((sum, { stay, walk }) => sum + stay + walk, 0);

/**
 * Only depends on the time: everyone sees him at the same place, without the server moving him.
 * `stop` is where he stays, by index in `ROUTE`, null while he walks towards `yaw`
 */
export function bossmanAt(seconds: number) {
  const round = Math.floor(seconds / ROUND_SECONDS);
  let left = seconds - round * ROUND_SECONDS;
  for (const [i, { from, to, stay, walk }] of LEGS.entries()) {
    if (left < stay) return { x: from.x, z: from.z, yaw: null, round, stop: i };
    left -= stay;
    if (left < walk) {
      const [dx, dz] = [to.x - from.x, to.z - from.z];
      const share = left / walk;
      return {
        x: from.x + dx * share,
        z: from.z + dz * share,
        // Characters look towards -z
        yaw: Math.atan2(-dx, -dz),
        round,
        stop: null
      };
    }
    left -= walk;
  }
  // Rounding errors
  return { x: ROUTE[0].x, z: ROUTE[0].z, yaw: null, round, stop: 0 };
}

// Of doners to the ones who watch the TV
const DELIVERY_EVERY_SECONDS = 90;
const COMING_SECONDS = 4;
const SERVING_SECONDS = 5;
const LEAVING_SECONDS = 4;

/**
 * Also depends on the time only, and on how many `people` are on the couch. `way` goes from -1, on
 * the left of everyone, to 0, at `seat`, and to 1, on the right. Null when he's not there
 */
export function deliveryAt(seconds: number, people: number) {
  const round = Math.floor(seconds / DELIVERY_EVERY_SECONDS);
  const at = seconds - round * DELIVERY_EVERY_SECONDS;
  // Looks random, but it's the same for everyone
  let mixed = Math.imul(round ^ (round >>> 15), 0x2c1b3c6d);
  mixed = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39);
  const seat = ((mixed ^ (mixed >>> 15)) >>> 0) % Math.max(people, 1);
  const leavesAt = COMING_SECONDS + SERVING_SECONDS;
  let way: number | null = 0;
  if (at < COMING_SECONDS) way = at / COMING_SECONDS - 1;
  else if (at > leavesAt + LEAVING_SECONDS) way = null;
  else if (at > leavesAt) way = (at - leavesAt) / LEAVING_SECONDS;
  return { round, seat, way, isServed: at > COMING_SECONDS + 1.5 };
}

export function createBossman(userId: string, avatar: THREE.Texture) {
  const character = createCharacter(userId, 'The bossman', avatar);
  const { head, body, leftArm } = character.parts;
  body.add(mergeBoxes(buildApron()));
  head.add(
    mergeBoxes([
      box([0.47, 0.1, 0.47], [0, 0.26, 0], 0xf8f8f5),
      box([0.475, 0.025, 0.475], [0, 0.235, 0], 0xdc2626)
    ])
  );
  const tongs = buildTongs();
  leftArm.add(tongs.group);

  // Where he shouted last
  let shouted: number | null = null;
  let clicked = 0;

  return {
    group: character.group,
    say: character.say,
    watch: character.watch,
    /** `people` are the ones in the museum, us included */
    update(seconds: number, people: { x: number; z: number }[]) {
      const { group } = character;
      const { x, z, yaw, round, stop } = bossmanAt(Date.now() / 1000);
      const isInShop = stop === 0;
      group.position.set(x, 0, z);

      const [closest] = people
        .map((person) => ({ ...person, distance: Math.hypot(person.x - x, person.z - z) }))
        .toSorted((a, b) => a.distance - b.distance);
      let wantedYaw = yaw ?? (isInShop ? Math.PI / 2 : group.rotation.y);
      if (stop !== null && closest && closest.distance < NOTICE_DISTANCE) {
        wantedYaw = Math.atan2(x - closest.x, z - closest.z);
      }
      const turn = wantedYaw - group.rotation.y;
      group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * seconds));

      // What the bot says on Discord goes first
      if (stop !== null && stop !== shouted && !character.isTalking()) {
        const shouts = isInShop ? SHOP_SHOUTS : DELIVERY_SHOUTS;
        character.say(shouts[(round * 5 + stop) % shouts.length], true);
      }
      shouted = stop;

      character.wear(isInShop ? 0 : 1 << DONER);
      character.update(seconds, {
        speed: stop === null ? WALK_SPEED : 0,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: false,
        point: null
      });
      // Two clicks, then a pause
      clicked = (clicked + seconds) % 1.6;
      const opening = clicked < 0.7 ? Math.abs(Math.cos((clicked / 0.35) * Math.PI)) : 1;
      tongs.open(opening);
      leftArm.rotation.x = 1.25 + (character.isTalking() ? 0.35 * Math.sin(Date.now() / 110) : 0);
    }
  };
}

function buildApron(): THREE.Object3D[] {
  const CLOTH = 0xf1ece0;
  const stains: [number, number, number, number][] = [
    [-0.09, 1.02, 0.09, 0xb45309],
    [0.08, 0.86, 0.12, 0x9a3412],
    [0.12, 1.08, 0.05, 0xb91c1c],
    [-0.12, 0.76, 0.07, 0xb91c1c],
    [0.02, 0.7, 0.05, 0xb45309]
  ];
  return [
    box([0.34, 0.5, 0.02], [0, 0.97, -0.13], CLOTH),
    box([0.46, 0.22, 0.02], [0, 0.68, -0.131], CLOTH),
    box([0.46, 0.035, 0.27], [0, 0.79, 0], 0xd6cfbd),
    ...[-0.13, 0.13].map((x) => box([0.03, 0.09, 0.26], [x, 1.28, 0], 0xd6cfbd)),
    ...stains.map(([x, y, size, color]) => {
      const stain = box([size, size * 0.8, 0.01], [x, y, -0.139], color);
      stain.rotation.z = x * 9;
      return stain;
    })
  ];
}

/** Held by the end of an arm */
function buildTongs() {
  const group = new THREE.Group();
  group.position.set(0, -0.54, 0);
  const sides = [-1, 1].map((side) => {
    const half = new THREE.Group();
    half.add(
      mergeBoxes([
        box([0.014, 0.36, 0.035], [side * 0.008, -0.18, 0], 0xb8bec9),
        box([0.022, 0.07, 0.055], [side * 0.012, -0.37, 0], 0xb8bec9),
        // Greasy
        box([0.024, 0.03, 0.057], [side * 0.012, -0.395, 0], 0x8a4b16)
      ])
    );
    group.add(half);
    return { half, side };
  });
  return {
    group,
    /** From closed (0) to open (1) */
    open(share: number) {
      for (const { half, side } of sides) half.rotation.z = side * (0.02 + 0.2 * share);
    }
  };
}

/** All of it gives doners */
export function createShop(): Moving {
  const RED = 0xb91c1c;
  const STEEL = 0xaeb4bd;
  const CREAM = 0xf3ead6;
  const half = SHOP_WIDTH / 2;
  // Open on the right, for him to walk out
  const counter = { width: 4.6, x: -half + 2.3, z: 2.12 };

  const stripes = 16;
  const awning = Array.from({ length: stripes }, (_, i) => {
    const width = SHOP_WIDTH / stripes;
    const stripe = box(
      [width, 0.04, 1],
      [-half + (i + 0.5) * width, 2.72, SHOP_DEPTH + 0.4],
      i % 2 === 0 ? RED : CREAM
    );
    stripe.rotation.x = 0.4;
    return stripe;
  });
  const cans = Array.from({ length: 20 }, (_, i) =>
    cylinder(
      0.05,
      0.05,
      0.2,
      [2.6 + ((i % 5) - 2) * 0.14, 0.4 + Math.floor(i / 5) * 0.4, 0.74],
      [0xdc2626, 0xea580c, 0x16a34a, 0x2563eb][(i + Math.floor(i / 5)) % 4]
    )
  );
  const sauces = [0xc81e1e, 0xf5f1e6, 0x4d8b31].flatMap((color, i) => [
    cylinder(0.05, 0.055, 0.2, [0.15 + i * 0.17, 1.15, 2.2], color),
    mesh(new THREE.ConeGeometry(0.03, 0.1, 12), color, [0.15 + i * 0.17, 1.3, 2.2])
  ]);
  const salads = [0x6aa83c, 0xd0402f, 0xf0e6d0, 0x7b2d59].flatMap((color, i) => {
    const x = -1.35 + i * 0.32;
    return [
      box([0.3, 0.08, 0.42], [x, 1.08, 2.12], STEEL),
      ...[-0.09, 0.02, 0.1].map((dz, k) => {
        const heap = box([0.17, 0.07, 0.14], [x + (k - 1) * 0.03, 1.13, 2.12 + dz], color);
        heap.rotation.y = i + k;
        return heap;
      })
    ];
  });
  const solid = mergeBoxes([
    // Behind and above
    ...madeOf('tiles', [
      box([SHOP_WIDTH, 3.7, 0.04], [0, 1.85, 0.02], CREAM),
      box([SHOP_WIDTH, 0.6, 0.05], [0, 1.2, 0.025], RED)
    ]),
    box([SHOP_WIDTH, 0.06, SHOP_DEPTH], [0, 3.74, SHOP_DEPTH / 2], 0x2a2024),
    box([SHOP_WIDTH, 0.84, 0.1], [0, 3.3, SHOP_DEPTH - 0.05], 0x1d1720),
    ...[-1, 1].map((side) =>
      box([0.1, 3.7, 0.1], [side * (half - 0.05), 1.85, SHOP_DEPTH - 0.05], 0x2a2024)
    ),
    ...madeOf('fabric', awning),
    // The counter
    box([counter.width, 1, 0.6], [counter.x, 0.5, counter.z], RED),
    box([counter.width, 0.12, 0.62], [counter.x, 0.06, counter.z], 0x2a2024),
    box([counter.width + 0.06, 0.05, 0.72], [counter.x, 1.025, counter.z], STEEL),
    ...sauces,
    ...salads,
    // Under the spit
    box([1, 0.92, 0.8], [-2.3, 0.46, 0.75], STEEL),
    box([0.75, 0.04, 0.6], [-2.3, 0.94, 0.8], 0x6b4a2a),
    box([0.7, 1.05, 0.06], [-2.3, 1.45, 0.4], STEEL),
    cylinder(0.018, 0.018, 1.25, [-2.3, 1.55, 0.85], STEEL),
    // The fridge
    box([0.9, 2, 0.62], [2.6, 1, 0.35], 0xd7dbe0),
    box([0.76, 1.7, 0.02], [2.6, 1.02, 0.67], 0x232a33),
    ...[0.28, 0.68, 1.08, 1.48].map((y) => box([0.76, 0.02, 0.16], [2.6, y, 0.74], STEEL)),
    ...cans
  ]);
  const heater = glow(new THREE.PlaneGeometry(0.6, 0.95), { color: 0xff6a1f });
  heater.position.set(-2.3, 1.45, 0.44);
  const spit = buildSpit();
  spit.position.set(-2.3, 1.45, 0.85);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.7),
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawNeon("BOSSMAN'S DONER")) })
  );
  sign.position.set(0, 3.3, SHOP_DEPTH + 0.01);
  const menu = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 1.2),
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawMenu()) })
  );
  menu.position.set(0.3, 2.35, 0.06);
  const offer = buildNamePlate(1.5, 'One doner, boss?', 'Click to take one, or give it back');
  offer.position.set(counter.x, 0.6, counter.z + 0.31);

  const group = place(SHOP_SPOT, [solid, heater, spit, sign, menu, offer]);
  setTarget(group, { type: 'shop' });
  return {
    group,
    update(seconds) {
      spit.rotation.y = seconds * 0.7;
      heater.material.color.setRGB(1, 0.3 + 0.06 * Math.sin(seconds * 9), 0.05);
      // The tube is about to die
      const isFlickering = seconds % 7 > 6.6 && Math.sin(seconds * 70) > 0;
      sign.material.color.setScalar(isFlickering ? 0.45 : 1);
    }
  };
}

/** Slices of meat piled up on a stick, around the middle */
function buildSpit(): THREE.Group {
  const spit = new THREE.Group();
  const COLORS = [0x8a4a20, 0x7a3c18, 0x9b5a2a];
  const count = 13;
  spit.add(
    mergeBoxes(
      Array.from({ length: count }, (_, i) => {
        const radius = 0.15 + 0.13 * Math.sin(((i + 1.5) / (count + 2)) * Math.PI * 0.75);
        const slice = mesh(
          new THREE.CylinderGeometry(radius, radius * 0.96, 0.078, 9),
          COLORS[i % 3],
          // Off center, for it to show that it turns
          [0.022 * Math.sin(i * 2.3), -0.42 + i * 0.07, 0.022 * Math.cos(i * 1.7)]
        );
        slice.rotation.set(0.06 * Math.sin(i * 1.9), i, 0.06 * Math.cos(i * 2.7));
        return slice;
      })
    )
  );
  return spit;
}

function drawNeon(text: string): HTMLCanvasElement {
  const { canvas, context } = newCanvas(1408, 176);
  context.fillStyle = '#1d1720';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = '800 122px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.shadowColor = '#ff2d3f';
  for (const [blur, width, color] of [
    [46, 12, '#ff2d3f'],
    [22, 9, '#ff5a66'],
    [6, 4, '#ffe9e4']
  ] as const) {
    context.shadowBlur = blur;
    context.lineWidth = width;
    context.strokeStyle = color;
    context.strokeText(text, canvas.width / 2, 92, canvas.width - 80);
  }
  return canvas;
}

function drawMenu(): HTMLCanvasElement {
  const { canvas, context } = newCanvas(1080, 480);
  context.fillStyle = '#17211b';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textBaseline = 'middle';
  const lines = [
    ['Large doner', '£8.50'],
    ['Small doner', '£8.00'],
    ['Lore wrap', '£9.00'],
    ['Cheesy chips', '£4.50'],
    ['Chilli sauce', 'all of it, boss']
  ];
  lines.forEach(([name, price], i) => {
    const y = 66 + i * 87;
    context.font = '600 58px system-ui, sans-serif';
    context.fillStyle = '#fdf6e3';
    context.textAlign = 'left';
    context.fillText(name, 50, y);
    context.fillStyle = '#fbbf24';
    context.textAlign = 'right';
    context.fillText(price, canvas.width - 50, y);
  });
  return canvas;
}
