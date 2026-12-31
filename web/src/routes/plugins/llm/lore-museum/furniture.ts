// What the lore museum is made of. Nothing here moves by itself, see scene.ts
import movieHouse from '$lib/assets/movie-house.webp';
import { HOUSE_HEIGHT } from './house';
import type { Counter } from './shop';
import type { Board } from './starboard';
import type { TableName } from './table-game';
import * as THREE from 'three';
import { setSurface, surfaceMaterial, surfaceOf } from './surfaces';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  distanceAlong,
  HALL_HEIGHT,
  MAP_BOARD,
  MUSEUM_Z,
  streetCells,
  streetWalls,
  type City,
  type Rect,
  type Sign
} from './city';
import {
  DOOR_HEIGHT,
  DOOR_WIDTH,
  edgeDistances,
  PASSAGE_LENGTH,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  roomFront,
  type Opening,
  type Spot,
  WALL_THICKNESS,
  wallPieces,
  WINDOWS,
  wrapText
} from './geometry';

export type Exhibit = {
  key: string;
  kind: 'fact' | 'addition' | 'edit';
  text: string;
  caption: string;
  outdated: boolean;
  // Shown as a statue
  emoji: string | null;
};

export type Member = { username: string; avatar_url: string };

export type Door = {
  userId: string;
  member: Member;
  factCount: number;
  pendingCount: number;
  // Pinned around the door, with room for 6. The first ones also on their owner's chest
  emojis: string[];
};

/** What a click does */
export type Target =
  | { type: 'exhibit'; key: string }
  | { type: 'door'; userId: string }
  | { type: 'desk' }
  | { type: 'map' }
  | { type: 'marquee' }
  | { type: 'shop' }
  // To ask him something
  | { type: 'butler' }
  // Of the pub, by index in `DRINKS`
  | { type: 'pump'; drink: number }
  | { type: 'pizza' }
  | { type: 'popcorn' }
  | { type: 'pet'; pet: number }
  // To play
  | { type: 'darts' }
  | { type: 'arcade'; cabinet: number }
  | { type: 'table'; table: TableName }
  // To join a race on the circuit
  | { type: 'race' }
  // To step into the ring
  | { type: 'boxing' }
  // To go in
  | { type: 'laserTag' }
  // To start the trivia
  | { type: 'trivia' }
  // To sing
  | { type: 'stage' }
  // By index in `INSTRUMENTS`
  | { type: 'instrument'; instrument: number }
  // To pick music
  | { type: 'jukebox' }
  // Of the TV of the cinema
  | { type: 'remote' }
  // The lava lamp: the lights of the lounge
  | { type: 'mood' }
  // To try things on in front of it
  | { type: 'mirror' }
  // To shop in the mall, or go to its bank
  | { type: 'counter'; counter: Counter }
  // To draw on
  | { type: 'whiteboard' }
  | { type: 'easel' }
  // For a group photo
  | { type: 'tripod'; tripod: number }
  // To watch the TV
  | { type: 'couch'; tv: number }
  // To claim the one we're in, or decorate ours
  | { type: 'bedroom' }
  // Of someone's bedroom
  | { type: 'guestbook' }
  | { type: 'doorbell'; number: number }
  // To see it bigger
  | { type: 'starred'; board: Board; id: string }
  | { type: 'cookbook' }
  /** Their board in the kitchen */
  | { type: 'chores' }
  // To pin ours on the board, or say which ones we want too
  | { type: 'ideas' }
  | { type: 'resolutions' }
  // The ones of Discord
  | { type: 'events' }
  // To see it up close, and vote
  | { type: 'slop' }
  // The wheel of the curveball
  | { type: 'wheel' }
  | { type: 'slopPrompt' }
  | { type: 'washer' };

const GOLD = 0xb8862f;
const WALL = 0x4a2433;
const DARK_WOOD = 0x3a2217;
const CARPET = 0x7f1d2d;
const UNLIT_GLASS = 0x241d26;
export const LINE_HEIGHT = 1.3;

const PLAQUE_PIXELS = { width: 768, height: 448 };
const PAPER = { fact: '#f3ead7', addition: '#d5f5df', edit: '#fdeebb' };
const FRAME = { fact: GOLD, addition: 0x22c55e, edit: 0xf59e0b };
const OUTDATED_PAPER = '#8f897c';
const OUTDATED_FRAME = 0x55504a;

// Voxels per side of a statue
const STATUE_VOXELS = 32;
const STATUE_HEIGHT = 1;
// Of statues and charms at their thickest, as a share of their height
const HALF_THICKNESS = 0.16;
// The emojis around doors
const CHARM_VOXELS = 20;
const CHARM_HEIGHT = 0.24;

