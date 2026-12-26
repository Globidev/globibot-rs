// What the lore museum is made of. Nothing here moves by itself, see scene.ts
import * as THREE from 'three';
import {
  COUCH_SPOTS,
  DOOR_HEIGHT,
  DOOR_WIDTH,
  edgeDistances,
  PASSAGE_LENGTH,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  SEAT_HEIGHT,
  SEAT_WIDTH,
  SEATS_PER_COUCH,
  type Spot,
  WALL_THICKNESS,
  wallPieces,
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
  | { type: 'desk' };

const GOLD = 0xb8862f;
const WALL = 0x4a2433;
const DARK_WOOD = 0x3a2217;
export const LINE_HEIGHT = 1.3;
const LEATHER = 0x24453d;
const CUSHION = 0x305a50;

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

/** Frees the GPU memory of a group, except for the textures to keep */
export function disposeGroup(group: THREE.Group, keep: Set<THREE.Texture>) {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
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

/** Along +x from where it's placed, facing +z */
function buildWall(length: number, openings: number[]): THREE.Group {
  const wall = new THREE.Group();
  for (const { from, to, bottom } of wallPieces(length, openings)) {
    const width = to - from;
    const x = (from + to) / 2;
    const height = ROOM_HEIGHT - bottom;
    wall.add(
      box([width, height, WALL_THICKNESS], [x, bottom + height / 2, -WALL_THICKNESS / 2], WALL)
    );
    if (bottom === 0) wall.add(box([width, 0.3, 0.08], [x, 0.15, 0.04], DARK_WOOD));
  }
  wall.add(box([length, 0.12, 0.12], [length / 2, ROOM_HEIGHT - 0.06, 0.06], GOLD));
  return wall;
}

/** Walls, ceiling, carpet and floor. The openings are the z of doors on each side */
export function buildShell(
  depth: number,
  openings: { left: number[]; right: number[]; hasEntrance: boolean }
): THREE.Group {
  const shell = new THREE.Group();
  const halfWidth = ROOM_WIDTH / 2;
  const left = buildWall(
    depth,
    openings.left.map((z) => -z)
  );
  left.position.x = -halfWidth;
  left.rotation.y = Math.PI / 2;
  const right = buildWall(
    depth,
    openings.right.map((z) => depth + z)
  );
  right.position.set(halfWidth, 0, -depth);
  right.rotation.y = -Math.PI / 2;
  const far = buildWall(ROOM_WIDTH, []);
  far.position.set(-halfWidth, 0, -depth);
  const entrance = buildWall(ROOM_WIDTH, openings.hasEntrance ? [halfWidth] : []);
  entrance.position.x = halfWidth;
  entrance.rotation.y = Math.PI;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_WIDTH, depth),
    new THREE.MeshStandardMaterial({ map: plankTexture(depth), roughness: 0.6 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -depth / 2;
  floor.userData.isFloor = true;

  const carpet = box([2, 0.01, depth - 1.5], [0, 0.005, -depth / 2], 0x7f1d2d);
  // Clicks go through to the floor
  carpet.raycast = () => {};
  const ceiling = box([ROOM_WIDTH, 0.2, depth], [0, ROOM_HEIGHT + 0.1, -depth / 2], 0x2a1d22);
  shell.add(left, right, far, entrance, floor, carpet, ceiling);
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

export function buildPortrait(picture: THREE.Texture, title: string, depth: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, -depth);
  const image = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8),
    new THREE.MeshBasicMaterial({ map: picture })
  );
  image.position.set(0, 2.3, 0.11);

  const name = buildNamePlate(2.4, title);
  name.position.set(0, 0.95, 0.06);

  group.add(box([2.1, 2.1, 0.1], [0, 2.3, 0.05], GOLD), image, name);
  return group;
}

/** Hangs from the ceiling of the hall, in view from the entrance */
export function buildHangingSign(title: string, subtitle: string): THREE.Group {
  const sign = new THREE.Group();
  sign.position.set(0, 3.1, -4.5);
  const plate = buildNamePlate(2.2, title, subtitle);
  plate.position.z = 0.035;
  sign.add(box([2.3, 0.65, 0.06], [0, 0, 0], DARK_WOOD), plate);
  const chain = ROOM_HEIGHT - sign.position.y - 0.32;
  for (const x of [-0.9, 0.9]) sign.add(box([0.03, chain, 0.03], [x, 0.32 + chain / 2, 0], GOLD));
  return sign;
}

/** Couches for `loungeSeat` */
export function buildLounge(): THREE.Group {
  const lounge = new THREE.Group();
  const width = SEATS_PER_COUCH * SEAT_WIDTH;
  COUCH_SPOTS.forEach((spot, i) => {
    const couch = new THREE.Group();
    couch.position.set(spot.x, spot.y, spot.z);
    couch.rotation.y = spot.rotationY;
    couch.add(
      box([width, 0.3, 0.85], [0, 0.17, 0.47], LEATHER),
      box([width, 0.95, 0.2], [0, 0.5, 0.14], LEATHER),
      ...[-1, 1].map((side) =>
        box([0.16, 0.66, 0.9], [side * (width / 2 + 0.08), 0.33, 0.47], LEATHER)
      )
    );
    for (let seat = 0; seat < SEATS_PER_COUCH; seat++) {
      const x = (seat - (SEATS_PER_COUCH - 1) / 2) * SEAT_WIDTH;
      couch.add(box([SEAT_WIDTH - 0.03, 0.13, 0.66], [x, SEAT_HEIGHT - 0.065, 0.58], CUSHION));
    }
    // The first two are in the middle of their wall
    if (i < 2) {
      const plate = buildNamePlate(2.4, 'The lounge', 'Chatting on Discord right now');
      plate.position.set(0, 2.75, 0.02);
      couch.add(plate);
    }
    lounge.add(couch);
  });
  return lounge;
}

function drawNamePlate(title: string, subtitle?: string): HTMLCanvasElement {
  const width = 1024;
  const height = subtitle ? 256 : 160;
  const { canvas, context } = newCanvas(width, height);
  context.fillStyle = '#b8862f';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#231509';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `600 ${subtitle ? 112 : 84}px Georgia, serif`;
  context.fillText(title, width / 2, 84, width - 64);
  if (subtitle) {
    context.font = '64px system-ui, sans-serif';
    context.fillText(subtitle, width / 2, 196, width - 64);
  }
  return canvas;
}

function buildDoorFrame(): THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] {
  const side = DOOR_WIDTH / 2 + 0.05;
  return [
    box([0.1, DOOR_HEIGHT + 0.1, 0.06], [-side, (DOOR_HEIGHT + 0.1) / 2, 0.03], GOLD),
    box([0.1, DOOR_HEIGHT + 0.1, 0.06], [side, (DOOR_HEIGHT + 0.1) / 2, 0.03], GOLD),
    box([DOOR_WIDTH, 0.1, 0.06], [0, DOOR_HEIGHT + 0.05, 0.03], GOLD)
  ];
}

