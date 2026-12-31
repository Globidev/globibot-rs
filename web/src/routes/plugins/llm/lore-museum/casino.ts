// The casino of the arena: slot machines, a roulette and a blackjack table. The llm plugin draws
// everything and counts the chips, this shows it and says what we do. Positions are in meters from
// the middle of its entrance, with the hall towards -z
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import {
  BLACKJACK_AT,
  blackjackSeatAt,
  CASINO,
  fromCasino,
  MACHINE_COUNT,
  machineAt,
  ROULETTE_AT,
  rouletteStandAt,
  toCasino
} from './arena';
import {
  createCards,
  createCasinoHall,
  createMachines,
  createRouletteWheel,
  drawLayout
} from './casino-hall';
import { colorsOf } from './character';
import { glow } from './living-room';
import { beep } from './sounds';
import type { TableGame } from './table-game';

export type CasinoTable = 'slots' | 'roulette' | 'blackjack';
export const isCasinoTable = (table: string): table is CasinoTable =>
  ['slots', 'roulette', 'blackjack'].includes(table);

/** Same as in `casino.rs` of the llm plugin, like the other constants here */
type Phase = 'waiting' | 'betting' | 'playing' | 'over';
type Player = { id: number; member: DiscordMember };
export type Bet = { user_id: string; spot: number; chips: number };
export type Hand = {
  chips: number;
  cards: number[];
  is_done: boolean;
  won: number | null;
};
export type Seat = Player &
  Hand & {
    is_ready: boolean;
    // Played after the first one. Undefined with an older plugin
    split?: Hand | null;
  };
export type CasinoState = {
  machines: (Player | null)[];
  roulette: {
    phase: Phase;
    left_ms: number;
    players: Player[];
    ready: string[];
    bets: Bet[];
    // The latest last. From the moment the ball rolls
    numbers: number[];
  };
  blackjack: {
    phase: Phase;
    left_ms: number;
    seats: (Seat | null)[];
    turn: number | null;
    // Whoever's turn it is. Undefined with an older plugin, which doesn't know about it
    can_split?: boolean;
    // Only their first card before it's over
    dealer: number[];
  };
  purses: Record<string, number>;
  richest: [DiscordMember, number][];
};
export type Spin = { machine: number; id: number; reels: number[]; chips: number; won: number };
/** By the clock of the page, like the end of each phase */
export type SpinNow = Spin & { at: number };
export type CasinoNow = CasinoState & {
  rouletteUntil: number;
  blackjackUntil: number;
  // When the dealer started to show their cards
  dealtAt: number;
  // The last one of each machine
  spins: (SpinNow | null)[];
};
export type CasinoAction =
  | { do: 'sit'; table: number }
  | { do: 'spin' | 'stake'; chips: number }
  | { do: 'bet'; spot: number; chips: number }
  | { do: 'leave' | 'take_back' | 'ready' | 'hit' | 'stand' | 'double' | 'split' };

export const CHIPS = [5, 10, 25, 100];
export const ROULETTE = MACHINE_COUNT;
export const BLACKJACK = MACHINE_COUNT + 1;
export const REELS_MS = 2_600;
const BALL_MS = 7_000;
/** Of the ball, before it's still */
const ROLL_MS = 5_600;
const CARD_MS = 700;

export function casinoNow(
  sent: CasinoState,
  spin: Spin | null,
  before: CasinoNow | null,
  now: number
): CasinoNow {
  const wasOver = before?.blackjack.phase === 'over' && sent.blackjack.phase === 'over';
  const spins = before?.spins ?? sent.machines.map(() => null);
  return {
    ...sent,
    rouletteUntil: now + sent.roulette.left_ms,
    blackjackUntil: now + sent.blackjack.left_ms,
    dealtAt: wasOver ? before.dealtAt : now,
    spins: spin ? spins.with(spin.machine, { ...spin, at: now }) : spins
  };
}

const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
export const colorOf = (number: number) =>
  number === 0 ? '#15803d' : RED.includes(number) ? '#b91c1c' : '#18181b';