/** Frees the GPU memory of a group, except for the textures to keep, and what's shared */
export function disposeGroup(group: THREE.Group, keep: Set<THREE.Texture>) {
  group.traverse((object) => {
    const isDrawn = object instanceof THREE.Mesh || object instanceof THREE.Points;
    if (!isDrawn || object.userData.isShared) return;
    object.geometry.dispose();
    const { map } = object.material;
    if (map && !keep.has(map)) map.dispose();
    object.material.dispose();
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}

export function box(
  [width, height, depth]: [number, number, number],
  [x, y, z]: [number, number, number],
  color: number
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7 })
  );
  mesh.position.set(x, y, z);
  return mesh;
}

/** Along +x from where it's placed, facing +z. Gold frames go around openings above the floor */
function buildWall(length: number, height: number, openings: Opening[]): THREE.Group {
  const wall = new THREE.Group();
  for (const { from, to, bottom, top } of wallPieces(length, height, openings)) {
    const size: [number, number, number] = [to - from, top - bottom, WALL_THICKNESS];
    const x = (from + to) / 2;
    wall.add(box(size, [x, (bottom + top) / 2, -WALL_THICKNESS / 2], WALL));
    if (bottom === 0) wall.add(box([to - from, 0.3, 0.08], [x, 0.15, 0.04], DARK_WOOD));
  }
  for (const { from, to, bottom, top } of openings.filter(({ bottom }) => bottom > 0)) {
    const [x, y] = [(from + to) / 2, (bottom + top) / 2];
    wall.add(
      ...[bottom, top].map((edge) => box([to - from + 0.12, 0.08, 0.08], [x, edge, 0], GOLD)),
      ...[from, x, to].map((edge) => box([0.06, top - bottom, 0.08], [edge, y, 0], GOLD))
    );
  }
  wall.add(box([length, 0.12, 0.12], [length / 2, height - 0.06, 0.06], GOLD));
  return wall;
}

/** Into one mesh: thousands of boxes would take too long to draw one by one */
export function mergeBoxes(
  boxes: THREE.Object3D[]
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const geometries: THREE.BufferGeometry[] = [];
  for (const object of boxes) {
    object.updateMatrixWorld(true);
    object.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      setSurface(part.geometry, surfaceOf(part, part.material.color), geometries.length);
      const geometry = part.geometry.applyMatrix4(part.matrixWorld);
      const { r, g, b } = part.material.color;
      const colors = Array.from({ length: geometry.attributes.position.count }, () => [r, g, b]);
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
      geometries.push(geometry);
      part.material.dispose();
    });
  }
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return new THREE.Mesh(merged, surfaceMaterial({ vertexColors: true, roughness: 0.7 }));
}

/**
 * Small things that the mirror on the floor leaves out, being too blurry to show them. Cameras and
 * raycasters have to enable this layer to see them
 */
export const DETAILS_LAYER = 1;

export function setLayer(object: THREE.Object3D, layer: number) {
  object.traverse((part) => part.layers.set(layer));
}

