// The floor of the bedrooms, as decorated by their owners. See `bedrooms.ts` for where they are
import * as THREE from 'three';
import { madeOf, setSurface, surfaceMaterial, turnSurface, type Surface } from './surfaces';
import {
  BED_SPOT,
  BEDROOM,
  BEDROOM_TV,
  BEDROOM_DOOR,
  BEDROOM_WALL,
  bedroomCount,
  bedroomRect,
  choiceOf,
  corridorOf,
  DOOR_EVERY,
  doorOf,
  inBedroom,
  isFromStarboard,
  LANDING,
  optionOf,
  POSTER_KEYS,
  STATUE_SPOT,
  THING_SPOTS,
  tvSpot,
  type Bedroom,
  type Bedrooms,
  type ChoiceKey
} from './bedrooms';
import { buildBed, buildRug, buildThing } from './bedroom-furniture';
import type { Rect } from './city';
import { buildShelf, type ClawPlayers, type Plushie } from './claw';
import {
  box,
  buildNamePlate,
  buildVoxelEmoji,
  DETAILS_LAYER,
  disposeGroup,
  flatGeometry,
  mergeBoxes,
  newCanvas,
  repeated,
  setLayer,
  setTarget
} from './furniture';
import { buildStarred } from './gallery';
import { buildFloor } from './house-shell';
import { buildNeon, buildPlant, buildPoster, buildPouf, glow, place, POSTERS } from './living-room';
import { DEFAULT_AVATAR } from './preview';
import type { StarboardPost } from './starboard';

const { width: WIDTH, depth: DEPTH, height: HEIGHT } = BEDROOM;
const BACK = -BEDROOM_WALL - DEPTH;
const WINDOW = { width: 3.2, bottom: 0.7, top: 2.75 };

const CORRIDOR_WALL = 0x2c3a45;
const WOOD = 0x6e4a2e;
const DARK_WOOD = 0x3a2519;
const FRAME = 0x17181c;
const FREE = { walls: 0x9a978f, light: 0xffd9ae };
const CARDBOARD = 0xb08a5a;

// Rooms further than this are only seen as a slit
const SEEN_DISTANCE = 26;
const WHITE = new THREE.Color(0xffffff);
const STATUE_TURN_SECONDS = 16;

type Room = {
  json: string;
  group: THREE.Group;
  statue: THREE.Object3D | null;
};

