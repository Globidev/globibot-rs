import * as THREE from 'three';
import {
  edgeDistances,
  layoutHall,
  layoutRoom,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  wrapText,
  type Spot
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

type Member = { username: string; avatar_url: string };

export type Door = { userId: string; member: Member; factCount: number; pendingCount: number };

export type Place =
  | { type: 'hall'; logoUrl: string; doors: Door[] }
  | { type: 'room'; userId: string; member: Member; exhibits: Exhibit[] };

/** What a click does. A door without a user id leads to the hall */
export type Target = { type: 'exhibit'; key: string } | { type: 'door'; userId: string | null };

const EYE_HEIGHT = 1.65;
const WALK_SPEED = 4.5;
const RUN_SPEED = 10;
const WALL_MARGIN = 0.8;
const LOOK_SPEED = 0.004;
// A press that moves less than this is a click, not a drag
const CLICK_PIXELS = 6;

const PLAQUE_PIXELS = { width: 768, height: 448 };
const PAPER = { fact: '#f3ead7', addition: '#d5f5df', edit: '#fdeebb' };
const FRAME = { fact: 0xb8862f, addition: 0x22c55e, edit: 0xf59e0b };
const OUTDATED_PAPER = '#8f897c';
const OUTDATED_FRAME = 0x55504a;

// Voxels per side of a statue
const STATUE_VOXELS = 32;
const STATUE_HEIGHT = 1;
const MAX_HALF_THICKNESS = 5;
const STATUE_TURN_SECONDS = 16;

const MOVE_KEYS: Record<string, [right: number, forward: number]> = {
  // Physical keys: ZQSD on an AZERTY keyboard
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0]
};