/** Walls, ceiling, carpet and floor of a room */
export function buildShell(depth: number): THREE.Group {
  const shell = new THREE.Group();
  const halfWidth = ROOM_WIDTH / 2;
  const left = buildWall(depth, ROOM_HEIGHT, []);
  left.position.x = -halfWidth;
  left.rotation.y = Math.PI / 2;
  const right = buildWall(depth, ROOM_HEIGHT, []);
  right.position.set(halfWidth, 0, -depth);
  right.rotation.y = -Math.PI / 2;
  const far = buildWall(ROOM_WIDTH, ROOM_HEIGHT, []);
  far.position.set(-halfWidth, 0, -depth);
  const entrance = buildWall(ROOM_WIDTH, ROOM_HEIGHT, roomFront(halfWidth));
  entrance.position.x = halfWidth;
  entrance.rotation.y = Math.PI;

  const floor = new THREE.Mesh(
    setSurface(new THREE.PlaneGeometry(ROOM_WIDTH, depth), 'wood'),
    surfaceMaterial({ map: plankTexture(depth), roughness: 0.6 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -depth / 2;
  floor.userData.isFloor = true;

  const carpet = box([2, 0.01, depth - 1.5], [0, 0.005, -depth / 2], CARPET);
  // Clicks go through to the floor
  carpet.raycast = () => {};
  const ceiling = box([ROOM_WIDTH, 0.2, depth], [0, ROOM_HEIGHT + 0.1, -depth / 2], 0x2a1d22);
  shell.add(mergeBoxes([left, right, far, entrance, ceiling]), floor, carpet);
  return shell;
}

function plankTexture(depth: number): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  const shades = ['#6b4226', '#744a2b', '#623b21', '#7a4f30'];
  shades.forEach((shade, i) => {
    context.fillStyle = shade;
    context.fillRect(i * 64, 0, 63, 256);
    context.fillStyle = '#3b2212';
    context.fillRect(i * 64 + 63, 0, 1, 256);
    context.fillRect(i * 64, (i * 97) % 256, 64, 2);
  });
  const texture = canvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(ROOM_WIDTH / 1.2, depth / 2.4);
  return texture;
}

const DISCORD_GREY = 0x36393f;

/** Avatars can be see-through: a color shows there, they'd be black otherwise */
export function avatarMaterial(map: THREE.Texture) {
  const material = new THREE.MeshBasicMaterial({ map, color: DISCORD_GREY });
  material.onBeforeCompile = showBehind;
  return material;
}
/** On a head: the skin behind is in the same light as the rest of it, the picture is always bright */
export function faceMaterial(map: THREE.Texture, skin: number) {
  const material = new THREE.MeshStandardMaterial({ map, color: skin });
  material.onBeforeCompile = showBehind;
  return material;
}
/** One that is drawn, with nothing where the skin is: all of it is in the same light */
export function drawnFaceMaterial(map: THREE.Texture, skin: number) {
  const material = new THREE.MeshStandardMaterial({ map, color: skin, roughness: 0.7 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `vec4 drawn = texture2D(map, vMapUv);
      diffuseColor.rgb = mix(diffuseColor.rgb, drawn.rgb, drawn.a);`
    );
  };
  return material;
}
function showBehind(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    'vec4 picture = texture2D(map, vMapUv);'
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `outgoingLight = mix(outgoingLight, picture.rgb, picture.a);
    #include <opaque_fragment>`
  );
}

export function buildPortrait(picture: THREE.Texture, title: string, spot: Spot): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = spot.rotationY;
  const image = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), avatarMaterial(picture));
  image.position.set(0, 2.3, 0.11);

  const name = buildNamePlate(2.4, title);
  name.position.set(0, 0.95, 0.06);

  group.add(box([2.1, 2.1, 0.1], [0, 2.3, 0.05], GOLD), image, name);
  return group;
}

/** Hangs from the roof of the hall, with a plate on each side that has something to say */
/** `avatars` are the ones of everyone with a door */
export function buildSign({ spot, front, back }: Sign, avatars: THREE.Texture[]): THREE.Group {
  const sign = new THREE.Group();
  const y = 3.6;
  sign.position.set(spot.x, y, spot.z);
  sign.rotation.y = spot.rotationY;
  const width = 3;
  const height = 0.85;
  const chain = HALL_HEIGHT - y - height / 2;
  // Under the names
  const facesHeight = [...front, ...back].some(({ doors }) => doors.length > 0) ? 0.42 : 0;
  sign.add(
    mergeBoxes([
      box([width + 0.1, height + facesHeight, 0.06], [0, -facesHeight / 2, 0], DARK_WOOD),
      ...[-1.2, 1.2].map((x) => box([0.03, chain, 0.03], [x, (height + chain) / 2, 0], GOLD))
    ])
  );
  [front, back].forEach((lines, i) => {
    if (lines.length === 0) return;
    const face = new THREE.Group();
    face.rotation.y = i * Math.PI;
    const [title, subtitle] = lines;
    const isDirections = title.text.startsWith('←');
    const plate = buildNamePlate(width, title.text, subtitle?.text, isDirections ? 88 : 64);
    const groups = lines.filter(({ doors }) => doors.length > 0);
    plate.position.set(0, groups.length > 0 ? 0 : -facesHeight / 2, 0.035);
    face.add(plate);
    // Two directions share the row, each on its side
    const share = width / groups.length;
    groups.forEach(({ doors }, group) => {
      const pitch = Math.min(0.4, (share - 0.2) / doors.length);
      doors.forEach((door, j) => {
        const avatar = new THREE.Mesh(
          new THREE.CircleGeometry(pitch * 0.44, 24),
          avatarMaterial(avatars[door])
        );
        const middle = (group + 0.5) * share - width / 2;
        const x = middle + (j - (doors.length - 1) / 2) * pitch;
        avatar.position.set(x, -(height + facesHeight) / 2 + 0.02, 0.035);
        face.add(avatar);
      });
    });
    sign.add(face);
  });
  return sign;
}

