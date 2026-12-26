import * as THREE from 'three';
import { DONER, HOLDING_ANGLE, isWorn, putOn, wearsHat } from './accessories';
import {
  box,
  buildVoxelEmoji,
  canvasTexture,
  DETAILS_LAYER,
  disposeGroup,
  fitText,
  LINE_HEIGHT,
  newCanvas,
  setLayer
} from './furniture';
import { SEAT_HEIGHT } from './city';
import { buildVehicle, VEHICLES, type BuiltVehicle } from './vehicles';

const HEAD_SIZE = 0.44;
const HEAD_HEIGHT = 1.58;
const SHOULDER_HEIGHT = 1.28;
const HIP_HEIGHT = 0.68;
const ARM_LENGTH = 0.58;
const NAME_HEIGHT = 2.02;
const EMOTE_SECONDS = 2.5;
const GESTURE_SECONDS = 1.8;
// Their arms with some emotes: how high the left and the right one go (1 is straight up), and how
// much they swing inwards
const GESTURES: Record<string, { arms: [number, number]; swing: number }> = {
  '👋': { arms: [0, 1], swing: 0.45 },
  '❤️': { arms: [0.95, 0.95], swing: 0.1 },
  '👏': { arms: [0.9, 0.9], swing: 0.5 },
  '🎉': { arms: [1, 1], swing: 0.25 },
  '👎': { arms: [0, 0.85], swing: 0.2 }
};
const CROUCH_DEPTH = 0.34;
// Swings of the legs per meter walked, in radians
const STRIDE = 2.6;
const MAX_PINS = 4;
// Names and what's above them make room for it
const HAT_HEIGHT = 0.3;

/** Of their clothes, and of what they ride */
export function colorsOf(userId: string) {
  // The first digits are close for accounts made around the same time
  const hue = (Number(userId.slice(-6)) % 360) / 360;
  return {
    shirt: new THREE.Color().setHSL(hue, 0.5, 0.45).getHex(),
    trousers: new THREE.Color().setHSL(hue, 0.25, 0.2).getHex()
  };
}

/** A line from a hand to what it points at, with a dot at the end. Only the dot without `from` */
export function buildPointer(color: number) {
  const group = new THREE.Group();
  const part = (geometry: THREE.BufferGeometry, opacity: number) => {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
    );
    // Nobody points at someone's pointer
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };
  const dot = part(new THREE.SphereGeometry(1, 16, 12), 0.9);
  // From 0 to 1 towards +z
  const line = part(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), 0.6);
  line.geometry.rotateX(Math.PI / 2).translate(0, 0, 0.5);
  group.visible = false;
  return {
    group,
    /** In the coordinates of what the group is in. `eye` is who sees it, for it to look as big anywhere */
    show(at: THREE.Vector3 | null, from: THREE.Vector3 | null, eye: THREE.Vector3) {
      group.visible = at !== null;
      if (!at) return;
      const distance = eye.distanceTo(at);
      // When it's us they point at, it would fill the screen
      const isInFace = distance < 0.9;
      dot.visible = !isInFace;
      dot.position.copy(at);
      dot.scale.setScalar(
        Math.max(distance * 0.011, 0.03) * (1 + 0.2 * Math.sin(performance.now() / 120))
      );
      line.visible = from !== null;
      if (!from) return;
      line.position.copy(from);
      line.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        at.clone().sub(from).normalize()
      );
      line.scale.z = Math.max(from.distanceTo(at) - (isInFace ? 0.9 : 0), 0.01);
    }
  };
}

