// The house on the day of the Slop-Off, as if an AI had been asked for it: a trophy held up by too
// many hands, spaghetti and cables on the ceiling, a wizard, and em dashes falling on the terrace.
// It's instead of the Christmas decor, at the same places
// ponytail: only for one day, delete it afterwards, see `slop-off.ts`
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh } from './accessories';
import { at, createFalling, garlands, hangingSpots, instances, pick, range } from './christmas';
import { box, canvasTexture, DETAILS_LAYER, mergeBoxes, newCanvas, setLayer } from './furniture';
import { DIVIDER, HOUSE, HOUSE_HEIGHT, SNOWMAN, TREE, TROUGH_SPOT } from './house';
import { buildStarred } from './gallery';
import { fitIn, GALLERY, GALLERY_SPOTS, type StarboardPost } from './starboard';
import { buildNeon, cylinder, glow, place, PLANT_SPOTS, type Moving } from './living-room';
import { buildTrough, TROUGH } from './slop-props';

const GOLD = 0xf2b632;
const SLIME = 0xd946ef;
const VIOLET = 0x5b21b6;
const SKINS = [0xe8b48c, 0xc98a5e, 0xf2cdb0, 0x8d5a3a, 0xd9a07a];
const CRYSTALS = [0x7c5cff, 0xff5cc8, 0x35d0ff, 0xffa04d, 0x4dffb0];

/** From its elbow, up. Its fingers bend towards +z */
function armGeometry(fingers: number, length: number): THREE.BufferGeometry {
  const up = at(0, 1, 0);
  const bone = (from: THREE.Vector3, to: THREE.Vector3, radius: number) =>
    new THREE.CapsuleGeometry(radius, from.distanceTo(to), 3, 8)
      .applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize())
      )
      .translate(...from.clone().lerp(to, 0.5).toArray());
  const palm = new THREE.SphereGeometry(0.1, 12, 9).scale(0.85 + fingers * 0.05, 1.1, 0.5);
  return mergeGeometries([
    new THREE.CylinderGeometry(0.05, 0.085, length, 12).translate(0, length / 2, 0),
    palm.translate(0, length + 0.07, 0),
    ...range(fingers, (i) => {
      const side = (i / (fingers - 1)) * 2 - 1;
      const angle = side * 0.75;
      const reach = 0.12 + 0.05 * pick(fingers * 9 + i);
      const start = at(side * (0.05 + fingers * 0.005), length + 0.13, 0);
      const middle = start.clone().add(at(Math.sin(angle) * reach, Math.cos(angle) * reach, 0.03));
      const end = middle.clone().add(at(Math.sin(angle) * 0.06, Math.cos(angle) * 0.07, 0.07));
      return [bone(start, middle, 0.021), bone(middle, end, 0.019)];
    }).flat(),
    // A thumb on each side, to be sure
    ...[-1, 1].map((side) =>
      bone(at(side * 0.07, length + 0.02, 0.02), at(side * 0.2, length + 0.1, 0.06), 0.025)
    )
  ]);
}

/** Text on what's often the background of websites that nobody designed */
function buildCard(lines: string[], width: number, height: number): THREE.Mesh {
  const { canvas, context } = newCanvas(1024, Math.round((1024 * height) / width));
  const gradient = context.createLinearGradient(0, 0, 1024, canvas.height);
  gradient.addColorStop(0, '#6366f1');
  gradient.addColorStop(0.55, '#a855f7');
  gradient.addColorStop(1, '#ec4899');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1024, canvas.height);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  const row = canvas.height / (lines.length + 0.6);
  lines.forEach((line, i) => {
    context.font = `${i === 0 ? 800 : 500} ${row * (i === 0 ? 0.72 : 0.5)}px system-ui, sans-serif`;
    context.fillText(line, 512, row * (i + 0.8), 940);
  });
  return glow(new THREE.PlaneGeometry(width, height), { map: canvasTexture(canvas) });
}

const SIGNS = [
  {
    x: -13,
    z: 9.3,
    front: ['🚀 Blazingly fast', 'Seamlessly elevate your sofa'],
    back: ['⏳ Compiling…', '2 h 14 min. Nobody touch anything']
  },
  {
    x: 13.4,
    z: 8.6,
    front: ['✨ Dinner, reimagined', "It's not just doner — it's a journey"],
    back: ['🎫 SLOP-1: Make it fun', "Status: won't do"]
  },
  {
    x: -14.5,
    z: -3.4,
    front: ['🧠 No mistakes', 'All 0 tests pass'],
    back: ['🪫 Limit reached', 'Resets right after the jam']
  },
  {
    x: 30,
    z: 7,
    front: ['🎨 Unleash your creativity', 'Lorem ipsum dolor sit amet'],
    back: ['🧹 Freed 500 GB', 'The folder was called Steam']
  },
  {
    x: 30,
    z: -6.4,
    front: ['🍳 Delve into the kitchen', 'Glue keeps the cheese on'],
    back: ['🎲 Kill 5 mobs, get 10 XP', 'A story by a language model']
  }
];