/** The sign of the house, like at the start of the website, with the version on it */
export function buildHouseSign({ x, z }: { x: number; z: number }, version: string): THREE.Group {
  const sign = new THREE.Group();
  const [width, height, y] = [2.35, 2.4, 3.6];
  sign.position.set(x, y, z);
  const picture = new THREE.TextureLoader().load(movieHouse);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  // Cut out, not see-through: what's behind is drawn right. Its colors are its own, day and night
  const material = new THREE.MeshBasicMaterial({ map: picture, alphaTest: 0.5 });
  const plate = new THREE.PlaneGeometry(width, height);
  const chain = HOUSE_HEIGHT - y - 0.35;
  sign.add(
    mergeBoxes([-0.75, 0.75].map((x) => box([0.03, chain, 0.02], [x, 0.35 + chain / 2, 0], GOLD)))
  );
  for (const side of [0, Math.PI]) {
    const face = new THREE.Group();
    face.rotation.y = side;
    const front = new THREE.Mesh(plate, material);
    front.position.z = 0.02;
    const name = buildNamePlate(0.6, version);
    // Next to its smallest board: under it, it would hide the marquee
    name.position.set(0.72, -0.98, 0.03);
    face.add(front, name);
    sign.add(face);
  }
  return sign;
}

/** Everything about the hall that isn't a door: walls, floor, glass roof, carpets */
export function buildHall(city: City): THREE.Group {
  const hall = new THREE.Group();
  const walls = streetWalls(city.streets).map((wall) => {
    const openings = city.doors.flatMap((door) => {
      const distance = distanceAlong(wall, door);
      return distance === null ? [] : roomFront(distance);
    });
    const built = buildWall(wall.length, HALL_HEIGHT, openings);
    built.position.set(wall.spot.x, 0, wall.spot.z);
    built.rotation.y = wall.spot.rotationY;
    return built;
  });

  const cells = streetCells(city.streets);
  const floor = new THREE.Mesh(
    setSurface(flatGeometry(cells, 2.4), 'stone'),
    surfaceMaterial({ map: tileTexture(), roughness: 0.5 })
  );
  floor.userData.isFloor = true;

  const roof = new THREE.Mesh(
    flatGeometry(cells, 3),
    new THREE.MeshBasicMaterial({
      map: ceilingTexture(),
      // Seen from below
      side: THREE.BackSide
    })
  );
  roof.position.y = HALL_HEIGHT;
  roof.raycast = () => {};

  const carpets = city.sections.map(({ x, direction }) => {
    const [near, far] = [13, city.reach - 1];
    return box([2, 0.02, far - near], [x, 0.01, MUSEUM_Z + (direction * (near + far)) / 2], CARPET);
  });
  const carpet = mergeBoxes([...carpets, box([9, 0.02, 9], [0, 0.01, MUSEUM_Z], CARPET)]);
  // Clicks go through to the floor
  carpet.raycast = () => {};
  const thresholds = city.doors.map(({ x, z, rotationY }) => {
    const threshold = new THREE.Group();
    threshold.position.set(x, 0, z);
    threshold.rotation.y = rotationY;
    const size: [number, number, number] = [DOOR_WIDTH, 0.02, PASSAGE_LENGTH];
    threshold.add(box(size, [0, -0.01, -PASSAGE_LENGTH / 2], DARK_WOOD));
    return threshold;
  });
  hall.add(mergeBoxes([...walls, ...thresholds]), floor, roof, carpet);
  return hall;
}

/** Rectangles on the floor. Their texture repeats every `tileSize` meters, across all of them */
export function flatGeometry(rects: Rect[], tileSize: number): THREE.BufferGeometry {
  const corners = rects.flatMap(({ left, right, north, south }) => [
    [left, south],
    [right, south],
    [right, north],
    [left, north]
  ]);
  const geometry = new THREE.BufferGeometry();
  const attribute = (values: number[], size: number) =>
    new THREE.Float32BufferAttribute(values, size);
  geometry.setAttribute(
    'position',
    attribute(
      corners.flatMap(([x, z]) => [x, 0, z]),
      3
    )
  );
  geometry.setAttribute(
    'normal',
    attribute(
      corners.flatMap(() => [0, 1, 0]),
      3
    )
  );
  geometry.setAttribute(
    'uv',
    attribute(
      corners.flatMap(([x, z]) => [x / tileSize, -z / tileSize]),
      2
    )
  );
  geometry.setIndex(rects.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
  return geometry;
}

function tileTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = '#b7a58c';
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = '#a08c74';
  context.fillRect(0, 0, 128, 128);
  context.fillRect(128, 128, 128, 128);
  context.fillStyle = '#7d6b57';
  for (const at of [0, 128]) {
    context.fillRect(at, 0, 2, 256);
    context.fillRect(0, at, 256, 2);
  }
  return repeated(canvas);
}