/** Another visitor: blocky, with their Discord picture as a face. Looks towards -z */
export function createCharacter(userId: string, username: string, avatar: THREE.Texture) {
  const group = new THREE.Group();
  const { shirt, trousers } = colorsOf(userId);

  // Everything above the hips, goes down when crouching
  const upper = new THREE.Group();
  upper.add(box([0.44, 0.64, 0.24], [0, HIP_HEIGHT + 0.32, 0], shirt));
  const head = new THREE.Group();
  head.position.y = HEAD_HEIGHT;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(HEAD_SIZE, HEAD_SIZE),
    new THREE.MeshBasicMaterial({ map: avatar })
  );
  face.position.z = -HEAD_SIZE / 2 - 0.002;
  face.rotation.y = Math.PI;
  head.add(box([HEAD_SIZE, HEAD_SIZE, HEAD_SIZE], [0, 0, 0], trousers), face);
  upper.add(head);

  const [leftArm, rightArm] = [-0.29, 0.29].map((x) =>
    limb([0.13, ARM_LENGTH, 0.16], [x, SHOULDER_HEIGHT, 0], shirt)
  );
  const [leftLeg, rightLeg] = [-0.115, 0.115].map((x) =>
    limb([0.19, HIP_HEIGHT, 0.21], [x, HIP_HEIGHT, 0], trousers)
  );
  const name = buildName(username);
  upper.add(leftArm, rightArm, name);
  const pointer = buildPointer(shirt);
  group.add(upper, leftLeg, rightLeg, pointer.group);

  let pins = new THREE.Group();
  let pinned = '';
  let accessories: THREE.Group[] = [];
  let worn = 0;
  let hatHeight = 0;
  let riding: { index: number; vehicle: BuiltVehicle } | null = null;
  let stride = 0;
  // From 0 to 1, how far the arm is towards what they point at
  let raised = 0;
  const armDirection = new THREE.Quaternion();
  let swing = 0;
  let crouch = 0;
  let emote: { emoji: string; sprite: THREE.Sprite; age: number } | null = null;
  let bubble: { sprite: THREE.Sprite; secondsLeft: number } | null = null;
  let audience: { gaze: number; cheer: number } | null = null;

  function sit(hipHeight: number, posture: 'sitting' | 'astride' | 'standing') {
    upper.position.y = hipHeight - HIP_HEIGHT;
    [leftLeg, rightLeg].forEach((leg, i) => {
      leg.position.y = hipHeight;
      leg.scale.y = 1;
      leg.rotation.x = { sitting: Math.PI / 2, astride: 0.25, standing: 0 }[posture];
      leg.rotation.z = posture === 'astride' ? (i === 0 ? -0.45 : 0.45) : 0;
    });
  }

  /** `height` from 0, as it is, to 1, straight up. Positive swings go towards the head */
  function raise(arm: THREE.Group, height: number, swing: number) {
    arm.rotation.x = THREE.MathUtils.lerp(arm.rotation.x, Math.PI, height);
    arm.rotation.z = swing * height * (arm === leftArm ? 1 : -1);
  }

  function removeSprite(sprite: THREE.Sprite | undefined) {
    if (!sprite) return;
    upper.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
  }

  return {
    group,
    /** To dress them up, or move them after `update` */
    parts: { head, body: upper, leftArm, rightArm },
    isTalking: () => bubble !== null,
    /**
     * Seen from behind, under the TV: their name goes on the back of the couch. `gaze` is how far
     * their head turns, `cheer` goes from 0 to 1. Null when they aren't there
     */
    watch(state: { gaze: number; cheer: number } | null) {
      if (!state && audience) name.position.set(0, NAME_HEIGHT + hatHeight, 0);
      if (!state) head.rotation.y = 0;
      audience = state;
    },
    /** Wears the first of these emojis on their chest */
    pin(emojis: string[]) {
      const wanted = emojis.slice(0, MAX_PINS);
      if (wanted.join() === pinned) return;
      pinned = wanted.join();
      upper.remove(pins);
      disposeGroup(pins, new Set());
      pins = buildPins(wanted);
      upper.add(pins);
    },
    /** Bits, see `ACCESSORIES` */
    wear(wanted: number) {
      if (wanted === worn) return;
      worn = wanted;
      for (const accessory of accessories) {
        accessory.removeFromParent();
        disposeGroup(accessory, new Set());
      }
      accessories = putOn(worn, { head, body: upper, leftArm, rightArm });
      hatHeight = wearsHat(worn) ? HAT_HEIGHT : 0;
      name.position.y = NAME_HEIGHT + hatHeight;
    },
    /** Index in `VEHICLES`, null to get off. Shiny ones reflect `surroundings` */
    ride(index: number | null, surroundings: THREE.Texture | null) {
      // Someone's newer version may have more of them
      const wanted = index !== null && VEHICLES[index] ? index : null;
      if (wanted === (riding?.index ?? null)) return;
      if (riding) {
        group.remove(riding.vehicle.group);
        disposeGroup(riding.vehicle.group, new Set());
      }
      riding =
        wanted === null
          ? null
          : { index: wanted, vehicle: buildVehicle(wanted, shirt, surroundings) };
      if (riding) group.add(riding.vehicle.group);
    },
    showEmote(emoji: string) {
      removeSprite(emote?.sprite);
      emote = { emoji, sprite: buildEmote(emoji), age: 0 };
      upper.add(emote.sprite);
    },
    /** Nothing for an empty text: takes back what they said */
    say(text: string, isShouting = false) {
      removeSprite(bubble?.sprite);
      bubble = null;
      if (!text) return;
      bubble = { sprite: buildBubble(text), secondsLeft: 4 + text.length * 0.06 };
      if (isShouting) bubble.sprite.scale.multiplyScalar(1.6);
      // People are small under the TV
      if (audience) bubble.sprite.scale.multiplyScalar(1.45);
      upper.add(bubble.sprite);
    },
    update(
      seconds: number,
      state: {
        speed: number;
        pitch: number;
        isWriting: boolean;
        isCrouching: boolean;
        isSitting: boolean;
        // In the scene, like the eye of who sees it
        point: { at: THREE.Vector3; eye: THREE.Vector3 } | null;
      }
    ) {
      stride += state.speed * seconds * STRIDE;
      // Comes back to standing straight
      const wantedSwing = Math.min(state.speed / 4, 1) * 0.7;
      swing += (wantedSwing - swing) * (1 - Math.exp(-seconds * 12));
      const angle = riding ? 0 : Math.sin(stride) * swing;
      leftLeg.rotation.x = angle;
      // It turned every way if it was pointing
      rightArm.rotation.set(isWorn(worn, DONER) ? HOLDING_ANGLE + angle * 0.1 : angle, 0, 0);
      rightLeg.rotation.x = leftArm.rotation.x = -angle;
      head.rotation.x = state.pitch * 0.6;
      crouch += (Number(state.isCrouching) - crouch) * (1 - Math.exp(-seconds * 15));
      const hipHeight = HIP_HEIGHT - crouch * CROUCH_DEPTH;
      upper.position.y = hipHeight - HIP_HEIGHT;
      for (const leg of [leftLeg, rightLeg]) {
        leg.position.y = hipHeight;
        leg.scale.y = hipHeight / HIP_HEIGHT;
        leg.rotation.z = 0;
      }
      if (state.isSitting) {
        // Half a leg above the seat
        sit(SEAT_HEIGHT + 0.1, 'sitting');
        leftArm.rotation.x = 0.6;
        if (!isWorn(worn, DONER)) rightArm.rotation.x = 0.6;
        // The wall behind the couch would cut it
        if (bubble) bubble.sprite.position.z = -0.5;
      }
      if (riding) {
        const { hipHeight, posture } = VEHICLES[riding.index];
        sit(hipHeight, posture);
        // On the wheel or the reins
        leftArm.rotation.x = rightArm.rotation.x = posture === 'standing' ? 0.3 : 1.1;
        riding.vehicle.roll(state.speed * seconds, seconds);
      }
      if (state.isWriting) {
        rightArm.rotation.x = 1.05 + Math.sin(performance.now() / 90) * 0.06;
        head.rotation.x = -0.45;
      }

      if (emote && GESTURES[emote.emoji] && emote.age < GESTURE_SECONDS) {
        const { arms, swing } = GESTURES[emote.emoji];
        const share = Math.min(emote.age / 0.2, 1, (GESTURE_SECONDS - emote.age) / 0.3);
        const inwards = Math.sin(emote.age * 14) * swing;
        if (arms[0]) raise(leftArm, arms[0] * share, inwards);
        else leftArm.rotation.z = 0;
        raise(rightArm, arms[1] * share, inwards);
      } else leftArm.rotation.z = 0;
      if (audience) {
        if (audience.cheer > 0) {
          raise(leftArm, audience.cheer, 0);
          raise(rightArm, audience.cheer, 0);
        }
        head.rotation.y += (audience.gaze - head.rotation.y) * (1 - Math.exp(-seconds * 8));
        // In front of the back of the couch, and nearly as high as its top
        name.position.set(0, 0.89 - upper.position.y, 0.42);
      }
      // Above the head, there's less room under the TV
      const top = audience
        ? HEAD_HEIGHT + HEAD_SIZE / 2 + hatHeight
        : NAME_HEIGHT + 0.12 + hatHeight;

      const shoulder = rightArm.position.clone().add(upper.position);
      const at = state.point && group.worldToLocal(state.point.at.clone());
      const towards = at?.clone().sub(shoulder).normalize();
      if (towards) armDirection.setFromUnitVectors(new THREE.Vector3(0, -1, 0), towards);
      raised += (Number(at !== null) - raised) * (1 - Math.exp(-seconds * 14));
      if (raised > 0.01) rightArm.quaternion.slerp(armDirection, raised);
      const eye = state.point && group.worldToLocal(state.point.eye.clone());
      const hand = towards ? shoulder.addScaledVector(towards, ARM_LENGTH) : null;
      pointer.show(at, hand, eye ?? new THREE.Vector3());

      if (bubble) {
        bubble.sprite.position.y = top;
        bubble.secondsLeft -= seconds;
        bubble.sprite.material.opacity = Math.min(1, Math.max(0, bubble.secondsLeft * 2));
        if (bubble.secondsLeft <= 0) {
          removeSprite(bubble.sprite);
          bubble = null;
        }
      }

      if (!emote) return;
      emote.age += seconds;
      if (emote.age > EMOTE_SECONDS) {
        removeSprite(emote.sprite);
        emote = null;
        return;
      }
      const grown = Math.min(emote.age / 0.2, 1);
      emote.sprite.scale.setScalar(0.5 * grown);
      emote.sprite.position.y = top + 0.23 + emote.age * (audience ? 0.04 : 0.12);
      emote.sprite.material.opacity = Math.min(1, (EMOTE_SECONDS - emote.age) * 2);
    }
  };
}

