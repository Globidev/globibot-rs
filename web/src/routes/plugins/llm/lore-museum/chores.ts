// The chores of the house, for a few chips. The llm plugin (`chores.rs`) says what there is to do and
// pays, `ChorePanel.svelte` has the small games, `errands.ts` what's done on foot. Here is what these
// need, and what the first ones look like: the others are in `chore-things.ts`
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { BED_SPOT, inBedroom, inFrontOf, isNearBed, mattressOf, type Bedrooms } from './bedrooms';
import { box, canvasTexture, disposeGroup, mergeBoxes, newCanvas, setTarget } from './furniture';
import type { Spot } from './geometry';
import { PIN_CRATE } from './arena';
import { LOST_PLACES } from './errands';
import { ISLAND, KITCHEN, SHOP_DEPTH, SHOP_SPOT } from './house';

export type Chore =
  | { kind: 'plate' }
  /** By index in `DROPPING_SPOTS` */
  | { kind: 'dropping'; spot: number }
  /** Of the bedroom with this number */
  | { kind: 'bed'; number: number }
  /** By index in `RUBBISH_SPOTS` */
  | { kind: 'rubbish'; spot: number }
  /** Of the dog */
  | { kind: 'walk' }
  /** To a visitor, or to someone who lives there when it's null */
  | { kind: 'doner'; to: number | null }
  | { kind: 'pins' }
  | { kind: 'lost' };
/** Same as in the llm plugin */
export type Chores = {
  /** In the sink */
  plates: number;
  droppings: number[];
  beds: number[];
  /** An older plugin has none of these */
  rubbish?: number[];
  doners?: number;
  is_dog_bored?: boolean;
  has_pins?: boolean;
  /** By index in `LOST_ITEMS` and `LOST_PLACES` */
  lost?: { item: number; place: number } | null;
  /** By visitor: nobody else can do these */
  doing: ({ id: number } & Chore)[];
  /** Of today, the best first */
  helpers: { member: DiscordMember; chips: number; done: number }[];
};
export type ChoreDone = { id: number; chore: Chore; chips: number };

// Same as in the llm plugin
export const PAY: Record<Chore['kind'], number> = {
  plate: 1,
  dropping: 1,
  rubbish: 2,
  doner: 7,
  pins: 5,
  bed: 10,
  walk: 5,
  lost: 5
};
export const inChips = (count: number) => `${count} ${count === 1 ? 'chip' : 'chips'}`;
export const CHIPS_PER_DAY = 50;
const MAX_PLATES = 12;
export const DROPPING_SPOTS = [
  [-15.5, 21],
  [-8.6, 17.6],
  [-1.6, 22.4],
  [2.6, 26.8],
  [-9.4, 28.4],
  [-16.6, 36.4],
  [-11.6, 42.2],
  [5.2, 42.9],
  [15, 43.2],
  [11, 17]
].map(([x, z]) => ({ x, z }));
/** In the pools, close enough to the edge. Not where the floats and the slide are */
export const RUBBISH_SPOTS = [
  [6.6, 21],
  [10.4, 23.8],
  [15, 23.9],
  [-4.4, 30.4],
  [8, 30.4],
  [16.4, 36.4],
  [6.4, 39.4],
  [-4.4, 39]
].map(([x, z]) => ({ x, z }));
export const rubbishAt = (spot: number, seconds: number) => ({
  x: RUBBISH_SPOTS[spot].x + 0.5 * Math.sin(seconds * 0.21 + spot * 2),
  z: RUBBISH_SPOTS[spot].z + 0.5 * Math.cos(seconds * 0.17 + spot * 3)
});
const NET_REACH = 3.6;
/** Where the bossman leaves the doners to bring to people: at the end of his counter */
export const DONER_PASS: Spot = {
  ...inFrontOf(SHOP_SPOT, 0.8, SHOP_DEPTH - 0.38),
  y: 1.05,
  rotationY: SHOP_SPOT.rotationY
};
/** Played in `ChorePanel.svelte` */
export const isPlayed = (
  chore: Chore | null
): chore is Extract<Chore, { kind: 'plate' | 'pins' }> =>
  chore?.kind === 'plate' || chore?.kind === 'pins';
