// What moves in the city around the house: a train, a drive-in, a doner in the sky, and what Sir
// Globington would rather not talk about. Only depends on the clock, so everyone sees the same
import * as THREE from 'three';
import { buildDoner } from './accessories';
import {
  box,
  canvasTexture,
  DETAILS_LAYER,
  fitText,
  LINE_HEIGHT,
  mergeBoxes,
  newCanvas,
  setLayer
} from './furniture';
import { cylinder, glow, place, POSTERS } from './living-room';

const STREET = -42;
const EMOJIS = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

/** From 0 to 1, always the same for a number */
function random(n: number): number {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** What happens for `lasts` seconds at the end of every `every`: for how long already, or null */
function during(clock: number, { every, lasts }: { every: number; lasts: number }) {
  const seconds = (clock % every) - (every - lasts);
  return seconds >= 0 ? seconds : null;
}

const PIGEON_VISIT = { every: 3 * 3600, lasts: 600 };
const UFO_VISIT = { every: 50 * 60, lasts: 40 };
export const isPigeonOut = (clock: number) => during(clock, PIGEON_VISIT) !== null;
export const isUfoOut = (clock: number) => during(clock, UFO_VISIT) !== null;

/** What the butler has to say about it */
export const cityLines = (clock: number): string[] => [
  ...(isPigeonOut(clock)
    ? [
        'There is no pigeon on that tower. There never was.',
        'If one does see something large and grey in the east, one is mistaken. It is weather.'
      ]
    : []),
  ...(isUfoOut(clock) ? ['That was the moon. The moon does sometimes borrow a doner.'] : [])
];

/** Merged and lit by itself: the lamps of the house are too far away. Darker towards the ground */
export function atNight(parts: THREE.Object3D[], brightness = 1) {
  const { geometry, material } = mergeBoxes(parts);
  material.dispose();
  const { normal, color } = geometry.attributes;
  for (let i = 0; i < color.count; i++) {
    const shade =
      brightness * (0.72 + 0.28 * normal.getY(i) + 0.1 * normal.getX(i) - 0.06 * normal.getZ(i));
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

/** Light in the air */
const shine = (geometry: THREE.BufferGeometry, material: THREE.MeshBasicMaterialParameters) =>
  glow(geometry, {
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    ...material
  });

export function createCityLife() {
  const train = createTrain();
  const driveIn = createDriveIn();
  const blimp = createBlimp();
  const ufo = createUfo();
  const pigeon = createPigeon();
  const clouds = createClouds();
  const star = createShootingStar();
  const near = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
    buildTrack(),
    train.group,
    driveIn.group
  ]);
  const far = place({ x: 0, y: 0, z: 0, rotationY: 0 }, [
    clouds.mesh,
    star.mesh,
    blimp.group,
    ufo.saucer,
    ufo.beam,
    ufo.doner,
    pigeon.group
  ]);
  for (const group of [near, far]) {
    group.traverse((part) => (part.raycast = () => {}));
    // The floor of the house is too blurry to mirror any of it
    setLayer(group, DETAILS_LAYER);
  }
  return {
    /** Next to the terrace: only seen from there */
    near,
    /** Seen from every floor */
    far,
    /** In `far`, around their middle: they'd look flat where the city is squashed */
    upright: [blimp.group, ufo.saucer, ufo.doner],
    /** `clock` is in seconds, `news` is what the doner in the sky says between its own lines */
    update(clock: number, news: string[]) {
      if (near.visible) {
        train.update(clock);
        driveIn.update(clock);
      }
      blimp.update(clock, news);
      ufo.update(clock);
      pigeon.update(clock);
      clouds.update(clock);
      star.update(clock);
    },
    /** What `disposeGroup` leaves out, for who disposes of the groups */
    dispose: blimp.dispose
  };
}

const TRACK = { y: -7, z: 75, reach: 225 };
const CARS = 6;
const CAR = { length: 11, every: 11.6, height: 3, width: 2.8 };
const TRAIN_LENGTH = CARS * CAR.every;
const TRAIN_SPEED = 24;
const TRAIN_RUN = { every: 180, lasts: (2 * TRACK.reach - TRAIN_LENGTH) / TRAIN_SPEED };

function buildTrack() {
  const { y, z, reach } = TRACK;
  const IRON = 0x34394a;
  const pillars = Array.from({ length: 17 }, (_, i) => 5 + (i - 8) * 26).flatMap((x) => [
    box([1.4, y - STREET, 1.4], [x, (y + STREET) / 2, z], IRON),
    box([1.8, 1, 6], [x, y - 1.1, z], IRON),
    // Little lamps, for the track to be seen between two trains
    ...[-2.9, 2.9].map((side) => box([0.4, 0.4, 0.4], [x, y + 0.4, z + side], 0xffd08a))
  ]);
  return atNight([
    box([2 * reach, 0.6, 5.6], [0, y - 0.3, z], IRON),
    ...[-2.8, 2.8].map((side) => box([2 * reach, 0.5, 0.15], [0, y + 0.25, z + side], 0x4a5168)),
    ...pillars
  ]);
}

function createTrain() {
  const { length, every, height, width } = CAR;
  const [STEEL, STRIPE, LIT] = [0x8a94a8, 0xff3d9a, 0xffe2a6];
  const cars = Array.from({ length: CARS }, (_, i) => {
    const x = (i - (CARS - 1) / 2) * every;
    return [
      box([length, height, width], [x, height / 2 + 0.5, 0], STEEL),
      box([length + 0.02, 0.3, width + 0.04], [x, 1.1, 0], STRIPE),
      box([length - 1, 0.25, width - 0.6], [x, height + 0.6, 0], 0x4b5263),
      ...[-4, -2, 0, 2, 4].map((at) => box([1.4, 1.1, width + 0.06], [x + at, 2.35, 0], LIT))
    ];
  }).flat();
  const front = TRAIN_LENGTH / 2 - 0.3;
  // Black adds nothing: it fades out away from the train
  const cone = new THREE.ConeGeometry(3, 26, 16, 1, true);
  const fade = Array.from({ length: cone.attributes.position.count }, (_, i) =>
    Array(3).fill(cone.attributes.position.getY(i) > 0 ? 1 : 0)
  );
  cone.setAttribute('color', new THREE.Float32BufferAttribute(fade.flat(), 3));
  const beam = shine(cone, { color: 0xfff1c4, opacity: 0.35, vertexColors: true });
  // Its tip is on the train
  beam.rotation.z = Math.PI / 2;
  beam.position.set(front + 13, 1.4, 0);
  const group = place({ x: 0, y: TRACK.y, z: TRACK.z, rotationY: 0 }, [
    atNight(
      [
        ...cars,
        ...[-0.9, 0.9].flatMap((z) => [
          box([0.1, 0.45, 0.45], [front, 1.3, z], 0xffffff),
          box([0.1, 0.35, 0.35], [-front, 1.3, z], 0xff2a2a)
        ])
      ],
      1.25
    ),
    beam
  ]);
  return {
    group,
    update(clock: number) {
      const seconds = during(clock, TRAIN_RUN);
      group.visible = seconds !== null;
      if (seconds === null) return;
      // The next one comes back
      const way = Math.floor(clock / TRAIN_RUN.every) % 2 === 0 ? 1 : -1;
      group.position.x = way * (TRAIN_LENGTH / 2 - TRACK.reach + seconds * TRAIN_SPEED);
      group.rotation.y = way === 1 ? 0 : Math.PI;
    }
  };
}

const ROOF = { x: 57, y: -6, z: 36 };
const FILM = { width: 14, height: 7.875 };
const TRAILER_SECONDS = 14;
const FRAMES_PER_SECOND = 5;
type Trailer = (typeof POSTERS)[number];
const TRAILERS: Trailer[] = [
  {
    emoji: '👋',
    title: 'THE SLAPFATHER',
    tagline: 'An offer you cannot tuck',
    colors: ['#1c1917', '#b91c1c']
  },
  {
    emoji: '🐦',
    title: 'GONE WITH THE PIGEON',
    tagline: 'Frankly, my dear, coo',
    colors: ['#7c2d12', '#fbbf24']
  },
  {
    emoji: '🍟',
    title: 'AIR FRYER FORCE ONE',
    tagline: 'Get off my basket',
    colors: ['#0c4a6e', '#f97316']
  },
  {
    emoji: '🛗',
    title: 'THE ELEVATOR',
    tagline: 'It goes down. That is the whole film.',
    colors: ['#111827', '#6366f1']
  }
];
const PROMISES = [
  'THIS SUMMER, PROBABLY',
  'FROM THE COUSIN OF A DIRECTOR',
  'IN A WORLD WITHOUT SAUCE',
  'BASED ON TRUE LORE'
];
const VERDICTS = [
  '“I was there.” · Sir Globington',
  '“Longer than the book.” · The bossman',
  '“Coo.” · The pigeon',
  '★☆☆☆☆ · Everyone'
];

/** On the roof east of the terrace */
function createDriveIn() {
  const { canvas, context } = newCanvas(640, 360);
  const texture = canvasTexture(canvas);
  const film = glow(new THREE.PlaneGeometry(FILM.width, FILM.height), { map: texture });
  const y = 1.6 + FILM.height / 2;
  film.position.set(8, y, 0);
  film.rotation.y = -Math.PI / 2;
  const PAINTS = [0xb91c1c, 0x1d4ed8, 0xd9d4c7, 0x15803d, 0xca8a04, 0x7e22ce];
  // They all look at the film, and one was too late for a good place
  const cars = [-7, -2.2, 2.6].flatMap((x, row) =>
    [-6.6, -3.3, 0, 3.3, 6.6]
      .filter((_, i) => (row * 5 + i) % 7 !== 3)
      .map((z, i) =>
        place({ x, y: 0, z, rotationY: 0.1 * (random(row * 5 + i) - 0.5) }, [
          box([3.6, 0.65, 1.7], [0, 0.6, 0], PAINTS[(row * 4 + i) % PAINTS.length]),
          box([1.9, 0.55, 1.5], [-0.2, 1.2, 0], 0x1b2233),
          box([1.7, 0.08, 1.45], [-0.2, 1.5, 0], PAINTS[(row * 4 + i) % PAINTS.length]),
          box([3, 0.3, 1.8], [0, 0.18, 0], 0x0b0c10),
          ...[-0.6, 0.6].map((side) => box([0.06, 0.18, 0.3], [-1.81, 0.7, side], 0xff3b30))
        ])
      )
  );
  const FRAME = 0x2a2d3a;
  const group = place({ ...ROOF, rotationY: 0 }, [
    atNight([
      box([0.3, FILM.height + 0.6, FILM.width + 0.6], [8.2, y, 0], FRAME),
      ...[-5, 0, 5].map((z) => box([0.5, 1.6, 0.5], [8.2, 0.8, z], FRAME)),
      ...cars,
      // Popcorn
      box([1.6, 2, 2.2], [-7.6, 1, 8.2], 0xdc2626),
      box([1.8, 0.3, 2.4], [-7.6, 2.1, 8.2], 0xfff3d6)
    ]),
    film
  ]);

  let frame: number | null = null;
  return {
    group,
    update(clock: number) {
      const now = Math.floor(clock * FRAMES_PER_SECOND);
      if (now === frame) return;
      frame = now;
      drawTrailer(context, now / FRAMES_PER_SECOND);
      texture.needsUpdate = true;
    }
  };
}

function drawTrailer(context: CanvasRenderingContext2D, clock: number) {
  const trailers = [...TRAILERS, ...POSTERS];
  const index = Math.floor(clock / TRAILER_SECONDS);
  const seconds = clock % TRAILER_SECONDS;
  const { emoji, title, tagline, colors } = trailers[index % trailers.length];
  const write = (text: string, size: number, color: string, y: number) => {
    context.fillStyle = color;
    const font = 'Georgia, serif';
    const { lines, fontSize } = fitText(context, text, {
      font,
      maxWidth: 580,
      maxHeight: size * 2.6,
      fontSizes: [size, 20]
    });
    context.font = `700 ${fontSize}px ${font}`;
    const first = y - ((lines.length - 1) / 2) * fontSize * LINE_HEIGHT;
    lines.forEach((line, i) =>
      context.fillText(line, 320, first + i * fontSize * LINE_HEIGHT, 600)
    );
  };
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#08080c';
  context.fillRect(0, 0, 640, 360);
  if (seconds < 3) return write(PROMISES[index % PROMISES.length], 50, '#f5e6c8', 180);
  if (seconds > 11) {
    write(title, 50, '#ffffff', 130);
    return write(VERDICTS[index % VERDICTS.length], 30, '#fcd34d', 260);
  }

  const gradient = context.createLinearGradient(0, 0, 0, 360);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(1, colors[1]);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 640, 360);
  // Crosses the picture, then comes at the audience
  const isClose = seconds > 7;
  const size = isClose ? 90 + (seconds - 7) * 40 : 110;
  context.font = `${size}px ${EMOJIS}`;
  context.save();
  context.translate(
    isClose ? 320 : (seconds - 3) * 190 - 60,
    isClose ? 140 : 150 - 50 * Math.abs(Math.sin(seconds * 4))
  );
  context.rotate(Math.sin(seconds * 5) * 0.25);
  context.fillText(emoji, 0, 0);
  context.restore();
  write(isClose ? tagline : title, isClose ? 36 : 46, '#ffffff', 295);
}