/** Two by two, like the emojis around their door */
function buildPins(emojis: string[]): THREE.Group {
  const pins = new THREE.Group();
  emojis.forEach((emoji, i) => {
    const pin = buildVoxelEmoji(emoji, { height: 0.17, voxels: 16, isStone: false });
    if (!pin) return;
    // From the left of who looks at them
    const side = i % 2 === 0 ? 1 : -1;
    const row = Math.floor(i / 2);
    pin.position.set(side * 0.105, 1.18 - row * 0.21, -0.125);
    pin.rotation.set(0, Math.PI, side * (row === 0 ? 0.14 : -0.1));
    pins.add(pin);
  });
  setLayer(pins, DETAILS_LAYER);
  return pins;
}

/** Turns around its top */
function limb(
  size: [number, number, number],
  position: [number, number, number],
  color: number
): THREE.Group {
  const joint = new THREE.Group();
  joint.position.set(...position);
  joint.add(box(size, [0, -size[1] / 2, 0], color));
  return joint;
}

/** Always facing the camera */
function buildName(username: string): THREE.Sprite {
  const { canvas, context } = newCanvas(512, 96);
  context.font = '600 52px system-ui, sans-serif';
  const width = Math.min(context.measureText(username).width, 460);
  context.fillStyle = 'rgba(0, 0, 0, 0.6)';
  context.beginPath();
  context.roundRect(256 - width / 2 - 24, 8, width + 48, 80, 24);
  context.fill();
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(username, 256, 50, 460);
  const name = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
  name.scale.set(1.12, 0.21, 1);
  name.position.y = NAME_HEIGHT;
  setLayer(name, DETAILS_LAYER);
  return name;
}

