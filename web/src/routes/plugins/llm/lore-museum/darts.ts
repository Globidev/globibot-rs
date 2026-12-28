// The darts, between the LAN hall and the arcade. The rules are in the llm plugin: this only shows
// the game, and where a hand that isn't quite steady aims
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { colorsOf } from './character';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { DARTS_SPOT } from './house';
import { buildNeon, cylinder, glow, place } from './living-room';

/** `x` and `y` are from the middle of the board, whose doubles end at 1 */
export type Dart = { x: number; y: number; points: number; field: string };

/** Same as `View` in the llm plugin. People are the ids of visitors */
export type DartsGame = {
  players: { id: number; member: DiscordMember; left: number }[];
  turn: number | null;
  // In the board: the last turn's stay until the next one's first
  thrown: Dart[];
  thrown_by: number | null;
  is_turn_over: boolean;
  is_bust: boolean;
  winner: number | null;
  // Goes up with each
  throws: number;
  records: { member: DiscordMember; wins: number; best: number }[];
};

/** Same limits in the llm plugin */
export const MAX_PLAYERS = 4;
export const SKIP_AFTER_MS = 20_000;
export const DARTS_RULE = 'End on a double or the bullseye';

// Clockwise from the top, and where the rings end. Same in the llm plugin
const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const RINGS = { bull: 0.05, outerBull: 0.115, treble: [0.56, 0.64], double: [0.92, 1] };

/** Of the doubles, in meters. Twice a real one: it's also for whoever watches */
const RADIUS = 0.44;
const WITH_NUMBERS = 1.27;
const HEIGHT = 1.72;
const OCHE = 2.5;
const FLIGHT_SECONDS = 0.32;
/** Fingers hide what's under them */
const TOUCH_LIFT = 0.35;
const WHITE = new THREE.Color(0xffffff);

/** What the announcer shouts about a throw, null when it's nothing special */
export function callOf({ thrown, is_turn_over, is_bust, winner }: DartsGame): string | null {
  const last = thrown[thrown.length - 1];
  if (!last) return null;
  if (winner !== null) return 'Game shot, and the match!';
  if (is_bust) return 'Bust!';
  if (is_turn_over && thrown.length === 3) {
    const total = thrown.reduce((sum, { points }) => sum + points, 0);
    if (total === 180) return 'One hundred and eighty!';
    if (total === 0) return 'Nothing at all. The wall is fine, thank you.';
    return `${total}${total >= 100 ? '!' : ''}`;
  }
  return last.points === 50 ? 'Bullseye!' : null;
}

/**
 * How far from what they aim at the hand is. `held` is for how long it's been holding the throw:
 * it gets steady in a second, then tired. Null when it isn't yet
 */
export function sway(time: number, held: number | null): { x: number; y: number } {
  const steadied = THREE.MathUtils.smoothstep(held ?? 0, 0, 1.1);
  const tired = Math.max(0, (held ?? 0) - 1.6) * 0.05;
  const reach = Math.min(0.17, THREE.MathUtils.lerp(0.17, 0.045, steadied) + tired);
  return {
    x: (reach * (Math.sin(time * 1.9) + 0.5 * Math.sin(time * 4.1 + 1))) / 1.5,
    y: (reach * (Math.cos(time * 2.3) + 0.5 * Math.sin(time * 4.7))) / 1.5
  };
}

/** Where players stand: at the line for their turn, or behind it, by index */
export function standingSpot(index: number, isTheirTurn: boolean): { x: number; z: number } {
  return isTheirTurn
    ? { x: DARTS_SPOT.x + OCHE, z: DARTS_SPOT.z }
    : // On both sides, not to be behind whoever throws
      { x: DARTS_SPOT.x + OCHE + 1.1, z: DARTS_SPOT.z + [1.2, -1.2, 2.1, -2.1][index] };
}

/** Close enough to be offered a game */
export const isNearDarts = (x: number, z: number) =>
  x < DARTS_SPOT.x + 7 && Math.abs(z - DARTS_SPOT.z) < 2.9;