/** Throws when the browser has no WebGL */
export function createLoreMuseum(canvas: HTMLCanvasElement, onSelect: (target: Target) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120d10);
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x4a3328, 2.2));
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.2);
  sun.position.set(2, 5, 4);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  camera.rotation.order = 'YXZ';

  // Kept until the museum closes: they'd flicker if they loaded again with every vote
  const avatars = new Map<string, THREE.Texture>();
  function loadAvatar(url: string): THREE.Texture {
    let avatar = avatars.get(url);
    if (!avatar) {
      avatar = new THREE.TextureLoader().load(url);
      avatar.colorSpace = THREE.SRGBColorSpace;
      avatars.set(url, avatar);
    }
    return avatar;
  }

  // Everything in the current place: replaced as a whole when the place or its lore changes
  let room = new THREE.Group();
  let statues: THREE.Object3D[] = [];
  let place: Place | null = null;
  let floor: THREE.Mesh | null = null;
  let depth = 0;
  let walkTarget: THREE.Vector3 | null = null;
  const pressedKeys = new Set<string>();

  function show(next: Place) {
    const layout = next.type === 'hall' ? buildHall(next) : buildRoom(next);

    disposeGroup(room, new Set(avatars.values()));
    scene.remove(room);
    room = layout.group;
    statues = room.children.filter((object) => object.userData.isStatue);
    scene.add(room);
    floor = buildShell(room, layout.depth);
    walkTarget = null;

    const isSamePlace =
      place?.type === 'room' && next.type === 'room'
        ? place.userId === next.userId
        : place?.type === next.type;
    if (isSamePlace) {
      // Same distance from the entrance when the place grows
      camera.position.z += (layout.depth - depth) / 2;
    } else {
      // Out of a room, visitors stand by its door
      const leftRoom = place?.type === 'room' ? place.userId : null;
      const doorSpot = layout.doorSpots.get(leftRoom ?? '');
      camera.rotation.set(0, 0, 0);
      if (doorSpot) camera.position.set(doorSpot.x * 0.4, EYE_HEIGHT, doorSpot.z + 1);
      else camera.position.set(0, EYE_HEIGHT, layout.depth / 2 - WALL_MARGIN);
    }
    depth = layout.depth;
    place = next;
  }

  type Layout = { group: THREE.Group; depth: number; doorSpots: Map<string, Spot> };

  function buildHall({ doors, logoUrl }: Extract<Place, { type: 'hall' }>): Layout {
    const { depth, doors: spots } = layoutHall(doors.length);
    const group = new THREE.Group();
    group.add(buildPortrait(loadAvatar(logoUrl), 'Hall of lore', depth));
    doors.forEach(({ userId, member, factCount, pendingCount }, i) => {
      const facts = `${factCount} ${factCount === 1 ? 'fact' : 'facts'}`;
      group.add(
        buildDoor({ type: 'door', userId }, spots[i], {
          title: member.username,
          subtitle: pendingCount > 0 ? `${facts} · ${pendingCount} pending` : facts,
          avatar: loadAvatar(member.avatar_url),
          glows: pendingCount > 0
        })
      );
    });
    return { group, depth, doorSpots: new Map(doors.map((door, i) => [door.userId, spots[i]])) };
  }

  function buildRoom({ exhibits, member }: Extract<Place, { type: 'room' }>): Layout {
    const facts = exhibits.filter((exhibit) => exhibit.kind === 'fact');
    const suggestions = exhibits.filter((exhibit) => exhibit.kind !== 'fact');
    const layout = layoutRoom(facts.length, suggestions.length);
    const group = new THREE.Group();
    group.add(buildPortrait(loadAvatar(member.avatar_url), member.username, layout.depth));
    // Behind visitors when they come in
    const exit = { x: 0, y: 0, z: layout.depth / 2, rotationY: Math.PI };
    group.add(buildDoor({ type: 'door', userId: null }, exit, { title: 'To the hall' }));
    facts.forEach((fact, i) => group.add(buildPlaque(fact, layout.facts[i])));
    facts.forEach((fact, i) => {
      const statue = fact.emoji && buildStatue(fact, fact.emoji, layout.statues[i]);
      if (statue) group.add(statue);
    });
    suggestions.forEach((sug, i) => group.add(buildEasel(sug, layout.suggestions[i])));
    return { group, depth: layout.depth, doorSpots: new Map() };
  }

  const raycaster = new THREE.Raycaster();
  function pick(
    event: PointerEvent
  ): { target?: Target; point: THREE.Vector3; isFloor: boolean } | null {
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(room, true)[0];
    if (!hit) return null;
    return { target: hit.object.userData.target, point: hit.point, isFloor: hit.object === floor };
  }

  let press: { x: number; y: number; dragged: boolean } | null = null;

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    press = { x: event.clientX, y: event.clientY, dragged: false };
  }

  function onPointerMove(event: PointerEvent) {
    if (!event.isPrimary) return;
    if (!press) {
      const hit = pick(event);
      canvas.style.cursor = hit?.target || hit?.isFloor ? 'pointer' : 'grab';
      return;
    }
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.dragged && Math.hypot(dx, dy) < CLICK_PIXELS) return;
    press = { x: event.clientX, y: event.clientY, dragged: true };
    canvas.style.cursor = 'grabbing';
    camera.rotation.y += dx * LOOK_SPEED;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x + dy * LOOK_SPEED, -1.2, 1.2);
  }

  function onPointerUp(event: PointerEvent) {
    if (!event.isPrimary) return;
    const isClick = press && !press.dragged;
    press = null;
    canvas.style.cursor = 'grab';
    if (!isClick) return;
    const hit = pick(event);
    if (hit?.target) onSelect(hit.target);
    else if (hit?.isFloor) walkTarget = hit.point;
  }

  function onPointerCancel() {
    press = null;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  // ponytail: visitors walk through easels, only walls stop them
  function walk(seconds: number) {
    let right = 0;
    let forward = 0;
    for (const code of pressedKeys) {
      if (!(code in MOVE_KEYS)) continue;
      right += MOVE_KEYS[code][0];
      forward += MOVE_KEYS[code][1];
    }
    const isRunning = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');
    const distance = (isRunning ? RUN_SPEED : WALK_SPEED) * seconds;
    const step = new THREE.Vector3(right, 0, -forward);
    if (step.lengthSq() > 0) {
      walkTarget = null;
      step.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, camera.rotation.y);
      step.multiplyScalar(distance);
    } else if (walkTarget) {
      step.subVectors(walkTarget, camera.position).setY(0);
      if (step.length() <= distance) walkTarget = null;
      else step.setLength(distance);
    }
    const maxX = ROOM_WIDTH / 2 - WALL_MARGIN;
    const maxZ = depth / 2 - WALL_MARGIN;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x + step.x, -maxX, maxX);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z + step.z, -maxZ, maxZ);
  }

  const resizeObserver = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    // Phones held upright see too little of the walls otherwise
    camera.fov = camera.aspect < 1 ? 85 : 65;
    camera.updateProjectionMatrix();
  });
  resizeObserver.observe(canvas);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastFrame = performance.now();
  renderer.setAnimationLoop((now) => {
    // Capped: a tab coming back from the background shouldn't jump across the room
    walk(Math.max(0, Math.min((now - lastFrame) / 1000, 0.1)));
    lastFrame = now;
    if (!reducedMotion.matches) {
      statues.forEach((statue, i) => {
        statue.rotation.y = (now / 1000 / STATUE_TURN_SECONDS) * 2 * Math.PI + i;
      });
    }
    renderer.render(scene, camera);
  });

  return {
    show,
    /** True when the key is one that walks or runs */
    keyDown(code: string): boolean {
      if (!(code in MOVE_KEYS) && !code.startsWith('Shift')) return false;
      pressedKeys.add(code);
      return true;
    },
    keyUp: (code: string) => void pressedKeys.delete(code),
    stopWalking() {
      pressedKeys.clear();
      walkTarget = null;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      disposeGroup(room, new Set());
      for (const avatar of avatars.values()) avatar.dispose();
      renderer.dispose();
    }
  };
}