/** Hung from the ceiling, with something else to read on its back */
const buildSign = ({ x, z, front, back }: (typeof SIGNS)[number]): THREE.Object3D =>
  place({ x, y: 3.75, z, rotationY: 0 }, [
    ...[front, back].map((lines, i) =>
      place({ x: 0, y: 0, z: 0, rotationY: i * Math.PI }, [
        buildCard(lines, 3.2, 0.95).translateZ(0.03) as THREE.Mesh
      ])
    ),
    mergeBoxes([
      box([3.3, 1.05, 0.05], [0, 0, 0], 0xf5f3ff),
      ...[-1.4, 1.4].map((side) =>
        cylinder(0.012, 0.012, HOUSE_HEIGHT - 4.25, [side, (HOUSE_HEIGHT - 3.25) / 2, 0], 0x8a8f99)
      )
    ])
  ]);

const slimeMaterial = () =>
  new THREE.MeshStandardMaterial({ color: SLIME, emissive: 0x7a1fa0, roughness: 0.08 });

/** Flat on the floor, above its shadows */
function puddle(x: number, z: number, size: number): THREE.BufferGeometry {
  const points = range(28, (i) => {
    const angle = (i / 28) * 2 * Math.PI;
    const reach = size * (1 + 0.16 * Math.sin(angle * 3 + x) + 0.1 * Math.sin(angle * 5 + z));
    return new THREE.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach);
  });
  const shape = new THREE.Shape().setFromPoints(
    new THREE.SplineCurve([...points, points[0]]).getPoints(90)
  );
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(x, 0.075, z);
}

const CUP = { bottom: 1.5, top: 2.75, radius: 0.72 };

/** With its eye towards +z, which looks at whoever is the closest */
function buildController() {
  const WHITE = 0xe9ecf5;
  const lobe = (side: number) => {
    const part = mesh(new THREE.CapsuleGeometry(0.15, 0.24, 6, 14), WHITE, [side * 0.33, -0.1, 0]);
    part.rotation.z = side * 0.45;
    return part;
  };
  const button = (x: number, y: number, color: number, size = 0.032) =>
    mesh(new THREE.SphereGeometry(size, 10, 8), color, [x, y, 0.13]);
  const solid = mergeBoxes([
    mesh(new THREE.CapsuleGeometry(0.17, 0.42, 6, 16).rotateZ(Math.PI / 2), WHITE, [0, 0.05, 0]),
    // It has always had three handles
    ...[-1, 0, 1].map(lobe),
    ...[-0.2, 0.2, 0.34].map((x) => cylinder(0.05, 0.05, 0.1, [x, -0.06, 0.15], 0x23232b)),
    box([0.13, 0.04, 0.04], [-0.3, 0.09, 0.15], 0x23232b),
    box([0.04, 0.13, 0.04], [-0.3, 0.09, 0.15], 0x23232b),
    ...range(8, (i) => {
      const angle = (i / 8) * 2 * Math.PI;
      return button(
        0.3 + 0.085 * Math.cos(angle),
        0.11 + 0.085 * Math.sin(angle),
        CRYSTALS[i % CRYSTALS.length]
      );
    })
  ]);
  const eye = mergeBoxes([
    mesh(new THREE.SphereGeometry(0.13, 20, 16), 0xffffff, [0, 0, 0]),
    mesh(new THREE.SphereGeometry(0.075, 16, 12).scale(1, 1, 0.5), 0x2f7de1, [0, 0, 0.1]),
    mesh(new THREE.SphereGeometry(0.036, 12, 10).scale(1, 1, 0.5), 0x0b0b12, [0, 0, 0.133])
  ]);
  eye.position.set(0, 0.06, 0.1);
  return place({ x: 0, y: 3.72, z: 0, rotationY: 0 }, [solid, eye]);
}

