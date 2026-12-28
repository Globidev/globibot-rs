// The city at night around the house, which is on top of an old movie palace. There's only one: it
// goes to the floor we're looking at. Only depends on the clock, everyone sees the same
import * as THREE from 'three';
import slopOffPoster from '$lib/assets/slop-off.webp';
import { mesh } from './accessories';
import { GROUNDS } from './arena';
import { LANDING_MIDDLE } from './bedrooms';
import type { Rect } from './city';
import { createCityLife } from './city-life';
import { box, canvasTexture, disposeGroup, mergeBoxes, newCanvas, repeated } from './furniture';
import type { Floor } from './floors';
import { MALL_Z } from './mall';
import { HOUSE, MUSIC_ROOM, PUB, STUDIO, TERRACE } from './house';
import { cylinder, glow, place } from './living-room';
import { isSlopOffSoon } from './slop-off';

/** Below the terrace */
export const STREET = -42;
/** From the middle of a block to the next one, and how wide they are: streets are in between */
const EVERY = 26;
const BLOCK = 19;
const FIRST_BLOCK = { x: 5, z: 10 };
/** Closer than that, buildings are lower than the terrace */
const TOWERS_FROM = 90;
const TOWERS_TO = 215;
/** Each kind has its height, for its windows to look right */
const TOWER_HEIGHTS = [34, 47, 60, 73];

export type Block = { x: number; z: number };

/** What the house stands on */
const PALACE: Rect[] = [TERRACE, { ...HOUSE, right: STUDIO.right }, MUSIC_ROOM, PUB];

