// What the casino looks like: the hall with its bulbs, the slot machines, the wheel of the roulette,
// the cards, and the pigeon who deals them. Same positions as `casino.ts`
import * as THREE from 'three';
import {
  BLACKJACK_AT,
  CASINO_HALL,
  type CasinoTableSize,
  BLACKJACK_SIZE,
  MACHINE_COUNT,
  machineAt,
  ROULETTE_AT,
  ROULETTE_SIZE
} from './arena';
import { buildPigeon } from './boxing-ring';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { buildNeon, cylinder, DARK_WOOD, glow, place, WOOD } from './living-room';
import { painted } from './shooting-gallery';

const { width, depth, height, opening } = CASINO_HALL;
const [GOLD, RED, DARK] = [0xb8862f, 0x9f2436, 0x1c1420];
const FELT = '#14532d';
type Context = CanvasRenderingContext2D;

export function createCasinoHall(
  layout: (context: Context, scale: number) => void,
  colorOf: (number: number) => string
) {
  const group = new THREE.Group();
  const side = (width - opening) / 2;
  const walls = mergeBoxes([
    ...[-1, 1].flatMap((sign) => [
      box([0.3, height, depth], [sign * (width / 2 + 0.15), height / 2, -depth / 2], RED),
      // On both sides of the entrance
      box([side, height, 0.3], [sign * (opening + side) * 0.5, height / 2, -0.15], DARK),
      cylinder(0.2, 0.24, height, [sign * (opening / 2 + 0.1), height / 2, 0.15], GOLD),
      box([0.08, 0.12, depth], [sign * (width / 2 - 0.02), 1.1, -depth / 2], GOLD)
    ]),
    box([width + 0.6, height, 0.3], [0, height / 2, -depth - 0.15], RED),
    box([width, 0.12, 0.08], [0, 1.1, -depth + 0.02], GOLD),
    box([width + 0.6, 0.25, depth + 0.6], [0, height + 0.1, -depth / 2], DARK),
    box([opening + 0.4, 0.9, 0.3], [0, height - 0.45, -0.15], DARK),
    // The sign stands on the roof
    box([10.4, 1.7, 0.2], [0, height + 1.05, -0.2], DARK)
  ]);
  const neon = buildNeon('CASINO', 9, '#facc15', '#fffbeb');
  neon.position.set(0, height + 1.05, -0.06);

  const carpet = painted([width, depth], [1024, Math.round((1024 * depth) / width)], drawCarpet);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.015, -depth / 2);

  const roulette = mergeBoxes(buildTable(ROULETTE_SIZE, 0x5b2416));
  roulette.position.set(ROULETTE_AT.x, 0, ROULETTE_AT.z);
  setTarget(roulette, { type: 'table', table: 'roulette' });
  const blackjack = mergeBoxes(buildTable(BLACKJACK_SIZE, WOOD));
  blackjack.position.set(BLACKJACK_AT.x, 0, BLACKJACK_AT.z);
  setTarget(blackjack, { type: 'table', table: 'blackjack' });

  const lamps = [ROULETTE_AT, BLACKJACK_AT].flatMap(({ x, z }) =>
    [-0.9, 0.9].map((dx) => {
      const lamp = glow(new THREE.ConeGeometry(0.34, 0.26, 24, 1, true), {
        color: 0xffe2a8,
        side: THREE.DoubleSide
      });
      lamp.position.set(x + dx, 4.2, z);
      return lamp;
    })
  );

  const dealer = new THREE.Group().add(
    buildPigeon(),
    mergeBoxes([
      // Their visor and bow tie
      box([0.15, 0.03, 0.15], [0, 0.575, -0.15], 0x166534),
      box([0.15, 0.012, 0.09], [0, 0.57, -0.26], 0x22c55e),
      box([0.05, 0.035, 0.02], [-0.03, 0.42, -0.23], 0xb91c1c),
      box([0.05, 0.035, 0.02], [0.03, 0.42, -0.23], 0xb91c1c)
    ])
  );
  dealer.scale.setScalar(2.9);
  dealer.position.set(BLACKJACK_AT.x, 0, BLACKJACK_AT.z - 1.35);
  dealer.rotation.y = Math.PI;

  const richest = screen([4.4, 1.9], [880, 380]);
  richest.mesh.position.set(BLACKJACK_AT.x, 3.35, -depth + 0.04);
  const numbers = screen([1.05, 0.35], [600, 200]);
  numbers.mesh.position.set(ROULETTE_AT.x - 1.3, 1.45, ROULETTE_AT.z - 0.95);
  const post = mergeBoxes([
    cylinder(0.03, 0.03, 1.3, [ROULETTE_AT.x - 1.3, 0.65, ROULETTE_AT.z - 1], GOLD),
    box([1.13, 0.43, 0.05], [ROULETTE_AT.x - 1.3, 1.45, ROULETTE_AT.z - 0.98], DARK)
  ]);
  const rules = painted([2.6, 1.5], [780, 450], (context) => {
    context.fillStyle = '#f3e6c8';
    context.fillRect(0, 0, 780, 450);
    context.textAlign = 'center';
    context.fillStyle = '#7f1d2d';
    context.font = '800 60px Georgia, serif';
    context.fillText('House rules', 390, 85);
    context.fillStyle = '#1c1917';
    context.font = '500 36px Georgia, serif';
    [
      'No real money. Ever.',
      '100 free chips a day, for whoever plays.',
      'The dealer is a pigeon. It can count.',
      'The house always wins. We live here.'
    ].forEach((line, i) => context.fillText(line, 390, 165 + i * 70, 720));
  });
  rules.position.set(-4, 2.7, -depth + 0.04);

  group.add(walls, neon, carpet, roulette, blackjack, ...lamps, dealer);
  group.add(
    top(ROULETTE_SIZE, ROULETTE_AT, layout),
    top(BLACKJACK_SIZE, BLACKJACK_AT, drawBlackjackFelt),
    richest.mesh,
    numbers.mesh,
    post,
    rules
  );
  const bulbs = createBulbs(bulbSpots());
  group.add(bulbs.mesh);

  let shownNumbers: string | null = null;
  let shownRichest: string | null = null;
  return {
    group,
    showNumbers(latest: number[]) {
      const key = latest.join();
      if (key === shownNumbers) return;
      shownNumbers = key;
      numbers.draw((context) => {
        context.fillStyle = '#facc15';
        context.font = '800 64px system-ui, sans-serif';
        if (latest.length === 0) context.fillText('ROULETTE', 300, 104);
        latest.slice(-6).forEach((number, i, shown) => {
          const isLatest = i === shown.length - 1;
          const x = 300 + (i - (shown.length - 1) / 2) * 96;
          context.fillStyle = colorOf(number);
          context.fillRect(x - 43, isLatest ? 30 : 48, 86, isLatest ? 140 : 104);
          context.fillStyle = '#ffffff';
          context.font = `800 ${isLatest ? 72 : 48}px system-ui, sans-serif`;
          context.fillText(`${number}`, x, 104, 80);
        });
      });
    },
    showRichest(best: [DiscordMember, number][]) {
      const key = JSON.stringify(best);
      if (key === shownRichest) return;
      shownRichest = key;
      richest.draw((context) => {
        context.fillStyle = '#facc15';
        context.font = '900 50px system-ui, sans-serif';
        context.fillText('💰 HIGH ROLLERS', 440, 46);
        context.font = '700 44px system-ui, sans-serif';
        if (best.length === 0) context.fillText('Nobody yet', 440, 200);
        best.forEach(([{ username }, chips], i) => {
          const y = 112 + i * 56;
          context.textAlign = 'left';
          context.fillStyle = '#ffffff';
          context.fillText(`${i + 1}. ${username}`, 60, y, 520);
          context.textAlign = 'right';
          context.fillStyle = '#fde047';
          context.fillText(`${chips}`, 820, y, 220);
        });
      });
    },
    update(now: number, seconds: number) {
      bulbs.update(now);
      // Looks at the cards, then at the players
      const look = Math.sin(now / 2300) > 0.6 ? 0.35 : 0;
      dealer.rotation.y += (Math.PI + look - dealer.rotation.y) * (1 - Math.exp(-seconds * 6));
    }
  };
}