/** Where the tree is at Christmas */
function createTrophy(): Moving {
  const gold = new THREE.MeshStandardMaterial({
    color: GOLD,
    emissive: 0x6b4308,
    roughness: 0.22,
    metalness: 0.25
  });
  const { bottom, top, radius } = CUP;
  const profile = [
    [0.5, 0.62],
    [0.46, 0.74],
    [0.16, 0.92],
    [0.11, 1.1],
    [0.2, 1.2],
    [0.11, 1.3],
    [0.2, bottom],
    [0.5, 1.72],
    [radius - 0.05, 2.1],
    [radius, top],
    [radius + 0.06, top + 0.03],
    [radius - 0.03, top + 0.05]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(
    mergeGeometries([
      new THREE.LatheGeometry(profile, 40),
      // Seven handles, for the grip
      ...range(7, (i) =>
        new THREE.TorusGeometry(0.2 + 0.09 * pick(i + 3), 0.035, 8, 22)
          .rotateZ(pick(i) * 0.8)
          .translate(radius + 0.12, 2.25 + (pick(i + 9) - 0.5) * 0.5, 0)
          .rotateY((i / 7) * 2 * Math.PI + 0.5)
      )
    ]),
    gold
  );
  const plate = buildCard(['1th PLCAE', 'WINNNER of all tiem'], 1, 0.36);
  plate.position.set(0, 0.33, 0.553);
  const plinth = mergeBoxes([
    box([1.3, 0.12, 1.3], [0, 0.06, 0], 0x2a1a4a),
    box([1.1, 0.5, 1.1], [0, 0.35, 0], 0x3b2368)
  ]);

  const slime = slimeMaterial();
  const blob = new THREE.Mesh(
    mergeGeometries([
      new THREE.SphereGeometry(radius, 30, 16).scale(1, 0.42, 1),
      new THREE.SphereGeometry(0.4, 20, 14).translate(0.2, 0.2, 0.1),
      new THREE.SphereGeometry(0.27, 18, 12).translate(-0.3, 0.22, -0.15)
    ]),
    slime
  );
  blob.position.y = top + 0.06;
  const drips = range(13, (i) => {
    const angle = (i / 13) * 2 * Math.PI + pick(i) * 0.3;
    const length = 0.25 + 0.75 * pick(i + 20);
    // From its top, for it to stretch down
    const drip = new THREE.Mesh(
      mergeGeometries([
        new THREE.CapsuleGeometry(0.055, length, 4, 10).translate(0, -length / 2, 0),
        new THREE.SphereGeometry(0.085, 12, 10).translate(0, -length, 0)
      ]),
      slime
    );
    drip.position.set(
      Math.cos(angle) * (radius + 0.03),
      top + 0.05,
      Math.sin(angle) * (radius + 0.03)
    );
    return drip;
  });

  // All around, from the floor to the cup
  const arms = range(10, (i) => {
    // Not in front of the plate
    const angle = 0.75 + (i / 9) * (2 * Math.PI - 1.5);
    const arm = new THREE.Mesh(
      armGeometry(4 + Math.floor(pick(i + 40) * 6), 1 + 0.7 * pick(i + 60)),
      new THREE.MeshStandardMaterial({ color: SKINS[i % SKINS.length], roughness: 0.75 })
    );
    const holder = place(
      { x: Math.sin(angle) * 1.02, y: -0.05, z: Math.cos(angle) * 1.02, rotationY: angle },
      [arm]
    );
    // Its fingers towards the cup
    arm.rotation.y = Math.PI;
    return { holder, arm };
  });

  const controller = buildController();
  const group = place({ ...TREE, y: 0, rotationY: 0 }, [
    plinth,
    plate,
    cup,
    blob,
    ...drips,
    ...arms.map(({ holder }) => holder),
    controller
  ]);
  group.traverse((part) => (part.raycast = () => {}));
  return {
    group,
    update(seconds, people) {
      blob.scale.set(
        1 + 0.03 * Math.sin(seconds * 1.7),
        1 + 0.12 * Math.sin(seconds * 1.7 + 2),
        1 + 0.03 * Math.cos(seconds * 1.3)
      );
      drips.forEach(
        (drip, i) => (drip.scale.y = 1 + 0.25 * Math.sin(seconds * (0.5 + pick(i)) + i * 2))
      );
      arms.forEach(({ holder, arm }, i) => {
        holder.rotation.x = -0.16 + 0.07 * Math.sin(seconds * (0.8 + pick(i)) + i);
        arm.position.y = 0.06 * Math.sin(seconds * 1.4 + i * 1.9);
      });
      controller.position.y = 3.72 + 0.09 * Math.sin(seconds * 1.1);
      const from = ({ x, z }: { x: number; z: number }) => Math.hypot(x - TREE.x, z - TREE.z);
      const closest = people.toSorted((a, b) => from(a) - from(b))[0];
      if (closest) controller.lookAt(closest.x, 1.6, closest.z);
    }
  };
}

/** For the butler and the wizard, on a head like the Santa hat */
export const buildWizardHat = (): THREE.Object3D[] => {
  const tip = mesh(new THREE.ConeGeometry(0.12, 0.3, 14), VIOLET, [0.12, 0.55, 0]);
  tip.rotation.z = -1.2;
  return [
    cylinder(0.46, 0.48, 0.03, [0, 0.24, 0], VIOLET),
    cylinder(0.12, 0.27, 0.3, [0, 0.4, 0], VIOLET),
    cylinder(0.265, 0.28, 0.07, [0, 0.29, 0], GOLD),
    tip,
    box([0.1, 0.1, 0.03], [0, 0.3, -0.28], 0x35d0ff)
  ];
};

/** At the end of an arm of a character, which hangs down */
export const buildLargeGlove = (): THREE.Object3D[] => {
  const glove = mesh(armGeometry(9, 0.12), 0xffffff, [0, -0.5, 0]);
  glove.rotation.x = Math.PI;
  return [glove];
};

/** Where the snowman is at Christmas. Looks towards +z */
function buildWizard(): THREE.Object3D[] {
  const arm = (fingers: number, [x, y, z]: [number, number, number], turn: number, lean: number) =>
    place({ x, y, z, rotationY: 0 }, [
      ...[
        mesh(armGeometry(fingers, 0.52), SKINS[2], [0, 0, 0]),
        cylinder(0.12, 0.075, 0.36, [0, 0.16, 0], VIOLET)
      ].map((part) => {
        const holder = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [part]);
        holder.rotation.set(lean, 0, turn);
        return holder;
      })
    ]);
  const cable = (phase: number, color: number) =>
    mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          range(40, (i) => {
            const angle = i * 0.55 + phase;
            return at(0.045 * Math.cos(angle), 0.1 + i * 0.052, 0.045 * Math.sin(angle));
          })
        ),
        120,
        0.014,
        6
      ),
      color,
      [0, 0, 0]
    );
  const staff = place({ x: -0.6, y: 0, z: 0.3, rotationY: 0 }, [
    cylinder(0.025, 0.03, 2.2, [0, 1.1, 0], 0x5a3a24),
    cable(0, 0x35d0ff),
    cable(Math.PI, 0xe9ecf5),
    // The plug, the wrong way round of course
    box([0.2, 0.26, 0.11], [0, 2.3, 0], 0xe9ecf5),
    box([0.15, 0.16, 0.07], [0, 2.5, 0], 0xb8c0d0),
    ...[-0.035, 0.035].map((x) => box([0.03, 0.03, 0.08], [x, 2.53, 0], 0x23232b))
  ]);
  return [
    cylinder(0.2, 0.46, 1.35, [0, 0.68, 0], VIOLET),
    cylinder(0.47, 0.48, 0.08, [0, 0.05, 0], GOLD),
    box([0.1, 1.2, 0.04], [0, 0.65, 0.34], GOLD),
    mesh(new THREE.SphereGeometry(0.21, 20, 16), SKINS[2], [0, 1.52, 0]),
    mesh(new THREE.ConeGeometry(0.19, 0.75, 14).rotateX(Math.PI), 0xf1f5f9, [0, 1.14, 0.14]),
    place({ x: 0, y: 1.42, z: 0, rotationY: Math.PI }, buildWizardHat()),
    arm(6, [-0.24, 1.2, 0.05], 0.95, 0.5),
    arm(7, [0.24, 1.2, 0.05], -0.9, 0.3),
    // Someone has to hold the third one
    arm(8, [0.24, 0.95, 0.12], -1.35, 0.5),
    staff
  ];
}

