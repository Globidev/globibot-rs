// What the secrets of the house look like, see `secrets.ts` for what happens. Everything of one is
// merged, except what moves or changes
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildDoner, mesh } from './accessories';
import { atNight } from './city-life';
import { box, canvasTexture, fitText, LINE_HEIGHT, mergeBoxes, newCanvas } from './furniture';
import type { Spot } from './geometry';
import { CUPBOARD } from './house';
import { cylinder, DARK_WOOD, glow, place, WOOD } from './living-room';
import { madeOf } from './surfaces';

const BRASS = 0xb08d57;
const GOLD = 0xe0ae2f;
const BLACK = 0x18181b;
const STEEL = 0xaeb4bd;
const CREAM = 0xf3ead6;

type Position = [number, number, number];

/** Text or a drawing, lit by itself. `size` is in meters, `pixels` how many for each of them */
function picture(
  [width, height]: [number, number],
  pixels: number,
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void
) {
  const { canvas, context } = newCanvas(Math.round(width * pixels), Math.round(height * pixels));
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  draw(context, canvas.width, canvas.height);
  return glow(new THREE.PlaneGeometry(width, height), { map: canvasTexture(canvas) });
}

/** In the middle, as big as it fits */
function write(
  context: CanvasRenderingContext2D,
  text: string,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
  color: string,
  biggest: number
) {
  const { lines, fontSize } = fitText(context, text, {
    font: 'system-ui, sans-serif',
    maxWidth: width,
    maxHeight: height,
    fontSizes: [biggest, 12]
  });
  context.font = `700 ${fontSize * 0.94}px system-ui, sans-serif`;
  context.fillStyle = color;
  lines.forEach((line, i) =>
    context.fillText(line, x, y + (i - (lines.length - 1) / 2) * fontSize * LINE_HEIGHT, width)
  );
}

const at = (object: THREE.Object3D, position: Position) => {
  object.position.set(...position);
  return object;
};

/** A cabinet like its neighbours, but with something in it. Seen from the wall behind it */
export function buildShrine() {
  const { x, z, width } = CUPBOARD;
  const [PAINT, INSIDE] = [0x5f7f6c, 0x3d5548];
  const [bottom, height, depth] = [1.525, 0.95, 0.34];
  const middle = bottom + height / 2;
  const half = width / 2;
  const candles = [-0.2, 0.2];
  const solid = mergeBoxes([
    box([width, height, 0.02], [0, middle, 0.01], INSIDE),
    ...[bottom + 0.01, bottom + height - 0.01].map((y) =>
      box([width, 0.02, depth], [0, y, depth / 2], INSIDE)
    ),
    ...[-1, 1].map((side) =>
      box([0.02, height, depth], [side * (half - 0.01), middle, depth / 2], INSIDE)
    ),
    // A golden tin on a cushion, on an altar
    box([0.3, 0.1, 0.2], [0, bottom + 0.07, 0.16], CREAM),
    box([0.2, 0.05, 0.15], [0, bottom + 0.145, 0.16], 0x7f1d1d),
    cylinder(0.075, 0.075, 0.05, [0, bottom + 0.195, 0.16], GOLD),
    cylinder(0.065, 0.065, 0.006, [0, bottom + 0.222, 0.16], 0xfff0b0),
    // What goes with it, and shouldn't
    cylinder(0.03, 0.034, 0.16, [0.12, bottom + 0.2, 0.12], 0x5d6b1e),
    cylinder(0.012, 0.018, 0.07, [0.12, bottom + 0.315, 0.12], 0x5d6b1e),
    ...candles.map((side) => cylinder(0.018, 0.02, 0.14, [side, bottom + 0.09, 0.2], 0xf7f1df))
  ]);
  const flames = candles.map((side) =>
    at(glow(new THREE.SphereGeometry(0.013, 8, 6).scale(1, 2, 1), { color: 0xffc45e }), [
      side,
      bottom + 0.185,
      0.2
    ])
  );
  // From its hinge on the left
  const door = mergeBoxes([
    ...madeOf('wood', [
      box([width - 0.03, height - 0.04, 0.02], [half - 0.015, middle, 0.01], PAINT)
    ]),
    box([0.16, 0.02, 0.025], [half, 1.62, 0.03], BRASS)
  ]);
  door.position.set(-half + 0.015, 0, depth);
  return { group: place({ x, y: 0, z, rotationY: 0 }, [solid, door, ...flames]), door };
}

