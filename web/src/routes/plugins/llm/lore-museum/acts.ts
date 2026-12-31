// What people do with their whole body: dances, sitting on the floor... By index in `ACTS` in their
// pose, so only ever add some at the end. The plugin only passes it on, and knows none of them

export type ActInfo = {
  /** After a `/` in the chat */
  command: string;
  emoji: string;
  name: string;
  /** Null goes on until they walk away */
  seconds: number | null;
  /** The dance floor moves with them */
  isDance?: boolean;
  /** They keep what's in their hands, instruments too */
  canHold?: boolean;
  /** How high their eyes are, when they aren't standing */
  eyes?: number;
  /** How far in front of where they are their middle is, when they're on the floor */
  middle?: number;
};

export const ACTS: ActInfo[] = [
  { command: 'disco', emoji: '🕺', name: 'Disco', seconds: null, isDance: true, canHold: true },
  { command: 'robot', emoji: '🤖', name: 'Robot', seconds: null, isDance: true, canHold: true },
  {
    command: 'headbang',
    emoji: '🤘',
    name: 'Headbang',
    seconds: null,
    isDance: true,
    canHold: true
  },
  { command: 'sit', emoji: '🧘', name: 'Sit', seconds: null, canHold: true, eyes: 1.05 },
  { command: 'lie', emoji: '😴', name: 'Lie down', seconds: null, eyes: 0.4, middle: -0.8 },
  { command: 'facepalm', emoji: '🤦', name: 'Facepalm', seconds: 2.6 },
  { command: 'shrug', emoji: '🤷', name: 'Shrug', seconds: 1.8 },
  { command: 'bow', emoji: '🙇', name: 'Bow', seconds: 2.2 },
  { command: 'zombie', emoji: '🧟', name: 'Zombie', seconds: null },
  { command: 'pushups', emoji: '💪', name: 'Push-ups', seconds: null, eyes: 0.6, middle: 0.7 },
  { command: 'sparkler', emoji: '🎇', name: 'Sparkler', seconds: null },
  { command: 'lantern', emoji: '🏮', name: 'Sky lantern', seconds: 3.4 },
  { command: 'cheers', emoji: '🥂', name: 'Cheers', seconds: 6 }
];
const indexOf = (command: string) => ACTS.findIndex((act) => act.command === command);
// They have something in their hands, see `showProp` in `character.ts`
export const [SPARKLER, LANTERN, CHEERS] = ['sparkler', 'lantern', 'cheers'].map(indexOf);

const DANCES = ACTS.flatMap(({ isDance }, index) => (isDance ? [index] : []));
/** One of the dances, at random */
const RANDOM_DANCE = 'dance';
const COMMANDS = [RANDOM_DANCE, ...ACTS.map(({ command }) => command)];

/** The ones that `text` is the start of */
export const suggestCommands = (text: string): string[] =>
  /^\/\w*$/.test(text)
    ? COMMANDS.filter((command) => command.startsWith(text.slice(1).toLowerCase()))
    : [];

/** What a message of the chat does, by index. Null when it's only a message */
export function actOf(text: string, random = Math.random()): number | null {
  const command = text.trim().toLowerCase();
  if (command === `/${RANDOM_DANCE}`) return DANCES[Math.floor(random * DANCES.length)];
  const index = ACTS.findIndex((act) => command === `/${act.command}`);
  return index === -1 ? null : index;
}

// Everyone dances to the same one, by the clock: pages can't hear the music
const BEATS_PER_SECOND = 2;
export const beatAt = (now: number) => (now / 1000) * BEATS_PER_SECOND;

export const HIP_HEIGHT = 0.68;
export const SHOULDER_HEIGHT = 1.28;
export const ARM_LENGTH = 0.58;

/** Angles in radians. Of arms and legs: forwards, then away from the body */
type Limb = [forwards: number, outwards: number];
type Turn = [up: number, left: number, side: number];
export type Stance = {
  leftArm: Limb;
  rightArm: Limb;
  leftLeg: Limb;
  rightLeg: Limb;
  head: Turn;
  /** From the hips */
  body: Turn;
  hip: number;
  /** Of the hips, to the right. The feet stay */
  sway: number;
  /** Of everything, from the feet. Negative falls forwards */
  tilt: number;
  /** With straight legs on the floor */
  isSeated: boolean;
};

const STANDING: Stance = {
  leftArm: [0, 0.08],
  rightArm: [0, 0.08],
  leftLeg: [0, 0],
  rightLeg: [0, 0],
  head: [0, 0, 0],
  body: [0, 0, 0],
  hip: HIP_HEIGHT,
  sway: 0,
  tilt: 0,
  isSeated: false
};

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** From -1 to 1 and back in `beats`, staying a bit at both */
const swing = (beat: number, beats: number) =>
  Math.max(-1, Math.min(1, 1.6 * Math.sin((beat / beats) * 2 * Math.PI)));
/** From 0 to 1 and back, once per beat */
const bounce = (beat: number) => 0.5 - 0.5 * Math.cos(beat * 2 * Math.PI);

// Left arm, right arm, head and body, one per beat
const ROBOT = [
  [1.55, 0, 0.7, 0.3],
  [1.55, 1.55, 0, 0],
  [0, 1.55, -0.7, -0.3],
  [2.6, 0.5, 0, -0.3]
];

