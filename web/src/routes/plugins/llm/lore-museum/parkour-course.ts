// The parkour of the arena, with its signs and the UFO at the top. What each piece looks like is in
// `parkour-looks.ts`. From the middle of the circuit
import * as THREE from 'three';
import { buildDoner } from './accessories';
import { activityOf } from './arena';
import { atNight } from './city-life';
import { box, canvasTexture, mergeBoxes, newCanvas } from './furniture';
import { buildStageSigns, createLandmarks, LOOKS } from './parkour-looks';
import { buildNeon, cylinder, glow } from './living-room';
import { CLIMB_NAMES, climbLine, type Climbs } from './climb';
import { BRIDGE, GOAL, LEADER_SCREEN, PARKOUR_PIECES, shiftOf, SIGNS, type Piece } from './parkour';

const EDGE = 0.06;

/** With a light top, to see where to land */
function buildPiece({ left, right, north, south, bottom, top, color }: Piece): THREE.Object3D[] {
  const [x, z] = [(left + right) / 2, (north + south) / 2];
  const light = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex();
  return [
    box(
      [right - left, top - bottom - EDGE, south - north],
      [x, (top + bottom - EDGE) / 2, z],
      color
    ),
    box([right - left, EDGE, south - north], [x, top - EDGE / 2, z], light)
  ];
}

/** They glow from below, to be seen from the ground and to find the next one in the dark */
function buildGlow(pieces: Piece[]): THREE.InstancedMesh {
  const glows = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    pieces.length
  );
  const matrix = new THREE.Matrix4();
  pieces.forEach(({ left, right, north, south, bottom, color }, i) => {
    matrix.makeScale(right - left + 0.05, 0.07, south - north + 0.05);
    glows.setMatrixAt(i, matrix.setPosition((left + right) / 2, bottom, (north + south) / 2));
    glows.setColorAt(i, new THREE.Color(color));
  });
  glows.frustumCulled = false;
  return glows;
}

const PIXELS = { width: 1920, height: 800 };
const TOP_TIMES = 6;

function createSign() {
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  const boards = SIGNS.map(({ left, right, z, bottom, top }) => {
    const size = new THREE.PlaneGeometry(right - left - 0.1, top - bottom - 0.1);
    const board = glow(size, { map: texture });
    board.position.set((left + right) / 2, (bottom + top) / 2, z - 0.02);
    board.rotation.y = Math.PI;
    return board;
  });

  let shown = '';
  /** `climbers` are the ones on it now, with how high they are. No times with an older plugin */
  function show(climbs: Climbs | null, climbers: { name: string; height: number }[]) {
    const now = climbers
      .toSorted((a, b) => b.height - a.height)
      .slice(0, 4)
      .map(({ name, height }) => `${name} ${Math.round(height)} m`);
    const key = JSON.stringify([climbs, now]);
    if (key === shown) return;
    shown = key;
    const { width, height } = PIXELS;
    const write = (text: string, x: number, y: number, room: number, align: CanvasTextAlign) => {
      context.textAlign = align;
      context.fillText(text, x, y, room);
    };
    context.fillStyle = '#0b0b14';
    context.fillRect(0, 0, width, height);
    context.textBaseline = 'middle';
    CLIMB_NAMES.forEach((name, course) => {
      const [x, room] = [45 + course * 630, 570];
      context.fillStyle = COLOR;
      context.font = '900 58px system-ui, sans-serif';
      write(`${course === 2 ? '💀' : '🏆'} ${name}`, x, 62, room, 'left');
      const best = climbs?.[course] ?? [];
      const lines = best.slice(0, TOP_TIMES).map((climb) => climbLine(climb, course));
      const nobody = [{ name: 'Nobody yet', time: '', resets: '' }];
      context.font = '700 50px system-ui, sans-serif';
      (lines.length > 0 ? lines : nobody).forEach(({ name, time, resets }, i) => {
        const y = 155 + i * 78;
        const right = x + room - (course === 1 ? 100 : 0);
        context.fillStyle = '#ffffff';
        write(name, x, y, right - x - 185, 'left');
        context.fillStyle = '#fde047';
        write(time, right, y, 170, 'right');
        context.fillStyle = '#9ca3af';
        write(resets, x + room, y, 88, 'right');
      });
    });
    context.fillStyle = '#7c2d12';
    context.fillRect(0, height - 150, width, 150);
    context.fillStyle = '#ffffff';
    context.font = '700 56px system-ui, sans-serif';
    const line = now.length > 0 ? `🧗 ${now.join('  ·  ')}` : '🧗 Nobody on it. Your turn?';
    write(line, width / 2, height - 75, width - 80, 'center');
    texture.needsUpdate = true;
  }
  show(null, []);
  return { boards, show };
}

