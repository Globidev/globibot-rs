// What the chores of the house look like, but the first ones, which are in `chores.ts`: what floats
// in the pool and the net, the doners on the counter, the crate of pins, what's lost, and what's
// above the places to go to
import * as THREE from 'three';
import { PIN_CRATE } from './arena';
import { inFrontOf } from './bedrooms';
import { buildPin } from './bowling';
import { DONER_PASS, RUBBISH_SPOTS, rubbishAt, sheetColor, type Chores } from './chores';
import { LOST_PLACES, type Place, type Sheets } from './errands';
import { box, mergeBoxes } from './furniture';
import { HYDRANTS } from './house';
import { cylinder, place } from './living-room';
import { WATER_LEVEL } from './pool';

const STEEL = 0xaeb4bd;
const DUCK = 0xfacc15;
/** Same in the llm plugin */
const MAX_DONERS = 3;
/** As many as beds a day. Of who gets up from one too, but then nobody sees them all */
const MAX_SHEETS = 4;

export function createChoreThings() {
  const group = new THREE.Group();
  const rubbish = RUBBISH_SPOTS.map((_, i) => (i % 2 === 0 ? buildDuck() : buildWrapper()));
  const doners = Array.from({ length: MAX_DONERS }, buildBag);
  const crate = buildCrate();
  crate.position.set(PIN_CRATE.x, 0, PIN_CRATE.z);
  const pins = buildFallenPins();
  pins.position.copy(crate.position);
  const lost = LOST_THINGS.map((build) => mergeBoxes(build()));
  const net = buildNet();
  const sheets = Array.from({ length: MAX_SHEETS }, buildSheets);
  const goals = HYDRANTS.map(buildGoal);
  const hydrants = mergeBoxes(
    HYDRANTS.map(({ x, z }) =>
      place({ x, y: 0, z, rotationY: Math.atan2(-x, 30 - z) }, buildHydrant())
    )
  );
  group.add(
    hydrants,
    ...rubbish,
    ...doners,
    crate,
    pins,
    ...lost,
    net,
    ...goals,
    ...sheets.map((it) => it.group)
  );
  group.visible = false;

  return {
    group,
    /** `handsOf` is where a visitor is, null when they aren't seen */
    show(
      chores: Chores | null,
      goalsNow: Place[],
      handsOf: (id: number) => THREE.Vector3 | null,
      seconds: number,
      /** Ours: nobody else knows whether theirs are clean */
      own: { id: number | null; sheets: Sheets | null }
    ) {
      // An older plugin has none of these
      const isThere = chores?.rubbish !== undefined;
      group.visible = isThere;
      if (!chores || !isThere) return;
      let fisher: { hands: THREE.Vector3; at: THREE.Vector3 } | null = null;
      rubbish.forEach((thing, spot) => {
        thing.visible = chores.rubbish!.includes(spot);
        if (!thing.visible) return;
        const { x, z } = rubbishAt(spot, seconds);
        thing.position.set(x, WATER_LEVEL + 0.02 + 0.025 * Math.sin(seconds * 1.7 + spot), z);
        thing.rotation.set(0.08 * Math.sin(seconds * 1.3 + spot), seconds * 0.2 + spot, 0);
        const by = chores.doing.find((chore) => chore.kind === 'rubbish' && chore.spot === spot);
        const hands = by && handsOf(by.id);
        if (hands) fisher = { hands, at: thing.position };
      });
      net.visible = fisher !== null;
      if (fisher) holdNet(net, fisher);
      const bringing = chores.doing.filter(({ kind }) => kind === 'doner');
      doners.forEach((doner, i) => {
        const hands = bringing[i] && handsOf(bringing[i].id);
        const { x, z } = inFrontOf(DONER_PASS, (i - 1) * 0.26, 0);
        doner.visible = i < (chores.doners ?? 0) && (!bringing[i] || hands !== null);
        if (hands) doner.position.copy(hands).y -= 0.12;
        else doner.position.set(x, DONER_PASS.y, z);
        doner.rotation.y = DONER_PASS.rotationY + 0.3 * (i - 1);
      });
      const beds = chores.doing.filter((chore) => chore.kind === 'bed');
      sheets.forEach(({ group, heap, pile, fabric }, i) => {
        const hands = beds[i] ? handsOf(beds[i].id) : null;
        group.visible = hands !== null;
        if (!hands) return;
        group.position.copy(hands);
        const ours = beds[i].id === own.id ? own.sheets : null;
        heap.visible = ours === null || ours === 'dirty';
        pile.visible = !heap.visible;
        if (ours === 'pink') fabric.color.set(0xf9a8d4);
        else fabric.color.copy(sheetColor(beds[i].number));
      });
      pins.visible = chores.has_pins ?? false;
      const finder = chores.doing.find(({ kind }) => kind === 'lost');
      const finderHands = finder ? handsOf(finder.id) : null;
      lost.forEach((thing, item) => {
        const spot = chores.lost?.item === item ? LOST_PLACES[chores.lost.place] : undefined;
        thing.visible = spot !== undefined && (!finder || finderHands !== null);
        if (finderHands) thing.position.copy(finderHands);
        else if (spot) thing.position.set(spot.x, 0, spot.z);
      });
      goals.forEach((goal, i) => {
        const at = goalsNow[i];
        goal.visible = at !== undefined;
        if (!at) return;
        goal.position.set(at.x, (at.y ?? 2) + 0.12 * Math.sin(seconds * 4), at.z);
        goal.rotation.y = seconds * 2;
      });
    }
  };
}

