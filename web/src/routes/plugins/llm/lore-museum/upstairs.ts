// The floor of the bedrooms, as decorated by their owners. See `bedrooms.ts` for where they are
import * as THREE from 'three';
import { madeOf, setSurface, surfaceMaterial, turnSurface, type Surface } from './surfaces';
import {
  BED_SPOT,
  BEDROOM,
  BEDROOM_DOOR,
  BEDROOM_TV,
  BEDROOM_WALL,
  bedroomCount,
  choiceOf,
  CHOICES,
  CORRIDOR_WIDTH,
  corridorsOf,
  DOOR_EVERY,
  DOORBELL_SPOT,
  doorOf,
  doorway,
  inBedroom,
  inFrontOf,
  isFromStarboard,
  LANDING,
  optionOf,
  ownersOn,
  placedFrom,
  POSTER_KEYS,
  roomRect,
  SHARED_LENGTH,
  SHARED_WIDTH,
  STATUE_SPOT,
  THING_SPOTS,
  tvSpot,
  wingLength,
  WINGS,
  type Bedroom,
  type Bedrooms,
  type ChoiceKey
} from './bedrooms';
import { buildBed, buildRug, buildThing } from './bedroom-furniture';
import { buildCapsuleShelf, type Collection } from './capsules';
import { buildShelf, type ClawPlayers, type Plushie } from './claw';
import {
  box,
  buildNamePlate,
  buildVoxelEmoji,
  avatarMaterial,
  canvasTexture,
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
import type { Spot } from './geometry';
import { buildDoorbell, buildGuestbook } from './guestbook';
import { buildFloor } from './house-shell';
import { buildNeon, buildPlant, buildPoster, buildPouf, glow, place, POSTERS } from './living-room';
import { DEFAULT_AVATAR } from './preview';
import { buildPiece } from './shared-room-furniture';
import {
  LANDING_PIECES,
  SHARED_ROOMS,
  sharedDoorOf,
  wingRooms,
  type SharedRoom
} from './shared-rooms';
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

const HALF = HEIGHT / 2;
const LANDING_MIDDLE = (LANDING.north + LANDING.south) / 2;
// By index in the floors people choose from
const CHECKERS = 3;

// Rooms further than this are only seen as a slit
const SEEN_DISTANCE = 26;
const WHITE = new THREE.Color(0xffffff);
const STATUE_TURN_SECONDS = 16;

type Room = {
  json: string;
  group: THREE.Group;
  statue: THREE.Object3D | null;
};

export function createUpstairs(loadTexture: (url: string) => THREE.Texture) {
  const group = new THREE.Group();

  let bedrooms: Bedrooms = {};
  let count = 0;
  let corridor = new THREE.Group();
  // Who lives where, next to the ways in
  let owners = new THREE.Group();
  let ownersJson = '';
  const rooms = new Map<number, Room>();
  // Null until someone is close
  const sharedRooms: (THREE.Group | null)[] = SHARED_ROOMS.map(() => null);
  let posts = new Map<string, StarboardPost>();
  let clawPlayers: ClawPlayers = {};
  let capsules: Record<string, Collection> = {};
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
    /** From the machine of the mall, by user */
    setCapsules: (newCapsules: typeof capsules) => void (capsules = newCapsules),
    show(newBedrooms: Bedrooms) {
      bedrooms = newBedrooms;
      const json = JSON.stringify(Object.entries(bedrooms).map(([n, { member }]) => [n, member]));
      if (json !== ownersJson) {
        ownersJson = json;
        remove(owners);
        owners = buildOwners(bedrooms, keepTexture);
        group.add(owners);
      }
      const newCount = bedroomCount(bedrooms);
      if (newCount === count) return;
      count = newCount;
      remove(corridor);
      corridor = buildCorridors(count);
      group.add(corridor);
      for (const [number, room] of rooms) {
        if (number < count) continue;
        remove(room.group);
        rooms.delete(number);
      }
    },
    /** Builds what's new around `eye`, one room at a time, and shows only what can be seen */
    update(seconds: number, eye: THREE.Vector3) {
      let isBuilding = false;
      const isClose = ({ x, z }: Spot) => Math.hypot(x - eye.x, z - eye.z) < SEEN_DISTANCE;
      SHARED_ROOMS.forEach((room, i) => {
        const isSeen = isClose(sharedDoorOf(room));
        const built = sharedRooms[i];
        if (built) built.visible = isSeen;
        if (!isSeen || built || isBuilding) return;
        isBuilding = true;
        const newRoom = buildSharedRoom(room);
        sharedRooms[i] = newRoom;
        group.add(newRoom);
      });
      for (let number = 0; number < count; number++) {
        const isSeen = isClose(doorOf(number));
        const old = rooms.get(number);
        if (old) old.group.visible = isSeen;
        if (!isSeen || isBuilding) continue;
        const bedroom = bedrooms[number];
        // The ones that aren't on the starboard anymore are gone from here too
        const pictures = (bedroom?.pictures ?? []).map((id) => (id && posts.get(id)) || null);
        const plushies = clawPlayers[bedroom?.member.user_id ?? '']?.plushies ?? [];
        const collection = capsules[bedroom?.member.user_id ?? ''] ?? {};
        const json = JSON.stringify([bedroom ?? null, pictures, plushies, collection]);
        if (old?.json === json) {
          if (old.statue) {
            old.statue.rotation.y = (seconds / STATUE_TURN_SECONDS) * 2 * Math.PI;
          }
          continue;
        }
        isBuilding = true;
        if (old) remove(old.group);
        const room = buildRoom(number, bedroom, pictures, plushies, collection, keepTexture);
        rooms.set(number, { json, ...room });
        group.add(room.group);
      }
    },
    /** Moves the lamps of the house up here: to the closest rooms, and above whoever is there */
    light(lamps: THREE.PointLight[], eye: THREE.Vector3) {
      const halls = [
        ...[-1, 1].map((side) => ({ x: side * 5.5, z: LANDING_MIDDLE })),
        ...WINGS.flatMap(({ spot }, wing) =>
          hallLamps(wing, count).map((z) => inFrontOf(spot, 0, z))
        )
      ].map((at) => ({ ...at, y: 2.8, color: 0xffb878, intensity: 34, reach: 12 }));
      const inRoom = { x: 0, y: 0, z: -DEPTH / 2, rotationY: 0 };
      const insides = [
        ...SHARED_ROOMS.map((room) => ({
          ...placedFrom(sharedDoorOf(room), inRoom),
          color: room.light,
          intensity: 26,
          reach: 8.5
        })),
        ...Array.from({ length: count }, (_, number) => ({
          ...inBedroom(number, inRoom),
          color: lightOf(number),
          intensity: bedrooms[number] ? 24 : 10,
          reach: 7.5
        }))
      ].map((inside) => ({ ...inside, y: 2.6 }));
      const spots = [...closest(halls, eye, 3), ...closest(insides, eye, lamps.length - 3)];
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

/** The wall of a corridor around a door, seen from it */
function buildDoorway(door: Spot, slot: number): THREE.Object3D {
  const { width, height } = BEDROOM_DOOR;
  const pier = (slot - width) / 2;
  return place(door, [
    ...[-1, 1].flatMap((side) => [
      box([pier, HEIGHT, 0.1], [side * (width / 2 + pier / 2), HALF, -0.05], CORRIDOR_WALL),
      box([pier, 0.14, 0.04], [side * (width / 2 + pier / 2), 0.07, 0.02], DARK_WOOD),
      box([0.1, height, 0.3], [side * (width / 2 + 0.01), height / 2, -0.1], WOOD)
    ]),
    box([width, HEIGHT - height, 0.1], [0, (HEIGHT + height) / 2, -0.05], CORRIDOR_WALL),
    box([width + 0.12, 0.1, 0.3], [0, height + 0.03, -0.1], WOOD)
  ]);
}

/** From where its corridor starts, towards +z */
function buildWing(wing: number, count: number): THREE.Object3D[] {
  const length = wingLength(wing, count);
  const half = CORRIDOR_WIDTH / 2;
  // After the last doors
  const rest = (length - SHARED_LENGTH) % DOOR_EVERY;
  return [
    ...[-1, 1].map((side) =>
      box([0.1, HEIGHT, rest], [side * (half + 0.05), HALF, length - rest / 2], WOOD)
    ),
    place({ x: 0, y: 0, z: length, rotationY: 0 }, windowFrame(CORRIDOR_WIDTH)),
    box([CORRIDOR_WIDTH + 0.4, 0.2, length], [0, HEIGHT + 0.1, length / 2], DARK_WOOD),
    // The long carpet, up to the middle of the hall
    box([1.7, 0.012, length + 6], [0, 0.02, length / 2 - 4], 0x5b2333),
    box([1.4, 0.012, length + 5.7], [0, 0.026, length / 2 - 4], 0x7a2f45),
    // Above the way in, for its sign
    box([CORRIDOR_WIDTH, 0.72, 0.16], [0, HEIGHT - 0.36, 0], WOOD),
    ...[-1, 1].map((side) =>
      place({ x: side * 1.9, y: 0, z: length - 0.6, rotationY: side }, buildPlant())
    )
  ];
}

// See-through, in the middle of the ceiling of the hall
const SKYLIGHT = 6.4;

/** The hall, seen from the middle of its floor */
function buildHall(): THREE.Object3D[] {
  const width = LANDING.right - LANDING.left;
  const half = width / 2;
  const beside = half - CORRIDOR_WIDTH / 2;
  const at = CORRIDOR_WIDTH / 2 + beside / 2;
  // Next to the elevator
  const shaft = 7;
  const [hole, border] = [SKYLIGHT / 2, half - SKYLIGHT / 2];
  const ceiling = (size: [number, number], x: number, z: number) =>
    box([size[0], 0.2, size[1]], [x, HEIGHT + 0.1, z], DARK_WOOD);
  return [
    // On both sides of each corridor
    ...WINGS.flatMap(({ spot }) =>
      [-1, 1].map((side) =>
        place({ ...spot, z: spot.z - LANDING_MIDDLE }, [
          // Right in front of the walls of the rooms behind it
          box([beside, HEIGHT, 0.1], [side * at, HALF, 0.03], CORRIDOR_WALL),
          box([beside, 0.14, 0.04], [side * at, 0.07, -0.03], DARK_WOOD)
        ])
      )
    ),
    box([shaft, HEIGHT, 0.2], [0, HALF, -half - 0.1], CORRIDOR_WALL),
    ...[-1, 1].map((side) =>
      place(
        { x: side * (shaft / 2 + (half - shaft / 2) / 2), y: 0, z: -half, rotationY: 0 },
        windowFrame(half - shaft / 2)
      )
    ),
    ceiling([width + 0.4, border], 0, -half + border / 2),
    ceiling([width + 0.4, border], 0, half - border / 2),
    ceiling([border, SKYLIGHT], -half + border / 2, 0),
    ceiling([border, SKYLIGHT], half - border / 2, 0),
    ...[-1, 1].flatMap((side) => [
      box([SKYLIGHT + 0.3, 0.7, 0.15], [0, HEIGHT + 0.2, side * hole], WOOD),
      box([0.15, 0.7, SKYLIGHT + 0.3], [side * hole, HEIGHT + 0.2, 0], WOOD)
    ]),
    ...glassRoof(SKYLIGHT, SKYLIGHT).map((part) => {
      part.position.y += 0.4;
      return part;
    })
  ];
}

/** The bars between its panes */
function glassRoof(width: number, depth: number): THREE.Object3D[] {
  const count = Math.round(width / 1.6);
  return [
    ...Array.from({ length: count + 1 }, (_, i) =>
      box([0.07, 0.1, depth], [-width / 2 + (i * width) / count, HEIGHT + 0.05, 0], FRAME)
    ),
    ...[-depth / 2, 0, depth / 2].map((z) => box([width, 0.08, 0.07], [0, HEIGHT + 0.05, z], FRAME))
  ];
}

/** Everything but what's in the rooms */
function buildCorridors(count: number): THREE.Group {
  const pieces = LANDING_PIECES.map(([name, at]) => ({ at, ...buildPiece(name) }));
  const result = new THREE.Group();
  result.add(
    mergeBoxes([
      place({ x: 0, y: 0, z: LANDING_MIDDLE, rotationY: 0 }, buildHall()),
      ...WINGS.map(({ spot }, wing) => place(spot, buildWing(wing, count))),
      ...SHARED_ROOMS.map((room) => buildDoorway(sharedDoorOf(room), SHARED_LENGTH)),
      ...Array.from({ length: count }, (_, number) => buildDoorway(doorOf(number), DOOR_EVERY)),
      ...pieces.map(({ at, solid = [] }) => place(at, solid))
    ]),
    buildFloor([LANDING, ...corridorsOf(count)]),
    ...pieces.map(({ at, apart = [] }) => place(at, apart))
  );
  WINGS.forEach(({ name, spot }, wing) => {
    // Towards the hall
    const sign = buildNamePlate(2.4, name, wingRooms(wing).join(' · '));
    const lamps = hallLamps(wing, count).map((z) => {
      const lamp = glow(new THREE.CircleGeometry(0.22, 24), { color: 0xffe0b0 });
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, HEIGHT - 0.01, z);
      return lamp;
    });
    sign.position.set(0, HEIGHT - 0.36, -0.09);
    sign.rotation.y = Math.PI;
    result.add(place(spot, [sign, ...lamps]));
  });
  const help = buildNamePlate(2.6, 'Bedrooms', 'Walk into a free one to claim it');
  result.add(
    // Towards whoever comes out of the elevator
    place({ x: -5.7, y: 1.95, z: LANDING.south - 0.05, rotationY: Math.PI }, [help]),
    place({ x: 5.7, y: 2.1, z: LANDING.south - 0.05, rotationY: Math.PI }, [
      buildNeon('SWEET DREAMS', 3, '#8b5cf6', '#ede6ff')
    ])
  );
  return result;
}

const OWNERS_PER_ROW = 2;
// Under the ceiling: smaller with more of them
const MAX_OWNER_ROWS = 3;
const OWNER = { picture: 0.5, name: 0.66, across: 0.74, down: 0.76 };

/**
 * In the hall, on both sides of the way into each wing: the pictures of who has a door on that side,
 * from the closest one to the furthest
 */
function buildOwners(bedrooms: Bedrooms, loadTexture: (url: string) => THREE.Texture): THREE.Group {
  const result = new THREE.Group();
  const frames: THREE.Object3D[] = [];
  WINGS.forEach(({ spot }, wing) => {
    for (const side of [-1, 1] as const) {
      const members = ownersOn(bedrooms, wing, side);
      const rows = Math.ceil(members.length / OWNERS_PER_ROW);
      const scale = Math.min(1, MAX_OWNER_ROWS / rows);
      const [across, down] = [OWNER.across * scale, OWNER.down * scale];
      const top = 1.9 + ((rows - 1) * down) / 2;
      members.forEach(({ username, avatar_url }, i) => {
        const at = {
          x: side * (CORRIDOR_WIDTH / 2 + 0.5 + (i % OWNERS_PER_ROW) * across),
          y: top - Math.floor(i / OWNERS_PER_ROW) * down,
          // The front of the wall
          z: -0.02,
          rotationY: Math.PI
        };
        const size = OWNER.picture * scale;
        const picture = new THREE.Mesh(
          new THREE.PlaneGeometry(size, size),
          avatarMaterial(loadTexture(avatar_url ?? DEFAULT_AVATAR))
        );
        picture.position.z = 0.045;
        const name = buildOwnerName(OWNER.name * scale, username);
        name.position.set(0, -size / 2 - 0.08 * scale, 0.05);
        const hung = placedFrom(spot, at);
        frames.push(place(hung, [box([size + 0.06, size + 0.06, 0.04], [0, 0, 0.02], WOOD)]));
        result.add(place(hung, [picture, name]));
      });
    }
  });
  if (frames.length > 0) result.add(mergeBoxes(frames));
  return result;
}

/** Larger letters than on the plates of doors */
function buildOwnerName(width: number, username: string): THREE.Mesh {
  const { canvas, context } = newCanvas(384, 80);
  context.fillStyle = '#b8862f';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#231509';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '600 52px Georgia, serif';
  context.fillText(username, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 24);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * canvas.height) / canvas.width),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas) })
  );
}

