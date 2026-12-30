// What the train to the mall looks like, inside and out, its two stations, and the city that goes by
// behind its windows. When it's where is in `train.ts`
import * as THREE from 'three';
import { mesh } from './accessories';
import { buildPigeon } from './boxing-ring';
import { buildBubble } from './character';
import type { Rect } from './city';
import { atNight } from './city-life';
import {
  box,
  canvasTexture,
  DETAILS_LAYER,
  flatGeometry,
  mergeBoxes,
  newCanvas,
  repeated,
  setLayer
} from './furniture';
import type { Spot } from './geometry';
import {
  STATION,
  STATION_BENCHES,
  STATION_GATE,
  STATION_PILLARS,
  STATION_VENDING,
  TICKET_GATES
} from './house';
import { cylinder, glow, place, WOOD } from './living-room';
import { buildBench } from './museum-hub';
import {
  announcementAt,
  BENCH,
  CAR,
  distanceFrom,
  DOOR_WIDTH,
  DOORS,
  RIDE_SECONDS,
  STOP_NAMES,
  timetable,
  TRAIN_STOPS,
  waitAt,
  type Stop
} from './train';

/** For its announcements not to look like someone standing there */
const ON_SIGN = { paper: '#17130c', ink: '#ffb02e' };

export const JAPANESE =
  '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans CJK JP", "Noto Sans JP", system-ui, sans-serif';
const ORIGIN: Spot = { x: 0, y: 0, z: 0, rotationY: 0 };

const [CREAM, RED, STEEL, DARK, WALL] = [0xf0e2c0, 0xc8432b, 0xb9c0c8, 0x23262e, 0xe9e4d4];
const MOQUETTE = 0x2f7a57;
const YELLOW = 0xf2c230;
/** Of its walls */
const [SILL, LINTEL, DOOR_HEIGHT] = [0.95, 1.95, 2.05];
const [HALF_LENGTH, HALF_WIDTH] = [CAR.length / 2, CAR.width / 2];
/** Behind each end, where nobody goes but the ones who drive */
const CAB = 5.4;
/** Below the platforms */
const RAILS = -0.95;

/** Between the doors and at both ends, from the middle of the car */
const PANELS = [
  [-HALF_LENGTH, DOORS[0] - DOOR_WIDTH / 2],
  [DOORS[0] + DOOR_WIDTH / 2, DOORS[1] - DOOR_WIDTH / 2],
  [DOORS[1] + DOOR_WIDTH / 2, HALF_LENGTH]
];

function buildDoorLeaf(): THREE.Object3D[] {
  const width = DOOR_WIDTH / 2;
  return [
    box([width, SILL, 0.05], [0, SILL / 2, 0], STEEL),
    box([width, DOOR_HEIGHT - 1.75, 0.05], [0, (DOOR_HEIGHT + 1.75) / 2, 0], STEEL),
    ...[-1, 1].map((side) =>
      box([0.1, 0.8, 0.05], [side * (width / 2 - 0.05), (SILL + 1.75) / 2, 0], STEEL)
    )
  ];
}