function holdNet(
  net: THREE.Group,
  { hands, at }: { hands: THREE.Vector3; at: THREE.Vector3 }
): void {
  net.position.copy(at);
  net.lookAt(hands);
  net.children[0].scale.z = Math.max(hands.distanceTo(at) - 0.2, 0.1);
}

/** Its pole goes towards +z, one meter of it */
function buildNet(): THREE.Group {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    new THREE.MeshStandardMaterial({ color: STEEL })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.018, 8, 24).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2563eb })
  );
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.27, 20).rotateX(-Math.PI / 2).translate(0, -0.05, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.5
    })
  );
  const net = new THREE.Group();
  net.add(pole, ring, mesh);
  return net;
}

/** In a heap, or folded */
function buildSheets() {
  const fabric = new THREE.MeshStandardMaterial({ roughness: 1 });
  const heap = new THREE.Group();
  for (const [x, y, z, size] of [
    [0, 0, 0, 0.2],
    [0.15, -0.03, 0.04, 0.15],
    [-0.15, -0.02, -0.03, 0.16],
    [0.04, 0.11, 0.02, 0.13]
  ]) {
    const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), fabric);
    lump.position.set(x, y, z);
    lump.scale.y = 0.75;
    heap.add(lump);
  }
  const pile = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const folded = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.32), fabric);
    folded.position.y = i * 0.058 - 0.05;
    pile.add(folded);
  }
  const group = new THREE.Group().add(heap, pile);
  // Or whoever carries them sees nothing else
  group.scale.setScalar(0.75);
  return { group, heap, pile, fabric };
}

/** An arrow that points down */
function buildGoal(): THREE.Group {
  const goal = new THREE.Group();
  goal.add(
    new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.42, 4).rotateX(Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    )
  );
  return goal;
}

const ball = (radius: number, at: [number, number, number], color: number, height = 1) => {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 14, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
  );
  mesh.scale.y = height;
  mesh.position.set(...at);
  return mesh;
};

const buildDuck = () =>
  mergeBoxes([
    ball(0.17, [0, 0.06, 0], DUCK, 0.75),
    ball(0.1, [0, 0.24, -0.1], DUCK),
    box([0.08, 0.03, 0.09], [0, 0.22, -0.21], 0xea580c),
    box([0.1, 0.08, 0.12], [0, 0.12, 0.16], DUCK),
    ...[-1, 1].map((side) => ball(0.016, [side * 0.06, 0.27, -0.18], 0x111111))
  ]);

const buildHydrant = () => {
  const red = 0xc81e1e;
  return [
    cylinder(0.16, 0.18, 0.07, [0, 0.035, 0], 0x8f1414),
    cylinder(0.11, 0.12, 0.46, [0, 0.28, 0], red),
    cylinder(0.14, 0.14, 0.05, [0, 0.5, 0], 0x8f1414),
    ball(0.115, [0, 0.52, 0], red),
    cylinder(0.03, 0.03, 0.07, [0, 0.65, 0], 0xfacc15),
    box([0.34, 0.09, 0.09], [0, 0.38, 0], red),
    ...[-1, 1].map((side) => box([0.03, 0.12, 0.12], [side * 0.18, 0.38, 0], 0xfacc15)),
    box([0.12, 0.12, 0.05], [0, 0.36, 0.12], 0xfacc15)
  ];
};

/** Of a doner, with what's left of the sauce */
const buildWrapper = () =>
  mergeBoxes([
    box([0.4, 0.02, 0.3], [0, 0.02, 0], 0xf5f5f0),
    box([0.2, 0.09, 0.16], [0.08, 0.06, 0.04], 0xc7ccd4),
    box([0.13, 0.024, 0.1], [-0.12, 0.022, -0.05], 0xb91c1c),
    box([0.4, 0.022, 0.04], [0, 0.021, 0.13], 0xdc2626)
  ]);