/** Whoever cleans the terrace stopped here a bit longer */
export function buildCleanTile({ x, z }: { x: number; z: number }, size: number) {
  const tile = glow(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), {
    color: 0xffffff,
    transparent: true,
    opacity: 0.07,
    depthWrite: false
  });
  tile.position.set(x, 0.014, z);
  return tile;
}

/** Of gold, with a feather. It comes from the sky */
export function buildCharm() {
  const ring = mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 24), GOLD, [0, 0.27, 0]);
  const feather = mesh(
    new THREE.SphereGeometry(0.05, 10, 8).scale(0.8, 2.2, 0.25),
    0xdfe5ee,
    [0, 0.11, 0]
  );
  return new THREE.Group().add(
    mergeBoxes([ring, feather, box([0.01, 0.2, 0.03], [0, 0.11, 0], GOLD)])
  );
}

/** What the note of the closet wants counted, in the order of its lock */
const COUNTED: [emoji: string, where: string][] = [
  ['🏖️', 'chairs at the pool'],
  ['🛟', 'floating on it'],
  ['🎳', 'lanes, far below']
];

/** Full of laundry, it says. `spot` is the middle of its back */
export function buildCloset(spot: Spot) {
  const [PAINT, INSIDE] = [0xe3dccd, 0x4a3b2c];
  const [width, height, depth] = [1, 2.1, 0.48];
  const half = width / 2;
  const snacks = Array.from({ length: 24 }, (_, i) => {
    const [column, row_] = [i % 8, Math.floor(i / 8)];
    const color = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xf97316][(i * 3) % 5];
    const tall = 0.14 + ((i * 5) % 4) * 0.03;
    return box(
      [0.085, tall, 0.12],
      [-0.4 + column * 0.114, 0.95 + row_ * 0.4 + tall / 2, 0.2],
      color
    );
  });
  const CHOCOLATE = 0x4a2412;
  const inside = mergeBoxes([
    box([width, height, 0.02], [0, height / 2, 0.01], INSIDE),
    ...[0.02, 0.92, 1.32, 1.72, height - 0.02].map((y) =>
      box([width - 0.04, 0.03, depth - 0.02], [0, y, depth / 2], INSIDE)
    ),
    ...[-1, 1].map((side) =>
      box([0.03, height, depth], [side * (half - 0.015), height / 2, depth / 2], PAINT)
    ),
    box([width, 0.03, depth], [0, height, depth / 2], PAINT),
    ...snacks,
    // A chocolate fountain, hidden under a jumper
    cylinder(0.2, 0.17, 0.06, [0, 0.1, 0.25], STEEL),
    cylinder(0.03, 0.03, 0.5, [0, 0.35, 0.25], STEEL),
    ...[0.18, 0.13].map((radius, i) =>
      cylinder(radius * 0.5, radius, 0.06, [0, 0.22 + i * 0.16, 0.25], CHOCOLATE)
    ),
    box([0.3, 0.2, 0.2], [0, 0.62, 0.25], 0x7443b0),
    ...[-1, 1].map((side) => {
      const sleeve = box([0.09, 0.34, 0.1], [side * 0.19, 0.52, 0.25], 0x7443b0);
      sleeve.rotation.z = side * 0.25;
      return sleeve;
    })
  ]);
  const doors = [-1, 1].map((side) => {
    const door = mergeBoxes([
      box([half - 0.01, height - 0.02, 0.025], [(-side * half) / 2, height / 2, 0.012], PAINT),
      box([0.02, 0.2, 0.03], [-side * (half - 0.06), 1.25, 0.035], STEEL)
    ]);
    door.position.set(side * half, 0, depth);
    return door;
  });
  const padlock = mergeBoxes([
    box([0.11, 0.1, 0.035], [0, 1.02, depth + 0.05], GOLD),
    mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 16, Math.PI), STEEL, [0, 1.07, depth + 0.05]),
    ...[-0.03, 0, 0.03].map((x) => box([0.022, 0.04, 0.01], [x, 1.02, depth + 0.07], BLACK))
  ]);
  const note = at(
    picture([0.3, 0.38], 900, (context, w, h) => {
      context.fillStyle = '#fdf6c9';
      context.fillRect(0, 0, w, h);
      write(
        context,
        'Laundry. Only laundry.',
        { x: w / 2, y: 32, width: w, height: 40 },
        '#333',
        26
      );
      COUNTED.forEach(([emoji, where], i) => {
        const y = 100 + i * 88;
        context.font = '58px sans-serif';
        context.fillText(emoji, 62, y);
        context.fillStyle = '#333333';
        context.font = '700 44px system-ui, sans-serif';
        context.fillText('= ?', 150, y - 8);
        context.font = '500 17px system-ui, sans-serif';
        context.fillText(where, 178, y + 28, 170);
      });
    }),
    [-0.25, 1.5, depth + 0.03]
  );
  // On its door
  doors[0].add(note);
  note.position.x += half;
  note.position.z -= depth;
  return { group: place(spot, [inside, ...doors, padlock]), doors, padlock };
}