/** The part that turns, from its hinges */
function buildDoorLeaf(): THREE.Group {
  const leaf = new THREE.Group();
  leaf.position.set(-DOOR_WIDTH / 2 + 0.03, 0, -0.08);
  const center = DOOR_WIDTH / 2 - 0.03;
  leaf.add(box([1.18, 2.08, 0.06], [center, 1.04, 0], 0x5b3420));
  for (const side of [-1, 1]) {
    for (const y of [0.55, 1.5]) {
      leaf.add(box([0.84, 0.76, 0.03], [center, y, side * 0.035], 0x6f4329));
    }
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xe0b050, roughness: 0.3 })
    );
    knob.position.set(1.08, 1.02, side * 0.07);
    leaf.add(knob);
  }
  return leaf;
}

export function buildNamePlate(width: number, title: string, subtitle?: string): THREE.Mesh {
  const canvas = drawNamePlate(title, subtitle);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * canvas.height) / canvas.width),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas) })
  );
}

/**
 * A door of the hall with its sign above. All of it is clickable, `leaf` is what turns to open it,
 * `window` is what its room is seen through
 */
export function buildDoor(
  { userId, member, factCount, pendingCount, emojis }: Door,
  spot: Spot,
  avatarTexture: THREE.Texture
): { group: THREE.Group; leaf: THREE.Group; window: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = spot.rotationY;

  const frame = buildDoorFrame();
  const leaf = buildDoorLeaf();
  const threshold = box(
    [DOOR_WIDTH, 0.02, PASSAGE_LENGTH],
    [0, -0.01, -PASSAGE_LENGTH / 2],
    DARK_WOOD
  );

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
  const avatar = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 40),
    new THREE.MeshBasicMaterial({ map: avatarTexture })
  );
  avatar.position.set(0, 3.27, 0.03);
  group.add(...frame, leaf, plate, rim, avatar);

  if (pendingCount > 0) {
    for (const part of frame) {
      part.material.color.set(0xffb020);
      part.material.emissive.set(0xc97a00);
    }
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

  group.add(...buildCharms(emojis));

  setTarget(group, { type: 'door', userId });
  const window = buildDoorWindow();
  group.add(threshold, window);
  return { group, leaf, window };
}

