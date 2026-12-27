// The arcade cabinets. We play on their screens, up close. The others see us stand in front
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { GAMES, HEIGHT, WIDTH, write, type Game, type Sound } from './arcade-games';
import { canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { ARCADE_SPOTS } from './house';
import { buildCabinet, glow, place } from './living-room';

/** The best first, by index in `GAMES`. Same as in the llm plugin */
export type HighScores = Record<number, { member: DiscordMember; score: number }[]>;

const SCREEN = { width: 0.56, height: 0.42, y: 1.34, z: 0.53, tilt: 0.25 };
const COLORS = [0xdc2626, 0x16a34a, 0xea580c, 0x4b5563];
const PLAYER_DISTANCE = 1.3;
// Of the pointer when keys move it, in pixels per second
const KEY_SPEED = 520;
// Not to start again with the last clicks of a game
const PAUSE_SECONDS = 0.9;

/** The one within reach, null when there's none. The last one is out of order */
export function closestCabinet(x: number, z: number): number | null {
  const index = ARCADE_SPOTS.findIndex((spot) => Math.abs(spot.z - z) < 0.7);
  return x < ARCADE_SPOTS[0].x + 2.6 && index in GAMES ? index : null;
}

export const playerSpot = (cabinet: number) => ({
  x: ARCADE_SPOTS[cabinet].x + PLAYER_DISTANCE,
  z: ARCADE_SPOTS[cabinet].z
});

export function createArcade(callbacks: {
  onover: (cabinet: number, score: number) => void;
  hasSound: () => boolean;
}) {
  const group = new THREE.Group();
  const cabinets = ARCADE_SPOTS.map((spot, i) => {
    const { canvas, context } = newCanvas(WIDTH, HEIGHT);
    const texture = canvasTexture(canvas);
    const screen = glow(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), { map: texture });
    screen.position.set(0, SCREEN.y, SCREEN.z);
    screen.rotation.x = -SCREEN.tilt;
    const marquee = glow(new THREE.PlaneGeometry(0.68, 0.22), {
      map: drawMarquee(GAMES[i]?.name ?? 'OUT OF ORDER', GAMES[i]?.color ?? '#9ca3af')
    });
    marquee.position.set(0, 1.86, 0.712);
    const body = mergeBoxes(buildCabinet(COLORS[i % COLORS.length]));
    const cabinet = place(spot, [body, screen, marquee]);
    if (i in GAMES) setTarget(cabinet, { type: 'arcade', cabinet: i });
    group.add(cabinet);
    return { screen, context, texture };
  });

  let highScores: HighScores | null = null;
  let playing: number | null = null;
  // Null before the first one
  let game: Game | null = null;
  // Since the last game ended
  let waited = Infinity;
  let isRecord = false;
  let pointer = { x: WIDTH / 2, y: HEIGHT / 2 };
  let isPressed = false;

  let audio: AudioContext | null = null;
  function play(sound: Sound) {
    if (!callbacks.hasSound()) return;
    // Only after a click or a key: browsers wouldn't play anything before
    audio ??= new AudioContext();
    const [from, to, seconds] = {
      hit: [330, 220, 0.06],
      good: [520, 1040, 0.12],
      miss: [200, 70, 0.3]
    }[sound];
    const now = audio.currentTime;
    const [oscillator, volume] = [audio.createOscillator(), audio.createGain()];
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
    volume.gain.setValueAtTime(0.05, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds);
  }

  function drawIdle(cabinet: number) {
    const { context, texture } = cabinets[cabinet];
    context.fillStyle = '#0b1020';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const { name, hint, color } = GAMES[cabinet] ?? { name: '', hint: '', color: '' };
    if (!name) {
      write(context, 'OUT OF ORDER', WIDTH / 2, 200, 56, '#f87171');
      write(context, 'Garlic sauce in the coin slot.', WIDTH / 2, 270, 26, '#9ca3af');
      write(context, 'Ask the bossman.', WIDTH / 2, 305, 26, '#9ca3af');
    } else {
      const isOver = playing === cabinet && game !== null;
      write(context, isOver ? 'GAME OVER' : name, WIDTH / 2, 52, 52, color);
      if (isOver) write(context, `${game!.score}`, WIDTH / 2, 118, 64);
      else if (playing === cabinet) write(context, hint, WIDTH / 2, 112, 20);
      if (isOver && isRecord) write(context, 'NEW HOUSE RECORD', WIDTH / 2, 170, 28, '#fde047');
      const best = highScores?.[cabinet] ?? [];
      if (best.length === 0) write(context, 'No high scores yet', WIDTH / 2, 280, 26, '#9ca3af');
      best.forEach(({ member, score }, i) => {
        const y = 212 + i * 40;
        const rowColor = i === 0 ? '#fde047' : '#e5e7eb';
        write(context, `${i + 1}  ${member.username.slice(0, 18)}`, 110, y, 28, rowColor, 'left');
        write(context, `${score}`, 530, y, 28, rowColor, 'right');
      });
      const start = playing === cabinet ? 'CLICK OR SPACE TO START' : 'INSERT COIN';
      write(context, start, WIDTH / 2, 444, 28, '#22d3ee');
    }
    texture.needsUpdate = true;
  }
  const drawAll = () => cabinets.forEach((_, i) => drawIdle(i));
  drawAll();

  const isRunning = () => game !== null && !game.isOver;

  return {
    group,
    get playing() {
      return playing;
    },
    showScores(newScores: HighScores | null) {
      if (newScores === highScores) return;
      highScores = newScores;
      cabinets.forEach((_, i) => {
        if (i !== playing || !isRunning()) drawIdle(i);
      });
    },
    /** Null to leave. A game that isn't over doesn't count then */
    play(cabinet: number | null) {
      const before = playing;
      playing = cabinet;
      game = null;
      waited = Infinity;
      isPressed = false;
      if (before !== null) drawIdle(before);
      if (cabinet !== null) drawIdle(cabinet);
    },
    /** Where a ray from the camera hits the screen */
    pointAt(ray: THREE.Ray) {
      if (playing === null) return;
      const { screen } = cabinets[playing];
      const inverse = screen.matrixWorld.clone().invert();
      const { origin, direction } = ray.clone().applyMatrix4(inverse);
      if (direction.z >= 0) return;
      const at = origin.addScaledVector(direction, -origin.z / direction.z);
      pointer = {
        x: THREE.MathUtils.clamp((at.x / SCREEN.width + 0.5) * WIDTH, 0, WIDTH),
        y: THREE.MathUtils.clamp((0.5 - at.y / SCREEN.height) * HEIGHT, 0, HEIGHT)
      };
    },
    press: () => void (isPressed = true),
    /** `right` and `forward` come from the keys, from -1 to 1 */
    update(seconds: number, right: number, forward: number) {
      if (playing === null) return;
      waited += seconds;
      const wasPressed = isPressed;
      isPressed = false;
      if (!isRunning()) {
        if (!wasPressed || waited < PAUSE_SECONDS) return;
        game = GAMES[playing].create(play);
        return;
      }
      const distance = KEY_SPEED * seconds;
      pointer = {
        x: THREE.MathUtils.clamp(pointer.x + right * distance, 0, WIDTH),
        y: THREE.MathUtils.clamp(pointer.y - forward * distance, 0, HEIGHT)
      };
      game!.update(seconds, { ...pointer, isPressed: wasPressed });
      if (game!.isOver) {
        waited = 0;
        isRecord = game!.score > (highScores?.[playing]?.[0]?.score ?? 0);
        callbacks.onover(playing, game!.score);
        return drawIdle(playing);
      }
      const { context, texture } = cabinets[playing];
      game!.draw(context);
      texture.needsUpdate = true;
    },
    /** For a camera that looks straight at the screen, at `pitch` */
    eye(cabinet: number, fov: number, aspect: number): THREE.Vector3 {
      const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const distance = Math.max(
        (SCREEN.height * 0.66) / half,
        (SCREEN.width * 0.53) / (half * aspect)
      );
      // The buttons are under it
      const middle = new THREE.Vector3(0, -0.035, distance);
      return cabinets[cabinet].screen.localToWorld(middle);
    },
    pitch: -SCREEN.tilt,
    yaw: ARCADE_SPOTS[0].rotationY,
    dispose: () => void audio?.close()
  };
}

function drawMarquee(name: string, color: string): THREE.Texture {
  const { canvas, context } = newCanvas(512, 166);
  context.fillStyle = '#111827';
  context.fillRect(0, 0, 512, 166);
  context.strokeStyle = color;
  context.lineWidth = 10;
  context.strokeRect(5, 5, 502, 156);
  context.font = 'italic 900 78px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.fillText(name, 256, 86, 460);
  return canvasTexture(canvas);
}
