// What the pool looks like: its water, what floats on it, its slide and its board, and the splashes
// of whoever falls in it
import * as THREE from 'three';
import { isSlopOff } from './slop-off';
import { mesh } from './accessories';
import {
  box,
  flatGeometry,
  mergeBoxes,
  newCanvas,
  repeated,
  setLayer,
  DETAILS_LAYER
} from './furniture';
import { BRIDGE, FLOATS, POOLS } from './house';
import { cylinder, glow, place } from './living-room';
import { BOARD, isInPool, POOL_DEPTH, SLIDE, slideAt, WATER_LEVEL } from './pool';
import { madeOf } from './surfaces';

const TILES = 0x5fb9cc;
const STONE = 0x6f6a66;
const WOOD = 0x6e4a2e;
const STEEL = 0xaeb4bd;
const PINK = 0xff7ac8;
const YELLOW = 0xffd23f;
const DROPS = 700;
const DROP_GRAVITY = 9;
const RIPPLES = 24;
const RIPPLE_SECONDS = 1.6;
const RIPPLE_EVERY_SECONDS = 0.35;

/** `isBall`: crouched in the air, for a bigger splash */
export type Swimmer = {
  id: number | null;
  x: number;
  y: number;
  z: number;
  isBall: boolean;
};

/** `onsplash` gets how big it is, from 0 to 1, and where */
export function createPool(onsplash: (size: number, at: THREE.Vector3) => void) {
  const group = new THREE.Group();
  const light = causticTexture();
  const basin = buildBasin();
  const water = new THREE.Mesh(
    flatGeometry(POOLS, 5),
    new THREE.MeshStandardMaterial({
      color: isSlopOff(Date.now()) ? 0xc026d3 : 0x2bb8d6,
      emissive: isSlopOff(Date.now()) ? 0xe04fff : 0x39c6e0,
      emissiveIntensity: 0.55,
      emissiveMap: light,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  water.position.y = WATER_LEVEL;
  // Names and bubbles are see-through too, and always in front of it
  water.renderOrder = -3;
  water.userData.isFloor = basin.userData.isFloor = true;
  const bottomLight = light.clone();
  const bottom = glow(flatGeometry([...POOLS, BRIDGE], 4), {
    map: bottomLight,
    color: isSlopOff(Date.now()) ? 0x8a2f92 : 0x2f7f92,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  bottom.position.y = 0.02 - POOL_DEPTH;
  bottom.renderOrder = -4;
  bottom.raycast = () => {};

  // All around our eyes while they're under water
  const tint = glow(new THREE.SphereGeometry(0.3, 12, 8), {
    color: isSlopOff(Date.now()) ? 0x7a0b8c : 0x0b6f8c,
    transparent: true,
    opacity: 0.45,
    depthTest: false,
    depthWrite: false,
    side: THREE.BackSide
  });
  tint.renderOrder = 10;
  tint.raycast = () => {};
  setLayer(tint, DETAILS_LAYER);

  const splashes = createSplashes();
  const ripples = createRipples();
  group.add(basin, bottom, water, buildAttractions(), buildSlide(), tint);
  group.add(mergeBoxes(FLOATS.map(buildFloat)), splashes.points, ...ripples.rings);

  // Where everyone was, to see who falls in
  const last = new Map<number | null, { x: number; y: number; z: number; rippledAt: number }>();
  return {
    group,
    water,
    /** `isStill` for those who don't want things to move */
    update(seconds: number, now: number, eye: THREE.Vector3, people: Swimmer[], isStill: boolean) {
      const isAtPool = isInPool(eye) || (eye.y < WATER_LEVEL && eye.z > POOLS[0].north);
      tint.visible = isAtPool && eye.y < WATER_LEVEL;
      tint.position.copy(eye);
      if (!isStill) {
        light.offset.set(now / 23000, now / 31000);
        bottomLight.offset.set(-now / 27000, now / 19000);
      }
      const present = new Set(people.map(({ id }) => id));
      for (const id of last.keys()) if (!present.has(id)) last.delete(id);
      for (const { id, x, y, z, isBall } of people) {
        const before = last.get(id) ?? { x, y, z, rippledAt: 0 };
        let { rippledAt } = before;
        const moved = Math.hypot(x - before.x, z - before.z);
        // Not when they travel here
        if (isInPool({ x, z }) && moved < 2 && seconds > 0) {
          const at = new THREE.Vector3(x, WATER_LEVEL, z);
          const isFallingIn = before.y > WATER_LEVEL && y <= WATER_LEVEL;
          const fall = (before.y - y) / seconds;
          if (isFallingIn && fall > 1) {
            const size = Math.min((fall / 10) * (isBall ? 1.6 : 1), 1);
            if (!isStill) splashes.start(at, size);
            ripples.start(at, 1 + 2.5 * size);
            onsplash(size, at);
          }
          const isAtSurface = y < WATER_LEVEL && y > -1.8;
          const isMoving = moved / seconds > 0.5;
          if (isAtSurface && isMoving && now - rippledAt > RIPPLE_EVERY_SECONDS * 1000) {
            ripples.start(at, 0.9);
            rippledAt = now;
          }
        }
        last.set(id, { x, y, z, rippledAt });
      }
      splashes.update(seconds);
      ripples.update(seconds);
    }
  };
}

function createSplashes() {
  const positions = new THREE.BufferAttribute(new Float32Array(DROPS * 3).fill(-100), 3);
  const speeds = new Float32Array(DROPS * 3);
  const geometry = new THREE.BufferGeometry().setAttribute('position', positions);
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xd8f6ff, size: 0.09, transparent: true, opacity: 0.85 })
  );
  points.frustumCulled = false;
  points.raycast = () => {};
  points.visible = false;
  let next = 0;
  let secondsLeft = 0;
  return {
    points,
    start({ x, y, z }: THREE.Vector3, size: number) {
      const random = THREE.MathUtils.randFloat;
      for (let i = 0; i < 30 + 200 * size; i++) {
        const angle = random(0, 2 * Math.PI);
        const away = random(0.4, 1.2 + 2.4 * size);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        positions.setXYZ(next, x + 0.3 * cos, y + 0.02, z + 0.3 * sin);
        speeds.set([away * cos, random(1.5, 2.5 + 5 * size), away * sin], next * 3);
        next = (next + 1) % DROPS;
      }
      secondsLeft = 2.5;
    },
    update(seconds: number) {
      points.visible = secondsLeft > 0;
      if (!points.visible) return;
      secondsLeft -= seconds;
      for (let i = 0; i < DROPS; i++) {
        const y = positions.getY(i);
        if (y < WATER_LEVEL) continue;
        speeds[i * 3 + 1] -= DROP_GRAVITY * seconds;
        const [dx, dy, dz] = speeds.subarray(i * 3, i * 3 + 3);
        const height = y + dy * seconds;
        // Gone once they're back in the water
        positions.setXYZ(
          i,
          positions.getX(i) + dx * seconds,
          height < WATER_LEVEL ? -100 : height,
          positions.getZ(i) + dz * seconds
        );
      }
      positions.needsUpdate = true;
    }
  };
}

function createRipples() {
  const ripples = Array.from({ length: RIPPLES }, () => {
    const ring = glow(new THREE.RingGeometry(0.86, 1, 28), {
      color: 0xd8f6ff,
      transparent: true,
      depthWrite: false
    });
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = -2;
    ring.raycast = () => {};
    ring.visible = false;
    return { ring, age: Infinity, size: 1 };
  });
  let next = 0;
  return {
    rings: ripples.map(({ ring }) => ring),
    start({ x, y, z }: THREE.Vector3, size: number) {
      const ripple = ripples[next++ % RIPPLES];
      ripple.ring.position.set(x, y + 0.01, z);
      Object.assign(ripple, { age: 0, size });
    },
    update(seconds: number) {
      for (const ripple of ripples) {
        ripple.age += seconds;
        const share = ripple.age / RIPPLE_SECONDS;
        ripple.ring.visible = share < 1;
        ripple.ring.scale.setScalar(0.3 + ripple.size * share);
        (ripple.ring.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.max(1 - share, 0);
      }
    }
  };
}

/** Its walls are outside of the pools, below the deck */
function buildBasin() {
  const [first, large] = POOLS;
  const [north, south] = [first.north, large.north];
  const middle = (north + south) / 2;
  const width = large.right - large.left;
  const depth = large.south - large.north;
  const sides: [x: number, z: number, width: number, depth: number][] = [
    [(first.left + first.right) / 2, north - 0.1, first.right - first.left + 0.4, 0.2],
    [first.left - 0.1, middle, 0.2, south - north],
    [first.right + 0.1, middle, 0.2, south - north],
    [(large.left + first.left) / 2 - 0.1, south - 0.1, first.left - large.left + 0.2, 0.2],
    [(first.right + large.right) / 2 + 0.1, south - 0.1, large.right - first.right + 0.2, 0.2],
    [large.left - 0.1, south + depth / 2, 0.2, depth],
    [large.right + 0.1, south + depth / 2, 0.2, depth],
    [large.left + width / 2, large.south + 0.1, width + 0.4, 0.2]
  ];
  const floors = [
    { ...first, south },
    { ...large, north: south }
  ].map(({ left, right, north, south }) =>
    box(
      [right - left, 0.1, south - north],
      [(left + right) / 2, -POOL_DEPTH - 0.05, (north + south) / 2],
      TILES
    )
  );
  const basin = mergeBoxes(
    madeOf('tiles', [
      ...floors,
      ...sides.map(([x, z, width, depth]) =>
        box([width, POOL_DEPTH, depth], [x, -POOL_DEPTH / 2 - 0.01, z], TILES)
      )
    ])
  );
  // Lit from inside
  basin.material.emissive.set(isSlopOff(Date.now()) ? 0x4a0d63 : 0x0d5063);
  return basin;
}

function buildAttractions() {
  const { x, z, top, radius } = SLIDE;
  const ladder = (at: THREE.Vector3, height: number) => [
    ...[-0.35, 0.35].map((side) =>
      box([0.06, height + 0.8, 0.06], [at.x + side, height / 2 + 0.4, at.z], STEEL)
    ),
    ...Array.from({ length: Math.floor(height / 0.35) }, (_, i) =>
      box([0.7, 0.05, 0.1], [at.x, (i + 1) * 0.35, at.z], STEEL)
    )
  ];
  // Under the slide, wherever it's close to the pole
  const arms = [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72].map((share) => {
    const end = slideAt(share);
    const arm = mesh(new THREE.CylinderGeometry(0.05, 0.05, radius, 8), STEEL, [
      (x + end.x) / 2,
      end.y - 0.06,
      (z + end.z) / 2
    ]);
    arm.rotation.set(Math.PI / 2, 0, Math.atan2(x - end.x, end.z - z));
    return arm;
  });
  const [boardLength, boardMiddle] = [BOARD.from - BOARD.to, (BOARD.from + BOARD.to) / 2];
  const edges = POOLS.flatMap(({ left, right, north, south }, i) => {
    const [width, depth] = [right - left, south - north];
    return [
      // Not where the bridge is
      ...(i === 0
        ? [box([width + 0.6, 0.05, 0.3], [(left + right) / 2, 0.025, north - 0.15], STONE)]
        : [box([width + 0.6, 0.05, 0.3], [(left + right) / 2, 0.025, south + 0.15], STONE)]),
      ...[left - 0.15, right + 0.15].map((x) =>
        box([0.3, 0.05, depth], [x, 0.025, (north + south) / 2], STONE)
      )
    ];
  });
  return mergeBoxes([
    ...edges,
    // The bridge from below
    box(
      [BRIDGE.right - BRIDGE.left, 0.26, BRIDGE.south - BRIDGE.north],
      [(BRIDGE.left + BRIDGE.right) / 2, -0.14, (BRIDGE.north + BRIDGE.south) / 2],
      WOOD
    ),
    cylinder(0.14, 0.18, top + 0.4, [x, (top + 0.4) / 2, z], STEEL),
    ...arms,
    ...ladder(new THREE.Vector3(x, 0, z + radius + 0.75), top),
    box([1.2, 0.08, 0.5], [x, top - 0.04, z + radius + 0.45], WOOD),
    // The board, on its two posts
    ...ladder(new THREE.Vector3(BOARD.x, 0, BOARD.from + 0.1), BOARD.height),
    box([0.6, 0.07, boardLength], [BOARD.x, BOARD.height - 0.04, boardMiddle], 0xf1f5f9),
    ...[-0.25, 0.25].map((side) =>
      box([0.1, BOARD.height, 0.1], [BOARD.x + side, BOARD.height / 2, 41.7], STEEL)
    )
  ]);
}

/** Half a pipe along `slideAt`, a bit higher on its sides */
function buildSlide() {
  const [steps, sides, radius] = [110, 10, 0.6];
  const positions: number[] = [];
  const index: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= steps; i++) {
    const vector = (share: number) => {
      const { x, y, z } = slideAt(share);
      return new THREE.Vector3(x, y, z);
    };
    const at = vector(i / steps);
    const ahead = vector(Math.min((i + 0.5) / steps, 1)).sub(vector(Math.max(i - 0.5, 0) / steps));
    const side = ahead.cross(up).normalize();
    for (let j = 0; j <= sides; j++) {
      const angle = (j / sides - 0.5) * 1.15 * Math.PI;
      const point = at
        .clone()
        .addScaledVector(side, radius * Math.sin(angle))
        .addScaledVector(up, radius * (1 - Math.cos(angle)));
      positions.push(point.x, point.y, point.z);
      if (i === steps || j === sides) continue;
      const corner = i * (sides + 1) + j;
      const next = corner + sides + 1;
      index.push(corner, next, corner + 1, corner + 1, next, next + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0x5a2205,
      roughness: 0.35,
      side: THREE.DoubleSide
    })
  );
}

/** Whoever sits in it looks towards -z */
function buildFloat({ x, z, yaw, animal }: (typeof FLOATS)[number]) {
  const color = animal === 'duck' ? YELLOW : PINK;
  const ring = mesh(new THREE.TorusGeometry(0.46, 0.17, 10, 24), color, [0, 0, 0]);
  ring.rotation.x = Math.PI / 2;
  const head =
    animal === 'duck'
      ? [
          mesh(new THREE.SphereGeometry(0.19, 12, 9), YELLOW, [0, 0.34, -0.55]),
          box([0.16, 0.06, 0.14], [0, 0.31, -0.77], 0xf97316)
        ]
      : animal === 'flamingo'
        ? [
            cylinder(0.055, 0.075, 0.62, [0, 0.36, -0.56], PINK),
            mesh(new THREE.SphereGeometry(0.12, 12, 9), PINK, [0, 0.7, -0.6]),
            box([0.07, 0.07, 0.16], [0, 0.67, -0.75], 0x17181c)
          ]
        : [];
  const eyes =
    animal === null
      ? []
      : [-1, 1].map((side) =>
          mesh(
            new THREE.SphereGeometry(0.025, 6, 5),
            0x111111,
            animal === 'duck' ? [side * 0.11, 0.4, -0.7] : [side * 0.09, 0.73, -0.68]
          )
        );
  return place({ x, y: WATER_LEVEL + 0.08, z, rotationY: yaw }, [ring, ...head, ...eyes]);
}

/** The light that water draws: bright where two of some random points are as close. Repeats */
function causticTexture() {
  const size = 192;
  const { canvas, context } = newCanvas(size, size);
  const points = Array.from({ length: 22 }, () => [Math.random() * size, Math.random() * size]);
  const image = context.createImageData(size, size);
  const wrapped = (distance: number) => Math.min(Math.abs(distance), size - Math.abs(distance));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let [closest, second] = [Infinity, Infinity];
      for (const [px, py] of points) {
        const distance = Math.hypot(wrapped(x - px), wrapped(y - py));
        if (distance < closest) [closest, second] = [distance, closest];
        else if (distance < second) second = distance;
      }
      const value = 45 + 210 * Math.exp(-(second - closest) / 3.5);
      image.data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return repeated(canvas);
}