/**
 * Rooms are wider than the space between doors, so neighbors are in the same place. Each is only
 * drawn where the window of its door is seen: this marks those pixels, `showThrough` checks them.
 */
function buildDoorWindow(): THREE.Mesh {
  const window = new THREE.Mesh(
    // Seen from the hall only: planes have no back
    new THREE.PlaneGeometry(DOOR_WIDTH, DOOR_HEIGHT),
    new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      stencilWrite: true,
      stencilZPass: THREE.ReplaceStencilOp
    })
  );
  window.position.y = DOOR_HEIGHT / 2;
  // After the hall and who is in it, which can be in front. Before the rooms
  window.renderOrder = 1;
  window.raycast = () => {};
  window.visible = false;
  return window;
}

/** Draws something only through the window with that mark, or everywhere with null */
export function showThrough(object: THREE.Object3D, mark: number | null) {
  if (object.userData.windowMark === mark) return;
  object.userData.windowMark = mark;
  object.traverse((part) => {
    if (!(part instanceof THREE.Mesh || part instanceof THREE.Sprite)) return;
    part.renderOrder = mark === null ? 0 : 2;
    const material: THREE.Material = part.material;
    material.stencilWrite = mark !== null;
    material.stencilFunc = THREE.EqualStencilFunc;
    material.stencilRef = mark ?? 0;
  });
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
    return [charm];
  });
}

/** The room's side of its door: a frame and the way back */
export function buildExit(userId: string): THREE.Group {
  const exit = new THREE.Group();
  exit.rotation.y = Math.PI;
  const plate = buildNamePlate(1.8, 'To the hall');
  plate.position.set(0, 2.45, 0.03);
  exit.add(...buildDoorFrame(), plate);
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
    box([0.42, spot.y - 0.12, 0.42], [0, spot.y / 2, 0], stone),
    box([0.54, 0.06, 0.54], [0, spot.y - 0.03, 0], stone),
    box([0.54, 0.08, 0.54], [0, 0.04, 0], stone)
  );
  setTarget(statue, { type: 'exhibit', key: fact.key });
  return { group: statue, figure };
}

/** One box per pixel of the emoji, deeper towards the middle. Outdated facts turn to stone */
export function buildVoxelEmoji(
  emoji: string,
  { height, voxels, isStone }: { height: number; voxels: number; isStone: boolean }
): THREE.InstancedMesh | null {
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
    fontSizes: [biggest, smallest]
  }: { font: string; maxWidth: number; maxHeight: number; fontSizes: [number, number] }
): { lines: string[]; fontSize: number } {
  for (let fontSize = biggest; ; fontSize -= 4) {
    context.font = `${fontSize}px ${font}`;
    const lines = wrapText(text, maxWidth, (line) => context.measureText(line).width);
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