const buildBag = () =>
  mergeBoxes([
    box([0.17, 0.24, 0.12], [0, 0.12, 0], 0xb98a5a),
    box([0.14, 0.03, 0.09], [0, 0.245, 0], 0x8f6a42),
    box([0.09, 0.08, 0.004], [0, 0.13, 0.062], 0xb91c1c)
  ]);

function buildCrate(): THREE.Mesh {
  const wood = 0x8a5a33;
  return mergeBoxes([
    box([0.9, 0.05, 0.6], [0, 0.05, 0], wood),
    ...[-1, 1].flatMap((side) => [
      ...[0.14, 0.32].flatMap((y) => [
        box([0.9, 0.13, 0.04], [0, y, side * 0.29], wood),
        box([0.04, 0.13, 0.6], [side * 0.44, y, 0], wood)
      ]),
      ...[-0.42, 0.42].map((x) => box([0.06, 0.4, 0.06], [x, 0.2, side * 0.27], 0x5a3a24))
    ])
  ]);
}

/** In the crate and around it: they have to be set up */
function buildFallenPins(): THREE.Group {
  const geometry = buildPin();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
  const group = new THREE.Group();
  const lying = [
    [0.8, 0.06, 0.3, 0.4],
    [0.7, 0.06, 0.9, 2.1],
    [0.1, 0.06, 0.75, 1.2],
    [-0.5, 0.06, 0.6, -0.5]
  ];
  for (const [x, y, z, turn] of lying) {
    const pin = new THREE.Mesh(geometry, material);
    pin.position.set(x, y, z);
    pin.rotation.set(Math.PI / 2, 0, turn, 'YXZ');
    group.add(pin);
  }
  for (let i = 0; i < 6; i++) {
    const pin = new THREE.Mesh(geometry, material);
    pin.position.set(-0.27 + (i % 3) * 0.27, 0.12, i < 3 ? -0.12 : 0.13);
    pin.rotation.set(0.25 * Math.sin(i * 2.1), 0, 0.3 * Math.sin(i * 3.7));
    group.add(pin);
  }
  return group;
}

/** Same order as `LOST_ITEMS`. A bit larger than they are, on the ground */
const LOST_THINGS: (() => THREE.Object3D[])[] = [
  () => [
    box([0.14, 0.05, 0.42], [0, 0.03, 0], 0x18181b),
    box([0.05, 0.02, 0.05], [0, 0.06, -0.14], 0xdc2626),
    ...[-0.04, 0.02, 0.08, 0.14].map((z) => box([0.09, 0.02, 0.03], [0, 0.06, z], 0x9ca3af))
  ],
  () => [
    ...laid(cylinder(0.02, 0.02, 0.22, [0, 0.07, 0.16], 0x7c4a21)),
    ...[0, 1, 2].map((i) => {
      const wire = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.008, 6, 20),
        new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.4, roughness: 0.3 })
      );
      wire.scale.y = 1.6;
      wire.rotation.set(Math.PI / 2, (i * Math.PI) / 3, 0);
      wire.position.set(0, 0.08, -0.06);
      return wire;
    })
  ],
  () => [
    ...laid(cylinder(0.025, 0.035, 0.3, [0, 0.06, 0.1], 0x27272a)),
    ball(0.065, [0, 0.065, -0.1], 0x9ca3af)
  ],
  () => [
    ...laid(cylinder(0.02, 0.02, 0.2, [0, 0.05, 0], 0xf5b81c)),
    ...laid(cylinder(0.004, 0.012, 0.16, [0, 0.05, -0.17], 0xfde68a)),
    box([0.13, 0.008, 0.11], [0, 0.05, 0.14], 0xdc2626),
    box([0.008, 0.13, 0.11], [0, 0.065, 0.14], 0xdc2626)
  ],
  () => [ball(0.11, [0, 0.11, 0], 0x0c0c0f), ball(0.055, [0, 0.175, 0], 0xffffff)],
  () => [
    cylinder(0.055, 0.06, 0.22, [0, 0.11, 0], 0xdc2626),
    cylinder(0.02, 0.05, 0.08, [0, 0.26, 0], 0xdc2626),
    cylinder(0.022, 0.022, 0.04, [0, 0.31, 0], 0x16a34a),
    cylinder(0.062, 0.062, 0.09, [0, 0.11, 0], 0xf5f5f0)
  ],
  () => [
    ...laid(cylinder(0.018, 0.012, 0.34, [0, 0.04, 0.08], 0xc98a45)),
    box([0.05, 0.03, 0.07], [0, 0.04, -0.12], STEEL),
    box([0.05, 0.028, 0.11], [0, 0.04, -0.2], 0x2563eb)
  ]
];

/** Along z */
function laid(mesh: THREE.Mesh): THREE.Mesh[] {
  mesh.rotation.x = Math.PI / 2;
  return [mesh];
}
