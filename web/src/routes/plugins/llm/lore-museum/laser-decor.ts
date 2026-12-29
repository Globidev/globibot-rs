// What makes the hall of the laser tag look like one of the 2000s: a carpet that glows under black
// light, haze, painted walls, barrels of slime, and posts of the starboard. Nothing here is solid
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, newCanvas } from './furniture';
import { buildStarred } from './gallery';
import {
  BRIEFING,
  HALF_HALL,
  HALL_HEIGHT,
  PIECES,
  POSTER_SPOTS,
  topOf,
  type Piece
} from './laser-hall';
import { cylinder, glow, place } from './living-room';
import { fitIn, picksOfTheDay, shuffled, type StarboardPost } from './starboard';

const NEON = ['#39ff14', '#ff2bd6', '#22d3ee', '#ffe600', '#ff7a18', '#a855f7'];
const DAY_MS = 24 * 3600 * 1000;
/** From 0 to 1, always the same for a text */
const chance = (text: string) => shuffled(text) / 0xffffffff;

/** Squiggles, triangles and confetti, which go on from one tile to the next */
function paintCarpet(): THREE.Texture {
  const SIZE = 1024;
  const { canvas, context } = newCanvas(SIZE, SIZE);
  context.fillStyle = '#0a0618';
  context.fillRect(0, 0, SIZE, SIZE);
  context.lineCap = context.lineJoin = 'round';
  for (let i = 0; i < 110; i++) {
    const pick = (what: string) => chance(`${what} ${i}`);
    context.strokeStyle = context.fillStyle = NEON[i % NEON.length];
    context.lineWidth = 9;
    const [x, y, turn] = [pick('x') * SIZE, pick('y') * SIZE, pick('turn') * 2 * Math.PI];
    const size = 26 + 30 * pick('size');
    for (const [dx, dy] of [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy]))) {
      context.save();
      context.translate(x + dx * SIZE, y + dy * SIZE);
      context.rotate(turn);
      context.beginPath();
      if (i % 5 === 0) {
        for (let t = -2; t <= 2; t += 0.1) context.lineTo(t * size, 0.45 * size * Math.sin(t * 5));
        context.stroke();
      } else if (i % 5 === 1) {
        context.moveTo(0, -size * 0.7);
        context.lineTo(size * 0.65, size * 0.5);
        context.lineTo(-size * 0.65, size * 0.5);
        context.closePath();
        context.stroke();
      } else if (i % 5 === 2) {
        context.arc(0, 0, size * 0.45, 0, 1.5 * Math.PI);
        context.stroke();
      } else {
        context.arc(0, 0, 5 + 6 * pick('dot'), 0, 2 * Math.PI);
        context.fill();
      }
      context.restore();
    }
  }
  const texture = canvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** On the ground of the hall and of the briefing room, on everything upstairs and on the ramps */
export function buildCarpet(): THREE.Mesh {
  const METERS = 7;
  const flat = (piece: Omit<Piece, 'kind'>, y: number) => {
    const { left, right, north, south } = piece;
    const corners = [
      [left, north],
      [left, south],
      [right, south],
      [right, north]
    ];
    const geometry = new THREE.BufferGeometry();
    const positions = corners.flatMap(([x, z]) => [x, topOf(piece as Piece, x) + y, z]);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const uvs = corners.flatMap(([x, z]) => [x / METERS, -z / METERS]);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    return geometry;
  };
  const { x, z } = HALF_HALL;
  const parts = [
    flat({ left: -x, right: x, north: -z, south: z, bottom: 0, top: 0 }, 0),
    flat({ ...BRIEFING, bottom: 0, top: 0 }, 0),
    ...PIECES.filter(({ kind }) => kind === 'slab' || kind === 'ramp').map((it) => flat(it, 0.008))
  ];
  const map = paintCarpet();
  const carpet = new THREE.Mesh(
    mergeGeometries(parts),
    // It's what glows the most in there
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.42,
      roughness: 0.95
    })
  );
  for (const part of parts) part.dispose();
  carpet.userData.isFloor = true;
  return carpet;
}

