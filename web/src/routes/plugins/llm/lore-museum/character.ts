import {
  ACTS,
  ARM_LENGTH,
  beatAt,
  HIP_HEIGHT,
  SHOULDER_HEIGHT,
  SPARKLER,
  LANTERN,
  CHEERS,
  stanceOf
} from './acts';
import { buildLantern, RELEASED_AT } from './lanterns';
import { createSparkler } from './sparkler';
import * as THREE from 'three';
import {
  hatHeightOf,
  HELD_THINGS,
  HOLDING_ANGLE,
  IN_HANDS,
  IN_LEFT_HAND,
  IN_RIGHT_HAND,
  isWorn,
  ON_TOP,
  PHONE,
  putOn,
  UMBRELLA_TILT,
  buildSnack,
  CHAMPAGNE
} from './accessories';
import { isOnlyEmojis, loadEmoji, splitEmojis } from './chat-emojis';
import {
  box,
  buildVoxelEmoji,
  canvasTexture,
  DETAILS_LAYER,
  disposeGroup,
  drawnFaceMaterial,
  faceMaterial,
  fitText,
  LINE_HEIGHT,
  newCanvas,
  setLayer
} from './furniture';
import { CALM, drawFace, FACE_PIXELS, hasOwnFace, type Expression } from './faces';
import { SEAT_HEIGHT } from './house';
import { buildHeld, HOLDS } from './instrument-models';
import {
  buildClothes,
  buildPrint,
  colorsIn,
  heelHeight,
  paintIn,
  pinsAt,
  type Print
} from './clothes';
import { emojisIn, outfitChoice, visibleIn, type Outfit } from './outfits';
import { buildVehicle, KART, VEHICLES, type BuiltVehicle } from './vehicles';
import { makeFoldable } from './tailoring';
import type { TouchName } from './touches';
import type { Rest } from './visitors.svelte';

const HEAD_SIZE = 0.44;
const HEAD_HEIGHT = 1.58;
const OWN_ARM_WIDTH = 0.65;
const DOWN = new THREE.Vector3(0, -1, 0);
const NAME_HEIGHT = 2.02;
const EMOTE_SECONDS = 2.5;
const GESTURE_SECONDS = 1.8;
const SLAP_SECONDS = 0.5;
const TOUCH_SECONDS = 1.3;
const NOTE_SECONDS = 0.18;
const BLINK = { every: 4.2, seconds: 0.13 };
/** Of their mouth, open and closed */
const SYLLABLE_SECONDS = 0.24;
const MAX_BUBBLE_ZOOM = 1.8;
const BUBBLE_TIP = { width: 0.095, height: 0.057 };
/** How high they jump under the TV, when everyone cheers */
export const CHEER_HEIGHT = 0.22;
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
// From standing to what they do, and back
const ACT_EASE_SECONDS = 0.25;
// Of the legs, from the middle
const HIP_WIDTH = 0.115;
// Half of how thick they are, on their back
const LYING_HEIGHT = 0.14;
// Swings of the legs per meter walked, in radians
const STRIDE = 2.6;
// Of what the legs swing, or they'd go through its hem
const SKIRT_STEPS = 0.5;
// From the middle of the head to where hair hangs from
const NECK = 0.2;
// Behind the couch, and any hair
const BADGE_BACK = 0.56;
// For the name to be above buns and bows
const HAIR_HEIGHT = 0.15;

/** Of the clothes they have from the start, and of what they ride */
export function colorsOf(userId: string) {
  // The first digits are close for accounts made around the same time
  const hue = (Number(userId.slice(-6)) % 360) / 360;
  const color = (saturation: number, lightness: number) =>
    new THREE.Color().setHSL(hue, saturation, lightness).getHex();
  const trousers = color(0.25, 0.2);
  const [shirt, jacket] = [color(0.5, 0.45), color(0.35, 0.3)];
  return {
    shirt,
    trousers,
    jacket,
    hair: trousers,
    skin: color(0.4, 0.75),
    shoes: 0x4b5563,
    dress: jacket,
    inHair: shirt,
    bag: jacket
  };
}