function buildBody(): THREE.Object3D[] {
  const { length, height } = CAR;
  const sides = [-1, 1].flatMap((side) => {
    // Cream inside, in its two colors outside
    const layers = (width: number, h: number, x: number, y: number, outside: number) => [
      box([width, h, 0.05], [x, y, side * (HALF_WIDTH + 0.02)], WALL),
      box([width, h, 0.05], [x, y, side * (HALF_WIDTH + 0.07)], outside)
    ];
    return [
      ...PANELS.flatMap(([from, to]) => layers(to - from, SILL, (from + to) / 2, SILL / 2, RED)),
      ...PANELS.flatMap(([from, to]) => {
        const count = Math.max(1, Math.round((to - from) / 1.6));
        return Array.from({ length: count + 1 }, (_, i) =>
          layers(0.1, LINTEL - SILL, from + ((to - from) * i) / count, (SILL + LINTEL) / 2, CREAM)
        ).flat();
      }),
      ...layers(length, height - LINTEL, 0, (height + LINTEL) / 2, CREAM),
      box([length, 0.06, 0.03], [0, LINTEL + 0.2, side * (HALF_WIDTH + 0.1)], RED),
      // To sit on
      box(
        [BENCH.width, 0.16, BENCH.depth],
        [0, BENCH.height - 0.08, side * (HALF_WIDTH - BENCH.depth / 2)],
        MOQUETTE
      ),
      box([BENCH.width, 0.42, 0.1], [0, 0.72, side * (HALF_WIDTH - 0.06)], MOQUETTE),
      box([BENCH.width, 0.3, 0.06], [0, 0.15, side * (HALF_WIDTH - 0.42)], STEEL),
      ...[-1, 1].flatMap((end) => [
        cylinder(0.018, 0.018, height, [end * 2.82, height / 2, side * 0.86], STEEL),
        box([0.04, 0.5, 0.5], [end * 2.8, 0.75, side * (HALF_WIDTH - 0.25)], WALL)
      ]),
      // To hold on to
      box([2 * 2.8, 0.025, 0.025], [0, 1.98, side * 0.62], STEEL),
      ...Array.from({ length: 11 }, (_, i) => (i - 5) * 0.5).flatMap((x) => [
        box([0.03, 0.2, 0.01], [x, 1.87, side * 0.62], 0x6b4a2f),
        mesh(new THREE.TorusGeometry(0.065, 0.013, 5, 12), 0xfafaf5, [x, 1.72, side * 0.62])
      ])
    ];
  });
  const ends = [-1, 1].flatMap((end) => {
    const wall = (x: number, color: number, thickness: number) => [
      box([thickness, SILL, CAR.width], [end * x, SILL / 2, 0], color),
      box([thickness, height - LINTEL, CAR.width], [end * x, (height + LINTEL) / 2, 0], color),
      ...[-1, 0, 1].map((side) =>
        box([thickness, 1, 0.1], [end * x, 1.45, side * (HALF_WIDTH - 0.05)], color)
      )
    ];
    return [
      ...wall(CAB, WALL, 0.05),
      ...wall(HALF_LENGTH, WALL, 0.05),
      box([0.05, SILL, CAR.width + 0.18], [end * (HALF_LENGTH + 0.05), SILL / 2, 0], RED),
      box(
        [0.05, height - LINTEL, CAR.width + 0.18],
        [end * (HALF_LENGTH + 0.05), (height + LINTEL) / 2, 0],
        CREAM
      ),
      box([0.45, 0.9, 1.1], [end * (HALF_LENGTH - 0.3), 0.45, -0.6], 0x4b5563),
      box([0.5, 0.72, 0.5], [end * 5.95, 0.36, -0.6], DARK),
      cylinder(0.12, 0.13, 0.08, [end * 5.75 + end * 0.03, 1.57, -0.6], 0x1e2a4a),
      box([0.3, 0.35, 0.5], [end * (HALF_LENGTH + 0.2), -0.45, 0], DARK)
    ];
  });
  return [
    ...sides,
    ...ends,
    box([length, 0.1, CAR.width + 0.1], [0, -0.06, 0], 0x5b6470),
    box([length + 0.2, 0.12, CAR.width + 0.2], [0, height + 0.06, 0], 0x6b7280),
    box([length - 0.6, 0.14, CAR.width - 0.7], [0, height + 0.18, 0], 0x7b8290),
    ...[-3.4, 0.6, 3.9].map((x) => box([1.7, 0.26, 1.3], [x, height + 0.36, 0], 0x9aa1ac)),
    // Under it
    box([length - 1, 0.4, 2.2], [0, -0.32, 0], DARK),
    ...[-4.4, 4.4].flatMap((x) =>
      [-0.9, 0.9].flatMap((dx) =>
        [-0.6, 0.6].map((z) => {
          const wheel = cylinder(0.36, 0.36, 0.12, [x + dx, RAILS + 0.42, z], 0x3b4048);
          wheel.rotation.x = Math.PI / 2;
          return wheel;
        })
      )
    )
  ];
}

const ADS = [
  { emoji: '🥙', lines: ['BOSSMAN EXPRESS', 'Faster than this train'], color: '#b91c1c' },
  { emoji: '🏦', lines: ['BANK OF PIGEON', 'We never forget a crumb'], color: '#1e3a5f' },
  { emoji: '🥔', lines: ['LOST: ONE POTATO', 'Sentimental value'], color: '#14532d' },
  { emoji: '🎰', lines: ['PLAY RESPONSIBLY', 'It is for the lore'], color: '#6b21a8' }
];

