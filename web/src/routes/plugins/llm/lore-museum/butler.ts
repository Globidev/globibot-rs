/** Sir Globington Globsworth, with champagne for everyone */
import * as THREE from 'three';
import { createCharacter } from './character';
import { box, canvasTexture, mergeBoxes, newCanvas } from './furniture';
import { cylinder } from './living-room';
import { mesh } from './accessories';

/** On the terrace, next to the way out of the house */
const SPOT = { x: 4, z: 17.4 };
// How close someone has to be for him to turn to them
const NOTICE_DISTANCE = 6;

export function createButler() {
  const character = createCharacter('0', 'Sir Globington', buildFace());
  const { head, body, leftArm, rightArm } = character.parts;
  head.add(mergeBoxes(buildHair()));
  body.add(mergeBoxes(buildTails()));
  const tray = mergeBoxes(buildTray());
  // At the end of the arm, which he holds in front of him
  tray.position.set(0, -0.6, -0.13);
  tray.rotation.x = -Math.PI / 2;
  leftArm.add(tray);
  for (const arm of [leftArm, rightArm]) {
    arm.add(
      mergeBoxes([
        box([0.15, 0.48, 0.18], [0, -0.22, 0], COAT),
        box([0.145, 0.15, 0.175], [0, -0.515, 0], 0xffffff)
      ])
    );
  }
  let said = '';

  return {
    group: character.group,
    /** `line` is what he has to say now, `people` are the ones in the house, us included */
    update(seconds: number, people: { x: number; z: number }[], line: string) {
      const { group } = character;
      group.position.set(SPOT.x, 0, SPOT.z);
      const [closest] = people
        .map(({ x, z }) => ({ x, z, distance: Math.hypot(x - SPOT.x, z - SPOT.z) }))
        .toSorted((a, b) => a.distance - b.distance);
      const wanted =
        closest && closest.distance < NOTICE_DISTANCE
          ? Math.atan2(SPOT.x - closest.x, SPOT.z - closest.z)
          : // Towards the door
            0.5;
      const turn = wanted - group.rotation.y;
      group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-4 * seconds));
      if (line !== said) character.say(line);
      said = line;
      character.update(seconds, {
        speed: 0,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: false,
        point: null
      });
      leftArm.rotation.x = Math.PI / 2;
    }
  };
}

const COAT = 0x15161b;
const SKIN = '#e8b894';

function buildFace(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = SKIN;
  context.fillRect(0, 0, 128, 128);
  const rect = (color: string, ...at: [number, number, number, number]) => {
    context.fillStyle = color;
    context.fillRect(...at);
  };
  // Grey hair on the sides, one raised eyebrow
  rect('#b9bcc4', 0, 0, 128, 14);
  rect('#b9bcc4', 0, 0, 12, 62);
  rect('#b9bcc4', 116, 0, 12, 62);
  rect('#8b8f99', 26, 40, 26, 6);
  rect('#8b8f99', 76, 32, 26, 6);
  for (const x of [32, 82]) {
    rect('#ffffff', x, 50, 16, 12);
    rect('#1f2937', x + 5, 52, 7, 10);
  }
  rect('#d79f79', 58, 58, 12, 20);
  // A moustache that has seen things
  rect('#9ca0aa', 34, 82, 60, 9);
  rect('#9ca0aa', 28, 88, 12, 8);
  rect('#9ca0aa', 88, 88, 12, 8);
  rect('#8a4b3a', 54, 98, 20, 4);
  // His monocle
  context.strokeStyle = '#d4a53a';
  context.lineWidth = 4;
  context.beginPath();
  context.arc(90, 56, 15, 0, 2 * Math.PI);
  context.stroke();
  rect('#d4a53a', 104, 62, 3, 40);
  return canvasTexture(canvas);
}

function buildHair(): THREE.Object3D[] {
  const GREY = 0xb9bcc4;
  return [
    box([0.47, 0.05, 0.46], [0, 0.235, 0.01], GREY),
    box([0.47, 0.3, 0.05], [0, 0.1, 0.23], GREY),
    ...[-0.23, 0.23].map((x) => box([0.03, 0.2, 0.3], [x, 0.12, 0.08], GREY))
  ];
}

/** Over whatever `createCharacter` dressed him in */
function buildTails(): THREE.Object3D[] {
  return [
    box([0.47, 0.66, 0.27], [0, 1.04, 0], COAT),
    box([0.2, 0.5, 0.02], [0, 1.1, -0.14], 0xf5f5f0),
    box([0.22, 0.2, 0.02], [0, 0.86, -0.142], 0xc9b26a),
    ...[-1, 1].map((side) => {
      const bow = mesh(new THREE.ConeGeometry(0.045, 0.09, 4), 0xffffff, [
        side * 0.045,
        1.32,
        -0.155
      ]);
      bow.rotation.z = (side * Math.PI) / 2;
      return bow;
    }),
    // The tails
    ...[-0.12, 0.12].map((x) => box([0.18, 0.42, 0.04], [x, 0.56, 0.13], COAT))
  ];
}

function buildTray(): THREE.Object3D[] {
  const glasses = [
    [-0.13, 0.05],
    [0.02, -0.12],
    [0.13, 0.07],
    [-0.02, 0.13]
  ].flatMap(([x, z]) => [
    cylinder(0.035, 0.035, 0.008, [x, 0.02, z], 0xdfe7ee),
    cylinder(0.006, 0.006, 0.08, [x, 0.06, z], 0xdfe7ee),
    cylinder(0.028, 0.018, 0.12, [x, 0.16, z], 0xf2c14e)
  ]);
  return [cylinder(0.25, 0.23, 0.02, [0, 0, 0], 0xd5d9e0), ...glasses];
}
