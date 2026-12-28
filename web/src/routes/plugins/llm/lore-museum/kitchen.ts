// What's in the kitchen of the house, between the bossman's shop and the studio. Its walls are in
// `house-shell.ts`
import * as THREE from 'three';
import { mesh } from './accessories';
import {
  box,
  buildNamePlate,
  canvasTexture,
  fitText,
  flatGeometry,
  LINE_HEIGHT,
  mergeBoxes,
  newCanvas,
  repeated,
  setTarget
} from './furniture';
import { dishOfTheDay, fridgePosts, NO_RECIPE, ON_FRIDGE, type FoodPost } from './food';
import { fitIn, pictureUrl } from './starboard';
import {
  AIR_FRYER_SPOT,
  COOKBOOK,
  CUPBOARD,
  ISLAND,
  ISLAND_STOOLS,
  KITCHEN,
  KITCHEN_DOOR,
  PANTRY,
  WORKTOPS
} from './house';
import { buildPendant } from './house-shell';
import {
  buildNeon,
  buildPlant,
  buildPoster,
  cylinder,
  DARK_WOOD,
  glow,
  place,
  WOOD
} from './living-room';
import { stool } from './pub';
import { madeOf, setSurface, surfaceMaterial } from './surfaces';

const PAINT = 0x5f7f6c;
const DARK_PAINT = 0x3d5548;
const BRASS = 0xb08d57;
const MARBLE = 0xd8d0c2;
const STEEL = 0xaeb4bd;
const BLACK = 0x18181b;
const CREAM = 0xf3ead6;
/** Of what stands on the worktops */
const TOP = 0.95;
const EAST_WALL = { x: KITCHEN.right, y: 0, z: 0, rotationY: -Math.PI / 2 };
/** The middle of its door, from the wall */
const FRIDGE = { x: WORKTOPS.south - 0.5, y: 1.47, z: 0.725 };
/** Of the magnets, from there */
const MAGNETS = Array.from({ length: ON_FRIDGE }, (_, i) => ({
  x: [-0.13, 0.25][i % 2],
  y: 0.52 - Math.floor(i / 2) * 0.4 - (i % 2) * 0.05
}));
const PHOTO = { width: 0.32, height: 0.3 };
/** The dish of the day, between the posters */
const DISH = { x: 29.3, y: 2.15, width: 2.8, height: 1.9 };
// It isn't a screen
const PRINTED = 0xd0d0d0;
const DAY_MS = 24 * 3600 * 1000;
const PENDANTS = [-1.1, 1.1].map((x) => ISLAND.x + x);

export function createKitchen(): THREE.Group {
  const group = new THREE.Group();
  group.add(
    buildTiles(),
    mergeBoxes([
      place({ x: 0, y: 0, z: KITCHEN.north, rotationY: 0 }, buildNorth()),
      // Along it, x is the z of the house
      place(EAST_WALL, buildEast()),
      place({ x: PANTRY.left, y: 0, z: 0, rotationY: Math.PI / 2 }, buildPantry()),
      place({ x: ISLAND.x, y: 0, z: ISLAND.z, rotationY: 0 }, buildIsland()),
      ...ISLAND_STOOLS.flatMap(({ x, z }) => stool(x, z, 0.62)),
      ...PENDANTS.flatMap((x) => buildPendant(x, ISLAND.z)),
      place({ x: 24.8, y: 0, z: KITCHEN.north + 0.7, rotationY: 1 }, buildPlant()),
      place(AIR_FRYER_SPOT, buildAirFryer())
    ]),
    ...PENDANTS.map((x) => {
      const bulb = glow(new THREE.SphereGeometry(0.07, 10, 8), { color: 0xffe2b0 });
      bulb.position.set(x, 2.29, ISLAND.z);
      return bulb;
    }),
    // Towards the house, above the door
    place(
      {
        x: KITCHEN.left - 0.04,
        y: 4.1,
        z: (KITCHEN_DOOR.north + KITCHEN_DOOR.south) / 2,
        rotationY: -Math.PI / 2
      },
      [buildNeon('KITCHEN', 3.6, '#4ade80', '#eafff1')]
    ),
    place({ ...AIR_FRYER_SPOT, x: AIR_FRYER_SPOT.x - 0.05, y: 2.75 }, [
      buildNeon("DORY'S AIR FRYER", 3.6, '#f59e0b', '#fff4d6')
    ]),
    place(AIR_FRYER_SPOT, [buildFryerDisplay()]),
    ...[
      { emoji: '🍟', title: 'FRY ANOTHER DAY', tagline: '200 degrees. 12 minutes. No oil.' },
      { emoji: '🍝', title: 'THE GOOD, THE BAD AND THE PASTA', tagline: 'Al dente or alive' }
    ].map((poster, i) =>
      place(
        { x: DISH.x + (i === 0 ? -2.8 : 2.8), y: 1.9, z: KITCHEN.south - 0.03, rotationY: Math.PI },
        [
          ...buildPoster({
            ...poster,
            colors: i === 0 ? ['#7c2d12', '#fbbf24'] : ['#14321f', '#dc2626']
          })
        ]
      )
    )
  );
  return group;
}

