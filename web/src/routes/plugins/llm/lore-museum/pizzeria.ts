// Sal's, the pizza stand of the terrace: free slices, New York style. He only leaves his counter to
// bring one to who ordered it
import * as THREE from 'three';
import { buildPartyHat, buildSantaHat, mesh, PIZZA, SNACK_ACCESSORIES } from './accessories';
import { createCharacter } from './character';
import { box, buildNamePlate, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { inFrontOf } from './bedrooms';
import { isChristmas, PIZZERIA, PIZZERIA_SPOT } from './house';
import { cylinder, glow, place } from './living-room';
import { KITCHENS, type Errand } from './orders';
import { madeOf } from './surfaces';
import { isSlopOff } from './slop-off';

const GREEN = 0x15803d;
const WHITE = 0xf8f5ec;
const RED = 0xb91c1c;
const BRICK = 0x9c4a32;
const STEEL = 0xaeb4bd;
const DARK = 0x231f22;
const CRUST = 0xc98d45;
const CHEESE = 0xf0b840;

const HALF = PIZZERIA.width / 2;
const COUNTER_Z = PIZZERIA.depth - 0.42;
const COUNTER_TOP = 1.05;
const NOTICE_DISTANCE = 7;
const SHOUT_EVERY_SECONDS = 16;
const TOSS_SECONDS = 2.2;

type Point = { x: number; z: number };
const COUNTER = inFrontOf(PIZZERIA_SPOT, 0, PIZZERIA.depth + 0.6);
const SAL = KITCHENS.sal.counter.at;
const distanceTo = (spot: Point, { x, z }: Point) => Math.hypot(x - spot.x, z - spot.z);
export const isAtPizzeria = (point: Point) => distanceTo(COUNTER, point) < 2.4;

const SHOUTS = [
  'AYYY, LOOK WHO IT IS! You hungry? You look hungry.',
  'Fresh pie comin’ out! Watch your hands!',
  'You call your mother today? Call your mother.',
  'Deep dish? That’s not a pizza, that’s a casserole with ambition.',
  'You fold it. No fork. I see a fork, you’re walkin’ home.',
  'My cousin Joey ate nine of these. Now he’s a manager at the DMV.',
  'The guy inside with the doner? Beautiful man. Terrible sandwich.',
  'It’s the water. Everybody knows it’s the water.'
];
const SERVED = [
  'There you go, sweetheart. Fold it!',
  'Careful, it’s hot. You’re not gonna listen. Nobody listens.',
  'Mangia! You’re skin and cubes.',
  'On the house. What are you, crazy? Put that away.'
];

const PARTY_SHOUTS = [
  'In Times Square they drop a ball. Here, a sandwich. I miss home.',
  'New year, same dough. It’s from 1987.',
  'At midnight you kiss somebody. Me, I kiss the oven.',
  'My resolution? No pineapple. Thirty-nine years strong.'
];

/** `isParty` on New Year's Eve */
export function createPizzeria(isParty: boolean) {
  const stand = buildStand();
  const sal = createSal(isParty);
  const group = new THREE.Group();
  group.add(stand.group, sal.group);
  return {
    group,
    sal: sal.group,
    say: sal.say,
    watch: sal.watch,
    /** Someone took a slice */
    serve: () => sal.say(SERVED[Math.floor(Math.random() * SERVED.length)]),
    /** `now` is in milliseconds, 0 for nothing to move by itself. `people` includes us, the first */
    update(seconds: number, now: number, people: Point[], errand: Errand | null) {
      stand.update(now / 1000);
      sal.update(seconds, now / 1000, people, errand);
    }
  };
}

function createSal(isParty: boolean) {
  const shouts = isParty ? PARTY_SHOUTS : SHOUTS;
  const character = createCharacter('1987', 'Sal', buildFace());
  const { head, body, leftArm, rightArm } = character.parts;
  head.add(
    mergeBoxes(
      isParty
        ? buildPartyHat(GREEN)
        : isChristmas(Date.now())
          ? buildSantaHat()
          : [
              box([0.47, 0.13, 0.47], [0, 0.28, 0], WHITE),
              box([0.475, 0.04, 0.475], [0, 0.235, 0], GREEN)
            ]
    ),
    // His moustache
    mergeBoxes([
      box([0.13, 0.06, 0.05], [-0.07, -0.075, -0.24], 0x2b2320),
      box([0.13, 0.06, 0.05], [0.07, -0.075, -0.24], 0x2b2320),
      box([0.05, 0.05, 0.05], [-0.15, -0.045, -0.24], 0x2b2320),
      box([0.05, 0.05, 0.05], [0.15, -0.045, -0.24], 0x2b2320)
    ])
  );
  body.add(
    mergeBoxes([
      ...madeOf('fabric', [
        box([0.47, 0.6, 0.27], [0, 1.02, 0], WHITE),
        box([0.4, 0.62, 0.02], [0, 0.8, -0.146], GREEN),
        box([0.34, 0.07, 0.3], [0, 1.31, 0], RED)
      ]),
      // Flour, and sauce
      box([0.11, 0.09, 0.01], [-0.08, 0.9, -0.158], WHITE),
      box([0.06, 0.05, 0.01], [0.1, 0.76, -0.158], RED)
    ])
  );
  for (const arm of [leftArm, rightArm]) {
    arm.add(mergeBoxes(madeOf('fabric', [box([0.15, 0.5, 0.18], [0, -0.21, 0], WHITE)])));
  }
  // Next to his face, not in front of it. Lit by itself: it's dark up there
  const dough = glow(new THREE.CylinderGeometry(0.27, 0.24, 0.035, 20), { color: 0xd9c49c });
  dough.position.set(0.5, 0, -0.42);
  character.group.add(dough);
  // Characters look towards -z, the stand towards its +z
  const ahead = PIZZERIA_SPOT.rotationY + Math.PI;
  character.group.rotation.y = ahead;

  let shoutedAt = Math.floor(Date.now() / 1000 / SHOUT_EVERY_SECONDS);
  return {
    group: character.group,
    say: (text: string) => character.say(text),
    watch: character.watch,
    update(seconds: number, at: number, people: Point[], errand: Errand | null) {
      const { group } = character;
      group.position.set(errand?.x ?? SAL.x, 0, errand?.z ?? SAL.z);
      dough.visible = !errand;
      character.wear(errand?.count ? 1 << SNACK_ACCESSORIES[PIZZA] : 0);
      if (errand) {
        const turn = (errand.yaw ?? group.rotation.y) - group.rotation.y;
        group.rotation.y +=
          Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * seconds));
        character.update(seconds, {
          speed: errand.yaw === null ? 0 : KITCHENS.sal.speed,
          pitch: 0,
          isWriting: false,
          isCrouching: false,
          isSitting: false,
          point: null
        });
        return;
      }
      const closest = people.toSorted((a, b) => distanceTo(SAL, a) - distanceTo(SAL, b))[0];
      const isSeen = closest && distanceTo(SAL, closest) < NOTICE_DISTANCE;
      let turn = isSeen ? Math.atan2(SAL.x - closest.x, SAL.z - closest.z) - ahead : 0;
      // Never his back to the counter
      turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.9, 0.9);
      const wanted = ahead + turn - group.rotation.y;
      group.rotation.y +=
        Math.atan2(Math.sin(wanted), Math.cos(wanted)) * (1 - Math.exp(-6 * seconds));

      const shout = Math.floor(Date.now() / 1000 / SHOUT_EVERY_SECONDS);
      if (shout !== shoutedAt && isSeen && !character.isTalking()) {
        character.say(shouts[shout % shouts.length]);
      }
      shoutedAt = shout;
      character.update(seconds, {
        speed: 0,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: false,
        point: null
      });
      // Up in the air for most of the time, then back on his hand. Not through what he says
      const toss = (at / TOSS_SECONDS) % 1;
      const height = toss < 0.75 && !character.isTalking() ? Math.sin((toss / 0.75) * Math.PI) : 0;
      dough.position.y = 1.42 + 1.05 * height;
      dough.rotation.set(0.12 * height, at * 7, 0);
      dough.scale.setScalar(1 + 0.18 * height);
      // The other hand is for talking
      const wave = character.isTalking() && at > 0 ? 0.35 * Math.sin(at * 8) : 0;
      leftArm.rotation.set(1.1 + wave, 0, -0.15 - wave);
      rightArm.rotation.set(1.5 + 0.5 * height, 0, 0.3);
    }
  };
}