function buildTable({ across, along }: CasinoTableSize, color: number): THREE.Object3D[] {
  return [
    box([across, 0.14, along], [0, 0.87, 0], color),
    box([across - 0.5, 0.8, along - 0.5], [0, 0.4, 0], DARK_WOOD),
    ...[-1, 1].map((side) => box([across + 0.1, 0.1, 0.1], [0, 0.93, (side * along) / 2], color)),
    ...[-1, 1].map((side) => box([0.1, 0.1, along + 0.1], [(side * across) / 2, 0.93, 0], color))
  ];
}

/** Of a table. `draw` gets a context in meters from its middle */
function top(
  { across, along }: CasinoTableSize,
  { x, z }: { x: number; z: number },
  draw: (context: Context, scale: number) => void
) {
  const scale = 420;
  const pixels: [number, number] = [across * scale, along * scale];
  const felt = painted([across, along], pixels, (context) => {
    context.fillStyle = FELT;
    context.fillRect(0, 0, ...pixels);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.translate(pixels[0] / 2, pixels[1] / 2);
    draw(context, scale);
  });
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(x, 0.945, z);
  // Less bright than a screen
  (felt.material as THREE.MeshBasicMaterial).color.setScalar(0.8);
  return felt;
}

/** The part of the roulette where people bet */
export function drawLayout(
  cells: { x: number; z: number; width: number; depth: number }[],
  nameOf: (spot: number) => string,
  colorOf: (number: number) => string
) {
  return (context: Context, scale: number) => {
    cells.forEach(({ x, z, width: across, depth: along }, spot) => {
      const [left, up, w, h] = [x - across / 2, z - along / 2, across, along].map((v) => v * scale);
      const isColor = spot <= 36 || spot === 37 || spot === 38;
      if (isColor) {
        context.fillStyle = spot === 37 ? '#b91c1c' : spot === 38 ? '#18181b' : colorOf(spot);
        context.fillRect(left, up, w, h);
      }
      context.strokeStyle = '#f5e9c9';
      context.lineWidth = 3;
      context.strokeRect(left, up, w, h);
      context.fillStyle = '#ffffff';
      context.font = `700 ${spot <= 36 ? 40 : 32}px Georgia, serif`;
      context.fillText(spot > 45 ? '2:1' : nameOf(spot), x * scale, z * scale, w - 8);
    });
  };
}