/** What changes with what people post. On the fridge, and on the south wall */
export function buildFood(
  posts: FoodPost[],
  loadTexture: (url: string) => THREE.Texture
): THREE.Group {
  const group = new THREE.Group();
  const photo = (post: FoodPost, width: number, height: number, isSmall: boolean) => {
    const size = fitIn(post.image, width, height);
    const picture = glow(new THREE.PlaneGeometry(size.width, size.height), {
      map: loadTexture(pictureUrl(post, isSmall, 'food')),
      color: PRINTED
    });
    return { picture, ...size };
  };
  const onFridge = fridgePosts(posts).map((post, i) => {
    const { picture, width, height } = photo(post, PHOTO.width, PHOTO.height, true);
    picture.position.z = 0.005;
    const paper = box([width + 0.03, height + 0.03, 0.004], [0, 0, 0.002], CREAM);
    const { x, y } = MAGNETS[i];
    // Hangs from its magnet
    const spot = {
      x: FRIDGE.x + x,
      y: FRIDGE.y + y - height / 2 + 0.02,
      z: FRIDGE.z,
      rotationY: 0
    };
    const result = place(spot, [paper, picture]);
    result.rotation.z = 0.07 * Math.sin(i * 2.6 + 1);
    setTarget(result, { type: 'starred', board: 'food', id: post.id });
    return result;
  });
  group.add(place(EAST_WALL, onFridge));

  const dish = dishOfTheDay(posts, Math.floor(Date.now() / DAY_MS));
  if (dish) {
    const { picture, width, height } = photo(dish, DISH.width, DISH.height, false);
    picture.position.z = 0.062;
    const plate = buildNamePlate(1.5, 'Dish of the day', `By ${dish.author}`);
    plate.position.set(0, -height / 2 - 0.4, 0.02);
    const framed = place({ x: DISH.x, y: DISH.y, z: KITCHEN.south, rotationY: Math.PI }, [
      box([width + 0.14, height + 0.14, 0.06], [0, 0, 0.03], BRASS),
      picture,
      plate
    ]);
    setTarget(framed, { type: 'starred', board: 'food', id: dish.id });
    group.add(framed);
  }
  return group;
}

const PAGE = { width: 0.29, height: 0.36 };
const BOOK_SCALE = 1.45;

/** On the island, open at a page: its picture, and what was written with it. Else at its cover */
export function buildCookbook(
  post: FoodPost | null,
  loadTexture: (url: string) => THREE.Texture
): THREE.Group {
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(PAGE.width, PAGE.height),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(post ? drawRecipe(post) : drawCover()),
      roughness: 0.9
    })
  );
  const pages: THREE.Mesh[] = [text];
  text.position.x = 0.155;
  if (post) {
    const { width, height } = fitIn(post.image, PAGE.width - 0.02, PAGE.height - 0.02);
    const picture = glow(new THREE.PlaneGeometry(width, height), {
      map: loadTexture(pictureUrl(post, false, 'food')),
      color: PRINTED
    });
    picture.position.x = -0.155;
    pages.push(picture);
  }
  for (const page of pages) {
    page.rotation.x = -Math.PI / 2;
    page.position.y = 0.046;
  }
  const lines = Array.from({ length: post ? 0 : 9 }, (_, i) =>
    box([i % 4 === 3 ? 0.14 : 0.22, 0.002, 0.008], [-0.155, 0.046, -0.13 + i * 0.032], 0x8a7a63)
  );
  const book = place({ x: COOKBOOK.x, y: TOP, z: COOKBOOK.z, rotationY: Math.PI }, [
    mergeBoxes([
      box([0.66, 0.014, 0.42], [0, 0.007, 0], 0x7f1d1d),
      ...[-1, 1].map((side) => box([0.305, 0.03, 0.38], [side * 0.156, 0.03, 0], CREAM)),
      ...lines
    ]),
    ...pages
  ]);
  // For its page to be read from above
  book.scale.setScalar(BOOK_SCALE);
  setTarget(book, { type: 'cookbook' });
  return book;
}