/** `skyline` is the one around the house: it's the same city */
export function createUpstairs(
  skyline: THREE.Object3D,
  loadTexture: (url: string) => THREE.Texture
) {
  const group = new THREE.Group();
  const city = skyline.clone();
  city.traverse((part) => (part.raycast = () => {}));
  // One floor up
  city.position.y = -4;
  group.add(city);

  let bedrooms: Bedrooms = {};
  let count = 0;
  let corridor = new THREE.Group();
  const rooms = new Map<number, Room>();
  let posts = new Map<string, StarboardPost>();
  let clawPlayers: ClawPlayers = {};
  // Avatars and pictures: they'd flicker with every change of a room otherwise
  const kept = new Set<THREE.Texture>();
  const keepTexture = (url: string) => {
    const texture = loadTexture(url);
    kept.add(texture);
    return texture;
  };

  function remove(old: THREE.Group) {
    group.remove(old);
    disposeGroup(old, kept);
  }

  const lightOf = (number: number) => {
    const bedroom = bedrooms[number];
    return bedroom ? colorOf(bedroom, 'light') : FREE.light;
  };

  return {
    group,
    get count() {
      return count;
    },
    /** What can hang in the rooms */
    setPosts(newPosts: StarboardPost[]) {
      posts = new Map(newPosts.map((post) => [post.id, post]));
    },
    /** Won at the claw machine */
    setPlushies: (players: ClawPlayers) => void (clawPlayers = players),
    show(newBedrooms: Bedrooms) {
      bedrooms = newBedrooms;
      const newCount = bedroomCount(bedrooms);
      if (newCount === count) return;
      count = newCount;
      remove(corridor);
      corridor = buildCorridor(count);
      group.add(corridor);
      city.position.z = (LANDING.north + corridorOf(count).south) / 2;
      for (const [number, room] of rooms) {
        if (number < count) continue;
        remove(room.group);
        rooms.delete(number);
      }
    },
    /** Builds what's new around `eye`, one room at a time, and shows only what can be seen */
    update(seconds: number, eye: THREE.Vector3) {
      let isBuilding = false;
      for (let number = 0; number < count; number++) {
        const isSeen = Math.abs(doorOf(number).z - eye.z) < SEEN_DISTANCE;
        const old = rooms.get(number);
        if (old) old.group.visible = isSeen;
        if (!isSeen || isBuilding) continue;
        const bedroom = bedrooms[number];
        // The ones that aren't on the starboard anymore are gone from here too
        const pictures = (bedroom?.pictures ?? []).map((id) => (id && posts.get(id)) || null);
        const plushies = clawPlayers[bedroom?.member.user_id ?? '']?.plushies ?? [];
        const json = JSON.stringify([bedroom ?? null, pictures, plushies]);
        if (old?.json === json) {
          if (old.statue) {
            old.statue.rotation.y = (seconds / STATUE_TURN_SECONDS) * 2 * Math.PI;
          }
          continue;
        }
        isBuilding = true;
        if (old) remove(old.group);
        const room = buildRoom(number, bedroom, pictures, plushies, keepTexture);
        rooms.set(number, { json, ...room });
        group.add(room.group);
      }
    },
    /** Moves the lamps of the house up here: to the closest rooms, and above whoever is there */
    light(lamps: THREE.PointLight[], eye: THREE.Vector3) {
      const { south } = corridorOf(count);
      const halls = [LANDING.north + 4.5];
      for (let z = LANDING.south + DOOR_EVERY; z < south; z += DOOR_EVERY * 2) halls.push(z);
      const spots = [
        ...closest(
          halls.map((z) => ({ x: 0, y: 2.8, z, color: 0xffb878, intensity: 34, reach: 12 })),
          eye,
          2
        ),
        ...closest(
          Array.from({ length: count }, (_, number) => {
            const { x, z } = inBedroom(number, { x: 0, y: 0, z: -DEPTH / 2, rotationY: 0 });
            const intensity = bedrooms[number] ? 24 : 10;
            return { x, y: 2.6, z, color: lightOf(number), intensity, reach: 7.5 };
          }),
          eye,
          lamps.length - 2
        )
      ];
      lamps.forEach((lamp, i) => {
        const spot = spots[i];
        lamp.intensity = spot?.intensity ?? 0;
        if (!spot) return;
        lamp.position.set(spot.x, spot.y, spot.z);
        // Other colors stay a bit visible in it
        lamp.color.set(spot.color).lerp(WHITE, 0.25);
        lamp.distance = spot.reach;
      });
    },
    dispose() {
      disposeGroup(group, kept);
    }
  };
}

const closest = <T extends { x: number; z: number }>(spots: T[], eye: THREE.Vector3, n: number) =>
  spots
    .map((spot) => ({ spot, distance: Math.hypot(spot.x - eye.x, spot.z - eye.z) }))
    .toSorted((a, b) => a.distance - b.distance)
    .slice(0, n)
    .map(({ spot }) => spot);

const colorOf = (bedroom: Bedroom, key: 'walls' | 'light' | 'fabric') =>
  optionOf(bedroom, key).color ?? 0xffffff;