/** Along the corridor of a wing */
const hallLamps = (wing: number, count: number) =>
  Array.from(
    { length: Math.floor(wingLength(wing, count) / DOOR_EVERY) },
    (_, i) => SHARED_WIDTH / 2 + i * DOOR_EVERY
  );

/** One of the rooms for everyone. Everything is placed from its door */
function buildSharedRoom(room: SharedRoom): THREE.Group {
  const door = sharedDoorOf(room);
  const pieces = room.pieces.map(([name, at]) => ({ at, ...buildPiece(name) }));
  const isTiled = room.floor === CHECKERS;
  const middle = -BEDROOM_WALL - DEPTH / 2;
  const solid = mergeBoxes([
    ...madeOf(
      isTiled ? 'tiles' : 'plaster',
      buildRoomWalls(room.walls, SHARED_WIDTH, !room.hasGlassRoof)
    ),
    ...(room.hasGlassRoof
      ? [place({ x: 0, y: 0, z: middle, rotationY: 0 }, glassRoof(SHARED_WIDTH, DEPTH))]
      : []),
    ...pieces.map(({ at, solid = [] }) => place(at, solid))
  ]);
  solid.material.emissive = new THREE.Color(room.light);
  solid.material.emissiveIntensity = 0.045;
  const sign = buildNamePlate(1.9, room.name);
  sign.position.set(0, BEDROOM_DOOR.height + 0.32, 0.03);
  const group = place(door, [
    solid,
    sign,
    ...lightStrips(SHARED_WIDTH, new THREE.Color(room.light)),
    ...pieces.map(({ at, apart = [] }) => place(at, apart))
  ]);
  setLayer(group, DETAILS_LAYER);
  const result = new THREE.Group();
  const choices = CHOICES.map(({ key }) => (key === 'floor' ? room.floor : 0));
  result.add(group, buildRoomFloor(door, SHARED_WIDTH, { choices }));
  return result;
}