/** Between the straps, like in every train of Tokyo */
function buildAds(): THREE.Object3D[] {
  return ADS.flatMap(({ emoji, lines, color }, i) => {
    const { canvas, context } = newCanvas(512, 320);
    context.fillStyle = '#fbf7ec';
    context.fillRect(0, 0, 512, 320);
    context.fillStyle = color;
    context.fillRect(0, 0, 512, 24);
    context.fillRect(0, 296, 512, 24);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '110px sans-serif';
    context.fillText(emoji, 256, 102);
    context.font = '900 48px system-ui, sans-serif';
    context.fillText(lines[0], 256, 200, 480);
    context.fillStyle = '#44403c';
    context.font = '500 32px system-ui, sans-serif';
    context.fillText(lines[1], 256, 254, 480);
    const map = canvasTexture(canvas);
    return [-1, 1].map((side) => {
      const ad = glow(new THREE.PlaneGeometry(0.62, 0.39), { map });
      ad.position.set((i - 1.5) * 1.7 + side * 0.006, 2.2, 0);
      ad.rotation.y = (side * Math.PI) / 2;
      return ad;
    });
  });
}

/** Draws again only when it says something else */
function createSign(width: number, height: number, pixels: number) {
  const { canvas, context } = newCanvas(pixels, Math.round((pixels * height) / width));
  const map = canvasTexture(canvas);
  let shown = '';
  return {
    geometry: new THREE.PlaneGeometry(width, height),
    map,
    show(text: string, draw: (context: CanvasRenderingContext2D, w: number, h: number) => void) {
      if (text === shown) return;
      shown = text;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      draw(context, canvas.width, canvas.height);
      map.needsUpdate = true;
    }
  };
}

function drawNextStop(stop: Stop, isThere: boolean) {
  const { name, japanese } = STOP_NAMES[stop];
  return (context: CanvasRenderingContext2D, w: number, h: number) => {
    context.fillStyle = '#101418';
    context.fillRect(0, 0, w, h);
    context.fillStyle = '#ffb347';
    context.font = `700 ${h * 0.36}px ${JAPANESE}`;
    context.fillText(
      `${isThere ? 'ただいま' : '次は'} ${japanese}`,
      h * 0.2,
      h * 0.32,
      w - h * 0.4
    );
    context.fillStyle = '#7ee787';
    context.font = `600 ${h * 0.28}px system-ui, sans-serif`;
    context.fillText(`${isThere ? 'This is' : 'Next stop:'} ${name}`, h * 0.2, h * 0.74, w * 0.92);
  };
}