export function createDarts() {
  const board = place({ ...DARTS_SPOT, y: HEIGHT }, [
    // On its cupboard, with a ring for the numbers
    box([1.36, 1.36, 0.05], [0, 0, 0.025], 0x3a2217)
  ]);
  const face = glow(new THREE.CircleGeometry(RADIUS * WITH_NUMBERS, 64), { map: drawBoard() });
  face.position.z = 0.056;
  board.add(face);

  const { canvas, context } = newCanvas(512, 600);
  const scores = canvasTexture(canvas);
  const chalkboard = glow(new THREE.PlaneGeometry(1.36, 1.6), { map: scores });
  chalkboard.position.set(1.62, 0, 0.032);
  const records = newCanvas(512, 600);
  const recordsTexture = canvasTexture(records.canvas);
  const recordsBoard = glow(new THREE.PlaneGeometry(1.36, 1.6), { map: recordsTexture });
  recordsBoard.position.set(-1.62, 0, 0.032);
  const neon = buildNeon('DARTS', 2.6, '#22c55e', '#e3ffe9');
  neon.position.set(0, 1.45, 0.05);
  board.add(
    mergeBoxes([-1.62, 1.62].map((x) => box([1.46, 1.7, 0.03], [x, 0, 0.015], 0x3a2217))),
    chalkboard,
    recordsBoard,
    neon
  );
  setTarget(board, { type: 'darts' });

  const line = place({ x: DARTS_SPOT.x + OCHE - 0.25, y: 0, z: DARTS_SPOT.z, rotationY: 0 }, [
    box([0.07, 0.012, 1.3], [0, 0.006, 0], 0xf5f5f4)
  ]);

  const marker = new THREE.Group();
  for (const [inner, outer, color] of [
    [0.018, 0.026, 0xffffff],
    [0.026, 0.031, 0x000000],
    [0, 0.006, 0xffffff]
  ]) {
    const ring = glow(new THREE.RingGeometry(inner, outer, 24), {
      color,
      depthTest: false,
      transparent: true
    });
    ring.renderOrder = 5;
    marker.add(ring);
  }
  marker.position.z = 0.09;
  marker.visible = false;
  board.add(marker);

  let game: DartsGame | null = null;
  let darts: { group: THREE.Group; at: THREE.Vector3; age: number }[] = [];
  let ownFlight = false;

  function clearDarts() {
    for (const { group } of darts) {
      board.remove(group);
      group.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        part.geometry.dispose();
        part.material.dispose();
      });
    }
    darts = [];
  }

  function addDart({ x, y }: Dart, userId: string, isFlying: boolean) {
    const group = buildDart(new THREE.Color(colorsOf(userId).shirt).lerp(WHITE, 0.45).getHex());
    const at = new THREE.Vector3(x * RADIUS, y * RADIUS, 0.056);
    // Never quite straight, but the same for everyone
    group.rotation.set(0.12 + y * 0.1, x * 0.15, 0);
    group.position.copy(at);
    board.add(group);
    darts.push({ group, at, age: isFlying ? 0 : FLIGHT_SECONDS });
  }

  const point = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const direction = new THREE.Vector3();

  return {
    group: new THREE.Group().add(board, line),
    /** `ownId` is for darts to come from us */
    show(newGame: DartsGame | null, ownId: number | null) {
      if (newGame === game) return;
      const before = game;
      game = newGame;
      drawScores(canvas, context, game);
      scores.needsUpdate = true;
      drawRecords(records.canvas, records.context, game?.records ?? []);
      recordsTexture.needsUpdate = true;
      const thrown = game?.thrown ?? [];
      // One more in the same turn, or everything again
      const isNext =
        before !== null &&
        game !== null &&
        game.throws === before.throws + 1 &&
        (thrown.length === darts.length + 1 || thrown.length === 1);
      if (!isNext && game?.throws === before?.throws && thrown.length === darts.length) return;
      const thrower = game?.players.find(({ id }) => id === game?.thrown_by);
      const userId = thrower?.member.user_id ?? '0';
      ownFlight = ownId !== null && game?.thrown_by === ownId;
      if (isNext && thrown.length > 1) {
        addDart(thrown[thrown.length - 1], userId, true);
        return;
      }
      clearDarts();
      thrown.forEach((dart) => addDart(dart, userId, isNext));
    },
    update(seconds: number) {
      for (const dart of darts) {
        if (dart.age >= FLIGHT_SECONDS) continue;
        dart.age = Math.min(dart.age + seconds, FLIGHT_SECONDS);
        const left = 1 - dart.age / FLIGHT_SECONDS;
        // From a bit under our eyes, or from their hand
        const from = ownFlight ? 1.1 : OCHE - 0.5;
        dart.group.position.set(
          dart.at.x + 0.2 * left,
          dart.at.y - 0.25 * left + 0.25 * Math.sin(left * Math.PI),
          dart.at.z + from * left
        );
      }
    },
    /** What a ray from the camera points at on the board, null when it misses the wall */
    aimAt(ray: THREE.Ray, isTouch: boolean): { x: number; y: number } | null {
      origin.copy(ray.origin);
      direction.copy(ray.direction).add(ray.origin);
      board.worldToLocal(origin);
      board.worldToLocal(direction).sub(origin);
      if (direction.z >= 0) return null;
      point.copy(origin).addScaledVector(direction, -origin.z / direction.z);
      const limit = (value: number) => THREE.MathUtils.clamp(value, -1.5, 1.5);
      return {
        x: limit(point.x / RADIUS),
        y: limit(point.y / RADIUS + (isTouch ? TOUCH_LIFT : 0))
      };
    },
    /** Shows where a dart would go, and gives it in the world for the others to see */
    showAim(at: { x: number; y: number } | null): THREE.Vector3 | null {
      marker.visible = at !== null;
      if (!at) return null;
      marker.position.set(at.x * RADIUS, at.y * RADIUS, 0.09);
      return board.localToWorld(marker.position.clone());
    },
    /** For a camera that sees all of it */
    eye(fov: number, aspect: number): THREE.Vector3 {
      const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      // The buttons are under it
      const distance = Math.max(0.86 / half, (RADIUS * WITH_NUMBERS) / (half * aspect));
      return board.localToWorld(new THREE.Vector3(0, -0.12, distance));
    }
  };
}