/** Yellow, forgotten on a table */
export const buildTapeMeasure = () =>
  mergeBoxes([
    box([0.09, 0.08, 0.05], [0, 0.04, 0], 0xf5c518),
    box([0.05, 0.05, 0.052], [0, 0.04, 0], BLACK),
    box([0.05, 0.006, 0.025], [0.065, 0.006, 0], 0xf5c518)
  ]);

/** Of the studio, from the frame above it. `short` is what's missing at the bottom. Its origin is on
 * the floor, for it to end there */
export function buildBlind(width: number, top: number, short: number) {
  const every = 0.09;
  const count = Math.floor((top - short) / every);
  return mergeBoxes([
    box([width, 0.07, 0.07], [0, top - 0.035, 0], CREAM),
    ...Array.from({ length: count }, (_, i) => {
      const slat = box([width - 0.04, 0.075, 0.008], [0, short + (i + 0.5) * every, 0], CREAM);
      slat.rotation.x = 0.5;
      return slat;
    }),
    box([width - 0.02, 0.03, 0.04], [0, short, 0], 0xd9cdb4),
    ...[-0.35, 0.35].map((share) =>
      box([0.012, top - short, 0.012], [share * width, (top + short) / 2, 0], 0xd9cdb4)
    )
  ]);
}
/** Pulled out along the window, `length` high */
export const buildTape = (length: number) =>
  mergeBoxes([
    box([0.03, length, 0.004], [0, length / 2, 0], 0xf5c518),
    ...Array.from({ length: Math.floor(length / 0.1) }, (_, i) =>
      box([i % 10 === 0 ? 0.03 : 0.016, 0.008, 0.006], [0, (i + 1) * 0.1, 0.001], BLACK)
    )
  ]);

/** The third one */
export function buildGoldenDoner() {
  const doner = buildDoner();
  doner.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.material.color.set(GOLD);
    part.material.emissive.set(0xffb020);
    part.material.emissiveIntensity = 0.5;
  });
  doner.scale.setScalar(1.6);
  return doner;
}

const BOARD = { width: 0.95, height: 0.2, y: 1.85 };
/** Finger posts to a garden, all of one floor. The tip of each points to `towards` */
export function buildGardenSigns(
  signs: { x: number; z: number; towards: { x: number; z: number } }[]
): THREE.Object3D[] {
  const { width, height, y } = BOARD;
  const GREEN = 0x1f6b3d;
  const turned = signs.map(({ x, z, towards }) => ({
    x,
    y: 0,
    z,
    // Their +x goes there
    rotationY: Math.atan2(z - towards.z, towards.x - x)
  }));
  const posts = mergeBoxes(
    turned.map((spot) => {
      const tip = mesh(
        new THREE.CylinderGeometry(height * 0.62, height * 0.62, 0.03, 3).rotateX(Math.PI / 2),
        GREEN,
        [width / 2 + 0.02, y, 0]
      );
      tip.rotation.z = Math.PI / 2;
      return place(spot, [
        cylinder(0.022, 0.022, y + 0.16, [0, (y + 0.16) / 2, 0], 0x3f4650),
        cylinder(0.14, 0.16, 0.03, [0, 0.015, 0], 0x3f4650),
        box([width, height, 0.03], [0, y, 0.03], GREEN),
        at(tip, [width / 2 + 0.02, y, 0.03])
      ]);
    })
  );
  const text = picture([width, height], 540, (context, w, h) => {
    context.fillStyle = '#1f6b3d';
    context.fillRect(0, 0, w, h);
    write(
      context,
      'INDOOR GARDEN',
      { x: w / 2, y: h / 2, width: w - 40, height: h },
      '#ffffff',
      60
    );
  });
  // The same picture on both sides of all of them
  const matrix = new THREE.Matrix4();
  const sides = turned.flatMap(({ x, z, rotationY }) =>
    [0, Math.PI].map((turn) => {
      const side = text.geometry.clone();
      side.rotateY(turn);
      side.translate(0, y, turn === 0 ? 0.047 : 0.013);
      return side.applyMatrix4(matrix.makeRotationY(rotationY).setPosition(x, 0, z));
    })
  );
  text.geometry.dispose();
  text.geometry = mergeGeometries(sides);
  for (const side of sides) side.dispose();
  return [posts, text];
}