const CELL = { width: 512, height: 384, columns: 4, rows: 2 };
type Paint = (context: CanvasRenderingContext2D) => void;
const shine = (context: CanvasRenderingContext2D, color: string, blur = 22) => {
  context.strokeStyle = context.fillStyle = context.shadowColor = color;
  context.shadowBlur = blur;
};
const path = (context: CanvasRenderingContext2D, points: [number, number][]) => {
  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
};
// Each around its middle, 512 by 384
const MURALS: Paint[] = [
  // Thrown paint
  (context) => {
    for (let i = 0; i < 70; i++) {
      const pick = (what: string) => chance(`splash ${what} ${i}`);
      shine(context, NEON[i % 5], 8);
      const [turn, far] = [pick('turn') * 2 * Math.PI, pick('far') ** 0.7];
      const size = i < 6 ? 34 + 18 * pick('size') : 3 + 13 * pick('size') * (1.2 - far);
      context.beginPath();
      context.arc(200 * far * Math.cos(turn), 140 * far * Math.sin(turn), size, 0, 2 * Math.PI);
      context.fill();
    }
  },
  // An alien
  (context) => {
    shine(context, '#39ff14');
    context.beginPath();
    context.moveTo(0, 160);
    context.bezierCurveTo(-70, 120, -130, 20, -110, -60);
    context.bezierCurveTo(-90, -180, 90, -180, 110, -60);
    context.bezierCurveTo(130, 20, 70, 120, 0, 160);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#0a0618';
    for (const side of [-1, 1]) {
      context.beginPath();
      context.ellipse(side * 52, -10, 24, 50, side * 0.5, 0, 2 * Math.PI);
      context.fill();
    }
    context.fillRect(-20, 104, 40, 6);
  },
  // Lightning
  (context) => {
    for (const [x, color] of [
      [-140, '#22d3ee'],
      [0, '#ffe600'],
      [140, '#ff2bd6']
    ] as const) {
      shine(context, color);
      path(context, [
        [x + 30, -160],
        [x - 50, 20],
        [x - 5, 20],
        [x - 30, 160],
        [x + 55, -40],
        [x + 8, -40],
        [x + 62, -160]
      ]);
      context.fill();
    }
  },
  // A planet
  (context) => {
    shine(context, '#ff7a18');
    context.beginPath();
    context.arc(0, 0, 96, 0, 2 * Math.PI);
    context.fill();
    shine(context, '#22d3ee');
    context.lineWidth = 12;
    context.beginPath();
    context.ellipse(0, 0, 200, 46, -0.3, -0.35, Math.PI + 0.35);
    context.stroke();
    for (let i = 0; i < 26; i++) {
      shine(context, '#ffffff', 6);
      const [x, y] = [chance(`star x ${i}`) - 0.5, chance(`star y ${i}`) - 0.5];
      context.fillRect(x * 460, y * 340, 5, 5);
    }
  },
  // The sun over a grid
  (context) => {
    shine(context, '#ff2bd6');
    context.beginPath();
    context.arc(0, 20, 120, Math.PI, 0);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#0a0618';
    for (const y of [-52, -24, 2]) context.fillRect(-130, y, 260, 8);
    shine(context, '#22d3ee', 10);
    context.lineWidth = 4;
    for (let i = -6; i <= 6; i++) {
      path(context, [
        [i * 22, 24],
        [i * 40, 160]
      ]);
      context.stroke();
    }
    for (const y of [24, 40, 66, 104, 158]) {
      path(context, [
        [-240, y],
        [240, y]
      ]);
      context.stroke();
    }
  },
  // Zap!
  (context) => {
    shine(context, '#ffe600');
    path(
      context,
      Array.from({ length: 28 }, (_, i): [number, number] => {
        const [far, turn] = [i % 2 ? 0.66 : 1, (i / 28) * 2 * Math.PI];
        return [220 * far * Math.cos(turn), 160 * far * Math.sin(turn)];
      })
    );
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#d6006f';
    context.font = 'italic 900 124px system-ui, sans-serif';
    context.fillText('ZAP!', -6, 6, 290);
  },
  // Shapes
  (context) => {
    context.lineWidth = 12;
    shine(context, '#a855f7');
    context.strokeRect(-190, -110, 150, 150);
    shine(context, '#39ff14');
    path(context, [
      [30, -140],
      [190, 100],
      [-90, 120]
    ]);
    context.closePath();
    context.stroke();
    shine(context, '#ff7a18');
    context.beginPath();
    context.arc(120, -50, 74, 0, 2 * Math.PI);
    context.stroke();
    shine(context, '#22d3ee');
    path(
      context,
      Array.from({ length: 9 }, (_, i) => [-210 + i * 52, i % 2 ? 150 : 110])
    );
    context.stroke();
  },
  // The one everyone is afraid of
  (context) => {
    shine(context, '#22d3ee');
    context.font = '190px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    context.fillText('🐦', 0, -30);
    shine(context, '#ff2bd6', 12);
    context.font = 'italic 900 76px system-ui, sans-serif';
    context.fillText('PEW PEW', 0, 132, 460);
  }
];

