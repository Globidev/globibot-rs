// What the parkour of the arena looks like, for now in plain blocks. From the middle of the circuit
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas } from './furniture';
import { buildNeon, glow } from './living-room';
import { CLIMB_NAMES, climbLine, type Climbs } from './climb';
import { BRIDGE, PARKOUR_PIECES, shiftOf, SIGN, type Piece } from './parkour';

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

const PIXELS = { width: 1440, height: 800 };
const TOP_TIMES = 6;

function createSign() {
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  const board = glow(
    new THREE.PlaneGeometry(SIGN.right - SIGN.left - 0.1, SIGN.top - SIGN.bottom - 0.1),
    {
      map: texture
    }
  );
  board.position.set((SIGN.left + SIGN.right) / 2, (SIGN.bottom + SIGN.top) / 2, SIGN.z - 0.02);
  board.rotation.y = Math.PI;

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
      const [x, room] = [50 + course * 700, 640];
      context.fillStyle = '#4ade80';
      context.font = '900 60px system-ui, sans-serif';
      write(`🏆 ${name}`, x, 62, room, 'left');
      const best = climbs?.[course] ?? [];
      const lines = best.slice(0, TOP_TIMES).map((climb) => climbLine(climb, course));
      context.font = '700 52px system-ui, sans-serif';
      (lines.length > 0 ? lines : [['Nobody yet', '']]).forEach(([who, time], i) => {
        const y = 155 + i * 78;
        context.fillStyle = '#ffffff';
        write(who, x, y, room - 190, 'left');
        context.fillStyle = '#fde047';
        write(time, x + room, y, 170, 'right');
      });
    });
    context.fillStyle = '#14532d';
    context.fillRect(0, height - 150, width, 150);
    context.fillStyle = '#ffffff';
    context.font = '700 56px system-ui, sans-serif';
    const line = now.length > 0 ? `🧗 ${now.join('  ·  ')}` : '🧗 Nobody on it. Your turn?';
    write(line, width / 2, height - 75, width - 80, 'center');
    texture.needsUpdate = true;
  }
  show(null, []);
  return { board, show };
}

export function createParkourCourse() {
  const group = new THREE.Group();
  group.add(buildGlow(PARKOUR_PIECES.filter(({ moves, bottom }) => !moves && bottom > 3)));
  group.add(mergeBoxes(PARKOUR_PIECES.filter(({ moves }) => !moves).flatMap(buildPiece)));
  const moving = PARKOUR_PIECES.filter(({ moves }) => moves).map((piece) => {
    const mesh = new THREE.Group();
    mesh.add(mergeBoxes(buildPiece(piece)), buildGlow([piece]));
    group.add(mesh);
    return { piece, mesh };
  });
  // Over the first step, towards the paddock
  const sign = buildNeon('PARKOUR', 5, '#22c55e', '#ffffff');
  sign.position.set((BRIDGE.left + BRIDGE.right) / 2, BRIDGE.height + 2.9, BRIDGE.north);
  sign.rotation.y = Math.PI;
  group.add(sign);
  const times = createSign();
  group.add(times.board);
  return {
    group,
    showTimes: times.show,
    /** `now` is the time in seconds, the same for what people stand on */
    update(now: number) {
      for (const { piece, mesh } of moving) {
        const { x, z } = shiftOf(piece, now);
        mesh.position.set(x, 0, z);
      }
    }
  };
}
