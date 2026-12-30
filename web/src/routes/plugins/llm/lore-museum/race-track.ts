// What the circuit of the arena looks like: its track, barriers and boost pads, the arch over the
// line, and the ghost of the best lap. All of it from the middle of the circuit
import * as THREE from 'three';
import {
  BARRIER_HEIGHT,
  BARRIER_WIDTH,
  BOOST_PADS,
  HALF_WIDTH,
  PIT_GATE,
  START,
  TRACK
} from './circuit';
import { box, canvasTexture, mergeBoxes, newCanvas, repeated, setTarget } from './furniture';
import { formatTime, ghostAt, gridSpot, type BestLaps, type RaceNow } from './grand-prix';
import { glow } from './living-room';
import { ITEM_BOXES, itemAt, type Item, type ItemKind } from './kart-items';
import { buildVehicle, KART } from './vehicles';

const HEIGHT = 4.2;
const BANNER = { height: 2, width: 12 };
const KERB_WIDTH = 0.55;

export function createRaceTrack() {
  const group = new THREE.Group();
  const arch = new THREE.Group();
  arch.position.set(START.x, 0, START.z);
  const { canvas, context } = newCanvas(1536, 256);
  const texture = canvasTexture(canvas);
  const banners = [-1, 1].map((side) => {
    const banner = glow(new THREE.PlaneGeometry(BANNER.width, BANNER.height), { map: texture });
    banner.position.set(side * 0.16, HEIGHT + BANNER.height / 2, 0);
    banner.rotation.y = (side * Math.PI) / 2;
    return banner;
  });
  arch.add(
    mergeBoxes([
      ...[-1, 1].map((side) =>
        box([0.3, HEIGHT, 0.3], [0, HEIGHT / 2, side * (BANNER.width / 2 - 0.2)], 0x18181b)
      ),
      box(
        [0.3, BANNER.height + 0.14, BANNER.width + 0.14],
        [0, HEIGHT + BANNER.height / 2, 0],
        0x18181b
      )
    ]),
    ...banners
  );
  // Seen from the paddock too
  const board = glow(new THREE.PlaneGeometry(BANNER.width, BANNER.height), { map: texture });
  board.position.set(START.x + 12, HEIGHT + BANNER.height / 2, START.z + 5.2);
  board.rotation.y = Math.PI;
  const boardBack = mergeBoxes([
    box(
      [BANNER.width + 0.2, BANNER.height + 0.2, 0.2],
      [START.x + 12, HEIGHT + BANNER.height / 2, START.z + 5.32],
      0x18181b
    ),
    ...[-5, 5].map((x) =>
      box([0.2, HEIGHT, 0.2], [START.x + 12 + x, HEIGHT / 2, START.z + 5.32], 0x18181b)
    )
  ]);
  setTarget(arch, { type: 'race' });
  group.add(arch, board, boardBack, createTrack(), ...createKerbs(), createBarriers());
  group.add(createLine(), createGrid(), createPads());
  const boxes = createItemBoxes();
  group.add(boxes);
  const thrown = new Map<number, THREE.Object3D>();
  const models: Record<ItemKind, THREE.Object3D> = { banana: buildPeel(), shell: buildShell() };

  let shown = '';
  let ghost: ReturnType<typeof buildVehicle> | null = null;

  function buildGhost() {
    const built = buildVehicle(KART, 0xffffff, null);
    built.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.material = new THREE.MeshBasicMaterial({
        color: 0x9fe8ff,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      object.raycast = () => {};
    });
    group.add(built.group);
    return built;
  }

  function drawBanner(race: RaceNow | null, bestLaps: BestLaps) {
    const isOn = race !== null && race.phase !== 'ready';
    const title = isOn ? (race.phase === 'over' ? 'RESULTS' : 'RACE') : 'BEST LAPS';
    const lines = isOn
      ? race.racers.map(({ member, total_ms, laps_ms }, i) => {
          const time = total_ms === null ? `lap ${laps_ms.length + 1}` : formatTime(total_ms);
          return `${i + 1}. ${member.username}  ${time}`;
        })
      : (bestLaps[KART]?.best ?? []).map(
          ({ member, ms }, i) => `${i + 1}. ${member.username}  ${formatTime(ms)}`
        );
    const json = JSON.stringify([title, lines]);
    if (json === shown) return;
    shown = json;
    context.fillStyle = '#0a0a0a';
    context.fillRect(0, 0, 1536, 256);
    // The flag, on both ends
    for (let i = 0; i < 32; i++) {
      const [column, row] = [i % 4, Math.floor(i / 4)];
      context.fillStyle = (column + row) % 2 === 0 ? '#ffffff' : '#18181b';
      context.fillRect(column * 32, row * 32, 32, 32);
      context.fillRect(1408 + column * 32, row * 32, 32, 32);
    }
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#facc15';
    context.font = '900 84px system-ui, sans-serif';
    context.fillText(lines.length > 0 ? title : 'MOVIE NIGHT KARTING', 768, 58, 1200);
    context.fillStyle = '#ffffff';
    context.font = '600 48px system-ui, sans-serif';
    // Two by two
    lines
      .slice(0, 4)
      .forEach((text, i) =>
        context.fillText(text, 458 + (i % 2) * 620, 138 + Math.floor(i / 2) * 68, 590)
      );
    texture.needsUpdate = true;
  }

  return {
    group,
    show: drawBanner,
    /** `hasItems` when there's something to get from the boxes */
    showItems(items: Item[], hasItems: boolean, now: number) {
      boxes.visible = hasItems;
      for (const box of boxes.children) box.rotation.y = now / 700;
      const places = new Map(items.map((item) => [item.id, itemAt(item, now)]));
      for (const [id, model] of thrown) {
        if (places.get(id)) continue;
        // Their geometry is shared
        group.remove(model);
        thrown.delete(id);
      }
      for (const { id, kind } of items) {
        const at = places.get(id);
        if (!at) continue;
        let model = thrown.get(id);
        if (!model) {
          model = models[kind].clone();
          thrown.set(id, model);
          group.add(model);
        }
        model.position.set(at.x, 0.03, at.z);
        model.rotation.y = kind === 'shell' ? now / 60 : id;
      }
    },
    /** The ghost is `share` of the way through its lap */
    update(ghostLap: { path: number[]; share: number } | null) {
      const at = ghostLap && ghostAt(ghostLap.path, ghostLap.share);
      if (at) ghost ??= buildGhost();
      if (!ghost) return;
      ghost.group.visible = at !== null;
      if (!at) return;
      ghost.group.position.set(at.x, 0, at.z);
      ghost.group.rotation.y = at.heading;
    }
  };
}