function buildCorridor(count: number): THREE.Group {
  const { left, right, north, south } = corridorOf(count);
  const half = HEIGHT / 2;
  const depth = south - north;
  const { width: doorWidth, height: doorHeight } = BEDROOM_DOOR;
  const pier = (DOOR_EVERY - doorWidth) / 2;
  const landingWidth = LANDING.right - LANDING.left;
  const landingDepth = LANDING.south - LANDING.north;
  const landingZ = (LANDING.north + LANDING.south) / 2;
  const stub = LANDING.right - right;

  const doors = Array.from({ length: count }, (_, number) =>
    place(doorOf(number), [
      ...[-1, 1].flatMap((side) => [
        box([pier, HEIGHT, 0.1], [side * (doorWidth / 2 + pier / 2), half, -0.05], CORRIDOR_WALL),
        box([pier, 0.14, 0.04], [side * (doorWidth / 2 + pier / 2), 0.07, 0.02], DARK_WOOD),
        box([0.1, doorHeight, 0.3], [side * (doorWidth / 2 + 0.01), doorHeight / 2, -0.1], WOOD)
      ]),
      box(
        [doorWidth, HEIGHT - doorHeight, 0.1],
        [0, (HEIGHT + doorHeight) / 2, -0.05],
        CORRIDOR_WALL
      ),
      box([doorWidth + 0.12, 0.1, 0.3], [0, doorHeight + 0.03, -0.1], WOOD)
    ])
  );
  const windows = [
    { x: 0, z: south, width: right - left, rotationY: 0 },
    { x: LANDING.left, z: landingZ, width: landingDepth, rotationY: Math.PI / 2 },
    { x: LANDING.right, z: landingZ, width: landingDepth, rotationY: Math.PI / 2 }
  ].map(({ x, z, width, rotationY }) => place({ x, y: 0, z, rotationY }, windowFrame(width)));
  const lastWall = south - (doorOf(count - 1).z + DOOR_EVERY / 2);
  const result = new THREE.Group();
  result.add(
    mergeBoxes([
      ...doors,
      ...windows,
      // Around the landing
      box([landingWidth, HEIGHT, 0.2], [0, half, LANDING.north - 0.1], CORRIDOR_WALL),
      ...[-1, 1].flatMap((side) => [
        box([stub, HEIGHT, 0.2], [side * (right + stub / 2), half, LANDING.south - 0.1], 0x8a5f3c),
        box([0.1, HEIGHT, lastWall], [side * (right + 0.05), half, south - lastWall / 2], WOOD)
      ]),
      box([landingWidth + 0.4, 0.2, landingDepth], [0, HEIGHT + 0.1, landingZ], DARK_WOOD),
      box([right - left + 0.4, 0.2, depth], [0, HEIGHT + 0.1, (north + south) / 2], DARK_WOOD),
      // The long carpet
      box([1.7, 0.012, depth + 4], [0, 0.02, (north + south) / 2 - 2.4], 0x5b2333),
      box([1.4, 0.012, depth + 3.7], [0, 0.026, (north + south) / 2 - 2.4], 0x7a2f45),
      ...[
        [-5.3, LANDING.north + 0.7],
        [5.3, LANDING.north + 0.7],
        [-1.9, south - 0.6],
        [1.9, south - 0.6]
      ].map(([x, z]) => place({ x, y: 0, z, rotationY: x }, buildPlant()))
    ]),
    buildFloor([LANDING, corridorOf(count)])
  );
  const lamps = Array.from({ length: Math.ceil(depth / DOOR_EVERY) + 1 }, (_, i) => {
    const lamp = glow(new THREE.CircleGeometry(0.22, 24), { color: 0xffe0b0 });
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, HEIGHT - 0.01, LANDING.north + 5 + i * DOOR_EVERY);
    return lamp;
  });
  const help = buildNamePlate(2.6, 'Bedrooms', 'Walk into a free one to claim it');
  result.add(
    ...lamps,
    // Towards whoever comes out of the elevator
    place({ x: -4.25, y: 1.9, z: LANDING.south - 0.22, rotationY: Math.PI }, [help]),
    place({ x: 4.25, y: 2, z: LANDING.south - 0.22, rotationY: Math.PI }, [
      buildNeon('SWEET DREAMS', 3, '#8b5cf6', '#ede6ff')
    ])
  );
  return result;
}