/** Looks random, but it's the same for everyone. From 0 to 1 */
const pick = (n: number) => {
  const mixed = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const BLOCKS: Block[] = Array.from({ length: 19 * 19 }, (_, i) => ({
  x: FIRST_BLOCK.x + EVERY * ((i % 19) - 9),
  z: FIRST_BLOCK.z + EVERY * (Math.floor(i / 19) - 9)
}));
const isUnderHouse = ({ x, z }: Block) =>
  PALACE.some(
    ({ left, right, north, south }) =>
      x + BLOCK / 2 > left - 1 &&
      x - BLOCK / 2 < right + 1 &&
      z + BLOCK / 2 > north - 1 &&
      z - BLOCK / 2 < south + 1
  );

/** The ones that have to be there: for the signs, the pigeon, and not in front of it */
const KNOWN_TOWERS: (Block & { kind: number; width: number })[] = [
  { x: -21, z: 88, kind: 2, width: 17 },
  { x: 31, z: 88, kind: 2, width: 17 },
  { x: 83, z: 36, kind: 2, width: 17 },
  { x: -99, z: 36, kind: 2, width: 17 },
  { x: 31, z: -94, kind: 2, width: 17 },
  { x: 109, z: 62, kind: 2, width: 15 },
  { x: 83, z: 62, kind: 0, width: 13 }
];
export const TOWERS = BLOCKS.flatMap((block, i) => {
  const distance = Math.hypot(block.x, block.z);
  if (distance < TOWERS_FROM || distance > TOWERS_TO) return [];
  const known = KNOWN_TOWERS.find(({ x, z }) => x === block.x && z === block.z);
  const kind = known?.kind ?? Math.floor(pick(i) * TOWER_HEIGHTS.length);
  return [
    {
      ...block,
      kind,
      width: known?.width ?? 11 + 7 * pick(i + 0.2),
      depth: known?.width ?? 11 + 7 * pick(i + 0.4),
      height: TOWER_HEIGHTS[kind] * (known ? 1 : 0.92 + 0.16 * pick(i + 0.6))
    }
  ];
});

/** Its roof is in `city-life.ts` */
const DRIVE_IN = { x: 57, z: 36, top: -6 };
/** In front of the house, down in the street: from the terrace we see how high it is */
const isPark = ({ x, z }: Block) => z === 62 && (x === 5 || x === -21);
/** The neighbors. Those next to the house have a garden on their roof */
export const NEIGHBORS = BLOCKS.flatMap((block, i) => {
  if (Math.hypot(block.x, block.z) >= TOWERS_FROM || isUnderHouse(block)) return [];
  const isDriveIn = block.x === DRIVE_IN.x && block.z === DRIVE_IN.z;
  const isClose = block.x > -60 && block.x < 70 && block.z > -50 && block.z < 70;
  return [
    {
      ...block,
      top: isPark(block)
        ? STREET + 0.2
        : isDriveIn
          ? DRIVE_IN.top
          : isClose
            ? -8 - 4 * pick(i)
            : -10 - 12 * pick(i),
      hasGarden: isClose && !isDriveIn,
      isDriveIn
    }
  ];
});

/** Slower than the clock of the page, whose large numbers shaders can't tell apart */
const SHADER_CLOCK_SECONDS = 7200;

export function createSkyline() {
  const time = { value: 0 };
  const signs = buildSigns();
  const beacons = buildBeacons();
  const beams = buildBeams();
  const near = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
    buildNeighbors(time),
    buildGardens(),
    ...buildPalace(time),
    ...beams
  ]);
  const far = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
    buildSky(),
    buildStreets(time),
    ...buildTowers(time),
    buildRoofs(),
    ...beacons,
    ...signs.map(({ group }) => group)
  ]);
  const life = createCityLife();
  const group = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [far, near, life.far, life.near]);
  group.traverse((part) => (part.raycast = () => {}));
  // What doesn't get lower with the city
  const upright: THREE.Object3D[] = [...signs.map((sign) => sign.group), ...life.upright];
  let shownFrom: Floor | 'train' = 'house';

  return {
    group,
    /** Around the floor that's about to be drawn */
    showFrom(floor: Floor) {
      if (floor === shownFrom) return;
      shownFrom = floor;
      group.visible = floor !== 'museum';
      near.visible = life.near.visible = floor === 'house';
      // From the street, lower than from up there, for more of the sky
      const height = floor === 'arena' || floor === 'mall' ? 0.55 : 1;
      group.scale.y = height;
      for (const part of upright) part.scale.y = 1 / height;
      if (floor === 'arena') {
        const middle = (GROUNDS.north + GROUNDS.south) / 2;
        group.position.set(0, -STREET * height - 0.3, middle);
      } else if (floor === 'mall') {
        // Below the tracks
        group.position.set(0, -STREET * height - 1.3, MALL_Z - 25);
      } else if (floor === 'bedrooms') group.position.set(0, -4, LANDING_MIDDLE);
      else group.position.set(0, 0, 0);
      group.updateMatrixWorld(true);
    },
    /** From the train, `at` is where its middle is. Without what's next to the house */
    showAround(at: { x: number; z: number }) {
      shownFrom = 'train';
      group.visible = true;
      near.visible = life.near.visible = false;
      group.scale.y = 1;
      for (const part of upright) part.scale.y = 1;
      group.position.set(at.x, 0, at.z);
      group.updateMatrixWorld(true);
    },
    /** `clock` is in seconds. `news` is for the blimp */
    update(clock: number, news: string[]) {
      if (!group.visible) return;
      life.update(clock, news);
      time.value = clock % SHADER_CLOCK_SECONDS;
      beacons.forEach((beacon, i) => {
        const isOn = (clock * 0.5 + i * 0.37) % 1 < 0.35;
        beacon.material.color.setHex(isOn ? 0xff3b30 : 0x3a0f0f);
      });
      signs.forEach(({ light }, i) => {
        // They're old: each has a bad moment now and then
        const moment = (clock + i * 9) % 47;
        const isBad = moment < 1.2 && Math.sin(moment * 38) > 0.1;
        light.color.setScalar(isBad ? 0.25 : 0.95);
      });
      beams.forEach((beam, i) => {
        const side = i === 0 ? 1 : -1;
        beam.rotation.z = side * (0.35 + 0.3 * Math.sin(clock * 0.21 + i));
        beam.rotation.x = 0.3 + 0.22 * Math.sin(clock * 0.17 + i * 2);
      });
    },
    dispose() {
      life.dispose();
      disposeGroup(group, new Set());
    }
  };
}

function buildSky(): THREE.Mesh {
  const sky = glow(new THREE.SphereGeometry(240, 32, 16), {
    map: skyTexture(),
    side: THREE.BackSide,
    depthWrite: false
  });
  sky.renderOrder = -3;
  return sky;
}

function skyTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(2048, 1024);
  const gradient = context.createLinearGradient(0, 0, 0, 1024);
  gradient.addColorStop(0, '#060818');
  gradient.addColorStop(0.36, '#131a3d');
  gradient.addColorStop(0.47, '#3a2a5e');
  gradient.addColorStop(0.52, '#7a3f6b');
  gradient.addColorStop(0.56, '#0b0c18');
  gradient.addColorStop(1, '#05060c');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 700; i++) {
    const y = pick(i + 0.17) ** 1.3 * 470;
    context.fillStyle = `rgba(255, 255, 255, ${0.25 + pick(i + 0.27) * 0.65})`;
    const size = pick(i + 0.37) < 0.1 ? 2.4 : 1.3;
    context.fillRect(pick(i + 0.47) * 2048, y, size, size);
  }
  // In the south, above the pool
  const [x, y] = [1370, 330];
  const halo = context.createRadialGradient(x, y, 20, x, y, 130);
  halo.addColorStop(0, 'rgba(255, 240, 210, 0.4)');
  halo.addColorStop(1, 'rgba(255, 240, 210, 0)');
  context.fillStyle = halo;
  context.fillRect(x - 130, y - 130, 260, 260);
  context.fillStyle = '#fff3d6';
  context.beginPath();
  context.arc(x, y, 26, 0, 2 * Math.PI);
  context.fill();
  return canvasTexture(canvas);
}

const LIGHTS = ['#ffd58a', '#ffbf6b', '#ffe9c2', '#9fc4ff', '#ff9ecb'];

