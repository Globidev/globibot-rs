// The vibe coding game jam of January 2, 2027: advertised in the house until it's over, which it
// takes over on the day itself (`slop-decor.ts`)
// ponytail: only for this one, delete it afterwards with `slop-decor.ts`, `slop-board.ts`,
// `slop-live.svelte.ts`, `slop-wheel.ts`, `SlopBoard.svelte`, `WheelPanel.svelte`,
// `slop-prompt.ts`, `SlopPrompt.svelte` and
// `slop-off.webp`

import acceptAll from '$lib/assets/shouts/accept-all.mp3';
import cookModeOn from '$lib/assets/shouts/cook-mode-on.mp3';
import fixItNoMistakes from '$lib/assets/shouts/fix-it-no-mistakes.mp3';
import fullSend from '$lib/assets/shouts/full-send.mp3';
import justOneMorePrompt from '$lib/assets/shouts/just-one-more-prompt.mp3';
import letItCook from '$lib/assets/shouts/let-it-cook.mp3';
import megaCook from '$lib/assets/shouts/mega-cook.mp3';
import noPlanJustShip from '$lib/assets/shouts/no-plan-just-ship.mp3';
import swarmIt from '$lib/assets/shouts/swarm-it.mp3';
import tokensGoBrrr from '$lib/assets/shouts/tokens-go-brrr.mp3';
import ultraCook from '$lib/assets/shouts/ultra-cook.mp3';
import zergIt from '$lib/assets/shouts/zerg-it.mp3';
import type { StarboardPost } from './starboard';

/** The day itself, from midnight in Paris */
const STARTS_AT = Date.UTC(2027, 0, 1, 23);
/** The morning after, in Paris */
const ENDS_AT = Date.UTC(2027, 0, 3, 5);

// `?slopoff` shows the decor before it's time, only to us, and `?slopoff=21:10` the evening as it is
// at that time in Paris, also with seconds: `?slopoff=21:14:50`
const preview =
  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('slopoff');
const isPreview = preview !== null;
const previewShift = shiftTo(preview ?? '', Date.now());

/** How far it is from `now` to that time of the evening, or of the night after it */
export function shiftTo(time: string, now: number): number {
  const [, hours, minutes, seconds = 0] = /^(\d\d):(\d\d)(?::(\d\d))?$/.exec(time) ?? [];
  if (!hours) return 0;
  const day = +hours < 6 ? 24 : 0;
  return STARTS_AT + (((+hours + day) * 60 + +minutes) * 60 + +seconds) * 1000 - now;
}

/** From half an hour before the start only the real time counts, also in tabs that are already open:
 * browsers complete the address with an old `?slopoff=` */
const REAL_FROM = STARTS_AT + 18.5 * 3600 * 1000;
export const withPreview = (shift: number, now: number) => (now < REAL_FROM ? now + shift : now);

/** In milliseconds, like `Date.now()` */
export const slopNow = () => withPreview(previewShift, Date.now());

/** What happens on the evening, in seconds since 1970. `line` is what the butler says then */
export const SLOP_STEPS = [
  {
    at: 1_798_912_800,
    name: 'The key element',
    todo: 'Every game must have it. Then vibe coding begins',
    line: 'It is time for the key element. I have the envelope. It hums.'
  },
  {
    at: 1_798_916_400,
    name: 'Check-in 1',
    todo: 'Players post 4 screenshots or 1 video',
    line: 'The first check-in. Present your slop, please. On a tray, if you can.'
  },
  {
    at: 1_798_920_000,
    name: 'Check-in 2',
    todo: 'Players post 4 screenshots or 1 video',
    line: 'The second check-in. One has seen things on the board that cannot be unseen.'
  },
  {
    at: 1_798_920_900,
    name: 'The curveball',
    todo: 'One more thing that every game must have',
    line: 'It is time for the curveball. Do mind the windows.'
  },
  {
    at: 1_798_923_600,
    name: 'Final check-in',
    todo: 'Players post 4 screenshots or 1 video',
    line: 'The final check-in. An hour remains. I suggest removing features.'
  },
  {
    at: 1_798_927_200,
    name: 'Games are in',
    todo: 'Everything has to be uploaded, and ready to play',
    line: 'Hands off your agents. The games are in. Some of them even start.'
  },
  {
    at: 1_798_928_100,
    name: 'The vote',
    todo: 'Play them, and vote at the board of the cinema',
    line: 'Voting is open, at the board in the cinema. Bribes may be left with me.'
  },
  {
    at: 1_798_931_700,
    name: 'The winner',
    todo: 'Who made the finest slop of all?',
    line: 'The vote is over. I shall now count very slowly, for the drama.'
  }
];
/** What the admin announces that every game must have, by index. `step` is when it's planned */
export const RULES = [
  {
    step: 0,
    name: 'The key element',
    icon: '🔑',
    line: 'Please begin not writing code.'
  },
  {
    step: 3,
    name: 'The curveball',
    icon: '🌀',
    line: 'Kindly work it into your game.'
  }
];
/** Same as in the llm plugin */
export const MAX_RULE_LENGTH = 80;
export const VOTE = 6;
const WINNER = 7;

