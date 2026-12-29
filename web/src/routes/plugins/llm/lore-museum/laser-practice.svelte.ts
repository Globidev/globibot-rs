// `/house?laser`: alone in the next hall of the laser tag, to try it. Nothing of it is sent
import { groundOf } from './ground';
import { LASER_Z } from './laser-hall';
import { LEVELS_Z, solidsAt, UPSTAIRS } from './laser-levels';
import type { LaserBot, LaserNow, LaserPlayer, LaserShot } from './laser-tag';

const SPEED = 2.4;
const DARK_MS = 3000;
// Where the targets go back and forth, seen from the middle of the hall. The first two take ramps
const WALKS: [x: number, z: number][][] = [
  [
    [-14, 0],
    [-3, 0],
    [-3, 3.5],
    [0.6, 3.5],
    [0.6, 22]
  ],
  [
    [19, -16],
    [30, -16],
    [30, -22.8],
    [-12, -22.8]
  ],
  [
    [-7, 19],
    [10, 19]
  ],
  [
    [-28, 23],
    [-18, 23]
  ],
  [
    [28, 5],
    [28, -8]
  ],
  [
    [3, -3.5],
    [-3, -3.5]
  ],
  [
    [16, 9],
    [16, 13]
  ],
  [
    [12, -3],
    [12, -14]
  ]
];
// The ones that start upstairs
const HIGH = [3, 5, 6];

/** Where someone is on a way after so many meters, there and back again */
export function along(way: [x: number, z: number][], walked: number) {
  const there = way.slice(1).map((to, i) => ({ from: way[i], to }));
  const legs = [...there, ...there.map(({ from, to }) => ({ from: to, to: from })).reverse()];
  const lengths = legs.map(({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]));
  let left = walked % lengths.reduce((a, b) => a + b);
  const index = lengths.findIndex((length) => {
    if (left < length) return true;
    left -= length;
    return false;
  });
  const { from, to } = legs[Math.max(index, 0)];
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]].map((way) => way / lengths[index]);
  return { x: from[0] + dx * left, z: from[1] + dz * left, yaw: Math.atan2(-dx, -dz) };
}

export function createLaserPractice(ownId: () => number | null) {
  const startedAt = performance.now();
  const player = (id: number, name: string, team: number): LaserPlayer => ({
    ...{ id, name, team, user_id: team === 0 ? 'us' : null },
    place: [-32, LEVELS_Z - LASER_Z - 5.6, -Math.PI / 2 - 0.15],
    ...{ score: 0, shots: 0, hits: 0, tagged: 0, bases: 0, dark_ms: 0, safe_ms: 0 },
    ...{ has_base: false, favorite: null }
  });
  const bots = WALKS.map((_, i) => player(-1000 - i, `Target ${i + 1}`, 1));
  const feet: number[] = WALKS.map((_, i) => (HIGH.includes(i) ? UPSTAIRS : 0));
  // Until when each target is
  const darkUntil = WALKS.map(() => 0);
  let score = $state(0);
  let changes = $state(0);
  const laserTag = $derived.by((): LaserNow | null => {
    void changes;
    const id = ownId();
    if (id === null) return null;
    const receivedAt = performance.now();
    return {
      ...{ phase: 'playing', round: 1, left_ms: 3_600_000 - (receivedAt - startedAt) },
      ...{ has_teams: true, team_scores: [score, 0], receivedAt },
      players: [
        { ...player(id, 'You', 0), score },
        ...bots.map((bot, i) => {
          const dark_ms = Math.max(darkUntil[i] - receivedAt, 0);
          return { ...bot, dark_ms, safe_ms: dark_ms };
        })
      ]
    };
  });
  return {
    get laserTag() {
      return laserTag;
    },
    takeLaserShots(): { shots: LaserShot[]; bots: LaserBot[] } {
      const walked = ((performance.now() - startedAt) / 1000) * SPEED;
      return {
        shots: [],
        bots: WALKS.map((way, i) => {
          const { x, z, yaw } = along(way, walked);
          feet[i] = groundOf(solidsAt({ x, z: LEVELS_Z + z }), feet[i]);
          return [bots[i].id, x, LEVELS_Z + z, yaw, feet[i]];
        })
      };
    },
    shootLaser(_to: [number, number, number], target: number | null) {
      if (target === null) return;
      darkUntil[bots.findIndex(({ id }) => id === target)] = performance.now() + DARK_MS;
      score += 5;
      changes++;
    }
  };
}