function paintMurals(): THREE.Texture {
  const { width, height, columns, rows } = CELL;
  const { canvas, context } = newCanvas(width * columns, height * rows);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  MURALS.forEach((paint, i) => {
    context.save();
    context.beginPath();
    context.rect((i % columns) * width, Math.floor(i / columns) * height, width, height);
    context.clip();
    context.translate(((i % columns) + 0.5) * width, (Math.floor(i / columns) + 0.5) * height);
    paint(context);
    context.restore();
  });
  return canvasTexture(canvas);
}

type Panel = { x: number; y: number; z: number; rotationY: number; width: number };
const RATIO = CELL.height / CELL.width;
const OFF_WALL = 0.012;

/** Where the walls are painted: both sides of the long ones, and around the hall */
function muralPanels(): Panel[] {
  const onPieces = PIECES.filter(({ kind }) => kind === 'wall').flatMap((piece): Panel[] => {
    const { left, right, north, south, bottom, top } = piece;
    const isAlongX = right - left > south - north;
    const length = Math.max(right - left, south - north);
    if (length < 1.9) return [];
    const count = Math.max(1, Math.floor(length / ((top - bottom - 0.2) / RATIO)));
    const width = Math.min(length / count, (top - bottom) / RATIO) - 0.25;
    const y = (bottom + top) / 2;
    return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * length).flatMap(
      (along) =>
        [-1, 1].map((side) => {
          const [x, z] = [(left + right) / 2, (north + south) / 2];
          return isAlongX
            ? {
                ...{ x: x + along, y, z: side < 0 ? north - OFF_WALL : south + OFF_WALL },
                ...{ rotationY: side < 0 ? Math.PI : 0, width }
              }
            : {
                ...{ x: side < 0 ? left - OFF_WALL : right + OFF_WALL, y, z: z + along },
                ...{ rotationY: (side * Math.PI) / 2, width }
              };
        })
    );
  });
  const { x: halfX, z: halfZ } = HALF_HALL;
  const width = 3.4;
  const around = [-1, 1].flatMap((side) => [
    ...[-32, -26, -20, -14, -8, -2, 4, 10, 16, 22, 28].map((x) => ({
      ...{ x, y: 1.5, z: side * (halfZ - OFF_WALL), rotationY: side < 0 ? 0 : Math.PI, width }
    })),
    ...[-20, -15, -10, 10, 15, 20].map((z) => ({
      ...{ x: side * (halfX - OFF_WALL), y: 1.5, z, rotationY: (-side * Math.PI) / 2, width }
    }))
  ]);
  const isFree = (panel: Panel) =>
    POSTER_SPOTS.every(({ x, y, z }) => Math.hypot(x - panel.x, y - panel.y, z - panel.z) > 3.1);
  return [...onPieces, ...around.filter(isFree)];
}

export function buildMurals(): THREE.Mesh {
  const parts = muralPanels().map(({ x, y, z, rotationY, width }, i) => {
    const geometry = new THREE.PlaneGeometry(width, width * RATIO);
    // Never the same one next to each other
    const mural = (i * 3 + Math.floor(i / 8)) % MURALS.length;
    const { uv } = geometry.attributes;
    for (let k = 0; k < uv.count; k++) {
      const row = CELL.rows - 1 - Math.floor(mural / CELL.columns);
      uv.setXY(
        k,
        ((mural % CELL.columns) + uv.getX(k)) / CELL.columns,
        (row + uv.getY(k)) / CELL.rows
      );
    }
    return geometry.rotateY(rotationY).translate(x, y, z);
  });
  const murals = glow(mergeGeometries(parts), {
    map: paintMurals(),
    // Paint, not lamps: opponents have to stand out
    color: 0x8a8a9a,
    transparent: true,
    depthWrite: false
  });
  for (const part of parts) part.dispose();
  return murals;
}

/** As many as fit where a crate is, as high as it is: what's solid is still the crate */
const barrelsOf = ({ left, right, north, south, bottom, top }: Piece) => {
  const [width, depth] = [right - left, south - north];
  const across = Math.min(width, depth, 0.7);
  const [columns, rows] = [width, depth].map((size) => Math.max(1, Math.round(size / across)));
  const radius = Math.min(width / columns, depth / rows) / 2;
  return Array.from({ length: columns * rows }, (_, i) => ({
    x: left + ((i % columns) + 0.5) * (width / columns),
    z: north + (Math.floor(i / columns) + 0.5) * (depth / rows),
    ...{ bottom, height: top - bottom, radius }
  }));
};