/** Some of them lit, each in the middle of its own share of the picture */
function windowsTexture(columns: number, rows: number, seed: number): THREE.Texture {
  const { canvas, context } = newCanvas(columns * 8, rows * 8);
  context.fillStyle = '#11131f';
  context.fillRect(0, 0, columns * 8, rows * 8);
  for (let i = 0; i < columns * rows; i++) {
    const isLit = pick(seed + i * 0.731) < 0.34;
    const light = LIGHTS[Math.floor(pick(seed + i * 1.317) * LIGHTS.length)];
    context.fillStyle = isLit ? light : '#1a1d2e';
    context.fillRect((i % columns) * 8 + 2, Math.floor(i / columns) * 8 + 2, 4, 4);
  }
  const texture = repeated(canvas);
  // Those of the neighbors are seen from close
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

type Time = { value: number };

/** People go to bed, and others come home: each window is out for a part of the time */
function windowsMaterial(time: Time, columns: number, rows: number, seed: number) {
  const material = new THREE.MeshBasicMaterial({ map: windowsTexture(columns, rows, seed) });
  const windows = { value: new THREE.Vector2(columns, rows) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { time, windows });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBuilding;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBuilding = vec2(0.0);
        #ifdef USE_INSTANCING
          vBuilding = floor(instanceMatrix[3].xz);
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vBuilding;\nuniform float time;\nuniform vec2 windows;'
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 place = mod(floor(vMapUv * windows) + vBuilding * 3.0, 289.0);
        float seed = fract(sin(dot(place, vec2(12.9898, 78.233))) * 43758.5453);
        float moment = fract(time / (30.0 + 170.0 * seed) + seed * 7.0);
        if (moment < 0.3) diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.0103, 0.0123, 0.0273));`
      );
  };
  return material;
}

function buildTowers(time: Time): THREE.Object3D[] {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  // No windows on the roof: all of it is the dark corner of the picture
  const { uv } = geometry.attributes;
  for (let i = 8; i < 12; i++) uv.setXY(i, 0.001, 0.001);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  return TOWER_HEIGHTS.map((_, kind) => {
    const towers = TOWERS.filter((tower) => tower.kind === kind);
    const material = windowsMaterial(time, 16, 64, kind * 100);
    const buildings = new THREE.InstancedMesh(geometry, material, towers.length);
    towers.forEach(({ x, z, width, depth, height }, i) => {
      matrix.makeScale(width, height, depth).setPosition(x, STREET + height / 2, z);
      buildings.setMatrixAt(i, matrix);
      // The further, the more they fade into the night
      buildings.setColorAt(i, color.setScalar(1.15 - Math.hypot(x, z) / 260));
    });
    buildings.frustumCulled = false;
    return buildings;
  });
}

const RUST = 0x3b2620;
const STEEL = 0x23252e;
const hasAntenna = (i: number) => pick(i + 0.8) > 0.55;

/** Water tanks, antennas, and what keeps people cool */
function buildRoofs(): THREE.Object3D {
  return mergeBoxes(
    TOWERS.flatMap(({ x, z, width, depth, height }, i) => {
      const top = STREET + height;
      const [east, south] = [
        (pick(i + 0.1) - 0.5) * width * 0.5,
        (pick(i + 0.3) - 0.5) * depth * 0.5
      ];
      if (x === 109 && z === 62) return [];
      const edge = box([width * 0.5, 1.4, depth * 0.35], [x - east, top + 0.7, z - south], STEEL);
      if (hasAntenna(i))
        return [edge, box([0.25, 9, 0.25], [x + east, top + 4.5, z + south], STEEL)];
      return [
        edge,
        ...[-1, 1].map((side) => box([0.25, 2, 1.8], [x + east + side, top + 1, z + south], STEEL)),
        cylinder(1.5, 1.6, 2.8, [x + east, top + 3.4, z + south], RUST),
        mesh(new THREE.ConeGeometry(1.8, 1.2, 9), STEEL, [x + east, top + 5.4, z + south])
      ];
    })
  );
}

/** On the antennas, for planes. Half of them blink after the others */
function buildBeacons() {
  const tops = TOWERS.flatMap(({ x, z, width, depth, height }, i) =>
    hasAntenna(i) && !(x === 109 && z === 62)
      ? [
          new THREE.Vector3(
            x + (pick(i + 0.1) - 0.5) * width * 0.5,
            STREET + height + 9,
            z + (pick(i + 0.3) - 0.5) * depth * 0.5
          )
        ]
      : []
  );
  const geometry = new THREE.SphereGeometry(0.55, 6, 5);
  return [0, 1].map((half) => {
    const spots = tops.filter((_, i) => i % 2 === half);
    const lights = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
      spots.length
    );
    spots.forEach((spot, i) => lights.setMatrixAt(i, new THREE.Matrix4().setPosition(spot)));
    lights.frustumCulled = false;
    return lights;
  });
}

/** Streets between the blocks, with their lamps, and cars on both sides */
function buildStreets(time: Time): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time,
      every: { value: EVERY },
      first: { value: new THREE.Vector2(FIRST_BLOCK.x, FIRST_BLOCK.z) }
    },
    vertexShader: `
      varying vec2 vPlace;
      void main() {
        // It lies on its back
        vPlace = vec2(position.x, -position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      uniform float every;
      uniform vec2 first;
      varying vec2 vPlace;

      float random(vec2 at) {
        return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
      }
      float spot(vec2 from, float size) {
        return smoothstep(size, 0.0, length(from));
      }
      // Of a street: how far we are from its middle, and along it
      vec3 traffic(float across, float along, float street) {
        float side = across < 0.0 ? -1.0 : 1.0;
        float speed = 7.0 + 5.0 * random(vec2(street, side));
        float at = along * side - time * speed;
        const float GAP = 13.0;
        float car = floor(at / GAP);
        if (random(vec2(mod(car, 997.0), street + side * 0.3)) < 0.5) return vec3(0.0);
        vec2 from = vec2(abs(abs(across) - 1.6), mod(at, GAP) - GAP * 0.5);
        vec3 light = vec3(1.0, 0.88, 0.62) * spot(from - vec2(0.55, 1.9), 0.7);
        light += vec3(0.5, 0.42, 0.28) * spot((from - vec2(0.0, 4.2)) * vec2(1.0, 0.45), 1.7);
        light += vec3(1.0, 0.07, 0.04) * spot(from - vec2(0.55, -1.9), 0.65);
        return light;
      }
      void main() {
        vec2 block = floor((vPlace - first) / every);
        // From the middle of the crossing closest to us
        vec2 from = mod(vPlace - first, every) - every * 0.5;
        const float HALF = 3.5;
        bool isStreetX = abs(from.y) < HALF;
        bool isStreetZ = abs(from.x) < HALF;
        vec3 color = vec3(0.012, 0.013, 0.024);
        if (isStreetX || isStreetZ) {
          color = vec3(0.022, 0.022, 0.034);
          if (isStreetZ) color += traffic(from.x, vPlace.y, block.x);
          if (isStreetX) color += traffic(from.y, vPlace.x, block.y + 40.0);
        }
        vec2 lamp = vec2(abs(from.x) - 3.9, abs(from.y) - 3.9);
        color += vec3(0.5, 0.27, 0.1) * spot(lamp, 4.5) * 0.55;
        // The city fades into the night
        color *= smoothstep(235.0, 90.0, length(vPlace));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const streets = new THREE.Mesh(new THREE.CircleGeometry(235, 48), material);
  streets.rotation.x = -Math.PI / 2;
  streets.position.y = STREET;
  return streets;
}

const FACADE = { columns: 16, rows: 16, width: 1.5, height: 2.2 };

/** Its four sides, with windows of the same size whatever the building */
function sides({ left, right, north, south }: Rect, top: number): THREE.Object3D[] {
  const height = top - STREET;
  const [width, depth] = [right - left, south - north];
  const [x, z] = [(left + right) / 2, (north + south) / 2];
  const side = (length: number, at: [number, number], rotationY: number) => {
    const geometry = new THREE.PlaneGeometry(length, height);
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (uv.getX(i) * Math.round(length / FACADE.width)) / FACADE.columns,
        (uv.getY(i) * Math.round(height / FACADE.height)) / FACADE.rows
      );
    }
    const wall = new THREE.Mesh(geometry);
    wall.position.set(at[0], STREET + height / 2, at[1]);
    wall.rotation.y = rotationY;
    return wall;
  };
  return [
    side(width, [x, south], 0),
    side(width, [x, north], Math.PI),
    side(depth, [right, z], Math.PI / 2),
    side(depth, [left, z], -Math.PI / 2)
  ];
}