function newPage() {
  const { canvas, context } = newCanvas(512, 640);
  context.fillStyle = '#f3ead7';
  context.fillRect(0, 0, 512, 640);
  context.fillStyle = '#7f1d1d';
  context.textAlign = 'center';
  return { canvas, context };
}

function drawCover(): HTMLCanvasElement {
  const { canvas, context } = newPage();
  context.font = '700 64px Georgia, serif';
  ['The', 'Movie Night', 'Cookbook'].forEach((line, i) =>
    context.fillText(line, 256, 130 + i * 78)
  );
  context.font = '170px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  context.fillText('🍲', 256, 530);
  return canvas;
}

function drawRecipe({ author, text }: FoodPost): HTMLCanvasElement {
  const { canvas, context } = newPage();
  context.textBaseline = 'top';
  context.font = '700 54px Georgia, serif';
  context.fillText(author, 256, 36, 452);
  context.fillRect(30, 108, 452, 3);
  context.fillStyle = '#2b2118';
  context.textAlign = 'left';
  const { lines, fontSize } = fitText(context, text || NO_RECIPE, {
    font: 'Georgia, serif',
    maxWidth: 452,
    maxHeight: 480,
    fontSizes: [48, 24]
  });
  lines.forEach((line, i) => context.fillText(line, 30, 134 + i * fontSize * LINE_HEIGHT));
  return canvas;
}

function buildTiles(): THREE.Mesh {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = '#c9c0b0';
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = '#56665d';
  context.fillRect(0, 0, 128, 128);
  context.fillRect(128, 128, 128, 128);
  context.fillStyle = '#8d877b';
  for (const at of [0, 128]) {
    context.fillRect(at, 0, 2, 256);
    context.fillRect(0, at, 256, 2);
  }
  const floor = new THREE.Mesh(
    setSurface(flatGeometry([KITCHEN], 1.2), 'stone'),
    surfaceMaterial({ map: repeated(canvas), roughness: 0.4 })
  );
  floor.userData.isFloor = true;
  return floor;
}

/** Doors as wide as they fit, `front` being how far they are from the wall */
function doors(from: number, to: number, y: number, height: number, front: number, knobY: number) {
  const count = Math.max(1, Math.round((to - from) / 0.6));
  const width = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const x = from + (i + 0.5) * width;
    return [
      ...madeOf('wood', [box([width - 0.03, height, 0.02], [x, y, front + 0.01], PAINT)]),
      box([0.16, 0.02, 0.025], [x, knobY, front + 0.03], BRASS)
    ];
  }).flat();
}

/** Along a wall, from one x to another, with a worktop */
function cabinets(from: number, to: number): THREE.Object3D[] {
  const [width, x] = [to - from, (from + to) / 2];
  return [
    box([width, 0.1, 0.52], [x, 0.05, 0.27], BLACK),
    box([width, 0.8, 0.6], [x, 0.5, 0.3], DARK_PAINT),
    box([width, 0.05, WORKTOPS.depth], [x, TOP - 0.025, WORKTOPS.depth / 2], MARBLE),
    ...doors(from, to, 0.5, 0.76, 0.6, 0.8)
  ];
}

function wallCabinets(from: number, to: number): THREE.Object3D[] {
  return [
    box([to - from, 0.95, 0.34], [(from + to) / 2, 2, 0.17], DARK_PAINT),
    ...doors(from, to, 2, 0.91, 0.34, 1.62)
  ];
}

const splash = (from: number, to: number) =>
  madeOf('tiles', [box([to - from, 0.55, 0.02], [(from + to) / 2, TOP + 0.275, 0.01], CREAM)]);

