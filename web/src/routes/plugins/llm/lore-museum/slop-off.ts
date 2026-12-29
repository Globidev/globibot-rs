// The vibe coding game jam of January 2, 2027: advertised in the house until it's over, which it
// takes over on the day itself (`slop-decor.ts`)
// ponytail: only for this one, delete it afterwards with `slop-decor.ts` and `slop-off.webp`

import type { StarboardPost } from './starboard';

/** The day itself, from midnight in Paris */
const STARTS_AT = Date.UTC(2027, 0, 1, 23);
/** The morning after, in Paris */
const ENDS_AT = Date.UTC(2027, 0, 3, 5);

// `?slopoff` shows the decor before it's time, only to us
const isPreview =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('slopoff');

/** `now` is in milliseconds */
export const isSlopOffSoon = (now: number) => now < ENDS_AT;

/** Instead of Christmas */
export const isSlopOff = (now: number) => isPreview || (now >= STARTS_AT && now < ENDS_AT);

export const SLOP_OFF_DATE = 'Saturday, January 2';

/** What the butler thinks of it */
export const SLOP_OFF_LINES = [
  'There is a Slop-Off on the second of January. I have been told to bring a mop.',
  'On January the second, people will compete at not writing code. I have trained for this all my life.',
  'The Slop-Off is on the second of January. Extra fingers are mandatory. I shall wear larger gloves.',
  'One hears the Slop-Off of January the second may be shown on our television. I have asked it to be brave.'
];

/** And on the day itself */
export const SLOP_DAY_LINES = [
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
