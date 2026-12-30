// The mood of the lounge: the lights around the fire, up to the dance floor. The same for everyone,
// picked at the lava lamp or on the phone (`MoodPicker.svelte`), kept by the plugin until the house
// is empty. No light is added, all of them cost: the lamps of the cinema and of the entrance move
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import {
  DANCE_FLOOR,
  DIVIDER,
  HOUSE,
  HOUSE_HEIGHT,
  SEATS_PER_COUCH,
  SEAT_WIDTH,
  TVS
} from './house';
import { cylinder, glow, place } from './living-room';

type Lamp = { color: string; intensity: number; at: [number, number, number] };
type Mood = {
  name: string;
  icon: string;
  /** From the west to the east: of the strips of light, and of its button */
  colors: [string, string];
  /** Null for the usual one: nothing changes */
  look: {
    /** Of the light that comes from everywhere, and how much of it is left */
    sky: [string, number];
    /** How much is left of the lamps of the other rooms */
    others: number;
    /** Instead of the ones of the cinema and of the entrance */
    lamps: [Lamp, Lamp];
    moves: 'fire' | 'waves' | 'party' | null;
  } | null;
};

/** By index in the plugin: only ever add some at the end, and raise the count there */
export const MOODS: Mood[] = [
  { name: 'Usual', icon: '💡', colors: ['#ffa765', '#ffb26e'], look: null },
  {
    name: 'Fireplace',
    icon: '🔥',
    colors: ['#ff6a1a', '#ff8a2b'],
    look: {
      sky: ['#ff9a5c', 0.24],
      others: 0.3,
      lamps: [
        { color: '#ff7a2a', intensity: 26, at: [0, 1.7, -8.4] },
        { color: '#ff9a4d', intensity: 7, at: [0, 4, 7] }
      ],
      moves: 'fire'
    }
  },
  {
    name: 'Sunset',
    icon: '🌇',
    colors: ['#ff4f7b', '#ffa03c'],
    look: {
      sky: ['#ff9aa0', 0.5],
      others: 0.5,
      lamps: [
        { color: '#ff5a7d', intensity: 32, at: [-6, 2.6, -7] },
        { color: '#ff9d3d', intensity: 36, at: [6.5, 2.4, -2] }
      ],
      moves: null
    }
  },
  {
    name: 'Neon',
    icon: '🌃',
    colors: ['#ff1fa8', '#12d8ff'],
    look: {
      sky: ['#7a5cff', 0.26],
      others: 0.3,
      lamps: [
        { color: '#ff1fa8', intensity: 40, at: [-6.4, 2.8, -6] },
        { color: '#12d8ff', intensity: 40, at: [6.4, 2.8, -6] }
      ],
      moves: null
    }
  },
  {
    name: 'Deep sea',
    icon: '🌊',
    colors: ['#0a5cff', '#14e0b0'],
    look: {
      sky: ['#3f8dff', 0.34],
      others: 0.3,
      lamps: [
        { color: '#1a6dff', intensity: 40, at: [-4.5, 3.8, -8] },
        { color: '#14d9b8', intensity: 34, at: [4.5, 3.8, 0] }
      ],
      moves: 'waves'
    }
  },
  {
    name: 'Party',
    icon: '🪩',
    colors: ['#a21cff', '#ffcf1f'],
    look: {
      sky: ['#a78bff', 0.3],
      others: 0.4,
      lamps: [
        { color: '#a21cff', intensity: 38, at: [-5.5, 3.4, -6] },
        { color: '#ffcf1f', intensity: 38, at: [5.5, 3.4, 3] }
      ],
      moves: 'party'
    }
  }
];

// The middle of the lounge. All of it there, nothing in the arcade, the kitchen or the terrace
const LOUNGE = { x: 0, z: -2 };
const [CLOSE, FAR] = [10.5, 15.5];
export const loungeShare = (x: number, z: number) =>
  1 - THREE.MathUtils.smoothstep(Math.hypot(x - LOUNGE.x, z - LOUNGE.z), CLOSE, FAR);

/** On the side table in the west, between the couches */
export const LAVA_LAMP = { x: -3.7, y: 0.52, z: -4.68 };
const REACH = 2.6;
export const isNearLavaLamp = (x: number, z: number) =>
  Math.hypot(x - LAVA_LAMP.x, z - LAVA_LAMP.z) < REACH;

