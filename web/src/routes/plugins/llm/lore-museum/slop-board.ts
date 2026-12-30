// The board of the Slop-Off, on the wall west of the TV: the latest check-in of each player, and
// what people throw at them. Also the marquee of that evening, and the party for who wins
import * as THREE from 'three';
import slopOffPoster from '$lib/assets/slop-off.webp';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { DIVIDER, HOUSE_HEIGHT, TREE } from './house';
import { glow, place } from './living-room';
import { countdown } from './movie-nights';
import {
  awaitedRule,
  ceremonySeconds,
  gameOf,
  nextStep,
  playersOf,
  rulesOf,
  slopImage,
  THROWS,
  winnerOf,
  type SlopEntry,
  type SlopOff,
  type SlopThrow
} from './slop-live.svelte';
import { checkInOf, isVoteOver, SLOP_STEPS, slopStep } from './slop-off';
import { fitIn } from './starboard';

/** Around its middle. Seen from the couches, so it looks east */
export const SLOP_BOARD = { x: DIVIDER.x + 0.12, y: 3.06, z: -10.05, width: 8.4, height: 3.44 };
const PIXELS = { width: 2520, height: 1032 };
const HEADER = 112;
/** Under the header, once there are some */
const RULES_HEIGHT = 84;
/** For how long what's announced takes the whole board */
const REVEAL_SECONDS = 40;
const GAP = 24;
const CAPTION = 74;
// ponytail: more than that are only in the panel
const MAX_CARDS = 15;
const PICTURE_MS = 5000;
const NEW_SECONDS = 180;
const REACH = 9.5;

type Card = { x: number; y: number; width: number; height: number };

/** As large as they can be, all of the same size */
export function cardsFor(count: number, top = HEADER): Card[] {
  const [width, height] = [PIXELS.width - GAP, PIXELS.height - top - GAP];
  const sizeWith = (columns: number) => {
    const rows = Math.ceil(count / columns);
    const cell = { width: width / columns - GAP, height: height / rows - GAP };
    // For pictures of 16:9
    return { columns, cell, size: Math.min(cell.width, ((cell.height - CAPTION) * 16) / 9) };
  };
  const [best] = Array.from({ length: count }, (_, i) => sizeWith(i + 1)).toSorted(
    (a, b) => b.size - a.size
  );
  return Array.from({ length: count }, (_, i) => {
    const { columns, cell } = best;
    const row = Math.floor(i / columns);
    // The last ones are in the middle
    const inRow = Math.min(count - row * columns, columns);
    const left = ((columns - inRow) * (cell.width + GAP)) / 2;
    return {
      x: GAP + left + (i % columns) * (cell.width + GAP),
      y: top + row * (cell.height + GAP),
      ...cell
    };
  });
}

type Point = { x: number; y: number; z: number };
/** Where on the board someone looks, in its pixels. Null when it's somewhere else, or too far */
export function spotOnBoard(eyes: Point, direction: Point): { x: number; y: number } | null {
  const distance = (SLOP_BOARD.x - eyes.x) / direction.x;
  if (!(distance > 0 && distance < REACH)) return null;
  // Seen from the front: north is on the right
  const x = 0.5 - (eyes.z + direction.z * distance - SLOP_BOARD.z) / SLOP_BOARD.width;
  const y = 0.5 - (eyes.y + direction.y * distance - SLOP_BOARD.y) / SLOP_BOARD.height;
  const isOnIt = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  return isOnIt ? { x: x * PIXELS.width, y: y * PIXELS.height } : null;
}

const inHouse = ({ x, y }: { x: number; y: number }) =>
  new THREE.Vector3(
    SLOP_BOARD.x + 0.05,
    SLOP_BOARD.y + (0.5 - y / PIXELS.height) * SLOP_BOARD.height,
    SLOP_BOARD.z + (0.5 - x / PIXELS.width) * SLOP_BOARD.width
  );