/** Its tip is in the board, the rest comes out of it */
function buildDart(color: number): THREE.Group {
  const along = (part: THREE.Mesh) => {
    part.rotation.x = Math.PI / 2;
    return part;
  };
  const group = new THREE.Group();
  group.add(
    along(cylinder(0.003, 0.003, 0.05, [0, 0, 0.02], 0xd1d5db)),
    along(cylinder(0.008, 0.006, 0.09, [0, 0, 0.085], 0x9ca3af)),
    along(cylinder(0.003, 0.003, 0.06, [0, 0, 0.155], 0x27272a)),
    ...[0, Math.PI / 2].map((angle) => {
      const flight = glow(new THREE.BoxGeometry(0.075, 0.004, 0.07), { color });
      flight.position.z = 0.19;
      flight.rotation.z = angle + Math.PI / 4;
      return flight;
    })
  );
  group.traverse((part) => (part.raycast = () => {}));
  return group;
}

function drawBoard(): THREE.Texture {
  const { canvas, context } = newCanvas(1024, 1024);
  const unit = 512 / WITH_NUMBERS;
  context.fillStyle = '#0c0c0e';
  context.fillRect(0, 0, 1024, 1024);
  context.translate(512, 512);
  context.strokeStyle = '#c4c8d0';
  context.lineWidth = 2;
  const angle = Math.PI / 10;
  const ring = (from: number, to: number, colors: [string, string]) =>
    SECTORS.forEach((_, i) => {
      const start = (i - 0.5) * angle - Math.PI / 2;
      context.beginPath();
      context.arc(0, 0, to * unit, start, start + angle);
      context.arc(0, 0, from * unit, start + angle, start, true);
      context.closePath();
      context.fillStyle = colors[i % 2];
      context.fill();
      context.stroke();
    });
  const [treble, double] = [RINGS.treble, RINGS.double];
  const FIELDS: [string, string] = ['#17171a', '#eadfc2'];
  const MULTIPLES: [string, string] = ['#c62f33', '#1f8a4c'];
  ring(RINGS.outerBull, treble[0], FIELDS);
  ring(treble[0], treble[1], MULTIPLES);
  ring(treble[1], double[0], FIELDS);
  ring(double[0], double[1], MULTIPLES);
  for (const [radius, color] of [
    [RINGS.outerBull, '#1f8a4c'],
    [RINGS.bull, '#c62f33']
  ] as const) {
    context.beginPath();
    context.arc(0, 0, radius * unit, 0, 2 * Math.PI);
    context.fillStyle = color;
    context.fill();
    context.stroke();
  }
  context.font = '600 62px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#f4f4f5';
  SECTORS.forEach((number, i) => {
    const at = 1.135 * unit;
    context.fillText(`${number}`, at * Math.sin(i * angle), -at * Math.cos(i * angle));
  });
  return canvasTexture(canvas);
}