/** The sink, below the window */
function buildNorth(): THREE.Object3D[] {
  const { left, right } = { left: WORKTOPS.west, right: KITCHEN.right };
  const sink = ISLAND.x;
  const plates = Array.from({ length: 5 }, (_, i) => {
    const plate = cylinder(0.12, 0.12, 0.012, [sink + 0.85 + i * 0.06, TOP + 0.14, 0.32], CREAM);
    plate.rotation.z = Math.PI / 2 - 0.15;
    return plate;
  });
  const spout = cylinder(0.014, 0.014, 0.24, [sink, TOP + 0.34, 0.22], STEEL);
  spout.rotation.x = Math.PI / 2;
  return [
    ...cabinets(left, right),
    ...splash(left, right),
    ...wallCabinets(left, CUPBOARD.x - CUPBOARD.width / 2),
    ...wallCabinets(31.6, right),
    // The sink
    box([0.86, 0.012, 0.46], [sink, TOP + 0.002, 0.36], STEEL),
    box([0.78, 0.012, 0.38], [sink, TOP + 0.006, 0.36], 0x4b5563),
    cylinder(0.018, 0.018, 0.34, [sink, TOP + 0.17, 0.1], STEEL),
    spout,
    cylinder(0.014, 0.014, 0.08, [sink, TOP + 0.3, 0.33], STEEL),
    cylinder(0.035, 0.035, 0.17, [sink - 0.6, TOP + 0.085, 0.2], 0x22c55e),
    box([0.5, 0.03, 0.36], [sink + 0.96, TOP + 0.015, 0.32], STEEL),
    ...plates,
    // The dishwasher
    box([0.6, 0.78, 0.03], [31.4, 0.5, 0.63], STEEL),
    box([0.44, 0.03, 0.04], [31.4, 0.8, 0.66], BLACK),
    // A kettle, a toaster and knives
    cylinder(0.08, 0.1, 0.22, [27, TOP + 0.11, 0.3], 0xb91c1c),
    mesh(new THREE.SphereGeometry(0.03, 8, 6), BLACK, [27, TOP + 0.24, 0.3]),
    box([0.03, 0.16, 0.03], [27.14, TOP + 0.13, 0.3], BLACK),
    box([0.34, 0.2, 0.2], [27.7, TOP + 0.1, 0.3], STEEL),
    ...[-0.04, 0.04].map((z) => box([0.24, 0.07, 0.03], [27.7, TOP + 0.21, 0.3 + z], 0xc98a45)),
    box([0.16, 0.24, 0.14], [32.6, TOP + 0.12, 0.25], WOOD),
    ...[-0.05, 0, 0.05].map((x) => box([0.02, 0.1, 0.03], [32.6 + x, TOP + 0.29, 0.25], BLACK)),
    // Herbs on the sill
    ...[-1, -0.7, 0.8].flatMap((x, i) => [
      cylinder(0.07, 0.05, 0.12, [sink + x, 1.6, 0], 0xc2673f),
      mesh(new THREE.SphereGeometry(0.11, 7, 5), [0x3f7d4a, 0x6aa83c, 0x2f6b45][i], [
        sink + x,
        1.73,
        0
      ])
    ])
  ];
}