function buildFace(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  const rect = (color: string, ...at: [number, number, number, number]) => {
    context.fillStyle = color;
    context.fillRect(...at);
  };
  rect('#dfa67c', 0, 0, 128, 128);
  // What's left of his hair
  rect('#2b2320', 0, 0, 12, 62);
  rect('#2b2320', 116, 0, 12, 62);
  // Delighted to see you
  rect('#2b2320', 26, 30, 28, 9);
  rect('#2b2320', 74, 30, 28, 9);
  for (const x of [32, 80]) {
    rect('#ffffff', x, 46, 17, 15);
    rect('#3b2a1e', x + 5, 48, 8, 11);
  }
  rect('#d98a72', 14, 70, 20, 12);
  rect('#d98a72', 94, 70, 20, 12);
  rect('#c98a63', 54, 56, 20, 22);
  rect('#7a2020', 44, 100, 40, 12);
  rect('#ffffff', 48, 100, 32, 5);
  return canvasTexture(canvas);
}

/** Flat on a table, `missing` slices of 8 are gone */
function pie(x: number, y: number, z: number, missing: number): THREE.Object3D[] {
  const angle = ((8 - missing) / 8) * 2 * Math.PI;
  const disc = (radius: number, height: number, up: number, color: number) =>
    mesh(new THREE.CylinderGeometry(radius, radius, height, 24, 1, false, 0, angle), color, [
      x,
      y + up,
      z
    ]);
  return [
    cylinder(0.36, 0.36, 0.015, [x, y, z], STEEL),
    disc(0.33, 0.035, 0.025, CRUST),
    disc(0.285, 0.012, 0.045, CHEESE),
    ...Array.from({ length: 8 - missing }, (_, i) => {
      // `CylinderGeometry` counts from +z
      const at = ((i + 0.5) / 8) * 2 * Math.PI;
      const far = i % 2 ? 0.2 : 0.13;
      return cylinder(
        0.032,
        0.032,
        0.01,
        [x + Math.sin(at) * far, y + 0.055, z + Math.cos(at) * far],
        RED
      );
    })
  ];
}