function drawBlackjackFelt(context: Context, scale: number) {
  context.fillStyle = '#f5e9c9';
  context.font = '700 44px Georgia, serif';
  context.fillText('BLACKJACK PAYS 3 TO 2', 0, -0.11 * scale);
  context.font = 'italic 500 28px Georgia, serif';
  context.fillText('The dealer stands on 17, on both legs', 0, -0.01 * scale);
  context.strokeStyle = '#f5e9c9';
  context.lineWidth = 4;
  for (let seat = 0; seat < 4; seat++) {
    context.beginPath();
    context.arc((seat - 1.5) * 0.85 * scale, 0.6 * scale, 0.07 * scale, 0, 2 * Math.PI);
    context.stroke();
  }
}

function drawCarpet(context: Context) {
  context.fillStyle = '#4c1130';
  context.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 16; row++) {
    for (let column = 0; column < 17; column++) {
      const [x, y] = [column * 64 + (row % 2) * 32, row * 64];
      context.fillStyle = (row + column) % 3 === 0 ? '#b45309' : '#6d1b45';
      context.beginPath();
      context.moveTo(x, y - 24);
      context.lineTo(x + 20, y);
      context.lineTo(x, y + 24);
      context.lineTo(x - 20, y);
      context.fill();
    }
  }
}

function screen(size: [number, number], pixels: [number, number]) {
  const { canvas, context } = newCanvas(...pixels);
  const map = canvasTexture(canvas);
  return {
    mesh: glow(new THREE.PlaneGeometry(...size), { map }),
    draw(paint: (context: Context) => void) {
      context.fillStyle = '#0b0b14';
      context.fillRect(0, 0, ...pixels);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      paint(context);
      map.needsUpdate = true;
    }
  };
}