const OUTSIDE = ['Red', 'Black', 'Even', 'Odd', '1-18', '19-36', '1st 12', '2nd 12', '3rd 12'];
/** Of everything there's to bet on: the numbers, then the same ones as in the plugin */
export const nameOfSpot = (spot: number) =>
  spot <= 36 ? `${spot}` : (OUTSIDE[spot - 37] ?? `Column ${spot - 45}`);

type Cell = { x: number; z: number; width: number; depth: number };
/** Of the part of the table where people bet, from its middle. The wheel is on its left */
const LAYOUT = { left: -0.42, north: -0.66, across: 2.45 / 14, row: 0.29, low: 0.22 };
/** Where each spot is on the table, by its middle */
export const CELLS: Cell[] = Array.from({ length: 49 }, (_, spot) => {
  const { left, north, across, row, low } = LAYOUT;
  const cell = (column: number, columns: number, top: number, depth: number) => ({
    x: left + (column + columns / 2) * across,
    z: north + top + depth / 2,
    width: columns * across,
    depth
  });
  if (spot === 0) return cell(0, 1, 0, 3 * row);
  if (spot <= 36) return cell(Math.ceil(spot / 3), 1, ((36 - spot) % 3) * row, row);
  // 1-18, even, red, black, odd, 19-36, like on the real ones
  if (spot <= 42) return cell(1 + 2 * [2, 3, 1, 4, 0, 5][spot - 37], 2, 3 * row + low, low);
  if (spot <= 45) return cell(1 + 4 * (spot - 43), 4, 3 * row, low);
  return cell(13, 1, (48 - spot) * row, row);
});
export function spotAt(x: number, z: number): number | null {
  const spot = CELLS.findIndex(
    (cell) => Math.abs(x - cell.x) < cell.width / 2 && Math.abs(z - cell.z) < cell.depth / 2
  );
  return spot === -1 ? null : spot;
}

/** Of a hand: the best without going over 21, if there's one */
export function pointsOf(cards: number[]): number {
  const points = cards.map((card) => Math.min((card % 13) + 1, 10));
  const sum = points.reduce((total, more) => total + more, 0);
  return points.includes(1) && sum <= 11 ? sum + 10 : sum;
}

export const handsOf = (seat: Seat): Hand[] => (seat.split ? [seat, seat.split] : [seat]);
/** Which one they play now, or -1 */
export const currentHand = (seat: Seat) => handsOf(seat).findIndex(({ is_done }) => !is_done);
/** What they put down, and what they got back once it's over */
export const stakeOf = (seat: Seat) => handsOf(seat).reduce((sum, { chips }) => sum + chips, 0);
export const wonBy = (seat: Seat): number | null =>
  handsOf(seat).reduce<number | null>(
    (sum, { won }) => (sum === null || won === null ? null : sum + won),
    0
  );
/** From the middle of their place on the table. Without a split there's only the first one */
const handOffset = (seat: Seat, hand: number) => (seat.split ? [-0.2, 0.2][hand] : 0);

/** How many cards of the dealer are face up */
export const shownByDealer = ({ blackjack, dealtAt }: CasinoNow, now: number) =>
  blackjack.phase === 'over'
    ? Math.min(1 + Math.floor((now - dealtAt) / CARD_MS), blackjack.dealer.length)
    : blackjack.dealer.length;
/** The number the ball stops on stays a secret until then */
export const shownNumbers = ({ roulette, rouletteUntil }: CasinoNow, now: number) =>
  roulette.phase === 'playing' && now < rouletteUntil - BALL_MS + ROLL_MS
    ? roulette.numbers.slice(0, -1)
    : roulette.numbers;

/** Of the tables */
const TOP = 0.95;