/** Of slime. `bodies` are to be merged with the walls */
export function buildBarrels() {
  const barrels = PIECES.filter(({ kind }) => kind === 'crate').flatMap((crate, i) =>
    barrelsOf(crate).map((barrel) => ({ ...barrel, color: NEON[[0, 4, 1][i % 3]] }))
  );
  const bodies = barrels.map(({ x, z, bottom, height, radius }) =>
    cylinder(radius * 0.97, radius * 0.97, height, [x, bottom + height / 2, z], 0x2b2f45)
  );
  // Two hoops, and what's in it
  const RINGS = [0.3, 0.68, 0.985];
  const slime = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, 16),
    new THREE.MeshBasicMaterial(),
    barrels.length * RINGS.length
  );
  slime.frustumCulled = false;
  slime.raycast = () => {};
  const matrix = new THREE.Matrix4();
  barrels.forEach(({ x, z, bottom, height, radius, color }, i) =>
    RINGS.forEach((share, k) => {
      const wide = k === 2 ? radius * 0.86 : radius;
      matrix.makeScale(wide, 0.05, wide).setPosition(x, bottom + height * share, z);
      slime.setMatrixAt(i * RINGS.length + k, matrix);
      slime.setColorAt(i * RINGS.length + k, new THREE.Color(color));
    })
  );
  return { bodies, slime };
}

/** Low over the ground, it drifts */
export function buildHaze() {
  const SIZE = 512;
  const { canvas, context } = newCanvas(SIZE, SIZE);
  for (let i = 0; i < 46; i++) {
    const pick = (what: string) => chance(`haze ${what} ${i}`);
    const [x, y, radius] = [pick('x') * SIZE, pick('y') * SIZE, 50 + 90 * pick('size')];
    for (const [dx, dy] of [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy]))) {
      const [cx, cy] = [x + dx * SIZE, y + dy * SIZE];
      const cloud = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      cloud.addColorStop(0, 'rgba(255,255,255,0.22)');
      cloud.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = cloud;
      context.fillRect(cx - radius, cy - radius, 2 * radius, 2 * radius);
    }
  }
  const { x, z } = HALF_HALL;
  const layers = [0.22, 0.5].map((y, i) => {
    const map = canvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set((2 * x) / (13 + 6 * i), (2 * z) / (13 + 6 * i));
    const layer = glow(new THREE.PlaneGeometry(2 * x, 2 * z), {
      ...{ map, color: 0x7c5cd6, transparent: true, opacity: 0.2, depthWrite: false }
    });
    layer.rotation.x = -Math.PI / 2;
    layer.position.y = y;
    return { layer, map, way: i === 0 ? 1 : -0.7 };
  });
  return {
    layers: layers.map(({ layer }) => layer),
    update(seconds: number) {
      for (const { map, way } of layers)
        map.offset.set((seconds * 0.012 * way) % 1, (seconds * 0.007) % 1);
    }
  };
}

/** Black light tubes under the ceiling */
export function buildTubes(): THREE.InstancedMesh {
  const spots = [-30, -18, -6, 6, 18, 30].flatMap((x) => [-19, -7, 7, 19].map((z) => [x, z]));
  const tubes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.5, 0.07, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x9d6bff }),
    spots.length
  );
  tubes.frustumCulled = false;
  tubes.raycast = () => {};
  spots.forEach(([x, z], i) =>
    tubes.setMatrixAt(i, new THREE.Matrix4().setPosition(x, HALL_HEIGHT - 0.12, z))
  );
  return tubes;
}

const POSTER = { width: 2.1, height: 1.3 };

/** Posts of the starboard, others than on the ground floor except for the latest */
export function buildPosters(
  posts: StarboardPost[],
  loadTexture: (url: string) => THREE.Texture
): THREE.Group {
  const result = new THREE.Group();
  picksOfTheDay(posts, Math.floor(Date.now() / DAY_MS) + 1000).forEach((post, i) => {
    const size = fitIn(post.image ?? { width: 4, height: 3 }, POSTER.width, POSTER.height);
    const edge = glow(new THREE.PlaneGeometry(size.width + 0.26, size.height + 0.26), {
      color: NEON[i % NEON.length]
    });
    edge.position.z = 0.015;
    result.add(
      place(POSTER_SPOTS[i], [edge, buildStarred(post, loadTexture, POSTER.width, POSTER.height)])
    );
  });
  return result;
}