const LAP = { x: 5, y: 24, z: 15, radius: 60, seconds: 300 };
const TICKER = { width: 24, height: 3.4 };
const TICKER_PIXELS = { width: 4096, height: 64 };
const TICKER_SPEED = 95;
const SEPARATOR = '   ★   ';
const HOUSE_LINES = [
  "BOSSMAN'S DONER: OPEN ALL NIGHT, EVERY NIGHT",
  'THIS IS NOT AN AIRSHIP. IT IS A DONER',
  'THE SLAP & TUCK: YOU GET WHAT YOU GET',
  'ASK DORY BEFORE TOUCHING THE AIR FRYER',
  'LOST ON THE STAGE: ONE DIGNITY. NO REWARD'
];

/** A doner as an airship, slowly around the house */
function createBlimp() {
  const { canvas, context } = newCanvas(TICKER_PIXELS.width, TICKER_PIXELS.height);
  const texture = canvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  // As much of the text as the sign has room for
  texture.repeat.x = (TICKER.width / TICKER.height) * (TICKER_PIXELS.height / TICKER_PIXELS.width);
  const signs = [0, Math.PI].map((rotationY) => {
    const sign = glow(new THREE.PlaneGeometry(TICKER.width, TICKER.height), { map: texture });
    sign.position.z = rotationY === 0 ? 7.6 : -7.6;
    sign.rotation.y = rotationY;
    return sign;
  });
  const doner = buildDoner();
  doner.scale.setScalar(100);
  // Lies down, its open end first
  doner.rotation.z = -Math.PI / 2;
  doner.position.x = -7;
  const RED = 0xdc2626;
  const body = atNight(
    [
      doner,
      ...[0, 1, 2, 3].map((i) => {
        const fin = box([4.5, 5, 0.4], [0, 0, 0], RED);
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        fin.position.set(-14.5, 5.4 * Math.cos(angle), 5.4 * Math.sin(angle));
        fin.rotation.x = angle;
        return fin;
      }),
      box([7, 2, 2.6], [1, -8, 0], 0x3f2a1c),
      box([5.8, 0.8, 2.7], [1, -7.8, 0], 0xffe2a6),
      // What the signs are on
      box([TICKER.width + 0.5, TICKER.height + 0.5, 15.1], [0, 0, 0], 0x15161b)
    ],
    1.1
  );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(),
      color: 0xffa04d,
      opacity: 0.3,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  halo.scale.set(64, 44, 1);
  halo.renderOrder = -1;
  const group = place({ x: 0, y: LAP.y, z: 0, rotationY: 0 }, [halo, body, ...signs]);

  let shown: string | null = null;
  function write(news: string[]) {
    const lines = HOUSE_LINES.flatMap((line, i) =>
      news.length > 0 ? [news[i % news.length].toUpperCase(), line] : [line]
    );
    const text = lines.join(SEPARATOR);
    if (text === shown) return;
    shown = text;
    const { width, height } = TICKER_PIXELS;
    context.fillStyle = '#0c0805';
    context.fillRect(0, 0, width, height);
    context.font = '800 46px system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.fillStyle = '#ffb22e';
    // Whole lines only, again and again until it's full
    let x = 0;
    for (let i = 0; ; i++) {
      const line = lines[i % lines.length] + SEPARATOR;
      const length = context.measureText(line).width;
      if (x + length > width) break;
      context.fillText(line, x, height / 2 + 2);
      x += length;
    }
    texture.needsUpdate = true;
  }

  return {
    group,
    update(clock: number, news: string[]) {
      write(news);
      texture.offset.x = ((clock * TICKER_SPEED) / TICKER_PIXELS.width) % 1;
      const angle = ((clock % LAP.seconds) / LAP.seconds) * 2 * Math.PI;
      group.position.set(
        LAP.x + LAP.radius * Math.cos(angle),
        LAP.y + Math.sin(clock * 0.4),
        LAP.z + LAP.radius * Math.sin(angle)
      );
      group.rotation.y = Math.atan2(-Math.cos(angle), -Math.sin(angle));
    },
    dispose() {
      halo.material.map?.dispose();
      halo.material.dispose();
    }
  };
}

