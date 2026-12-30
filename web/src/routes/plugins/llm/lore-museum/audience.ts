import * as THREE from 'three';
import { buildEmote, CHEER_HEIGHT } from './character';
import { box, disposeGroup } from './furniture';
import { LEATHER } from './living-room';
import { BOTTOM, ROW_HEIGHT, rowsFor, rowWidth, SPACING, TOP } from './rows';

// Who watches the TV with us, seen from behind, on long couches near Twitch's player. Only for us:
// the others see everyone on their real couch

// To the row behind
const ROW_DEPTH = 1;
/** Right above the heads */
const HEADS = 1.72;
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
  // From the closest to us to the furthest, which is as far as a single row would be: there's a wall
  // behind. The closer, the smaller they are, so on the page they only differ in height
  const rows: { group: THREE.Group; couch: THREE.Mesh }[] = [];
  let count = 0;
  let seats = 1;
  let rowCount = 1;
  let width = 0;
  // Of what's under the player
  let top = TOP;
  // Of the camera, above the floor
  let eyeHeight = 0;
  let eyeDistance = 1;

  function addRow() {
    // Goes on below the page
    const couch = box([1, 3, 0.2], [0, 0.97 - 1.5, 0.24], LEATHER);
    const row = { group: new THREE.Group().add(couch), couch };
    row.group.matrixAutoUpdate = false;
    group.add(row.group);
    rows.push(row);
  }
  let effect: { emoji: string; age: number; pieces: Piece[]; group: THREE.Group } | null = null;

  /** The ones in the back come first. The front row can have free seats, on both ends */
  function placeOf(index: number) {
    const row = rowCount - 1 - Math.floor(index / seats);
    const inRow = row === 0 ? count - (rowCount - 1) * seats : seats;
    return { row, x: ((index % seats) - (inRow - 1) / 2) * SPACING };
  }
  /** How high bubbles can go in a row, before they cover the faces of the next one */
  const topOf = (row: number) => (row === rowCount - 1 ? top - row * ROW_HEIGHT : TOP + 0.1) - 0.03;

  /** Straight into the row, slant included. Until `matrixAutoUpdate` is back on */
  function place(person: THREE.Group, row: number, at: THREE.Vector3, turn: number) {
    person.rotation.y = turn;
    person.matrixAutoUpdate = false;
    person.matrix.makeRotationY(turn).setPosition(at).premultiply(rows[row].group.matrixWorld);
    person.matrixWorldNeedsUpdate = true;
    person.visible = true;
  }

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
        object.position.set(across(), random(top, top + 1.7), random(-0.4, 0.4));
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
      const best = rowsFor(people, rect.width, rect.height);
      const { pixelsPerMeter } = best;
      seats = best.seats;
      rowCount = best.rows;
      width = rect.width / pixelsPerMeter;
      top = BOTTOM + rect.height / pixelsPerMeter;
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
      eyeHeight = (eye.y - group.position.y) / scale;
      eyeDistance = distance / scale;
      const eyeX = (eye.x - group.position.x) / scale;
      while (rows.length < rowCount) addRow();
      rows.forEach(({ group: row, couch }, i) => {
        row.visible = i < rowCount;
        const further = 1 - ((rowCount - 1 - i) * ROW_DEPTH) / eyeDistance;
        const position = new THREE.Vector3(eyeX, eyeHeight, eyeDistance)
          .multiplyScalar(1 - further)
          .add(new THREE.Vector3(0, i * ROW_HEIGHT * further, 0));
        // Slanted towards us: on a side of the page, it looks like we're right behind them too
        row.matrix
          .makeShear(0, 0, 0, 0, eyeX / eyeDistance, 0)
          .scale(new THREE.Vector3().setScalar(further))
          .setPosition(position);
        row.matrixWorldNeedsUpdate = true;
        couch.scale.x = rowWidth(seats);
      });
      group.updateMatrixWorld();
    },
    /** Someone who squeezes past, see `deliver` in `scene.ts`. Gives the room for their bubble */
    walkPast(person: THREE.Group, seat: number, way: number) {
      const { row, x: seatX } = placeOf(seat);
      const edge = (width / 2 + 0.5) * Math.sign(way);
      const x = THREE.MathUtils.lerp(seatX + SPACING / 2, edge, Math.abs(way));
      // Towards the right, or towards us
      const turn = way === 0 ? Math.PI : -Math.PI / 2;
      place(person, row, new THREE.Vector3(x, AISLE_HEIGHT, AISLE), turn);
      // What's further away looks closer to the height of the camera
      const further = (eyeDistance - AISLE) / eyeDistance;
      const eyeAbove = eyeHeight - row * ROW_HEIGHT;
      const heightAt = (y: number) => eyeAbove - (eyeAbove - y) * further - AISLE_HEIGHT;
      return {
        left: -width / 2 - x,
        right: width / 2 - x,
        top: heightAt(topOf(row)),
        beside: heightAt(HEADS)
      };
    },
    /** Puts someone on the couch, `index` from the left. `cheer` goes from 0 to 1 */
    seat(person: THREE.Group, index: number, cheer: number) {
      const lift = cheer * CHEER_HEIGHT;
      const { row, x } = placeOf(index);
      place(person, row, new THREE.Vector3(x, lift, 0), 0);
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
    roomAt(index: number) {
      const { row, x } = placeOf(index);
      return { left: -width / 2 - x, right: width / 2 - x, top: topOf(row) };
    },
    /** How far to turn the head to look at someone else: to the left is positive */
    gaze: (from: number, to: number) =>
      THREE.MathUtils.clamp((placeOf(from).x - placeOf(to).x) * 0.8, -1.1, 1.1),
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