/** Around the entrance and the sign, running */
function bulbSpots() {
  const spots: [number, number, number][] = [];
  const edge = opening / 2 - 0.05;
  for (let y = 0.4; y < height - 1; y += 0.4) spots.push([-edge, y, 0.05]);
  for (let x = -edge; x <= edge; x += 0.4) spots.push([x, height - 0.95, 0.05]);
  for (let y = height - 1.2; y > 0.3; y -= 0.4) spots.push([edge, y, 0.05]);
  for (let x = -5; x <= 5; x += 0.4) spots.push([x, height + 1.82, -0.06]);
  return spots;
}

/** Lit one after the other */
export function createBulbs(spots: [number, number, number][], radius = 0.06) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(radius, 10, 8),
    new THREE.MeshBasicMaterial(),
    spots.length
  );
  mesh.raycast = () => {};
  const at = new THREE.Matrix4();
  spots.forEach((spot, i) => mesh.setMatrixAt(i, at.makeTranslation(...spot)));
  const [on, off] = [new THREE.Color(0xfff1b8), new THREE.Color(0x7a5312)];
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let step = -1;
  function light(now: number) {
    spots.forEach((_, i) => mesh.setColorAt(i, isStill || (i + now) % 3 === 0 ? on : off));
    mesh.instanceColor!.needsUpdate = true;
  }
  light(0);
  return {
    mesh,
    update(now: number) {
      const current = Math.floor(now / 260);
      if (isStill || current === step) return;
      step = current;
      light(step);
    }
  };
}

/** Same order as in the plugin */
const SYMBOLS = ['🍒', '🍋', '🐦', '🥙', '💎'];
/** What three of them pay for each chip, for people to read */
const PAYS = [5, 8, 14, 30, 100];
const MACHINE_LOOKS: [name: string, color: number, light: string][] = [
  ['LUCKY DONER', 0xb45309, '#fbbf24'],
  ["PIGEON'S GOLD", 0x155e75, '#22d3ee'],
  ['CHERRY TROUBLE', 0x9f1239, '#fb7185'],
  ['LAST ONE, PROMISE', 0x5b21b6, '#c084fc'],
  ['RENT MONEY', 0x166534, '#4ade80']
];
/** When each reel stops, in milliseconds */
const STOPS = [1_000, 1_700, 2_400];

