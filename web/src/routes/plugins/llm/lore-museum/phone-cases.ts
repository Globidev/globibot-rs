// The phone everyone has, and its cases: the free ones, and those of the mall. Which one someone has
// is the choice `phoneCase` of their outfit, by index here: only ever add some at the end
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, newCanvas } from './furniture';

export type PhoneCase = {
  name: string;
  /** Of the casing around the phone on the page, and of the one in people's hands */
  color: string;
  /** Of that casing too, with its color: a CSS background */
  background?: string;
  /** In SVG: what's repeated all over it, 48 wide and high, and what's in the middle of its back,
   * 100 wide and high */
  tile?: string;
  emblem?: string;
  /** How much of it shines in the dark, up to 1 */
  glow?: number;
};

const svg = (width: number, height: number, content: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`
  )}`;
const range = (count: number, of: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => of(i)).join('');
const circle = (x: number, y: number, radius: number, look: string) =>
  `<circle cx="${x}" cy="${y}" r="${radius}" ${look}/>`;
const rect = (x: number, y: number, width: number, height: number, fill: string, radius = 0) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
const text = (content: string, size: number, look = '') =>
  `<text x="50" y="${50 + size * 0.36}" font-size="${size}" font-weight="900" font-family="system-ui, sans-serif" text-anchor="middle" ${look}>${content}</text>`;

function flower(x: number, y: number, radius: number): string {
  const petal = (i: number) => {
    const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)].map((at) => at * radius * 0.58);
    return circle(x + dx, y + dy, radius * 0.42, 'fill="#ee5f97"');
  };
  return range(5, petal) + circle(x, y, radius * 0.22, 'fill="#fff3b0"');
}

/** The pattern of waves of kimonos: each row covers half of the one above */
const WAVES = range(6, (row) =>
  range(4, (i) =>
    [11.4, 7.6, 3.8]
      .map((radius) =>
        circle(
          (i - 1) * 24 + (row % 2) * 12,
          row * 12,
          radius,
          'fill="#1f4e8c" stroke="#b5d8fb" stroke-width="1.3"'
        )
      )
      .join('')
  )
);

const INVADER = [
  '   ##   ',
  '  ####  ',
  ' ###### ',
  '## ## ##',
  '########',
  '  #  #  ',
  ' # ## # ',
  '# #  # #'
];
const invader = (x: number, y: number, size: number, fill: string) =>
  `<g shape-rendering="crispEdges">${INVADER.flatMap((row, i) =>
    [...row].map((pixel, k) =>
      pixel === '#' ? rect(x + k * size, y + i * size, size, size, fill) : ''
    )
  ).join('')}</g>`;

/** Of a pigeon that walked over it */
const footprint = (x: number, y: number, angle: number) =>
  `<path transform="translate(${x} ${y}) rotate(${angle})" d="M0 7V-8M0 2L-6-5M0 2L6-5" stroke="#d9415f" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
const PIGEON = `${circle(50, 50, 48, 'fill="#eef1f6"')}
<path d="M44 78v12M56 78v12" stroke="#d9415f" stroke-width="4"/>
<path d="M14 72L34 44Q50 34 66 48Q74 78 46 80Q28 80 14 72" fill="#7d889b"/>
<path d="M22 70Q40 48 56 56Q52 74 22 70" fill="#4d576a"/>
<path d="M50 42L54 24H74L70 56Q58 60 50 42" fill="#2f9e78"/>
<path d="M52 44L70 46L69 58Q58 60 52 44" fill="#8b4fc0"/>
${circle(64, 24, 11, 'fill="#5d687c"')}${circle(67, 22, 3.4, 'fill="#ff8a1f"')}
<path d="M74 22L86 27L74 29" fill="#33302e"/>`;

/** Tubes across the whole tile, `at` is where from */
const tube = (at: number, color: string) =>
  [
    [14, color, 0.35],
    [6, color, 1],
    [1.8, '#ffffff', 0.9]
  ]
    .map(
      ([width, stroke, opacity]) =>
        `<path d="M${at + 12} -12L${at - 60} 60" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}"/>`
    )
    .join('');

