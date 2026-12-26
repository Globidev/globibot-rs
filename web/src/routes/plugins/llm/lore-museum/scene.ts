import * as THREE from 'three';
import { createCharacter } from './character';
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
  DESK_FRONT,
  DESK_SPOT,
  layoutHall,
  layoutRoom,
  PASSAGE_LENGTH,
  WALL_MARGIN
} from './geometry';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import type { Pose, Visitor } from './visitors.svelte';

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
  /** Where we are, for the others to see us. Only when it changes, at most every `POSE_MS` */
  onmove: (pose: Pose) => void;
  /** The other visitors, asked for with every frame */
  others: () => Visitor[];
};

/**
 * On the sign at the entrance. Goes up with each release that changes the museum: the minor version
 * for new features, the patch for fixes
 */
const MUSEUM_VERSION = '0.5.0';

const EYE_HEIGHT = 1.65;
const WALK_SPEED = 4.5;
const RUN_SPEED = 10;
// Long walks after a click go faster
const MAX_PATH_SPEED = 14;
// Jumps 0.8 m high
const JUMP_SPEED = 4.4;
const GRAVITY = 12;
// Doorways are lower than the hall
const MAX_JUMP_IN_DOORWAY = 0.3;
const CROUCH_DEPTH = 0.75;
const CROUCH_SECONDS = 0.15;
const LOOK_SPEED = 0.004;
// Phones held upright see too little of the walls otherwise
const PORTRAIT_EXTRA_FOV = 20;
const TURN_SPEED = 5;
// A press that moves less than this is a click, not a drag
const CLICK_PIXELS = 6;
const DOOR_SECONDS = 0.7;
// How far from closed (0) to open (1) a door lets visitors through
const OPEN_ENOUGH = 0.7;
const DOOR_REACH = 3;
const STATUE_TURN_SECONDS = 16;
const DESK_VIEW_SECONDS = 0.8;
const POSE_MS = 100;
// Others walk from one pose to the next. A bit longer than between two poses: they don't stop at each
const GLIDE_SECONDS = 0.14;
// Further than anyone runs between two poses: they went to the desk or came back online
const TELEPORT_DISTANCE = 4;
// Closer to our eyes than this they'd fill the view
const TOO_CLOSE = 0.6;