/** Under the ceiling of a room, seen from its door */
function lightStrips(width: number, color: THREE.Color): THREE.Mesh[] {
  return [
    [width - 0.1, 0.04, 0, BACK + 0.04],
    [0.04, DEPTH - 0.1, -width / 2 + 0.04, BACK / 2],
    [0.04, DEPTH - 0.1, width / 2 - 0.04, BACK / 2]
  ].map(([width, depth, x, z]) => {
    const strip = glow(new THREE.BoxGeometry(width, 0.04, depth), { color });
    strip.position.set(x, HEIGHT - 0.08, z);
    return strip;
  });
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
  collection: Collection,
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
    ...madeOf('plaster', buildRoomWalls(walls, WIDTH)),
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

  const group = place(doorOf(number), [
    solid,
    ...lightStrips(WIDTH, light),
    ...buildDoorSign(bedroom, avatar),
    // Inside, next to the door
    place({ x: 1.5, y: 0, z: -BEDROOM_WALL, rotationY: Math.PI }, [
      ...buildShelf(plushies),
      ...buildCapsuleShelf(collection)
    ]),
    ...things.map((thing) => thing.apart),
    ...(bedroom?.guestbook
      ? [buildGuestbook(bedroom), place(DOORBELL_SPOT, [buildDoorbell(number)])]
      : [])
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
  const floor = buildRoomFloor(doorOf(number), WIDTH, bedroom ?? { choices: [] });
  const result = new THREE.Group();
  result.add(group, floor);
  return { group: result, statue };
}

function buildRoomWalls(color: number, roomWidth: number, hasCeiling = true): THREE.Object3D[] {
  const half = HEIGHT / 2;
  const middle = -BEDROOM_WALL - DEPTH / 2;
  const { width: doorWidth, height: doorHeight } = BEDROOM_DOOR;
  const side = (roomWidth - doorWidth) / 2;
  const { width, bottom, top } = WINDOW;
  const beside = (roomWidth - width) / 2;
  const back = BACK - 0.05;
  return [
    ...[-1, 1].flatMap((way) => [
      box([0.1, HEIGHT, DEPTH + 0.2], [way * (roomWidth / 2 + 0.05), half, middle], color),
      box([0.03, 0.12, DEPTH], [way * (roomWidth / 2 - 0.015), 0.06, middle], DARK_WOOD),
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
    ...(hasCeiling
      ? [box([roomWidth + 0.2, 0.2, DEPTH + 0.2], [0, HEIGHT + 0.1, middle], 0x2b2624)]
      : [])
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
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), avatarMaterial(avatar));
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
            glow(new THREE.PlaneGeometry(1.14, 1.14), {
              map: avatar,
              color: 0xd8d8d8,
              // The frame shows where it's see-through
              transparent: true
            })
          ])
        ];
    const result = place(POSTER_SPOTS[key], parts);
    result.scale.setScalar(0.8);
    return [result];
  });
}

