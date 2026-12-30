// What things are made of: the tone, the relief and the shine of wood, plaster, fabric... on top of
// their color. Drawn here once, for one material that everything in `mergeBoxes` shares
import * as THREE from 'three';

/** How many meters each one covers before it repeats */
const METERS = {
  plain: 1,
  wood: 1.3,
  plaster: 3,
  fabric: 0.35,
  leather: 0.5,
  stone: 1.6,
  metal: 0.7,
  carpet: 0.6,
  tiles: 0.6,
  knit: 0.4
};
export type Surface = keyof typeof METERS;
const SURFACES = Object.keys(METERS) as Surface[];

/** By color. Whatever isn't here is what `madeOf` says, or plain */
const SURFACE_OF_COLOR: Record<number, Surface> = Object.fromEntries(
  (
    [
      [
        'wood',
        [
          // The house, the bedrooms and the elevator
          0x6e4a2e, 0x3a2519, 0x8b5e34, 0x3a2217, 0x5a3a24, 0x8a5f3c, 0x2b2624,
          // The museum: doors, desks and easels
          0x5b3420, 0x6f4329, 0x6b4226, 0x2a1d22, 0x6b4a2f,
          // The kitchen, and the shop
          0x6b4a2a, 0x2a2024, 0x1d1720
        ]
      ],
      ['plaster', [0x2c3a45, 0x4a2433, 0x9a978f, 0x232228]],
      ['leather', [0x24453d, 0x305a50, 0xc2410c, 0x1d4ed8, 0x7e22ce]],
      ['fabric', [0xd97706, 0xb45309, 0xf5e6c8, 0x9f1239, 0x17663f, 0x7f1d1d]],
      ['carpet', [0x7f1d2d, 0xd6b98c, 0x9a4a34, 0xe5cfa5, 0x5b2333, 0x7a2f45]],
      ['stone', [0xb9b2a6, 0x6f6a66, 0xc2673f, 0xd8d0c2]],
      ['metal', [0xb8862f, 0xb08d57, 0x9ca3af, 0xa7adb8, 0x17181c, 0xd7dbe0, 0xd5d9e0, 0xaeb4bd]]
    ] as [Surface, number[]][]
  ).flatMap(([surface, colors]) => colors.map((color) => [color, surface]))
);

/** For parts whose color people choose. Known colors stay what they are */
export function madeOf(surface: Surface, parts: THREE.Object3D[]): THREE.Object3D[] {
  for (const part of parts) part.traverse(({ userData }) => (userData.surface = surface));
  return parts;
}

export const surfaceOf = (part: THREE.Mesh, color: THREE.Color): Surface =>
  SURFACE_OF_COLOR[color.getHex()] ?? part.userData.surface ?? 'plain';

/**
 * Where each corner is on its surface, for the shader: in meters whatever the size of the geometry,
 * with the grain along its longest side, or along x on floors. `index` is for pieces next to each
 * other to look different
 */
export function setSurface(geometry: THREE.BufferGeometry, surface: Surface, index = 0) {
  const { position, normal, uv } = geometry.attributes;
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  const isBox = geometry.type === 'BoxGeometry' || geometry.type === 'PlaneGeometry';
  const values = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    let [u, v] = [0, 0];
    let isTall = size.y > Math.max(size.x, size.z);
    if (isBox) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const [facesX, facesY] = [Math.abs(normal.getX(i)) > 0.5, Math.abs(normal.getY(i)) > 0.5];
      const [across, up] = facesX ? [size.z, size.y] : facesY ? [size.x, size.z] : [size.x, size.y];
      [u, v] = facesX ? [z, y] : facesY ? [x, z] : [x, y];
      isTall = up > across;
    } else if (Math.abs(normal.getY(i)) > 0.95 && geometry.type !== 'SphereGeometry') {
      // The ends of cylinders
      [u, v, isTall] = [position.getX(i), position.getZ(i), false];
    } else {
      u = uv.getX(i) * Math.PI * Math.max(size.x, size.z);
      v = uv.getY(i) * Math.max(size.y, size.x / 2);
    }
    if (isTall) [u, v] = [v, u];
    const offset = index * 0.377;
    values[i * 3] = u / METERS[surface] + offset;
    values[i * 3 + 1] = v / METERS[surface] + offset * 1.7;
    values[i * 3 + 2] = SURFACES.indexOf(surface);
  }
  geometry.setAttribute('surface', new THREE.BufferAttribute(values, 3));
  return geometry;
}

/** For floors: their planks go along z instead of x */
export function turnSurface(geometry: THREE.BufferGeometry) {
  const { surface } = geometry.attributes;
  for (let i = 0; i < surface.count; i++) surface.setXY(i, surface.getY(i), surface.getX(i));
  return geometry;
}