const clock = (at: number) =>
  new Date(at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** What the marquee says instead of the next movie night. `now` is in seconds */
export function slopSign(slop: SlopOff | null, now: number): string[] {
  const winner = winnerOf(slop);
  const lines = () => {
    if (winner) return ['★ Slop-Off champion ★', winner.member.username, 'Swarm it!'];
    if (isVoteOver(now)) return ['★ Slop-Off ★', 'And the winner is…', 'Come to the cinema'];
    const step = slopStep(now);
    const next = nextStep(slop, now)!;
    const awaited = awaitedRule(slop, now);
    if (awaited) return ['★ Slop-Off ★', awaited.name, 'Any moment now'];
    const when = countdown({ starts_at: next.at }, now);
    if (next === SLOP_STEPS.at(-1)) {
      const count = slop?.votes ?? 0;
      const votes = `${count} ${count === 1 ? 'vote' : 'votes'}`;
      return ['★ Slop-Off: vote now ★', when.replace(/^In/, 'Closes in'), `${votes} so far`];
    }
    const isSoon = next.at - now < 86_400;
    const before = isSoon ? '★ Slop-Off tonight ★' : '★ Slop-Off ★';
    const title = step === -1 ? before : `★ Slop-Off: ${SLOP_STEPS[step].name} ★`;
    const rules = rulesOf(slop).map(({ text }) => text);
    const must = rules.length > 0 ? `Must have: ${rules.join(' + ')}` : next.todo;
    return [title, `${next.name} ${when}`, must];
  };
  return lines().map((line) => line.toLocaleUpperCase());
}

const PURPLE = '#a855f7';
const FONT = 'system-ui, sans-serif';

export function createSlopBoard() {
  const { width, height } = SLOP_BOARD;
  const { canvas, context } = newCanvas(PIXELS.width, PIXELS.height);
  const texture = canvasTexture(canvas);
  const face = glow(new THREE.PlaneGeometry(width, height), { map: texture });
  face.position.z = 0.035;
  const board = place({ ...SLOP_BOARD, rotationY: Math.PI / 2 }, [
    mergeBoxes([
      box([width + 0.16, height + 0.16, 0.06], [0, 0, 0], 0x2a1a4a),
      ...[-1, 1].map((side) =>
        box([width + 0.2, 0.05, 0.08], [0, side * (height / 2 + 0.09), 0], 0xa855f7)
      )
    ]),
    face
  ]);
  setTarget(board, { type: 'slop' });

  const images = new Map<string, HTMLImageElement>();
  let hasNewImage = false;
  function imageOf(url: string): HTMLImageElement | null {
    const known = images.get(url);
    if (known) return known.complete && known.naturalWidth > 0 ? known : null;
    const image = new Image();
    images.set(url, image);
    image.onload = () => (hasNewImage = true);
    // Discord may need a bit more time for it
    image.onerror = () => setTimeout(() => images.delete(url), 10_000);
    image.src = url;
    return null;
  }

  function text(line: string, x: number, y: number, maxWidth: number, size: number, bold = true) {
    context.font = `${bold ? 800 : 500} ${size}px ${FONT}`;
    context.fillText(line, x, y, maxWidth);
  }

  function drawHeader(slop: SlopOff | null, now: number) {
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.fillStyle = '#ffffff';
    text('🔴 SLOP-OFF LIVE', 36, HEADER / 2, 900, 60);
    const next = nextStep(slop, now);
    const awaited = awaitedRule(slop, now);
    context.textAlign = 'right';
    context.fillStyle = '#e9d5ff';
    const planned = next ? `Next: ${next.name}, ${clock(next.at)}` : 'Thank you for the slop';
    const coming = awaited ? `${awaited.name}: any moment now` : planned;
    text(coming, PIXELS.width - 36, HEADER / 2, 1300, 48);
  }

  /** What every game must have, next to each other */
  function drawRules(rules: ReturnType<typeof rulesOf>) {
    const wide = (PIXELS.width - GAP) / rules.length;
    rules.forEach(({ icon, text: rule }, i) => {
      const x = GAP + i * wide;
      context.fillStyle = '#fbbf24';
      context.beginPath();
      context.roundRect(x, HEADER - 8, wide - GAP, RULES_HEIGHT - 12, 16);
      context.fill();
      context.fillStyle = '#2a1a4a';
      context.textAlign = 'center';
      const middle = HEADER - 8 + (RULES_HEIGHT - 12) / 2;
      text(`${icon} ${rule}`, x + (wide - GAP) / 2, middle, wide - GAP - 40, 48);
    });
  }

  function drawReveal({ icon, name, text: rule }: ReturnType<typeof rulesOf>[number]) {
    const middle = PIXELS.width / 2;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#fbbf24';
    text(`${icon} ${name.toLocaleUpperCase()} ${icon}`, middle, 210, 2300, 110);
    context.fillStyle = '#ffffff';
    // On two lines when it's long
    context.font = `800 200px ${FONT}`;
    const words = rule.split(' ');
    const isLong = words.length > 1 && context.measureText(rule).width > 2300;
    const half = isLong
      ? words.findIndex((_, i) => words.slice(0, i + 1).join(' ').length >= rule.length / 2)
      : -1;
    const cut = Math.max(half, 1);
    const lines = isLong ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [rule];
    lines.forEach((line, i) =>
      text(line, middle, 570 + (i - (lines.length - 1) / 2) * 210, 2300, isLong ? 170 : 200)
    );
    context.fillStyle = '#d8b4fe';
    text('Every game must have it', middle, 900, 2300, 70);
  }

  /** Until someone posts something */
  function drawSchedule(slop: SlopOff | null, now: number) {
    const rules = rulesOf(slop);
    const poster = imageOf(slopOffPoster);
    const area = { x: 60, y: HEADER + 90, width: 1240, height: 680 };
    if (poster) {
      const size = fitIn(
        { width: poster.naturalWidth, height: poster.naturalHeight },
        area.width,
        area.height
      );
      context.drawImage(poster, area.x, area.y, size.width, size.height);
    }
    const row = (PIXELS.height - HEADER - 60) / SLOP_STEPS.length;
    const current = slopStep(now);
    SLOP_STEPS.forEach(({ at, name, todo }, i) => {
      const y = HEADER + 20 + (i + 0.5) * row;
      context.globalAlpha = i < current ? 0.45 : 1;
      context.textAlign = 'left';
      context.fillStyle = i === current ? '#fbbf24' : '#e9d5ff';
      text(clock(at), 1380, y, 170, 52);
      context.fillStyle = '#ffffff';
      text(name, 1570, y - 22, 880, 48);
      const rule = rules.find(({ step }) => step === i)?.text;
      context.fillStyle = rule ? '#fbbf24' : '#d8b4fe';
      text(rule ?? todo, 1570, y + 28, 880, rule ? 40 : 34, rule !== undefined);
    });
    context.globalAlpha = 1;
  }

  function drawCard(entry: SlopEntry, card: Card, now: number, turn: number, isWinner: boolean) {
    const { x, y, width, height } = card;
    const latest = entry.posts.at(-1)!;
    // A link alone keeps the picture of the check-in before
    const media = entry.posts.findLast((post) => post.media.length > 0)?.media ?? [];
    context.fillStyle = isWinner ? '#78500a' : '#24143f';
    context.beginPath();
    context.roundRect(x, y, width, height, 18);
    context.fill();
    const frame = { width: width - 16, height: height - CAPTION - 12 };
    const shown = media[turn % Math.max(media.length, 1)];
    const image = shown && imageOf(slopImage(shown, true));
    if (image) {
      const size = fitIn(shown, frame.width, frame.height);
      context.drawImage(
        image,
        x + 8 + (frame.width - size.width) / 2,
        y + 8 + (frame.height - size.height) / 2,
        size.width,
        size.height
      );
    } else {
      context.textAlign = 'center';
      context.fillStyle = '#ffffff';
      text(shown ? '⏳' : '🎮', x + width / 2, y + 8 + frame.height / 2, frame.width, 120);
    }
    context.textAlign = 'left';
    const tag = (label: string, color: string, atRight: boolean, top = 14) => {
      context.font = `800 34px ${FONT}`;
      const wide = context.measureText(label).width + 28;
      const left = atRight ? x + width - wide - 14 : x + 14;
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(left, y + top, wide, 50, 12);
      context.fill();
      context.fillStyle = '#ffffff';
      context.fillText(label, left + 14, y + top + 26);
    };
    tag(`${shown?.is_video ? '▶ ' : ''}${checkInOf(latest.at)}`, 'rgb(24 12 44 / 0.85)', false);
    if (isWinner) tag('🏆 WINNER', '#d97706', true);
    else if (now - latest.at < NEW_SECONDS) tag('NEW', '#db2777', true);
    if (gameOf(entry)) tag('🎮 PLAY IT', '#7c3aed', false, height - CAPTION - 62);
    const middle = y + height - CAPTION / 2 - 2;
    const bets = entry.bets ? ` 🪙${entry.bets}` : '';
    const counts = THROWS.map((emoji, i) => `${emoji}${entry.thrown[i]}`).join(' ') + bets;
    context.font = `800 38px ${FONT}`;
    const countsWidth = context.measureText(counts).width;
    context.fillStyle = '#ffffff';
    text(entry.member.username, x + 18, middle, width - countsWidth - 54, 44);
    context.textAlign = 'right';
    text(counts, x + width - 18, middle, countsWidth, 38);
  }

  const throwing = createThrowing();
  const party = createParty();
  let shownKey = '';
  let shownSlop: SlopOff | null | undefined;
  let cards: Card[] = [];
  let players: SlopEntry[] = [];
  function draw(slop: SlopOff | null, now: number, realNow: number) {
    const turn = Math.floor((now * 1000) / PICTURE_MS);
    const isTurning = players.some(({ posts }) => (posts.at(-1)?.media.length ?? 0) > 1);
    // Whether something is new anymore, too
    const rules = rulesOf(slop);
    const revealed = rules.findLast(({ at }) => Math.abs(realNow - at) < REVEAL_SECONDS);
    const key = `${slopStep(now)} ${isTurning ? turn : Math.floor(now / 30)} ${revealed?.at}`;
    if (key === shownKey && slop === shownSlop && !hasNewImage) return;
    [shownKey, shownSlop, hasNewImage] = [key, slop, false];
    players = playersOf(slop).slice(0, MAX_CARDS);
    cards = cardsFor(players.length, HEADER + (rules.length > 0 ? RULES_HEIGHT : 0));
    const background = context.createLinearGradient(0, 0, PIXELS.width, PIXELS.height);
    background.addColorStop(0, '#1e1040');
    background.addColorStop(1, '#4a1450');
    context.fillStyle = background;
    context.fillRect(0, 0, PIXELS.width, PIXELS.height);
    texture.needsUpdate = true;
    if (revealed) return drawReveal(revealed);
    drawHeader(slop, now);
    if (players.length === 0) drawSchedule(slop, now);
    else if (rules.length > 0) drawRules(rules);
    const winner = slop?.winner?.user_id;
    players.forEach((entry, i) =>
      drawCard(entry, cards[i], now, turn, entry.member.user_id === winner)
    );
  }

  return {
    group: new THREE.Group().add(board, throwing.group, party.group),
    /** Whose game someone looks at. Null for none, undefined when it isn't the board at all */
    lookedAt(eyes: Point, direction: Point): SlopEntry | null | undefined {
      const spot = spotOnBoard(eyes, direction);
      if (!spot) return undefined;
      const i = cards.findIndex(
        ({ x, y, width, height }) =>
          spot.x >= x && spot.x <= x + width && spot.y >= y && spot.y <= y + height
      );
      return players[i] ?? null;
    },
    /** `from` is where whoever threw it is, null when we don't see them */
    throwAt({ entry, kind }: SlopThrow, from: Point | null) {
      const card = cards[players.findIndex(({ member }) => member.user_id === entry)];
      if (!card || !from) return;
      const at = inHouse({
        x: card.x + (0.15 + 0.7 * Math.random()) * card.width,
        y: card.y + (0.15 + 0.6 * Math.random()) * card.height
      });
      throwing.add(kind, new THREE.Vector3(from.x, from.y, from.z), at);
    },
    /** `now` is in milliseconds, of the evening. `realNow` is for who wins and what's announced,
     * which aren't in a preview */
    update(slop: SlopOff | null, now: number, realNow: number, seconds: number, isStill: boolean) {
      draw(slop, now / 1000, realNow / 1000);
      throwing.update(seconds);
      const party_ = isStill ? null : ceremonySeconds(slop, realNow / 1000);
      party.update(winnerOf(slop)?.member.username ?? null, party_);
    }
  };
}

const FLIGHT_SECONDS = 0.75;
/** What's left of it on the board */
const STAINS_SECONDS = 10;
const MAX_THROWN = 60;

function createThrowing() {
  const group = new THREE.Group();
  const materials = THROWS.map((emoji) => {
    const { canvas, context } = newCanvas(128, 128);
    context.font = `100px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(emoji, 64, 70);
    return canvasTexture(canvas);
  });
  type Thrown = {
    sprite: THREE.Sprite;
    kind: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    age: number;
  };
  let thrown: Thrown[] = [];
  function remove(old: Thrown) {
    group.remove(old.sprite);
    old.sprite.material.dispose();
  }
  return {
    group,
    add(kind: number, from: THREE.Vector3, to: THREE.Vector3) {
      const map = materials[kind];
      if (!map) return;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })
      );
      sprite.raycast = () => {};
      sprite.position.copy(from);
      group.add(sprite);
      thrown.push({ sprite, kind, from, to, age: 0 });
      thrown.splice(0, thrown.length - MAX_THROWN).forEach(remove);
    },
    update(seconds: number) {
      if (thrown.length === 0) return;
      for (const it of thrown) {
        it.age += seconds;
        const way = Math.min(it.age / FLIGHT_SECONDS, 1);
        const since = Math.max(it.age - FLIGHT_SECONDS, 0) / STAINS_SECONDS;
        const { sprite, kind } = it;
        sprite.position.lerpVectors(it.from, it.to, way);
        sprite.position.y += 1.1 * Math.sin(way * Math.PI);
        sprite.material.rotation = way < 1 ? it.age * 9 : 0.4;
        if (kind === 0) {
          // Flames go up, tomatoes slide down
          sprite.position.y += since * 1.2;
          sprite.scale.setScalar(0.34 + since * 0.5);
          sprite.material.opacity = 1 - since * 1.6;
        } else {
          sprite.position.y -= since * 0.35;
          sprite.scale.set(way < 1 ? 0.3 : 0.62, way < 1 ? 0.3 : 0.4, 1);
          sprite.material.opacity = 1 - since;
        }
      }
      const isGone = (it: Thrown) => it.age > FLIGHT_SECONDS + STAINS_SECONDS;
      thrown.filter(isGone).forEach(remove);
      thrown = thrown.filter((it) => !isGone(it));
    }
  };
}

const CONFETTI = 700;
const CONFETTI_COLORS = [0xa855f7, 0xec4899, 0xfbbf24, 0x22d3ee, 0x4ade80];

/** The name of the winner above the trophy, and confetti all over the house at first */
function createParty() {
  const group = new THREE.Group();
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.07, 0.11),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    CONFETTI
  );
  confetti.raycast = () => {};
  confetti.frustumCulled = false;
  confetti.visible = false;
  const color = new THREE.Color();
  const pieces = Array.from({ length: CONFETTI }, (_, i) => {
    confetti.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]));
    return {
      x: (Math.random() - 0.5) * 30,
      z: -14 + Math.random() * 26,
      speed: 0.6 + Math.random() * 0.7,
      late: Math.random()
    };
  });
  const thing = new THREE.Object3D();
  const { canvas, context } = newCanvas(1024, 300);
  const texture = canvasTexture(canvas);
  const plates = [0, Math.PI].map((rotationY) => {
    const plate = glow(new THREE.PlaneGeometry(2.8, 0.82), { map: texture });
    plate.position.z = 0.03;
    return place({ x: 0, y: 0, z: 0, rotationY }, [plate]);
  });
  const sign = place({ x: TREE.x, y: 4.62, z: TREE.z, rotationY: 0 }, [
    ...plates,
    box([2.9, 0.92, 0.05], [0, 0, 0], 0xfbbf24)
  ]);
  sign.visible = false;
  group.add(confetti, sign);
  let shown: string | null = null;
  return {
    group,
    update(winner: string | null, seconds: number | null) {
      if (winner !== shown) {
        shown = winner;
        sign.visible = winner !== null;
        context.fillStyle = '#3b2368';
        context.fillRect(0, 0, 1024, 300);
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = PURPLE;
        context.font = `800 64px ${FONT}`;
        context.fillText('🏆 CHAMPION OF SLOP', 512, 72, 960);
        context.fillStyle = '#ffffff';
        context.font = `900 130px ${FONT}`;
        context.fillText(winner ?? '', 512, 196, 960);
        texture.needsUpdate = true;
      }
      confetti.visible = seconds !== null;
      if (seconds === null) return;
      pieces.forEach(({ x, z, speed, late }, i) => {
        // One after the other, each again from the ceiling once it's on the floor
        const fall = (seconds + late * 6) * speed;
        thing.position.set(
          x + 0.3 * Math.sin(seconds * 2 + i),
          HOUSE_HEIGHT - (fall % HOUSE_HEIGHT),
          z
        );
        thing.rotation.set(seconds * 3 + i, seconds * 2 * speed + i, 0);
        thing.updateMatrix();
        confetti.setMatrixAt(i, thing.matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
    }
  };
}