/** The stove with its hood, the microwave, the coffee machine and the fridge, from north to south */
function buildEast(): THREE.Object3D[] {
  const { south } = WORKTOPS;
  const from = KITCHEN.north + WORKTOPS.depth;
  const fridge = { x: FRIDGE.x, left: south - 1 };
  const stove = -10.2;
  const magnets = MAGNETS.map(({ x, y }, i) =>
    box(
      [0.05, 0.05, 0.014],
      [fridge.x + x, FRIDGE.y + y, FRIDGE.z + 0.012],
      [0xdc2626, 0xfacc15, 0x2563eb, 0x16a34a, 0xf472b6, 0xea580c][i]
    )
  );
  return [
    ...cabinets(from, fridge.left),
    ...splash(KITCHEN.north, fridge.left),
    // Up to the ones of the north wall
    ...wallCabinets(KITCHEN.north + 0.34, stove - 0.6),
    ...wallCabinets(stove + 0.6, fridge.left),
    // The stove
    box([0.9, 0.82, 0.04], [stove, 0.5, 0.63], STEEL),
    box([0.7, 0.42, 0.02], [stove, 0.42, 0.655], BLACK),
    box([0.7, 0.03, 0.04], [stove, 0.7, 0.68], BRASS),
    ...[-0.3, -0.15, 0, 0.15, 0.3].map((x) => {
      const knob = cylinder(0.025, 0.025, 0.03, [stove + x, 0.82, 0.665], BLACK);
      knob.rotation.x = Math.PI / 2;
      return knob;
    }),
    box([0.86, 0.012, 0.54], [stove, TOP + 0.004, 0.34], BLACK),
    ...[-0.21, 0.21].flatMap((x) =>
      [0.2, 0.47].map((z) => cylinder(0.1, 0.1, 0.012, [stove + x, TOP + 0.014, z], 0x7f1d1d))
    ),
    cylinder(0.13, 0.13, 0.16, [stove - 0.21, TOP + 0.1, 0.2], STEEL),
    cylinder(0.135, 0.135, 0.015, [stove - 0.21, TOP + 0.19, 0.2], STEEL),
    cylinder(0.13, 0.11, 0.05, [stove + 0.21, TOP + 0.045, 0.47], BLACK),
    box([0.03, 0.02, 0.22], [stove + 0.21, TOP + 0.06, 0.7], BLACK),
    // Its hood
    box([1, 0.1, 0.55], [stove, 1.85, 0.28], STEEL),
    box([0.36, 3.3, 0.3], [stove, 3.55, 0.16], STEEL),
    // The microwave
    box([0.52, 0.3, 0.38], [-12.6, TOP + 0.15, 0.25], BLACK),
    box([0.34, 0.22, 0.01], [-12.67, TOP + 0.15, 0.445], 0x374151),
    // The coffee machine
    box([0.3, 0.38, 0.14], [-8.2, TOP + 0.19, 0.14], 0xb91c1c),
    box([0.3, 0.1, 0.36], [-8.2, TOP + 0.35, 0.25], 0xb91c1c),
    box([0.3, 0.04, 0.36], [-8.2, TOP + 0.02, 0.25], BLACK),
    cylinder(0.04, 0.032, 0.08, [-8.2, TOP + 0.08, 0.32], CREAM),
    // The fridge
    box([0.96, 2.15, 0.68], [fridge.x, 1.075, 0.34], STEEL),
    ...[
      [0.42, 0.74],
      [1.47, 1.28]
    ].map(([y, height]) => box([0.92, height, 0.05], [fridge.x, y, 0.7], 0xd7dbe0)),
    box([0.03, 0.4, 0.04], [fridge.x - 0.38, 1.2, 0.75], BLACK),
    box([0.03, 0.3, 0.04], [fridge.x - 0.38, 0.55, 0.75], BLACK),
    ...magnets
  ];
}

function buildIsland(): THREE.Object3D[] {
  const { width, depth } = ISLAND;
  const north = place({ x: 0, y: 0, z: -0.1, rotationY: Math.PI }, [
    ...doors(-width / 2 + 0.15, width / 2 - 0.15, 0.5, 0.76, 0.5, 0.8)
  ]);
  return [
    box([width - 0.4, 0.1, 0.7], [0, 0.05, -0.1], BLACK),
    // People have their knees below the rest of the top
    box([width - 0.3, 0.8, 1], [0, 0.5, -0.1], DARK_PAINT),
    box([width, 0.06, depth], [0, TOP - 0.03, 0], MARBLE),
    north,
    // Fruit
    cylinder(0.2, 0.1, 0.1, [0, TOP + 0.05, 0], WOOD),
    ...[0xdc2626, 0xf97316, 0x84cc16, 0xdc2626, 0xfacc15].map((color, i) =>
      mesh(new THREE.SphereGeometry(0.06, 10, 8), color, [
        i === 4 ? 0 : 0.09 * Math.cos((i * Math.PI) / 2),
        TOP + (i === 4 ? 0.19 : 0.12),
        i === 4 ? 0 : 0.09 * Math.sin((i * Math.PI) / 2)
      ])
    ),
    // Bread, half cut
    box([0.6, 0.03, 0.36], [-1.3, TOP + 0.015, -0.1], 0x8a5f3c),
    box([0.28, 0.12, 0.14], [-1.4, TOP + 0.09, -0.1], 0xb9772f),
    ...[0, 1, 2].map((i) =>
      box([0.02, 0.11, 0.13], [-1.2 + i * 0.05, TOP + 0.085, -0.1], 0xeac58c)
    ),
    // Plates and cups in front of the stools
    ...[-1.5, 0.5, 1.5].flatMap((x) => [
      cylinder(0.13, 0.09, 0.015, [x, TOP + 0.008, 0.47], CREAM),
      cylinder(0.035, 0.03, 0.09, [x + 0.24, TOP + 0.045, 0.4], 0x0e7490)
    ])
  ];
}

