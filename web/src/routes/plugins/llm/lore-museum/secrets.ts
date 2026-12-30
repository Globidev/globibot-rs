/**
 * The secrets of the house: each is one of `SECRETS` below, by number. A new one goes at the end,
 * also in `secrets.rs` of the llm plugin, which counts who found what and has the riddles. Nothing
 * here says that something is one: buttons only say what they do. Where they are is in
 * `secret-spots.ts`, what they look like in `secret-things.ts`
 */
import * as THREE from 'three';
import { buildBubble, buildEmote } from './character';
import { STREET } from './skyline';
import { floorAt, type Floor } from './floors';
import { DETAILS_LAYER, disposeGroup, setLayer } from './furniture';
import { glow, place } from './living-room';
import type { OrdersNow } from './orders';
import type { SecretNews } from './secrets-card';
import {
  asksWhy,
  AT_CUPBOARD,
  BLIND,
  CLOSET,
  CLOSET_CODE,
  FILM,
  FILM_PLACE,
  FILMS,
  followSigns,
  GARDEN_DOOR,
  isClose,
  OFFICE,
  PIGEON_HOME,
  PLAQUE,
  seesStreet,
  SIGNS,
  signsWithNext,
  STAND_STILL_SECONDS,
  stillFor,
  TAPE,
  TELESCOPE,
  TILE,
  truckAt
} from './secret-spots';
import {
  playChoir,
  playClatter,
  playClick,
  playCreak,
  playHonk,
  playKnock,
  playSadTrombone,
  playSparkle
} from './secret-sounds';
import {
  buildBlind,
  buildCharm,
  buildCleanTile,
  buildCloset,
  buildFilm,
  buildGardenDoor,
  buildGardenSigns,
  buildGoldenDoner,
  buildOffice,
  buildPlaque,
  buildShrine,
  buildSoldPlaque,
  buildTape,
  buildTapeMeasure,
  buildTruck
} from './secret-things';

type Point = { x: number; z: number };
type Position = { x: number; y: number; z: number };

type State = {
  /** Whether the plugin knows about them: without it nothing here happens */
  isOn: boolean;
  own: Point;
  /** Of the page's visitor, null while they aren't connected */
  ownId: number | null;
  isCrouching: boolean;
  isRiding: boolean;
  /** Null when he isn't there */
  bossman: Point | null;
  orders: OrdersNow | null;
  /** Since the last time */
  news: SecretNews[];
  /** Of a visitor, also ours. Null when we don't see them */
  placeOf: (id: number) => Point | null;
  /** Who is on the plaque */
  honoured: string[];
};
type Callbacks = {
  /** By number, from 1 */
  find: (secret: number) => void;
  onpanel: (panel: SecretPanel) => void;
  /** Faster for some seconds, like after a meal */
  energize: (seconds: number) => void;
};
export type SecretPanel = 'padlock' | 'telescope';

type Tools = Callbacks & {
  /** One line after the other, in a bubble. `where` is asked for with every frame */
  say: (lines: string[], where: () => Position) => void;
  /** Without a floor: things that follow us */
  loose: THREE.Group;
};
type Secret = {
  parts: { floor: Floor; group: THREE.Object3D }[];
  /** It's there, shut, even when the plugin doesn't know about secrets */
  isFurniture?: boolean;
  /** What E does here, null for nothing */
  reach?: (own: Point) => string | null;
  act?: () => void;
  update?: (seconds: number, state: State) => void;
  /** We wrote something in the house, or sent an emote */
  heard?: (text: string) => void;
  emoted?: (emote: string) => void;
};

/** From where it is to where it goes, the same at any frame rate */
const ease = (from: number, to: number, seconds: number, speed = 5) =>
  to + (from - to) * Math.exp(-speed * seconds);
const ZERO = { x: 0, y: 0, z: 0, rotationY: 0 };