function createCar() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * CAB, CAR.width).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x7d8791 })
  );
  floor.userData.isFloor = true;
  const ceiling = glow(new THREE.PlaneGeometry(CAR.length, CAR.width).rotateX(Math.PI / 2), {
    color: 0xd9d6ca
  });
  ceiling.position.y = CAR.height - 0.01;
  const lights = [-0.55, 0.55].map((z) => {
    const light = glow(new THREE.PlaneGeometry(9.6, 0.16).rotateX(Math.PI / 2), {
      color: 0xffffff
    });
    light.position.set(0, CAR.height - 0.02, z);
    return light;
  });
  const lamps = [-1, 1].flatMap((end) =>
    [-0.95, 0.95].map((z) => {
      const lamp = glow(new THREE.CircleGeometry(0.13, 16), { color: 0xfff3cf });
      lamp.position.set(end * (HALF_LENGTH + 0.09), 0.72, z);
      lamp.rotation.y = (end * Math.PI) / 2;
      return lamp;
    })
  );
  const panes = glow(new THREE.BoxGeometry(CAR.length, 1, CAR.width + 0.04), {
    color: 0x9ec5ff,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  panes.position.y = 1.45;

  const sign = createSign(1.7, 0.42, 1024);
  const signs = [-1, 1].flatMap((end) =>
    // For who is in it, then for who sees it come
    [
      { x: end * (CAB - 0.04), rotationY: (-end * Math.PI) / 2 },
      { x: end * (HALF_LENGTH + 0.09), rotationY: (end * Math.PI) / 2 }
    ].map(({ x, rotationY }) => {
      const picture = glow(sign.geometry, { map: sign.map });
      picture.position.set(x, 2.22, 0);
      picture.rotation.y = rotationY;
      return picture;
    })
  );

  const leaf = atNight(buildDoorLeaf());
  const leaves = DOORS.flatMap((door) =>
    [-1, 1].flatMap((side) =>
      [-1, 1].map((way) => {
        const part = new THREE.Mesh(leaf.geometry, leaf.material);
        part.position.set(door + (way * DOOR_WIDTH) / 4, 0, side * (HALF_WIDTH + 0.045));
        return { part, way, x: part.position.x, isNorth: side === -1 };
      })
    )
  );
  // One at each end: the other one sleeps
  const drivers = [-1, 1].map((end) => {
    const pigeon = buildPigeon();
    pigeon.scale.setScalar(1.35);
    pigeon.position.set(end * 5.95, 0.72, -0.6);
    pigeon.rotation.y = (-end * Math.PI) / 2;
    return pigeon;
  });
  const inside = new THREE.Group();
  inside.add(
    ...drivers,
    atNight(buildBody(), 1.05),
    floor,
    ceiling,
    ...lights,
    ...lamps,
    panes,
    ...signs,
    ...buildAds(),
    ...leaves.map(({ part }) => part)
  );
  const group = new THREE.Group();
  group.add(inside);
  let said: { text: string; bubble: THREE.Sprite } | null = null;

  return {
    group,
    say(text: string | null) {
      if (text === (said?.text ?? null)) return;
      if (said) {
        inside.remove(said.bubble);
        said.bubble.material.map?.dispose();
        said.bubble.material.dispose();
      }
      said =
        text === null
          ? null
          : {
              text,
              bubble: buildBubble(`🔊 Sir Globington, on the loudspeaker: “${text}”`, ON_SIGN)
            };
      if (!said) return;
      said.bubble.scale.multiplyScalar(0.75);
      // From the loudspeaker, in the west: to be read from the benches
      said.bubble.position.set(-3.6, 1.62, 0);
      inside.add(said.bubble);
    },
    show(stop: Stop, isThere: boolean) {
      sign.show(`${stop}${isThere}`, drawNextStop(stop, isThere));
    },
    open(share: number) {
      const out = THREE.MathUtils.smoothstep(share, 0, 1) * (DOOR_WIDTH / 2 - 0.04);
      for (const { part, way, x, isNorth } of leaves) if (isNorth) part.position.x = x + way * out;
    },
    /** `seconds` stands still for who doesn't want motion */
    sway(seconds: number, share: number) {
      inside.rotation.x = 0.006 * share * Math.sin(seconds * 2.3);
      inside.position.y = 0.006 * share * Math.sin(seconds * 9.1);
    }
  };
}

const [TOP_SPEED, SPEEDING_UP] = [21, 5];
/** In meters, since it left */
function travelled(ridden: number): number {
  const starting = Math.max(SPEEDING_UP - ridden, 0);
  const slowing = Math.max(ridden - (RIDE_SECONDS - SPEEDING_UP), 0);
  return (
    TOP_SPEED * (ridden - SPEEDING_UP / 2 + (starting ** 2 - slowing ** 2) / (2 * SPEEDING_UP))
  );
}

const pick = (n: number) => {
  const mixed = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return mixed - Math.floor(mixed);
};

/** Houses close to the track, over and over. The city far behind them is the one of the house */
function createScenery() {
  const [EVERY, COUNT] = [12, 22];
  const REACH = EVERY * COUNT;
  const { canvas, context } = newCanvas(96, 384);
  context.fillStyle = '#151826';
  context.fillRect(0, 0, 96, 384);
  for (let i = 0; i < 6 * 24; i++) {
    context.fillStyle =
      pick(i) < 0.42 ? ['#ffd58a', '#ffbf6b', '#ffe9c2', '#9fc4ff'][i % 4] : '#1d2133';
    context.fillRect((i % 6) * 16 + 4, Math.floor(i / 6) * 16 + 4, 8, 9);
  }
  const houses = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas) }),
    2 * COUNT
  );
  const poleParts = [
    box([0.16, 6.4, 0.16], [0, 2.2, 2.6], 0x3f4656),
    box([0.1, 0.1, 2.8], [0, 4.6, 1.3], 0x3f4656),
    box([0.3, 0.16, 0.3], [0, 3.1, 2.4], 0xffe0a0)
  ];
  const pole = atNight(poleParts, 1.1);
  const poles = new THREE.InstancedMesh(pole.geometry, pole.material, COUNT / 2);
  for (const part of [houses, poles]) {
    part.frustumCulled = false;
    part.raycast = () => {};
  }
  const tracks = atNight([
    box([260, 0.5, 6.4], [0, RAILS - 0.4, 0], 0x2f3442),
    ...[-3.1, 3.1].map((z) => box([260, 0.7, 0.16], [0, RAILS + 0.2, z], 0x4a5168)),
    box([260, 0.04, 0.04], [0, 4.4, 0], 0x565e70)
  ]);
  const group = place(ORIGIN, [houses, poles, tracks]);
  setLayer(group, DETAILS_LAYER);
  const at = new THREE.Object3D();
  const wrap = (x: number) => ((((x + REACH / 2) % REACH) + REACH) % REACH) - REACH / 2;
  return {
    group,
    /** `meters` towards the east */
    update(meters: number) {
      for (let i = 0; i < 2 * COUNT; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const height = 34 + 9 * pick(i);
        at.position.set(
          wrap(Math.floor(i / 2) * EVERY - meters),
          height / 2 - 38,
          side * (11 + 5 * pick(i + 0.5))
        );
        at.scale.set(EVERY - 1.5 - 3 * pick(i + 0.3), height, 8);
        at.updateMatrix();
        houses.setMatrixAt(i, at.matrix);
      }
      at.scale.setScalar(1);
      for (let i = 0; i < COUNT / 2; i++) {
        at.position.set(wrap(i * 2 * EVERY - meters), 0, 0);
        at.updateMatrix();
        poles.setMatrixAt(i, at.matrix);
      }
      houses.instanceMatrix.needsUpdate = poles.instanceMatrix.needsUpdate = true;
    }
  };
}