/** Lamps set in dark wood: it's in the basement */
function ceilingTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = '#2a1a18';
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = '#3d2822';
  context.fillRect(20, 20, 216, 216);
  context.fillStyle = '#8a6a35';
  context.fillRect(68, 68, 120, 120);
  context.fillStyle = '#ffe9c4';
  context.fillRect(74, 74, 108, 108);
  return repeated(canvas);
}

export function repeated(canvas: HTMLCanvasElement): THREE.Texture {
  const texture = canvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Someone in the museum, for the maps */
export type Marker = { x: number; z: number; avatar: THREE.Texture; isOwn: boolean };

/** Travels anywhere when clicked. Its map is the one of `CityMap.svelte`, only simpler */
export function buildMapBoard({ streets, rooms, bounds }: City) {
  const board = new THREE.Group();
  board.position.set(MAP_BOARD.x, MAP_BOARD.y, MAP_BOARD.z);
  board.rotation.y = MAP_BOARD.rotationY;

  const { canvas, context } = newCanvas(1024, 1024);
  context.fillStyle = '#f3ead7';
  context.fillRect(0, 0, 1024, 1024);
  context.fillStyle = '#3a2217';
  context.textAlign = 'center';
  context.font = '600 84px Georgia, serif';
  context.fillText('Where to?', 512, 104);
  context.font = '44px system-ui, sans-serif';
  context.fillText('Click here, or press M anywhere', 512, 172);

  const [width, height] = [bounds.right - bounds.left, bounds.south - bounds.north];
  const scale = Math.min(944 / width, 780 / height);
  context.translate(512, 600);
  context.scale(scale, scale);
  context.translate(-(bounds.left + bounds.right) / 2, -(bounds.north + bounds.south) / 2);
  const fill = ({ left, right, north, south }: Rect, gap: number) =>
    context.fillRect(left + gap, north + gap, right - left - 2 * gap, south - north - 2 * gap);
  context.fillStyle = '#d9c5a0';
  for (const street of streets) fill(street, 0);
  context.fillStyle = '#7a3a50';
  for (const room of rooms) fill(room, 0.5);

  const map = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas) })
  );
  map.position.set(0, 1.75, 0.045);
  board.add(
    mergeBoxes([
      box([2.16, 2.16, 0.08], [0, 1.75, 0], GOLD),
      ...[-0.95, 0.95].map((x) => box([0.09, 2.8, 0.09], [x, 1.4, -0.08], DARK_WOOD))
    ]),
    map
  );
  setTarget(board, { type: 'map' });

  // Reused from one frame to the next
  const markers: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[][] = [];
  const disc = (radius: number, material: THREE.MeshBasicMaterial) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), material);
    // Clicks go to the board
    mesh.raycast = () => {};
    board.add(mesh);
    return mesh;
  };
  return {
    group: board,
    /** Moves everyone's avatar to where they are now */
    show(people: Marker[]) {
      people.forEach(({ x, z, avatar, isOwn }, i) => {
        const [ring, face] = (markers[i] ??= [
          disc(0.062, new THREE.MeshBasicMaterial()),
          disc(0.05, avatarMaterial(avatar))
        ]);
        ring.material.color.set(isOwn ? 0xdc2626 : 0x16a34a);
        face.material.map = avatar;
        // From the pixels of the canvas, 512 per meter
        const pixelX = 512 + (x - (bounds.left + bounds.right) / 2) * scale;
        const pixelY = 600 + (z - (bounds.north + bounds.south) / 2) * scale;
        for (const [layer, part] of [ring, face].entries()) {
          part.visible = true;
          // Each on its own layer: they often overlap. We're the first, on top
          const height = (people.length - i) * 0.0004 + layer * 0.0002;
          part.position.set(pixelX / 512 - 1, 2.75 - pixelY / 512, 0.047 + height);
        }
      });
      for (const parts of markers.slice(people.length)) {
        for (const part of parts) part.visible = false;
      }
    }
  };
}

/** With a big subtitle, both lines look the same */
function drawNamePlate(
  title: string,
  subtitle: string | undefined,
  subtitleSize: number
): HTMLCanvasElement {
  const width = 1024;
  const height = subtitle ? 256 : 160;
  const { canvas, context } = newCanvas(width, height);
  context.fillStyle = '#b8862f';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#231509';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const isEven = subtitleSize > 64;
  context.font = `600 ${isEven ? subtitleSize : subtitle ? 112 : 84}px Georgia, serif`;
  context.fillText(title, width / 2, 84, width - 64);
  if (subtitle) {
    if (!isEven) context.font = `${subtitleSize}px system-ui, sans-serif`;
    context.fillText(subtitle, width / 2, 196, width - 64);
  }
  return canvas;
}