/** The last one that has begun, -1 before all of them. `now` is in seconds */
export const slopStep = (now: number) => SLOP_STEPS.findLastIndex(({ at }) => now >= at);
export const isVoteOpen = (now: number) => slopStep(now) === VOTE;
export const isVoteOver = (now: number) => slopStep(now) >= WINNER;

/** When something posted then was for */
export function checkInOf(at: number): string {
  // Half an hour late is still late for that one
  const until = (step: number) => SLOP_STEPS[step].at + 1800;
  if (at < SLOP_STEPS[0].at) return 'Warm-up';
  if (at < until(1)) return 'Check-in 1';
  if (at < until(2)) return 'Check-in 2';
  if (at < until(4)) return 'Final check-in';
  return 'The game';
}

export const hostOf = (link: string) => new URL(link).hostname.replace(/^www\./, '');

/** `now` is in milliseconds */
export const isSlopOffSoon = (now: number) => now < ENDS_AT;

/** Instead of Christmas */
export const isSlopOff = (now: number) =>
  (isPreview && now < REAL_FROM) || (now >= STARTS_AT && now < ENDS_AT);

export const SLOP_OFF_DATE = 'Saturday, January 2';

/** What the butler thinks of it */
export const SLOP_OFF_LINES = [
  'There is a Slop-Off on the second of January. I have been told to bring a mop.',
  'On January the second, people will compete at not writing code. I have trained for this all my life.',
  'The Slop-Off is on the second of January. Extra fingers are mandatory. I shall wear larger gloves.',
  'One hears the Slop-Off of January the second may be shown on our television. I have asked it to be brave.'
];

/** Whoever writes it gets the small robots of the house around them for a while */
export const callsSwarm = (text: string) => /\bswarm/i.test(text);
export const SWARM_SECONDS = 25;

/** Stickers around the TV. One at random is shouted after the airhorn of each step: `said` is made with
 * ElevenLabs (the voice "Tyler - Energetic Arena Announcer") */
export const SHOUTS = [
  { text: '🐝 SWARM IT', said: swarmIt, color: '#facc15', ink: '#18181b' },
  { text: 'ZERG IT', said: zergIt, color: '#7c3aed', ink: '#d9f99d' },
  { text: '🔥 MEGACOOK', said: megaCook, color: '#dc2626', ink: '#fef08a' },
  { text: 'FULL SEND', said: fullSend, color: '#0b0b12', ink: '#22d3ee' },
  { text: '👨‍🍳 COOK MODE: ON', said: cookModeOn, color: '#ffffff', ink: '#ea580c' },
  { text: 'JUST ONE MORE PROMPT', said: justOneMorePrompt, color: '#ec4899', ink: '#ffffff' },
  { text: 'NO PLAN, JUST SHIP', said: noPlanJustShip, color: '#22d3ee', ink: '#18181b' },
  { text: 'TOKENS GO BRRR', said: tokensGoBrrr, color: '#a3e635', ink: '#18181b' },
  { text: '🧠 ULTRACOOK', said: ultraCook, color: '#f97316', ink: '#ffffff' },
  { text: 'ACCEPT ALL', said: acceptAll, color: '#16a34a', ink: '#ffffff' },
  { text: 'FIX IT. NO MISTAKES.', said: fixItNoMistakes, color: '#0b0b12', ink: '#f87171' },
  { text: 'LET IT COOK', said: letItCook, color: '#facc15', ink: '#b91c1c' }
];
export type Shout = (typeof SHOUTS)[number];
export const randomShout = () => SHOUTS[Math.floor(Math.random() * SHOUTS.length)];