const CHALK = '#f1f5f0';
const YELLOW = '#fcd34d';

function startChalkboard(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  title: string
) {
  context.fillStyle = '#1d2b26';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.fillStyle = CHALK;
  context.font = '700 54px Georgia, serif';
  context.fillText(title, canvas.width / 2, 56);
  context.fillRect(40, 96, canvas.width - 80, 3);
}

/** On the left, and on the right */
function drawRow(
  context: CanvasRenderingContext2D,
  [left, right]: [string, string],
  y: number,
  color: string
) {
  context.fillStyle = color;
  context.textAlign = 'right';
  context.font = '700 52px system-ui, sans-serif';
  context.fillText(right, 480, y);
  const width = 430 - context.measureText(right).width;
  context.textAlign = 'left';
  context.font = '500 40px system-ui, sans-serif';
  context.fillText(left, 32, y, width);
}

function drawScores(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  game: DartsGame | null
) {
  startChalkboard(canvas, context, '301');
  if (!game || game.players.length === 0) {
    context.font = '500 38px system-ui, sans-serif';
    context.fillText('Click the board to play', 256, 280);
    context.fillText('Alone, or up to four', 256, 340);
    context.fillStyle = YELLOW;
    context.fillText(DARTS_RULE, 256, 440, 460);
    return;
  }
  game.players.forEach(({ id, member, left }, i) => {
    const isNext = game.winner === null && id === game.turn;
    const color = id === game.winner || isNext ? YELLOW : CHALK;
    const mark = id === game.winner ? '🏆 ' : isNext ? '▸ ' : '';
    drawRow(context, [mark + member.username, `${left}`], 150 + i * 72, color);
  });
  context.textAlign = 'center';
  context.fillStyle = CHALK;
  context.font = '500 40px system-ui, sans-serif';
  context.fillText(game.thrown.map(({ field }) => field).join('   '), 256, 470);
  const call = callOf(game);
  context.fillStyle = call ? YELLOW : '#a3b5ab';
  context.font = `${call ? '700 40px' : '400 30px'} system-ui, sans-serif`;
  context.fillText(call ?? DARTS_RULE, 256, 540, 460);
}

function drawRecords(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  records: DartsGame['records']
) {
  startChalkboard(canvas, context, 'Champions');
  context.font = '500 34px system-ui, sans-serif';
  if (records.length === 0) context.fillText('Nobody yet. You?', 256, 300);
  records.forEach(({ member, wins, best }, i) => {
    const y = 146 + i * 88;
    drawRow(context, [member.username, `${wins}`], y, i === 0 ? YELLOW : CHALK);
    context.fillStyle = '#a3b5ab';
    context.font = '400 28px system-ui, sans-serif';
    context.fillText(`Best game: ${best} darts`, 32, y + 38);
  });
  context.textAlign = 'right';
  context.fillStyle = '#a3b5ab';
  context.font = '400 26px system-ui, sans-serif';
  if (records.length > 0) context.fillText('games won', 480, 580);
}
