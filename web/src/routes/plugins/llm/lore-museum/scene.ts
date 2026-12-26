import * as THREE from 'three';
import { createDesk } from './desk';
import {
  buildDoor,
  buildEasel,
  buildExit,
  buildHangingSign,
  buildPlaque,
  buildPortrait,
  buildShell,
  buildStatue,
  disposeGroup,
  type Door,
  type Exhibit,
  type Member,
  type Target
} from './furniture';
import {
  canStandInDoorway,
  canStandInHall,
  canStandInRoom,
  layoutHall,
  layoutRoom,
  PASSAGE_LENGTH,
  WALL_MARGIN
} from './geometry';

export type Room = {
  userId: string;
  member: Member;
  exhibits: Exhibit[];
  // On the parchment of the writing desk while it's empty
  placeholder: string;
};

export type MuseumContent = {
  logoUrl: string;
  doors: Door[];
  // The only room there is: the one behind the door opened last
  room: Room | null;
};

type Callbacks = {
  onselect: (target: Exclude<Target, { type: 'door' }>) => void;
  /** Asks for the content of a room, to open its door */
  onopen: (userId: string) => void;
  /** Whose room the visitor is in now, null in the hall */
  onenter: (userId: string | null) => void;
  /** A click somewhere else while writing */
  onstopwriting: () => void;
};

/**
 * On the sign at the entrance. Goes up with each release that changes the museum: the minor version
 * for new features, the patch for fixes
 */
const MUSEUM_VERSION = '0.2.0';

const EYE_HEIGHT = 1.65;
const WALK_SPEED = 4.5;
const RUN_SPEED = 10;
// Long walks after a click go faster
const MAX_PATH_SPEED = 14;
const LOOK_SPEED = 0.004;
const TURN_SPEED = 5;
// A press that moves less than this is a click, not a drag
const CLICK_PIXELS = 6;
const DOOR_SECONDS = 0.7;
// How far from closed (0) to open (1) a door lets visitors through
const OPEN_ENOUGH = 0.7;
const DOOR_REACH = 3;
const STATUE_TURN_SECONDS = 16;
const DESK_VIEW_SECONDS = 0.8;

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

/**
 * One level: the hall, and the room behind the door that was opened last. Rooms are wider than the
 * space between doors, so two would overlap: a door closes before another one opens.
 *
 * Throws when the browser has no WebGL.
 */