export function createMachines() {
  const group = new THREE.Group();
  const strip = newCanvas(128, 640);
  strip.context.fillStyle = '#fffbeb';
  strip.context.fillRect(0, 0, 128, 640);
  strip.context.textAlign = 'center';
  strip.context.textBaseline = 'middle';
  strip.context.font = '92px system-ui, sans-serif';
  SYMBOLS.forEach((symbol, i) => strip.context.fillText(symbol, 64, 640 - (i + 0.5) * 128 + 6));
  const strips = canvasTexture(strip.canvas);
  strips.wrapT = THREE.RepeatWrapping;
  // A bit of the ones above and under it
  strips.repeat.y = 1.5 / SYMBOLS.length;
  const table = pays();
  const machines = Array.from({ length: MACHINE_COUNT }, (_, i) => {
    const [name, color, light] = MACHINE_LOOKS[i];
    const body = mergeBoxes([
      box([1.15, 0.9, 0.8], [0, 0.45, 0], color),
      box([1.15, 1.75, 0.6], [0, 1.72, -0.1], color),
      box([1.2, 0.08, 0.86], [0, 0.92, 0], GOLD),
      box([1, 0.56, 0.04], [0, 1.45, 0.2], 0x18181b),
      box([0.5, 0.08, 0.14], [0, 0.3, 0.42], 0x18181b),
      cylinder(0.05, 0.05, 0.06, [0.62, 1.3, 0], 0x71717a)
    ]);
    setTarget(body, { type: 'table', table: 'slots' });
    const reels = [-1, 0, 1].map((side) => {
      const map = strips.clone();
      const reel = glow(new THREE.PlaneGeometry(0.29, 0.46), { map });
      reel.position.set(side * 0.31, 1.45, 0.225);
      return { reel, map };
    });
    const line = glow(new THREE.BoxGeometry(0.96, 0.008, 0.004), { color: 0xef4444 });
    line.position.set(0, 1.45, 0.23);
    const sign = painted([1.15, 0.34], [690, 204], (context) => {
      context.fillStyle = '#0b0b14';
      context.fillRect(0, 0, 690, 204);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = '900 92px system-ui, sans-serif';
      context.fillStyle = light;
      context.fillText(name, 345, 106, 640);
    });
    sign.position.set(0, 2.4, 0.21);
    const paytable = glow(new THREE.PlaneGeometry(1, 0.5), { map: table });
    paytable.position.set(0, 1.97, 0.21);
    const lever = new THREE.Group().add(
      mergeBoxes([cylinder(0.018, 0.018, 0.42, [0, 0.21, 0], 0xd4d4d8)]),
      mergeBoxes([box([0.09, 0.09, 0.09], [0, 0.44, 0], 0xdc2626)])
    );
    lever.position.set(0.66, 1.3, 0);
    const beacon = glow(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 16), { color: light });
    beacon.position.set(0, 2.66, -0.1);
    group.add(
      place({ ...machineAt(i), y: 0, rotationY: Math.PI / 2 }, [
        body,
        ...reels.map(({ reel }) => reel),
        line,
        sign,
        paytable,
        lever,
        beacon
      ])
    );
    return { reels, lever, beacon, light: new THREE.Color(light) };
  });
  return {
    group,
    show(spins: ({ reels: number[]; age: number; isWon: boolean } | null)[]) {
      machines.forEach(({ reels, lever, beacon, light }, i) => {
        const spin = spins[i];
        const age = spin?.age ?? Infinity;
        reels.forEach(({ map }, j) => {
          const symbol = spin ? spin.reels[j] : (i + j * 2) % SYMBOLS.length;
          // Slows down, and ends right on it
          const left = Math.max(1 - age / STOPS[j], 0);
          const turns = left * left * (3 + j) * 2;
          map.offset.y = (symbol + 0.5 - 0.75) / SYMBOLS.length + turns;
        });
        lever.rotation.x = 1.1 * Math.max(0, 1 - Math.abs(age / 220 - 1));
        const isFlashing = spin?.isWon && age > STOPS[2] && age < STOPS[2] + 2500;
        const isOn = !isFlashing || Math.floor(age / 140) % 2 === 0;
        (beacon.material as THREE.MeshBasicMaterial).color
          .copy(light)
          .multiplyScalar(isFlashing && isOn ? 1.6 : isOn ? 0.6 : 0.15);
      });
    }
  };
}

function pays() {
  const { canvas, context } = newCanvas(600, 300);
  context.fillStyle = '#1c1420';
  context.fillRect(0, 0, 600, 300);
  context.textBaseline = 'middle';
  const lines = [['🍒🍒', 2], ...SYMBOLS.map((symbol, i) => [symbol.repeat(3), PAYS[i]])];
  lines.forEach(([symbols, times], i) => {
    const [x, y] = [30 + Math.floor(i / 3) * 290, 55 + (i % 3) * 95];
    context.fillStyle = '#ffffff';
    context.textAlign = 'left';
    context.font = '46px system-ui, sans-serif';
    context.fillText(`${symbols}`, x, y);
    context.fillStyle = '#fde047';
    context.textAlign = 'right';
    context.font = '800 44px system-ui, sans-serif';
    context.fillText(`×${times}`, x + 260, y);
  });
  return canvasTexture(canvas);
}

/** In the order of the real ones */
export const POCKETS = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];

