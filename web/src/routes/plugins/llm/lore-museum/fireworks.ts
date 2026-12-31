// Over the city, around the terrace. Every rocket only depends on the time: everyone sees the same
import * as THREE from 'three';
import { canvasTexture, newCanvas } from './furniture';
import { FIREWORKS_SECONDS } from './newyear';

const EVERY_SECONDS = 0.42;
const RISE_SECONDS = 1.1;
const BURST_SECONDS = 2.6;
const SPARKS = 150;
/** The finale: they come faster, until the last ones are gone in time */
const FINALE_EVERY_SECONDS = 0.15;
const BEFORE_FINALE = Math.round((FIREWORKS_SECONDS - 30) / EVERY_SECONDS);
const FINALE_AT = BEFORE_FINALE * EVERY_SECONDS;
const LAST_SECONDS = FIREWORKS_SECONDS - RISE_SECONDS - BURST_SECONDS;
const AT_ONCE = Math.ceil((RISE_SECONDS + BURST_SECONDS) / FINALE_EVERY_SECONDS) + 1;

/** When a rocket leaves, in seconds */
export const launchOf = (index: number) =>
  index < BEFORE_FINALE
    ? index * EVERY_SECONDS
    : FINALE_AT + (index - BEFORE_FINALE) * FINALE_EVERY_SECONDS;
/** The latest rocket that left */
export function newestAt(seconds: number) {
  const at = Math.min(seconds, LAST_SECONDS);
  return at < FINALE_AT
    ? Math.floor(at / EVERY_SECONDS)
    : BEFORE_FINALE + Math.floor((at - FINALE_AT) / FINALE_EVERY_SECONDS);
}
const GROUND = -14;
const COLORS = [0xff4d6d, 0xffd166, 0x4cc9f0, 0xb388ff, 0x80ed99, 0xff9f1c, 0xffffff].map(
  (color) => new THREE.Color(color)
);

// Even over a sphere
const DIRECTIONS = Array.from({ length: SPARKS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / SPARKS;
  const angle = i * Math.PI * (3 - Math.sqrt(5));
  const across = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(angle) * across, y, Math.sin(angle) * across);
});