/** What they said, above their name */
function buildBubble(text: string): THREE.Sprite {
  const font = 'system-ui, sans-serif';
  const width = 720;
  const padding = 28;
  const measuring = newCanvas(1, 1).context;
  const { lines, fontSize } = fitText(measuring, text, {
    font,
    maxWidth: width - 2 * padding,
    maxHeight: 420,
    fontSizes: [44, 32]
  });
  const textWidth = Math.max(...lines.map((line) => measuring.measureText(line).width));
  const boxWidth = Math.min(textWidth + 2 * padding, width);
  const boxHeight = lines.length * fontSize * LINE_HEIGHT + 2 * padding;

  const { canvas, context } = newCanvas(Math.ceil(boxWidth), Math.ceil(boxHeight) + 24);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect(0, 0, boxWidth, boxHeight, 28);
  context.fill();
  context.beginPath();
  context.moveTo(boxWidth / 2 - 20, boxHeight - 1);
  context.lineTo(boxWidth / 2 + 20, boxHeight - 1);
  context.lineTo(boxWidth / 2, boxHeight + 24);
  context.fill();
  context.fillStyle = '#1f1720';
  context.font = `${fontSize}px ${font}`;
  context.textBaseline = 'top';
  lines.forEach((line, i) =>
    context.fillText(line, padding, padding + i * fontSize * LINE_HEIGHT + 4)
  );

  const bubble = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
  const metersPerPixel = 1.7 / width;
  bubble.scale.set(canvas.width * metersPerPixel, canvas.height * metersPerPixel, 1);
  // Grows upwards
  bubble.center.set(0.5, 0);
  return bubble;
}

export function buildEmote(emoji: string): THREE.Sprite {
  const { canvas, context } = newCanvas(128, 128);
  context.font = '96px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(emoji, 64, 70);
  return new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
}
