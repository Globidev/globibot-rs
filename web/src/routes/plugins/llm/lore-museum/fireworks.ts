// Over the city, around the terrace. Every rocket only depends on the time: everyone sees the same
import * as THREE from 'three';
import { canvasTexture, newCanvas } from './furniture';

const EVERY_SECONDS = 0.42;
const RISE_SECONDS = 1.1;
const BURST_SECONDS = 2.6;
const SPARKS = 150;
const AT_ONCE = Math.ceil((RISE_SECONDS + BURST_SECONDS) / EVERY_SECONDS) + 1;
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

export function createFireworks() {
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

  const spark = new THREE.Vector3();
  const color = new THREE.Color();
  return {
    points,
    /** `seconds` since they started, null when there are none */
    update(seconds: number | null) {
      points.visible = seconds !== null;
      if (seconds === null) return;
      const newest = Math.floor(seconds / EVERY_SECONDS);
      for (let i = 0; i < AT_ONCE; i++) {
        const index = newest - i;
        const { top, size, color: main, other } = rocketAt(Math.max(index, 0));
        const age = seconds - index * EVERY_SECONDS;
        const burst = age - RISE_SECONDS;
        const isGone = index < 0 || burst > BURST_SECONDS;
        // Fast, then hanging in the air
        const spread = size * (1 - Math.exp(-2.6 * Math.max(burst, 0)));
        const light = burst < 0 ? 1 : (1 - burst / BURST_SECONDS) ** 0.9;
        for (let j = 0; j < SPARKS; j++) {
          const at = i * SPARKS + j;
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
          if (isGone) color.setScalar(0);
          positions.setXYZ(at, spark.x, spark.y, spark.z);
          colors.setXYZ(at, color.r, color.g, color.b);
        }
      }
      positions.needsUpdate = true;
      colors.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      points.material.map?.dispose();
      points.material.dispose();
    }
  };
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