const FADE_SECONDS = 2;
/** The color of a strip at `x`, some seconds later in the moods that move */
function colorAt(color: THREE.Color, { colors, look }: Mood, x: number, seconds: number) {
  const share = THREE.MathUtils.clamp((x + 4) / 8, 0, 1);
  if (look?.moves === 'party') return color.setHSL((share * 0.5 + seconds * 0.05) % 1, 0.95, 0.55);
  const wave = look?.moves === 'waves' ? 0.35 * Math.sin(seconds * 0.5 + x * 0.6) : 0;
  return color.set(colors[0]).lerp(other.set(colors[1]), THREE.MathUtils.clamp(share + wave, 0, 1));
}
const other = new THREE.Color();

const DOTS = 240;
const BALL = new THREE.Vector3(DANCE_FLOOR.x, HOUSE_HEIGHT - 1.3, DANCE_FLOOR.z);
/** Where a ray of the disco ball ends in the lounge, and which way that surface looks. Null elsewhere */
export function dotOf(direction: THREE.Vector3): { at: THREE.Vector3; wall: THREE.Vector3 } | null {
  const walls: [number, THREE.Vector3][] = [
    [(0.07 - BALL.y) / direction.y, new THREE.Vector3(0, 1, 0)],
    [(HOUSE_HEIGHT - 0.04 - BALL.y) / direction.y, new THREE.Vector3(0, -1, 0)],
    [(HOUSE.north + 0.16 - BALL.z) / direction.z, new THREE.Vector3(0, 0, 1)]
  ];
  const [distance, wall] = walls
    .filter(([distance]) => distance > 0)
    .sort(([a], [b]) => a - b)[0] ?? [Infinity];
  if (!wall) return null;
  const at = BALL.clone().addScaledVector(direction, distance);
  const isInside = at.x > DIVIDER.x + 0.3 && at.x < 9 && at.z < 11 && at.z > HOUSE.north;
  return isInside ? { at, wall } : null;
}