/** Garlands of what was meant to be tinsel, with the lights that all computers of gamers have */
function buildNoodles() {
  const curves = garlands();
  const strands = curves.flatMap((curve, i) =>
    [0, 1, 2].map((k) => {
      const count = Math.max(6, Math.round(curve.getLength() * 3));
      const wave = (n: number) => Math.sin(n * 1.9 + k * 2.1 + i) * (0.05 + 0.09 * pick(i + k));
      const points = curve
        .getSpacedPoints(count)
        .map((point, n) =>
          n === 0 || n === count ? point : point.add(at(0, wave(n), wave(n + 1.4) * 1.2))
        );
      const isCable = k === 2;
      return mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(points),
          count * 3,
          isCable ? 0.02 : 0.032,
          5
        ),
        isCable ? [0x7c5cff, 0x35d0ff, 0xe9ecf5][i % 3] : [0xf0c869, 0xe6b450][k],
        [0, 0, 0]
      );
    })
  );
  const spots = curves.flatMap((curve) =>
    curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / 0.6))).slice(1)
  );
  const meatballs = spots
    .filter((_, i) => i % 7 === 3)
    .map(({ x, y, z }, i) =>
      mesh(new THREE.SphereGeometry(0.11 + 0.05 * pick(i), 9, 7), 0x7a3b20, [x, y + 0.05, z])
    );
  return {
    solid: mergeBoxes([...strands, ...meatballs]),
    bulbs: spots.map((s) => s.add(at(0, -0.1, 0)))
  };
}