/** From floor to ceiling */
function windowFrame(width: number): THREE.Object3D[] {
  const panes = Math.round(width / 2.4);
  return [
    ...Array.from({ length: panes + 1 }, (_, i) =>
      box([0.08, HEIGHT, 0.1], [-width / 2 + (i * width) / panes, HEIGHT / 2, 0], FRAME)
    ),
    ...[0.05, 1, HEIGHT - 0.05].map((y) => box([width, 0.08, 0.1], [0, y, 0], FRAME))
  ];
}

/** Everything is placed from its door */
function buildRoom(
  number: number,
  bedroom: Bedroom | undefined,
  pictures: (StarboardPost | null)[],
  plushies: Plushie[],
  loadTexture: (url: string) => THREE.Texture
) {
  const avatar = bedroom ? loadTexture(bedroom.member.avatar_url ?? DEFAULT_AVATAR) : null;
  const light = new THREE.Color(bedroom ? colorOf(bedroom, 'light') : FREE.light);
  const walls = bedroom ? colorOf(bedroom, 'walls') : FREE.walls;
  const fabric = bedroom ? colorOf(bedroom, 'fabric') : 0;
  const things = bedroom
    ? Object.entries(THING_SPOTS).map(([key, spot]) => {
        const { solid = [], apart = [] } = buildThing(choiceOf(bedroom, key as ChoiceKey), fabric);
        return { solid: place(spot, solid), apart: place(spot, apart) };
      })
    : [];

  const tv = bedroom && tvSpot(bedroom);
  const poufs = BEDROOM_TV.poufs.map((at) =>
    place({ ...at, y: 0, rotationY: 0 }, [buildPouf(fabric)])
  );

  const solid = mergeBoxes([
    ...madeOf('plaster', buildRoomWalls(walls)),
    ...(bedroom
      ? [
          place(BED_SPOT, madeOf('fabric', buildBed(choiceOf(bedroom, 'bed'), fabric))),
          place(
            { x: 0.35, y: 0, z: -3.7, rotationY: 0 },
            madeOf('carpet', buildRug(choiceOf(bedroom, 'rug'), fabric))
          ),
          ...things.map((thing) => thing.solid),
          ...(tv ? [place(tv, madeOf('fabric', poufs))] : [])
        ]
      : buildBoxes())
  ]);
  // A bit of the color of its light, also when no lamp is left for it
  solid.material.emissive = light;
  solid.material.emissiveIntensity = bedroom ? 0.045 : 0.02;

  const strips = [
    [WIDTH - 0.1, 0.04, 0, BACK + 0.04],
    [0.04, DEPTH - 0.1, -WIDTH / 2 + 0.04, BACK / 2],
    [0.04, DEPTH - 0.1, WIDTH / 2 - 0.04, BACK / 2]
  ].map(([width, depth, x, z]) => {
    const strip = glow(new THREE.BoxGeometry(width, 0.04, depth), { color: light });
    strip.position.set(x, HEIGHT - 0.08, z);
    return strip;
  });
  const group = place(doorOf(number), [
    solid,
    ...strips,
    ...buildDoorSign(bedroom, avatar),
    // Inside, next to the door
    place({ x: 1.5, y: 0, z: -BEDROOM_WALL, rotationY: Math.PI }, buildShelf(plushies)),
    ...things.map((thing) => thing.apart)
  ]);

  let statue: THREE.Object3D | null = null;
  if (bedroom && avatar) {
    const name = bedroom.name.trim();
    if (name) {
      const { h } = light.getHSL({ h: 0, s: 0, l: 0 });
      const neon = buildNeon(name, 3.6, `hsl(${h * 360} 100% 62%)`, `hsl(${h * 360} 100% 95%)`);
      group.add(place({ ...BED_SPOT, x: BED_SPOT.x + 0.04, y: 2.5 }, [neon]));
    }
    for (const poster of buildPosters(bedroom, avatar)) group.add(poster);
    for (const [i, key] of POSTER_KEYS.entries()) {
      const post = pictures[i];
      if (!post || !isFromStarboard(bedroom, key)) continue;
      const spot = { ...POSTER_SPOTS[key], y: 1.9 };
      group.add(place(spot, [buildStarred(post, loadTexture, 1.12, 1.2)]));
    }
    const { emoji = '' } = optionOf(bedroom, 'statue');
    const figure =
      choiceOf(bedroom, 'statue') !== 0 &&
      buildVoxelEmoji(emoji, { height: 0.7, voxels: 28, isStone: false });
    if (figure) {
      statue = figure;
      figure.position.y = 1.2;
      group.add(
        place(STATUE_SPOT, [
          figure,
          mergeBoxes([
            box([0.36, 0.76, 0.36], [0, 0.4, 0], 0xd8d0c2),
            box([0.46, 0.06, 0.46], [0, 0.8, 0], 0xd8d0c2),
            box([0.46, 0.08, 0.46], [0, 0.04, 0], 0xd8d0c2)
          ])
        ])
      );
    }
  } else {
    const sign = buildNamePlate(2.4, 'This room is free', 'Make it yours');
    setTarget(sign, { type: 'bedroom' });
    group.add(place({ x: -WIDTH / 2 + 0.03, y: 1.7, z: -4, rotationY: Math.PI / 2 }, [sign]));
  }
  // Not in the mirror of the corridor
  setLayer(group, DETAILS_LAYER);
  const floor = buildRoomFloor(number, bedroom ?? { choices: [] });
  const result = new THREE.Group();
  result.add(group, floor);
  return { group: result, statue };
}