const STANCES: Record<string, (beat: number) => Partial<Stance>> = {
  disco(beat) {
    // Up to the right, then down to the left
    const up = (swing(beat, 4) + 1) / 2;
    return {
      rightArm: [mix(0.6, 2.8, up), mix(-0.65, 0.55, up)],
      leftArm: [-0.25, 0.5],
      leftLeg: [0, 0.12],
      rightLeg: [0, 0.12],
      head: [mix(-0.15, 0.2, up), mix(0.35, -0.35, up), 0],
      body: [0, mix(0.25, -0.2, up), 0],
      hip: HIP_HEIGHT - 0.06 * bounce(beat),
      sway: 0.08 * swing(beat, 2)
    };
  },
  robot(beat) {
    const step = Math.floor(beat);
    const [before, after] = [step + 3, step].map((i) => ROBOT[i % ROBOT.length]);
    const share = Math.min((beat - step) / 0.2, 1);
    const [left, right, head, body] = before.map((from, i) => mix(from, after[i], share));
    return {
      leftArm: [left, 0.08],
      rightArm: [right, 0.08],
      head: [0, head, 0],
      body: [0, body, 0],
      hip: HIP_HEIGHT - 0.03 * (1 - share)
    };
  },
  headbang(beat) {
    const down = bounce(beat);
    return {
      leftArm: [0.5 + 0.2 * down, 0.15],
      rightArm: [2.7 - 0.35 * down, 0.2],
      leftLeg: [0, 0.2],
      rightLeg: [0, 0.2],
      head: [mix(0.25, -0.75, down), 0, 0],
      body: [mix(-0.08, -0.4, down), 0, 0],
      hip: HIP_HEIGHT - 0.06 * down
    };
  },
  sit: (beat) => ({
    leftArm: [0.55, 0.12],
    rightArm: [0.55, 0.12],
    leftLeg: [Math.PI / 2, 0.3],
    rightLeg: [Math.PI / 2, 0.3],
    body: [0.06 + 0.015 * Math.sin(beat / 2), 0, 0],
    hip: 0.11,
    isSeated: true
  }),
  lie: (beat) => ({
    leftArm: [0, 0.45],
    rightArm: [2.9, 0.35],
    leftLeg: [0.02, 0.12],
    rightLeg: [0.02, 0.12],
    head: [-0.08 + 0.02 * Math.sin(beat / 2), 0, 0],
    tilt: Math.PI / 2
  }),
  facepalm: (beat) => ({
    rightArm: [2.36, -0.6],
    head: [-0.3, 0.12 * Math.sin(beat * 2.2), 0],
    body: [-0.1, 0, 0]
  }),
  shrug: () => ({ leftArm: [1, 0.75], rightArm: [1, 0.75], head: [0.05, 0, 0.25] }),
  bow: () => ({
    leftArm: [-0.5, 0.1],
    rightArm: [0.95, -0.65],
    head: [-0.2, 0, 0],
    body: [-1, 0, 0]
  }),
  zombie(beat) {
    const slow = Math.sin(beat * 0.9);
    return {
      leftArm: [1.5 + 0.1 * Math.sin(beat * 1.3), 0],
      rightArm: [1.3 + 0.1 * slow, 0],
      leftLeg: [0.12 * slow, 0.05],
      rightLeg: [-0.12 * slow, 0.05],
      head: [0.1, 0, 0.35 + 0.08 * Math.sin(beat * 0.7)],
      body: [-0.12, 0.08 * slow, 0.1 * slow]
    };
  },
  pushups(beat) {
    // Without elbows: they go further apart, for the hands to stay on the floor
    const height = mix(0.55, 0.26, bounce(beat / 4));
    const lean = Math.asin(height / SHOULDER_HEIGHT);
    const arm: Limb = [Math.PI / 2 - lean, Math.acos(height / ARM_LENGTH)];
    return { leftArm: arm, rightArm: arm, head: [0.35, 0, 0], tilt: lean - Math.PI / 2 };
  },
  sparkler(beat) {
    // An eight in the air, above and in front of them
    const around = beat * 1.6;
    const across = Math.sin(around);
    return {
      rightArm: [2.05 + 0.32 * Math.sin(2 * around), 0.42 + 0.5 * across],
      leftArm: [0.15, 0.2],
      head: [0.15, -0.2 * across, 0],
      body: [0, -0.08 * across, 0],
      hip: HIP_HEIGHT - 0.03 * bounce(beat / 2)
    };
  },
  lantern(beat) {
    const arm: Limb = [2.2 + 0.04 * Math.sin(beat), -0.12];
    return { leftArm: arm, rightArm: arm, head: [0.35, 0, 0] };
  },
  cheers(beat) {
    // Towards the others, with a small nod
    const nod = Math.sin(beat * 1.5);
    return { rightArm: [1.85 + 0.07 * nod, -0.1], head: [0.08 * nod, 0, 0] };
  }
};

export const stanceOf = (index: number, beat: number): Stance => ({
  ...STANDING,
  ...STANCES[ACTS[index].command](beat)
});