/** Only takes to stay there for a moment */
export const isQuick = (chore: Chore | null) =>
  chore?.kind === 'dropping' || chore?.kind === 'rubbish';

/** The plugin doesn't believe who is faster than about that */
export const LEAST_CHORE_MS = 1500;

type Point = { x: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export const SINK = { x: ISLAND.x, z: KITCHEN.north + 0.36 };
/** On the wall between the pantry and the door */
export const CHORE_BOARD: Spot = {
  x: KITCHEN.left + 0.23,
  y: 1.65,
  z: -5.9,
  rotationY: Math.PI / 2
};
export const isAtSink = (position: Point) => distance(position, SINK) < 1.5;
export const isAtChoreBoard = (position: Point) =>
  position.x > KITCHEN.left && distance(position, CHORE_BOARD) < 2.2;

/** The one we could do where we stand. `bedroom` is the one we're in, `isBedFree` if nobody lies there */
export function choreAt(
  chores: Chores,
  ownId: number | null,
  position: Point,
  bedroom: number | null,
  isBedFree: boolean,
  dog: Point | null = null
): Chore | null {
  const others = chores.doing.filter(({ id }) => id !== ownId);
  const isFree = (kind: Chore['kind']) => others.every((chore) => chore.kind !== kind);
  if (isAtSink(position)) {
    const washed = others.filter(({ kind }) => kind === 'plate').length;
    return chores.plates > washed ? { kind: 'plate' } : null;
  }
  if (bedroom !== null) {
    const isTaken = others.some((chore) => chore.kind === 'bed' && chore.number === bedroom);
    const isMessy = chores.beds.includes(bedroom) && !isTaken && isBedFree;
    return isMessy && isNearBed(bedroom, position) ? { kind: 'bed', number: bedroom } : null;
  }
  const lost = LOST_PLACES[chores.lost?.place ?? -1];
  if (lost && distance(position, lost) < 1.8 && isFree('lost')) return { kind: 'lost' };
  const brought = others.filter(({ kind }) => kind === 'doner').length;
  if ((chores.doners ?? 0) > brought && distance(position, DONER_PASS) < 1.8) {
    return { kind: 'doner', to: null };
  }
  if (chores.has_pins && distance(position, PIN_CRATE) < 1.9 && isFree('pins')) {
    return { kind: 'pins' };
  }
  // The closest one of each
  const closest = (kind: 'dropping' | 'rubbish', left: number[], spots: Point[], reach: number) => {
    const [spot] = left
      .filter(
        (spot) =>
          spots[spot] &&
          distance(position, spots[spot]) < reach &&
          !others.some((chore) => chore.kind === kind && chore.spot === spot)
      )
      .toSorted((a, b) => distance(position, spots[a]) - distance(position, spots[b]));
    return spot === undefined ? null : { kind, spot };
  };
  const nearby =
    closest('dropping', chores.droppings, DROPPING_SPOTS, 1.8) ??
    closest('rubbish', chores.rubbish ?? [], RUBBISH_SPOTS, NET_REACH);
  if (nearby) return nearby;
  // Last: he may lie next to any of these
  const isBored = chores.is_dog_bored && dog && distance(position, dog) < 2;
  return isBored && isFree('walk') ? { kind: 'walk' } : null;
}

export const isSameChore = (a: Chore | null, b: Chore | null) =>
  JSON.stringify(a) === JSON.stringify(b);

/** `arePink` is about the sheets */
export function choreLine(chore: Chore, chips: number, earned: number, arePink = false): string {
  const what = {
    plate: '🍽️ Spotless',
    dropping: '🐦 All clean',
    bed: arePink ? '🩷 Clean, and pink' : '🛏️ Like in a hotel',
    rubbish: '🦆 Got it',
    walk: '🐕 The best walk of his life',
    doner: '🥙 Still warm',
    pins: '🎳 Straight as soldiers',
    lost: '🔎 Back where it belongs'
  }[chore.kind];
  if (chips > 0) return `${what}: +${inChips(chips)} (${earned} of ${CHIPS_PER_DAY} today)`;
  return earned >= CHIPS_PER_DAY
    ? `${what}. You have all your chips for today, this one was for love`
    : `${what}. Nobody pays for one's own bed`;
}

/** Of a dirty plate, whose middle is 0 and whose edge is 1 away from it */
export type Stain = { x: number; y: number; radius: number; color: string; left: number };
const SAUCES = ['#b91c1c', '#c2410c', '#a16207', '#4d7c0f', '#7c2d12', '#ca8a04'];
const SPONGE = 0.2;
export function createStains(random = Math.random): Stain[] {
  const color = SAUCES[Math.floor(random() * SAUCES.length)];
  return Array.from({ length: 9 }, (_, i) => {
    const [angle, far] = [i * 2.4 + random(), 0.7 * Math.sqrt((i + 0.5) / 9)];
    return {
      x: far * Math.cos(angle),
      y: far * Math.sin(angle),
      radius: 0.12 + 0.13 * random(),
      color: i % 4 === 3 ? SAUCES[Math.floor(random() * SAUCES.length)] : color,
      left: 1
    };
  });
}
/** Moves the sponge. The further, the cleaner */
export function scrub(
  stains: Stain[],
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const moved = Math.min(Math.hypot(to.x - from.x, to.y - from.y), 0.6);
  for (const stain of stains) {
    if (Math.hypot(to.x - stain.x, to.y - stain.y) > SPONGE + stain.radius) continue;
    stain.left = Math.max(stain.left - moved * 0.9, 0);
    if (stain.left < 0.1) stain.left = 0;
  }
}
export const isClean = (stains: Stain[]) => stains.every(({ left }) => left === 0);

/** What to do at each step of the pins. A miss knocks a row over */
export const PIN_STEPS = ['The back row, four pins', 'Three pins', 'Two pins', 'The one in front'];
const SWING_MS = 1000;
/** From 0 to 1 and back */
export const markerAt = (ms: number) => 1 - Math.abs(1 - ((ms / SWING_MS) % 2));
/** Where it has to be. Smaller at each step */
export function zoneOf(step: number, random = Math.random) {
  const width = 0.3 - step * 0.05;
  return { from: 0.45 + random() * (0.5 - width), width };
}

const BOARD = { width: 1.15, height: 1.45 };

export function createChores() {
  const ground = new THREE.Group();
  const beds = new THREE.Group();
  const { canvas, context } = newCanvas(690, 870);
  const texture = canvasTexture(canvas);
  const board = new THREE.Group();
  board.position.set(CHORE_BOARD.x, CHORE_BOARD.y, CHORE_BOARD.z);
  board.rotation.y = CHORE_BOARD.rotationY;
  const slate = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD.width, BOARD.height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 })
  );
  slate.position.z = 0.03;
  board.add(
    mergeBoxes([box([BOARD.width + 0.1, BOARD.height + 0.1, 0.05], [0, 0, 0], 0x8a5a33)]),
    slate
  );
  setTarget(board, { type: 'chores' });

  const plates = Array.from({ length: MAX_PLATES }, (_, i) => buildDirtyPlate(i));
  const droppings = DROPPING_SPOTS.map(({ x, z }, i) => {
    const dropping = buildDropping(i);
    dropping.position.set(x, 0, z);
    return dropping;
  });
  ground.add(board, ...plates, ...droppings);
  ground.visible = false;

  let shownBeds = '';
  let shownBoard = '';
  return {
    ground,
    beds,
    /** Null from an older plugin */
    show(chores: Chores | null, bedrooms: Bedrooms) {
      ground.visible = beds.visible = chores !== null;
      if (!chores) return;
      plates.forEach((plate, i) => (plate.visible = i < chores.plates));
      droppings.forEach((dropping, i) => (dropping.visible = chores.droppings.includes(i)));

      const messy = chores.beds.flatMap((number) => {
        const bedroom = bedrooms[number];
        const isBare = chores.doing.some((it) => it.kind === 'bed' && it.number === number);
        return bedroom ? [{ number, bedroom, height: mattressOf(bedroom), isBare }] : [];
      });
      const bedsKey = JSON.stringify(
        messy.map(({ number, height, isBare }) => [number, height, isBare])
      );
      if (bedsKey !== shownBeds) {
        shownBeds = bedsKey;
        disposeGroup(beds, new Set());
        beds.clear();
        for (const { number, height, isBare } of messy) {
          const { x, z, rotationY } = inBedroom(number, BED_SPOT);
          const mess = isBare ? buildBare(height) : buildMess(number, height);
          mess.position.set(x, 0, z);
          mess.rotation.y = rotationY;
          beds.add(mess);
        }
      }

      const owners = messy.map(({ bedroom }) => bedroom.member.username);
      const boardKey = JSON.stringify([
        chores.plates,
        chores.droppings.length,
        owners,
        chores.helpers,
        chores.rubbish?.length,
        chores.doners,
        chores.is_dog_bored,
        chores.has_pins,
        chores.lost
      ]);
      if (boardKey === shownBoard) return;
      shownBoard = boardKey;
      drawBoard(context, chores, owners);
      texture.needsUpdate = true;
    }
  };
}