function buildDoorFrame(color: number) {
  const side = DOOR_WIDTH / 2 + 0.05;
  return mergeBoxes([
    box([0.1, DOOR_HEIGHT + 0.1, 0.06], [-side, (DOOR_HEIGHT + 0.1) / 2, 0.03], color),
    box([0.1, DOOR_HEIGHT + 0.1, 0.06], [side, (DOOR_HEIGHT + 0.1) / 2, 0.03], color),
    box([DOOR_WIDTH, 0.1, 0.06], [0, DOOR_HEIGHT + 0.05, 0.03], color)
  ]);
}

/** The part that turns, from its hinges */
function buildDoorLeaf(): THREE.Group {
  const leaf = new THREE.Group();
  leaf.position.set(-DOOR_WIDTH / 2 + 0.03, 0, -0.08);
  const center = DOOR_WIDTH / 2 - 0.03;
  const parts: THREE.Object3D[] = [box([1.18, 2.08, 0.06], [center, 1.04, 0], 0x5b3420)];
  for (const side of [-1, 1]) {
    for (const y of [0.55, 1.5]) {
      parts.push(box([0.84, 0.76, 0.03], [center, y, side * 0.035], 0x6f4329));
    }
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xe0b050, roughness: 0.3 })
    );
    knob.position.set(1.08, 1.02, side * 0.07);
    parts.push(knob);
  }
  leaf.add(mergeBoxes(parts));
  return leaf;
}

export function buildNamePlate(
  width: number,
  title: string,
  subtitle?: string,
  subtitleSize = 64
): THREE.Mesh {
  const canvas = drawNamePlate(title, subtitle, subtitleSize);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * canvas.height) / canvas.width),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas) })
  );
}

/**
 * A door of the hall with its sign above. All of it is clickable, `leaf` is what turns to open it,
 * `panes` are the windows next to it
 */
export function buildDoor(
  { userId, member, factCount, pendingCount, emojis }: Door,
  spot: Spot,
  avatarTexture: THREE.Texture
): { group: THREE.Group; leaf: THREE.Group; panes: Panes } {
  const group = new THREE.Group();
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = spot.rotationY;

  const frame = buildDoorFrame(pendingCount > 0 ? 0xffb020 : GOLD);
  const leaf = buildDoorLeaf();

  const facts = `${factCount} ${factCount === 1 ? 'fact' : 'facts'}`;
  const plate = buildNamePlate(
    1.8,
    member.username,
    pendingCount > 0 ? `${facts} · ${pendingCount} pending` : facts
  );
  plate.position.set(0, 2.525, 0.03);

  const rim = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 40),
    new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.7 })
  );
  rim.position.set(0, 3.27, 0.02);
  const avatar = new THREE.Mesh(new THREE.CircleGeometry(0.4, 40), avatarMaterial(avatarTexture));
  avatar.position.set(0, 3.27, 0.03);
  group.add(frame, leaf, plate, rim, avatar, ...buildCharms(emojis));

  if (pendingCount > 0) {
    frame.material.emissive.set(0xc97a00);
    // Light coming from under the door
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.3),
      new THREE.MeshBasicMaterial({
        map: glowTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.02, 0.65);
    // Clicks go through to the floor
    glow.raycast = () => {};
    group.add(glow);
  }

  setTarget(group, { type: 'door', userId });
  const panes = buildPanes();
  group.add(...panes);
  return { group, leaf, panes };
}

/** Dark, as long as the room behind isn't built. See `setPanesClear` */
function buildPanes(): Panes {
  const material = new THREE.MeshStandardMaterial({
    color: UNLIT_GLASS,
    roughness: 0.15,
    transparent: true,
    depthWrite: false,
    // Also from inside the room
    side: THREE.DoubleSide,
    // Otherwise three.js draws each side on its own, looking for the shader again every time
    forceSinglePass: true
  });
  return WINDOWS.map(({ from, to, bottom, top }) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(to - from, top - bottom), material);
    pane.position.set((from + to) / 2, (bottom + top) / 2, -PASSAGE_LENGTH / 2);
    return pane;
  });
}

type Panes = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>[];

/** From dark (0) to clear (1). Clicks go through clear ones, to what's in the room */
export function setPanesClear(panes: Panes, clearness: number) {
  const { material } = panes[0];
  material.opacity = THREE.MathUtils.lerp(1, 0.1, clearness);
  material.color.set(UNLIT_GLASS).lerp(new THREE.Color(0xcfe8ff), clearness);
  for (const pane of panes) {
    pane.raycast = clearness === 1 ? () => {} : THREE.Mesh.prototype.raycast;
  }
}