function buildRoomFloor(door: Spot, width: number, bedroom: Pick<Bedroom, 'choices'>): THREE.Mesh {
  const { canvas, context } = newCanvas(256, 256);
  const { color, name } = optionOf(bedroom, 'floor');
  let surface: Surface = 'stone';
  if (name === 'Tatami floor') {
    surface = 'fabric';
    // Mats of 1 m by 2
    for (const [x, y] of [
      [0, 0],
      [128, 128],
      [128, -128]
    ]) {
      context.fillStyle = x === 0 ? '#c2b678' : '#b8ad6e';
      context.fillRect(x, y, 128, 256);
      context.fillStyle = 'rgb(80 70 20 / 0.16)';
      for (let row = 0; row < 256; row += 4) context.fillRect(x, y + row, 128, 1.5);
      context.fillStyle = '#2f4a3a';
      for (const edge of [0, 121]) context.fillRect(x + edge, y, 7, 256);
      context.fillStyle = 'rgb(0 0 0 / 0.45)';
      context.fillRect(x, y, 128, 2);
    }
  } else if (color !== undefined) {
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
  const floor = new THREE.Mesh(
    turnSurface(setSurface(flatGeometry([roomRect(door, width), doorway(door)], 2), surface)),
    surfaceMaterial({ map: repeated(canvas), roughness: 0.7 })
  );
  floor.userData.isFloor = true;
  return floor;
}