/** Where they lead. Its wall is behind it, `spot` is on it */
export function buildGardenDoor(spot: Spot) {
  const [width, height] = [1.1, 2.15];
  const solid = mergeBoxes([
    ...[-1, 1].map((side) =>
      box([0.1, height + 0.1, 0.2], [side * (width / 2 + 0.05), height / 2 + 0.05, 0.1], WOOD)
    ),
    box([width + 0.2, 0.12, 0.2], [0, height + 0.06, 0.1], WOOD),
    // Right behind it
    ...Array.from({ length: 13 }, (_, row_) =>
      Array.from({ length: 5 }, (_, i) => {
        const shift = row_ % 2 === 0 ? 0 : 0.05;
        return box(
          [0.19, 0.145, 0.03],
          [-0.44 + i * 0.21 + shift, 0.09 + row_ * 0.163, 0.02],
          [0x8f4a34, 0x9c5540, 0x7f3f2c][(i + row_ * 2) % 3]
        );
      })
    ).flat()
  ]);
  const notice = at(
    picture([0.7, 0.34], 700, (context, w, h) => {
      context.fillStyle = '#f8f5ec';
      context.fillRect(0, 0, w, h);
      const middle = { x: w / 2, width: w - 40 };
      write(context, 'The garden is in Doha.', { ...middle, y: 85, height: 80 }, '#1f6b3d', 44);
      write(context, 'Thank you for walking.', { ...middle, y: 175, height: 50 }, '#6b7280', 26);
    }),
    [0, 1.5, 0.045]
  );
  const above = at(
    picture([1.1, 0.22], 540, (context, w, h) => {
      context.fillStyle = '#1f6b3d';
      context.fillRect(0, 0, w, h);
      write(context, 'INDOOR GARDEN', { x: w / 2, y: h / 2, width: w - 40, height: h }, '#fff', 64);
    }),
    [0, height + 0.3, 0.06]
  );
  const door = mergeBoxes([
    box([width, height, 0.05], [width / 2, height / 2, 0], 0x2f6b45),
    ...[0.55, 1.55].map((y) => box([width - 0.3, 0.75, 0.02], [width / 2, y, 0.03], 0x285c3b)),
    mesh(new THREE.SphereGeometry(0.04, 10, 8), BRASS, [width - 0.1, 1.02, 0.07])
  ]);
  door.position.set(-width / 2, 0, 0.15);
  return { group: place(spot, [solid, notice, above, door]), door };
}

/** Nobody watched it */
export function buildFilm() {
  return mergeBoxes([
    box([0.14, 0.3, 0.028], [0, 0.15, 0], 0x2360bd),
    box([0.12, 0.24, 0.03], [0, 0.135, 0], 0x23262f),
    box([0.09, 0.03, 0.032], [0, 0.2, 0], 0xe5e7eb),
    box([0.05, 0.05, 0.032], [0, 0.11, 0], 0xb91c1c)
  ]);
}
/** On the shelf of the library */
export const buildSoldPlaque = (sold: number) =>
  picture([0.5, 0.13], 700, (context, w, h) => {
    context.fillStyle = '#b08d57';
    context.fillRect(0, 0, w, h);
    write(
      context,
      `Complete collection. Sold: ${sold}`,
      { x: w / 2, y: h / 2, width: w - 20, height: h },
      '#2b1d0c',
      30
    );
  });