/** One mesh of all these walls */
function buildFacades(walls: THREE.Object3D[], material: THREE.MeshBasicMaterial): THREE.Mesh {
  const merged = mergeBoxes(walls);
  merged.material.dispose();
  return new THREE.Mesh(merged.geometry, material);
}

const aroundBlock = ({ x, z }: Block, size = BLOCK): Rect => ({
  left: x - size / 2,
  right: x + size / 2,
  north: z - size / 2,
  south: z + size / 2
});

function buildNeighbors(time: Time): THREE.Mesh {
  const walls = NEIGHBORS.flatMap((block) => sides(aroundBlock(block), block.top));
  return buildFacades(walls, windowsMaterial(time, FACADE.columns, FACADE.rows, 700));
}

const GRASS = 0x1f3d2a;
const PATH = 0x4a463f;
const PARAPET = 0x3a3a44;
const TREES = [0x1c4a30, 0x24573a, 0x184028];

/** On the roofs around the house: trees, with a path and lamps. The others have their machines */
function buildGardens(): THREE.Object3D {
  const lamps: THREE.Vector3[] = [];
  const solid = NEIGHBORS.flatMap(({ x, z, top, hasGarden, isDriveIn }, i) => {
    const edges = [-1, 1].flatMap((side) => [
      box([BLOCK + 0.4, 1, 0.4], [x, top + 0.3, z + (side * BLOCK) / 2], PARAPET),
      box([0.4, 1, BLOCK + 0.4], [x + (side * BLOCK) / 2, top + 0.3, z], PARAPET)
    ]);
    const roof = box([BLOCK, 0.2, BLOCK], [x, top - 0.1, z], hasGarden ? GRASS : STEEL);
    if (isDriveIn) return [roof, ...edges];
    if (!hasGarden) {
      const [east, south] = [(pick(i) - 0.5) * 8, (pick(i + 0.5) - 0.5) * 8];
      return [
        roof,
        ...edges,
        box([5, 1.8, 3.4], [x - east, top + 0.9, z - south], PARAPET),
        cylinder(1.5, 1.6, 2.8, [x + east, top + 3, z + south], RUST),
        mesh(new THREE.ConeGeometry(1.8, 1.2, 9), STEEL, [x + east, top + 5, z + south])
      ];
    }
    for (const side of [-1, 1]) {
      lamps.push(new THREE.Vector3(x + side * 2.1, top + 1.5, z + side * 5));
      lamps.push(new THREE.Vector3(x + side * 5, top + 1.5, z - side * 2.1));
    }
    const trees = Array.from({ length: 9 }, (_, k) => {
      // In the four corners, around the paths
      const [sideX, sideZ] = [k % 2 === 0 ? -1 : 1, k % 4 < 2 ? -1 : 1];
      const at = {
        x: x + sideX * (2.8 + 5.4 * pick(i + k * 1.7)),
        z: z + sideZ * (2.8 + 5.4 * pick(i + k * 2.3))
      };
      const height = 2.6 + 2.8 * pick(i + k * 3.1);
      return [
        cylinder(0.13, 0.17, 0.9, [at.x, top + 0.4, at.z], RUST),
        mesh(new THREE.ConeGeometry(height * 0.33, height * 0.7, 7), TREES[k % 3], [
          at.x,
          top + 0.7 + height * 0.35,
          at.z
        ]),
        mesh(new THREE.ConeGeometry(height * 0.23, height * 0.5, 7), TREES[(k + 1) % 3], [
          at.x,
          top + 0.7 + height * 0.75,
          at.z
        ])
      ];
    });
    return [
      roof,
      ...edges,
      box([BLOCK - 0.4, 0.04, 1.6], [x, top + 0.03, z], PATH),
      box([1.6, 0.04, BLOCK - 0.4], [x, top + 0.04, z], PATH),
      cylinder(1.9, 1.9, 0.5, [x, top + 0.25, z], PARAPET),
      ...lamps
        .slice(-4)
        .map((lamp) => cylinder(0.04, 0.05, 1.5, [lamp.x, top + 0.75, lamp.z], STEEL)),
      ...trees.flat()
    ];
  });
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    lamps.length
  );
  lamps.forEach((lamp, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(lamp)));
  return place({ x: 0, y: 0, z: 0, rotationY: 0 }, [mergeBoxes(solid), bulbs]);
}