/** On rails, from the middle of the edge of a platform */
function buildTrack(from: number, to: number): THREE.Object3D[] {
  const [x, length] = [(from + to) / 2, to - from];
  return [
    ...[-0.72, 0.72].map((z) => box([length, 0.12, 0.08], [x, RAILS, 1.5 + z], 0x9aa1ac)),
    ...Array.from({ length: Math.ceil(length / 0.9) }, (_, i) =>
      box([0.28, 0.08, 2.3], [from + (i + 0.5) * 0.9, RAILS - 0.08, 1.5], 0x4a3a2e)
    )
  ];
}

function tilesTexture(color: string, lines: string): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  context.fillStyle = lines;
  context.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    context.fillStyle = color;
    context.fillRect((i % 4) * 64 + 2, Math.floor(i / 4) * 64 + 2, 60, 60);
    context.fillStyle = `rgb(0 0 0 / ${0.09 * pick(i)})`;
    context.fillRect((i % 4) * 64 + 2, Math.floor(i / 4) * 64 + 2, 60, 60);
  }
  return repeated(canvas);
}

export function buildTiles(rects: Rect[], size: number, color: string, lines: string): THREE.Mesh {
  const floor = new THREE.Mesh(
    flatGeometry(rects, size),
    new THREE.MeshStandardMaterial({ map: tilesTexture(color, lines), roughness: 0.75 })
  );
  floor.userData.isFloor = true;
  return floor;
}

/** Two slopes of round tiles, from `north` to `south` */
function buildTiledRoof(left: number, right: number, north: number, south: number, y: number) {
  const [KAWARA, RIDGE] = [0x39465a, 0x2a3342];
  const [middle, half] = [(north + south) / 2, (south - north) / 2 + 0.3];
  const [angle, length] = [Math.atan2(0.75, half), Math.hypot(0.75, half)];
  const [x, width] = [(left + right) / 2, right - left];
  return [
    ...[-1, 1].map((side) => {
      const slope = new THREE.Group();
      slope.position.set(x, y + 0.375, middle + (side * half) / 2);
      slope.rotation.x = side * angle;
      slope.add(
        box([width, 0.08, length], [0, 0, 0], KAWARA),
        ...Array.from({ length: Math.floor(width / 0.36) + 1 }, (_, i) =>
          box([0.12, 0.07, length], [i * 0.36 - width / 2, 0.06, 0], RIDGE)
        ),
        box([width + 0.1, 0.12, 0.1], [0, 0, (side * length) / 2], RIDGE)
      );
      return slope;
    }),
    box([width + 0.3, 0.2, 0.3], [x, y + 0.84, middle], RIDGE)
  ];
}

