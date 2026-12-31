// New Year's Eve in the house: a countdown to every midnight, and fireworks after each. Only
// depends on the time, so everyone sees the same
// ponytail: the clock of each visitor, someone whose is off celebrates early or late

import donerLanded from '$lib/assets/new-year/doner-landed.mp3';
import letsGo from '$lib/assets/new-year/lets-go.mp3';
import makeSomeNoise from '$lib/assets/new-year/make-some-noise.mp3';

/** From the first to the last. In hours from UTC, in winter */
const MIDNIGHTS = [
  { city: 'Paris', offset: 1 },
  { city: 'London', offset: 0 },
  { city: 'New York', offset: -5 },
  { city: 'Chicago', offset: -6 },
  { city: 'Los Angeles', offset: -8 }
];
const HOUR_MS = 3600 * 1000;
const STARTS_BEFORE_MS = 12 * HOUR_MS;
const ENDS_AFTER_MS = HOUR_MS;
/** After each midnight: two minutes, then the finale */
export const FINALE_SECONDS = 30;
export const FIREWORKS_SECONDS = 120 + FINALE_SECONDS;

export type NewYear = {
  year: number;
  next: { city: string; seconds: number } | null;
  // The last midnight, and for how long it has been the new year there
  latest: { city: string; seconds: number } | null;
};

const midnightOf = (year: number, offset: number) => Date.UTC(year, 0, 1) - offset * HOUR_MS;

/** The new year that comes, or that just came. `now` is in milliseconds */
function yearAt(now: number): number {
  const date = new Date(now);
  return date.getUTCFullYear() + (date.getUTCMonth() === 11 ? 1 : 0);
}

/** Null when there's no party */
export function newYearAt(now: number): NewYear | null {
  const year = yearAt(now);
  const midnights = MIDNIGHTS.map(({ city, offset }) => ({ city, at: midnightOf(year, offset) }));
  const [first, last] = [midnights[0].at, midnights[midnights.length - 1].at];
  if (now < first - STARTS_BEFORE_MS || now >= last + ENDS_AFTER_MS) return null;
  const next = midnights.find(({ at }) => at > now);
  const latest = midnights.findLast(({ at }) => at <= now);
  return {
    year,
    next: next ? { city: next.city, seconds: (next.at - now) / 1000 } : null,
    latest: latest ? { city: latest.city, seconds: (now - latest.at) / 1000 } : null
  };
}

/** Before midnight, for the doner to come down */
export const PREVIEW_SECONDS = 75;

/** How far the clock has to be moved to see it `seconds` before the first midnight */
export const previewShift = (now: number, seconds: number) =>
  midnightOf(yearAt(now), MIDNIGHTS[0].offset) - seconds * 1000 - now;

/** From a few days before, for the ones who aren't in the house */
export const isNewYearSoon = (now: number) => {
  const daysLeft = (midnightOf(yearAt(now), MIDNIGHTS[0].offset) - now) / HOUR_MS / 24;
  return (daysLeft > 0 && daysLeft < 5) || newYearAt(now) !== null;
};

export const isCelebrating = ({ latest }: NewYear) =>
  latest !== null && latest.seconds < FIREWORKS_SECONDS;

/** Like 03:07:09, without the hours when there are none */
export function clockText(seconds: number): string {
  const left = Math.ceil(seconds);
  const parts = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60];
  return (parts[0] === 0 ? parts.slice(1) : parts)
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

// Made with ElevenLabs
const SHOUTS = [donerLanded, letsGo, makeSomeNoise];
/** Who shouts at the midnight of a city: the address of the recording */
export const shoutOf = (city: string) =>
  SHOUTS[MIDNIGHTS.findIndex((midnight) => midnight.city === city) % SHOUTS.length];

const WAITING_LINES = [
  'Champagne? Do mind the pool, it has claimed several of us already.',
  'I have asked the fireworks to begin precisely on time. They were most agreeable.',
  'The bossman offered to garnish the champagne. I declined on your behalf.',
  'Do stay close to the railing. The view is excellent, and the railing is new.',
  'A doner of nine metres will descend from the sky at midnight. I was outvoted.',
  'There are sparklers. Hold Y, or write /sparkler in the chat. At arm’s length, if you please.',
  'I am wearing the hat. We shall not speak of the hat.',
  'One hears there will be resolutions. I shall forget them all by Tuesday.'
];
const LINE_SECONDS = 24;

/** What the butler says now. Changes when it's time to say something else */
export function butlerLine({ year, next, latest }: NewYear): string {
  if (latest && latest.seconds < 30) return `Happy New Year, ${latest.city}! To ${year}!`;
  if (latest && latest.seconds < 90) return 'To absent friends, and to the ones who came.';
  if (next && next.seconds <= 10) return 'All together now!';
  if (next && next.seconds <= 60) return `One minute, ${next.city}. Glasses, everyone.`;
  if (next && next.seconds <= 600) return `It is nearly midnight in ${next.city}. To the terrace!`;
  const since = Math.floor((next?.seconds ?? latest?.seconds ?? 0) / LINE_SECONDS);
  return WAITING_LINES[since % WAITING_LINES.length];
}