const CAT_SECONDS = 60;
function createShrine({ find, loose }: Tools) {
  const { group, door } = buildShrine();
  let isOpen = false;
  let bowing = 0;
  let wasDown = false;
  let blessed = 0;
  let isAt = false;
  // It hangs in the air around who was here
  const air = new THREE.Group();
  const motes = Array.from({ length: 14 }, () =>
    glow(new THREE.SphereGeometry(0.014, 6, 4), {
      color: 0x9fe04a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    })
  );
  air.add(...motes);
  loose.add(air);
  const secret: Secret = {
    parts: [{ floor: 'house', group }],
    isFurniture: true,
    reach: (own) =>
      isClose(own, AT_CUPBOARD, 0.95) ? (isOpen ? 'Bow' : 'Open the cupboard') : null,
    act() {
      if (isOpen) bowing = 1.8;
      else {
        isOpen = true;
        playCreak();
      }
    },
    update(seconds, { own, isCrouching }) {
      isAt = isClose(own, AT_CUPBOARD, 0.95);
      if (!isClose(own, AT_CUPBOARD, 3)) isOpen = false;
      bowing = isAt ? Math.max(bowing - seconds, 0) : 0;
      const isDown = isAt && isOpen && (bowing > 0 || isCrouching);
      if (isDown && !wasDown) {
        blessed = CAT_SECONDS;
        playChoir();
        find(1);
      }
      wasDown = isDown;
      // Never quite shut
      door.rotation.y = ease(door.rotation.y, isOpen ? -1.9 : -0.28, seconds);
      blessed = Math.max(blessed - seconds, 0);
      air.visible = blessed > 0;
      air.position.set(own.x, 0, own.z);
      motes.forEach((mote, i) => {
        const age = blessed * 0.35 + i * 0.618;
        const angle = i * 2.4 + blessed * 0.3;
        // Down as `blessed` does: they rise
        mote.position.set(Math.cos(angle) * 0.75, 1.9 - (age % 1) * 1.6, Math.sin(angle) * 0.75);
      });
    }
  };
  return { secret, isBowing: () => bowing > 0, isBlessed: () => blessed > 0 };
}

const NOD_SECONDS = 5;
const CHARM_SECONDS = 30;
function createTile({ find, say }: Tools) {
  const charm = buildCharm();
  charm.visible = false;
  const group = place(ZERO, [buildCleanTile(TILE, TILE.size), charm]);
  let last: Point = { x: 0, z: 0 };
  let still = 0;
  let isDone = false;
  // Since it was given
  let age = Infinity;
  const secret: Secret = {
    parts: [{ floor: 'house', group }],
    update(seconds, { own, isRiding }) {
      const isOnTile =
        !isRiding &&
        Math.abs(own.x - TILE.x) < TILE.size / 2 &&
        Math.abs(own.z - TILE.z) < TILE.size / 2;
      still = stillFor(still, Math.hypot(own.x - last.x, own.z - last.z), isOnTile, seconds);
      last = { x: own.x, z: own.z };
      if (!isOnTile) isDone = false;
      age += seconds;
      if (still >= STAND_STILL_SECONDS && !isDone) {
        isDone = true;
        age = 0;
        // In front of the pigeon, not on our head
        charm.position.set(TILE.x + 0.62, 9, TILE.z + 0.62);
        playSparkle();
        say(['You understand.'], () => ({ ...PIGEON_HOME, y: 0.95 }));
        find(2);
      }
      charm.visible = age < CHARM_SECONDS;
      charm.position.y = Math.max(0.05, 9 - 4 * age);
      charm.rotation.y += seconds * 1.5;
    }
  };
  return { secret, isNodding: () => age < NOD_SECONDS };
}

function createCloset({ find, onpanel, energize }: Tools) {
  const { group, doors, padlock } = buildCloset(CLOSET);
  let isOpen = false;
  const secret: Secret = {
    parts: [{ floor: 'bedrooms', group }],
    isFurniture: true,
    reach: (own) =>
      isClose(own, CLOSET, 1.7) ? (isOpen ? 'Eat something' : 'Look at the padlock') : null,
    act() {
      if (isOpen) {
        energize(20);
        playSparkle();
      } else onpanel('padlock');
    },
    update(seconds) {
      padlock.visible = !isOpen;
      doors.forEach((door, i) => {
        door.rotation.y = ease(door.rotation.y, isOpen ? (i === 0 ? -1.75 : 1.75) : 0, seconds, 4);
      });
    }
  };
  return {
    secret,
    /** Whether that's its code: it stays open then, on this page */
    unlock(digits: number[]): boolean {
      if (!CLOSET_CODE.every((digit, i) => digit === digits[i])) return false;
      if (!isOpen) {
        playClick();
        playCreak();
        find(3);
      }
      return (isOpen = true);
    }
  };
}