/** Of a station, as in Japan: where we are, with what's next on both sides */
function buildStationName(stop: Stop): THREE.Object3D[] {
  const { canvas, context } = newCanvas(1024, 440);
  const { name, japanese } = STOP_NAMES[stop];
  const next = STOP_NAMES[stop === 'house' ? 'mall' : 'house'];
  context.fillStyle = '#fbfaf5';
  context.fillRect(0, 0, 1024, 440);
  context.textAlign = 'center';
  context.fillStyle = '#1c1917';
  context.font = `900 128px ${JAPANESE}`;
  context.fillText(japanese, 512, 150, 960);
  context.font = '700 56px system-ui, sans-serif';
  context.fillText(name, 512, 228, 960);
  context.fillStyle = '#c8432b';
  context.fillRect(0, 262, 1024, 52);
  context.beginPath();
  // Towards the other one
  const way = stop === 'house' ? 1 : -1;
  context.moveTo(512 + way * 512, 288);
  context.lineTo(512 + way * 440, 236);
  context.lineTo(512 + way * 440, 340);
  context.fill();
  context.fillStyle = '#44403c';
  context.font = `600 44px ${JAPANESE}`;
  context.textAlign = way === 1 ? 'right' : 'left';
  context.fillText(`${next.japanese} · ${next.name}`, 512 + way * 480, 392, 960);
  const board = glow(new THREE.PlaneGeometry(2.4, 1.03), { map: canvasTexture(canvas) });
  board.position.z = 0.04;
  return [board, box([2.5, 1.13, 0.05], [0, 0, 0], 0x4b5563)];
}

const minutes = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

/** Hangs over a platform, read from both of its ends */
function createDepartures(stop: Stop) {
  const other = STOP_NAMES[stop === 'house' ? 'mall' : 'house'];
  const sign = createSign(1.9, 0.62, 768);
  const pictures = [-1, 1].map((side) => {
    const picture = glow(sign.geometry, { map: sign.map });
    picture.position.x = side * 0.07;
    picture.rotation.y = (side * Math.PI) / 2;
    return picture;
  });
  return {
    parts: [
      ...pictures,
      box([0.12, 0.72, 2], [0, 0, 0], DARK),
      ...[-0.7, 0.7].map((z) => box([0.03, 0.6, 0.03], [0, 0.6, z], DARK))
    ],
    update(now: ReturnType<typeof timetable>) {
      const { isThere, seconds } = waitAt(stop, now);
      const time = minutes(Math.ceil(seconds));
      sign.show(`${isThere}${time}`, (context, w, h) => {
        context.fillStyle = '#0d1013';
        context.fillRect(0, 0, w, h);
        context.font = `700 ${h * 0.23}px ${JAPANESE}`;
        context.fillStyle = '#7ee787';
        context.fillText(`普通 Local`, h * 0.12, h * 0.22);
        context.fillStyle = '#ffb347';
        context.fillText(`${other.japanese} ${other.name}`, h * 0.12, h * 0.52, w * 0.94);
        const isClose = !isThere && seconds < 10;
        context.fillStyle = isThere || isClose ? '#ff6b57' : '#f5f5f4';
        context.fillText(
          isThere
            ? `Leaves in ${time}`
            : isClose
              ? 'まもなく Arriving, stand back'
              : `Arrives in ${time}`,
          h * 0.12,
          h * 0.82,
          w * 0.94
        );
      });
    }
  };
}