function buildStand() {
  const { width, depth } = PIZZERIA;
  const HEIGHT = 3.3;
  const stripes = 15;
  const awning = Array.from({ length: stripes }, (_, i) => {
    const stripe = box(
      [width / stripes, 0.04, 0.95],
      [-HALF + ((i + 0.5) * width) / stripes, 2.62, depth + 0.38],
      [GREEN, WHITE, RED][i % 3]
    );
    stripe.rotation.x = 0.4;
    return stripe;
  });
  // Red and white, like the tablecloths
  const tiles = Array.from({ length: 2 * 14 }, (_, i) => {
    const [column, row] = [i % 14, Math.floor(i / 14)];
    return box(
      [width / 14, 0.32, 0.03],
      [-HALF + ((column + 0.5) * width) / 14, 0.34 + row * 0.32, COUNTER_Z + 0.32],
      (column + row) % 2 ? RED : WHITE
    );
  });
  const OVEN_X = -1.5;
  const boxes = Array.from({ length: 9 }, (_, i) => {
    const one = box([0.5, 0.06, 0.5], [1.95, 0.98 + i * 0.065, 0.5], i % 2 ? 0xd8b98a : 0xcfae7c);
    one.rotation.y = 0.09 * Math.sin(i * 2.7);
    return one;
  });
  const solid = mergeBoxes([
    ...madeOf('tiles', [box([width, HEIGHT, 0.1], [0, HEIGHT / 2, 0.05], BRICK), ...tiles]),
    box([width, 0.08, depth], [0, HEIGHT, depth / 2], DARK),
    box([width, 0.72, 0.1], [0, HEIGHT - 0.36, depth - 0.05], DARK),
    ...[-1, 1].flatMap((side) =>
      [0.1, depth - 0.05].map((z) =>
        box([0.1, HEIGHT, 0.1], [side * (HALF - 0.05), HEIGHT / 2, z], DARK)
      )
    ),
    box([width, 0.02, depth], [0, 0.012, depth / 2], 0x4b4642),
    ...madeOf('fabric', awning),
    // The counter, with what's to take
    box([width, 1, 0.62], [0, 0.5, COUNTER_Z], DARK),
    box([width + 0.05, 0.05, 0.74], [0, COUNTER_TOP - 0.025, COUNTER_Z], STEEL),
    // Shakers: cheese, chilli, oregano
    ...[0xf2e6c0, 0xb3261e, 0x5c7a35].flatMap((color, i) => [
      cylinder(0.04, 0.045, 0.13, [0.42 + i * 0.13, COUNTER_TOP + 0.065, COUNTER_Z + 0.2], color),
      cylinder(0.042, 0.042, 0.035, [0.42 + i * 0.13, COUNTER_TOP + 0.147, COUNTER_Z + 0.2], STEEL)
    ]),
    // The oven, two decks
    ...madeOf('metal', [
      box([1.7, 1.75, 0.8], [OVEN_X, 0.98, 0.5], STEEL),
      box([0.34, 0.95, 0.34], [OVEN_X, 2.4, 0.4], STEEL)
    ]),
    ...[0.75, 1.4].flatMap((y) => [
      box([1.4, 0.36, 0.02], [OVEN_X, y, 0.905], DARK),
      box([1.2, 0.04, 0.05], [OVEN_X, y + 0.25, 0.94], 0xd7dbe0)
    ]),
    // Boxes, to go
    box([1.5, 0.92, 0.7], [1.75, 0.46, 0.5], STEEL),
    ...boxes
  ]);
  const pies = mergeBoxes([
    ...pie(-1.95, COUNTER_TOP + 0.01, COUNTER_Z, 2),
    ...pie(-1.1, COUNTER_TOP + 0.01, COUNTER_Z, 0),
    ...pie(1.5, COUNTER_TOP + 0.01, COUNTER_Z, 3)
  ]);
  const fires = [0.75, 1.4].map((y) => {
    const fire = glow(new THREE.PlaneGeometry(1.25, 0.2), { color: 0xff7a26 });
    fire.position.set(OVEN_X, y - 0.02, 0.92);
    return fire;
  });
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.3, 0.66),
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawSign()) })
  );
  sign.position.set(0, HEIGHT - 0.36, depth + 0.01);
  const menu = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.05),
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawMenu()) })
  );
  menu.position.set(1.4, 2.2, 0.12);
  const offer = buildNamePlate(1.5, 'You hungry?', 'Take a slice');
  offer.position.set(0, 0.55, COUNTER_Z + 0.345);
  const group = place(PIZZERIA_SPOT, [solid, pies, ...fires, sign, menu, offer]);
  setTarget(group, { type: 'pizza' });
  return {
    group,
    update(at: number) {
      const flicker = 1 + 0.12 * Math.sin(at * 9) + 0.06 * Math.sin(at * 23);
      for (const fire of fires) fire.material.color.setRGB(flicker, 0.2 * flicker, 0.02);
    }
  };
}

