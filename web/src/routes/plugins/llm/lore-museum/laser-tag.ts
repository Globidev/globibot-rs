// Laser tag, in a hall of its own behind a door of the Arena. The plugin (`laser_tag.rs`) has the
// round, the points, whose vest is dark, and moves the bots. The website moves people, says who
// their shots hit, and shows all of it
import * as THREE from 'three';
import { LASER_DOOR } from './arena';
import { ARM_LENGTH, createCharacter } from './character';
import { disposeGroup } from './furniture';
import {
  BASE_LIGHT,
  BASE_REACH,
  BASE_SECONDS,
  endOfShot as endOfShotInHall,
  hitBy,
  isInSight,
  LASER_BASES,
  type Point3,
  type Target
} from './laser-hall';
import {
  buildLaserGun,
  buildVest,
  createLaserDoor,
  createLaserHall,
  createLaserLevels,
  LASER_COLORS,
  paintBotFace,
  TEAM_NAMES
} from './laser-looks';
import { glow } from './living-room';
import { endOfShotInLevels, isInLevels } from './laser-levels';
import { beep } from './sounds';

export type LaserPlayer = {
  /** Of their connection. Bots have ids of their own */
  id: number;
  name: string;
  /** Null for bots */
  user_id: string | null;
  team: number;
  place: [x: number, z: number, yaw: number];
  score: number;
  shots: number;
  hits: number;
  tagged: number;
  bases: number;
  dark_ms: number;
  safe_ms: number;
  has_base: boolean;
  /** Who they hit the most, and how often */
  favorite: [id: number, times: number] | null;
};
export type LaserTag = {
  phase: 'waiting' | 'ready' | 'playing' | 'over';
  /** Everyone goes to their place when it changes */
  round: number;
  left_ms: number;
  has_teams: boolean;
  team_scores: [number, number];
  players: LaserPlayer[];
};
export type LaserNow = LaserTag & { receivedAt: number };
export type LaserShot = { by: number; to: [number, number, number]; hit: number | null };
/** Its id, where it is and how it's turned. How high only in practice */
export type LaserBot = [id: number, x: number, z: number, yaw: number, y?: number];

const endOfShot = (from: Point3, direction: Point3) =>
  (isInLevels(from) ? endOfShotInLevels : endOfShotInHall)(from, direction);

export const LASER_RUN_SPEED = 6.5;
const SHOT_EVERY_MS = 240;
/** Of what it takes to overheat, for each shot and per second */
const HEAT_PER_SHOT = 0.13;
const COOLING = 0.34;
/** Once overheated, until it's this cold */
const COLD = 0.3;
const TRACER_SECONDS = 0.16;
const BOT_GLIDE = 14;
const GUN_AT = new THREE.Vector3(0.24, -0.22, -0.5);

export const ownPlayer = (laser: LaserTag | null, id: number | null) =>
  laser?.players.find((player) => player.id === id) ?? null;

/** How long since we heard that, for what's left of a time */
export const leftOf = (ms: number, laser: LaserNow, now = performance.now()) =>
  Math.max(ms - (now - laser.receivedAt), 0);

export const colorOf = ({ team }: { team: number }) => LASER_COLORS[team % LASER_COLORS.length];

/** Best first, for the end */
export const ranked = (players: LaserPlayer[]) =>
  players.toSorted((a, b) => b.score - a.score || a.tagged - b.tagged);

/** Null for a draw */
export function winnerOf(laser: LaserTag): { name: string; color: string; ids: number[] } | null {
  if (laser.has_teams) {
    const [a, b] = laser.team_scores;
    if (a === b) return null;
    const team = a > b ? 0 : 1;
    const ids = laser.players.filter((player) => player.team === team).map(({ id }) => id);
    return { name: `Team ${TEAM_NAMES[team]}`, color: LASER_COLORS[team], ids };
  }
  const [first, second] = ranked(laser.players);
  if (!first || first.score === second?.score) return null;
  return { name: first.name, color: colorOf(first), ids: [first.id] };
}

const DOOR_REACH = 3;
export const isAtLaserDoor = ({ x, z }: { x: number; z: number }) =>
  Math.hypot(x - LASER_DOOR.x, z - LASER_DOOR.z) < DOOR_REACH;