const sold = (
  name: string,
  color: string,
  tile: string,
  emblem: string,
  glow?: number
): PhoneCase => ({
  name,
  color,
  background: `${color} url("${svg(48, 48, tile)}")`,
  tile,
  emblem,
  glow
});

export const PHONE_CASES: PhoneCase[] = [
  { name: 'Black', color: '#1a1a1e' },
  { name: 'White', color: '#f1f1ee' },
  { name: 'Blue', color: '#2f5fc4' },
  { name: 'Red', color: '#c62f33' },
  { name: 'Pink', color: '#ef7fb2' },
  // From the mall: see `GOODS`
  sold(
    'Sakura',
    '#ffd3e2',
    flower(13, 13, 10) + flower(36, 35, 8) + circle(38, 9, 2, 'fill="#ee5f97"'),
    flower(50, 50, 46)
  ),
  sold(
    'Great wave',
    '#1f4e8c',
    WAVES,
    circle(50, 50, 48, 'fill="#eaf4ff"') + circle(50, 40, 27, 'fill="#d8352a"') + text('🌊', 66)
  ),
  // What's in one, a layer after the other
  sold(
    'Doner',
    '#b5652b',
    rect(0, 0, 48, 10, '#8a4316') +
      rect(0, 10, 48, 8, '#c97b3a') +
      '<path d="M0 18h48v5q-4 4-8 0t-8 0t-8 0t-8 0t-8 0t-8 0" fill="#5fae3a"/>' +
      rect(0, 26, 48, 4, '#f6efe0') +
      rect(0, 30, 48, 7, '#9c4f1e') +
      rect(0, 37, 48, 5, '#d8352a') +
      rect(0, 42, 48, 6, '#ecc07c'),
    circle(50, 50, 48, 'fill="#f6e7c8"') + text('🥙', 70)
  ),
  sold(
    'Pigeon',
    '#8d97a8',
    rect(0, 0, 48, 5, '#2f9e78') +
      rect(0, 5, 48, 4, '#8b4fc0') +
      footprint(13, 24, 25) +
      footprint(35, 36, -20),
    PIGEON
  ),
  sold(
    'Arcade',
    '#1b1038',
    invader(2, 2, 2.5, '#3dff8b') +
      invader(26, 26, 2.5, '#ff3dbb') +
      rect(33, 9, 5, 5, '#ffe14a') +
      rect(9, 33, 5, 5, '#3dc8ff'),
    invader(6, 6, 11, '#3dff8b')
  ),
  // Of its case, not of the phone: we see what's inside
  sold(
    'Transparent',
    '#b9d8d3',
    '<path d="M0 8H20V30H48M34 0V18H48M0 18H8V48M34 48V38H48M0 38H22V48" stroke="#2f8f78" stroke-width="2" fill="none"/>' +
      rect(14, 12, 13, 13, '#24313a', 1.5) +
      rect(30, 32, 9, 6, '#24313a', 1) +
      circle(8, 32, 2.6, 'fill="#e0ae2f"') +
      circle(41, 9, 2.6, 'fill="#e0ae2f"'),
    range(
      7,
      (i) => rect(2, 14 + i * 11, 96, 5, '#e0ae2f') + rect(14 + i * 11, 2, 5, 96, '#e0ae2f')
    ) +
      rect(10, 10, 80, 80, '#24313a', 6) +
      text('鳩1', 38, 'fill="#dff5ef"')
  ),
  sold(
    'Neon',
    '#120a24',
    range(5, (i) => tube(i * 24, i % 2 === 0 ? '#ff2fa0' : '#22d3ee')),
    circle(50, 50, 46, 'fill="#120a24" stroke="#ff2fa0" stroke-width="5"') +
      text('電', 60, 'fill="#e6fbff" stroke="#22d3ee" stroke-width="5" paint-order="stroke"'),
    1
  ),
  sold(
    'Solid gold',
    '#e0ae2f',
    `<linearGradient id="g" gradientUnits="userSpaceOnUse" x2="24" y2="24" spreadMethod="repeat">
<stop stop-color="#f3cf5c"/><stop offset=".35" stop-color="#b87d14"/><stop offset=".6" stop-color="#e0ae2f"/><stop offset=".85" stop-color="#fff6c9"/><stop offset="1" stop-color="#f3cf5c"/>
</linearGradient>${rect(0, 0, 48, 48, 'url(#g)')}`,
    circle(50, 50, 45, 'fill="#e0ae2f" stroke="#8a5a0c" stroke-width="4"') +
      text('金', 62, 'fill="#8a5a0c"'),
    0.45
  ),
  // The only one that isn't sold: see `case_secret`
  sold(
    'Question mark',
    '#0c0c10',
    '<g fill="none" stroke="#6b5420" stroke-width="1.2">' +
      circle(12, 13, 7, 'stroke-dasharray="2.4 1.6"') +
      circle(36, 36, 8, 'stroke-dasharray="2.4 1.6"') +
      rect(29, 7, 13, 11, 'none', 2) +
      rect(6, 31, 12, 12, 'none', 2) +
      '</g>',
    text('?', 96, 'fill="#e0ae2f"'),
    0.25
  )
];
const caseAt = (index: number) => PHONE_CASES[index] ?? PHONE_CASES[0];

