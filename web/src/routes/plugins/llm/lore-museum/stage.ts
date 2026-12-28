// The karaoke stage, in the music room: who sings, who's next, and how much people like it
import * as THREE from 'three';
import { mesh } from './accessories';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { HOUSE_HEIGHT, STAGE, STAGE_SPOT } from './house';
import type { Karaoke } from './karaoke';
import { buildNeon, cylinder, glow, place } from './living-room';
import { madeOf } from './surfaces';

const BLACK = 0x18181b;
const METAL = 0x9ca3af;
// Above the head of whoever sings
const SCREEN = { width: 3.6, height: 1.8, y: 2.8 };
// Of the applause meter, on both sides of the screen
const BARS = 10;
// How fast it goes back down, and how much one clap is worth when everyone has to
const FADE_PER_SECOND = 0.12;
const CLAP = 0.35;

export function createStage() {
  const { width, depth } = STAGE;
  const solid = [
    ...madeOf('wood', [box([width, 0.05, depth], [0, 0.025, depth / 2], 0x3b2a20)]),
    box([width, 3.9, 0.12], [0, 1.95, 0.06], 0x2a1238),
    box([SCREEN.width + 0.16, SCREEN.height + 0.16, 0.06], [0, SCREEN.y, 0.14], BLACK),
    ...[-1, 1].flatMap((side) => [
      // Speakers
      box([0.6, 1.5, 0.5], [side * (width / 2 - 0.3), 0.8, 0.4], BLACK),
      ...[0.45, 1.05].map((y, i) => {
        const cone = cylinder(0.2 - i * 0.05, 0.2 - i * 0.05, 0.02, [0, 0, 0], 0x52525b);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(side * (width / 2 - 0.3), y, 0.66);
        return cone;
      })
    ]),
    // The microphone
    cylinder(0.14, 0.16, 0.02, [0, 0.06, STAGE.microphone], METAL),
    cylinder(0.012, 0.012, 1.35, [0, 0.74, STAGE.microphone], METAL),
    mesh(new THREE.SphereGeometry(0.045, 12, 8), 0x3f3f46, [0, 1.45, STAGE.microphone - 0.02])
  ];
  const edges = glow(new THREE.BoxGeometry(width, 0.03, 0.03), { color: 0xff4fa3 });
  edges.position.set(0, 0.06, depth);
  const { canvas, context } = newCanvas(1024, 512);
  const texture = canvasTexture(canvas);
  const screen = glow(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), { map: texture });
  screen.position.set(0, SCREEN.y, 0.175);
  const neon = buildNeon('KARAOKE', 3, '#ff3d9a', '#ffe3f1');
  neon.position.set(0, 4.25, 0.1);

  const bars = [-1, 1].flatMap((side) =>
    Array.from({ length: BARS }, (_, i) => {
      const bar = glow(new THREE.PlaneGeometry(0.2, 0.13), { color: 0x27272a });
      bar.position.set(side * 2.05, SCREEN.y - 0.81 + i * 0.18, 0.13);
      bar.userData.level = i;
      return bar;
    })
  );
  const beams = [-1, 1].map((side) => {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, HOUSE_HEIGHT, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: side < 0 ? 0xff7ac8 : 0x7ad7ff,
        transparent: true,
        opacity: 0.06,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    );
    beam.raycast = () => {};
    beam.position.set(side * 0.5, HOUSE_HEIGHT / 2, 2.1);
    return { beam, side };
  });
  const group = place(STAGE_SPOT, [mergeBoxes(solid), edges, screen, neon, ...bars]);
  group.add(...beams.map(({ beam }) => beam));
  setTarget(group, { type: 'stage' });

  let shown = '';
  let level = 0;
  let applause = 0;

  function draw(karaoke: Karaoke | null) {
    const [song, next] = karaoke?.songs ?? [];
    const last = karaoke?.last;
    const isOn = karaoke?.playing != null;
    const lines = song
      ? [
          isOn ? 'ON STAGE' : 'GET READY',
          song.member.username,
          next ? `Next: ${next.member.username}` : isOn ? '👏 ❤️ 🎉 to cheer' : ''
        ]
      : [
          'OPEN MIC',
          'Who sings?',
          last ? `${last.member.username} got ${last.applause} 👏` : 'Come to the microphone'
        ];
    const text = lines.join('\n');
    if (text === shown) return;
    shown = text;
    const background = context.createLinearGradient(0, 0, 1024, 512);
    background.addColorStop(0, '#3b0a45');
    background.addColorStop(1, '#0b1a4a');
    context.fillStyle = background;
    context.fillRect(0, 0, 1024, 512);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, i) => {
      context.fillStyle = ['#ff9ad1', '#ffffff', '#fde68a'][i];
      context.font = `${i === 1 ? '900 128px' : '700 58px'} system-ui, sans-serif`;
      context.fillText(line, 512, [100, 256, 416][i], 960);
    });
    texture.needsUpdate = true;
  }

  return {
    group,
    /** `audience` is how many could clap. `time` stands still for who doesn't want motion */
    update(seconds: number, time: number, karaoke: Karaoke | null, audience: number) {
      draw(karaoke);
      const claps = karaoke?.applause ?? 0;
      if (claps > applause) level += ((claps - applause) * CLAP) / Math.max(audience, 1);
      applause = claps;
      level = THREE.MathUtils.clamp(level - FADE_PER_SECOND * seconds, 0, 1);
      for (const { material, userData } of bars) {
        const isLit = userData.level < level * BARS;
        const hue = 0.36 - 0.36 * (userData.level / (BARS - 1));
        if (isLit) material.color.setHSL(hue, 0.9, 0.55);
        else material.color.set(0x27272a);
      }
      const isOn = karaoke?.playing != null;
      for (const { beam, side } of beams) {
        beam.visible = isOn;
        beam.rotation.z = side * 0.12 * Math.sin(time * 0.7);
      }
    }
  };
}