function createBlind({ find, say }: Tools): Secret {
  const { x, z, width, top, short } = BLIND;
  const measure = place({ ...TAPE, rotationY: 0.7 }, [buildTapeMeasure()]);
  const blind = place({ x, y: 0, z, rotationY: Math.PI }, [buildBlind(width, top, short)]);
  const tape = place({ x: x - width / 2 + 0.2, y: 0, z: z - 0.08, rotationY: Math.PI }, [
    buildTape(top)
  ]);
  const AGAIN_AFTER = 40;
  const [SAYS_AT, FALLS_AT] = [1.6, 4];
  let hasTape = false;
  // Since we started to measure
  let age = Infinity;
  return {
    parts: [{ floor: 'house', group: place(ZERO, [measure, blind, tape]) }],
    reach: (own) =>
      !hasTape && isClose(own, TAPE, 1.4)
        ? 'Pick up the tape measure'
        : hasTape && age > AGAIN_AFTER && isClose(own, BLIND, 2)
          ? 'Measure the window'
          : null,
    act() {
      playClick();
      if (hasTape) age = 0;
      else hasTape = true;
    },
    update(seconds) {
      const before = age;
      age += seconds;
      const isAt = (moment: number) => before < moment && age >= moment;
      if (isAt(SAYS_AT)) {
        say(['Neither of them had measured it.'], () => ({ x, y: 1.9, z: z - 0.4 }));
      }
      if (isAt(FALLS_AT)) {
        playClatter();
        find(4);
      }
      measure.visible = !hasTape;
      tape.visible = age < FALLS_AT;
      tape.scale.y = Math.min(0.02 + age, 1);
      // All of it, in a pile on the floor
      const fallen = age > FALLS_AT && age < AGAIN_AFTER ? Math.min((age - FALLS_AT) * 2.5, 1) : 0;
      blind.scale.y = 1 - 0.95 * fallen ** 2;
    }
  };
}

const TWO_LARGE = 4;
function createThirdDoner({ find, say }: Tools): Secret {
  const doner = buildGoldenDoner();
  let hasOrdered = false;
  let age = Infinity;
  let now: State | null = null;
  const SHOWN = { from: 8, to: 24 };
  return {
    parts: [{ floor: 'house', group: doner }],
    heard(text) {
      if (!now?.bossman || !hasOrdered || age < SHOWN.to || !asksWhy(text)) return;
      if (!isClose(now.own, now.bossman, 5)) return;
      age = 0;
      say(['…', 'Nobody has ever asked.', 'There was always a third one.'], () => ({
        ...(now?.bossman ?? ZERO),
        y: 2.5
      }));
    },
    update(seconds, state) {
      now = state;
      const { orders, ownId, own, bossman } = state;
      hasOrdered ||= (orders?.queue ?? []).some(
        ({ customer, from, dish }) => customer === ownId && !from && dish === TWO_LARGE
      );
      const before = age;
      age += seconds;
      doner.visible = age > SHOWN.from && age < SHOWN.to && bossman !== null;
      if (before < SHOWN.from && age >= SHOWN.from) {
        playSparkle();
        find(5);
      }
      if (!bossman) return;
      // Between him and us
      const [x, z] = [(own.x + bossman.x) / 2, (own.z + bossman.z) / 2];
      doner.position.set(x, 1.35 + 0.04 * Math.sin(age * 2), z);
      doner.rotation.y = age;
    }
  };
}