const CREAM = 0x8f7f6a;
/** The movie palace: from the street to the terrace */
function buildPalace(time: Time): THREE.Object3D[] {
  // Around what the terrace and the house already have there
  const grown = PALACE.map(({ left, right, north, south }) => ({
    left: left - 0.25,
    right: right + 0.25,
    north: north - 0.25,
    south: south + 0.25
  }));
  const walls = grown.flatMap((rect) => sides(rect, -0.6));
  const material = windowsMaterial(time, FACADE.columns, FACADE.rows, 900);
  material.color.set(0xffd9c0);
  // Ledges, further and further apart
  const ledges = [-0.6, -8, -22, STREET + 9].flatMap((y) =>
    grown.flatMap(({ left, right, north, south }) => {
      const [width, depth] = [right - left, south - north];
      const [x, z] = [(left + right) / 2, (north + south) / 2];
      return [
        ...[north, south].map((at) => box([width + 0.7, 0.5, 0.7], [x, y - 0.1, at], CREAM)),
        ...[left, right].map((at) => box([0.7, 0.5, depth + 0.7], [at, y - 0.1, z], CREAM))
      ];
    })
  );
  const pillar = (x: number, z: number) => box([0.9, 41, 0.9], [x, STREET + 20.5, z], CREAM);
  const pillars = [
    ...[-20, -10, 10, 20].map((x) => pillar(x, TERRACE.south + 0.2)),
    ...[25, 35, 45].map((z) => pillar(TERRACE.right + 0.2, z)),
    ...[30, 45].map((z) => pillar(TERRACE.left - 0.2, z)),
    ...[24, 40].map((x) => pillar(x, STUDIO.south + 0.2))
  ];
  return [
    buildFacades(walls, material),
    mergeBoxes([...ledges, ...pillars]),
    // On each side of the corner between the terrace and the studio, to see one from the other
    place({ x: TERRACE.right + 0.75, y: -14.5, z: 30, rotationY: Math.PI / 2 }, [
      buildTallSign('MOVIE', '#ff3d9a')
    ]),
    place({ x: 32, y: -14.5, z: STUDIO.south + 0.75, rotationY: 0 }, [
      buildTallSign('HOUSE', '#22d3ee')
    ])
  ];
}

/** Letters above each other */
function buildTallSign(text: string, color: string): THREE.Object3D {
  const { canvas, context } = newCanvas(256, 1024);
  context.fillStyle = '#14101f';
  context.fillRect(0, 0, 256, 1024);
  context.strokeStyle = '#ffd58a';
  context.lineWidth = 8;
  context.setLineDash([2, 22]);
  context.lineCap = 'round';
  context.strokeRect(14, 14, 228, 996);
  context.setLineDash([]);
  context.font = '900 170px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = color;
  context.shadowBlur = 34;
  context.fillStyle = '#ffffff';
  const step = 960 / text.length;
  [...text].forEach((letter, i) => {
    context.fillStyle = color;
    context.fillText(letter, 128, 42 + step * (i + 0.5));
    context.fillStyle = 'rgb(255 255 255 / 0.55)';
    context.fillText(letter, 128, 42 + step * (i + 0.5));
  });
  return glow(new THREE.PlaneGeometry(4.6, 18.4), { map: canvasTexture(canvas) });
}