/** Small emojis on the wall, down both sides of a door */
function buildCharms(emojis: string[]): THREE.Object3D[] {
  return emojis.flatMap((emoji, i) => {
    const charm = buildVoxelEmoji(emoji, {
      height: CHARM_HEIGHT,
      voxels: CHARM_VOXELS,
      isStone: false
    });
    if (!charm) return [];
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    // Pinned by hand: not quite straight, nor quite in line
    charm.position.set(side * (row % 2 === 0 ? 0.94 : 1), 1.85 - row * 0.5, 0.03);
    charm.rotation.z = side * (row % 2 === 0 ? 0.16 : -0.12);
    setLayer(charm, DETAILS_LAYER);
    return [charm];
  });
}

/** The room's side of its door: a frame and the way back */
export function buildExit(userId: string): THREE.Group {
  const exit = new THREE.Group();
  exit.rotation.y = Math.PI;
  const plate = buildNamePlate(1.8, 'To the hall');
  plate.position.set(0, 2.45, 0.03);
  exit.add(buildDoorFrame(GOLD), plate);
  setTarget(exit, { type: 'door', userId });
  return exit;
}

export function setTarget(object: THREE.Object3D, target: Target) {
  object.traverse((part) => {
    part.userData.target = target;
  });
}

/** Amber, fading away from the door */
function glowTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(4, 64);
  const gradient = context.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, 'rgba(255, 170, 40, 0.8)');
  gradient.addColorStop(1, 'rgba(255, 170, 40, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 4, 64);
  return canvasTexture(canvas);
}

/** The framed text of a fact or a suggestion, clickable */
function buildFramedText(exhibit: Exhibit, width: number): THREE.Group {
  const group = new THREE.Group();
  const height = (width * PLAQUE_PIXELS.height) / PLAQUE_PIXELS.width;
  const frame = box(
    [width + 0.14, height + 0.14, 0.08],
    [0, 0, 0],
    exhibit.outdated ? OUTDATED_FRAME : FRAME[exhibit.kind]
  );
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    // Unlit: the text stays readable everywhere
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawPlaque(exhibit)) })
  );
  paper.position.z = 0.045;
  group.add(frame, paper);
  setTarget(group, { type: 'exhibit', key: exhibit.key });
  return group;
}

export function buildPlaque(fact: Exhibit, spot: Spot): THREE.Group {
  const plaque = buildFramedText(fact, 2.2);
  plaque.position.set(spot.x, spot.y, spot.z);
  plaque.rotation.set(0, spot.rotationY, fact.outdated ? 0.09 : 0, 'YXZ');
  return plaque;
}

/**
 * The fact's emoji as a voxel statue on a pedestal: `figure` is the emoji alone, to turn it.
 * Null when this device can't draw the emoji
 */
export function buildStatue(
  fact: Exhibit,
  emoji: string,
  spot: Spot
): { group: THREE.Group; figure: THREE.Object3D } | null {
  const figure = buildVoxelEmoji(emoji, {
    height: STATUE_HEIGHT,
    voxels: STATUE_VOXELS,
    isStone: fact.outdated
  });
  if (!figure) return null;
  const statue = new THREE.Group();
  statue.position.set(spot.x, 0, spot.z);
  figure.position.y = spot.y + STATUE_HEIGHT / 2 + 0.02;
  const stone = fact.outdated ? 0x6b6761 : 0xd8d0c2;
  statue.add(
    figure,
    mergeBoxes([
      box([0.42, spot.y - 0.12, 0.42], [0, spot.y / 2, 0], stone),
      box([0.54, 0.06, 0.54], [0, spot.y - 0.03, 0], stone),
      box([0.54, 0.08, 0.54], [0, 0.04, 0], stone)
    ])
  );
  setTarget(statue, { type: 'exhibit', key: fact.key });
  return { group: statue, figure };
}

