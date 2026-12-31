// The Slop-Off as it goes: what its players posted, what was thrown at it, and who won. The llm
// plugin (`slop_off.rs`) has it all. The board (`slop-board.ts`) and its panel show it
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { hostOf, RULES, SLOP_STEPS, slopStep } from './slop-off';

/** Same as in the llm plugin, like all of these */
export type SlopMedia = { id: string; is_video: boolean; width: number; height: number };
export type SlopPost = {
  id: string;
  /** In seconds since 1970 */
  at: number;
  text: string;
  /** To play it, or anything else */
  links: string[];
  media: SlopMedia[];
  /** On Discord only, like a zip */
  has_file: boolean;
  /** To the message on Discord */
  link: string;
};
export type SlopEntry = {
  member: DiscordMember;
  /** The oldest first */
  posts: SlopPost[];
  /** How many of each of `THROWS` */
  thrown: number[];
  /** Only the admin sees these */
  is_hidden: boolean;
  /** Null while they're a secret */
  votes: number | null;
  /** In chips, of everyone. Older plugins have no bets */
  bets?: number;
  own_bet?: number;
};
/** `at` is in seconds */
export type SlopRule = { text: string; at: number };
export type SlopOff = {
  /** In the order they first posted */
  entries: SlopEntry[];
  votes: number;
  own_vote: string | null;
  /** `at` is in seconds */
  winner: { user_id: string; at: number } | null;
  /** By index in `RULES`, null until they're announced. Older plugins have none */
  rules?: (SlopRule | null)[];
  /** Of what the key element or the curveball can be. Older plugins have none */
  wheel?: SlopWheel;
  /** What our bets gave us, null until they're paid */
  own_won?: number | null;
  is_admin: boolean;
};
/** `at` is in milliseconds, `age` too: how long ago that was when we asked */
export type SlopSpin = { index: number; at: number; age: number };
export type SlopWheel = {
  /** None while it's covered, but for its admins */
  options: string[];
  spin: SlopSpin | null;
  /** Older plugins don't know about its drape */
  is_covered?: boolean;
  /** By index in `RULES`. It's only for the curveball with older plugins, without what follows */
  kind?: number;
  /** Whether its admin wants it on, null for it to come off by itself */
  drape?: boolean | null;
  /** What's on the one of each of `RULES`, only for its admins */
  lists?: string[][] | null;
};
/** Of the terminal */
export type SlopLine = {
  id: number;
  member: DiscordMember;
  text: string;
  /** Null while the model thinks */
  answer: string | null;
  /** When its answer came to this page, null when it was already there. Not from the plugin */
  answered_at?: number;
};
export type SlopPrompt = {
  /** The oldest first */
  lines: SlopLine[];
  own_left: number;
  /** For everyone together */
  left: number;
  is_open: boolean;
};
export const MAX_PROMPT_CHARS = 160;
export type SlopNews =
  | { type: 'slop_off_changed' }
  /** Once it's asked, then again with its answer */
  | { type: 'slop_prompted'; line: SlopLine }
  /** Both by user */
  | { type: 'slop_thrown'; by: string; entry: string; kind: number; count: number };
export type SlopThrow = Extract<SlopNews, { type: 'slop_thrown' }>;

const CHARS_PER_SECOND = 70;
/** What's on the terminal of an answer, which comes letter by letter. `now` is of `performance` */
export function typedPart({ answer, answered_at }: SlopLine, now: number): string {
  if (answer === null) return '.'.repeat(1 + (Math.floor(now / 400) % 3));
  if (answered_at === undefined) return answer;
  const count = Math.max(Math.floor(((now - answered_at) / 1000) * CHARS_PER_SECOND), 0);
  return [...answer].slice(0, count).join('');
}

/** With a line that's new, or that has its answer now */
export function withLine(prompt: SlopPrompt, line: SlopLine, now: number): SlopPrompt {
  const { lines, left } = prompt;
  const i = lines.findIndex(({ id }) => id === line.id);
  if (i === -1) return { ...prompt, lines: [...lines, line].slice(-MAX_LINES), left: left - 1 };
  // Asked for again meanwhile
  if (lines[i].answer !== null) return prompt;
  return { ...prompt, lines: lines.with(i, { ...line, answered_at: now }) };
}
const MAX_LINES = 40;

/** In chips, for all our bets */
export const MAX_BETS = 500;
/** All bets share one pot: what a chip on that game would give for now. Null without any */
export function oddsOf(slop: SlopOff, { bets = 0 }: SlopEntry): number | null {
  const pot = slop.entries.reduce((sum, entry) => sum + (entry.bets ?? 0), 0);
  return bets > 0 ? pot / bets : null;
}
export const ownBets = (slop: SlopOff | null) =>
  slop?.entries.reduce((sum, entry) => sum + (entry.own_bet ?? 0), 0) ?? 0;

export const THROWS = ['🔥', '🍅'];
const API = '/plugin-api/llm/slop-off';

export const slopImage = ({ id }: SlopMedia, small: boolean) =>
  `${API}/image?id=${id}&small=${small}`;
export const slopVideo = ({ id }: SlopMedia) => `${API}/video?id=${id}`;

/** Of the players only */
export const playersOf = (slop: SlopOff | null) =>
  slop?.entries.filter(({ is_hidden }) => !is_hidden) ?? [];

/** Where to play someone's game: the first link of their latest post that has one. Null when there's
 * none, or only on their own computer */
export function gameOf({ posts }: SlopEntry): string | null {
  const isOnline = (link: string) => !/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(hostOf(link));
  const links = posts.toReversed().flatMap((post) => post.links);
  return links.find(isOnline) ?? null;
}