export function haloTexture() {
  const { canvas, context } = newCanvas(128, 128);
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgb(255 255 255 / 0.9)');
  gradient.addColorStop(0.5, 'rgb(255 255 255 / 0.3)');
  gradient.addColorStop(1, 'rgb(255 255 255 / 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return canvasTexture(canvas);
}

const UFO = { x: -50, y: 20, z: 80 };
/** In seconds since it came: it's there, the doner is in, and it goes */
const [ARRIVED, STOLEN, LEAVES] = [5, 33, 36];
const DONER_FROM = -9;

function createUfo() {
  const saucer = place({ ...UFO, rotationY: 0 }, [
    atNight(
      [
        cylinder(4.1, 7.5, 1.6, [0, 0.8, 0], 0x9aa5b8),
        cylinder(7.5, 3.4, 1.4, [0, -0.7, 0], 0x6b7487),
        cylinder(1.6, 3.2, 2.2, [0, 2.6, 0], 0x7dffd0),
        ...Array.from({ length: 10 }, (_, i) => {
          const angle = (i / 10) * 2 * Math.PI;
          return box(
            [0.8, 0.8, 0.8],
            [Math.cos(angle) * 7.3, 0, Math.sin(angle) * 7.3],
            [0xff4d6d, 0xffd166, 0x4cc9f0][i % 3]
          );
        })
      ],
      1.3
    )
  ]);
  const height = UFO.y - DONER_FROM;
  const beam = shine(new THREE.CylinderGeometry(2.6, 6.5, height, 24, 1, true), {
    color: 0x7dffb0,
    opacity: 0.22
  });
  beam.position.set(UFO.x, UFO.y - height / 2, UFO.z);
  const doner = atNight([buildDoner()], 1.3);
  // Around its middle
  doner.geometry.translate(0, -0.07, 0);
  doner.geometry.scale(26, 26, 26);

  return {
    saucer,
    beam,
    doner,
    update(clock: number) {
      const seconds = during(clock, UFO_VISIT);
      saucer.visible = seconds !== null;
      beam.visible = seconds !== null && seconds > ARRIVED && seconds < STOLEN;
      doner.visible = beam.visible;
      if (seconds === null) return;
      const away = (1 - Math.min(seconds / ARRIVED, 1)) ** 2;
      const gone = Math.max(seconds - LEAVES, 0) ** 3;
      saucer.position.set(
        UFO.x - away * 120 - gone * 2,
        UFO.y + away * 60 + gone * 1.6 + 0.5 * Math.sin(seconds * 1.7),
        UFO.z + away * 40
      );
      saucer.rotation.y = seconds * 1.6;
      const share = THREE.MathUtils.smoothstep(seconds, ARRIVED + 1, STOLEN);
      doner.position.set(UFO.x, THREE.MathUtils.lerp(DONER_FROM + 2, UFO.y - 3, share), UFO.z);
      doner.rotation.set(0.5 * Math.sin(seconds), seconds * 1.2, 0.4 * Math.cos(seconds * 0.8));
    }
  };
}

/** On the roof of a tower */
const PERCH = { x: 109, y: 18, z: 62 };
const PIGEON_SCALE = 21;
const LANDING_SECONDS = 4;

function createPigeon() {
  const [GREY, DARK, NECK] = [0x8b93a1, 0x4b5260, 0x2f8f7a];
  const head = atNight([
    box([0.16, 0.16, 0.15], [0, -0.02, 0], NECK),
    box([0.13, 0.13, 0.13], [0, 0.1, -0.01], GREY),
    box([0.04, 0.03, 0.07], [0, 0.08, -0.1], 0x1c1917),
    ...[-1, 1].map((side) => box([0.02, 0.03, 0.03], [side * 0.066, 0.12, -0.03], 0xff7a1a))
  ]);
  head.position.set(0, 0.42, -0.14);
  const body = atNight([
    box([0.34, 0.28, 0.42], [0, 0.24, 0], GREY),
    box([0.36, 0.05, 0.4], [0, 0.27, 0.1], DARK),
    ...[-1, 1].map((side) => box([0.05, 0.1, 0.07], [side * 0.08, 0.05, 0], 0xf08a8a))
  ]);
  const group = place({ ...PERCH, rotationY: Math.atan2(PERCH.x - LAP.x, PERCH.z - LAP.z) }, [
    body,
    head
  ]);
  group.scale.setScalar(PIGEON_SCALE);
  return {
    group,
    update(clock: number) {
      const seconds = during(clock, PIGEON_VISIT);
      group.visible = seconds !== null;
      if (seconds === null) return;
      const flight = Math.min(seconds, PIGEON_VISIT.lasts - seconds) / LANDING_SECONDS;
      group.position.y = PERCH.y + 90 * (1 - Math.min(flight, 1)) ** 2;
      // At once, like pigeons do, then still for a while
      const look = (step: number) => (random(step) - 0.5) * 2;
      const step = Math.floor(seconds / 3);
      const turn = Math.min((seconds / 3 - step) * 12, 1);
      head.rotation.y = THREE.MathUtils.lerp(look(step - 1), look(step), turn);
    }
  };
}

const CLOUDS_LAP_SECONDS = 50 * 60;

function createClouds() {
  const [width, height] = [2048, 1024];
  const { canvas, context } = newCanvas(width, height);
  for (let cloud = 0; cloud < 15; cloud++) {
    const seed = cloud * 40;
    const middle = ((cloud + random(seed)) / 15) * width;
    const y = 300 + random(seed + 1) * 150;
    const length = 90 + random(seed + 2) * 170;
    for (let i = 0; i < 16; i++) {
      const along = random(seed + 3 + i) * 2 - 1;
      const radius = (0.35 + 0.65 * (1 - along ** 2)) * length * 0.42;
      const at = middle + along * length;
      // Also on the other side of the seam
      for (const x of [at - width, at, at + width]) {
        context.save();
        context.translate(x, y + (random(seed + 20 + i) - 0.5) * 20);
        context.scale(1, 0.17);
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, 'rgb(150 120 190 / 0.13)');
        gradient.addColorStop(1, 'rgb(150 120 190 / 0)');
        context.fillStyle = gradient;
        context.fillRect(-radius, -radius, 2 * radius, 2 * radius);
        context.restore();
      }
    }
  }
  const texture = canvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  const mesh = glow(new THREE.SphereGeometry(236, 32, 16), {
    map: texture,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false
  });
  // In front of the sky, behind everything else
  mesh.renderOrder = -2;
  return {
    mesh,
    update(clock: number) {
      mesh.rotation.y = ((clock % CLOUDS_LAP_SECONDS) / CLOUDS_LAP_SECONDS) * 2 * Math.PI;
    }
  };
}

const STAR = { every: 40, lasts: 1.1 };

function createShootingStar() {
  const { canvas, context } = newCanvas(128, 8);
  const gradient = context.createLinearGradient(0, 0, 128, 0);
  gradient.addColorStop(0, 'black');
  gradient.addColorStop(1, 'white');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 8);
  const mesh = shine(new THREE.PlaneGeometry(30, 0.5), { map: canvasTexture(canvas) });
  return {
    mesh,
    update(clock: number) {
      const seconds = during(clock, STAR);
      mesh.visible = seconds !== null;
      if (seconds === null) return;
      const index = Math.floor(clock / STAR.every);
      const share = seconds / STAR.lasts;
      mesh.position.setFromSphericalCoords(
        228,
        Math.PI / 2 - 0.5 - 0.35 * random(index),
        random(index + 0.5) * 2 * Math.PI
      );
      mesh.lookAt(0, 0, 0);
      mesh.rotateZ(-0.35 - 0.4 * random(index + 0.25));
      mesh.translateX((share - 0.5) * 90);
      mesh.material.opacity = Math.sin(share * Math.PI);
    }
  };
}