/** In meters: upright, its screen faces +z, from its middle */
export const PHONE_SIZE = { width: 0.085, height: 0.17, depth: 0.014 };
/** Of the pictures of its two sides. Everything on them is in these */
const PICTURE = { width: 128, height: 256 };
const CAMERA = { at: 10, size: 48, radius: 12 };

/** The back of the phone in it, as a picture: the address of an image */
export function pictureOfCase(index: number): string {
  const { color, tile, emblem } = caseAt(index);
  const { width, height } = PICTURE;
  const { at, size, radius } = CAMERA;
  const lens = (x: number, y: number) =>
    circle(at + x, at + y, 8.5, 'fill="#05060a" stroke="#6b7280" stroke-width="2"') +
    circle(at + x - 2.5, at + y - 2.5, 2.2, 'fill="#7c9cff"');
  return svg(
    width,
    height,
    `<pattern id="t" width="32" height="32" viewBox="0 0 48 48" patternUnits="userSpaceOnUse">${tile ?? ''}</pattern>
${rect(0, 0, width, height, color)}${tile ? rect(0, 0, width, height, 'url(#t)') : ''}
<g transform="translate(14 112)">${emblem ?? ''}</g>
${rect(at, at, size, size, '#26272d', radius)}${lens(15, 15)}${lens(33, 33)}${circle(at + 33, at + 15, 3.5, 'fill="#fff6d8"')}`
  );
}

function drawScreen(context: CanvasRenderingContext2D) {
  const { width, height } = PICTURE;
  const sky = context.createLinearGradient(0, 0, 0, height);
  for (const [i, color] of ['#5b3fd6', '#e8568f', '#ffb45e'].entries())
    sky.addColorStop(i / 2, color);
  context.fillStyle = sky;
  context.beginPath();
  context.roundRect(9, 9, width - 18, height - 18, 9);
  context.fill();
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.font = '700 30px system-ui, sans-serif';
  context.fillText('13:37', width / 2, 58);
  const APPS = ['#22c55e', '#facc15', '#38bdf8', '#f5f5f4', '#ef4444', '#a78bfa', '#fb923c'];
  for (let i = 0; i < 12; i++) {
    context.fillStyle = APPS[(i * 3) % APPS.length];
    context.beginPath();
    context.roundRect(18 + (i % 4) * 24.5, 142 + Math.floor(i / 4) * 32, 18, 18, 5);
    context.fill();
  }
}