const COLOR = activityOf('Parkour').color;

/** The screen above the lower sign, see `updateLeaderCam` in `scene.ts` */
function createLeaderScreen() {
  const { left, right, z, bottom, top } = LEADER_SCREEN;
  const [width, height] = [right - left, top - bottom];
  const face = (tall: number, y: number, material: THREE.MeshBasicMaterialParameters, out = 0) => {
    const mesh = glow(new THREE.PlaneGeometry(width, tall), material);
    mesh.position.set((left + right) / 2, y, z - 0.02 - out);
    mesh.rotation.y = Math.PI;
    return mesh;
  };
  const picture = face(height, (bottom + top) / 2, { color: 0xffffff });
  const { canvas, context } = newCanvas(1024, 72);
  const texture = canvasTexture(canvas);
  const caption = face((width * 72) / 1024, bottom + (width * 36) / 1024, { map: texture }, 0.02);

  const { canvas: idleCanvas, context: idle } = newCanvas(1024, 576);
  idle.fillStyle = '#111827';
  idle.fillRect(0, 0, 1024, 576);
  idle.textAlign = 'center';
  idle.fillStyle = COLOR;
  idle.font = '900 84px system-ui, sans-serif';
  idle.fillText('LEADER CAM', 512, 250);
  idle.fillStyle = '#d1d5db';
  idle.font = '600 46px system-ui, sans-serif';
  idle.fillText('What the highest climber sees', 512, 335);
  const idleTexture = canvasTexture(idleCanvas);

  let shown = '';
  /** Null when nobody climbs */
  function show(leader: { name: string; height: number; seen: THREE.Texture } | null) {
    const material = picture.material as THREE.MeshBasicMaterial;
    const map = leader?.seen ?? idleTexture;
    if (material.map !== map) {
      material.needsUpdate = material.map === null;
      material.map = map;
    }
    caption.visible = leader !== null;
    const line = leader ? `${Math.round(leader.height)} m` : '';
    if (!leader || `${leader.name} ${line}` === shown) return;
    shown = `${leader.name} ${line}`;
    context.fillStyle = '#0b0b14';
    context.fillRect(0, 0, 1024, 72);
    context.textBaseline = 'middle';
    context.font = '800 44px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillStyle = '#ef4444';
    context.fillText('● LIVE', 24, 38);
    context.fillStyle = '#ffffff';
    context.fillText(leader.name, 200, 38, 620);
    context.textAlign = 'right';
    context.fillStyle = COLOR;
    context.fillText(line, 1000, 38);
    texture.needsUpdate = true;
  }
  show(null);
  return { parts: [picture, caption], show };
}

const GRAB_SECONDS = 8;