export function createCasino(callbacks: {
  ownId: () => number | null;
  /** What we put down each time */
  chip: () => number;
  onact: (action: CasinoAction) => void;
  hasSound: () => boolean;
  /** From 0 to 1 */
  loudness: () => number;
}) {
  const group = new THREE.Group();
  group.position.set(CASINO.x, 0, CASINO.z);
  group.rotation.y = CASINO.rotationY;
  const hall = createCasinoHall(drawLayout(CELLS, nameOfSpot, colorOf), colorOf);
  const machines = createMachines();
  const wheel = createRouletteWheel(colorOf);
  wheel.group.position.set(ROULETTE_AT.x - 1.3, TOP, ROULETTE_AT.z);
  const cards = createCards();
  cards.group.position.set(BLACKJACK_AT.x, TOP + 0.012, BLACKJACK_AT.z);
  const piles = new THREE.Group();
  const hovered = glow(new THREE.PlaneGeometry(1, 1), {
    color: 0xfef08a,
    transparent: true,
    opacity: 0.45
  });
  hovered.rotation.x = -Math.PI / 2;
  const turn = glow(new THREE.RingGeometry(0.3, 0.33, 32), { color: 0xfacc15 });
  turn.rotation.x = -Math.PI / 2;
  group.add(hall.group, machines.group, wheel.group, cards.group, piles, hovered, turn);

  let casino: CasinoNow | null = null;
  let aimed: number | null = null;
  // What was heard already
  let heardSpin: SpinNow | null = null;
  let heardStops = 0;
  let heardNumbers = 0;
  let heardCards = 0;

  const isUs = (player: Player | null | undefined) => player?.id === callbacks.ownId();
  const ownMachine = () => casino?.machines.findIndex(isUs) ?? -1;
  const ownSeat = () => casino?.blackjack.seats.findIndex(isUs) ?? -1;
  const ownStand = () => casino?.roulette.players.findIndex(isUs) ?? -1;

  function sound(notes: [number, number, number][], volume = 1) {
    const loudness = callbacks.loudness() * volume;
    if (!callbacks.hasSound() || loudness <= 0) return;
    notes.forEach((note, i) => setTimeout(() => beep(note, 0.035 * loudness), i * 90));
  }

  const pileGeometry = new THREE.CylinderGeometry(0.036, 0.036, 1, 20);
  const pileMaterials = new Map<string, THREE.Material>();
  function pile(userId: string, chips: number, x: number, z: number) {
    let material = pileMaterials.get(userId);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: colorsOf(userId).shirt, roughness: 0.5 });
      pileMaterials.set(userId, material);
    }
    const chip = new THREE.Mesh(pileGeometry, material);
    chip.raycast = () => {};
    // Higher and higher, but not much
    chip.scale.y = 0.012 * Math.min(1 + Math.log2(chips / 5), 9);
    chip.position.set(x, TOP + 0.01 + chip.scale.y / 2, z);
    piles.add(chip);
  }
  function showPiles({ roulette, blackjack }: CasinoState) {
    piles.clear();
    const owners = [...new Set(roulette.bets.map(({ user_id }) => user_id))];
    for (const { user_id, spot, chips } of roulette.bets) {
      const { x, z } = CELLS[spot];
      const place = owners.indexOf(user_id);
      const [dx, dz] = [((place % 3) - 1) * 0.045, (Math.floor(place / 3) % 2) * 0.07 + 0.05];
      pile(user_id, chips, ROULETTE_AT.x + x + dx, ROULETTE_AT.z + z + dz);
    }
    blackjack.seats.forEach((seat, i) => {
      if (!seat || seat.chips === 0) return;
      handsOf(seat).forEach(({ chips }, hand) => {
        const x = blackjackSeatAt(i).x + handOffset(seat, hand);
        pile(seat.member.user_id, chips, x, BLACKJACK_AT.z + 0.6);
      });
    });
  }

  function updateMachines(now: number) {
    const spins = casino?.spins ?? [];
    machines.show(
      spins.map((spin) => spin && { reels: spin.reels, age: now - spin.at, isWon: spin.won > 0 })
    );
    const played = spins[ownMachine()];
    if (!played) return;
    if (played !== heardSpin) {
      heardSpin = played;
      heardStops = 0;
    }
    const stops = Math.floor((now - played.at - 1_000) / 700) + 1;
    if (stops <= heardStops || heardStops === 3) return;
    heardStops++;
    sound([[320 + heardStops * 60, 260, 0.06]]);
    if (heardStops < 3) return;
    if (played.won >= played.chips * 8)
      sound([523, 659, 784, 1047, 784, 1047].map((note) => [note, note, 0.14]));
    else if (played.won > 0)
      sound([
        [660, 660, 0.1],
        [880, 880, 0.14]
      ]);
  }

  function updateRoulette(now: number) {
    const { phase, numbers } = casino!.roulette;
    const isRolling = phase === 'playing';
    const age = isRolling ? now - (casino!.rouletteUntil - BALL_MS) : Infinity;
    const number = phase === 'waiting' || phase === 'betting' ? null : (numbers.at(-1) ?? null);
    wheel.show(number, age / ROLL_MS, now);
    const shown = shownNumbers(casino!, now);
    if (shown.length !== heardNumbers) {
      if (isRolling && shown.length > heardNumbers) sound([[1400, 900, 0.07]]);
      heardNumbers = shown.length;
    }
    hall.showNumbers(shown);
  }

  function updateBlackjack(now: number) {
    const { seats, turn: whose, dealer, phase } = casino!.blackjack;
    const shown = shownByDealer(casino!, now);
    // The other one is face down until then
    const hidden = phase === 'playing' || (phase === 'over' && shown === 1);
    cards.show([
      ...dealer.slice(0, shown).map((card, i) => ({ card, x: -0.12 + i * 0.24, z: -0.38 })),
      ...(hidden ? [{ card: null, x: 0.12, z: -0.38 }] : []),
      ...seats.flatMap((seat, i) =>
        (seat ? handsOf(seat) : []).flatMap(({ cards }, hand) =>
          cards.map((card, j) => ({
            card,
            // Closer to each other when there are two hands
            x:
              blackjackSeatAt(i).x -
              BLACKJACK_AT.x +
              handOffset(seat!, hand) +
              (seat!.split ? -0.03 + j * 0.045 : -0.06 + j * 0.075),
            z: 0.2 + j * 0.03
          }))
        )
      )
    ]);
    const count = seats.reduce(
      (sum, seat) => sum + (seat ? handsOf(seat).flatMap(({ cards }) => cards).length : 0),
      shown
    );
    if (count > heardCards) sound([[1800, 700, 0.04]], 0.6);
    heardCards = count;
    turn.visible = whose !== null;
    const player = whose === null ? null : seats[whose];
    if (whose === null || !player) return;
    const offset = handOffset(player, Math.max(currentHand(player), 0));
    turn.position.set(blackjackSeatAt(whose).x + offset, TOP + 0.011, -8.68);
    turn.scale.setScalar(player.split ? 0.62 : 1);
  }

  const ownView = (
    at: { x: number; z: number },
    [across, along]: [number, number],
    pitch: number,
    fov: number,
    aspect: number
  ) => {
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const distance = Math.max(across / 2 / (half * aspect), along / 2 / half);
    const eye = fromCasino(at.x, at.z + distance * Math.cos(pitch));
    return {
      eye: new THREE.Vector3(eye.x, TOP - distance * Math.sin(pitch), eye.z),
      yaw: CASINO.rotationY,
      pitch,
      // Through the ceiling, on a phone
      near: Math.max(0.05, distance * 0.55)
    };
  };
  const spotFor = ({ x, z, yaw }: { x: number; z: number; yaw: number }) => ({
    ...fromCasino(x, z),
    yaw: CASINO.rotationY + yaw
  });
  const idle = { pointAt() {}, press() {}, release() {}, update: () => null, toTable: () => null };
  const isWithin = (at: { x: number; z: number }, across: number, along: number) => {
    return (x: number, z: number) => {
      const own = toCasino(x, z);
      return Math.abs(own.x - at.x) < across && Math.abs(own.z - at.z) < along;
    };
  };
  /** The one in front of us, when nobody plays there */
  const closestMachine = (x: number, z: number): number | null => {
    const own = toCasino(x, z);
    const index = Array.from({ length: MACHINE_COUNT }, (_, i) => machineAt(i)).findIndex(
      (at) => Math.abs(own.z - at.z) < 0.95 && Math.abs(own.x - at.x) < 2.2
    );
    return index !== -1 && casino?.machines[index] === null ? index : null;
  };

  const slots: TableGame = {
    ...idle,
    group: machines.group,
    spot() {
      const machine = ownMachine();
      if (machine === -1) return null;
      const { x, z } = machineAt(machine);
      return spotFor({ x: x + 1.35, z, yaw: Math.PI / 2 });
    },
    press: () => callbacks.onact({ do: 'spin', chips: callbacks.chip() }),
    view(fov, aspect) {
      const { x, z } = machineAt(Math.max(ownMachine(), 0));
      const distance = Math.max(0.6 / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / aspect, 1.6);
      const eye = fromCasino(x + 0.4 + distance, z);
      return {
        eye: new THREE.Vector3(eye.x, 1.65, eye.z),
        yaw: CASINO.rotationY + Math.PI / 2,
        pitch: -0.05,
        near: 0.05
      };
    },
    isNear: (x, z) => closestMachine(x, z) !== null
  };
  const roulette: TableGame = {
    ...idle,
    group: hall.group,
    spot() {
      const stand = ownStand();
      return stand === -1 ? null : spotFor(rouletteStandAt(stand));
    },
    update() {
      if (ownStand() === -1 || aimed === null) return null;
      const { x, z } = CELLS[aimed];
      const at = fromCasino(ROULETTE_AT.x + x, ROULETTE_AT.z + z);
      return new THREE.Vector3(at.x, TOP, at.z);
    },
    pointAt(x, z) {
      aimed = spotAt(x, z);
    },
    press() {
      const canBet = casino && ['waiting', 'betting'].includes(casino.roulette.phase);
      if (aimed === null || !canBet) return;
      callbacks.onact({ do: 'bet', spot: aimed, chips: callbacks.chip() });
      sound([[1500, 1100, 0.04]]);
    },
    view: (fov, aspect) =>
      ownView({ ...ROULETTE_AT, z: ROULETTE_AT.z + 0.2 }, [4.4, 2.5], -1.15, fov, aspect),
    toTable(ray) {
      group.updateMatrixWorld();
      const { origin, direction } = ray.clone().applyMatrix4(group.matrixWorld.clone().invert());
      const distance = (TOP - origin.y) / direction.y;
      if (distance <= 0) return null;
      return {
        x: origin.x + direction.x * distance - ROULETTE_AT.x,
        z: origin.z + direction.z * distance - ROULETTE_AT.z
      };
    },
    isNear: isWithin(ROULETTE_AT, 2.9, 1.9)
  };
  const blackjack: TableGame = {
    ...idle,
    group: cards.group,
    spot() {
      const seat = ownSeat();
      return seat === -1 ? null : spotFor(blackjackSeatAt(seat));
    },
    view: (fov, aspect) =>
      ownView({ ...BLACKJACK_AT, z: BLACKJACK_AT.z + 0.25 }, [3.5, 2.3], -1, fov, aspect),
    isNear: isWithin({ ...BLACKJACK_AT, z: BLACKJACK_AT.z + 0.8 }, 2.4, 1.6)
  };

  return {
    group,
    games: { slots, roulette, blackjack },
    closestMachine,
    show(shown: CasinoNow | null) {
      if (shown === casino) return;
      casino = shown;
      piles.clear();
      if (casino) showPiles(casino);
    },
    update(seconds: number) {
      const now = performance.now();
      hall.update(now, seconds);
      hovered.visible = false;
      turn.visible = false;
      if (!casino) return;
      updateMachines(now);
      updateRoulette(now);
      updateBlackjack(now);
      // It would tell what the reels are about to show
      if (casino.spins.every((spin) => !spin || now - spin.at > REELS_MS))
        hall.showRichest(casino.richest);
      if (aimed !== null && ownStand() !== -1 && casino.roulette.phase !== 'playing') {
        const { x, z, width, depth } = CELLS[aimed];
        hovered.visible = true;
        hovered.position.set(ROULETTE_AT.x + x, TOP + 0.012, ROULETTE_AT.z + z);
        hovered.scale.set(width, depth, 1);
      }
    }
  };
}