/** `aside` to the right of the track, for each of its points, all the way around */
function besides(aside: number) {
  return TRACK.map((point, i) => {
    const [before, after] = [TRACK.at(i - 1)!, TRACK[(i + 1) % TRACK.length]];
    const [dx, dz] = [after.x - before.x, after.z - before.z];
    const length = Math.hypot(dx, dz);
    return { x: point.x - (dz / length) * aside, z: point.z + (dx / length) * aside };
  });
}

/** Flat, all around the circuit. Its picture repeats every `every` meters */
function ribbon(left: number, right: number, y: number, every: number): THREE.BufferGeometry {
  const [inner, outer] = [besides(left), besides(right)];
  let along = 0;
  const points = [...TRACK.keys(), 0].map((i, k) => {
    if (k > 0) {
      const [a, b] = [TRACK[k - 1], TRACK[i]];
      along += Math.hypot(b.x - a.x, b.z - a.z);
    }
    return { l: inner[i], r: outer[i], v: along / every };
  });
  const geometry = new THREE.BufferGeometry();
  const set = (name: string, values: number[], size: number) =>
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  const flat = points.flatMap(({ l, r }) => [l.x, y, l.z, r.x, y, r.z]);
  set('position', flat, 3);
  const ups = points.flatMap(() => [0, 1, 0, 0, 1, 0]);
  set('normal', ups, 3);
  const pictures = points.flatMap(({ v }) => [0, v, 1, v]);
  set('uv', pictures, 2);
  geometry.setIndex(
    points
      .slice(1)
      .flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2])
  );
  return geometry;
}