/** The UFO that the butler denies, and the doner it's after. Whoever climbs up there gets it */
function createGoal() {
  const lights = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * 2 * Math.PI;
    const light = glow(new THREE.BoxGeometry(0.4, 0.4, 0.4), {
      color: [0xff4d6d, 0xffd166, 0x4cc9f0][i % 3]
    });
    light.position.set(Math.cos(angle) * 3.7, 0, Math.sin(angle) * 3.7);
    return light;
  });
  const dome = glow(new THREE.SphereGeometry(1.5, 20, 10, 0, 2 * Math.PI, 0, Math.PI / 2), {
    color: 0x7dffd0
  });
  dome.position.y = 0.7;
  const saucer = new THREE.Group();
  saucer.add(
    atNight(
      [
        cylinder(2, 3.8, 0.8, [0, 0.4, 0], 0x9aa5b8),
        cylinder(3.8, 1.7, 0.7, [0, -0.35, 0], 0x6b7487)
      ],
      1.3
    ),
    dome,
    ...lights
  );
  const FLIES_AT = 7.5;
  const beam = glow(new THREE.CylinderGeometry(1.2, 2.2, FLIES_AT + 0.7, 24, 1, true), {
    color: 0x7dffb0,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  beam.position.y = (FLIES_AT - 1.9) / 2;
  const doner = new THREE.Group();
  const model = atNight([buildDoner()], 1.6);
  // Around its middle
  model.position.y = -0.13 * 6;
  model.scale.setScalar(6);
  doner.add(model);
  const group = new THREE.Group();
  group.position.set(GOAL.x, GOAL.height, GOAL.z);
  group.add(saucer, beam, doner);
  let takenAt = -Infinity;
  return {
    group,
    /** The next one is on its way */
    grab: (now: number) => (takenAt = now),
    update(now: number) {
      saucer.position.y = FLIES_AT + 0.2 * Math.sin(now * 1.3);
      saucer.rotation.y = (now * 0.8) % (2 * Math.PI);
      // Down from it
      const share = THREE.MathUtils.smoothstep(now - takenAt, GRAB_SECONDS - 3, GRAB_SECONDS);
      doner.visible = share > 0;
      doner.position.y = (1 - share) * (FLIES_AT - 1) + 0.12 * Math.sin(now * 2);
      doner.rotation.set(0.25, (now * 1.4) % (2 * Math.PI), 0);
    }
  };
}

export function createParkourCourse() {
  const group = new THREE.Group();
  group.add(buildGlow(PARKOUR_PIECES.filter(({ moves, bottom }) => !moves && bottom > 3)));
  const still = PARKOUR_PIECES.filter(({ moves }) => !moves);
  // The stairs and the signs are lit by the lamps around them, the rest is too high for that
  group.add(mergeBoxes(still.filter((piece) => !LOOKS.has(piece)).flatMap(buildPiece)));
  group.add(atNight(still.flatMap((piece) => LOOKS.get(piece)?.() ?? [])));
  const landmarks = createLandmarks();
  group.add(landmarks.group, ...buildStageSigns());
  const moving = PARKOUR_PIECES.filter(({ moves }) => moves).map((piece) => {
    const mesh = new THREE.Group();
    mesh.add(atNight([LOOKS.get(piece)!()]), buildGlow([piece]));
    group.add(mesh);
    return { piece, mesh };
  });
  // Over the first step, towards the paddock
  const sign = buildNeon('PARKOUR', 5, COLOR, '#ffffff');
  sign.position.set((BRIDGE.left + BRIDGE.right) / 2, BRIDGE.height + 2.9, BRIDGE.north);
  sign.rotation.y = Math.PI;
  group.add(sign);
  const times = createSign();
  const leaderScreen = createLeaderScreen();
  group.add(...times.boards, ...leaderScreen.parts);
  const goal = createGoal();
  group.add(goal.group);
  return {
    group,
    grab: goal.grab,
    showTimes: times.show,
    leaderScreen,
    /** `now` is the time in seconds, the same for what people stand on */
    update(now: number) {
      goal.update(now);
      landmarks.update(now);
      for (const { piece, mesh } of moving) {
        const { x, z } = shiftOf(piece, now);
        mesh.position.set(x, 0, z);
      }
    }
  };
}
