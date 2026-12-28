// The vibe coding game jam of January 2, 2027: advertised in the house until it's over
// ponytail: only for this one, delete it (and `slop-off.webp`) afterwards

/** The morning after, in Paris */
const ENDS_AT = Date.UTC(2027, 0, 3, 5);

/** `now` is in milliseconds */
export const isSlopOffSoon = (now: number) => now < ENDS_AT;

export const SLOP_OFF_DATE = 'Saturday, January 2';

/** What the butler thinks of it */
export const SLOP_OFF_LINES = [
  'There is a Slop-Off on the second of January. I have been told to bring a mop.',
  'On January the second, people will compete at not writing code. I have trained for this all my life.',
  'The Slop-Off is on the second of January. Extra fingers are mandatory. I shall wear larger gloves.',
  'One hears the Slop-Off of January the second may be shown on our television. I have asked it to be brave.'
];