const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';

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

  const camera = new THREE.PerspectiveCamera(DEFAULT_SETTINGS.fov, 1, 0.05, 300);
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
    // What turns on the pedestals
    figures: THREE.Object3D[];
    desk: ReturnType<typeof createDesk>;
  };
  let room: BuiltRoom | null = null;

  // The door opened last. `openness` goes from 0 (closed) to 1
  let door: { userId: string; openness: number; isOpening: boolean } | null = null;
  // Opens once `door` is closed
  let nextDoorId: string | null = null;

  type Character = ReturnType<typeof createCharacter> & {
    pose: Pose;
    // Where they were when it came, and for how long they've been walking to it
    from: { position: THREE.Vector3; yaw: number };
    age: number;
  };
  const characters = new Map<number, Character>();
  // Doors others go through, from closed (0) to open (1). Only `door` opens for us
  const ajar = new Map<string, number>();
  let isSomeoneWriting = false;

  // Where the visitor is, which the camera leaves while writing
  const visitor = { position: new THREE.Vector3(0, EYE_HEIGHT, -WALL_MARGIN), yaw: 0, pitch: 0 };
  // Added to `position`: how high a jump is, and how fast it goes up. Crouched is 1
  let jump = { height: 0, speed: 0 };
  let crouch = 0;
  let insideId: string | null = null;
  // Points to walk to. Turning is for going through doors
  let path: THREE.Vector3[] = [];
  let turnsAlongPath = false;
  const pressedKeys = new Set<string>();

  let settings = DEFAULT_SETTINGS;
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
      ...statues.map(({ group }) => group),
      ...suggestions.map((sug, i) => buildEasel(sug, layout.suggestions[i]))
    );
    level.add(group);
    return {
      json,
      userId,
      depth: layout.depth,
      group,
      figures: statues.map(({ figure }) => figure),
      desk
    };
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
    const turn = LOOK_SPEED * settings.lookSpeed * (settings.isLookInverted ? 1 : -1);
    visitor.yaw += dx * turn;
    visitor.pitch = THREE.MathUtils.clamp(visitor.pitch + dy * turn, -1.2, 1.2);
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
    const speed = isRunning ? RUN_SPEED : WALK_SPEED;
    const distance = (isCrouching() ? speed / 2 : speed) * seconds;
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

  const isCrouching = () => pressedKeys.has('KeyC');

  function updateHeight(seconds: number) {
    if (jump.height > 0 || jump.speed > 0) {
      const maxHeight = isInDoorway() ? MAX_JUMP_IN_DOORWAY : Infinity;
      const height = Math.min(jump.height + jump.speed * seconds, maxHeight);
      const speed = jump.speed - GRAVITY * seconds;
      jump = height > 0 ? { height, speed } : { height: 0, speed: 0 };
    }
    const change = seconds / CROUCH_SECONDS;
    crouch = THREE.MathUtils.clamp(crouch + (isCrouching() ? change : -change), 0, 1);
  }

  function updateDoor(seconds: number) {
    if (!door) return;
    // Its room is built first
    const canOpen = room?.userId === door.userId;
    const change = reducedMotion.matches ? 1 : seconds / DOOR_SECONDS;
    if (!door.isOpening) door.openness = Math.max(0, door.openness - change);
    else if (canOpen) door.openness = Math.min(1, door.openness + change);

    if (door.openness === 0 && nextDoorId) openDoor(nextDoorId);
  }

  function turnLeaves(seconds: number) {
    const held = new Set<string>();
    for (const { pose, group } of characters.values()) {
      const position = pose.door && fromDoor(pose.door, group.position);
      // Not for someone standing in the room: it isn't there for us, the door would show nothing
      if (pose.door && position && position.length() < 2 && position.z > -1.2) held.add(pose.door);
    }
    const change = reducedMotion.matches ? 1 : seconds / DOOR_SECONDS;
    for (const [userId, { leaf }] of hall.doors) {
      const openness = THREE.MathUtils.clamp(
        (ajar.get(userId) ?? 0) + (held.has(userId) ? change : -change),
        0,
        1
      );
      ajar.set(userId, openness);
      const ownOpenness = door?.userId === userId ? door.openness : 0;
      const shown = THREE.MathUtils.smoothstep(Math.max(openness, ownOpenness), 0, 1);
      leaf.rotation.y = (shown * Math.PI) / 2;
    }
  }

  /** Where someone is in the scene, null when we don't have that door */
  function toScene({ place, x, y, z, yaw }: Pose): { position: THREE.Vector3; yaw: number } | null {
    if (place === null) return { position: new THREE.Vector3(x, y, z), yaw };
    const doorGroup = hall.doors.get(place)?.group;
    if (!doorGroup) return null;
    return {
      position: doorGroup.localToWorld(new THREE.Vector3(x, y, z - PASSAGE_LENGTH)),
      yaw: yaw + doorGroup.rotation.y
    };
  }

  function updateCharacters(seconds: number) {
    // Before the first `show`
    if (hall.doors.size === 0) return;
    const others = callbacks.others();
    const present = new Set(others.map(({ id }) => id));
    for (const [id, { group }] of characters) {
      if (present.has(id)) continue;
      removeCharacter(group);
      characters.delete(id);
    }

    isSomeoneWriting = false;
    for (const visitor of others) {
      const { id, member, pose } = visitor;
      const target = toScene(pose);
      let character = characters.get(id);
      if (!character) {
        const avatar = loadAvatar(member.avatar_url ?? DEFAULT_AVATAR);
        const from = target ?? { position: new THREE.Vector3(), yaw: 0 };
        character = {
          ...createCharacter(member.user_id, member.username, avatar),
          pose,
          from,
          age: GLIDE_SECONDS
        };
        character.group.position.copy(from.position);
        character.group.rotation.y = from.yaw;
        characters.set(id, character);
        scene.add(character.group);
      }

      const { group } = character;
      if (visitor.emote) character.showEmote(visitor.emote);
      visitor.emote = null;
      if (character.pose !== pose) {
        character.pose = pose;
        character.from = { position: group.position.clone(), yaw: group.rotation.y };
        character.age = 0;
      }
      if (!target) {
        group.visible = false;
        continue;
      }

      character.age += seconds;
      const isFar = character.from.position.distanceTo(target.position) > TELEPORT_DISTANCE;
      const share = isFar ? 1 : Math.min(character.age / GLIDE_SECONDS, 1);
      const before = group.position.clone();
      group.position.lerpVectors(character.from.position, target.position, share);
      group.rotation.y = character.from.yaw + angleBetween(character.from.yaw, target.yaw) * share;
      const speed = isFar || seconds === 0 ? 0 : before.distanceTo(group.position) / seconds;
      character.update(seconds, {
        speed,
        pitch: pose.pitch,
        isWriting: pose.is_writing,
        isCrouching: pose.is_crouching
      });

      // Rooms overlap: only the hall and the room we have open are there for us, and doorways
      const isInOpenRoom = room?.userId === pose.place && door?.userId === pose.place;
      const isInSight =
        pose.place === null ||
        (isInOpenRoom && door !== null && door.openness > 0) ||
        (ajar.get(pose.place) ?? 0) > 0;
      const distance = Math.hypot(
        group.position.x - camera.position.x,
        group.position.z - camera.position.z
      );
      group.visible = isInSight && distance > TOO_CLOSE;
      if (isInOpenRoom && pose.is_writing) isSomeoneWriting = true;
    }
  }

  function removeCharacter(group: THREE.Group) {
    scene.remove(group);
    disposeGroup(group, new Set(avatars.values()));
  }

  let sentPose = '';
  let sentAt = 0;
  function sendPose(now: number) {
    if (now - sentAt < POSE_MS || hall.doors.size === 0) return;
    const round = (value: number) => Math.round(value * 100) / 100;
    const doorGroup = insideId ? hall.doors.get(insideId)?.group : undefined;
    const position = doorGroup
      ? doorGroup.worldToLocal(visitor.position.clone())
      : visitor.position.clone();
    if (doorGroup) position.z += PASSAGE_LENGTH;
    const isAtDesk = isWriting && doorGroup !== undefined;
    const pose: Pose = {
      place: doorGroup ? insideId : null,
      x: round(isAtDesk ? DESK_FRONT.x : position.x),
      y: isAtDesk ? 0 : round(jump.height),
      z: round(isAtDesk ? DESK_FRONT.z : position.z),
      yaw: round(isAtDesk ? DESK_SPOT.rotationY : visitor.yaw - (doorGroup?.rotation.y ?? 0)),
      pitch: round(visitor.pitch),
      door: door?.isOpening ? door.userId : null,
      is_writing: isAtDesk,
      is_crouching: !isAtDesk && isCrouching()
    };
    const json = JSON.stringify(pose);
    if (json === sentPose) return;
    sentPose = json;
    sentAt = now;
    callbacks.onmove(pose);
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
    camera.position.y += jump.height - crouch * CROUCH_DEPTH;
    camera.rotation.set(visitor.pitch, visitor.yaw, 0);
    const share = THREE.MathUtils.smoothstep(deskView, 0, 1);
    // The desk is always seen the same: its parchment has to fit above the panel
    const extraFov = camera.aspect < 1 ? PORTRAIT_EXTRA_FOV : 0;
    const deskFov = DEFAULT_SETTINGS.fov + extraFov;
    camera.fov = THREE.MathUtils.lerp(settings.fov + extraFov, deskFov, share);
    camera.updateProjectionMatrix();
    if (deskView === 0 || !room) return;

    // Far enough to see the whole parchment, whose lower half would be behind the panel
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(deskFov / 2)) * camera.aspect;
    const distance = Math.max(0.8, 0.5 / halfWidth);
    const eye = room.desk.group.localToWorld(
      new THREE.Vector3(-0.05, 0.95 + distance * 0.85, 0.2 + distance * 0.5)
    );
    const look = room.desk.group
      .localToWorld(new THREE.Vector3(-0.05, 0.95, distance * 0.22))
      .sub(eye);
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
  });
  resizeObserver.observe(canvas);

  let lastFrame = performance.now();
  renderer.setAnimationLoop((now) => {
    // Capped: a tab coming back from the background shouldn't jump across the room
    const seconds = Math.max(0, Math.min((now - lastFrame) / 1000, 0.1));
    lastFrame = now;
    updateDoor(seconds);
    turnLeaves(seconds);
    if (!isWriting) walk(seconds);
    updateHeight(seconds);
    updateInside();
    sendPose(now);
    updateCamera(seconds);
    updateCharacters(seconds);
    const writer = isWriting ? 'us' : isSomeoneWriting ? 'someone else' : null;
    room?.desk.update(seconds, writer, reducedMotion.matches);
    if (!reducedMotion.matches) {
      room?.figures.forEach((figure, i) => {
        figure.rotation.y = (now / 1000 / STATUE_TURN_SECONDS) * 2 * Math.PI + i;
      });
    }
    renderer.render(scene, camera);
  });

  return {
    show,
    setSettings(newSettings: Settings) {
      settings = newSettings;
    },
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
      } else if (code === 'Space') {
        if (jump.height === 0) jump.speed = JUMP_SPEED;
      } else if (!(code in MOVE_KEYS) && code !== 'KeyC' && !code.startsWith('Shift')) {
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
      for (const { group } of characters.values()) removeCharacter(group);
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