function createTrack(): THREE.Mesh {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = '#3f4148';
  context.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const shade = 50 + Math.random() * 45;
    context.fillStyle = `rgb(${shade} ${shade} ${shade + 6})`;
    context.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Rubber, where everyone drives
  context.fillStyle = 'rgb(0 0 0 / 0.16)';
  context.fillRect(70, 0, 34, 256);
  context.fillRect(152, 0, 34, 256);
  const track = new THREE.Mesh(
    ribbon(-HALF_WIDTH, HALF_WIDTH, 0.02, 9),
    new THREE.MeshStandardMaterial({ map: repeated(canvas), roughness: 0.85 })
  );
  track.userData.isFloor = true;
  return track;
}

function createKerbs(): THREE.Mesh[] {
  const { canvas, context } = newCanvas(8, 64);
  context.fillStyle = '#f4f4f5';
  context.fillRect(0, 0, 8, 64);
  context.fillStyle = '#dc2626';
  context.fillRect(0, 0, 8, 32);
  const map = repeated(canvas);
  return [-1, 1].map((side) => {
    const [a, b] = [side * HALF_WIDTH, side * (HALF_WIDTH - KERB_WIDTH)].toSorted((x, y) => x - y);
    const kerb = new THREE.Mesh(
      ribbon(a, b, 0.03, 2.4),
      new THREE.MeshStandardMaterial({ map, roughness: 0.7 })
    );
    kerb.raycast = () => {};
    return kerb;
  });
}

/** Blocks of red and white plastic on both sides, but not at the gate */
function createBarriers(): THREE.InstancedMesh {
  const LENGTH = 1.2;
  const blocks = [-1, 1].flatMap((side) => {
    const line = besides(side * (HALF_WIDTH + BARRIER_WIDTH / 2));
    // How far the next block is from the point we're at
    let left = 0;
    return line.flatMap((from, i) => {
      const to = line[(i + 1) % line.length];
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const heading = Math.atan2(to.x - from.x, to.z - from.z);
      const placed = [];
      for (; left < length; left += LENGTH) {
        const share = left / length;
        const x = from.x + (to.x - from.x) * share;
        const z = from.z + (to.z - from.z) * share;
        const isInGate = x > PIT_GATE.left && x < PIT_GATE.right && z < START.z;
        if (!isInGate) placed.push({ x, z, heading });
      }
      left -= length;
      return placed;
    });
  });
  const shape = new THREE.Shape(
    [
      [-0.3, 0],
      [0.3, 0],
      [0.22, 0.28],
      [0.13, BARRIER_HEIGHT],
      [-0.13, BARRIER_HEIGHT],
      [-0.22, 0.28]
    ].map(([x, y]) => new THREE.Vector2(x, y))
  );
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: LENGTH - 0.05, bevelEnabled: false });
  geometry.translate(0, 0, -LENGTH / 2);
  const barriers = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({ roughness: 0.5 }),
    blocks.length
  );
  const matrix = new THREE.Matrix4();
  blocks.forEach(({ x, z, heading }, i) => {
    barriers.setMatrixAt(i, matrix.makeRotationY(heading).setPosition(x, 0, z));
    barriers.setColorAt(i, new THREE.Color(i % 2 === 0 ? 0xdc2626 : 0xf4f4f5));
  });
  barriers.frustumCulled = false;
  barriers.raycast = () => {};
  return barriers;
}

/** Black and white squares on the floor */
function createLine(): THREE.Mesh {
  const { canvas, context } = newCanvas(32, 256);
  for (let i = 0; i < 128; i++) {
    const [column, row] = [i % 4, Math.floor(i / 4)];
    context.fillStyle = (column + row) % 2 === 0 ? '#f4f4f5' : '#18181b';
    context.fillRect(column * 8, row * 8, 8, 8);
  }
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 2 * (HALF_WIDTH - KERB_WIDTH)),
    new THREE.MeshStandardMaterial({ map: canvasTexture(canvas), roughness: 0.7 })
  );
  line.rotation.x = -Math.PI / 2;
  line.position.set(START.x, 0.035, START.z);
  line.raycast = () => {};
  return line;
}