/** One material a case: its back on the left of the picture, and its front on the right */
function buildMaterial(index: number): THREE.MeshStandardMaterial {
  const { color, glow = 0 } = caseAt(index);
  const { width, height } = PICTURE;
  const [look, light] = [newCanvas(512, 512), newCanvas(512, 512)];
  for (const { context } of [look, light]) context.scale(2, 2);
  function draw(back: HTMLImageElement | null) {
    const { context } = look;
    context.fillStyle = color;
    context.fillRect(0, 0, 2 * width, height);
    for (const x of back ? [0, width] : []) context.drawImage(back!, x, 0, width, height);
    context.fillStyle = '#08080c';
    context.beginPath();
    context.roundRect(width + 6, 6, width - 12, height - 12, 11);
    context.fill();

    light.context.fillStyle = '#000000';
    light.context.fillRect(0, 0, 2 * width, height);
    light.context.globalAlpha = glow;
    light.context.drawImage(look.canvas, 0, 0, 2 * width, height);
    light.context.globalAlpha = 1;
    light.context.save();
    light.context.translate(width, 0);
    drawScreen(light.context);
    light.context.restore();
  }
  draw(null);
  const [map, emissiveMap] = [look, light].map(({ canvas }) => canvasTexture(canvas));
  const picture = new Image();
  picture.onload = () => {
    draw(picture);
    map.needsUpdate = emissiveMap.needsUpdate = true;
  };
  picture.src = pictureOfCase(index);
  return new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: 0xffffff,
    roughness: 0.35
  });
}

/** With round corners, from its middle */
function buildSlab(width: number, height: number, depth: number, radius: number) {
  const [x, y] = [width / 2 - radius, height / 2 - radius];
  const shape = new THREE.Shape();
  shape.absarc(x, y, radius, 0, Math.PI / 2);
  shape.absarc(-x, y, radius, Math.PI / 2, Math.PI);
  shape.absarc(-x, -y, radius, Math.PI, 1.5 * Math.PI);
  shape.absarc(x, -y, radius, 1.5 * Math.PI, 2 * Math.PI);
  const bevel = depth / 5;
  return new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments: 4
  }).translate(0, 0, bevel - depth / 2);
}

function buildGeometry(): THREE.BufferGeometry {
  const { width, height, depth } = PHONE_SIZE;
  const scale = width / PICTURE.width;
  const middle = (CAMERA.at + CAMERA.size / 2) * scale;
  const size = CAMERA.size * scale;
  const geometry = mergeGeometries([
    buildSlab(width, height, depth, 0.012),
    buildSlab(size, size, 0.005, CAMERA.radius * scale).translate(
      width / 2 - middle,
      height / 2 - middle,
      -depth / 2 - 0.001
    )
  ]);
  // The pictures go straight through it. Its sides are the edges of the back
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / width;
    const isFront = normal.getZ(i) > 0.9;
    uv.setXY(i, isFront ? 0.75 + x / 2 : 0.25 - x / 2, position.getY(i) / height + 0.5);
  }
  return geometry;
}

// Shared by all the phones: three.js sends them again if someone disposes of theirs
let geometry: THREE.BufferGeometry | null = null;
const materials = new Map<number, THREE.MeshStandardMaterial>();

/** The one others see in someone's hand, with its screen on. A single thing to draw */
export function buildPhone(phoneCase: number): THREE.Object3D {
  const index = PHONE_CASES[phoneCase] ? phoneCase : 0;
  geometry ??= buildGeometry();
  const material = materials.get(index) ?? buildMaterial(index);
  materials.set(index, material);
  const phone = new THREE.Mesh(geometry, material);
  // Not to dispose of with whoever holds it, see `disposePhones`
  phone.userData.isShared = true;
  return phone;
}

/** When the house closes */
export function disposePhones() {
  geometry?.dispose();
  for (const material of materials.values()) {
    material.map?.dispose();
    material.emissiveMap?.dispose();
    material.dispose();
  }
}