export function createRouletteWheel(colorOf: (number: number) => string) {
  const radius = 0.68;
  const group = new THREE.Group();
  const bowl = mergeBoxes([cylinder(radius + 0.06, radius, 0.1, [0, 0.05, 0], 0x5b2416)]);
  const disc = painted([2 * radius, 2 * radius], [768, 768], (context) => {
    context.translate(384, 384);
    context.fillStyle = '#5b2416';
    context.beginPath();
    context.arc(0, 0, 383, 0, 2 * Math.PI);
    context.fill();
    const share = (2 * Math.PI) / POCKETS.length;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    POCKETS.forEach((number, i) => {
      context.save();
      // The first one is up, the others go on clockwise
      context.rotate(i * share);
      context.fillStyle = colorOf(number);
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, 330, -Math.PI / 2 - share / 2, -Math.PI / 2 + share / 2);
      context.fill();
      context.strokeStyle = '#d4a94e';
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = '#ffffff';
      context.font = '700 34px Georgia, serif';
      context.fillText(`${number}`, 0, -300);
      context.restore();
    });
    context.fillStyle = '#7c3a1d';
    context.beginPath();
    context.arc(0, 0, 190, 0, 2 * Math.PI);
    context.fill();
  });
  disc.rotation.x = -Math.PI / 2;
  const turning = new THREE.Group().add(
    disc,
    mergeBoxes([
      cylinder(0.05, 0.1, 0.12, [0, 0.06, 0], GOLD),
      box([0.4, 0.025, 0.025], [0, 0.1, 0], GOLD),
      box([0.025, 0.025, 0.4], [0, 0.1, 0], GOLD)
    ])
  );
  turning.position.y = 0.105;
  const ball = glow(new THREE.SphereGeometry(0.024, 16, 12), { color: 0xffffff });
  group.add(bowl, turning, ball);
  return {
    group,
    /** `share` of the time the ball rolls, more than 1 once it's in the pocket of `number` */
    show(number: number | null, share: number, now: number) {
      const angle = (now / 4000) % (2 * Math.PI);
      turning.rotation.y = angle;
      ball.visible = number !== null;
      if (number === null) return;
      const left = Math.max(1 - share, 0);
      const pocket = -(POCKETS.indexOf(number) / POCKETS.length) * 2 * Math.PI;
      // Against the wheel, slower and slower
      const at = angle + pocket - left * left * 9 * 2 * Math.PI;
      const rim = THREE.MathUtils.smoothstep(left, 0.03, 0.35);
      const away = THREE.MathUtils.lerp(0.42, 0.63, rim);
      const hop = left > 0 && left < 0.3 ? 0.05 * Math.abs(Math.sin(left * 60)) * left * 3 : 0;
      ball.position.set(-away * Math.sin(at), 0.13 + hop, -away * Math.cos(at));
    }
  };
}

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const nameOfCard = (card: number) => RANKS[card % 13] + SUITS[Math.floor(card / 13)];
const CARD = { width: 0.21, height: 0.29 };

export function createCards() {
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(CARD.width, CARD.height);
  const faces = new Map<number | null, THREE.Material>();
  function face(card: number | null) {
    let material = faces.get(card);
    if (!material) {
      material = painted([1, 1], [210, 290], (context) => drawCard(context, card))
        .material as THREE.Material;
      faces.set(card, material);
    }
    return material;
  }
  let shown = '';
  return {
    group,
    /** Null for one that's face down */
    show(cards: { card: number | null; x: number; z: number }[]) {
      const key = JSON.stringify(cards);
      if (key === shown) return;
      shown = key;
      group.clear();
      cards.forEach(({ card, x, z }, i) => {
        const mesh = new THREE.Mesh(geometry, face(card));
        mesh.raycast = () => {};
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(x, 0.002 * (i + 1), z);
        group.add(mesh);
      });
    }
  };
}

function drawCard(context: Context, card: number | null) {
  context.fillStyle = card === null ? '#7f1d2d' : '#fffdf5';
  context.beginPath();
  context.roundRect(2, 2, 206, 286, 18);
  context.fill();
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if (card === null) {
    context.strokeStyle = '#f5e9c9';
    context.lineWidth = 6;
    context.strokeRect(16, 16, 178, 258);
    context.font = '110px system-ui, sans-serif';
    context.fillText('🐦', 105, 150);
    return;
  }
  const suit = Math.floor(card / 13);
  context.fillStyle = suit === 1 || suit === 2 ? '#b91c1c' : '#18181b';
  context.font = '800 78px Georgia, serif';
  context.fillText(RANKS[card % 13], 52, 56, 88);
  context.font = '120px Georgia, serif';
  context.fillText(SUITS[suit], 118, 190);
}