function drawBoard(context: CanvasRenderingContext2D, chores: Chores, owners: string[]) {
  const { width, height } = context.canvas;
  context.fillStyle = '#26352d';
  context.fillRect(0, 0, width, height);
  const line = (
    text: string,
    x: number,
    y: number,
    font: string,
    color: string,
    maxWidth: number
  ) => {
    context.font = `${font} system-ui, sans-serif`;
    context.fillStyle = color;
    context.fillText(text, x, y, maxWidth);
  };
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  line('🧽 CHORES', width / 2, 62, '800 66px', '#f5f5f0', width - 60);
  const rows: [string, string, number, number][] = [
    ['🍽️', 'Dirty plates', chores.plates, PAY.plate],
    ['🛏️', 'Beds to make', owners.length, PAY.bed],
    ['🐦', 'Pigeon business', chores.droppings.length, PAY.dropping]
  ];
  if (chores.rubbish) {
    rows.push(
      ['🦆', 'Things in the pool', chores.rubbish.length, PAY.rubbish],
      ['🥙', 'Doners to bring', chores.doners ?? 0, PAY.doner],
      ['🐕', 'Walk the dog', chores.is_dog_bored ? 1 : 0, PAY.walk],
      ['🎳', 'Pins to set up', chores.has_pins ? 1 : 0, PAY.pins],
      ['🔎', 'Lost property', chores.lost ? 1 : 0, PAY.lost]
    );
  }
  rows.forEach(([emoji, name, count, pay], i) => {
    const y = 134 + i * 46;
    const isLeft = count > 0;
    context.textAlign = 'left';
    line(emoji, 34, y, '400 32px', '#ffffff', 60);
    line(name, 92, y, '700 34px', isLeft ? '#f5f5f0' : '#7f9186', 330);
    context.textAlign = 'right';
    line(inChips(pay), width - 110, y, '500 26px', '#a9bdb0', 130);
    line(isLeft ? `${count}` : '✓', width - 40, y, '800 38px', isLeft ? '#fbbf24' : '#4ade80', 60);
  });
  context.strokeStyle = '#5c7365';
  context.lineWidth = 3;
  context.setLineDash([12, 10]);
  context.beginPath();
  context.moveTo(34, 494);
  context.lineTo(width - 34, 494);
  context.stroke();
  context.setLineDash([]);
  context.textAlign = 'center';
  line("Today's help", width / 2, 536, '700 40px', '#fde68a', width - 60);
  if (chores.helpers.length === 0) {
    line('Nobody. The butler sighs.', width / 2, 630, '500 34px', '#a9bdb0', width - 60);
  }
  chores.helpers.slice(0, 5).forEach(({ member, chips }, i) => {
    const y = 592 + i * 46;
    context.textAlign = 'left';
    line(member.username, 40, y, '600 36px', '#f5f5f0', 440);
    context.textAlign = 'right';
    line(inChips(chips), width - 40, y, '600 34px', '#fbbf24', 160);
  });
  context.textAlign = 'center';
  line(
    `${CHIPS_PER_DAY} chips a day at most`,
    width / 2,
    height - 34,
    '500 26px',
    '#a9bdb0',
    width - 60
  );
}