/** Where karts wait */
function createGrid(): THREE.Mesh {
  const white = Array.from({ length: 12 }, (_, i) => gridSpot(i)).flatMap(({ x, z }) => [
    box([0.1, 0.01, 1.9], [x + 1.15, 0.03, z], 0xffffff),
    ...[-0.95, 0.95].map((side) => box([0.7, 0.01, 0.1], [x + 0.85, 0.03, z + side], 0xffffff))
  ]);
  const grid = mergeBoxes(white);
  grid.raycast = () => {};
  return grid;
}

/** Across the track, like a gate. Everyone gets one of each there, whichever way they go through */
function createItemBoxes(): THREE.Group {
  const { canvas, context } = newCanvas(128, 128);
  const rainbow = context.createLinearGradient(0, 0, 128, 128);
  ['#f472b6', '#facc15', '#4ade80', '#38bdf8'].forEach((color, i) =>
    rainbow.addColorStop(i / 3, color)
  );
  context.fillStyle = rainbow;
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 10;
  context.strokeRect(5, 5, 118, 118);
  context.fillStyle = '#ffffff';
  context.font = '900 92px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('?', 64, 70);
  const map = canvasTexture(canvas);
  const boxes = new THREE.Group();
  for (const aside of [-3, -1, 1, 3]) {
    const size = 0.75;
    const item = glow(new THREE.BoxGeometry(size, size, size), {
      map,
      transparent: true,
      opacity: 0.8
    });
    const { x, z, heading } = ITEM_BOXES;
    item.position.set(x + Math.cos(heading) * aside, 0.75, z - Math.sin(heading) * aside);
    boxes.add(item);
  }
  return boxes;
}

/** A banana that someone ate: its skin, on all fours */
function buildPeel(): THREE.Object3D {
  const YELLOW = 0xfde047;
  const flaps = [0, 1, 2, 3].map((i) => {
    const flap = part(new THREE.SphereGeometry(0.3, 10, 6), YELLOW);
    const angle = (i * Math.PI) / 2;
    // Long and flat, down to the ground
    flap.scale.set(0.5, 0.2, 1.15);
    flap.rotation.set(0.45, angle, 0, 'YXZ');
    flap.position.set(Math.sin(angle) * 0.3, 0.16, Math.cos(angle) * 0.3);
    return flap;
  });
  const top = part(new THREE.ConeGeometry(0.2, 0.5, 10), YELLOW, 0.46);
  const stem = part(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 8), 0x713f12, 0.7);
  return new THREE.Group().add(...flaps, top, stem);
}

function buildShell(): THREE.Object3D {
  const top = new THREE.SphereGeometry(0.42, 16, 8, 0, 2 * Math.PI, 0, Math.PI / 2);
  const rim = new THREE.TorusGeometry(0.42, 0.08, 8, 20).rotateX(Math.PI / 2);
  // For its spinning to be seen
  const spots = [0, 1, 2, 3].map((i) => {
    const spot = part(new THREE.SphereGeometry(0.12, 8, 6), 0x86efac, 0.42);
    const angle = (i * Math.PI) / 2;
    spot.position.x = Math.sin(angle) * 0.3;
    spot.position.z = Math.cos(angle) * 0.3;
    return spot;
  });
  return new THREE.Group().add(
    part(top, 0x16a34a, 0.2),
    part(rim, 0xf4f4f5, 0.2),
    part(new THREE.CylinderGeometry(0.36, 0.28, 0.16, 16), 0xfde68a, 0.1),
    ...spots
  );
}

/** Of an item. The pointer goes through it */
function part(geometry: THREE.BufferGeometry, color: number, y = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.35 }));
  mesh.position.y = y;
  mesh.raycast = () => {};
  return mesh;
}

function createPads(): THREE.Group {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = '#0e7490';
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = '#a5f3fc';
  context.lineWidth = 14;
  for (const y of [44, 82, 120]) {
    context.beginPath();
    context.moveTo(18, y);
    context.lineTo(64, y - 34);
    context.lineTo(110, y);
    context.stroke();
  }
  const map = canvasTexture(canvas);
  const pads = new THREE.Group();
  for (const { x, z, heading } of BOOST_PADS) {
    const pad = glow(new THREE.PlaneGeometry(2.2, 2.6).rotateX(-Math.PI / 2), { map });
    pad.position.set(x, 0.034, z);
    pad.rotation.y = heading;
    pads.add(pad);
  }
  return pads;
}