export function createLoreMuseum(canvas: HTMLCanvasElement, callbacks: Callbacks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120d10);
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x4a3328, 2.2));
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.2);
  sun.position.set(2, 5, 4);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 300);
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

  // The hall and the room, each replaced as a whole when its content changes
  const level = new THREE.Group();
  scene.add(level);
  type HallDoor = ReturnType<typeof buildDoor>;
  let hall = { json: '', depth: 0, group: new THREE.Group(), doors: new Map<string, HallDoor>() };
  type BuiltRoom = {
    json: string;
    userId: string;
    depth: number;
    group: THREE.Group;
    statues: THREE.Object3D[];
    desk: ReturnType<typeof createDesk>;
  };
  let room: BuiltRoom | null = null;

  // The door opened last. `openness` goes from 0 (closed) to 1
  let door: { userId: string; openness: number; isOpening: boolean } | null = null;
  // Opens once `door` is closed
  let nextDoorId: string | null = null;

  // Where the visitor is, which the camera leaves while writing
  const visitor = { position: new THREE.Vector3(0, EYE_HEIGHT, -WALL_MARGIN), yaw: 0, pitch: 0 };
  let insideId: string | null = null;
  // Points to walk to. Turning is for going through doors
  let path: THREE.Vector3[] = [];
  let turnsAlongPath = false;
  const pressedKeys = new Set<string>();

  let draft = '';
  let isWriting = false;
  // From the visitor's eyes (0) to above the desk (1)
  let deskView = 0;

  function show(content: MuseumContent) {
    const hallJson = JSON.stringify(content.doors);
    if (hallJson !== hall.json) {
      // Doors can move when there are more or fewer of them: whoever is in a room moves along
      const inRoom = insideId && fromDoor(insideId, visitor.position);
      const oldYaw = insideId == null ? undefined : hall.doors.get(insideId)?.group.rotation.y;
      buildHall(content, hallJson);
      const movedDoor = insideId && hall.doors.get(insideId)?.group;
      if (inRoom && movedDoor && oldYaw != null) {
        visitor.position.copy(movedDoor.localToWorld(inRoom));
        visitor.yaw += movedDoor.rotation.y - oldYaw;
      }
      if (room) placeRoom(room);
    }

    const roomJson = JSON.stringify(content.room);
    if (content.room && roomJson !== room?.json) {
      const isFirst = hall.doors.size > 0 && !door;
      if (room) removeGroup(room.group);
      room = buildRoom(content.room, roomJson);
      placeRoom(room);
      if (insideId === room.userId) keepInRoom(room);
      // The museum was opened on someone's room: start in front of it
      if (isFirst) {
        const start = hall.doors.get(room.userId)?.group;
        if (start) {
          visitor.position.copy(start.localToWorld(new THREE.Vector3(0, EYE_HEIGHT, 3.4)));
          visitor.yaw = start.rotation.y;
          goThrough(room.userId, 'in');
        }
      }
    }
  }

  function buildHall({ doors, logoUrl }: MuseumContent, json: string) {
    removeGroup(hall.group);
    const layout = layoutHall(doors.length);
    const group = new THREE.Group();
    const doorsByUser = new Map<string, HallDoor>();
    doors.forEach((data, i) => {
      const built = buildDoor(data, layout.doors[i], loadAvatar(data.member.avatar_url));
      doorsByUser.set(data.userId, built);
      group.add(built.group);
    });
    group.add(
      buildHangingSign('Museum of Lore', `v${MUSEUM_VERSION}`),
      buildPortrait(loadAvatar(logoUrl), 'Hall of lore', layout.depth),
      buildShell(layout.depth, {
        left: layout.doors.filter(({ x }) => x < 0).map(({ z }) => z),
        right: layout.doors.filter(({ x }) => x > 0).map(({ z }) => z),
        hasEntrance: false
      })
    );
    level.add(group);
    group.updateMatrixWorld(true);
    hall = { json, depth: layout.depth, group, doors: doorsByUser };
  }

  function buildRoom(content: Room, json: string): BuiltRoom {
    const { userId, member, exhibits, placeholder } = content;
    const facts = exhibits.filter((exhibit) => exhibit.kind === 'fact');
    const suggestions = exhibits.filter((exhibit) => exhibit.kind !== 'fact');
    const layout = layoutRoom(facts.length, suggestions.length);
    const statues = facts.flatMap((fact, i) => {
      const statue = fact.emoji && buildStatue(fact, fact.emoji, layout.statues[i]);
      return statue ? [statue] : [];
    });
    const desk = createDesk({ placeholder, draft });

    const group = new THREE.Group();
    group.add(
      buildShell(layout.depth, { left: [], right: [], hasEntrance: true }),
      buildExit(userId),
      buildPortrait(loadAvatar(member.avatar_url), member.username, layout.depth),
      desk.group,
      ...facts.map((fact, i) => buildPlaque(fact, layout.facts[i])),
      ...statues,
      ...suggestions.map((sug, i) => buildEasel(sug, layout.suggestions[i]))
    );
    level.add(group);
    return { json, userId, depth: layout.depth, group, statues, desk };
  }

  /** Behind its door */
  function placeRoom({ group, userId }: BuiltRoom) {
    const doorGroup = hall.doors.get(userId)?.group;
    if (!doorGroup) return;
    group.position.copy(doorGroup.localToWorld(new THREE.Vector3(0, 0, -PASSAGE_LENGTH)));
    group.rotation.y = doorGroup.rotation.y;
    group.updateMatrixWorld(true);
  }

  /** A room gets shorter when a suggestion goes away */
  function keepInRoom({ group, depth }: BuiltRoom) {
    const position = group.worldToLocal(visitor.position.clone());
    position.z = Math.max(position.z, WALL_MARGIN - depth);
    visitor.position.copy(group.localToWorld(position));
  }

  function removeGroup(group: THREE.Group) {
    level.remove(group);
    disposeGroup(group, new Set(avatars.values()));
  }

  /** A position as seen from a door: z > 0 is the hall's side */
  function fromDoor(userId: string, position: THREE.Vector3): THREE.Vector3 | null {
    return hall.doors.get(userId)?.group.worldToLocal(position.clone()) ?? null;
  }

  function isInDoorway(): boolean {
    const position = door && fromDoor(door.userId, visitor.position);
    return (
      position != null &&
      canStandInDoorway(position.x, position.z) &&
      !canStandInHall(visitor.position.x, visitor.position.z, hall.depth) &&
      !(room && canStandInRoom(position.x, position.z, room.depth))
    );
  }

  function openDoor(userId: string) {
    if (door?.userId === userId) {
      door.isOpening = true;
      nextDoorId = null;
    } else if (door && door.openness > 0) {
      if (isInDoorway()) return;
      door.isOpening = false;
      nextDoorId = userId;
    } else {
      nextDoorId = null;
      door = { userId, openness: 0, isOpening: true };
      callbacks.onopen(userId);
    }
  }

  function closeDoor() {
    // Not on the visitor
    if (door && !isInDoorway()) door.isOpening = false;
  }

  const isOpen = (userId: string) => door?.userId === userId && door.isOpening;

  /** Opens a door and walks to its other side */
  function goThrough(userId: string, direction: 'in' | 'out') {
    const doorGroup = hall.doors.get(userId)?.group;
    if (!doorGroup) return;
    openDoor(userId);
    walkPath(doorPoints(doorGroup, direction), true);
  }

  /** From one side of a door to the other */
  function doorPoints(doorGroup: THREE.Group, direction: 'in' | 'out'): THREE.Vector3[] {
    const points = [1.1, -PASSAGE_LENGTH - 1.1].map((z) =>
      doorGroup.localToWorld(new THREE.Vector3(0, EYE_HEIGHT, z))
    );
    return direction === 'in' ? points : points.reverse();
  }

  function walkPath(points: THREE.Vector3[], turns: boolean) {
    path = points;
    turnsAlongPath = turns;
  }

  function walkTo(point: THREE.Vector3) {
    const doorGroup = door && hall.doors.get(door.userId)?.group;
    const isTargetInRoom = doorGroup && doorGroup.worldToLocal(point.clone()).z < 0;
    const isInRoom = insideId != null;
    if (doorGroup && isTargetInRoom !== isInRoom) {
      walkPath([...doorPoints(doorGroup, isInRoom ? 'out' : 'in'), point], true);
    } else {
      walkPath([point], false);
    }
  }

  function clickDoor(userId: string) {
    if (isOpen(userId)) closeDoor();
    else goThrough(userId, insideId ? 'out' : 'in');
  }

  /** Opens or closes the closest door within reach */
  function toggleClosestDoor() {
    const candidates = insideId ? [insideId] : [...hall.doors.keys()];
    const closest = candidates
      .map((userId) => ({ userId, distance: fromDoor(userId, visitor.position)!.setY(0).length() }))
      .filter(({ distance }) => distance <= DOOR_REACH)
      .toSorted((a, b) => a.distance - b.distance)[0];
    if (!closest) return;
    if (isOpen(closest.userId)) closeDoor();
    else openDoor(closest.userId);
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
    const hit = raycaster.intersectObject(level, true)[0];
    if (!hit) return null;
    const { target, isFloor } = hit.object.userData;
    return { target, point: hit.point, isFloor: isFloor === true };
  }

  let press: { x: number; y: number; dragged: boolean } | null = null;

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    press = { x: event.clientX, y: event.clientY, dragged: false };
  }

  function onPointerMove(event: PointerEvent) {
    if (!event.isPrimary) return;
    if (isWriting) {
      canvas.style.cursor = 'default';
      return;
    }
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
    turnsAlongPath = false;
    visitor.yaw += dx * LOOK_SPEED;
    visitor.pitch = THREE.MathUtils.clamp(visitor.pitch + dy * LOOK_SPEED, -1.2, 1.2);
  }

  function onPointerUp(event: PointerEvent) {
    if (!event.isPrimary) return;
    const isClick = press && !press.dragged;
    press = null;
    canvas.style.cursor = 'grab';
    if (!isClick) return;
    const hit = pick(event);
    if (isWriting) {
      if (hit?.target?.type !== 'desk') callbacks.onstopwriting();
      return;
    }
    if (hit?.target?.type === 'door') clickDoor(hit.target.userId);
    else if (hit?.target) callbacks.onselect(hit.target);
    else if (hit?.isFloor) walkTo(hit.point);
  }

  function onPointerCancel() {
    press = null;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  // ponytail: visitors walk through furniture, only walls and closed doors stop them
  function canStand(x: number, z: number): boolean {
    if (canStandInHall(x, z, hall.depth)) return true;
    if (!door || room?.userId !== door.userId) return false;
    const position = fromDoor(door.userId, new THREE.Vector3(x, 0, z));
    if (!position) return false;
    return (
      canStandInRoom(position.x, position.z, room.depth) ||
      (door.openness >= OPEN_ENOUGH && canStandInDoorway(position.x, position.z))
    );
  }

  function moveBy(x: number, z: number): boolean {
    const { position } = visitor;
    // Slides along walls
    for (const [dx, dz] of [
      [x, z],
      [x, 0],
      [0, z]
    ]) {
      if ((dx === 0 && dz === 0) || !canStand(position.x + dx, position.z + dz)) continue;
      position.x += dx;
      position.z += dz;
      return true;
    }
    return false;
  }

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
      path = [];
      step.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, visitor.yaw);
      step.multiplyScalar(distance);
      moveBy(step.x, step.z);
    } else if (path.length > 0) {
      step.subVectors(path[0], visitor.position).setY(0);
      const pathDistance =
        THREE.MathUtils.clamp(step.length() * 1.5, WALK_SPEED, MAX_PATH_SPEED) * seconds;
      if (turnsAlongPath && step.length() > 0.05) {
        const turn = angleBetween(visitor.yaw, Math.atan2(-step.x, -step.z));
        const share = 1 - Math.exp(-TURN_SPEED * seconds);
        visitor.yaw += turn * share;
        visitor.pitch *= 1 - share;
      }
      if (step.length() <= pathDistance) path.shift();
      else step.setLength(pathDistance);
      const isWaitingForDoor =
        nextDoorId != null || (door?.isOpening && door.openness < OPEN_ENOUGH);
      const isMoving = step.length() > 0.001;
      if (isMoving && !moveBy(step.x, step.z) && !isWaitingForDoor) path = [];
    }
  }

  function updateDoor(seconds: number) {
    if (!door) return;
    // Its room is built first
    const canOpen = room?.userId === door.userId;
    const change = reducedMotion.matches ? 1 : seconds / DOOR_SECONDS;
    if (!door.isOpening) door.openness = Math.max(0, door.openness - change);
    else if (canOpen) door.openness = Math.min(1, door.openness + change);

    const leaf = hall.doors.get(door.userId)?.leaf;
    if (leaf) leaf.rotation.y = (THREE.MathUtils.smoothstep(door.openness, 0, 1) * Math.PI) / 2;
    if (door.openness === 0 && nextDoorId) openDoor(nextDoorId);
  }

  function updateInside() {
    const position = door && fromDoor(door.userId, visitor.position);
    const nowInside = door && position && position.z < -PASSAGE_LENGTH / 2 ? door.userId : null;
    if (nowInside === insideId) return;
    insideId = nowInside;
    callbacks.onenter(insideId);
  }

  function updateCamera(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / DESK_VIEW_SECONDS;
    const isAtDesk = isWriting && room != null;
    deskView = THREE.MathUtils.clamp(deskView + (isAtDesk ? change : -change), 0, 1);
    camera.position.copy(visitor.position);
    camera.rotation.set(visitor.pitch, visitor.yaw, 0);
    if (deskView === 0 || !room) return;

    // Far enough to see the whole parchment, whose lower half would be behind the panel
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const distance = Math.max(0.8, 0.5 / halfWidth);
    const eye = room.desk.group.localToWorld(
      new THREE.Vector3(-0.05, 0.95 + distance * 0.85, 0.2 + distance * 0.5)
    );
    const look = room.desk.group
      .localToWorld(new THREE.Vector3(-0.05, 0.95, distance * 0.22))
      .sub(eye);
    const share = THREE.MathUtils.smoothstep(deskView, 0, 1);
    const pitch = Math.asin(look.y / look.length());
    camera.position.lerp(eye, share);
    camera.rotation.set(
      THREE.MathUtils.lerp(visitor.pitch, pitch, share),
      visitor.yaw + angleBetween(visitor.yaw, Math.atan2(-look.x, -look.z)) * share,
      0
    );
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

  let lastFrame = performance.now();
  renderer.setAnimationLoop((now) => {
    // Capped: a tab coming back from the background shouldn't jump across the room
    const seconds = Math.max(0, Math.min((now - lastFrame) / 1000, 0.1));
    lastFrame = now;
    updateDoor(seconds);
    if (!isWriting) walk(seconds);
    updateInside();
    updateCamera(seconds);
    room?.desk.update(seconds, isWriting, reducedMotion.matches);
    if (!reducedMotion.matches) {
      room?.statues.forEach((statue, i) => {
        statue.rotation.y = (now / 1000 / STATUE_TURN_SECONDS) * 2 * Math.PI + i;
      });
    }
    renderer.render(scene, camera);
  });

  return {
    show,
    /** What the quill writes */
    setDraft(text: string) {
      draft = text;
      room?.desk.setDraft(text);
    },
    setWriting(writing: boolean) {
      isWriting = writing;
    },
    leaveRoom() {
      if (insideId) goThrough(insideId, 'out');
    },
    /** True when the key does something */
    keyDown(code: string): boolean {
      if (code === 'KeyE') {
        // Not again while it's held
        if (!pressedKeys.has(code)) toggleClosestDoor();
      } else if (!(code in MOVE_KEYS) && !code.startsWith('Shift')) {
        return false;
      }
      pressedKeys.add(code);
      return true;
    },
    keyUp: (code: string) => void pressedKeys.delete(code),
    stopWalking() {
      pressedKeys.clear();
      path = [];
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      disposeGroup(level, new Set());
      for (const avatar of avatars.values()) avatar.dispose();
      renderer.dispose();
    }
  };
}

/** The shortest turn from one angle to another */
function angleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