/** Frees the GPU memory of a group, except for the textures to keep */
function disposeGroup(group: THREE.Group, keep: Set<THREE.Texture>) {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const { map } = object.material;
    if (map && !keep.has(map)) map.dispose();
    object.material.dispose();
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}

function box(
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

/** Walls, ceiling, carpet and floor. Returns the floor, the part visitors click to walk */
function buildShell(room: THREE.Group, depth: number): THREE.Mesh {
  const wall = 0x4a2433;
  const wood = 0x3a2217;
  const halfWidth = ROOM_WIDTH / 2;
  for (const side of [-1, 1]) {
    room.add(
      box([0.2, ROOM_HEIGHT, depth], [side * (halfWidth + 0.1), ROOM_HEIGHT / 2, 0], wall),
      box([0.08, 0.3, depth], [side * (halfWidth - 0.04), 0.15, 0], wood),
      box([0.12, 0.12, depth], [side * (halfWidth - 0.06), ROOM_HEIGHT - 0.06, 0], 0xb8862f),
      box([ROOM_WIDTH, ROOM_HEIGHT, 0.2], [0, ROOM_HEIGHT / 2, side * (depth / 2 + 0.1)], wall),
      box([ROOM_WIDTH, 0.3, 0.08], [0, 0.15, side * (depth / 2 - 0.04)], wood)
    );
  }
  room.add(box([ROOM_WIDTH, 0.2, depth], [0, ROOM_HEIGHT + 0.1, 0], 0x2a1d22));

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_WIDTH, depth),
    new THREE.MeshStandardMaterial({ map: plankTexture(depth), roughness: 0.6 })
  );
  floor.rotation.x = -Math.PI / 2;
  room.add(floor);

  const carpet = box([2, 0.01, depth - 1.5], [0, 0.005, 0], 0x7f1d2d);
  // Clicks go through to the floor
  carpet.raycast = () => {};
  room.add(carpet);
  return floor;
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

function buildPortrait(picture: THREE.Texture, title: string, depth: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, -depth / 2);
  const image = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8),
    new THREE.MeshBasicMaterial({ map: picture })
  );
  image.position.set(0, 2.3, 0.11);

  const name = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.375),
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawNamePlate(title)) })
  );
  name.position.set(0, 0.95, 0.06);

  group.add(box([2.1, 2.1, 0.1], [0, 2.3, 0.05], 0xb8862f), image, name);
  return group;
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

/** A door with its sign above. All of it is clickable */
function buildDoor(
  target: Target,
  spot: Spot,
  sign: { title: string; subtitle?: string; avatar?: THREE.Texture; glows?: boolean }
): THREE.Group {
  const door = new THREE.Group();
  door.position.set(spot.x, spot.y, spot.z);
  door.rotation.y = spot.rotationY;

  const frame = box([1.4, 2.2, 0.1], [0, 1.1, 0.05], 0xb8862f);
  door.add(frame, box([1.16, 2.08, 0.06], [0, 1.04, 0.1], 0x5b3420));
  for (const y of [0.55, 1.5]) door.add(box([0.84, 0.76, 0.03], [0, y, 0.135], 0x6f4329));
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xe0b050, roughness: 0.3 })
  );
  knob.position.set(0.5, 1.02, 0.17);

  const plateHeight = sign.subtitle ? 0.45 : 0.28;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, plateHeight),
    new THREE.MeshBasicMaterial({ map: canvasTexture(drawNamePlate(sign.title, sign.subtitle)) })
  );
  plate.position.set(0, 2.3 + plateHeight / 2, 0.03);
  door.add(knob, plate);

  if (sign.avatar) {
    const rim = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 40),
      new THREE.MeshStandardMaterial({ color: 0xb8862f, roughness: 0.7 })
    );
    rim.position.set(0, 3.27, 0.02);
    const avatar = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 40),
      new THREE.MeshBasicMaterial({ map: sign.avatar })
    );
    avatar.position.set(0, 3.27, 0.03);
    door.add(rim, avatar);
  }

  if (sign.glows) {
    frame.material.color.set(0xffb020);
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
    glow.position.set(0, 0.02, 0.75);
    door.add(glow);
  }

  for (const part of door.children) part.userData.target = target;
  return door;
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
  const target: Target = { type: 'exhibit', key: exhibit.key };
  frame.userData.target = paper.userData.target = target;
  group.add(frame, paper);
  return group;
}