/** What AI is known for, sold as an icon */
function sparkleGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.36);
  for (const [x, y] of [
    [0.36, 0],
    [0, -0.36],
    [-0.36, 0],
    [0, 0.36]
  ])
    shape.quadraticCurveTo(0, 0, x, y);
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: false,
    curveSegments: 8
  }).translate(0, 0, -0.025);
}

function gearGeometry(): THREE.BufferGeometry {
  const teeth = 9;
  const shape = new THREE.Shape(
    range(teeth * 4, (i) => {
      const angle = ((i + 0.5) / (teeth * 4)) * 2 * Math.PI;
      const reach = i % 4 < 2 ? 0.3 : 0.23;
      return new THREE.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach);
    })
  );
  shape.holes.push(new THREE.Path().absarc(0, 0, 0.1, 0, 2 * Math.PI, true));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }).translate(
    0,
    0,
    -0.03
  );
}

/** Around its lamps and its sign */
const KITCHEN_SPOTS = [
  [26.2, -12],
  [27.4, -8.2],
  [34, -5.6],
  [35, -9],
  [26.3, -4.4],
  [30.4, -13],
  [34.6, -3.4],
  [28.4, -13.6]
].map(([x, z], i) => at(x, 3.7 + 0.6 * pick(i + 70), z));