function createGarden({ find, say }: Tools): Secret {
  const { group: end, door } = buildGardenDoor(GARDEN_DOOR);
  const signsOf = (floor: Floor) =>
    place(ZERO, buildGardenSigns(signsWithNext.filter((sign) => floorAt(sign) === floor)));
  const arena = signsOf('arena');
  arena.add(end);
  let followed = 0;
  let isOpen = false;
  return {
    parts: [
      { floor: 'mall', group: signsOf('mall') },
      { floor: 'house', group: signsOf('house') },
      { floor: 'arena', group: arena }
    ],
    reach: (own) => (!isOpen && isClose(own, GARDEN_DOOR, 1.9) ? 'Try the door' : null),
    act() {
      if (followed < SIGNS.length) {
        playKnock();
        say(['Locked. Did you follow the signs?'], () => ({
          ...GARDEN_DOOR,
          y: 2,
          z: GARDEN_DOOR.z + 0.4
        }));
        return;
      }
      isOpen = true;
      playCreak();
      say(['The garden is in Doha.'], () => ({ ...GARDEN_DOOR, y: 2, z: GARDEN_DOOR.z + 0.4 }));
      find(6);
    },
    update(seconds, { own }) {
      followed = followSigns(followed, own);
      if (!isClose(own, GARDEN_DOOR, 12)) isOpen = false;
      door.rotation.y = ease(door.rotation.y, isOpen ? -1.7 : 0, seconds, 4);
    }
  };
}

function createFilm({ find }: Tools): Secret {
  const onFloor = buildFilm();
  // Flat on its back
  const lying = place({ ...FILM, y: 0.02, rotationY: 0.6 }, [onFloor]);
  onFloor.rotation.x = -Math.PI / 2;
  const onShelf = place(FILM_PLACE, [buildFilm()]);
  const [sold, notSold] = [1, 0].map((count) => {
    const plaque = buildSoldPlaque(count);
    plaque.position.set(0.55, 2.3, 0.3);
    return plaque;
  });
  const library = place(ZERO, [onShelf, place(FILMS, [sold, notSold])]);
  let at: 'cinema' | 'hand' | 'shelf' = 'cinema';
  return {
    parts: [
      { floor: 'house', group: lying },
      { floor: 'bedrooms', group: library }
    ],
    reach: (own) =>
      at === 'cinema' && isClose(own, FILM, 0.9)
        ? 'Pick up the film'
        : at === 'hand' && isClose(own, FILMS, 1.9)
          ? 'Put the film back'
          : null,
    act() {
      if (at === 'cinema') {
        at = 'hand';
        playClick();
        return;
      }
      at = 'shelf';
      playSadTrombone();
      find(7);
    },
    update(_, { own }) {
      // Someone returned it, once we're gone
      if (at === 'shelf' && floorAt(own) !== 'bedrooms') at = 'cinema';
      lying.visible = at === 'cinema';
      onShelf.visible = notSold.visible = at === 'shelf';
      sold.visible = !notSold.visible;
    }
  };
}

function createTruck({ find }: Tools): Secret {
  const { group: truck, lights } = buildTruck();
  let own: Point = { x: 0, z: 0 };
  let wasThere = true;
  // Since it said hello
  let age = Infinity;
  return {
    parts: [{ floor: 'house', group: truck }],
    emoted(emote) {
      if (emote !== '👋' || !truck.visible || !seesStreet(own) || age < 5) return;
      age = 0;
      playHonk(1);
      find(8);
    },
    update(seconds, state) {
      own = state.own;
      age += seconds;
      const there = truckAt(Date.now() / 1000);
      truck.visible = there !== null;
      // Lights up a few times
      lights.visible = age > 3 || Math.floor(age * 5) % 2 === 0;
      if (there) truck.position.set(there.x, STREET + 0.1, there.z);
      if (there && !wasThere && seesStreet(own)) playHonk(0.3);
      wasThere = there !== null;
    }
  };
}

const createTelescope = ({ onpanel }: Tools): Secret => ({
  parts: [],
  reach: (own) => (isClose(own, TELESCOPE, 1.1) ? 'Look through the telescope' : null),
  act: () => onpanel('telescope')
});