/** From 0 to 1, always the same for a rocket */
function random(rocket: number, salt: number): number {
  const value = Math.sin(rocket * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function rocketAt(index: number) {
  // Mostly in the south, above the pool, and some in front of the windows in the east and the west
  const side = [0, 0, 1, 0, -1][index % 5];
  const along = (random(index, 1) - 0.5) * 110;
  const away = 50 + random(index, 2) * 36;
  return {
    top: new THREE.Vector3(
      side === 0 ? along : side * away,
      11 + random(index, 3) * 22,
      side === 0 ? away + 16 : along * 0.6
    ),
    size: 12 + random(index, 4) * 11,
    color: COLORS[Math.floor(random(index, 5) * COLORS.length)],
    other: COLORS[Math.floor(random(index, 6) * COLORS.length)]
  };
}

/** `onburst` is called for each, with how big it is, from 0 to 1 */
export function createFireworks(onburst: (size: number) => void) {
  const count = AT_ONCE * SPARKS;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 2.4,
      map: sparkTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  points.frustumCulled = false;
  points.raycast = () => {};
  points.visible = false;
  const pictures = createPictures(points.material.map!);
  points.add(pictures.points);
  // The last one that was heard
  let heard = Infinity;

  const spark = new THREE.Vector3();
  const color = new THREE.Color();
  return {
    points,
    /** `seconds` since they started, null when there are none. The pictures are for a new `year` */
    update(seconds: number | null, year: number | null) {
      points.visible = seconds !== null;
      if (seconds === null) return;
      if (pictures.update(seconds, year)) onburst(1);
      const newest = newestAt(seconds);
      // Not the ones from before we came
      if (heard > newest) heard = newest;
      let shown = 0;
      for (let i = 0; i < AT_ONCE; i++) {
        const index = newest - i;
        const { top, size, color: main, other } = rocketAt(Math.max(index, 0));
        const age = seconds - launchOf(index);
        const burst = age - RISE_SECONDS;
        if (index < 0 || burst > BURST_SECONDS) break;
        if (burst >= 0 && index > heard) {
          heard = index;
          onburst(size / 23);
        }
        // Fast, then hanging in the air
        const spread = size * (1 - Math.exp(-2.6 * Math.max(burst, 0)));
        const light = burst < 0 ? 1 : (1 - burst / BURST_SECONDS) ** 0.9;
        for (let j = 0; j < SPARKS; j++) {
          const at = shown * SPARKS + j;
          if (burst < 0) {
            // A short trail
            const rise = Math.max(0, age - j * 0.003) / RISE_SECONDS;
            spark.copy(top);
            spark.y = GROUND + (top.y - GROUND) * (1 - (1 - rise) ** 2);
            color.set(0xffd9a0).multiplyScalar(0.05 * (1 - j / SPARKS));
          } else {
            spark.copy(DIRECTIONS[j]).multiplyScalar(spread).add(top);
            spark.y -= 1.5 * burst * burst;
            // They glitter as they go
            const glitter = burst > 1 ? 0.5 + 0.5 * Math.sin(age * 40 + j * 2.4) : 1;
            color.copy(j % 3 === 0 ? other : main).multiplyScalar(light * glitter);
          }
          positions.setXYZ(at, spark.x, spark.y, spark.z);
          colors.setXYZ(at, color.r, color.g, color.b);
        }
        shown++;
      }
      geometry.setDrawRange(0, shown * SPARKS);
      positions.needsUpdate = true;
      colors.needsUpdate = true;
    },
    dispose() {
      pictures.dispose();
      geometry.dispose();
      points.material.map?.dispose();
      points.material.dispose();
    }
  };
}

type Picture = 'year' | 'doner' | 'pigeon';
/** When they burst, in seconds. The last ones are in the finale */
export const PICTURES: { at: number; picture: Picture }[] = [
  { at: 3, picture: 'year' },
  { at: 60, picture: 'doner' },
  { at: 120, picture: 'pigeon' },
  { at: 180, picture: 'doner' },
  { at: 240, picture: 'pigeon' },
  { at: 273, picture: 'doner' },
  { at: 281, picture: 'pigeon' },
  { at: 289, picture: 'year' }
];
export const PICTURE_SECONDS = 6;
const PICTURE_SPARKS = 900;
/** Next to the doner that came down, on the side where nothing hides them */
const PICTURE_SPOT = new THREE.Vector3(-22, 36, 84);
/** In meters per pixel */
const PICTURE_SCALE = 0.25;

/** Bursts that draw something, towards the house in the north */
function createPictures(map: THREE.Texture) {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(PICTURE_SPARKS * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(PICTURE_SPARKS * 3), 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 1.35,
      map,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  points.position.copy(PICTURE_SPOT);
  points.frustumCulled = false;
  points.raycast = () => {};
  let drawn: { name: string; sparks: ReturnType<typeof sparksOf> } | null = null;
  let last: number | null = null;

  return {
    points,
    /** Whether one just burst */
    update(seconds: number, year: number | null): boolean {
      const index = PICTURES.findLastIndex(({ at }) => at <= seconds);
      const age = index < 0 ? Infinity : seconds - PICTURES[index].at;
      points.visible = year !== null && age < PICTURE_SECONDS;
      if (!points.visible) return false;
      const { picture } = PICTURES[index];
      const name = picture === 'year' ? String(year) : picture;
      if (drawn?.name !== name) drawn = { name, sparks: sparksOf(name) };
      const spread = 1 - Math.exp(-4 * age);
      const light = Math.min(1, (PICTURE_SECONDS - age) / 2.5);
      drawn.sparks.forEach(({ x, y, color }, i) => {
        const glitter = age > 1.5 ? 0.6 + 0.4 * Math.sin(age * 30 + i * 2.4) : 1;
        positions.setXYZ(i, x * spread, y * spread - 0.12 * age * age, 0);
        const shade = light * glitter;
        colors.setXYZ(i, color.r * shade, color.g * shade, color.b * shade);
      });
      positions.needsUpdate = colors.needsUpdate = true;
      const isNew = last !== index && age < 0.5;
      last = index;
      return isNew;
    },
    dispose() {
      geometry.dispose();
      points.material.dispose();
    }
  };
}

/** Evenly over what's drawn, a grid that's as fine as it needs to be */
function sparksOf(name: string) {
  const { canvas, context } = newCanvas(200, 100);
  if (name === 'doner') drawDoner(context);
  else if (name === 'pigeon') drawPigeon(context);
  else {
    context.fillStyle = '#ffc940';
    context.font = '800 84px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, 100, 54);
  }
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const inside: { x: number; y: number; color: THREE.Color }[] = [];
  for (let i = 0; i < canvas.width * canvas.height; i++) {
    if (data[i * 4 + 3] < 128) continue;
    const [r, g, b] = [0, 1, 2].map((channel) => data[i * 4 + channel] / 255);
    inside.push({
      // Seen from the north, the west is on the right
      x: (canvas.width / 2 - (i % canvas.width)) * PICTURE_SCALE,
      y: (canvas.height / 2 - Math.floor(i / canvas.width)) * PICTURE_SCALE,
      color: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace)
    });
  }
  // The golden ratio picks them far from each other in the list, never twice the same
  return Array.from({ length: PICTURE_SPARKS }, (_, i) => {
    const { x, y, color } = inside[Math.floor(((i * 0.6180339887) % 1) * inside.length)];
    return { x: x + (random(i, 7) - 0.5) * 0.3, y: y + (random(i, 8) - 0.5) * 0.3, color };
  });
}

function fillShape(context: CanvasRenderingContext2D, color: string, points: [number, number][]) {
  context.fillStyle = color;
  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
  context.fill();
}
function fillEllipse(
  context: CanvasRenderingContext2D,
  color: string,
  ...[x, y, width, height, angle]: [number, number, number, number, number]
) {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, width, height, angle, 0, 2 * Math.PI);
  context.fill();
}

function drawDoner(context: CanvasRenderingContext2D) {
  for (const [x, y, color] of [
    [78, 22, '#4ade80'],
    [90, 15, '#b45309'],
    [101, 20, '#ef4444'],
    [112, 14, '#b45309'],
    [122, 22, '#4ade80']
  ] as const) {
    fillEllipse(context, color, x, y, 9, 10, 0);
  }
  fillShape(context, '#f0a840', [
    [66, 28],
    [134, 28],
    [127, 54],
    [73, 54]
  ]);
  fillShape(context, '#ef2f2f', [
    [73, 54],
    [127, 54],
    [125, 62],
    [75, 62]
  ]);
  fillShape(context, '#e8eefc', [
    [75, 62],
    [125, 62],
    [115, 98],
    [85, 98]
  ]);
}

function drawPigeon(context: CanvasRenderingContext2D) {
  fillShape(context, '#5b6fa8', [
    [60, 58],
    [24, 74],
    [28, 86],
    [72, 74]
  ]);
  fillEllipse(context, '#8fa3d9', 95, 60, 42, 24, -0.15);
  fillEllipse(context, '#34d399', 130, 40, 13, 20, 0.35);
  fillEllipse(context, '#8fa3d9', 138, 22, 15, 14, 0);
  fillShape(context, '#ffb020', [
    [150, 17],
    [170, 25],
    [150, 29]
  ]);
  fillEllipse(context, '#ffffff', 142, 19, 4, 4, 0);
  fillShape(context, '#4a5a94', [
    [112, 50],
    [58, 44],
    [44, 62],
    [90, 72]
  ]);
  for (const x of [86, 102]) context.fillRect(x, 80, 5, 18);
}

function sparkTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(32, 32);
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgb(255 255 255)');
  gradient.addColorStop(0.35, 'rgb(255 255 255 / 0.8)');
  gradient.addColorStop(1, 'rgb(255 255 255 / 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return canvasTexture(canvas);
}