export const winnerOf = (slop: SlopOff | null): SlopEntry | null =>
  slop?.entries.find(({ member }) => member.user_id === slop.winner?.user_id) ?? null;

/** What was announced, the first one first */
export const rulesOf = (slop: SlopOff | null) =>
  RULES.flatMap((kind, i) => {
    const rule = slop?.rules?.[i];
    return rule ? [{ ...kind, ...rule }] : [];
  });

/** What comes next, but for what was announced before its time. `now` is in seconds */
export function nextStep(slop: SlopOff | null, now: number) {
  const known = rulesOf(slop).map(({ step }) => step);
  return SLOP_STEPS.find((_, i) => i > slopStep(now) && !known.includes(i));
}

const LATE_SECONDS = 900;
/** What should be announced by now. Not for long: maybe it was, on Discord only */
export function awaitedRule(slop: SlopOff | null, now: number) {
  const step = slopStep(now);
  const i = RULES.findIndex((rule) => rule.step === step);
  if (i === -1 || !slop?.rules || slop.rules[i]) return null;
  return now - SLOP_STEPS[step].at < LATE_SECONDS ? RULES[i] : null;
}

const CEREMONY_SECONDS = 120;
/** For how long the winner has been known, null when nobody celebrates */
export function ceremonySeconds(slop: SlopOff | null, now: number): number | null {
  if (!slop?.winner) return null;
  const seconds = now - slop.winner.at;
  // Clocks differ a bit
  return seconds > -10 && seconds < CEREMONY_SECONDS ? Math.max(seconds, 0) : null;
}

export function followSlopOff() {
  /** Null without it, like with an older plugin */
  let slop = $state.raw<SlopOff | null>(null);
  /** Null with an older plugin */
  let prompt = $state.raw<SlopPrompt | null>(null);
  let throws: SlopThrow[] = [];
  let timeout: ReturnType<typeof setTimeout> | undefined;

  async function load() {
    try {
      const response = await fetch(API);
      if (response.ok) slop = await response.json();
    } catch (err) {
      // Asked for again at the next change
      console.warn('No Slop-Off:', err);
    }
  }
  async function loadPrompt() {
    try {
      const response = await fetch(`${API}/prompt`);
      if (!response.ok) return;
      const next: SlopPrompt = await response.json();
      // What's being typed goes on, also when its answer came here first
      const lines = next.lines.map((line) => {
        const known = prompt?.lines.find(({ id }) => id === line.id);
        return known && known.answer !== null ? known : line;
      });
      prompt = { ...next, lines };
    } catch (err) {
      console.warn('No terminal:', err);
    }
  }
  /** What went wrong, null when it's asked */
  async function ask(text: string): Promise<string | null> {
    try {
      const response = await fetch(`${API}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      void loadPrompt();
      if (response.ok) return null;
      if (response.status === 409) return 'One at a time: it still thinks about your last one.';
      if (response.status === 429) return 'No prompts left.';
      if (response.status === 403) return "It isn't open yet.";
    } catch {
      // Said below
    }
    return "It didn't go through. Try again.";
  }
  /** Not everyone at once, and once for a few changes in a row */
  function loadSoon() {
    timeout ??= setTimeout(
      () => {
        timeout = undefined;
        void load();
      },
      200 + Math.random() * 600
    );
  }
  async function post(path: string, body: object): Promise<boolean> {
    try {
      const response = await fetch(`${API}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      return response.ok;
    } catch {
      return false;
    }
  }
  /** Shown at once: what the plugin has comes right after */
  async function vote(entry: string) {
    const isCounted = await post('vote', { entry });
    if (isCounted && slop) slop = { ...slop, own_vote: entry };
    return isCounted;
  }

  void load();
  void loadPrompt();
  return {
    get prompt() {
      return prompt;
    },
    ask,
    get slop() {
      return slop;
    },
    hear(news: SlopNews) {
      if (news.type === 'slop_off_changed') return loadSoon();
      if (news.type === 'slop_prompted') {
        if (prompt) prompt = withLine(prompt, news.line, performance.now());
        return;
      }
      throws.push(news);
      if (!slop) return;
      const entries = slop.entries.map((entry) => {
        if (entry.member.user_id !== news.entry) return entry;
        return { ...entry, thrown: entry.thrown.with(news.kind, news.count) };
      });
      slop = { ...slop, entries };
    },
    /** To see them fly, once each */
    takeThrows() {
      const taken = throws;
      throws = [];
      return taken;
    },
    vote,
    bet: (entry: string, chips: number) => post('bet', { entry, chips }),
    throwAt: (entry: string, kind: number) => post('throw', { entry, kind }),
    crown: (entry: string | null) => post('crown', { entry }),
    /** By index in `RULES`, null to take it back */
    announce: (kind: number, text: string | null) => post('announce', { kind, text }),
    /** `kind` is an index in `RULES`, for all of these */
    addToWheel: (kind: number, text: string) => post('wheel', { kind, add: text }),
    removeFromWheel: (kind: number, text: string) => post('wheel', { kind, remove: text }),
    putOnWheel: (kind: number) => post('wheel', { show: kind }),
    drapeWheel: (isOn: boolean) => post('wheel', { drape: isOn }),
    spinWheel: (kind: number) => post('spin', { kind }),
    hide: (entry: string, isHidden: boolean) => post('hide', { entry, is_hidden: isHidden }),
    loadPrompt,
    stop: () => clearTimeout(timeout)
  };
}