/** On the blimp */
export const SLOP_NEWS = [
  'Limits reset in 5 hours',
  'Local house adds a feature, regrets it',
  'Experts agree: swarm it',
  'AI still bad at trees',
  'Pigs file complaint: slop too sloppy'
];

/** And on the day itself */
export const SLOP_DAY_LINES = [
  'The terminal by the television answers anything one types. Some of it is even correct.',
  'It is raining em dashes on the terrace. I had asked for commas.',
  'The dog has six legs today. He is considerably faster. We do not speak of it.',
  'My new glove has a finger for every occasion. There are nine occasions.',
  'Nobody ordered the spaghetti on the ceiling. It was generated.',
  'The trophy is held up by volunteers. So far I have only found the hands.',
  'There is a wizard on the terrace. He tells me he is production-ready.',
  'I have corrected the spelling of every sign in the house. They are now worse.',
  'The purple in the pool is not a leak. It is a gradient.',
  'Do not make eye contact with the game controller. It started it.',
  'I asked an agent to tidy the cellar. The cellar is gone. It was very proud.',
  'Everyone keeps shouting to swarm it. I have not been told what it is. I stand well back.',
  'I would fetch your coat, but I have reached my limit. I reset in five hours.',
  'One of them has been compiling since breakfast. We bring it tea.',
  'The small robots are agents. Each reports to another one. None of them reports to me.'
];

/** Which pictures of the channel about AI hang in the house: the wide ones that are large enough to be
 * of a game, not of a line of text. The ones with reactions first, then the latest */
export const slopPicks = (posts: StarboardPost[]): StarboardPost[] =>
  posts
    .filter(({ image }) => {
      if (!image) return false;
      const ratio = image.width / image.height;
      return image.width >= 1200 && ratio >= 1.3 && ratio <= 2.4;
    })
    .toSorted((a, b) => b.posted_at - a.posted_at)
    // For the best ones of last year not to hide what's new
    .slice(0, 40)
    .toSorted((a, b) => b.stars - a.stars);

/** What the signs and the posters of the house say on the day */
const MISSPELT: Record<string, string> = {
  'MOVIE NIGHT': 'MOIVE NIGHHT',
  'SECOND SCREEN': 'SECNOD SCREEEN',
  'INSERT COIN': 'INSRET CIONN',
  'THE PUB': 'THE PBUB',
  'LAN PARTY': 'LAN PRATTY',
  'HALL OF FAME': 'HALL OF FAMF',
  'JAM SESSION': 'JAM SESSSON',
  KITCHEN: 'KITCHCHEN',
  DARTS: 'DRATS',
  KARAOKE: 'KARAOAOKE',
  'DRAW SOMETHING': 'DARW SOMEHTING',
  'SWEET DREAMS': 'SWEAT DERAMS',
  BOWLING: 'BOWLILNG',
  BOXING: 'BOXNIG',
  'GO-KARTS': 'GO-KRATS',
  'THE ARENA': 'THE AERNEA',
  CASINO: 'CASNIO',
  'LASER TAG': 'LAZSER TGA',
  'THE LARGE DONER': 'THE LAGRE DNOER',
  'THE GLOBINATOR': 'THE GLOBINATATOR',
  'LORE OF THE RINGS': 'LORE OF THE RIGNS',
  'SLEEPLESS ON THE COUCH': 'SLEPLESS ON THE COCUH',
  'ATTACK OF THE TOMATOES': 'ATACK OF TEH TOMATOTOES',
  'DUCK HARD': 'DUCK HADR',
  'FRY ANOTHER DAY': 'FRY ANOHTER DYA',
  'THE GOOD, THE BAD AND THE PASTA': 'THE GOOD, THE BAD AND THE THE'
};
/** Anything else, like names, stays as it is */
export const signText = (text: string) => (isSlopOff(Date.now()) ? (MISSPELT[text] ?? text) : text);