/** Where people come out */
export const outOfLaserDoor = () => ({
  x: LASER_DOOR.x + 1.8 * Math.sin(LASER_DOOR.rotationY),
  z: LASER_DOOR.z + 1.8 * Math.cos(LASER_DOOR.rotationY),
  yaw: LASER_DOOR.rotationY + Math.PI
});

/** How hot a blaster is after a moment. It has to cool down once it's too hot */
export function cooled({ heat, isTooHot }: { heat: number; isTooHot: boolean }, seconds: number) {
  const left = Math.max(heat - COOLING * seconds, 0);
  return { heat: left, isTooHot: isTooHot && left > COLD };
}
export function heated({ heat }: { heat: number }) {
  const hotter = Math.min(heat + HEAT_PER_SHOT, 1);
  return { heat: hotter, isTooHot: hotter >= 1 };
}

type Character = ReturnType<typeof createCharacter>;

export function createLaserTag(callbacks: {
  ownId: () => number | null;
  characterOf: (id: number) => (Character & { pose: { y: number; is_crouching: boolean } }) | null;
  onshoot: (to: [number, number, number], target: number | null) => void;
  onbase: () => void;
  hasSound: () => boolean;
  /** Fingers aim worse */
  help: () => number;
}) {
  const hall = createLaserHall();
  const levels = createLaserLevels();
  const door = createLaserDoor();
  door.group.position.set(LASER_DOOR.x, 0, LASER_DOOR.z);
  door.group.rotation.y = LASER_DOOR.rotationY;
  // In the scene, like the characters
  const shown = new THREE.Group();
  const ownGun = new THREE.Group();
  const gun = buildLaserGun();
  gun.group.scale.setScalar(0.8);
  ownGun.add(gun.group);
  ownGun.visible = false;

  let laser: LaserNow | null = null;
  const botFace = paintBotFace();
  const bots = new Map<number, { character: Character; at: LaserBot }>();
  const vests = new Map<
    number,
    {
      character: Character;
      vest: ReturnType<typeof buildVest>;
      gun: ReturnType<typeof buildLaserGun>;
    }
  >();
  // Who we just hit is dark for us right away
  let hitSince = new Map<number, number>();

  let barrel = { heat: 0, isTooHot: false };
  let readyAt = 0;
  let recoil = 0;
  let isHeld = false;
  let baseFor = 0;
  // When we last hit someone, for the crosshair
  let hitAt = -Infinity;

  const tracers = Array.from({ length: 24 }, () => {
    const line = glow(new THREE.BoxGeometry(1, 1, 1), {
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const spark = glow(new THREE.SphereGeometry(0.09, 10, 8), {
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    line.visible = spark.visible = false;
    shown.add(line, spark);
    return { line, spark, left: 0 };
  });
  let nextTracer = 0;
  function trace(from: Point3, to: Point3, color: string) {
    const tracer = tracers[nextTracer++ % tracers.length];
    const [start, end] = [from, to].map(({ x, y, z }) => new THREE.Vector3(x, y, z));
    const length = start.distanceTo(end);
    tracer.line.position.lerpVectors(start, end, 0.5);
    tracer.line.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      end.clone().sub(start).normalize()
    );
    tracer.line.scale.set(0.03, 0.03, length);
    tracer.spark.position.copy(end);
    tracer.line.material.color.set(color);
    tracer.spark.material.color.set(color);
    tracer.left = TRACER_SECONDS;
  }

  function sound(notes: [number, number, number][], volume: number) {
    if (!callbacks.hasSound() || volume <= 0) return;
    for (const note of notes) beep(note, 0.04 * volume);
  }

  const own = () => ownPlayer(laser, callbacks.ownId());
  const isDark = (player: LaserPlayer) =>
    laser !== null && (leftOf(player.dark_ms, laser) > 0 || hitSince.has(player.id));
  const isSafe = (player: LaserPlayer) =>
    laser !== null && (leftOf(player.safe_ms, laser) > 0 || hitSince.has(player.id));
  const characterOf = (id: number) => bots.get(id)?.character ?? callbacks.characterOf(id);

  function targets(): Target[] {
    const us = own();
    if (!laser || !us) return [];
    return laser.players.flatMap((player) => {
      const character = player.team === us.team ? null : characterOf(player.id);
      if (!character || isSafe(player)) return [];
      const { x, y, z } = character.group.position;
      const isCrouching = callbacks.characterOf(player.id)?.pose.is_crouching ?? false;
      return [{ id: player.id, x, y, z, isCrouching }];
    });
  }

  /** Of the camera: where our shots come from, and where they go */
  function aimOf(camera: THREE.Camera) {
    const from = camera.position.clone();
    const direction = camera.getWorldDirection(new THREE.Vector3());
    return { from, direction, end: endOfShot(from, direction) };
  }

  function shoot(camera: THREE.Camera) {
    const now = performance.now();
    const us = own();
    const isOn = laser?.phase === 'playing' || laser?.phase === 'ready';
    if (!us || !isOn || now < readyAt || barrel.isTooHot || isDark(us)) return;
    readyAt = now + SHOT_EVERY_MS;
    barrel = heated(barrel);
    recoil = 1;
    const { from, end } = aimOf(camera);
    const hit = laser?.phase === 'playing' ? hitBy(from, end, targets(), callbacks.help()) : null;
    const to = hit ? { x: hit.x, y: hit.y + (hit.isCrouching ? 0.8 : 1.2), z: hit.z } : end;
    camera.updateMatrixWorld();
    trace(camera.localToWorld(GUN_AT.clone().setZ(-0.9)), to, colorOf(us));
    sound([[1900, 240, 0.12]], 0.8);
    if (barrel.isTooHot) sound([[300, 90, 0.4]], 0.8);
    if (hit) {
      hitSince.set(hit.id, now);
      hitAt = now;
      sound([[700, 1500, 0.12]], 1);
    }
    callbacks.onshoot([to.x, to.y, to.z], hit?.id ?? null);
  }

  /** The other team's base, while we aim at it from close enough */
  function updateBase(seconds: number, camera: THREE.Camera) {
    const us = own();
    const base = us && laser?.has_teams ? LASER_BASES[1 - us.team] : null;
    let isAiming = false;
    if (us && base && laser?.phase === 'playing' && !us.has_base && !isDark(us)) {
      const { from, direction } = aimOf(camera);
      const light = new THREE.Vector3(base.x, BASE_LIGHT, base.z);
      const to = light.clone().sub(from);
      isAiming = to.length() < BASE_REACH && to.angleTo(direction) < 0.09 && isInSight(from, light);
    }
    const before = baseFor;
    baseFor = isAiming ? baseFor + seconds : 0;
    // Higher and higher
    const step = Math.floor(baseFor * 4);
    if (isAiming && step !== Math.floor(before * 4))
      sound([[400 + step * 60, 420 + step * 60, 0.08]], 0.7);
    if (baseFor < BASE_SECONDS) return;
    baseFor = 0;
    callbacks.onbase();
    sound(
      [
        [600, 1800, 0.4],
        [900, 2400, 0.5]
      ],
      1
    );
  }

  function undress(id: number) {
    const dressed = vests.get(id);
    if (!dressed) return;
    for (const { group } of [dressed.vest, dressed.gun]) {
      group.removeFromParent();
      disposeGroup(group, new Set());
    }
    dressed.character.nameless(false);
    vests.delete(id);
  }

  function dress(player: LaserPlayer) {
    const character = player.id === callbacks.ownId() ? null : characterOf(player.id);
    if (!character) return undress(player.id);
    let dressed = vests.get(player.id);
    if (dressed?.character !== character) {
      undress(player.id);
      dressed = { character, vest: buildVest(), gun: buildLaserGun() };
      character.parts.body.add(dressed.vest.group);
      // Straight on from their arm
      dressed.gun.group.position.y = -ARM_LENGTH;
      dressed.gun.group.rotation.x = -Math.PI / 2;
      dressed.gun.group.scale.setScalar(1.3);
      character.parts.rightArm.add(dressed.gun.group);
      vests.set(player.id, dressed);
    }
    const color = colorOf(player);
    // It blinks until they can be hit again
    const isOn = !isDark(player) && (!isSafe(player) || performance.now() % 260 < 150);
    dressed.vest.show(color, isOn);
    dressed.gun.paint(isDark(player) ? 0x24242e : color);
    // Only our team is told apart from afar
    const us = own();
    character.nameless(laser?.phase === 'playing' && us !== null && us.team !== player.team);
  }

  function removeBot(id: number) {
    const bot = bots.get(id);
    if (!bot) return;
    undress(id);
    shown.remove(bot.character.group);
    disposeGroup(bot.character.group, new Set([botFace]));
    bots.delete(id);
  }

  function updateBots(seconds: number) {
    for (const id of [...bots.keys()]) {
      if (!laser?.players.some((player) => player.id === id)) removeBot(id);
    }
    for (const player of laser?.players ?? []) {
      if (player.user_id !== null) continue;
      let bot = bots.get(player.id);
      if (!bot) {
        const [x, z, yaw] = player.place;
        const character = createCharacter(`${player.id}`, player.name, botFace);
        character.group.position.set(x, 0, LASER_BASES[0].z + z);
        character.group.rotation.y = yaw;
        shown.add(character.group);
        bot = { character, at: [player.id, x, LASER_BASES[0].z + z, yaw] };
        bots.set(player.id, bot);
      }
      const { group } = bot.character;
      const [, x, z, yaw, y = 0] = bot.at;
      const before = group.position.clone();
      const share = 1 - Math.exp(-BOT_GLIDE * seconds);
      group.position.lerp(new THREE.Vector3(x, y, z), share);
      const turn = Math.atan2(Math.sin(yaw - group.rotation.y), Math.cos(yaw - group.rotation.y));
      group.rotation.y += turn * share;
      bot.character.update(seconds, {
        speed: seconds > 0 ? before.distanceTo(group.position) / seconds : 0,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: false,
        point: null
      });
    }
  }

  function writeOnDoor() {
    // An older plugin
    if (!laser) return door.write([['OPENS SOON', '#c4b5fd']]);
    if (laser.phase === 'waiting') {
      return door.write([
        ['WHO GOES FIRST?', '#c4b5fd'],
        ['Bots fill the empty places', '#8b8aa8']
      ]);
    }
    const seconds = Math.ceil(leftOf(laser.left_ms, laser) / 1000);
    const time = `${Math.floor(seconds / 60)}:${`${seconds % 60}`.padStart(2, '0')}`;
    if (laser.phase === 'ready') {
      const count = laser.players.length;
      return door.write([
        [`STARTS IN ${seconds}`, '#facc15'],
        [`${count} ${count === 1 ? 'person is' : 'people are'} in`, '#c4b5fd']
      ]);
    }
    const winner = winnerOf(laser);
    if (laser.phase === 'over') {
      return door.write([
        [winner ? `${winner.name.toUpperCase()} WINS` : 'A DRAW', winner?.color ?? '#ffffff'],
        ['Next round soon', '#c4b5fd']
      ]);
    }
    const [first] = ranked(laser.players);
    door.write([
      laser.has_teams
        ? [`${laser.team_scores[0]} – ${laser.team_scores[1]}`, winner?.color ?? '#ffffff']
        : [`${first.name}  ${first.score}`, colorOf(first)],
      [`${time} left`, '#c4b5fd']
    ]);
  }

  return {
    hall: hall.group,
    levels,
    door: door.group,
    shown,
    ownGun,
    own,
    /** What's new from the plugin. `shots` are since the last time */
    show(now: LaserNow | null, shots: LaserShot[], newBots: LaserBot[]) {
      if (now !== laser) {
        // The plugin says it now
        hitSince = new Map(
          [...hitSince].filter(([id, at]) => {
            const player = now?.players.find((other) => other.id === id);
            return player && player.dark_ms === 0 && performance.now() - at < 700;
          })
        );
        const us = own();
        const before = laser?.phase;
        const wasHit = us && now && (ownPlayer(now, us.id)?.tagged ?? 0) > us.tagged;
        laser = now;
        if (wasHit) sound([[500, 60, 0.45]], 1);
        if (us && now && before !== now.phase && now.phase === 'playing')
          sound([[500, 1400, 0.5]], 1);
        if (us && now && before === 'playing' && now.phase === 'over') sound([[1200, 300, 0.8]], 1);
      }
      for (const bot of newBots) {
        const known = bots.get(bot[0]);
        if (known) known.at = bot;
      }
      const ownId = callbacks.ownId();
      const us = own();
      for (const { by, to, hit } of shots) {
        const player = laser?.players.find(({ id }) => id === by);
        const character = characterOf(by);
        // Ours was seen when we pressed
        if (by === ownId || !player || !character || !us) continue;
        const { x, y, z } = character.group.position;
        const yaw = character.group.rotation.y;
        const from = {
          x: x + 0.29 * Math.cos(yaw) - 0.7 * Math.sin(yaw),
          y: y + 1.3,
          z: z - 0.29 * Math.sin(yaw) - 0.7 * Math.cos(yaw)
        };
        const end = { x: to[0], y: to[1], z: to[2] };
        // The ones of bots go on until a wall
        const direction = { x: end.x - from.x, y: end.y - from.y, z: end.z - from.z };
        trace(
          from,
          hit === null && player.user_id === null ? endOfShot(from, direction) : end,
          colorOf(player)
        );
      }
      const heard = Math.min(shots.filter(({ by }) => by !== ownId).length, 2);
      if (us && heard > 0) sound([[1500, 260, 0.09]], 0.25);
    },
    /** While a button is held. A shot right away, then more */
    press(camera: THREE.Camera) {
      isHeld = true;
      shoot(camera);
    },
    release: () => (isHeld = false),
    /** After the others moved, and with the camera where it's going to be */
    update(seconds: number, clock: number, camera: THREE.Camera) {
      updateBots(seconds);
      const us = own();
      for (const [id, at] of hitSince) if (performance.now() - at > 900) hitSince.delete(id);
      const present = new Set(laser?.players.map(({ id }) => id));
      for (const id of [...vests.keys()]) if (!present.has(id)) undress(id);
      for (const player of laser?.players ?? []) dress(player);
      for (const [id, { character }] of vests) {
        // Aimed with, also when they walk
        character.parts.rightArm.rotation.set(1.5 + character.parts.head.rotation.x, 0, -0.05);
        if (bots.has(id)) character.parts.leftArm.rotation.set(1.25, 0, 0.5);
      }

      barrel = cooled(barrel, seconds);
      if (isHeld && us) shoot(camera);
      if (!us) isHeld = false;
      updateBase(seconds, camera);
      hall.update(
        clock,
        laser?.phase !== 'playing' || laser.has_teams,
        us && baseFor > 0 ? { team: 1 - us.team, taken: baseFor / BASE_SECONDS } : null
      );
      writeOnDoor();
      for (const tracer of tracers) {
        tracer.left -= seconds;
        tracer.line.visible = tracer.spark.visible = tracer.left > 0;
        const share = Math.max(tracer.left / TRACER_SECONDS, 0);
        tracer.line.material.opacity = share;
        tracer.spark.material.opacity = share;
        tracer.spark.scale.setScalar(1 + 2 * (1 - share));
      }

      ownGun.visible = us !== null;
      if (!us) return;
      recoil = Math.max(recoil - seconds * 7, 0);
      ownGun.position.copy(GUN_AT);
      ownGun.position.z += 0.06 * recoil;
      ownGun.position.y -= isDark(us) ? 0.12 : 0;
      ownGun.rotation.set(0.12 * recoil - (isDark(us) ? 0.5 : 0) + 0.02, 0.05, 0);
      const hot = new THREE.Color('#ff4d2e');
      gun.paint(
        isDark(us)
          ? 0x24242e
          : new THREE.Color(colorOf(us)).lerp(hot, barrel.isTooHot ? 1 : barrel.heat ** 2)
      );
    },
    /** For the panel: how hot our blaster is, how far we are with a base, and whether we just hit */
    gauges: () => ({
      ...barrel,
      base: baseFor / BASE_SECONDS,
      hasHit: performance.now() - hitAt < 180
    }),
    dispose() {
      for (const id of [...bots.keys()]) removeBot(id);
      for (const id of [...vests.keys()]) undress(id);
      botFace.dispose();
      for (const group of [hall.group, levels, door.group, shown, ownGun])
        disposeGroup(group, new Set());
    }
  };
}