/** Brown, seen from the terrace above it. Its front is towards +x */
export function buildTruck() {
  const [BROWN, DARK] = [0x6b4423, 0x3d2614];
  const body = atNight(
    [
      box([6, 2.9, 2.5], [-0.9, 2, 0], BROWN),
      box([1.7, 2.1, 2.4], [3.1, 1.6, 0], 0x8a5a30),
      box([0.1, 0.8, 2.1], [3.96, 2.05, 0], 0x9fc4e8),
      box([7.4, 0.35, 2.2], [0, 0.55, 0], DARK),
      ...[-3, -1.8, 2.9].flatMap((x) =>
        [-1.1, 1.1].map((z) => {
          const wheel = cylinder(0.5, 0.5, 0.35, [x, 0.5, z], 0x111111);
          wheel.rotation.x = Math.PI / 2;
          return wheel;
        })
      ),
      ...[-0.8, 0.8].map((z) => box([0.1, 0.3, 0.4], [-3.95, 1, z], 0xff2a2a))
    ],
    1.5
  );
  const plate = () =>
    picture([5.4, 2.2], 64, (context, w, h) => {
      context.fillStyle = '#ffe14a';
      context.fillRect(0, 0, w, h);
      context.strokeStyle = '#3d2614';
      context.lineWidth = 8;
      context.strokeRect(6, 6, w - 12, h - 12);
      context.font = '900 112px system-ui, sans-serif';
      context.fillStyle = '#3d2614';
      context.fillText('POOP', w / 2, h / 2 + 6, w - 40);
    });
  // For who looks south, from above
  const roof = at(plate(), [-0.9, 3.47, 0]);
  roof.rotation.set(-Math.PI / 2, 0, Math.PI);
  const side = at(plate(), [-0.9, 2.1, -1.27]);
  side.rotation.y = Math.PI;
  const lights = glow(
    mergeGeometries(
      [-0.8, 0.8].map((z) => new THREE.BoxGeometry(0.2, 0.45, 0.5).translate(4, 1, z))
    ),
    { color: 0xfff3c4 }
  );
  return { group: new THREE.Group().add(body, roof, side, lights), lights };
}

/** At the height of ankles. `spot` is on its wall */
export function buildOffice(spot: Spot) {
  const [width, height] = [0.24, 0.38];
  const solid = mergeBoxes([
    ...[-1, 1].map((side) =>
      box([0.03, height + 0.03, 0.05], [side * (width / 2 + 0.015), height / 2, 0.025], GOLD)
    ),
    box([width + 0.06, 0.03, 0.05], [0, height + 0.015, 0.025], GOLD),
    box([width, height, 0.03], [0, height / 2, 0.015], DARK_WOOD),
    ...[0.1, 0.27].map((y) => box([width - 0.08, 0.12, 0.01], [0, y, 0.033], WOOD)),
    // For the answers
    box([0.1, 0.012, 0.012], [0, 0.185, 0.034], GOLD),
    mesh(new THREE.SphereGeometry(0.01, 8, 6), GOLD, [0.09, 0.2, 0.04]),
    box([0.2, 0.012, 0.1], [0, 0.006, 0.09], 0x7f1d1d)
  ]);
  const name = at(
    picture([0.3, 0.09], 1100, (context, w, h) => {
      context.fillStyle = '#b08d57';
      context.fillRect(0, 0, w, h);
      write(
        context,
        'Complaints about being wrong',
        { x: w / 2, y: h / 2, width: w - 16, height: h - 8 },
        '#2b1d0c',
        34
      );
    }),
    [0, height + 0.1, 0.012]
  );
  const slip = glow(new THREE.PlaneGeometry(0.09, 0.05).rotateX(-Math.PI / 2 + 0.1), {
    color: 0xf8f5ec,
    side: THREE.DoubleSide
  });
  slip.position.set(0.02, 0.02, 0.2);
  slip.rotation.y = 0.3;
  return { group: place(spot, [solid, name, slip]), slip };
}

/** Who has them all. `spot` is its middle */
export function buildPlaque(names: string[], spot: Spot) {
  const [width, height] = [0.9, 0.7];
  const text = at(
    picture([width - 0.08, height - 0.08], 700, (context, w, h) => {
      context.fillStyle = '#c39a55';
      context.fillRect(0, 0, w, h);
      const middle = { x: w / 2, width: w - 50 };
      write(context, 'They know', { ...middle, y: 60, height: 80 }, '#2b1d0c', 60);
      const listed = names.join(' · ');
      write(context, listed, { ...middle, y: h / 2 + 45, height: h - 150 }, '#2b1d0c', 44);
    }),
    [0, 0, 0.032]
  );
  return place(spot, [mergeBoxes([box([width, height, 0.03], [0, 0, 0.015], DARK_WOOD)]), text]);
}