/** Its geometry needs `setSurface` */
export function surfaceMaterial(parameters: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial(parameters);
  // The same function for all of them: three.js makes one program out of them
  material.onBeforeCompile = addSurfaces;
  return material;
}

function addSurfaces(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.surfaces = { value: surfacesTexture() };
  const after = (code: string, chunk: string, added: string) =>
    code.replace(`#include <${chunk}>`, `#include <${chunk}>\n${added}`);
  let vertex = after(
    shader.vertexShader,
    'common',
    'attribute vec3 surface; varying vec2 vSurface; flat varying float vLayer;'
  );
  vertex = after(vertex, 'begin_vertex', 'vSurface = surface.xy; vLayer = surface.z;');
  shader.vertexShader = vertex;

  let fragment = after(
    shader.fragmentShader,
    'common',
    `uniform mediump sampler2DArray surfaces; varying vec2 vSurface; flat varying float vLayer;
    vec4 surfaceAt(vec2 at) { return texture(surfaces, vec3(at, vLayer)); }`
  );
  fragment = after(
    fragment,
    'color_fragment',
    `vec4 made = surfaceAt(vSurface);
    diffuseColor.rgb *= 2.0 * made.r;`
  );
  fragment = after(fragment, 'roughnessmap_fragment', 'roughnessFactor *= 2.0 * made.b;');
  // Like the bump maps of three.js
  fragment = after(
    fragment,
    'normal_fragment_maps',
    `vec2 rise = ${RELIEF_METERS} * vec2(
      surfaceAt(vSurface + dFdx(vSurface)).g - made.g,
      surfaceAt(vSurface + dFdy(vSurface)).g - made.g
    );
    vec3 stepX = dFdx(-vViewPosition);
    vec3 stepY = dFdy(-vViewPosition);
    vec3 alongX = cross(stepY, normal);
    vec3 alongY = cross(normal, stepX);
    float area = dot(stepX, alongX) * faceDirection;
    normal = normalize(abs(area) * normal - sign(area) * (rise.x * alongX + rise.y * alongY));`
  );
  shader.fragmentShader = fragment;
}

const RELIEF_METERS = 0.006;
const SIZE = 512;

/** From 0 to 1, smooth, with that many bumps across and down. Repeats without a seam */
function noise(across: number, down: number): Float32Array {
  const points = Float32Array.from({ length: across * down }, Math.random);
  const result = new Float32Array(SIZE * SIZE);
  const smooth = (share: number) => share * share * (3 - 2 * share);
  // The same for every row
  const lefts = Uint16Array.from({ length: SIZE }, (_, x) => Math.floor((x / SIZE) * across));
  const shares = Float32Array.from(lefts, (left, x) => smooth((x / SIZE) * across - left));
  for (let y = 0; y < SIZE; y++) {
    const row = (y / SIZE) * down;
    const [top, shareY] = [Math.floor(row), smooth(row % 1)];
    const above = top * across;
    const below = ((top + 1) % down) * across;
    for (let x = 0; x < SIZE; x++) {
      const left = lefts[x];
      const right = left + 1 === across ? 0 : left + 1;
      const share = shares[x];
      const a = points[above + left] + (points[above + right] - points[above + left]) * share;
      const b = points[below + left] + (points[below + right] - points[below + left]) * share;
      result[y * SIZE + x] = a + (b - a) * shareY;
    }
  }
  return result;
}

