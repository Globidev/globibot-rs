import * as THREE from 'three';
import { buildEmote, CHEER_HEIGHT } from './character';
import { box, disposeGroup } from './furniture';
import { LEATHER } from './hub';

// Who watches the TV with us, seen from behind, on one long couch under Twitch's player. Only for
// us: the others see everyone on their real couch

const SPACING = 0.85;
/** What there has to be room for, in meters: from the pictures on the couch to the raised hands */
const BOTTOM = 0.66;
const TOP = 2.3;
/** Right above the heads */
const HEADS = 1.72;
const MAX_PIXELS_PER_METER = 130;
const EFFECT_SECONDS = 4;
const WAVE_SECONDS = 2.4;
// Between the couch and the TV
const AISLE = -0.6;
// For him to be seen over their heads
const AISLE_HEIGHT = 0.12;
const CONFETTI = [0xf43f5e, 0xfbbf24, 0x34d399, 0x38bdf8, 0xa78bfa, 0xffffff];

type Piece = {
  object: THREE.Object3D;
  velocity: THREE.Vector3;
  gravity: number;
  spin: number;
  delay: number;
};

export function createAudience() {
  const group = new THREE.Group();
  group.visible = false;
  // Goes on below the page
  const couch = box([1, 3, 0.2], [0, 0.97 - 1.5, 0.24], LEATHER);
  group.add(couch);
  let count = 0;
  let width = 0;
  // Of what's under the player
  let top = TOP;
  // Of the camera, above the floor
  let eyeHeight = 0;
  let eyeDistance = 1;
  let effect: { emoji: string; age: number; pieces: Piece[]; group: THREE.Group } | null = null;

  const xOf = (index: number) => (index - (count - 1) / 2) * SPACING;

  function stopEffect() {
    if (!effect) return;
    group.remove(effect.group);
    // Emojis share theirs
    for (const { object } of effect.pieces) {
      if (!(object instanceof THREE.Sprite)) continue;
      object.material.map?.dispose();
      object.material.dispose();
    }
    disposeGroup(effect.group, new Set());
    effect = null;
  }

  function buildPieces(emoji: string): Piece[] {
    const random = THREE.MathUtils.randFloat;
    const across = () => random(-0.5, 0.5) * width;
    if (emoji === '🎉') {
      // Falls from behind the player
      return Array.from({ length: 110 }, (_, i) => {
        const object = new THREE.Mesh(
          new THREE.PlaneGeometry(0.07, 0.11),
          new THREE.MeshBasicMaterial({
            color: CONFETTI[i % CONFETTI.length],
            side: THREE.DoubleSide
          })
        );
        object.position.set(across(), random(2.3, 4), random(-0.4, 0.4));
        object.rotation.set(random(0, 6), random(0, 6), 0);
        const velocity = new THREE.Vector3(random(-0.2, 0.2), random(-1.3, -0.7), 0);
        return { object, velocity, gravity: 0, spin: random(3, 8), delay: 0 };
      });
    }
    const isBooing = emoji === '👎';
    const sprite = buildEmote(isBooing ? '🍅' : emoji);
    return Array.from({ length: 26 }, () => {
      const object = sprite.clone();
      object.scale.setScalar(random(0.2, 0.36));
      object.position.set(across(), random(1.1, 1.5), random(-0.4, -0.2));
      // Tomatoes are thrown at the TV, the others float up
      const velocity = isBooing
        ? new THREE.Vector3(random(-0.6, 0.6), random(3, 4.5), 0)
        : new THREE.Vector3(random(-0.1, 0.1), random(0.5, 1), 0);
      return { object, velocity, gravity: isBooing ? 4 : 0, spin: 0, delay: random(0, 1.5) };
    });
  }

  return {
    group,
    /**
     * Under `rect`, a part of the page, at `distance` in front of a camera at `eye` that looks
     * towards -z. `risen` goes from 0 to 1 as it comes from below the page
     */
    layOut(
      people: number,
      rect: { left: number; top: number; width: number; height: number },
      page: { width: number; height: number },
      {
        eye,
        distance,
        fov,
        risen
      }: { eye: THREE.Vector3; distance: number; fov: number; risen: number }
    ) {
      count = people;
      const rowWidth = Math.max(people, 3) * SPACING + 0.3;
      const pixelsPerMeter = Math.min(
        rect.height / (TOP - BOTTOM),
        rect.width / rowWidth,
        MAX_PIXELS_PER_METER
      );
      width = rect.width / pixelsPerMeter;
      top = BOTTOM + rect.height / pixelsPerMeter;
      couch.scale.x = rowWidth;
      const pageMetersPerPixel =
        (2 * distance * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / page.height;
      const scale = pixelsPerMeter * pageMetersPerPixel;
      const right = rect.left + rect.width / 2 - page.width / 2;
      const up = page.height / 2 - (rect.top + rect.height);
      group.scale.setScalar(scale);
      group.position.set(
        eye.x + right * pageMetersPerPixel,
        eye.y + up * pageMetersPerPixel - (BOTTOM + (1 - risen) * (TOP - BOTTOM)) * scale,
        eye.z - distance
      );
      group.updateMatrixWorld();
      eyeHeight = (eye.y - group.position.y) / scale;
      eyeDistance = distance / scale;
    },
    /** Someone who squeezes past, see `deliveryAt`. Gives the room for their bubble */
    walkPast(person: THREE.Group, seat: number, way: number) {
      const edge = (width / 2 + 0.5) * Math.sign(way);
      const x = THREE.MathUtils.lerp(xOf(seat) + SPACING / 2, edge, Math.abs(way));
      person.position.set(x, AISLE_HEIGHT, AISLE).applyMatrix4(group.matrixWorld);
      // Towards the right, or towards us
      person.rotation.y = way === 0 ? Math.PI : -Math.PI / 2;
      person.scale.copy(group.scale);
      person.visible = true;
      // What's further away looks closer to the height of the camera
      const further = (eyeDistance - AISLE) / eyeDistance;
      const heightAt = (y: number) => eyeHeight - (eyeHeight - y) * further - AISLE_HEIGHT;
      return {
        left: -width / 2 - x,
        right: width / 2 - x,
        top: heightAt(top - 0.03),
        beside: heightAt(HEADS)
      };
    },
    /** Puts someone on the couch, `index` from the left. `cheer` goes from 0 to 1 */
    seat(person: THREE.Group, index: number, cheer: number) {
      const lift = cheer * CHEER_HEIGHT;
      person.position.set(xOf(index), lift, 0).applyMatrix4(group.matrixWorld);
      person.rotation.y = 0;
      person.scale.copy(group.scale);
      person.visible = true;
    },
    /** From 0 to 1, how much they take part in what the crowd does */
    cheer(index: number): number {
      if (!effect) return 0;
      if (effect.emoji === '👋') {
        // Goes from the left to the right, twice
        const at = ((effect.age % (WAVE_SECONDS / 1.2)) / WAVE_SECONDS) * (count + 3) - 1;
        return Math.max(0, 1 - Math.abs(at - index) / 1.5);
      }
      if (effect.emoji !== '🎉' && effect.emoji !== '👏') return 0;
      const fade = Math.min(1, (EFFECT_SECONDS - effect.age) * 2);
      return fade * Math.abs(Math.sin(effect.age * 6 + index * 1.7));
    },
    /** For the bubble of someone, from where they are */
    roomAt: (index: number) => ({
      left: -width / 2 - xOf(index),
      right: width / 2 - xOf(index),
      top: top - 0.03
    }),
    /** How far to turn the head to look at someone else: to the left is positive */
    gaze: (from: number, to: number) => THREE.MathUtils.clamp((from - to) * 0.7, -1.1, 1.1),
    start(emoji: string) {
      stopEffect();
      const pieces = emoji === '👋' ? [] : buildPieces(emoji);
      effect = { emoji, age: 0, pieces, group: new THREE.Group() };
      for (const { object, delay } of pieces) {
        object.visible = delay === 0;
        effect.group.add(object);
      }
      group.add(effect.group);
    },
    stopEffect,
    update(seconds: number) {
      if (!effect) return;
      effect.age += seconds;
      if (effect.age > EFFECT_SECONDS) return stopEffect();
      const opacity = Math.min(1, EFFECT_SECONDS - effect.age);
      for (const { object, velocity, gravity, spin, delay } of effect.pieces) {
        if (effect.age < delay) continue;
        object.visible = true;
        velocity.y -= gravity * seconds;
        object.position.addScaledVector(velocity, seconds);
        object.rotation.x += spin * seconds;
        if (object instanceof THREE.Sprite) object.material.opacity = opacity;
      }
    },
    dispose() {
      stopEffect();
      disposeGroup(group, new Set());
    }
  };
}