function buildRoomWalls(color: number): THREE.Object3D[] {
  const half = HEIGHT / 2;
  const middle = -BEDROOM_WALL - DEPTH / 2;
  const { width: doorWidth, height: doorHeight } = BEDROOM_DOOR;
  const side = (WIDTH - doorWidth) / 2;
  const { width, bottom, top } = WINDOW;
  const beside = (WIDTH - width) / 2;
  const back = BACK - 0.05;
  return [
    ...[-1, 1].flatMap((way) => [
      box([0.1, HEIGHT, DEPTH + 0.2], [way * (WIDTH / 2 + 0.05), half, middle], color),
      box([0.03, 0.12, DEPTH], [way * (WIDTH / 2 - 0.015), 0.06, middle], DARK_WOOD),
      box([side, HEIGHT, 0.1], [way * (doorWidth / 2 + side / 2), half, -0.15], color),
      box([beside, HEIGHT, 0.1], [way * (width / 2 + beside / 2), half, back], color),
      box([0.07, top - bottom, 0.14], [way * (width / 2), (top + bottom) / 2, back], FRAME)
    ]),
    box([doorWidth, HEIGHT - doorHeight, 0.1], [0, (HEIGHT + doorHeight) / 2, -0.15], color),
    box([width, bottom, 0.1], [0, bottom / 2, back], color),
    box([width, HEIGHT - top, 0.1], [0, (HEIGHT + top) / 2, back], color),
    box([0.05, top - bottom, 0.08], [0, (top + bottom) / 2, back], FRAME),
    box([width, 0.07, 0.1], [0, top, back], FRAME),
    box([width + 0.2, 0.06, 0.24], [0, bottom, back + 0.08], WOOD),
    box([WIDTH + 0.2, 0.2, DEPTH + 0.2], [0, HEIGHT + 0.1, middle], 0x2b2624)
  ];
}

/** Whoever moves in may bring the rest */
function buildBoxes(): THREE.Object3D[] {
  return (
    [
      [0.7, 0.5, 0.5, 2.2, 0.25, -6.4, 0.1],
      [0.5, 0.4, 0.5, 2.25, 0.7, -6.35, 0.5],
      [0.6, 0.6, 0.6, 1.3, 0.3, -6.5, -0.3],
      [0.5, 0.35, 0.4, 2.4, 0.175, -5.4, 0.7]
    ] as const
  ).flatMap(([width, height, depth, x, y, z, rotationY]) => [
    place({ x, y, z, rotationY }, [
      box([width, height, depth], [0, 0, 0], CARDBOARD),
      box([0.07, height + 0.004, depth + 0.004], [0, 0, 0], 0xd9c39a)
    ])
  ]);
}