const KNOCKS = 3;
function createOffice({ find }: Tools) {
  const { group, slip } = buildOffice(OFFICE);
  let isDown = false;
  let isCrouched = false;
  let knocks = 0;
  const secret: Secret = {
    parts: [{ floor: 'museum', group }],
    reach: (own) =>
      isClose(own, OFFICE, 1.6) ? (isDown || isCrouched ? 'Knock' : 'Bend down') : null,
    act() {
      if (!isDown && !isCrouched) {
        isDown = true;
        return;
      }
      playKnock();
      if (++knocks < KNOCKS) return;
      knocks = 0;
      find(10);
    },
    update(_, { own, isCrouching }) {
      isCrouched = isCrouching;
      if (isClose(own, OFFICE, 1.6)) return;
      isDown = false;
      knocks = 0;
      slip.visible = false;
    }
  };
  slip.visible = false;
  return {
    secret,
    isBowing: () => isDown,
    deny: () => void (slip.visible = true)
  };
}

const CONFETTI_COLORS = [0xff3d9a, 0xffd23f, 0x3dc8ff, 0x4ade80, 0xb794ff];
const PARTY_SECONDS = 4;
/** Above whoever found one. Everyone sees it, nobody is told which */
function buildParty() {
  const papers = Array.from({ length: 36 }, (_, i) => {
    const paper = glow(new THREE.PlaneGeometry(0.05, 0.03), {
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      side: THREE.DoubleSide
    });
    paper.userData = { angle: i * 2.4, out: 0.3 + ((i * 7) % 10) * 0.09, up: 2 + (i % 5) * 0.4 };
    return paper;
  });
  const question = buildEmote('❓');
  question.scale.setScalar(0.4);
  const group = place(ZERO, papers);
  group.add(question);
  return {
    group,
    show(age: number) {
      question.position.y = 2.15 + 0.12 * age;
      for (const paper of papers) {
        const { angle, out, up } = paper.userData;
        const far = out * Math.min(age * 1.5, 1.6);
        paper.position.set(
          Math.cos(angle) * far,
          Math.max(1.7 + up * age - 2.2 * age ** 2, 0.02),
          Math.sin(angle) * far
        );
        paper.rotation.set(angle + age * 6, age * 4, angle);
      }
    }
  };
}

/** Sprites are left out by `disposeGroup` */
function disposeSprite(sprite: THREE.Sprite) {
  sprite.removeFromParent();
  sprite.material.map?.dispose();
  sprite.material.dispose();
}