/** For each pixel: its tone and its height around 0, and how rough it is, 0.5 being normal */
type Paint = (i: number, x: number, y: number) => [tone: number, height: number, rough: number];
const PAINTS: Record<Surface, () => Paint> = {
  plain() {
    const [large, fine] = [noise(6, 6), noise(256, 256)];
    return (i) => [0.05 * (large[i] - 0.5) + 0.03 * (fine[i] - 0.5), 0.02 * fine[i], 0.5];
  },
  wood() {
    const [bend, streaks, fine, large] = [noise(2, 5), noise(5, 128), noise(24, 256), noise(2, 4)];
    return (i, _, y) => {
      const ring = Math.sin(2 * Math.PI * ((y / SIZE) * 7 + bend[i] * 3)) ** 3;
      const grain = 0.6 * (streaks[i] - 0.5) + 0.4 * (fine[i] - 0.5);
      const tone = 0.07 * ring + 0.42 * grain + 0.16 * (large[i] - 0.5);
      return [tone, 0.5 * grain + 0.04 * ring, 0.5 - 0.3 * grain];
    };
  },
  plaster() {
    const [large, trowel, fine] = [noise(4, 4), noise(14, 22), noise(150, 150)];
    return (i) => [
      0.16 * (large[i] - 0.5) + 0.08 * (trowel[i] - 0.5) + 0.05 * (fine[i] - 0.5),
      0.9 * (trowel[i] - 0.5) + 0.3 * (fine[i] - 0.5),
      0.6
    ];
  },
  fabric() {
    const [large, fine] = [noise(5, 5), noise(200, 200)];
    const thread = SIZE / 64;
    return (i, x, y) => {
      const isOver = (Math.floor(x / thread) + Math.floor(y / thread)) % 2 === 0;
      const across = ((isOver ? y : x) % thread) / thread;
      const height = Math.sin(Math.PI * across);
      const tone = 0.16 * (height - 0.64) + 0.1 * (large[i] - 0.5) + 0.12 * (fine[i] - 0.5);
      return [tone, 0.25 * height, 0.65];
    };
  },
  leather() {
    const [first, second, large] = [noise(34, 34), noise(41, 41), noise(4, 4)];
    return (i) => {
      const crease = Math.min(Math.abs(first[i] - 0.5), Math.abs(second[i] - 0.5));
      const height = Math.min(crease / 0.1, 1);
      return [0.12 * (height - 0.7) + 0.12 * (large[i] - 0.5), 0.14 * height, 0.32];
    };
  },
  stone() {
    const [large, medium, small, fine] = [
      noise(3, 3),
      noise(11, 11),
      noise(48, 48),
      noise(256, 256)
    ];
    return (i) => {
      const vein = Math.max(0, 1 - Math.abs(medium[i] - 0.5) / 0.03) * large[i];
      const grain = 0.5 * (small[i] - 0.5) + 0.5 * (fine[i] - 0.5);
      return [
        0.18 * (large[i] - 0.5) + 0.16 * (medium[i] - 0.5) + 0.2 * grain - 0.12 * vein,
        0.35 * grain - 0.15 * vein,
        0.5
      ];
    };
  },
  metal() {
    const [brushed, large] = [noise(4, 256), noise(4, 4)];
    return (i) => [
      0.1 * (brushed[i] - 0.5) + 0.08 * (large[i] - 0.5),
      0.05 * brushed[i],
      0.24 + 0.1 * large[i]
    ];
  },
  carpet() {
    const [tufts, fine, large] = [noise(110, 110), noise(256, 256), noise(5, 5)];
    return (i) => {
      const height = 0.6 * tufts[i] + 0.4 * fine[i];
      return [0.36 * (height - 0.5) + 0.1 * (large[i] - 0.5), 0.8 * height, 0.7];
    };
  },
  tiles() {
    const [large, fine] = [noise(4, 4), noise(128, 128)];
    const tile = SIZE / 4;
    return (i, x, y) => {
      const toEdge = Math.min(x % tile, y % tile, tile - (x % tile), tile - (y % tile));
      if (toEdge < 3) return [-0.16 + 0.1 * (fine[i] - 0.5), 0, 0.65];
      return [0.05 * (large[i] - 0.5) + 0.03, Math.min((toEdge - 3) / 5, 1) * 0.35, 0.12];
    };
  },
  knit() {
    const large = noise(5, 5);
    const stitch = SIZE / 32;
    // Of wool in several tones, one for each half of a stitch
    const wool = Float32Array.from({ length: 64 * 32 }, Math.random);
    return (i, x, y) => {
      // Two halves that meet in a V, in columns along x
      const across = Math.abs((y % stitch) - stitch / 2 + 0.5) / (stitch / 2);
      const along = (x + across * stitch * 0.7) % SIZE;
      const strand = wool[Math.floor(y / (stitch / 2)) * 32 + Math.floor(along / stitch)];
      const round = Math.sin(Math.PI * ((along % stitch) / stitch)) * Math.sin(Math.PI * across);
      return [
        0.3 * (strand - 0.5) + 0.2 * (round - 0.4) + 0.08 * (large[i] - 0.5),
        0.5 * round,
        0.68
      ];
    };
  }
};

let texture: THREE.DataArrayTexture | null = null;
function surfacesTexture(): THREE.DataArrayTexture {
  if (texture) return texture;
  const data = new Uint8ClampedArray(SIZE * SIZE * 4 * SURFACES.length);
  SURFACES.forEach((surface, layer) => {
    const paint = PAINTS[surface]();
    for (let i = 0; i < SIZE * SIZE; i++) {
      const [tone, height, rough] = paint(i, i % SIZE, Math.floor(i / SIZE));
      const at = (layer * SIZE * SIZE + i) * 4;
      data[at] = 255 * (0.5 + tone);
      data[at + 1] = 255 * (0.5 + height / 2);
      data[at + 2] = 255 * rough;
    }
  });
  texture = new THREE.DataArrayTexture(new Uint8Array(data.buffer), SIZE, SIZE, SURFACES.length);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
