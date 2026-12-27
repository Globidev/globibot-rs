// The jukebox of the living room. What it plays is heard in the whole house, by the player of
// YouTube in `JukeboxPanel.svelte`: this is only how it looks
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { JUKEBOX, JUKEBOX_SPOT } from './house';
import { cylinder, DARK_WOOD, glow, place, WOOD } from './living-room';

const REACH = 2.4;

export const isNearJukebox = (x: number, z: number) =>
  Math.hypot(x - JUKEBOX_SPOT.x, z - JUKEBOX_SPOT.z - JUKEBOX.depth) < REACH;

const { width, depth } = JUKEBOX;
// Where its round top starts
const SHOULDER = 1.15;
const FRONT = depth + 0.02;
const BARS = 9;

/** Around the front, like the tubes of the old ones. From its foot up, over the top and down */
function buildTube(radius: number): THREE.BufferGeometry {
  const points = [
    new THREE.Vector3(-radius, 0.12, 0),
    ...Array.from({ length: 13 }, (_, i) => {
      const angle = Math.PI * (1 - i / 12);
      return new THREE.Vector3(Math.cos(angle) * radius, SHOULDER + Math.sin(angle) * radius, 0);
    }),
    new THREE.Vector3(radius, 0.12, 0)
  ];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.035, 8);
}

export function createJukebox() {
  const top = cylinder(width / 2, width / 2, depth, [0, SHOULDER, depth / 2], WOOD);
  top.rotation.x = Math.PI / 2;
  const back = cylinder(0.37, 0.37, 0.02, [0, SHOULDER, depth + 0.005], 0x18181b);
  back.rotation.x = Math.PI / 2;
  const solid = mergeBoxes([
    box([width, SHOULDER, depth], [0, SHOULDER / 2, depth / 2], WOOD),
    box([width + 0.08, 0.1, depth + 0.06], [0, 0.05, depth / 2], DARK_WOOD),
    top,
    back,
    // The grill, behind the bars
    box([0.72, 0.5, 0.02], [0, 0.42, depth + 0.005], 0x18181b),
    // The buttons
    ...Array.from({ length: 8 }, (_, i) =>
      box([0.06, 0.035, 0.03], [(i - 3.5) * 0.085, 0.72, depth + 0.02], 0xf5e6c8)
    )
  ]);
  const tubes = [0.46, 0.39].map((radius) => {
    const tube = glow(buildTube(radius), { color: 0xffffff });
    tube.position.z = FRONT;
    return tube;
  });

  const record = new THREE.Group();
  record.position.set(0, SHOULDER + 0.06, FRONT + 0.01);
  const disc = glow(new THREE.CircleGeometry(0.25, 32), { color: 0x0a0a0c });
  const label = glow(new THREE.CircleGeometry(0.09, 24), { color: 0xdc2626 });
  // To see it turn
  const shine = glow(new THREE.CircleGeometry(0.245, 6, 0.2, 0.5), { color: 0x3f3f46 });
  const dot = glow(new THREE.CircleGeometry(0.02, 8), { color: 0xf5e6c8 });
  shine.position.z = 0.002;
  label.position.z = 0.004;
  dot.position.set(0.05, 0, 0.006);
  record.add(disc, shine, label, dot);

  const bars = Array.from({ length: BARS }, (_, i) => {
    const bar = glow(new THREE.PlaneGeometry(0.05, 0.42).translate(0, 0.21, 0), {
      color: new THREE.Color().setHSL(0.05 + i * 0.09, 0.9, 0.55)
    });
    bar.position.set((i - (BARS - 1) / 2) * 0.075, 0.2, FRONT);
    return bar;
  });

  const { canvas, context } = newCanvas(512, 72);
  const texture = canvasTexture(canvas);
  const screen = glow(new THREE.PlaneGeometry(0.72, 0.1), { map: texture });
  screen.position.set(0, 0.81, FRONT);
  let shown: string | null | undefined;
  function show(title: string | null) {
    if (title === shown) return;
    shown = title;
    context.fillStyle = '#1c1107';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = title ? '#fbbf24' : '#92602a';
    context.font = '600 38px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const text = title && title.length > 34 ? `${title.slice(0, 33)}…` : title;
    context.fillText(text ?? 'PICK A SONG', canvas.width / 2, canvas.height / 2, 492);
    texture.needsUpdate = true;
  }

  const group = place(JUKEBOX_SPOT, [solid, ...tubes, record, ...bars, screen]);
  setTarget(group, { type: 'jukebox' });

  return {
    group,
    /** `title` is what it plays, null for nothing. `seconds` is the time, still for who wants that */
    update(seconds: number, title: string | null) {
      show(title);
      tubes.forEach(({ material }, i) =>
        (material as THREE.MeshBasicMaterial).color.setHSL(
          (seconds * (title ? 0.12 : 0.02) + i * 0.25) % 1,
          0.9,
          title ? 0.6 : 0.35
        )
      );
      if (title) record.rotation.z = -seconds * 3.5;
      bars.forEach((bar, i) => {
        // ponytail: it doesn't hear the music, YouTube keeps that to itself
        const beat =
          Math.abs(Math.sin(seconds * (3.1 + i * 0.37) + i * 1.9)) *
          (0.6 + 0.4 * Math.sin(seconds * 7.5 + i));
        bar.scale.y = title ? 0.12 + 0.88 * beat : 0.05;
      });
    }
  };
}