export function createSecrets(callbacks: Callbacks) {
  const group = new THREE.Group();
  const loose = new THREE.Group();
  group.add(loose);

  let speech: {
    lines: string[];
    where: () => Position;
    sprite: THREE.Sprite;
    left: number;
  } | null = null;
  function say([line, ...lines]: string[], where: () => Position) {
    if (speech) disposeSprite(speech.sprite);
    const sprite = buildBubble(line);
    sprite.scale.multiplyScalar(0.7);
    sprite.layers.set(DETAILS_LAYER);
    loose.add(sprite);
    speech = { lines, where, sprite, left: 2 + line.length * 0.05 };
  }

  const tools: Tools = { ...callbacks, say, loose };
  const shrine = createShrine(tools);
  const tile = createTile(tools);
  const closet = createCloset(tools);
  const office = createOffice(tools);
  /** By number, the first is 1 */
  const SECRETS: Secret[] = [
    shrine.secret,
    tile.secret,
    closet.secret,
    createBlind(tools),
    createThirdDoner(tools),
    createGarden(tools),
    createFilm(tools),
    createTruck(tools),
    createTelescope(tools),
    office.secret
  ];
  // One for each secret and floor: what's in it is shown and hidden by the secret itself
  const parts = SECRETS.flatMap(({ parts, isFurniture = false }) =>
    parts.map(({ floor, group: part }) => ({ floor, isFurniture, holder: place(ZERO, [part]) }))
  );
  group.add(...parts.map(({ holder }) => holder));

  let isOn = false;
  let own: Point | null = null;
  let plaque: { names: string; group: THREE.Group } | null = null;
  const parties: (ReturnType<typeof buildParty> & { id: number; age: number })[] = [];

  function updateSpeech(seconds: number) {
    if (!speech) return;
    speech.left -= seconds;
    const { lines, where, sprite, left } = speech;
    const { x, y, z } = where();
    sprite.position.set(x, y, z);
    if (left > 0) return;
    if (lines.length > 0) return say(lines, where);
    disposeSprite(sprite);
    speech = null;
  }

  function updateParties(seconds: number, placeOf: State['placeOf']) {
    for (const party of [...parties]) {
      party.age += seconds;
      const at = placeOf(party.id);
      party.group.visible = at !== null;
      if (at) party.group.position.set(at.x, 0, at.z);
      party.show(party.age);
      if (party.age < PARTY_SECONDS) continue;
      parties.splice(parties.indexOf(party), 1);
      removeParty(party.group);
    }
  }
  function removeParty(party: THREE.Group) {
    for (const child of [...party.children])
      if (child instanceof THREE.Sprite) disposeSprite(child);
    party.removeFromParent();
    disposeGroup(party, new Set());
  }

  function updatePlaque(honoured: string[]) {
    const names = honoured.join('\n');
    if (names === (plaque?.names ?? '')) return;
    if (plaque) {
      plaque.group.removeFromParent();
      disposeGroup(plaque.group, new Set());
    }
    plaque = names === '' ? null : { names, group: buildPlaque(honoured, PLAQUE) };
    if (!plaque) return;
    setLayer(plaque.group, DETAILS_LAYER);
    group.add(plaque.group);
  }

  const reached = (at: Point) => {
    for (const secret of isOn ? SECRETS : []) {
      const label = secret.reach?.(at);
      if (label) return { label, act: secret.act };
    }
    return null;
  };

  setLayer(group, DETAILS_LAYER);
  return {
    group,
    /** What can be done here: what the button says. Null for nothing */
    reach: (at: Point) => reached(at)?.label ?? null,
    /** Does it */
    act() {
      if (own) reached(own)?.act?.();
    },
    /** We wrote that in the house */
    heard(text: string) {
      if (isOn) for (const secret of SECRETS) secret.heard?.(text);
    },
    emoted(emote: string) {
      if (isOn) for (const secret of SECRETS) secret.emoted?.(emote);
    },
    unlockCloset: closet.unlock,
    /** The star was kept in the middle for long enough */
    foundStar: () => callbacks.find(9),
    /** Our eyes go down, as if we crouched */
    isBowing: () => shrine.isBowing() || office.isBowing(),
    /** For the pets, see their `State` */
    catFollowsUs: shrine.isBlessed,
    pigeonNods: tile.isNodding,
    update(seconds: number, state: State) {
      isOn = state.isOn;
      own = state.own;
      const floor = floorAt(own);
      for (const part of parts)
        part.holder.visible = part.floor === floor && (isOn || part.isFurniture);
      loose.visible = isOn;
      if (plaque) plaque.group.visible = isOn && floor === 'museum';
      if (!isOn) return;
      for (const secret of SECRETS) secret.update?.(seconds, state);
      for (const event of state.news) {
        if ('appeal' in event) {
          office.deny();
          const number = event.appeal.toLocaleString('en');
          say([`Appeal no. ${number}: denied.`], () => ({ ...OFFICE, y: 0.62, z: OFFICE.z - 0.1 }));
          continue;
        }
        const party = { ...buildParty(), id: event.finder, age: 0 };
        setLayer(party.group, DETAILS_LAYER);
        parties.push(party);
        loose.add(party.group);
      }
      updatePlaque(state.honoured);
      updateSpeech(seconds);
      updateParties(seconds, state.placeOf);
    },
    /** What `disposeGroup` leaves out, for who disposes of the group */
    dispose() {
      if (speech) disposeSprite(speech.sprite);
      speech = null;
      for (const party of parties) removeParty(party.group);
      parties.length = 0;
    }
  };
}