/** On the corridor's side */
function buildDoorSign(bedroom: Bedroom | undefined, avatar: THREE.Texture | null) {
  const plate = bedroom
    ? buildNamePlate(1.7, bedroom.member.username)
    : buildNamePlate(1.7, 'Free room');
  plate.position.set(0, BEDROOM_DOOR.height + 0.32, 0.03);
  if (!avatar) return [plate];
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.6),
    new THREE.MeshBasicMaterial({ map: avatar })
  );
  picture.position.set(1.35, 1.65, 0.075);
  return [plate, box([0.7, 0.7, 0.06], [1.35, 1.65, 0.04], 0xb8862f), picture];
}

const POSTER_SPOTS = {
  posterLeft: { x: -2.3, y: 1.75, z: BACK + 0.04, rotationY: 0 },
  posterRight: { x: 2.3, y: 1.75, z: BACK + 0.04, rotationY: 0 },
  posterDoor: { x: -1.75, y: 1.75, z: -BEDROOM_WALL - 0.04, rotationY: Math.PI }
};

/** Without the ones from the starboard */
function buildPosters(bedroom: Bedroom, avatar: THREE.Texture): THREE.Object3D[] {
  return POSTER_KEYS.flatMap((key) => {
    const choice = choiceOf(bedroom, key);
    if (choice === 0 || isFromStarboard(bedroom, key)) return [];
    // After them comes their portrait
    const poster = POSTERS[choice - 1];
    const parts = poster
      ? buildPoster(poster)
      : [
          box([1.3, 1.3, 0.06], [0, 0, 0], 0xb8862f),
          place({ x: 0, y: 0, z: 0.034, rotationY: 0 }, [
            glow(new THREE.PlaneGeometry(1.14, 1.14), { map: avatar, color: 0xd8d8d8 })
          ])
        ];
    const result = place(POSTER_SPOTS[key], parts);
    result.scale.setScalar(0.8);
    return [result];
  });
}

function buildRoomFloor(number: number, bedroom: Pick<Bedroom, 'choices'>): THREE.Mesh {
  const { canvas, context } = newCanvas(256, 256);
  const { color } = optionOf(bedroom, 'floor');
  let surface: Surface = 'stone';
  if (color !== undefined) {
    const base = new THREE.Color(color);
    const isWood = choiceOf(bedroom, 'floor') < 2;
    surface = isWood ? 'wood' : 'carpet';
    for (let i = 0; i < 8; i++) {
      const shade = isWood ? ((i * 5) % 4) * 0.014 : 0;
      context.fillStyle = `#${base.clone().offsetHSL(0, 0, shade).getHexString()}`;
      context.fillRect(i * 32, 0, isWood ? 31 : 32, 256);
      context.fillStyle = 'rgb(0 0 0 / 0.35)';
      if (isWood) context.fillRect(i * 32, (i * 97) % 256, 32, 2);
    }
  } else {
    for (let i = 0; i < 16; i++) {
      const [column, row] = [i % 4, Math.floor(i / 4)];
      context.fillStyle = (column + row) % 2 === 0 ? '#d9d4ca' : '#26262b';
      context.fillRect(column * 64, row * 64, 64, 64);
    }
  }
  const { left, right, north, south } = bedroomRect(number);
  // Up to the corridor, through the doorway
  const door = doorOf(number);
  const sill: Rect = {
    left: Math.min(door.x, door.x < 0 ? right : left),
    right: Math.max(door.x, door.x < 0 ? right : left),
    north: door.z - BEDROOM_DOOR.width / 2,
    south: door.z + BEDROOM_DOOR.width / 2
  };
  const floor = new THREE.Mesh(
    turnSurface(setSurface(flatGeometry([{ left, right, north, south }, sill], 2), surface)),
    surfaceMaterial({ map: repeated(canvas), roughness: 0.7 })
  );
  floor.userData.isFloor = true;
  return floor;
}