function drawSign(): HTMLCanvasElement {
  const { canvas, context } = newCanvas(1280, 160);
  context.fillStyle = '#231f22';
  context.fillRect(0, 0, 1280, 160);
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  const neon = (text: string, font: string, x: number, color: string, light: string) => {
    context.font = font;
    context.shadowColor = color;
    for (const [blur, line, stroke] of [
      [36, 9, color],
      [8, 4, light]
    ] as const) {
      context.shadowBlur = blur;
      context.lineWidth = line;
      context.strokeStyle = stroke;
      context.strokeText(text, x, 84);
    }
  };
  neon("SAL'S", 'italic 800 122px Georgia, serif', 50, '#ff3b30', '#ffe3dc');
  neon('NEW YORK PIZZA', '800 82px system-ui, sans-serif', 500, '#22c55e', '#e6ffee');
  return canvas;
}

function drawMenu(): HTMLCanvasElement {
  const { canvas, context } = newCanvas(1012, 462);
  context.fillStyle = '#f8f5ec';
  context.fillRect(0, 0, 1012, 462);
  context.fillStyle = '#15803d';
  context.fillRect(0, 0, 1012, 14);
  context.fillStyle = '#b91c1c';
  context.fillRect(0, 448, 1012, 14);
  context.textBaseline = 'middle';
  const isSlop = isSlopOff(Date.now());
  const lines = isSlop
    ? [
        ['Plain slice', '3,000 tokens'],
        ['Pepperoni slice', '4,000 tokens'],
        ['Pineapple', 'great question!'],
        ['Deep dish', 'hallucinated'],
        ['Fork', 'not in my data']
      ]
    : [
        ['Plain slice', '$3'],
        ['Pepperoni slice', '$4'],
        ['Pineapple', 'get out'],
        ['Deep dish', 'try Chicago'],
        ['Fork', 'not here']
      ];
  lines.forEach(([name, price], i) => {
    const y = 66 + i * 83;
    context.font = `700 ${isSlop ? 50 : 56}px system-ui, sans-serif`;
    context.fillStyle = '#231f22';
    context.textAlign = 'left';
    context.fillText(name, 44, y);
    context.fillStyle = '#b91c1c';
    context.textAlign = 'right';
    context.fillText(price, 968, y);
  });
  return canvas;
}