/** `drinks` are its colors */
export function buildVending(body: number, drinks: number): THREE.Object3D[] {
  const { canvas, context } = newCanvas(256, 384);
  context.fillStyle = '#eef6ff';
  context.fillRect(0, 0, 256, 384);
  const COLORS = ['#dc2626', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#1c1917'];
  for (let i = 0; i < 18; i++) {
    const [x, y] = [(i % 6) * 40 + 12, Math.floor(i / 6) * 92 + 16];
    context.fillStyle = COLORS[(i * 3 + drinks) % COLORS.length];
    context.fillRect(x, y, 26, 54);
    context.fillStyle = '#ffffff';
    context.fillRect(x, y + 18, 26, 12);
    context.fillStyle = i % 6 < 4 ? '#ef4444' : '#3b82f6';
    context.fillRect(x, y + 62, 26, 12);
  }
  context.fillStyle = '#1c1917';
  context.font = `700 30px ${JAPANESE}`;
  context.textAlign = 'center';
  context.fillText('つめた〜い', 128, 332);
  context.font = '600 22px system-ui, sans-serif';
  context.fillText('out of order, mostly', 128, 366, 240);
  const front = glow(new THREE.PlaneGeometry(0.88, 1.3), { map: canvasTexture(canvas) });
  front.position.set(0, 1.15, 0.765);
  return [
    front,
    mergeBoxes([
      box([1, 1.95, 0.74], [0, 0.975, 0.38], body),
      box([0.7, 0.2, 0.03], [0, 0.28, 0.76], DARK)
    ])
  ];
}

export function buildTicketGate(): THREE.Object3D[] {
  return [
    box([1.1, 0.95, 0.2], [0, 0.475, 0], 0xd5d9e0),
    box([1.14, 0.05, 0.24], [0, 0.97, 0], 0x4b5563),
    ...[-0.38, 0.38].map((x) => box([0.2, 0.02, 0.16], [x, 1.005, 0], 0x3b82f6))
  ];
}

/** A platform with its roof, its boards and its track. `track` is how far that goes on both sides */
export function createStation(
  stop: Stop,
  { left, right, north, south }: Rect,
  pillars: { x: number; z: number }[],
  board: Omit<Spot, 'y'>,
  track: [number, number]
) {
  const { x: stopX } = TRAIN_STOPS[stop];
  // Everything is around where the train stops, from the edge
  const [west, east, depth] = [left - stopX, right - stopX, south - north];
  const [x, width] = [(west + east) / 2, east - west];
  const ROOF = 3.35;
  const solid = [
    box([width, 0.9, 0.2], [x, -0.46, -0.1], 0x8b8f96),
    box([width, 0.5, depth], [x, -0.36, -depth / 2], 0x5b5f68),
    box([width, 0.014, 0.12], [x, 0.007, -0.07], 0xf5f5f4),
    // Nobody should wait beyond it, everyone does
    box([width, 0.02, 0.32], [x, 0.01, -0.95], YELLOW),
    ...buildTiledRoof(west - 0.2, east + 0.2, -depth + 0.1, 0.25, ROOF),
    ...pillars.flatMap(({ x, z }) => [
      box([0.2, ROOF, 0.2], [x - stopX, ROOF / 2, z - south], 0x7a2f22),
      box([0.14, 0.14, depth - 0.3], [x - stopX, ROOF - 0.05, -depth / 2 + 0.1], 0x7a2f22)
    ]),
    box([width, 0.16, 0.14], [x, ROOF - 0.05, -0.2], 0x7a2f22),
    ...buildTrack(...track)
  ];
  const lights = pillars.slice(1).map(({ x: pillar }, i) => {
    const light = glow(new THREE.BoxGeometry(2.6, 0.06, 0.16), { color: 0xfff6df });
    light.position.set((pillar + pillars[i].x) / 2 - stopX, ROOF - 0.2, -depth / 2);
    return light;
  });
  const departures = createDepartures(stop);
  const [middle] = pillars.slice(Math.floor(pillars.length / 2));
  const group = place({ x: stopX, y: 0, z: south, rotationY: 0 }, [
    mergeBoxes(solid),
    ...lights,
    place({ x: middle.x - stopX, y: 2.15, z: middle.z - south + 0.16, rotationY: 0 }, [
      ...buildStationName(stop)
    ]),
    place(
      { x: board.x - stopX, y: 2.62, z: board.z - south, rotationY: board.rotationY },
      departures.parts
    )
  ]);
  return { group, update: departures.update };
}

/** East of the terrace */
function createHouseStation() {
  const [middle, width] = [
    (STATION_GATE.north + STATION_GATE.south) / 2,
    STATION_GATE.south - STATION_GATE.north
  ];
  const station = createStation(
    'house',
    STATION,
    STATION_PILLARS,
    { x: 25.6, z: 18.7, rotationY: 0 },
    // From its end to where the train is out of sight
    [-7.6, 160]
  );
  const street = -42;
  const viaduct = atNight(
    [
      box([168, 0.5, 3.8], [106, RAILS - 0.36, 22.9], 0x3a4050),
      ...[-1.85, 1.85].map((z) => box([168, 0.4, 0.12], [106, RAILS, 22.9 + z], 0x4a5168)),
      ...[24, 31, 57, 83, 109, 135, 161, 187].flatMap((x) => [
        box([1.3, RAILS - street, 1.3], [x, (RAILS + street) / 2 - 0.5, 22.9], 0x34394a),
        box([1.8, 0.8, 3.6], [x, RAILS - 0.9, 22.9], 0x34394a)
      ]),
      ...Array.from({ length: 12 }, (_, i) =>
        box([0.3, 0.3, 0.3], [46 + i * 13, -0.5, 24.75], 0xffd08a)
      ),
      // The end of the line
      box([0.3, 0.9, 2.2], [22.2, RAILS + 0.5, 22.9], RED),
      box([0.34, 0.25, 2.3], [22.2, RAILS + 0.75, 22.9], 0xf5f5f4)
    ],
    0.95
  );
  const { canvas, context } = newCanvas(1024, 200);
  context.fillStyle = '#7a2f22';
  context.fillRect(0, 0, 1024, 200);
  context.fillStyle = '#fff4dc';
  context.textAlign = 'center';
  context.font = `900 92px ${JAPANESE}`;
  context.fillText('映画館前駅', 512, 106);
  context.font = '700 52px system-ui, sans-serif';
  context.fillText('Station · trains to the mall', 512, 172, 980);
  const sign = glow(new THREE.PlaneGeometry(width, (width * 200) / 1024), {
    map: canvasTexture(canvas)
  });
  sign.position.set(STATION.left - 0.09, 2.78, middle);
  sign.rotation.y = -Math.PI / 2;
  const group = place(ORIGIN, [
    station.group,
    viaduct,
    sign,
    buildTiles([STATION], 1.6, '#a7a39a', '#7d7970'),
    mergeBoxes([
      ...[STATION_GATE.north, STATION_GATE.south].map((z) =>
        box([0.18, 3.3, 0.18], [STATION.left, 1.65, z], 0x7a2f22)
      ),
      box([0.16, 0.98, width + 0.1], [STATION.left, 2.78, middle], 0x5f2218),
      ...TICKET_GATES.map(({ x, z }) => place({ x, y: 0, z, rotationY: 0 }, buildTicketGate())),
      ...STATION_BENCHES.map((spot) => place(spot, buildBench())),
      box([STATION.right - STATION.left, 0.06, 0.06], [30, 1.05, STATION.north + 0.06], WOOD)
    ]),
    place(STATION_VENDING, buildVending(0xc8432b, 0))
  ]);
  return { group, update: station.update };
}

/** `mall` is its station, which is in the group of the mall */
export function createTrain(mall: { update: (now: ReturnType<typeof timetable>) => void }) {
  const house = createHouseStation();
  const car = createCar();
  const scenery = createScenery();
  const group = place(ORIGIN, [house.group, car.group, scenery.group]);
  for (const { group } of [car, scenery])
    group.traverse((part) => {
      if (!part.userData.isFloor) part.raycast = () => {};
    });

  return {
    group,
    /**
     * `from` is where we look from, null where it can't be seen. Returns where the city is while we
     * ride
     */
    update(clock: number, from: Stop | 'ride' | null, isStill: boolean) {
      const now = timetable(clock);
      const { place: at, openness, ridden, isStopped } = now;
      house.group.visible = from === 'house';
      if (from === 'house') house.update(now);
      if (from === 'mall') mall.update(now);
      const isRiding = from === 'ride' && !isStopped;
      const distance = from === 'house' || from === 'mall' ? distanceFrom(from, now) : null;
      const stop = from === 'mall' ? TRAIN_STOPS.mall : TRAIN_STOPS.house;
      car.group.visible = isRiding || distance !== null;
      scenery.group.visible = isRiding;
      if (isRiding) car.group.position.set(at.x, 0, at.z);
      else if (distance !== null) car.group.position.set(stop.x + distance, 0, stop.z);
      car.open(openness);
      car.show(isStopped ? now.from : now.to, isStopped);
      car.say(isRiding ? announcementAt(now) : null);
      const moving = isStill ? 0 : Math.min(ridden, RIDE_SECONDS - ridden, 4) / 4;
      car.sway(isRiding ? clock % 3600 : 0, isRiding ? moving : 0);
      if (!isRiding) return null;
      const way = now.to === 'mall' ? 1 : -1;
      const meters = isStill ? 0 : way * travelled(ridden);
      scenery.group.position.set(at.x, 0, at.z);
      scenery.update(meters);
      // Slower: it's far
      return { x: at.x - TRAIN_STOPS.house.x - meters * 0.08, z: at.z - TRAIN_STOPS.house.z };
    }
  };
}