/** Around a head, open where the face is */
function buildHelmet(color: number): THREE.Group {
  const outer = HEAD_SIZE + 0.1;
  const visor = box([outer + 0.02, 0.05, 0.12], [0, 0.2, -HEAD_SIZE / 2 - 0.05], 0x18181b);
  return new THREE.Group().add(
    box([outer, 0.09, outer], [0, HEAD_SIZE / 2 + 0.03, 0], color),
    box([0.12, 0.012, outer + 0.01], [0, HEAD_SIZE / 2 + 0.08, 0], 0xffffff),
    ...[-1, 1].map((side) =>
      box([0.06, HEAD_SIZE + 0.04, outer], [side * (HEAD_SIZE / 2 + 0.035), 0, 0], color)
    ),
    box([outer, HEAD_SIZE + 0.04, 0.06], [0, 0, HEAD_SIZE / 2 + 0.035], color),
    box([outer, 0.12, 0.08], [0, -HEAD_SIZE / 2 + 0.02, -HEAD_SIZE / 2 - 0.05], color),
    visor
  );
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

/** Over someone who lies in bed, from their feet at y = 0. They look towards -z, and lie on z = 0.12 */
export function buildBlanket(color: number): THREE.Group {
  const blanket = new THREE.Group();
  const light = new THREE.Color(color).offsetHSL(0, 0, 0.2).getHex();
  blanket.add(
    box([0.78, 1.22, 0.36], [0, 0.6, -0.03], color),
    box([0.8, 0.16, 0.38], [0, 1.22, -0.03], light)
  );
  return blanket;
}

/** How they are under the TV */
export type Watching = {
  gaze: number;
  cheer: number;
  // How far their bubble can go, in meters from where they sit: Twitch's player is over the rest
  // `beside` is from what height there's room next to their head: only for who walks past
  room: { left: number; right: number; top: number; beside?: number };
};

/** Another visitor: blocky, with their Discord picture as a face, or one of their own. Looks towards -z */
export function createCharacter(userId: string, username: string, avatar: THREE.Texture) {
  const group = new THREE.Group();
  // To lie down whichever way they're turned
  group.rotation.order = 'YXZ';
  const own = colorsOf(userId);
  const { shirt, trousers } = own;

  // Everything above the hips, goes down when crouching
  const upper = new THREE.Group();
  const chest = box([0.44, 0.64, 0.24], [0, HIP_HEIGHT + 0.32, 0], shirt);
  upper.add(chest);
  const head = new THREE.Group();
  head.position.y = HEAD_HEIGHT;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(HEAD_SIZE, HEAD_SIZE),
    faceMaterial(avatar, own.skin)
  );
  face.position.z = -HEAD_SIZE / 2 - 0.002;
  face.rotation.y = Math.PI;
  const skull = box([HEAD_SIZE, HEAD_SIZE, HEAD_SIZE], [0, 0, 0], trousers);
  head.add(skull, face);
  upper.add(head);

  const [leftArm, rightArm] = [-0.29, 0.29].map((x) =>
    limb([0.13, ARM_LENGTH, 0.16], [x, SHOULDER_HEIGHT, 0], shirt)
  );
  const [leftLeg, rightLeg] = [-HIP_WIDTH, HIP_WIDTH].map((x) =>
    limb([0.19, HIP_HEIGHT, 0.21], [x, HIP_HEIGHT, 0], trousers)
  );
  // Turns with both legs. Empty without a skirt, a dress or a long coat
  const skirt = new THREE.Group();
  skirt.position.y = HIP_HEIGHT;
  // Hair that hats hide, then only helmets, and what hangs straight down: on their back, and next to
  // the face
  const [hairTop, hairSides] = [new THREE.Group(), new THREE.Group()];
  const [tress, locks] = [new THREE.Group(), new THREE.Group()];
  locks.position.y = -NECK;
  head.add(hairTop, hairSides, locks);
  // Not with the head: it would go through the back of the couch
  tress.position.y = HEAD_HEIGHT - NECK;
  upper.add(tress);
  const name = buildName(username);
  // Instead of the name when they're seen from behind, on the back of the couch
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.24, 32), faceMaterial(avatar, own.skin));
  badge.visible = false;
  // Everything that floats above their head
  const above = new THREE.Group();
  above.add(name);
  upper.add(leftArm, rightArm, above, badge);
  const blanket = buildBlanket(shirt);
  blanket.visible = false;
  const pointer = buildPointer(shirt);
  group.add(upper, leftLeg, rightLeg, skirt, pointer.group, blanket);

  let dressed: Outfit | null = null;
  let printed: Print | null = null;
  let clothes: THREE.Object3D[] = [];
  let accessories: THREE.Group[] = [];
  // Among them, what's in their hands
  let carried: THREE.Group[] = [];
  // Same, but for our eyes too
  let heldThings: THREE.Group[] = [];
  // Its stick, which stays straight
  let umbrella: THREE.Object3D | null = null;
  let worn = 0;
  let phoneCase = 0;
  // Names and what's above them make room for it
  let hatHeight = 0;
  let riding: { index: number; vehicle: BuiltVehicle } | null = null;
  let helmet: THREE.Group | null = null;
  // By index in `INSTRUMENTS`, with what's in their hands
  let instrument: { index: number; held: THREE.Group | null } | null = null;
  // Since their last note, which one arm after the other plays
  let noteAge = Infinity;
  let isLeftNote = false;
  const reached = new THREE.Vector3();
  let stride = 0;
  // From 0 to 1, how far the arm is towards what they point at
  let raised = 0;
  const armDirection = new THREE.Quaternion();
  let swing = 0;
  let crouch = 0;
  let emote: { emoji: string; sprite: THREE.Sprite; age: number } | null = null;
  let bubble: {
    sprite: THREE.Sprite;
    // Between it and the head, also when there's no room for the rest right above
    tip: THREE.Sprite;
    size: THREE.Vector3;
    secondsLeft: number;
  } | null = null;
  // Since they slapped someone, and since someone slapped them, in seconds
  let slapAge = Infinity;
  let hitAge = Infinity;
  // The other things people do to each other
  let touch: { name: TouchName; isOurs: boolean; age: number } | null = null;
  // By index in `ACTS`, also a moment after. `share` is how much of it shows, from 0 to 1
  let act: { index: number; age: number; share: number } | null = null;
  let prop: { index: number; group: THREE.Group; update: (seconds: number) => void } | null = null;
  const [hips, folded] = [new THREE.Vector3(), new THREE.Vector3()];
  let audience: Watching | null = null;
  // What they do on the couch while nobody talks
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let habit: Habit = { type: 'watch', yaw: 0, tilt: 0, seconds: THREE.MathUtils.randFloat(0, 6) };
  let habitAge = 0;
  // From 0 to 1, how far they've dozed off
  let sleep = 0;
  let snore: THREE.Sprite | null = null;
  // Not everyone at the same time, nor on the same side
  const sleepPhase = Math.random();
  let isNameless = false;
  // While they talk
  let speaker: THREE.Sprite | null = null;
  // Null with their picture
  let drawnFace: { context: CanvasRenderingContext2D; texture: THREE.Texture } | null = null;
  let expression = CALM;
  // On their name plate, while their face is one of their own
  let picture: THREE.Sprite | null = null;

  function showPicture(isOnPlate: boolean) {
    if (picture) {
      name.remove(picture);
      picture.material.alphaMap?.dispose();
      picture.material.dispose();
      picture = null;
    }
    const { texture, pictureAt } = drawName(username, isOnPlate);
    name.material.map?.dispose();
    name.material.map = texture;
    if (isOnPlate) {
      picture = buildPicture(avatar, pictureAt);
      name.add(picture);
    }
  }
  function showFace(outfit: Outfit) {
    if (hasOwnFace(outfit) !== (drawnFace !== null)) {
      showPicture(hasOwnFace(outfit));
      face.material.dispose();
      if (drawnFace) {
        drawnFace.texture.dispose();
        drawnFace = null;
        face.material = faceMaterial(avatar, own.skin);
      } else {
        const { canvas, context } = newCanvas(FACE_PIXELS, FACE_PIXELS);
        drawnFace = { context, texture: canvasTexture(canvas) };
        face.material = drawnFaceMaterial(drawnFace.texture, own.skin);
      }
    }
    drawExpression(outfit);
  }
  function drawExpression(outfit: Outfit) {
    if (!drawnFace) return;
    drawFace(drawnFace.context, outfit, colorsIn(outfit, own), expression);
    drawnFace.texture.needsUpdate = true;
  }
  function moveFace(isAsleep: boolean) {
    if (!drawnFace || !dressed) return;
    const now = performance.now() / 1000 + sleepPhase * 60;
    const isBlinking = !isStill && now % BLINK.every < BLINK.seconds;
    const isSyllable = isStill || now % SYLLABLE_SECONDS < SYLLABLE_SECONDS / 2;
    const wanted: Expression = {
      areEyesClosed: isAsleep || isBlinking,
      isMouthOpen: speaker !== null && isSyllable
    };
    if (
      wanted.areEyesClosed === expression.areEyesClosed &&
      wanted.isMouthOpen === expression.isMouthOpen
    )
      return;
    expression = wanted;
    drawExpression(dressed);
  }

  /** What's on their head hides some of their hair, and their name goes above all of it */
  function fitHair() {
    hairTop.visible = !helmet && (worn & ON_TOP) === 0;
    hairSides.visible = !helmet;
    const isHigh = hairTop.visible && hairTop.children.length > 0;
    hatHeight = Math.max(hatHeightOf(worn), isHigh ? HAIR_HEIGHT : 0);
    name.position.y = NAME_HEIGHT + hatHeight;
  }

  function foldSkirt(isFolded: boolean) {
    skirt.traverse((part) => {
      if (part instanceof THREE.Mesh) part.morphTargetInfluences?.fill(Number(isFolded));
    });
  }

  function sit(hipHeight: number, posture: 'sitting' | 'astride' | 'standing') {
    upper.position.y = hipHeight - HIP_HEIGHT;
    skirt.position.y = hipHeight;
    skirt.rotation.x = { sitting: Math.PI / 2, astride: 0.25, standing: 0 }[posture];
    // Flat on their legs, or over both sides of what they ride
    foldSkirt(posture === 'sitting');
    if (posture === 'sitting') skirt.scale.set(0.94, 1, 0.9);
    else skirt.scale.set(posture === 'astride' ? 1.45 : 1, 1, 1);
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

  function showTouch({ name, isOurs, age }: NonNullable<typeof touch>) {
    const share = Math.min(1, age / 0.2, (TOUCH_SECONDS - age) / 0.3);
    const ahead = Math.PI / 2;
    // Both do these two
    if (name === 'hug') {
      leftArm.rotation.set(ahead * share, 0, 0.4 * share);
      rightArm.rotation.set(ahead * share, 0, -0.4 * share);
      if (!isStill) upper.rotation.z += 0.08 * share * Math.sin(age * 8);
    } else if (name === 'high_five') {
      // Back a bit, then the clap
      const clap = age < 0.35 ? 2.7 : 2.25;
      rightArm.rotation.set(clap * share, 0, 0);
    } else if (!isOurs) {
      if (name === 'pat') head.rotation.x -= 0.22 * share * (1 + Math.sin(age * 12));
      if (name === 'poke' && !isStill) upper.rotation.x += 0.12 * Math.exp(-age * 5);
    } else if (name === 'kiss') {
      // From the mouth to them
      const sent = THREE.MathUtils.smoothstep(age, 0.4, 0.7);
      rightArm.rotation.set(
        THREE.MathUtils.lerp(2.5, ahead, sent) * share,
        0,
        THREE.MathUtils.lerp(-0.5, 0, sent) * share
      );
    } else if (name === 'pat') {
      rightArm.rotation.set((2.25 + 0.18 * Math.sin(age * 12)) * share, 0, -0.25 * share);
    } else if (name === 'poke') {
      rightArm.rotation.set((ahead - 0.45 * Math.abs(Math.cos(age * 7))) * share, 0, -0.2 * share);
    }
  }

  /** Over how they stand. `wanted` is by index in `ACTS` */
  function showAct(seconds: number, wanted: number | null) {
    const isKnown = wanted !== null && ACTS[wanted] !== undefined;
    if (isKnown && act?.index !== wanted) act = { index: wanted, age: 0, share: act?.share ?? 0 };
    if (act) {
      act.age += seconds;
      const isOver = !isKnown || act.age > (ACTS[act.index].seconds ?? Infinity);
      const change = seconds / ACT_EASE_SECONDS;
      act.share = THREE.MathUtils.clamp(act.share + (isOver ? -change : change), 0, 1);
      // Kept while it's wanted: it would start again
      if (act.share === 0 && !isKnown) act = null;
    }
    for (const part of [upper, leftLeg, rightLeg, skirt]) part.position.x = part.position.z = 0;
    leftLeg.position.x = -HIP_WIDTH;
    rightLeg.position.x = HIP_WIDTH;
    if (!act || act.share === 0) return;

    const { share } = act;
    const { canHold } = ACTS[act.index];
    const stance = stanceOf(act.index, isStill ? 0.5 : beatAt(Date.now()));
    const mix = (from: number, to: number) => THREE.MathUtils.lerp(from, to, share);
    const pose = (part: THREE.Group, [x, y, z]: [number, number, number]) => {
      const { rotation } = part;
      rotation.set(mix(rotation.x, x), mix(rotation.y, y), mix(rotation.z, z));
    };
    const keeps = (bits: number) => canHold && (instrument !== null || (worn & bits) !== 0);
    if (!keeps(IN_LEFT_HAND)) pose(leftArm, [stance.leftArm[0], 0, -stance.leftArm[1]]);
    if (!keeps(IN_RIGHT_HAND)) pose(rightArm, [stance.rightArm[0], 0, stance.rightArm[1]]);
    pose(head, stance.head);
    pose(upper, stance.body);
    group.rotation.x = mix(group.rotation.x, stance.tilt);

    const hip = mix(leftLeg.position.y, stance.hip);
    const sway = stance.sway * share;
    const length = stance.isSeated ? 1 : hip / HIP_HEIGHT;
    // Back to where the feet were
    const lean = stance.sway / stance.hip;
    pose(leftLeg, [stance.leftLeg[0], 0, -stance.leftLeg[1] - lean]);
    pose(rightLeg, [stance.rightLeg[0], 0, stance.rightLeg[1] - lean]);
    for (const leg of [leftLeg, rightLeg]) {
      leg.position.y = hip;
      leg.position.x += sway;
      leg.scale.y = mix(leg.scale.y, length);
    }
    skirt.position.set(sway, hip, 0);
    if (stance.isSeated && share > 0.5) {
      skirt.rotation.x = Math.PI / 2;
      skirt.scale.set(1.2, 1, 0.9);
      foldSkirt(true);
    } else skirt.scale.y = leftLeg.scale.y;
    // It turns around the hips, not the feet
    folded.set(0, HIP_HEIGHT, 0).applyEuler(upper.rotation);
    upper.position.copy(hips.set(sway, hip, 0).sub(folded));

    const { x: tilt } = group.rotation;
    // On the floor instead of halfway through it
    const rise = Math.max(0, Math.sin(tilt)) * LYING_HEIGHT;
    for (const part of [upper, leftLeg, rightLeg, skirt]) part.position.z -= rise;
    // Their name stays right above their head
    above.rotation.x = -tilt;
    above.position.set(0, HEAD_HEIGHT * (1 - Math.cos(tilt)), HEAD_HEIGHT * Math.sin(tilt));
  }

  /** What an act has in the hands, once the arms are where they will be */
  function showProp(seconds: number) {
    const isLetGo = act?.index === LANTERN && act.age > RELEASED_AT;
    const index = act && act.share > 0.3 && !isLetGo ? act.index : null;
    if (prop && prop.index !== index) {
      prop.group.removeFromParent();
      disposeGroup(prop.group, new Set());
      prop = null;
    }
    if (index === SPARKLER && !prop) {
      const { group, update } = createSparkler();
      rightArm.add(group);
      prop = { index, group, update };
    } else if ((index === LANTERN || index === CHEERS) && !prop) {
      const group = index === LANTERN ? buildLantern() : buildSnack(CHAMPAGNE).group;
      // For the others to see the glass
      if (index === CHEERS) group.scale.setScalar(1.5);
      upper.add(group);
      // Upright, however the arms are
      const update = () => {
        rightArm.updateMatrix();
        group.position.set(0, -ARM_LENGTH, 0).applyMatrix4(rightArm.matrix);
        // Between both hands
        if (index === LANTERN) group.position.setX(0).add(new THREE.Vector3(0, 0.2, 0));
        else group.position.y += 0.1;
      };
      prop = { index, group, update };
    }
    prop?.update(seconds);
  }

  function removeSprite(sprite: THREE.Sprite | undefined) {
    if (!sprite) return;
    above.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
  }

  function removeBubble() {
    removeSprite(bubble?.sprite);
    removeSprite(bubble?.tip);
    bubble = null;
  }

  return {
    group,
    /** To dress them up, or move them after `update` */
    parts: { head, body: upper, leftArm, rightArm },
    isTalking: () => bubble !== null,
    /** For who plays against us not to be seen from afar */
    nameless(isIt: boolean) {
      isNameless = isIt;
      name.visible = !isIt && audience === null;
    },
    /**
     * Ours, from our own eyes: without our head and what floats above it, nor what's drawn right in
     * front of us instead. After `update`, and back before anyone else sees us
     */
    seeAsOurs(isOurs: boolean) {
      // Thinner: they're right in front of our eyes
      for (const arm of [leftArm, rightArm]) {
        // What they hold would get thinner too
        const isEmpty = heldThings.every(({ parent }) => parent !== arm);
        const width = isOurs && isEmpty ? OWN_ARM_WIDTH : 1;
        arm.scale.set(width, 1, width);
      }
      // Down to the floor, and not through the table
      for (const leg of [leftLeg, rightLeg, skirt])
        if (isOurs && leg.rotation.x > 1.5) leg.rotation.x = 1.15;
      head.visible = tress.visible = above.visible = !isOurs;
      for (const part of [...carried, instrument?.held, riding?.vehicle.group])
        if (part) part.visible = !isOurs;
      if (isOurs) pointer.group.visible = false;
    },
    /** Stretches as far as it has to, for its hand to be there */
    reach(side: 'left' | 'right', at: THREE.Vector3) {
      const arm = side === 'left' ? leftArm : rightArm;
      reached.copy(at);
      upper.worldToLocal(reached).sub(arm.position);
      arm.scale.y = Math.max(reached.length() / ARM_LENGTH, 0.3);
      arm.quaternion.setFromUnitVectors(DOWN, reached.normalize());
    },
    /** Shows that their voice is on */
    speak(isSpeaking: boolean) {
      if (isSpeaking === (speaker !== null)) return;
      if (speaker) removeSprite(speaker);
      speaker = isSpeaking ? buildSpeakingSign() : null;
      if (speaker) above.add(speaker);
    },
    /**
     * Seen from behind, under the TV: their picture is on the back of the couch. `gaze` is how far
     * their head turns, `cheer` goes from 0 to 1. Null when they aren't there
     */
    watch(state: Watching | null) {
      badge.visible = state !== null && state.room.beside === undefined;
      name.visible = state === null && !isNameless;
      // The couch stays where it is when they jump
      if (state)
        badge.position.set(0, 1.1 - upper.position.y - state.cheer * CHEER_HEIGHT, BADGE_BACK);
      audience = state;
    },
    /** `print` is the picture of the outfit, once it's known */
    dress(outfit: Outfit, print: Print | null) {
      if (outfit === dressed && print === printed) return;
      for (const piece of clothes) {
        piece.removeFromParent();
        // The picture is kept for others, and for the next time
        piece.traverse((part) => {
          if (!(part instanceof THREE.Mesh)) return;
          part.geometry.dispose();
          part.material.dispose();
          if (part instanceof THREE.InstancedMesh) part.dispose();
        });
      }
      [dressed, printed] = [outfit, print];
      const wantedCase = outfitChoice(outfit, 'phoneCase');
      if (wantedCase !== phoneCase) {
        phoneCase = wantedCase;
        const held = worn;
        if (isWorn(held, PHONE)) {
          // Only what changes is built again
          this.wear(held & ~(1 << PHONE));
          this.wear(held);
        }
      }
      const colors = colorsIn(outfit, own);
      const paint = (part: THREE.Object3D, color: number) =>
        ((part as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(color);
      const { chest: onChest, arms, legs } = paintIn(visibleIn(outfit), colors);
      paint(chest, onChest);
      showFace(outfit);
      for (const part of [skull, face, badge]) paint(part, colors.skin);
      for (const arm of [leftArm, rightArm]) paint(arm.children[0], arms);
      const legLength = HIP_HEIGHT - heelHeight(outfit);
      for (const { children } of [leftLeg, rightLeg]) {
        paint(children[0], legs);
        children[0].scale.y = legLength / HIP_HEIGHT;
        children[0].position.y = -legLength / 2;
      }

      const limbs = { leftArm, rightArm, leftLeg, rightLeg, skirt };
      const on = { body: upper, ...limbs, head, hairTop, hairSides, tress, locks };
      // Whatever was sent: only emojis
      const pins = buildPins(emojisIn(outfit.emojis.join('')), pinsAt(outfit));
      clothes = [pins];
      upper.add(pins);
      for (const { part, clothes: piece } of buildClothes(outfit, colors)) {
        if (part === 'skirt') makeFoldable(piece);
        on[part].add(piece);
        clothes.push(piece);
      }
      fitHair();
      if (!print) return;
      const picture = buildPrint(outfit, print);
      upper.add(picture);
      clothes.push(picture);
    },
    /** Bits, see `ACCESSORIES` */
    wear(wanted: number) {
      if (wanted === worn) return;
      worn = wanted;
      for (const accessory of accessories) {
        accessory.removeFromParent();
        disposeGroup(accessory, new Set());
      }
      const on = { head, body: upper, leftArm, rightArm, leftLeg, rightLeg };
      carried = putOn(worn & IN_HANDS, on, phoneCase);
      heldThings = putOn(worn & HELD_THINGS, on);
      umbrella = heldThings.find(({ parent }) => parent === leftArm)?.children[0] ?? null;
      accessories = [...carried, ...heldThings, ...putOn(worn & ~IN_HANDS & ~HELD_THINGS, on)];
      fitHair();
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
      if (helmet) {
        head.remove(helmet);
        disposeGroup(helmet, new Set());
      }
      helmet = wanted === KART ? buildHelmet(shirt) : null;
      if (helmet) head.add(helmet);
      fitHair();
    },
    /** By index in `INSTRUMENTS`. The drums and the piano stay where they are */
    hold(index: number | null) {
      if (index === (instrument?.index ?? null)) return;
      if (instrument?.held) {
        upper.remove(instrument.held);
        disposeGroup(instrument.held, new Set());
      }
      const hold = HOLDS[index ?? -1];
      const held = hold ? buildHeld(index!) : null;
      instrument = index === null ? null : { index, held };
      if (!held) return;
      held.position.set(...hold.position);
      held.rotation.set(...hold.rotation);
      upper.add(held);
    },
    playNote() {
      noteAge = 0;
      isLeftNote = !isLeftNote;
    },
    showEmote(emoji: string) {
      removeSprite(emote?.sprite);
      emote = { emoji, sprite: buildEmote(emoji), age: 0 };
      above.add(emote.sprite);
    },
    slap() {
      slapAge = 0;
    },
    /** What they do to someone, or what someone does to them. Slaps are apart */
    touch(name: TouchName, isOurs: boolean) {
      touch = { name, isOurs, age: 0 };
    },
    getSlapped() {
      hitAge = 0;
      this.showEmote('💥');
    },
    /** Nothing for an empty text: takes back what they said */
    say(text: string, isShouting = false) {
      removeBubble();
      if (!text) return;
      const sprite = buildBubble(text);
      if (isShouting) sprite.scale.multiplyScalar(1.6);
      const tip = buildBubbleTip();
      const size = sprite.scale.clone();
      bubble = { sprite, tip, size, secondsLeft: 4 + text.length * 0.06 };
      above.add(sprite, tip);
    },
    update(
      seconds: number,
      state: {
        speed: number;
        pitch: number;
        isWriting: boolean;
        isCrouching: boolean;
        isSitting: boolean;
        isAsleep?: boolean;
        // In a bed
        rest?: Rest | null;
        // By index in `ACTS`
        act?: number | null;
        // To nod along
        isTvOn?: boolean;
        // In the scene, like the eye of who sees it
        point: { at: THREE.Vector3; eye: THREE.Vector3 } | null;
      }
    ) {
      stride += state.speed * seconds * STRIDE;
      // Comes back to standing straight
      const wantedSwing = Math.min(state.speed / 4, 1) * 0.7;
      swing += (wantedSwing - swing) * (1 - Math.exp(-seconds * 12));
      const angle = riding ? 0 : Math.sin(stride) * swing;
      const step = skirt.children.length > 0 ? angle * SKIRT_STEPS : angle;
      leftLeg.rotation.x = step;
      // It turned every way if it was pointing
      const holdsSomething = (worn & IN_RIGHT_HAND) !== 0;
      const holdsLeft = (worn & IN_LEFT_HAND) !== 0;
      rightArm.rotation.set(holdsSomething ? HOLDING_ANGLE + angle * 0.1 : angle, 0, 0);
      rightLeg.rotation.x = -step;
      // Sways a bit
      skirt.rotation.x = step * 0.12;
      leftArm.rotation.x = holdsLeft ? HOLDING_ANGLE - angle * 0.1 : -angle;
      // Down at their phone
      head.rotation.x = state.pitch * 0.6 - (isWorn(worn, PHONE) ? 0.3 : 0);
      crouch += (Number(state.isCrouching) - crouch) * (1 - Math.exp(-seconds * 15));
      const hipHeight = HIP_HEIGHT - crouch * CROUCH_DEPTH;
      upper.position.y = hipHeight - HIP_HEIGHT;
      for (const leg of [leftLeg, rightLeg]) {
        leg.position.y = hipHeight;
        leg.scale.y = hipHeight / HIP_HEIGHT;
        leg.rotation.z = 0;
      }
      skirt.position.y = hipHeight;
      foldSkirt(false);
      // Not through the blanket
      skirt.scale.set(1, hipHeight / HIP_HEIGHT, state.rest ? 0.55 : 1);
      if (state.isSitting) {
        // Half a leg above the seat
        sit(SEAT_HEIGHT + 0.1, 'sitting');
        if (!holdsLeft) leftArm.rotation.x = 0.6;
        if (!holdsSomething) rightArm.rotation.x = 0.6;
        // The wall behind the couch would cut it
        if (bubble) bubble.sprite.position.z = bubble.tip.position.z = -0.5;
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

      noteAge += seconds;
      if (instrument) {
        const hold = HOLDS[instrument.index];
        const move = noteAge < NOTE_SECONDS ? Math.sin((noteAge / NOTE_SECONDS) * Math.PI) : 0;
        if (hold) {
          rightArm.rotation.set(hold.rightArm.x - 0.3 * move, 0, hold.rightArm.z);
          leftArm.rotation.x = hold.leftArm.x;
        } else {
          rightArm.rotation.set(1.1 + (isLeftNote ? 0 : 0.35 * move), 0, -0.15);
          leftArm.rotation.x = 1.1 + (isLeftNote ? 0.35 * move : 0);
        }
      }
      if (emote && GESTURES[emote.emoji] && emote.age < GESTURE_SECONDS) {
        const { arms, swing } = GESTURES[emote.emoji];
        const share = Math.min(emote.age / 0.2, 1, (GESTURE_SECONDS - emote.age) / 0.3);
        const inwards = Math.sin(emote.age * 14) * swing;
        if (arms[0]) raise(leftArm, arms[0] * share, inwards);
        else leftArm.rotation.z = 0;
        raise(rightArm, arms[1] * share, inwards);
      } else leftArm.rotation.z = HOLDS[instrument?.index ?? -1]?.leftArm.z ?? 0;
      habitAge += seconds;
      if (habitAge > habit.seconds) {
        habit = nextHabit(habit, state.isTvOn ?? false);
        habitAge = 0;
      }
      const isLying = state.rest != null;
      group.rotation.x = isLying ? Math.PI / 2 : 0;
      // Still above them
      above.rotation.x = isLying ? -Math.PI / 2 : 0;
      above.position.set(0, isLying ? HEAD_HEIGHT : 0, isLying ? 1.3 : 0);
      blanket.visible = state.rest === 'tucked_in';
      if (isLying) head.rotation.x = 0;

      slapAge += seconds;
      if (slapAge < SLAP_SECONDS) {
        const share = slapAge / SLAP_SECONDS;
        // Straight ahead, from the right to the left
        const height = Math.sin(Math.min(share * 1.6, 1) * Math.PI * 0.5) * (share > 0.8 ? 0.6 : 1);
        rightArm.rotation.set(
          (Math.PI / 2) * height,
          0,
          THREE.MathUtils.lerp(1.3, -1, THREE.MathUtils.smoothstep(share, 0.2, 0.65))
        );
      }
      hitAge += seconds;
      const hit = isStill || isLying ? 0 : Math.exp(-hitAge * 4.5);
      upper.rotation.set(0, 1.1 * hit, 0.35 * hit);
      if (touch) {
        touch.age += seconds;
        if (touch.age > TOUCH_SECONDS) touch = null;
        else if (!isLying) showTouch(touch);
      }

      const isAsleep = state.rest === 'tucked_in' || (state.isSitting && (state.isAsleep ?? false));
      const isIdle = state.isSitting && !isStill && !isAsleep && !audience?.gaze;
      const yaw = isAsleep ? 0 : isIdle ? habit.yaw : (audience?.gaze ?? 0);
      const tilt = isLying
        ? 0
        : isAsleep
          ? sleepPhase < 0.5
            ? 0.2
            : -0.2
          : isIdle
            ? habit.tilt
            : 0;
      const turned = 1 - Math.exp(-seconds * (isIdle ? 5 : 8));
      head.rotation.y += (yaw - head.rotation.y) * turned;
      head.rotation.z += (tilt - head.rotation.z) * turned;
      if (isIdle && habit.type !== 'watch') {
        // Starts and ends slowly
        const share = Math.min(1, habitAge * 2, (habit.seconds - habitAge) * 2);
        if (habit.type === 'nod') head.rotation.x -= 0.13 * share * (1 + Math.sin(habitAge * 10));
        else {
          raise(leftArm, 0.95 * share, -0.3);
          raise(rightArm, 0.95 * share, -0.3);
          head.rotation.x += 0.3 * share;
        }
      }
      sleep += (Number(isAsleep) - sleep) * (1 - Math.exp(-seconds * 2));
      const breath = isStill ? 0 : 0.05 * Math.sin(performance.now() / 900 + sleepPhase * 6);
      if (!isLying) head.rotation.x -= sleep * (0.55 + breath);
      if (audience) {
        if (audience.cheer > 0) {
          raise(leftArm, audience.cheer, 0);
          raise(rightArm, audience.cheer, 0);
        }
      }
      // Above the head, there's less room under the TV
      const top = audience
        ? HEAD_HEIGHT + HEAD_SIZE / 2 + hatHeight
        : NAME_HEIGHT + 0.12 + hatHeight;

      showAct(seconds, state.act ?? null);
      // Not all the way, to stay on the head
      locks.rotation.set(-0.8 * head.rotation.x, 0, -0.8 * head.rotation.z);
      // They need their hands
      const isActing = act !== null && act.share > 0.3 && !ACTS[act.index].canHold;
      for (const held of heldThings) held.visible = !instrument && !riding && !isLying && !isActing;
      if (umbrella) umbrella.rotation.x = UMBRELLA_TILT - leftArm.rotation.x;

      const shoulder = rightArm.position.clone().add(upper.position);
      const at = state.point && group.worldToLocal(state.point.at.clone());
      const towards = at?.clone().sub(shoulder).normalize();
      if (towards) armDirection.setFromUnitVectors(new THREE.Vector3(0, -1, 0), towards);
      raised += (Number(at !== null) - raised) * (1 - Math.exp(-seconds * 14));
      if (raised > 0.01) rightArm.quaternion.slerp(armDirection, raised);
      showProp(seconds);
      const eye = state.point && group.worldToLocal(state.point.eye.clone());
      const hand = towards ? shoulder.addScaledVector(towards, ARM_LENGTH) : null;
      pointer.show(at, hand, eye ?? new THREE.Vector3());

      if (bubble) {
        const { sprite, tip, size } = bubble;
        let zoom = 1;
        let bottom = top;
        if (audience) {
          const { left, right, top: highest, beside } = audience.room;
          bottom = beside ?? top;
          // Bigger than usual, people are small there
          zoom = Math.min(
            MAX_BUBBLE_ZOOM,
            Math.max(highest - upper.position.y - bottom, 0.1) / (size.y + BUBBLE_TIP.height),
            (right - left) / size.x
          );
          const half = (size.x * zoom) / 2;
          let x = THREE.MathUtils.clamp(0, left + half, right - half);
          if (beside !== undefined) {
            const next = half + 0.32;
            x = next + half < right ? next : -next;
          }
          // To the side of who looks at them, whichever way they're turned
          const yaw = group.rotation.y;
          sprite.position.x = x * Math.cos(yaw);
          sprite.position.z = x * Math.sin(yaw);
          tip.position.z = 0;
        } else sprite.position.x = 0;
        sprite.scale.set(size.x * zoom, size.y * zoom, 1);
        tip.scale.set(BUBBLE_TIP.width * zoom, BUBBLE_TIP.height * zoom, 1);
        tip.position.y = bottom;
        tip.visible = audience?.room.beside === undefined;
        // They overlap a little, for no line between them
        sprite.position.y = bottom + BUBBLE_TIP.height * zoom * 0.95;
        bubble.secondsLeft -= seconds;
        tip.material.opacity = sprite.material.opacity = Math.min(
          1,
          Math.max(0, bubble.secondsLeft * 2)
        );
        if (bubble.secondsLeft <= 0) {
          removeBubble();
        }
      }

      moveFace(isAsleep);
      if (isAsleep !== (snore !== null)) {
        if (snore) removeSprite(snore);
        snore = isAsleep ? buildSnore() : null;
        if (snore) above.add(snore);
      }
      if (snore) {
        // Rises and fades, over and over
        const rising = isStill ? 0.4 : (performance.now() / 3500 + sleepPhase) % 1;
        snore.visible = !bubble && !emote;
        snore.position.set(0.12, top + 0.1 + rising * 0.22, 0);
        snore.scale.setScalar(0.26 + rising * 0.14);
        snore.material.opacity = Math.sin(rising * Math.PI);
      }
      if (speaker) {
        const size = audience ? 0.38 : 0.3;
        speaker.position.set(0, top + size * 0.6, 0);
        speaker.scale.setScalar(size * (1 + 0.08 * Math.sin(performance.now() / 90)));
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

type Habit = {
  type: 'watch' | 'nod' | 'stretch';
  // Of the head
  yaw: number;
  tilt: number;
  seconds: number;
};

/** Mostly they look at the TV, now and then to a side. Sometimes they stretch, or nod to its music */
function nextHabit(last: Habit, isTvOn: boolean): Habit {
  const random = THREE.MathUtils.randFloat;
  const straight = { yaw: 0, tilt: 0 };
  const dice = Math.random();
  if (last.type === 'watch' && dice < 0.03) return { type: 'stretch', ...straight, seconds: 2.6 };
  if (isTvOn && dice > 0.88) return { type: 'nod', ...straight, seconds: random(5, 11) };
  const isAside = Math.random() < (last.yaw !== 0 ? 0.25 : 0.7);
  return {
    type: 'watch',
    yaw: isAside ? random(0.35, 1) * (Math.random() < 0.5 ? -1 : 1) : 0,
    tilt: Math.random() < 0.4 ? random(-0.14, 0.14) : 0,
    seconds: isAside ? random(0.8, 2.5) : random(2, 7)
  };
}

/** Two by two, like the emojis around their door */
function buildPins(emojis: string[], z: number): THREE.Group {
  const pins = new THREE.Group();
  emojis.forEach((emoji, i) => {
    const pin = buildVoxelEmoji(emoji, { height: 0.17, voxels: 16, isStone: false });
    if (!pin) return;
    // From the left of who looks at them
    const side = i % 2 === 0 ? 1 : -1;
    const row = Math.floor(i / 2);
    pin.position.set(side * 0.105, 1.18 - row * 0.21, z);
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

const PLATE = { width: 512, height: 96, metersPerPixel: 1.12 / 512 };
const PICTURE_PIXELS = 68;

/** The name plate, with room on its left for their picture. `pictureAt` is its middle, in pixels */
function drawName(username: string, hasPicture: boolean) {
  const { canvas, context } = newCanvas(PLATE.width, PLATE.height);
  const room = hasPicture ? PICTURE_PIXELS + 4 : 0;
  const most = 460 - room;
  context.font = '600 52px system-ui, sans-serif';
  const width = Math.min(context.measureText(username).width, most);
  const left = (PLATE.width - width - room) / 2;
  context.fillStyle = 'rgba(0, 0, 0, 0.6)';
  context.beginPath();
  context.roundRect(left - 24, 8, width + room + 48, 80, 24);
  context.fill();
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(username, left + room + width / 2, 50, most);
  return { texture: canvasTexture(canvas), pictureAt: left - 18 + PICTURE_PIXELS / 2 };
}

/** Always facing the camera */
function buildName(username: string): THREE.Sprite {
  const { texture } = drawName(username, false);
  const name = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  name.scale.set(PLATE.width * PLATE.metersPerPixel, PLATE.height * PLATE.metersPerPixel, 1);
  name.position.y = NAME_HEIGHT;
  setLayer(name, DETAILS_LAYER);
  return name;
}

/** On the name plate, for who has a face of their own: round, `at` pixels from its left */
function buildPicture(avatar: THREE.Texture, at: number): THREE.Sprite {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(64, 64, 62, 0, 2 * Math.PI);
  context.fill();
  const picture = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: avatar, alphaMap: canvasTexture(canvas), depthWrite: false })
  );
  // As a part of the plate, which is what it's compared to
  picture.scale.set(PICTURE_PIXELS / PLATE.width, PICTURE_PIXELS / PLATE.height, 1);
  // Sideways as we see it, wherever we look from
  picture.center.x = 0.5 - (at - PLATE.width / 2) / PICTURE_PIXELS;
  setLayer(picture, DETAILS_LAYER);
  return picture;
}

/** What they said, above their name */
export function buildBubble(
  text: string,
  { paper, ink } = { paper: '#ffffff', ink: '#1f1720' }
): THREE.Sprite {
  const font = 'system-ui, sans-serif';
  const width = 720;
  const padding = 28;
  const measuring = newCanvas(1, 1).context;
  const isBig = isOnlyEmojis(text);
  // Of an emoji, compared to the text around it
  const zoom = 1.2;
  const measure = (line: string, fontSize: number) =>
    splitEmojis(line)
      .map((part) =>
        typeof part === 'string' ? measuring.measureText(part).width : fontSize * zoom
      )
      .reduce((sum, width) => sum + width, 0);
  const { lines, fontSize } = fitText(measuring, text, {
    font,
    maxWidth: width - 2 * padding,
    maxHeight: 420,
    fontSizes: [isBig ? 112 : 44, 32],
    measure
  });
  const textWidth = Math.max(...lines.map((line) => measure(line, fontSize)));
  const boxWidth = Math.min(textWidth + 2 * padding, width);
  const boxHeight = lines.length * fontSize * LINE_HEIGHT + 2 * padding;

  const { canvas, context } = newCanvas(Math.ceil(boxWidth), Math.ceil(boxHeight));
  context.fillStyle = paper;
  context.beginPath();
  context.roundRect(0, 0, boxWidth, boxHeight, 28);
  context.fill();
  context.fillStyle = ink;
  context.font = `${fontSize}px ${font}`;
  context.textBaseline = 'top';
  const map = canvasTexture(canvas);
  lines.forEach((line, i) => {
    const y = padding + i * fontSize * LINE_HEIGHT;
    let x = padding;
    for (const part of splitEmojis(line)) {
      if (typeof part === 'string') {
        context.fillText(part, x, y + 4);
        x += measuring.measureText(part).width;
        continue;
      }
      const [left, size] = [x, fontSize * zoom];
      x += size;
      void loadEmoji(part.id).then((image) => {
        if (!image) return;
        // They aren't all square
        const scale = (size * 0.94) / Math.max(image.width, image.height);
        const [w, h] = [image.width * scale, image.height * scale];
        const middle = y + (fontSize * LINE_HEIGHT) / 2;
        context.drawImage(image, left + (size - w) / 2, middle - h / 2, w, h);
        map.needsUpdate = true;
      });
    }
  });

  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  const metersPerPixel = 1.7 / width;
  bubble.scale.set(canvas.width * metersPerPixel, canvas.height * metersPerPixel, 1);
  // Grows upwards
  bubble.center.set(0.5, 0);
  return bubble;
}

/** The emoji is too dark to be seen in here */
function buildSnore(): THREE.Sprite {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = '#ffffff';
  context.textBaseline = 'alphabetic';
  for (const [size, x, y] of [
    [34, 12, 118],
    [48, 36, 88],
    [66, 68, 52]
  ]) {
    context.font = `800 ${size}px system-ui, sans-serif`;
    context.fillText('z', x, y);
  }
  return new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
}

/** Sound waves on a green dot */
function buildSpeakingSign(): THREE.Sprite {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = '#16a34a';
  context.beginPath();
  context.arc(64, 64, 62, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = '#ffffff';
  [28, 56, 72, 44, 24].forEach((height, i) => {
    context.beginPath();
    context.roundRect(24 + i * 17, 64 - height / 2, 11, height, 5);
    context.fill();
  });
  return new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
}

function buildBubbleTip(): THREE.Sprite {
  const { canvas, context } = newCanvas(40, 24);
  context.fillStyle = '#ffffff';
  context.moveTo(0, 0);
  context.lineTo(40, 0);
  context.lineTo(20, 24);
  context.fill();
  const tip = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false })
  );
  tip.center.set(0.5, 0);
  return tip;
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
