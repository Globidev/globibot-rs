// The shooting range of the arena. The llm plugin has the round, its targets and who hit them first:
// this moves the targets, aims and shoots. Positions are in meters from the middle of its counter,
// with the targets towards -z
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { ARM_LENGTH } from './acts';
import { fromRange, isInFrontOfRange, RANGE, standAt } from './arena';
import { colorsOf, type createCharacter } from './character';
import { canvasTexture, disposeGroup, newCanvas } from './furniture';
import { glow } from './living-room';
import { AIM_Z, buildBlaster, createGallery, createTargets } from './shooting-gallery';
import { beep } from './sounds';
import type { TableGame } from './table-game';

/** Same as in `shooting.rs` of the llm plugin */
export type TargetKind = 'duck' | 'bullseye' | 'doner' | 'pigeon';
export type Target = {
  kind: TargetKind;
  at_ms: number;
  for_ms: number;
  slot: number;
  hit_by: number | null;
};
export type Shooter = {
  id: number;
  member: DiscordMember;
  stand: number;
  score: number;
  shots: number;
  hits: number;
  streak: number;
  reaction_ms: number | null;
};
export type Range = {
  phase: 'waiting' | 'ready' | 'shooting' | 'over';
  left_ms: number;
  elapsed_ms: number;
  // The best first once it's over
  shooters: Shooter[];
  targets: Target[];
  // The best first
  records: { scores: [DiscordMember, number][]; reactions: [DiscordMember, number][] };
};
/** By the clock of the page */
export type RangeNow = Range & { until: number; startedAt: number };
export type Shot = {
  shooter: Shooter;
  target: number | null;
  points: number;
  at: [number, number];
};
/** What's sent: when it was, since the start of the round, and what it hit */
export type SentShot = { at_ms: number; target: number | null; at: [number, number] };

/** `shot` once everyone knows about it */
export const afterShot = (range: RangeNow, { shooter, target }: Shot): RangeNow => ({
  ...range,
  shooters: range.shooters.map((other) => (other.id === shooter.id ? shooter : other)),
  targets:
    target === null
      ? range.targets
      : range.targets.with(target, { ...range.targets[target], hit_by: shooter.id })
});

const SHOT_EVERY_MS = 230;
export const MAGAZINE = 8;
const RELOAD_MS = 850;
const FALL_MS = 220;
const POPUP_MS = 130;
const TRACER_SECONDS = 0.12;
const POINTS_SECONDS = 0.9;
const RADIUS: Record<TargetKind, number> = { duck: 0.36, bullseye: 0.34, doner: 0.3, pigeon: 0.36 };
// Behind the sides of the gallery
const EDGE = 6.7;
const EYE_HEIGHT = 1.85;

type Place = { x: number; y: number; z: number };

/** `age` is in milliseconds. Null when it isn't there. `up` goes from 0 to 1 */
export function placeOf(target: Target, age: number): (Place & { up: number }) | null {
  const { kind, for_ms, slot } = target;
  if (age < 0 || age > for_ms) return null;
  const way = slot === 0 ? 1 : -1;
  const x = way * EDGE * ((2 * age) / for_ms - 1);
  if (kind === 'bullseye') {
    const up = Math.min(age / POPUP_MS, (for_ms - age) / POPUP_MS, 1);
    return { x: ((slot % 5) - 2) * 2.2, y: slot < 5 ? 2.65 : 3.35, z: -6.4, up };
  }
  if (kind === 'doner') {
    const y = 1.7 + 2.1 * Math.sin((Math.PI * age) / for_ms);
    return { x, y, z: -3.6, up: 1 };
  }
  // They bob on the waves
  const y = (slot === 0 ? 1.45 : 2.15) + 0.06 * Math.sin(age / 160);
  return { x, y, z: slot === 0 ? -4.4 : -5.5, up: 1 };
}