/** Below the ceiling: crystals, sparkles, gears that move nothing, and hands */
function createHanging(): Moving {
  const isFree = ({ x, z }: THREE.Vector3) =>
    // Not in front of the board, the name of the winner, nor the neon of the pictures
    (x < DIVIDER.x || x > -3.6 || z > -4.5) &&
    Math.hypot(x - TREE.x, z - TREE.z) > 2.6 &&
    !(Math.abs(x - GALLERY.x) < 4 && z < -9);
  const spots = [...hangingSpots().filter(isFree), ...KITCHEN_SPOTS];
  const every = (rest: number) => spots.filter((_, i) => i % 4 === rest);
  const shiny = (emissive: number) => new THREE.MeshStandardMaterial({ emissive, roughness: 0.15 });
  const kinds = [
    {
      geometry: new THREE.OctahedronGeometry(0.2).scale(0.75, 1.6, 0.75),
      material: shiny(0x30205a),
      colors: CRYSTALS,
      of: every(0)
    },
    {
      geometry: sparkleGeometry(),
      material: new THREE.MeshBasicMaterial(),
      colors: [0xc4a5ff, 0xffb3ec],
      of: every(1)
    },
    {
      geometry: gearGeometry(),
      material: shiny(0x3a2606),
      colors: [0xc8963a, 0x9aa3b5],
      of: every(2)
    }
  ].map(({ geometry, material, colors, of }) => ({
    of,
    mesh: instances(
      geometry,
      material,
      of.map((at, i) => ({ at, color: colors[i % colors.length] }))
    )
  }));
  // From the ceiling down, their fingers open
  const hands = every(3).map((spot) => spot.clone().setY(HOUSE_HEIGHT));
  const reaching = [6, 8].map((fingers, k) => {
    const of = hands.filter((_, i) => i % 2 === k);
    return {
      of,
      mesh: instances(
        armGeometry(fingers, 0.75 + k * 0.35),
        new THREE.MeshStandardMaterial({ roughness: 0.75 }),
        of.map((at, i) => ({ at, color: SKINS[(i * 2 + k) % SKINS.length] }))
      )
    };
  });
  const threads = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(
      kinds.flatMap(({ of }) => of.flatMap((spot) => [spot, spot.clone().setY(HOUSE_HEIGHT)]))
    ),
    new THREE.LineBasicMaterial({ color: 0x8a8f99 })
  );
  threads.raycast = () => {};
  const thing = new THREE.Object3D();
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
      ...[...kinds, ...reaching].map(({ mesh }) => mesh),
      threads
    ]),
    update(seconds) {
      for (const [k, { mesh, of }] of [...kinds, ...reaching].entries()) {
        of.forEach((spot, i) => {
          thing.position.copy(spot);
          const speed = (0.3 + 0.5 * pick(i + 50)) * (i % 2 ? 1 : -1);
          const turn = pick(i) * 6 + seconds * speed;
          if (k < kinds.length) thing.rotation.set(0, turn, 0);
          else
            thing.rotation.set(
              Math.PI + 0.2 * Math.sin(turn * 2),
              pick(i) * 6,
              0.2 * Math.cos(turn * 3)
            );
          thing.updateMatrix();
          mesh.setMatrixAt(i, thing.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}

/** Around the middle of each picture, which looks towards +z */
const HELD_SPOTS = [
  { x: 13.6, z: -4.4 },
  { x: -19.6, z: 3 },
  { x: -9.8, z: 10.6 },
  { x: 9, z: 6.4 },
  { x: -18.4, z: 11.6 },
  { x: 18.4, z: 11.2 },
  // In the kitchen
  { x: 33, z: -11.6 },
  { x: 34, z: 9 }
];

const BACKS = [
  ['This side was', 'not generated'],
  ['Prompt:', 'same, but better'],
  ['404', 'Back not found'],
  ['Upgrade to Pro', 'to see the other side']
];

/** The next ones after those of the wall, each held by a hand from the ceiling */
export function buildHeldPictures(
  slop: StarboardPost[],
  loadTexture: (url: string) => THREE.Texture
): THREE.Group {
  const Y = 3.35;
  const result = new THREE.Group();
  slop.slice(GALLERY_SPOTS.length, GALLERY_SPOTS.length + HELD_SPOTS.length).forEach((post, i) => {
    const { x, z } = HELD_SPOTS[i];
    const picture = buildStarred(post, loadTexture, 2.1, 1.25, 'slop');
    // Nobody hangs straight here
    const size = fitIn(post.image ?? { width: 4, height: 3 }, 2.1, 1.25);
    const back = buildCard(BACKS[i % BACKS.length], size.width + 0.12, size.height + 0.12);
    back.rotation.y = Math.PI;
    back.position.z = -0.005;
    picture.add(back);
    picture.rotation.z = (pick(i + 5) - 0.5) * 0.24;
    // In front of the frame, down to its upper edge
    const arm = mesh(armGeometry(6 + (i % 4), 0.95), SKINS[i % SKINS.length], [0, 0, 0]);
    arm.rotation.set(Math.PI + 0.05, 0, 0);
    arm.position.set(0.3 * (i % 2 ? 1 : -1), HOUSE_HEIGHT - Y, 0.12);
    const hand = mergeBoxes([arm]);
    hand.raycast = () => {};
    result.add(place({ x, y: Y, z, rotationY: 0 }, [picture, hand]));
  });
  return result;
}

const AGENTS = 34;

/** Small robots that fly around the dance floor together, and get nothing done. Or around whoever
 * called them */
function createSwarm() {
  const DARK = 0x23232b;
  const robot = mergeBoxes([
    box([0.13, 0.1, 0.11], [0, 0, 0], 0xe9ecf5),
    box([0.1, 0.05, 0.02], [0, 0.005, 0.055], DARK),
    ...[-0.025, 0.025].map((x) => box([0.018, 0.022, 0.01], [x, 0.008, 0.067], 0x35d0ff)),
    box([0.012, 0.07, 0.012], [0, 0.08, 0], DARK),
    box([0.24, 0.008, 0.028], [0, 0.115, 0], 0xa855f7),
    ...[-0.08, 0.08].map((x) => box([0.025, 0.07, 0.03], [x, -0.02, 0.01], 0xa855f7))
  ]);
  const swarm = new THREE.InstancedMesh(robot.geometry, robot.material, AGENTS);
  swarm.raycast = () => {};
  // It goes around, further than where its first place is
  swarm.frustumCulled = false;
  const thing = new THREE.Object3D();
  const whereAt = (seconds: number, i: number) => {
    // Some are a bit late
    const way = seconds * 0.22 - pick(i) * 0.32;
    const buzz = seconds * (0.9 + pick(i + 100)) + i * 2.4;
    return at(
      9.5 * Math.cos(way) + 0.7 * Math.sin(buzz) + (pick(i + 200) - 0.5) * 1.2,
      2.75 + 0.28 * Math.sin(buzz * 1.3) + (pick(i + 300) - 0.5) * 0.7,
      8.4 + 2 * Math.sin(way) + 0.6 * Math.cos(buzz * 0.8)
    );
  };
  // Each on its own circle, above eyes and heads
  const aroundThem = (seconds: number, i: number) => {
    const way = seconds * (0.9 + 0.7 * pick(i + 400)) * (i % 2 ? 1 : -1) + i * 2.4;
    const reach = 1.3 + 1.1 * pick(i + 500);
    return at(
      them.x + reach * Math.cos(way),
      them.y + 2.2 + 0.7 * (pick(i + 600) - 0.5) + 0.15 * Math.sin(seconds * 3 + i),
      them.z + reach * Math.sin(way)
    );
  };
  let caller: THREE.Vector3 | null = null;
  const them = at(0, 0, 0);
  // 0 is all of them at the dance floor, 1 all of them there
  let pull = 0;
  let last: number | undefined;
  const flyAt = (seconds: number, i: number) => {
    // Some are a bit late here too
    const way = THREE.MathUtils.smoothstep(pull * 1.4 - pick(i + 700) * 0.4, 0, 1);
    return whereAt(seconds, i).lerp(aroundThem(seconds, i), way);
  };
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [swarm]),
    /** Null for nobody */
    follow(place: THREE.Vector3 | null) {
      caller = place;
    },
    update(seconds: number) {
      const passed = Math.min(Math.max(seconds - (last ?? seconds), 0), 0.1);
      last = seconds;
      if (caller) them.lerp(caller, pull === 0 ? 1 : 1 - Math.exp(-passed * 3));
      pull = THREE.MathUtils.clamp(pull + (caller ? passed : -passed) / 2.5, 0, 1);
      for (let i = 0; i < AGENTS; i++) {
        thing.position.copy(flyAt(seconds, i));
        thing.lookAt(flyAt(seconds + 0.3, i));
        thing.updateMatrix();
        swarm.setMatrixAt(i, thing.matrix);
      }
      swarm.instanceMatrix.needsUpdate = true;
    }
  };
}

/** Stuck on the wall around the TV of the cinema, at an angle in degrees. Not over its plaque nor
 * its remote */
const STICKERS = [
  {
    text: '🐝 SWARM IT',
    x: -3.55,
    y: 3.42,
    width: 1.75,
    angle: 13,
    color: '#facc15',
    ink: '#18181b'
  },
  { text: 'ZERG IT', x: -3.65, y: 2.72, width: 1.25, angle: -9, color: '#7c3aed', ink: '#d9f99d' },
  {
    text: '🔥 MEGACOOK',
    x: -3.7,
    y: 1.4,
    width: 1.95,
    angle: -11,
    color: '#dc2626',
    ink: '#fef08a'
  },
  { text: 'FULL SEND', x: -4.35, y: 0.75, width: 1.3, angle: 8, color: '#0b0b12', ink: '#22d3ee' },
  {
    text: '👨‍🍳 COOK MODE: ON',
    x: -1.75,
    y: 0.52,
    width: 2,
    angle: 4,
    color: '#ffffff',
    ink: '#ea580c'
  },
  {
    text: 'JUST ONE MORE PROMPT',
    x: 0.55,
    y: 0.5,
    width: 2.2,
    angle: -3,
    color: '#ec4899',
    ink: '#ffffff'
  },
  {
    text: 'NO PLAN, JUST SHIP',
    x: 2.85,
    y: 0.55,
    width: 2,
    angle: 6,
    color: '#22d3ee',
    ink: '#18181b'
  },
  {
    text: 'TOKENS GO BRRR',
    x: 2.92,
    y: 2.55,
    width: 2.1,
    angle: 90,
    color: '#a3e635',
    ink: '#18181b'
  },
  {
    text: '🧠 ULTRACOOK',
    x: 5.35,
    y: 3.35,
    width: 1.75,
    angle: -13,
    color: '#f97316',
    ink: '#ffffff'
  },
  { text: 'ACCEPT ALL', x: 5.4, y: 2.62, width: 1.45, angle: 10, color: '#16a34a', ink: '#ffffff' },
  {
    text: 'FIX IT. NO MISTAKES.',
    x: 5.3,
    y: 1.92,
    width: 2.05,
    angle: -7,
    color: '#0b0b12',
    ink: '#f87171'
  },
  { text: 'LET IT COOK', x: 5.05, y: 1.22, width: 1.5, angle: 12, color: '#facc15', ink: '#b91c1c' }
];

function buildSticker({ text, x, y, width, angle, color, ink }: (typeof STICKERS)[number]) {
  const HEIGHT = 150;
  const FONT = 'italic 900 88px Impact, "Arial Black", system-ui, sans-serif';
  const measured = newCanvas(1, 1).context;
  measured.font = FONT;
  const length = Math.ceil(measured.measureText(text).width) + 90;
  const { canvas, context } = newCanvas(length, HEIGHT);
  const shape = (inset: number, fill: string) => {
    context.fillStyle = fill;
    context.beginPath();
    context.roundRect(inset, inset, length - 2 * inset, HEIGHT - 2 * inset, 34 - inset);
    context.fill();
  };
  // Cut out with a white edge
  shape(0, '#ffffff');
  shape(11, color);
  context.font = FONT;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = ink;
  context.fillText(text, length / 2, HEIGHT / 2 + 5);
  const sticker = glow(new THREE.PlaneGeometry(width, (width * HEIGHT) / length), {
    map: canvasTexture(canvas),
    alphaTest: 0.5,
    color: 0xe4e4e4
  });
  sticker.position.set(x, y, HOUSE.north + 0.1);
  sticker.rotation.z = (angle * Math.PI) / 180;
  return sticker;
}

export function createSlopDecor() {
  const { solid: noodles, bulbs } = buildNoodles();
  const lights = instances(
    new THREE.SphereGeometry(0.04, 8, 6),
    new THREE.MeshBasicMaterial(),
    bulbs.map((at) => ({ at, color: 0xffffff }))
  );
  const wizard = mergeBoxes([place({ ...SNOWMAN, y: 0, rotationY: SNOWMAN.yaw }, buildWizard())]);
  // Four, evenly
  const eyes = glow(
    mergeGeometries(
      [-0.12, -0.04, 0.04, 0.12].map((x) =>
        new THREE.SphereGeometry(0.026, 8, 6).translate(x, 1.55, 0.185)
      )
    ),
    { color: 0x7ddcff }
  );
  const puddles = new THREE.Mesh(
    mergeGeometries([
      puddle(TREE.x, TREE.z, 1.45),
      puddle(TREE.x - 1.5, TREE.z + 1.3, 0.35),
      puddle(SNOWMAN.x, SNOWMAN.z, 0.75),
      puddle(SNOWMAN.x + 1.1, SNOWMAN.z - 0.7, 0.25)
    ]),
    slimeMaterial()
  );
  puddles.userData.isFloor = true;
  const neon = place({ x: 0, y: 4.35, z: HOUSE.south - 0.2, rotationY: Math.PI }, [
    buildNeon("YOU'RE ABSOLUTELY RIGHT!", 6.4, '#a855f7', '#f6ebff')
  ]);
  const dashes = createFalling({
    count: 700,
    seed: 0,
    color: 0xf3e8ff,
    size: 0.3,
    draw: (context) => context.fillRect(2, 13, 28, 5)
  });
  const sparkles = createFalling({
    count: 260,
    seed: 1000,
    color: 0xe879f9,
    size: 0.26,
    draw(context) {
      context.moveTo(16, 0);
      for (const [x, y] of [
        [32, 16],
        [16, 32],
        [0, 16],
        [16, 0]
      ])
        context.quadraticCurveTo(16, 16, x, y);
      context.fill();
    }
  });
  // Read by who arrives
  const doormat = buildCard(
    ['Allow this house to run?', '❯ 1. Yes', "   2. Yes, and don't ask again"],
    2.9,
    1.35
  );
  doormat.rotation.x = -Math.PI / 2;
  doormat.position.set(0, 0.08, 8.1);
  const trough = mergeBoxes([place(TROUGH_SPOT, buildTrough())]);
  const slop = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 10).scale(TROUGH.width / 2 - 0.05, 0.12, TROUGH.depth / 2),
    slimeMaterial()
  );
  slop.position.set(TROUGH_SPOT.x, 0.5, TROUGH_SPOT.z + 0.43);
  const label = buildCard(['ALL YOU CAN SLOP', 'Certified hand-free'], 1.5, 0.34);
  label.position.set(TROUGH_SPOT.x, 0.36, TROUGH_SPOT.z + 0.86);
  // Of the plants without a texture
  const plates = PLANT_SPOTS.filter((_, i) => i % 3 === 2).map(([x, z]) => {
    const plate = buildCard(['tree_final_2.obj'], 0.62, 0.15);
    plate.position.z = 0.36;
    return place({ x, y: 0.42, z, rotationY: Math.atan2(-Math.sign(x), -Math.sign(z)) }, [plate]);
  });
  const trophy = createTrophy();
  const swarm = createSwarm();
  const moving: Moving[] = [createHanging(), swarm, trophy, dashes, sparkles];
  for (const part of [noodles, lights, wizard, trough, slop]) part.raycast = () => {};
  // Too small for the mirror on the floor
  for (const part of [noodles, dashes.group, sparkles.group]) setLayer(part, DETAILS_LAYER);

  const color = new THREE.Color();
  return {
    group: place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
      noodles,
      lights,
      wizard,
      place({ ...SNOWMAN, y: 0, rotationY: SNOWMAN.yaw }, [eyes]),
      puddles,
      neon,
      ...SIGNS.map(buildSign),
      ...STICKERS.map(buildSticker),
      doormat,
      trough,
      slop,
      label,
      ...plates,
      ...moving.map((part) => part.group)
    ]),
    swarmTo: swarm.follow,
    update(seconds: number, people: { x: number; z: number }[]) {
      for (const part of moving) part.update(seconds, people);
      bulbs.forEach(({ x, z }, i) =>
        lights.setColorAt(i, color.setHSL((((x + z) * 0.04 - seconds * 0.15) % 1) + 1, 1, 0.6))
      );
      lights.instanceColor!.needsUpdate = true;
    }
  };
}