export function createMoodLights() {
  const group = new THREE.Group();
  const { place: tv, couches } = TVS[0];
  const add = (mesh: THREE.InstancedMesh, matrices: THREE.Matrix4[]) => {
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(0));
    });
    mesh.raycast = () => {};
    // Its bounds are only right for where the parts were first
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  };
  const matrixOf = (x: number, y: number, z: number, scale: [number, number, number], turn = 0) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
      new THREE.Vector3(...scale)
    );

  // Strips of light
  const width = SEATS_PER_COUCH * SEAT_WIDTH;
  const strips = [
    // Along the ceiling, over the one that's always there
    ...Array.from({ length: 12 }, (_, i) =>
      matrixOf(DIVIDER.x + 0.8 + i * 1.4, HOUSE_HEIGHT - 0.12, HOUSE.north + 0.1, [1.4, 0.07, 0.07])
    ),
    // Under both sides of the couches
    ...couches.flatMap(({ x, z, rotationY }) =>
      [0.9, 0.03].map((depth) =>
        matrixOf(
          x + Math.sin(rotationY) * depth,
          0.035,
          z + Math.cos(rotationY) * depth,
          [width, 0.035, 0.03],
          rotationY
        )
      )
    ),
    // Around the TV
    ...[-1, 1].flatMap((side) => [
      matrixOf(tv.x + side * (tv.width / 2 + 0.08), tv.y, tv.z - 0.05, [
        0.04,
        tv.height + 0.2,
        0.05
      ]),
      ...[-1, 1].map((half) =>
        matrixOf(tv.x + (half * tv.width) / 4, tv.y + side * (tv.height / 2 + 0.08), tv.z - 0.05, [
          tv.width / 2 + 0.06,
          0.04,
          0.05
        ])
      )
    ])
  ];
  const bars = add(
    new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ transparent: true }),
      strips.length
    ),
    strips
  );
  // What they light: the floor along the couches, and the wall behind the TV
  const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const halos = [
    ...couches.map(({ x, z, rotationY }) =>
      matrixOf(
        x + Math.sin(rotationY) * 0.7,
        0.06,
        z + Math.cos(rotationY) * 0.7,
        [1, 1, 1],
        rotationY
      )
        .multiply(flat)
        .scale(new THREE.Vector3(width + 1.2, 2.2, 1))
    ),
    ...[-1, 1].map((side) => matrixOf(tv.x + side * 2, tv.y, HOUSE.north + 0.14, [6.5, 5, 1]))
  ];
  const additive = {
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    map: softTexture()
  };
  const glows = add(
    new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial(additive),
      halos.length
    ),
    halos
  );
  const dots = add(
    new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial(additive),
      DOTS
    ),
    Array.from({ length: DOTS }, () => new THREE.Matrix4().makeScale(0, 0, 0))
  );
  // Evenly around the ball
  const rays = Array.from({ length: DOTS }, (_, i) => {
    const y = 0.95 - (1.9 * (i + 0.5)) / DOTS;
    const around = i * 2.39996;
    const radius = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(around) * radius, y, Math.sin(around) * radius);
  });

  const lamp = createLavaLamp();
  group.add(lamp.group);

  // What's shown now, on its way to the mood that was picked. `level` is 0 for the usual one
  let level = 0;
  let party = 0;
  let brightness = 1;
  const now = {
    sky: new THREE.Color(),
    skyShare: 1,
    others: 1,
    lamps: [0, 1].map(() => ({
      color: new THREE.Color(),
      intensity: 0,
      at: new THREE.Vector3()
    }))
  };
  const color = new THREE.Color();
  const target = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(0, 0, 1);
  const matrix = new THREE.Matrix4();
  const turned = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const size = new THREE.Vector3();

  /** Towards the color of the mood at its place, `follow` of the way */
  function paint(mesh: THREE.InstancedMesh, mood: Mood, seconds: number, follow: number) {
    for (let i = 0; i < mesh.count; i++) {
      const x = mesh.instanceMatrix.array[i * 16 + 12];
      const shown = mesh.instanceColor!.array;
      colorAt(color, mood, x, seconds);
      shown[i * 3] += (color.r - shown[i * 3]) * follow;
      shown[i * 3 + 1] += (color.g - shown[i * 3 + 1]) * follow;
      shown[i * 3 + 2] += (color.b - shown[i * 3 + 2]) * follow;
    }
    mesh.instanceColor!.needsUpdate = true;
  }

  return {
    group,
    /**
     * After the lights were set for where we are, before the cinema dims them. `share` is how much
     * of the lounge we see it from, see `loungeShare`: 0 on the other floors, whose lamps are the
     * same. `time` stands still for who doesn't want motion
     */
    update(
      seconds: number,
      time: number,
      index: number,
      share: number,
      {
        sky,
        sun,
        lamps
      }: { sky: THREE.HemisphereLight; sun: THREE.DirectionalLight; lamps: THREE.PointLight[] },
      /** The cinema dims its lights: a bright frame around a movie would be tiring */
      isCinemaOn: boolean,
      isStill: boolean
    ) {
      const mood = MOODS[index] ?? MOODS[0];
      const { look } = mood;
      lamp.update(time, mood);
      const change = isStill ? 1 : seconds / FADE_SECONDS;
      // Nothing to come from: right away in its colors
      const follow = level === 0 || isStill ? 1 : 1 - Math.exp(-seconds * 2.5);
      level = THREE.MathUtils.clamp(level + (look ? change : -change), 0, 1);
      party = THREE.MathUtils.clamp(party + (look?.moves === 'party' ? change : -change), 0, 1);
      const shown = THREE.MathUtils.smoothstep(level, 0, 1);
      brightness +=
        ((isCinemaOn ? 0.15 : 1) - brightness) * (isStill ? 1 : 1 - Math.exp(-seconds * 2.5));
      bars.visible = glows.visible = level > 0;
      dots.visible = party > 0;
      if (level === 0) return;

      if (look) {
        paint(bars, mood, time, follow);
        paint(glows, mood, time, follow);
        now.sky.lerp(color.set(look.sky[0]), follow);
        now.skyShare += (look.sky[1] - now.skyShare) * follow;
        now.others += (look.others - now.others) * follow;
        now.lamps.forEach((lamp, i) => {
          const to = look.lamps[i];
          target.set(...to.at);
          color.set(to.color);
          if (look.moves === 'party') color.setHSL((time * 0.05 + i * 0.4) % 1, 0.95, 0.55);
          if (look.moves === 'waves') color.offsetHSL(0.05 * Math.sin(time * 0.4 + i * 2), 0, 0);
          lamp.color.lerp(color, follow);
          lamp.intensity += (to.intensity - lamp.intensity) * follow;
          lamp.at.lerp(target, follow);
        });
      }
      const flicker =
        look?.moves === 'fire'
          ? 0.9 + 0.07 * Math.sin(time * 7.3) * Math.sin(time * 3.1) + 0.05 * Math.sin(time * 11.7)
          : look?.moves === 'waves'
            ? 0.88 + 0.12 * Math.sin(time * 0.7)
            : 1;
      (bars.material as THREE.MeshBasicMaterial).opacity = shown * brightness;
      (glows.material as THREE.MeshBasicMaterial).opacity = 0.42 * shown * flicker * brightness;

      if (dots.visible) {
        rays.forEach((ray, i) => {
          const dot = dotOf(turned.copy(ray).applyAxisAngle(up, time * 0.12));
          facing.setFromUnitVectors(forward, dot?.wall ?? forward);
          dots.setMatrixAt(
            i,
            matrix.compose(dot?.at ?? BALL, facing, size.setScalar(dot ? 0.4 : 0))
          );
          dots.setColorAt(i, color.setHSL((i * 0.137 + time * 0.03) % 1, 0.8, 0.7));
        });
        dots.instanceMatrix.needsUpdate = true;
        dots.instanceColor!.needsUpdate = true;
        (dots.material as THREE.MeshBasicMaterial).opacity = 0.75 * party * brightness;
      }

      const lit = shown * share;
      if (lit === 0) return;
      sky.color.lerp(now.sky, lit);
      sky.groundColor.lerp(now.sky, lit * 0.5);
      sky.intensity *= THREE.MathUtils.lerp(1, now.skyShare, lit);
      sun.color.lerp(now.sky, lit);
      sun.intensity *= THREE.MathUtils.lerp(1, now.skyShare, lit);
      const ours = [lamps[CINEMA_LAMP], lamps[ENTRANCE_LAMP]];
      for (const lamp of lamps) {
        if (!ours.includes(lamp)) lamp.intensity *= THREE.MathUtils.lerp(1, now.others, lit);
      }
      ours.forEach((lamp, i) => {
        const { color, intensity, at } = now.lamps[i];
        lamp.color.lerp(color, lit);
        lamp.position.lerp(at, lit);
        lamp.intensity = THREE.MathUtils.lerp(lamp.intensity, intensity * flicker, lit);
      });
    }
  };
}
/** By index in `createLamps` */
const [CINEMA_LAMP, ENTRANCE_LAMP] = [0, 6];