/** The closest target on the line from `eye` through `aimed`, `ms` after the start. Else null */
export function targetAt(targets: Target[], ms: number, eye: Place, aimed: Place): number | null {
  let closest: { index: number; z: number } | null = null;
  targets.forEach((target, index) => {
    const at = target.hit_by === null ? placeOf(target, ms - target.at_ms) : null;
    if (!at || (closest && at.z < closest.z)) return;
    const share = (at.z - eye.z) / (aimed.z - eye.z);
    const [x, y] = [eye.x + (aimed.x - eye.x) * share, eye.y + (aimed.y - eye.y) * share];
    // Popping up already counts: it looks like it's there
    if (Math.hypot(x - at.x, y - at.y) < RADIUS[target.kind]) closest = { index, z: at.z };
  });
  return (closest as { index: number } | null)?.index ?? null;
}

type Body = Pick<ReturnType<typeof createCharacter>, 'parts'>;

export function createShooting(callbacks: {
  ownId: () => number | null;
  bodyOf: (id: number) => Body | null;
  onshoot: (shot: SentShot) => void;
  hasSound: () => boolean;
  /** From 0 to 1 */
  loudness: () => number;
}) {
  const group = new THREE.Group();
  group.position.set(RANGE.x, 0, RANGE.z);
  group.rotation.y = RANGE.rotationY;
  const gallery = createGallery();
  const targets = createTargets(RADIUS);
  group.add(gallery.group, targets.group);

  let range: RangeNow | null = null;
  // Ours, before the plugin says so. When they fell, by index
  const fell = new Map<number, number>();
  const aim = { x: 0, y: 2 };
  let ammo = MAGAZINE;
  let readyAt = 0;
  let isReloading = false;
  let recoil = 0;
  // From the last picture
  let eye: Place = { x: 0, y: EYE_HEIGHT, z: 2 };

  const ownGun = new THREE.Group();
  const own = buildBlaster(MAGAZINE);
  ownGun.add(own.group);
  ownGun.visible = false;
  const GUN_AT = new THREE.Vector3(0.28, -0.26, -0.62);

  const tracers = Array.from({ length: 12 }, () => {
    const line = glow(new THREE.BoxGeometry(0.018, 0.018, 1), { transparent: true });
    line.visible = false;
    group.add(line);
    return { line, left: 0 };
  });
  let nextTracer = 0;
  const labels = new Map<string, THREE.Texture>();
  let floating: { mesh: THREE.Mesh; age: number }[] = [];
  const guns = new Map<number, { body: Body; gun: THREE.Group }>();

  const ownShooter = () => range?.shooters.find(({ id }) => id === callbacks.ownId()) ?? null;
  const since = () => performance.now() - (range?.startedAt ?? 0);
  const isOn = () => range?.phase === 'shooting' && since() >= 0;

  function sound(notes: [number, number, number][], volume: number) {
    if (!callbacks.hasSound() || volume <= 0) return;
    for (const note of notes) beep(note, 0.04 * volume);
  }

  function trace(from: Place, to: Place, color: number) {
    const tracer = tracers[nextTracer++ % tracers.length];
    const [start, end] = [from, to].map(({ x, y, z }) => new THREE.Vector3(x, y, z));
    tracer.line.position.lerpVectors(start, end, 0.5);
    // `lookAt` is in the scene, this is in the group
    tracer.line.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      end.clone().sub(start).normalize()
    );
    tracer.line.scale.z = start.distanceTo(end);
    (tracer.line.material as THREE.MeshBasicMaterial).color.set(color);
    tracer.left = TRACER_SECONDS;
  }

  function label(text: string, color: string) {
    const key = text + color;
    let texture = labels.get(key);
    if (!texture) {
      const { canvas, context } = newCanvas(192, 96);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = '900 64px system-ui, sans-serif';
      context.lineWidth = 12;
      context.strokeStyle = '#0b0b14';
      context.strokeText(text, 96, 48, 180);
      context.fillStyle = color;
      context.fillText(text, 96, 48, 180);
      texture = canvasTexture(canvas);
      labels.set(key, texture);
    }
    return texture;
  }

  /** What a shot of anyone looks like. Ours is seen as soon as we shoot */
  function showShot({ shooter, target, points, at }: Shot) {
    const isOurs = shooter.id === callbacks.ownId();
    const color = colorsOf(shooter.member.user_id).shirt;
    if (!isOurs) {
      trace(
        { x: standAt(shooter.stand).x, y: 1.4, z: 1.3 },
        { x: at[0], y: at[1], z: AIM_Z },
        color
      );
      sound([[700, 160, 0.07]], 0.4 * callbacks.loudness());
    }
    if (target === null) return;
    const hit = range?.targets[target];
    if (!hit) return;
    if (!fell.has(target)) fell.set(target, since());
    const place = placeOf(hit, Math.min(Math.max(since() - hit.at_ms, 1), hit.for_ms));
    const mesh = glow(new THREE.PlaneGeometry(1, 0.5), {
      map: label(points > 0 ? `+${points}` : `${points}`, points > 0 ? '#fde047' : '#f87171'),
      transparent: true,
      depthTest: false
    });
    mesh.position.set(place?.x ?? at[0], (place?.y ?? at[1]) + 0.4, (place?.z ?? AIM_Z) + 0.1);
    group.add(mesh);
    floating.push({ mesh, age: 0 });
    const volume = isOurs ? 1 : 0.4 * callbacks.loudness();
    if (hit.kind === 'pigeon') sound([[320, 70, 0.35]], volume);
    else if (hit.kind === 'doner') sound([[500, 2000, 0.35]], volume);
    else sound([[1100, 1700, 0.09]], volume);
  }

  /** In the hands of who shoots, but not in ours: we have our own */
  function arm() {
    const armed = new Set<number>();
    for (const { id } of range?.shooters ?? []) {
      const body = id === callbacks.ownId() ? null : callbacks.bodyOf(id);
      if (!body) continue;
      armed.add(id);
      if (guns.get(id)?.body === body) continue;
      disarm(id);
      const gun = buildBlaster(MAGAZINE).group;
      // Straight on from their arm
      gun.position.y = -ARM_LENGTH;
      gun.rotation.x = -Math.PI / 2;
      gun.scale.setScalar(1.2);
      body.parts.rightArm.add(gun);
      guns.set(id, { body, gun });
    }
    for (const id of [...guns.keys()]) if (!armed.has(id)) disarm(id);
  }
  function disarm(id: number) {
    const held = guns.get(id);
    if (!held) return;
    held.gun.removeFromParent();
    disposeGroup(held.gun, new Set());
    guns.delete(id);
  }

  function reload() {
    if (isReloading || ammo === MAGAZINE || !ownShooter()) return;
    isReloading = true;
    readyAt = performance.now() + RELOAD_MS;
    sound([[220, 420, 0.12]], 1);
  }

  const shooting: TableGame & {
    ownGun: THREE.Group;
    show: (range: RangeNow | null, shots: Shot[]) => void;
    reload: () => void;
    dispose: () => void;
  } = {
    group,
    ownGun,
    show(shown, shots) {
      if (shown !== range) {
        if (shown?.startedAt !== range?.startedAt || shown?.phase !== range?.phase) {
          fell.clear();
          ammo = MAGAZINE;
          isReloading = false;
          targets.lay(shown?.targets ?? []);
        }
        range = shown;
      }
      for (const shot of shots) showShot(shot);
    },
    reload,
    spot() {
      const shooter = ownShooter();
      if (!shooter) return null;
      const { x, z } = standAt(shooter.stand);
      return { ...fromRange(x, z), yaw: RANGE.rotationY };
    },
    update(seconds) {
      const now = performance.now();
      if (isReloading && now >= readyAt) {
        isReloading = false;
        ammo = MAGAZINE;
      }
      const ms = since();
      targets.show((index) => {
        const target = isOn() ? range?.targets[index] : undefined;
        if (!target) return null;
        const fellAt = fell.get(index) ?? (target.hit_by === null ? null : -Infinity);
        const age = Math.min(ms, fellAt ?? Infinity) - target.at_ms;
        const place = fellAt === -Infinity ? null : placeOf(target, age);
        if (!place) return null;
        const fallen = fellAt === null ? 0 : (ms - fellAt) / FALL_MS;
        return fallen > 1
          ? null
          : { ...place, fallen, spin: target.kind === 'doner' ? ms / 90 : 0 };
      });
      gallery.show(range, now);
      for (const tracer of tracers) {
        tracer.left -= seconds;
        tracer.line.visible = tracer.left > 0;
        (tracer.line.material as THREE.MeshBasicMaterial).opacity = tracer.left / TRACER_SECONDS;
      }
      floating = floating.filter((points) => {
        points.age += seconds;
        points.mesh.position.y += seconds * 0.6;
        (points.mesh.material as THREE.MeshBasicMaterial).opacity =
          2 * (1 - points.age / POINTS_SECONDS);
        if (points.age < POINTS_SECONDS) return true;
        group.remove(points.mesh);
        points.mesh.geometry.dispose();
        (points.mesh.material as THREE.MeshBasicMaterial).dispose();
        return false;
      });
      arm();

      const shooter = ownShooter();
      ownGun.visible = shooter !== null;
      if (!shooter) return null;
      recoil = Math.max(recoil - seconds * 7, 0);
      const towards = new THREE.Vector3(aim.x - eye.x, aim.y - eye.y, AIM_Z - eye.z);
      towards.sub(GUN_AT).normalize();
      ownGun.position.copy(GUN_AT);
      ownGun.position.z += 0.06 * recoil;
      // Down and back up
      const lowered = isReloading
        ? Math.sin((Math.PI * Math.max(readyAt - now, 0)) / RELOAD_MS)
        : 0;
      ownGun.position.y -= 0.2 * lowered;
      ownGun.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), towards);
      ownGun.rotateX(0.18 * recoil - 0.7 * lowered);
      own.setAmmo(isReloading ? 0 : ammo);
      const { x, z } = fromRange(aim.x, AIM_Z);
      return new THREE.Vector3(x, aim.y, z);
    },
    pointAt(x, y) {
      [aim.x, aim.y] = [x, y];
    },
    press() {
      const now = performance.now();
      const shooter = ownShooter();
      if (!shooter || !isOn() || now < readyAt) return;
      ammo--;
      readyAt = now + SHOT_EVERY_MS;
      recoil = 1;
      const ms = since();
      const aimed = { ...aim, z: AIM_Z };
      const free = range!.targets.map((target, i) =>
        fell.has(i) ? { ...target, hit_by: -1 } : target
      );
      const target = targetAt(free, ms, eye, aimed);
      if (target !== null) fell.set(target, ms);
      const muzzle = { x: eye.x + GUN_AT.x, y: eye.y + GUN_AT.y, z: eye.z - 1 };
      trace(muzzle, aimed, colorsOf(shooter.member.user_id).shirt);
      sound([[900, 180, 0.08]], 1);
      callbacks.onshoot({ at_ms: Math.round(ms), target, at: [aim.x, aim.y] });
      if (ammo === 0) reload();
    },
    release() {},
    view(fov, aspect) {
      // From the middle, whatever the stand: everyone gets the same view. Far enough for all of it to fit, also on a phone
      const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect;
      const back = Math.max(1.3, EDGE / half + AIM_Z + 0.4);
      eye = { x: 0, y: EYE_HEIGHT, z: back };
      const at = fromRange(eye.x, eye.z);
      return {
        eye: new THREE.Vector3(at.x, eye.y, at.z),
        yaw: RANGE.rotationY,
        pitch: 0,
        near: Math.max(0.05, back - 1.3)
      };
    },
    /** `z` is the height */
    toTable(ray) {
      group.updateMatrixWorld();
      const { origin, direction } = ray.clone().applyMatrix4(group.matrixWorld.clone().invert());
      const distance = (AIM_Z - origin.z) / direction.z;
      if (distance <= 0) return null;
      return {
        x: THREE.MathUtils.clamp(origin.x + direction.x * distance, -EDGE - 1, EDGE + 1),
        z: THREE.MathUtils.clamp(origin.y + direction.y * distance, 0, 5)
      };
    },
    isNear: isInFrontOfRange,
    dispose() {
      for (const id of [...guns.keys()]) disarm(id);
      for (const texture of labels.values()) texture.dispose();
    }
  };
  return shooting;
}