function buildPlaque(fact: Exhibit, spot: Spot): THREE.Group {
  const plaque = buildFramedText(fact, 2.2);
  plaque.position.set(spot.x, spot.y, spot.z);
  plaque.rotation.set(0, spot.rotationY, fact.outdated ? 0.09 : 0, 'YXZ');
  return plaque;
}

/** The fact's emoji as a voxel statue on a pedestal. Null when this device can't draw the emoji */
function buildStatue(fact: Exhibit, emoji: string, spot: Spot): THREE.Group | null {
  const figure = buildVoxelEmoji(emoji, fact.outdated);
  if (!figure) return null;
  const statue = new THREE.Group();
  statue.position.set(spot.x, 0, spot.z);
  statue.userData.isStatue = true;
  figure.position.y = spot.y + STATUE_HEIGHT / 2 + 0.02;
  const stone = fact.outdated ? 0x6b6761 : 0xd8d0c2;
  statue.add(
    figure,
    box([0.42, spot.y - 0.12, 0.42], [0, spot.y / 2, 0], stone),
    box([0.54, 0.06, 0.54], [0, spot.y - 0.03, 0], stone),
    box([0.54, 0.08, 0.54], [0, 0.04, 0], stone)
  );
  const target: Target = { type: 'exhibit', key: fact.key };
  for (const part of statue.children) part.userData.target = target;
  return statue;
}

/** One box per pixel of the emoji, deeper towards the middle. Outdated facts turn to stone */
function buildVoxelEmoji(emoji: string, isStone: boolean): THREE.InstancedMesh | null {
  // Drawn big then scaled down: small emoji fonts are blurry
  const drawing = newCanvas(256, 256);
  drawing.context.font =
    '200px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  drawing.context.textAlign = 'center';
  drawing.context.textBaseline = 'middle';
  drawing.context.fillText(emoji, 128, 138);
  const { context } = newCanvas(STATUE_VOXELS, STATUE_VOXELS);
  context.imageSmoothingQuality = 'high';
  context.drawImage(drawing.canvas, 0, 0, STATUE_VOXELS, STATUE_VOXELS);
  const { data } = context.getImageData(0, 0, STATUE_VOXELS, STATUE_VOXELS);

  const isSolid = Array.from({ length: STATUE_VOXELS ** 2 }, (_, i) => data[i * 4 + 3] > 127);
  const solidPixels = isSolid.flatMap((solid, i) => (solid ? [i] : []));
  if (solidPixels.length === 0) return null;
  const distances = edgeDistances(isSolid, STATUE_VOXELS);

  const bottom = Math.max(...solidPixels.map((i) => Math.floor(i / STATUE_VOXELS)));
  const voxel = STATUE_HEIGHT / STATUE_VOXELS;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(voxel, voxel, voxel),
    new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    solidPixels.length
  );
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  solidPixels.forEach((i, instance) => {
    const x = (i % STATUE_VOXELS) - (STATUE_VOXELS - 1) / 2;
    // Stands on the pedestal, whatever the empty space under the emoji
    const y = bottom - Math.floor(i / STATUE_VOXELS) + 0.5 - STATUE_VOXELS / 2;
    const thickness = 2 * Math.min(distances[i], MAX_HALF_THICKNESS);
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

function buildEasel(suggestion: Exhibit, spot: Spot): THREE.Group {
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
  let fontSize = 76;
  let lines: string[];
  let maxLines: number;
  // The biggest text that fits. What still doesn't at the smallest size is in the panel
  for (; ; fontSize -= 4) {
    context.font = `${fontSize}px Georgia, serif`;
    lines = wrapText(exhibit.text, maxWidth, (text) => context.measureText(text).width);
    maxLines = Math.floor(maxHeight / (fontSize * 1.3));
    if (lines.length <= maxLines || fontSize <= 24) break;
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
  }
  context.fillStyle = ink;
  context.textBaseline = 'top';
  lines.forEach((line, i) => context.fillText(line, margin, margin + i * fontSize * 1.3));

  context.globalAlpha = 0.65;
  context.font = '26px system-ui, sans-serif';
  context.textBaseline = 'bottom';
  context.fillText(exhibit.caption, margin, height - margin + 8, maxWidth);
  return canvas;
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d')! };
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.Texture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