/** The first ones lie in the sink, the next ones on top, a bit less straight each time */
function buildDirtyPlate(i: number): THREE.Group {
  const [side, level] = [i % 2 === 0 ? -0.17 : 0.17, Math.floor(i / 2)];
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.1, 0.022, 20),
    new THREE.MeshStandardMaterial({ color: 0xf0ebdd, roughness: 0.4 })
  );
  const sauce = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06 + (i % 3) * 0.014, 0.05, 0.004, 9),
    new THREE.MeshStandardMaterial({ color: [0x9a3412, 0xa16207, 0x991b1b, 0x4d5b1c][i % 4] })
  );
  sauce.position.set(0.02 * ((i % 3) - 1), 0.012, 0.02);
  const group = mergeBoxes([plate, sauce]);
  const [dx, dz] = [0.025 * Math.sin(i * 2.3), 0.025 * Math.cos(i * 3.1)];
  const placed = new THREE.Group();
  placed.add(group);
  placed.position.set(SINK.x + side + dx, 0.975 + level * 0.04, SINK.z + dz);
  placed.rotation.set(0.07 * Math.sin(i * 1.7), i, 0.07 * Math.cos(i * 2.9));
  return placed;
}

function buildDropping(i: number): THREE.Group {
  const blob = (x: number, z: number, radius: number, color: number, y = 0.012) => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 12, 6),
      new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
    );
    mesh.scale.set(1, 0.09, 0.8);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const group = new THREE.Group();
  group.add(
    mergeBoxes([
      blob(0, 0, 0.2, 0xf4f4ee),
      blob(0.03, 0.02, 0.09, 0x59613f, 0.026),
      ...Array.from({ length: 6 }, (_, k) => {
        const [angle, far] = [k * 1.13 + i, 0.24 + 0.05 * ((k * 7 + i) % 4)];
        return blob(far * Math.cos(angle), far * Math.sin(angle), 0.03 + 0.012 * (k % 4), 0xf4f4ee);
      })
    ])
  );
  return group;
}