/** Its wax has the colors of the mood */
function createLavaLamp() {
  const solid = mergeBoxes([
    cylinder(0.035, 0.065, 0.13, [0, 0.065, 0], 0xb8862f),
    cylinder(0.022, 0.034, 0.07, [0, 0.445, 0], 0xb8862f),
    // For clicks to find it from a few steps away
    box([0.02, 0.02, 0.02], [0, 0.48, 0], 0xb8862f)
  ]);
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.062, 0.29, 18),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false })
  );
  glass.position.y = 0.27;
  const wax = Array.from({ length: 5 }, (_, i) =>
    glow(new THREE.SphereGeometry(0.018 + (i % 3) * 0.006, 12, 10), {})
  );
  const group = place({ ...LAVA_LAMP, rotationY: 0 }, [solid, ...wax, glass]);
  setTarget(group, { type: 'mood' });
  const color = new THREE.Color();
  return {
    group,
    update(time: number, mood: Mood) {
      wax.forEach((blob, i) => {
        const rise = 0.5 + 0.5 * Math.sin(time * (0.23 + i * 0.05) + i * 1.9);
        blob.position.set(
          0.014 * Math.sin(time * 0.3 + i * 2.1),
          0.155 + 0.22 * rise,
          0.014 * Math.cos(time * 0.27 + i * 1.3)
        );
        blob.scale.y = 1 + 0.5 * Math.sin(Math.PI * rise);
        colorAt(blob.material.color, mood, (i - 2) * 3.5, time);
      });
      glass.material.color.copy(colorAt(color, mood, 0, time)).lerp(WHITE, 0.25);
    }
  };
}
const WHITE = new THREE.Color(0xffffff);

/** White, fading away from its middle */
function softTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, share] of [
    [0, 1],
    [0.35, 0.6],
    [0.7, 0.16],
    [1, 0]
  ]) {
    gradient.addColorStop(at, `rgba(255, 255, 255, ${share})`);
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return canvasTexture(canvas);
}