/** One box per pixel of the emoji, deeper towards the middle. Outdated facts turn to stone */
export function buildVoxelEmoji(
  emoji: string,
  { height, voxels, isStone }: { height: number; voxels: number; isStone: boolean }
): THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial> | null {
  // Drawn big then scaled down: small emoji fonts are blurry
  const drawing = newCanvas(256, 256);
  drawing.context.font =
    '200px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  drawing.context.textAlign = 'center';
  drawing.context.textBaseline = 'middle';
  drawing.context.fillText(emoji, 128, 138);
  const { context } = newCanvas(voxels, voxels);
  context.imageSmoothingQuality = 'high';
  context.drawImage(drawing.canvas, 0, 0, voxels, voxels);
  const { data } = context.getImageData(0, 0, voxels, voxels);

  const isSolid = Array.from({ length: voxels ** 2 }, (_, i) => data[i * 4 + 3] > 127);
  const solidPixels = isSolid.flatMap((solid, i) => (solid ? [i] : []));
  if (solidPixels.length === 0) return null;
  const distances = edgeDistances(isSolid, voxels);

  const bottom = Math.max(...solidPixels.map((i) => Math.floor(i / voxels)));
  const voxel = height / voxels;
  const maxHalfThickness = Math.round(voxels * HALF_THICKNESS);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(voxel, voxel, voxel),
    new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    solidPixels.length
  );
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  solidPixels.forEach((i, instance) => {
    const x = (i % voxels) - (voxels - 1) / 2;
    // Stands on the pedestal, whatever the empty space under the emoji
    const y = bottom - Math.floor(i / voxels) + 0.5 - voxels / 2;
    const thickness = 2 * Math.min(distances[i], maxHalfThickness);
    matrix.makeScale(1, 1, thickness).setPosition(x * voxel, y * voxel, 0);
    mesh.setMatrixAt(instance, matrix);
    const [red, green, blue] = data.subarray(i * 4, i * 4 + 3);
    color.setRGB(red / 255, green / 255, blue / 255, THREE.SRGBColorSpace);
    if (isStone) {
      const { l } = color.getHSL({ h: 0, s: 0, l: 0 });
      color.setHSL(0.1, 0.05, 0.15 + l * 0.5);
    }
    mesh.setColorAt(instance, color);
  });
  return mesh;
}

export function buildEasel(suggestion: Exhibit, spot: Spot): THREE.Group {
  const easel = new THREE.Group();
  easel.position.set(spot.x, 0, spot.z);
  easel.rotation.y = spot.rotationY;
  const board = buildFramedText(suggestion, 1.5);
  board.position.y = spot.y;
  board.rotation.x = -0.12;
  easel.add(board, box([1.4, 0.06, 0.36], [0, spot.y - 0.54, -0.04], 0x6b4226));
  for (const side of [-1, 1]) {
    const leg = box([0.06, 2, 0.06], [side * 0.45, 1, -0.2], 0x6b4226);
    leg.rotation.z = side * 0.12;
    easel.add(leg);
  }
  const backLeg = box([0.06, 2, 0.06], [0, 0.95, -0.52], 0x6b4226);
  backLeg.rotation.x = 0.3;
  easel.add(backLeg);
  return easel;
}

function drawPlaque(exhibit: Exhibit): HTMLCanvasElement {
  const { width, height } = PLAQUE_PIXELS;
  const { canvas, context } = newCanvas(width, height);
  const margin = 36;
  const captionHeight = 56;
  context.fillStyle = exhibit.outdated ? OUTDATED_PAPER : PAPER[exhibit.kind];
  context.fillRect(0, 0, width, height);

  const ink = '#2b2118';
  const maxWidth = width - 2 * margin;
  const maxHeight = height - 2 * margin - captionHeight;
  // What still doesn't fit at the smallest size is in the panel
  const { lines, fontSize } = fitText(context, exhibit.text, {
    font: 'Georgia, serif',
    maxWidth,
    maxHeight,
    fontSizes: [76, 24]
  });
  context.fillStyle = ink;
  context.textBaseline = 'top';
  lines.forEach((line, i) => context.fillText(line, margin, margin + i * fontSize * LINE_HEIGHT));

  context.globalAlpha = 0.65;
  context.font = '26px system-ui, sans-serif';
  context.textBaseline = 'bottom';
  context.fillText(exhibit.caption, margin, height - margin + 8, maxWidth);
  return canvas;
}

/** Wraps text at the biggest size that fits, and cuts it when none does. Sets the font */
export function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  {
    font,
    maxWidth,
    maxHeight,
    fontSizes: [biggest, smallest],
    measure = (line) => context.measureText(line).width
  }: {
    font: string;
    maxWidth: number;
    maxHeight: number;
    fontSizes: [number, number];
    measure?: (line: string, fontSize: number) => number;
  }
): { lines: string[]; fontSize: number } {
  for (let fontSize = biggest; ; fontSize -= 4) {
    context.font = `${fontSize}px ${font}`;
    const lines = wrapText(text, maxWidth, (line) => measure(line, fontSize));
    const maxLines = Math.floor(maxHeight / (fontSize * LINE_HEIGHT));
    if (lines.length <= maxLines) return { lines, fontSize };
    if (fontSize - 4 < smallest) {
      const shown = lines.slice(0, maxLines);
      shown[maxLines - 1] = shown[maxLines - 1].slice(0, -1) + '…';
      return { lines: shown, fontSize };
    }
  }
}

export function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d')! };
}

export function canvasTexture(canvas: HTMLCanvasElement): THREE.Texture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
