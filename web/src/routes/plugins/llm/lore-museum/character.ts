import * as THREE from 'three';
import { box, canvasTexture, newCanvas } from './furniture';

const HEAD_SIZE = 0.44;
const HEAD_HEIGHT = 1.58;
const SHOULDER_HEIGHT = 1.28;
const HIP_HEIGHT = 0.68;
const NAME_HEIGHT = 2.02;
const EMOTE_SECONDS = 2.5;
const CROUCH_DEPTH = 0.34;
// Swings of the legs per meter walked, in radians
const STRIDE = 2.6;

/** Another visitor: blocky, with their Discord picture as a face. Looks towards -z */
export function createCharacter(userId: string, username: string, avatar: THREE.Texture) {
  const group = new THREE.Group();
  // The first digits are close for accounts made around the same time
  const hue = (Number(userId.slice(-6)) % 360) / 360;
  const shirt = new THREE.Color().setHSL(hue, 0.5, 0.45).getHex();
  const trousers = new THREE.Color().setHSL(hue, 0.25, 0.2).getHex();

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
    limb([0.13, 0.58, 0.16], [x, SHOULDER_HEIGHT, 0], shirt)
  );
  const [leftLeg, rightLeg] = [-0.115, 0.115].map((x) =>
    limb([0.19, HIP_HEIGHT, 0.21], [x, HIP_HEIGHT, 0], trousers)
  );
  upper.add(leftArm, rightArm, buildName(username));
  group.add(upper, leftLeg, rightLeg);

  let stride = 0;
  let swing = 0;
  let crouch = 0;
  let emote: { sprite: THREE.Sprite; age: number } | null = null;

  function removeEmote() {
    if (!emote) return;
    upper.remove(emote.sprite);
    emote.sprite.material.map?.dispose();
    emote.sprite.material.dispose();
    emote = null;
  }

  return {
    group,
    showEmote(emoji: string) {
      removeEmote();
      emote = { sprite: buildEmote(emoji), age: 0 };
      upper.add(emote.sprite);
    },
    update(
      seconds: number,
      state: { speed: number; pitch: number; isWriting: boolean; isCrouching: boolean }
    ) {
      stride += state.speed * seconds * STRIDE;
      // Comes back to standing straight
      const wantedSwing = Math.min(state.speed / 4, 1) * 0.7;
      swing += (wantedSwing - swing) * (1 - Math.exp(-seconds * 12));
      const angle = Math.sin(stride) * swing;
      leftLeg.rotation.x = rightArm.rotation.x = angle;
      rightLeg.rotation.x = leftArm.rotation.x = -angle;
      head.rotation.x = state.pitch * 0.6;
      crouch += (Number(state.isCrouching) - crouch) * (1 - Math.exp(-seconds * 15));
      const hipHeight = HIP_HEIGHT - crouch * CROUCH_DEPTH;
      upper.position.y = hipHeight - HIP_HEIGHT;
      for (const leg of [leftLeg, rightLeg]) {
        leg.position.y = hipHeight;
        leg.scale.y = hipHeight / HIP_HEIGHT;
      }
      if (state.isWriting) {
        rightArm.rotation.x = 1.05 + Math.sin(performance.now() / 90) * 0.06;
        head.rotation.x = -0.45;
      }

      if (!emote) return;
      emote.age += seconds;
      if (emote.age > EMOTE_SECONDS) return removeEmote();
      const grown = Math.min(emote.age / 0.2, 1);
      emote.sprite.scale.setScalar(0.5 * grown);
      emote.sprite.position.y = NAME_HEIGHT + 0.35 + emote.age * 0.12;
      emote.sprite.material.opacity = Math.min(1, (EMOTE_SECONDS - emote.age) * 2);
    }
  };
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
  return name;
}

function buildEmote(emoji: string): THREE.Sprite {
  const { canvas, context } = newCanvas(128, 128);
  context.font = '96px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(emoji, 64, 70);
  return new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
}