/** Everything that keeps for longer than the leftovers. Along it, x goes north */
function buildPantry(): THREE.Object3D[] {
  const [from, to] = [-PANTRY.south, -PANTRY.north];
  const [width, middle, depth] = [to - from, (from + to) / 2, PANTRY.depth];
  const COLORS = [0xb45309, 0xd6b98c, 0x7f1d1d, 0x3f7d4a, 0xf5e6c8, 0x5b3420, 0xfacc15];
  const SHELVES = [0.12, 0.62, 1.12, 1.62, 2.12];
  return [
    box([width, 2.6, 0.03], [middle, 1.3, 0.015], DARK_WOOD),
    ...[0, 1, 2, 3, 4].map((i) =>
      box([0.06, 2.6, depth], [from + (i * width) / 4, 1.3, depth / 2], DARK_WOOD)
    ),
    ...[...SHELVES, 2.58].map((y) => box([width, 0.04, depth], [middle, y, depth / 2], WOOD)),
    ...SHELVES.flatMap((y, row) =>
      Array.from({ length: 20 }, (_, i) => {
        const x = from + 0.25 + i * ((width - 0.5) / 19);
        const color = COLORS[(i * 3 + row * 2) % COLORS.length];
        // Looks random: jars, tins and boxes of different heights
        const height = 0.16 + ((i * 7 + row * 5) % 5) * 0.045;
        const z = depth / 2 + 0.05 * ((i + row) % 3) - 0.03;
        const at = y + 0.02 + height / 2;
        return (i + row) % 3 === 0
          ? [box([0.2, height, 0.14], [x, at, z], color)]
          : [
              cylinder(0.08, 0.08, height, [x, at, z], color),
              cylinder(0.084, 0.084, 0.025, [x, at + height / 2, z], BRASS)
            ];
      }).flat()
    )
  ];
}

const FRYER = { z: 0.32, radius: 0.26, height: 0.5 };

/** On furniture of its own */
function buildAirFryer(): THREE.Object3D[] {
  const { z, radius, height } = FRYER;
  const fries = Array.from({ length: 14 }, (_, i) => {
    const fry = box(
      [0.025, 0.17, 0.025],
      [
        0.55 + 0.055 * Math.cos(i * 2.4),
        TOP + 0.15 + 0.02 * (i % 3),
        z + 0.055 * Math.sin(i * 2.4)
      ],
      [0xf5c542, 0xe9ad2e][i % 2]
    );
    fry.rotation.set(0.25 * Math.sin(i * 2.4), i, -0.25 * Math.cos(i * 2.4));
    return fry;
  });
  return [
    ...cabinets(-0.8, 0.8),
    ...splash(-0.8, 0.8),
    cylinder(radius * 0.92, radius, height, [0, TOP + height / 2, z], BLACK),
    cylinder(radius * 0.6, radius * 0.92, 0.07, [0, TOP + height + 0.035, z], BLACK),
    cylinder(radius * 0.99, radius * 1.01, 0.02, [0, TOP + 0.3, z], BRASS),
    // The drawer
    box([0.36, 0.22, 0.1], [0, TOP + 0.16, z + radius - 0.03], 0x27272a),
    box([0.07, 0.05, 0.13], [0, TOP + 0.18, z + radius + 0.07], STEEL),
    // What came out of it
    cylinder(0.1, 0.07, 0.13, [0.55, TOP + 0.065, z], 0xdc2626),
    ...fries,
    cylinder(0.05, 0.05, 0.04, [0.36, TOP + 0.02, z + 0.16], CREAM),
    cylinder(0.042, 0.042, 0.005, [0.36, TOP + 0.042, z + 0.16], 0xb91c1c)
  ];
}

function buildFryerDisplay(): THREE.Mesh {
  const { canvas, context } = newCanvas(256, 96);
  context.fillStyle = '#0a0a0a';
  context.fillRect(0, 0, 256, 96);
  context.fillStyle = '#fbbf24';
  context.font = '700 58px ui-monospace, monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('200°C', 128, 50);
  const display = glow(new THREE.PlaneGeometry(0.24, 0.09), { map: canvasTexture(canvas) });
  display.position.set(0, TOP + 0.395, FRYER.z + FRYER.radius + 0.002);
  return display;
}
