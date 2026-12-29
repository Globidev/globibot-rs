// Where people wait for a round of laser tag to start: the rules, a map, and what they'll wear
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas } from './furniture';
import {
  BASE_SHOTS,
  BRIEFING,
  BRIEFING_BENCHES,
  BRIEFING_HEIGHT,
  GOAL_POINTS,
  HALF_HALL,
  LASER_BASES,
  MAX_SHOTS,
  PIECES,
  PLAY_MINUTES
} from './laser-hall';
import { buildLaserGun, buildVest, LASER_COLORS, TEAM_NAMES } from './laser-looks';
import { buildNeon, glow, place } from './living-room';

const SCREEN = { width: 6.4, height: 2.4 };
const RULES = [
  ['Hit someone', '+5'],
  [`Hit the light flying around their base (${BASE_SHOTS} shots)`, '+10'],
  ['Their whole team down at once', '+30'],
  ["You're hit? Run back to your base", ''],
  [`${MAX_SHOTS} shots, more at your base`, ''],
  [`First to ${GOAL_POINTS}, or ${PLAY_MINUTES} minutes`, '']
];

function paintScreen(): THREE.Texture {
  const { canvas, context } = newCanvas(1536, 576);
  context.fillStyle = '#080b1c';
  context.fillRect(0, 0, 1536, 576);
  context.textBaseline = 'middle';
  context.fillStyle = '#ffe600';
  context.font = 'italic 900 62px system-ui, sans-serif';
  context.fillText('MISSION BRIEFING', 48, 62);
  RULES.forEach(([rule, points], i) => {
    const y = 150 + i * 72;
    context.font = '600 38px system-ui, sans-serif';
    context.fillStyle = '#e8ecff';
    context.fillText(rule, 48, y, 610);
    context.font = '900 42px system-ui, sans-serif';
    context.fillStyle = '#39ff14';
    context.fillText(points, 680, y);
  });
  // The hall from above, the blue base on the left
  const SCALE = 9;
  context.translate(1160, 300);
  context.scale(SCALE, SCALE);
  context.fillStyle = '#171338';
  context.fillRect(-HALF_HALL.x, -HALF_HALL.z, 2 * HALF_HALL.x, 2 * HALF_HALL.z);
  for (const [kinds, color] of [
    [['slab'], '#3a2f86'],
    [['ramp'], '#7c5cff'],
    [['wall', 'crate'], '#a9b1ff']
  ] as const) {
    context.fillStyle = color;
    for (const { kind, left, right, north, south } of PIECES) {
      if ((kinds as readonly string[]).includes(kind))
        context.fillRect(left, north, right - left, south - north);
    }
  }
  LASER_BASES.forEach(({ x }, team) => {
    context.fillStyle = LASER_COLORS[team];
    context.beginPath();
    context.arc(x, 0, 2, 0, 2 * Math.PI);
    context.fill();
  });
  return canvasTexture(canvas);
}

/** Seen from the middle of the hall, like it */
export function createBriefingRoom(): THREE.Group {
  const group = new THREE.Group();
  const { left, right, north, south } = BRIEFING;
  const [width, depth] = [right - left, south - north];
  const [x, z, T] = [(left + right) / 2, (north + south) / 2, 0.2];
  const HEIGHT = BRIEFING_HEIGHT;
  const WALL = 0x1f1a45;
  const DARK = 0x15131f;
  group.add(
    mergeBoxes([
      box([width, HEIGHT, T], [x, HEIGHT / 2, north - T / 2], WALL),
      box([width, HEIGHT, T], [x, HEIGHT / 2, south + T / 2], WALL),
      box([T, HEIGHT, depth], [left - T / 2, HEIGHT / 2, z], WALL),
      box([T, HEIGHT, depth], [right + T / 2, HEIGHT / 2, z], WALL),
      box([width, 0.1, depth], [x, HEIGHT + 0.05, z], 0x07060f),
      box([SCREEN.width + 0.2, SCREEN.height + 0.2, 0.08], [x, 1.75, north + 0.04], DARK),
      // What the vests hang on
      ...[left + 0.03, right - 0.03].map((at) => box([0.06, 0.1, depth - 2], [at, 1.95, z], DARK)),
      ...BRIEFING_BENCHES.map(({ left, right, north, south, top }) =>
        box(
          [right - left, top, south - north],
          [(left + right) / 2, top / 2, (north + south) / 2],
          0x3a2f78
        )
      )
    ])
  );
  const screen = glow(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), {
    map: paintScreen(),
    fog: false
  });
  screen.position.set(x, 1.75, north + 0.09);
  group.add(screen);

  LASER_COLORS.forEach((color, team) => {
    const side = team === 0 ? -1 : 1;
    const wall = side < 0 ? left : right;
    const neon = buildNeon(TEAM_NAMES[team].toUpperCase(), 3.4, color, '#ffffff');
    const rotationY = (-side * Math.PI) / 2;
    group.add(place({ x: wall - side * 0.04, y: 2.65, z, rotationY }, [neon]));
    for (let i = 0; i < 5; i++) {
      const at = z + (i - 2) * 1.5;
      const vest = buildVest();
      vest.show(color, true);
      vest.group.position.set(0, 0.45, 0.24);
      const gun = buildLaserGun();
      gun.paint(color);
      gun.group.position.set(0, 1.05, 0.12);
      gun.group.rotation.y = Math.PI / 2;
      group.add(place({ x: wall, y: 0, z: at, rotationY }, [vest.group, gun.group]));
    }
  });
  return group;
}