/** From the street in front of the entrance, like on the night of a premiere */
function buildBeams() {
  return [-15, 15].map((x) => {
    const LENGTH = 95;
    const geometry = new THREE.CylinderGeometry(5, 0.5, LENGTH, 20, 1, true);
    geometry.translate(0, LENGTH / 2, 0);
    // Black is nothing, for it to fade out
    const { position } = geometry.attributes;
    const colors = Array.from({ length: position.count }, (_, i) => {
      const light = position.getY(i) > 1 ? 0 : 0.022;
      return [light, light, light * 1.15];
    });
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
    const beam = glow(geometry, {
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    beam.position.set(x, STREET + 1, TERRACE.south + 5.5);
    return beam;
  });
}

type Sign = Block & { rotationY: number; draw: (context: CanvasRenderingContext2D) => void };

const neonSign =
  (emoji: string, lines: string[], color: string, line = '') =>
  (context: CanvasRenderingContext2D) => {
    context.fillStyle = '#120e1e';
    context.fillRect(0, 0, 1024, 410);
    context.strokeStyle = color;
    context.lineWidth = 10;
    context.shadowColor = color;
    context.shadowBlur = 30;
    context.strokeRect(20, 20, 984, 370);
    context.font = '190px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    context.fillStyle = '#ffffff';
    context.fillText(emoji, 170, 205);
    context.font = `900 ${lines.length > 1 ? 118 : 140}px system-ui, sans-serif`;
    const middle = line ? 175 : 205;
    lines.forEach((text, i) => {
      const y = middle + (i - (lines.length - 1) / 2) * 122;
      context.fillStyle = color;
      context.fillText(text, 635, y, 660);
      context.fillStyle = 'rgb(255 255 255 / 0.6)';
      context.fillText(text, 635, y, 660);
    });
    context.font = '600 44px system-ui, sans-serif';
    context.fillText(line, 635, 335, 660);
  };

const SIGNS: Sign[] = [
  {
    x: 31,
    z: 88,
    rotationY: Math.PI,
    draw: neonSign('🍟', ["DORY'S", 'AIR FRYERS'], '#f59e0b', 'Look, don’t touch')
  },
  {
    x: 83,
    z: 36,
    rotationY: -Math.PI / 2,
    draw: neonSign('🥙', ["BOSSMAN'S", 'DONER'], '#ef4444', 'Open. Always.')
  },
  {
    x: -99,
    z: 36,
    rotationY: Math.PI / 2,
    draw: neonSign('🍺', ['THE SLAP', '& TUCK'], '#4ade80', 'You order, he decides')
  },
  {
    x: 31,
    z: -94,
    rotationY: 0,
    draw: neonSign('📓', ['MUSEUM', 'OF LORE'], '#a78bfa', 'All of it true, allegedly')
  },
  {
    x: -21,
    z: 88,
    rotationY: Math.PI,
    draw: neonSign('🍿', ['MOVIE', 'NIGHT'], '#ff3d9a', 'Every night, probably')
  }
];

/** On the towers, towards the house */
function buildSigns() {
  return SIGNS.map(({ x, z, rotationY, draw }, i) => {
    const { canvas, context } = newCanvas(1024, 410);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    draw(context);
    const height = 8;
    let width = 20;
    let map = canvasTexture(canvas);
    if (i === SIGNS.length - 1 && isSlopOffSoon(Date.now())) {
      map.dispose();
      map = new THREE.TextureLoader().load(slopOffPoster);
      map.colorSpace = THREE.SRGBColorSpace;
      width = 16;
    }
    const picture = glow(new THREE.PlaneGeometry(width, height), { map });
    picture.position.z = 0.7;
    const frame = glow(new THREE.BoxGeometry(width + 0.6, height + 0.6, 0.6), { color: 0x0b0b12 });
    // In front of the wall of the tower, whose width is in `KNOWN_TOWERS`
    const away = 8.5 + 0.5;
    const group = place(
      {
        x: x + Math.sin(rotationY) * away,
        y: 11,
        z: z + Math.cos(rotationY) * away,
        rotationY
      },
      [frame, picture]
    );
    return { group, light: picture.material };
  });
}