/** Of the blanket in a heap, and of the sheets in someone's hands */
export const sheetColor = (number: number) =>
  new THREE.Color().setHSL((number * 0.37) % 1, 0.32, 0.55);

/** While its sheets are in the laundry room: the mattress, over the made bed */
const buildBare = (height: number) =>
  mergeBoxes([
    box([1.72, 0.2, 1.72], [0, height + 0.02, 1.36], 0xe8e2d2),
    ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) =>
      box([0.04, 0.012, 1.72], [x, height + 0.125, 1.36], 0x9db4cc)
    )
  ]);

/** On top of a bed whose headboard is at z = 0: a blanket in a heap, and a pillow on the floor */
function buildMess(number: number, height: number): THREE.Group {
  const fabric = new THREE.MeshStandardMaterial({
    color: sheetColor(number),
    roughness: 1,
    side: THREE.DoubleSide
  });
  const blanket = new THREE.PlaneGeometry(1.75, 1.5, 28, 24);
  const at = blanket.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [at.getX(i), at.getY(i)];
    const folds =
      0.09 * Math.sin(u * 7 + v * 4 + number) +
      0.07 * Math.sin(v * 11 - u * 5) +
      0.05 * Math.sin(u * 17 + number);
    // Gathered to one side, where it hangs down
    const x = u * 0.85 + 0.42 + 0.12 * Math.sin(v * 5);
    const over = Math.max(x - 0.86, 0);
    const fall = Math.min(over * 1.7, height - 0.06);
    at.setXYZ(
      i,
      Math.min(x, 0.86) + over * 0.25 + (over > 0 ? Math.abs(folds) * 0.6 : 0),
      height + 0.16 + folds - fall,
      1.25 + v * 0.8 + 0.1 * Math.sin(u * 6)
    );
  }
  blanket.computeVertexNormals();
  const pillow = (x: number, y: number, z: number, turn: number, lean: number) => {
    const mesh = box([0.6, 0.15, 0.38], [x, y, z], 0xffffff);
    mesh.rotation.set(lean, turn, 0);
    return mesh;
  };
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(blanket, fabric),
    mergeBoxes([pillow(1.3, 0.1, 0.75, 0.7, 0), pillow(-0.3, height + 0.2, 0.55, -0.6, 0.35)])
  );
  return group;
}
