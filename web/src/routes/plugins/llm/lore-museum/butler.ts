/**
 * Sir Globington Globsworth. Walks through the house and upstairs by the clock, like the bossman,
 * with champagne for everyone
 */
import * as THREE from 'three';
import { createCharacter } from './character';
import { LANDING } from './bedrooms';
import { cabinAt, CABINS, floorAt, inFrontOfCabin, RIDES } from './floors';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { createRound, type RoutePoint } from './rounds';
import { cylinder } from './living-room';
import { buildPartyHat, buildSantaHat, mesh } from './accessories';
import { KITCHENS, type Errand } from './orders';
import { isChristmas } from './house';
import { cityLines } from './city-life';
import { buildLargeGlove, buildWizardHat } from './slop-decor';
import { isSlopOff, isSlopOffSoon, SLOP_DAY_LINES, SLOP_OFF_LINES } from './slop-off';

const WALK_SPEED = 1.3;
/** On New Year's Eve he stays on the terrace, next to the way out of the house */
const PARTY_SPOT = { x: 4, z: 17.4 };
// How close someone has to be for him to turn to them, and to greet them
const NOTICE_DISTANCE = 5;
export const TALK_DISTANCE = 3;
/** Of what people write */
export const HEARING_DISTANCE = 6;

const [UP, DOWN] = (['bedrooms', 'house'] as const).map(
  (floor) => RIDES.find(({ from, to }) => to === floor && from !== 'museum' && from !== floor)!
);
const { house: CABIN_BELOW, bedrooms: CABIN_ABOVE } = CABINS;

/** `lines` are what he may say where he stays */
const ROUTE: (RoutePoint & { lines?: string[] })[] = [
  // Where visitors arrive
  {
    x: -1.8,
    z: 8.2,
    seconds: 16,
    lines: [
      'Do wipe your feet. Or your wheels, as the case may be.',
      'Welcome to the Movie House. Dinner is whatever the bossman says it is.',
      'The door is always open. I have asked about that. Repeatedly.'
    ]
  },
  { x: 5, z: 9.8 },
  // The dining table
  {
    x: 14.8,
    z: 9.6,
    seconds: 10,
    lines: [
      'The good silver is for guests. The rest of you know where the plastic forks are.',
      'Someone has left chilli sauce on the mahogany.',
      'Dinner is served at eight. It is doner. It is always doner.'
    ]
  },
  { x: 19.3, z: 9.4 },
  { x: 19.3, z: -3.4 },
  // The kitchen
  {
    x: 28,
    z: -3.6,
    seconds: 10,
    lines: [
      'We have a full kitchen now. I look forward to nobody using it.',
      "The air fryer is Dory's. The rest of us may look at it.",
      'Someone has labelled the leftovers "lore". I shall not open them.'
    ]
  },
  { x: 19.3, z: -3.4 },
  { x: 9.3, z: -1.2 },
  { x: 9.3, z: -10.4 },
  // Upstairs
  { ...CABIN_BELOW, seconds: 1.5 },
  { x: UP.x, z: UP.z, seconds: 3.2, isJump: true },
  { ...CABIN_ABOVE, seconds: 0.5, isJump: true },
  { x: 0, z: LANDING.north + 5 },
  {
    x: 0.6,
    z: LANDING.south + 11,
    seconds: 14,
    lines: [
      'I have turned down the beds. One of them was a race car.',
      'Fresh towels are on their way. They have been on their way since Tuesday.',
      'Quiet hours are from ten to six. It says so on a sign nobody has read.'
    ]
  },
  { x: 0, z: LANDING.north + 5 },
  { ...CABIN_ABOVE, seconds: 1.5 },
  { x: DOWN.x, z: DOWN.z, seconds: 3.2, isJump: true },
  { ...CABIN_BELOW, seconds: 0.5, isJump: true },
  { x: 9.3, z: -10.4 },
  // The couches
  {
    x: 7,
    z: -6.6,
    seconds: 10,
    lines: [
      'Popcorn is not a soft furnishing.',
      'I have plumped the cushions. Kindly do not enjoy them too much.',
      'Feet off the couch. Hooves as well.'
    ]
  },
  { x: 7, z: -0.7 },
  { x: -7, z: -0.5 },
  { x: -10.6, z: -2 },
  // The LAN party
  {
    x: -10.6,
    z: -5,
    seconds: 9,
    lines: [
      'I am told that one is "lagging". Shall I fetch a doctor?',
      'The room is lit exclusively by regret and coloured keyboards.',
      'Tea? No? Something in a can that glows, then.'
    ]
  },
  { x: -10.6, z: -0.6 },
  // Darts, the arcade and the claw machine
  {
    x: -15.4,
    z: 2.6,
    seconds: 9,
    lines: [
      'The holes around the dartboard are recent.',
      'The claw machine is not rigged. It is merely disappointed in you.',
      'High scores are polished daily.'
    ]
  },
  { x: -14.4, z: 7.4 },
  // Billiards
  {
    x: -14.2,
    z: 12,
    seconds: 8,
    lines: [
      'One does not sit on the billiards table. One leans near it, looking wealthy.',
      'I counted the balls this morning. There were enough.'
    ]
  },
  { x: -4, z: 12.2 },
  { x: 0, z: 13 },
  { x: 0, z: 17.6 },
  // The terrace
  {
    ...PARTY_SPOT,
    seconds: 12,
    lines: [
      'The pool is heated. By what, I have chosen not to ask.',
      'Kindly do not splash. This suit is dry clean only.',
      'A fine view. I dust the skyline on Thursdays.',
      'Do not feed the pigeon. That square metre is all he needs, and he fills it.'
    ]
  },
  { x: 0, z: 17.6 },
  { x: 0, z: 13 }
];
export const { roundSeconds: ROUND_SECONDS, at: butlerAt } = createRound(ROUTE, WALK_SPEED);

/** When someone asks him, one after the other */
const ADVICE = [
  'Short of chips? There are dishes in the kitchen, beds to make upstairs, and pigeons on the terrace. It pays fifty a day. I have done it for free since 1974.',
  'The dog has not been out today, someone has lost something again, and there is a duck in the pool. The board in the kitchen has the details. It pays.',
  'There are binoculars in the Arena, on the way to the circuit, to watch people fall off the parkour. A screen by its stairs shows what the highest one sees. I look away.',
  'The televisions have cable now. Old cartoons, older computers, and a fireplace that never needs wood. Take a couch and change the channel. For everyone, I am afraid.',
  'Hold Y to dance, bow, or lie down on my clean floor. In the chat, /dance does the same. The dance floor is over there. It has been lonely.',
  'Everyone has a telephone now. Press P for yours. It has a map, your chips, and food: doner, pizza, or a glass from my own tray. I was not consulted.',
  'The telephone also shows what is on in the cinema, from any floor. One may now ignore the others in person.',
  'A train leaves from the terrace, across from the pub. It goes to a mall, where chips buy kimonos. The bank there is run by a pigeon. I keep mine under the mattress.',
  'The guard dog patrols the house, between naps by the elevator. Pet him, and he will guard you instead, for half a minute.',
  'Write an @ in the chat, then a name, and that person hears a chime. Use it sparingly. Nobody else does.',
  'There is a gentleman from New York on the terrace, past the pub. He gives pizza to everyone, and advice to those who did not ask.',
  'The lava lamp by the couches changes the lights of the whole lounge. I am told it is called a mood. I have one. It does not change.',
  'Mind what you write near the parrot. It has no discretion whatsoever.',
  'The telephone can order food for somebody else, on the ground floor. It arrives with your name on it. Choose wisely, or choose cheesy chips.',
  'One orders from the couch now, with the telephone. The bossman, Sal or I will bring it. Do not get up. We will find you.',
  'There is a go-kart circuit in the Arena, below the museum. Three laps. The racing around the house has finally left the house.',
  'There is a tower above the go-karts, in the Arena. People climb it, and then they do not. The best times are on a board by the stairs. I use the elevator.',
  'The casino has opened, in the Arena. A hundred free chips a day. I disapprove, for the record.',
  'The shooting range is open, in the Arena. Ducks, not pigeons. The pigeons have a lawyer.',
  'They play laser tag now, behind the violet door of the Arena. Blue against red, on two floors, and robots for whoever has no friends. I was asked to wear a vest. I declined.',
  'There is a boxing ring in the Arena. Keep your hands up. If nobody dares to fight you, Globibot always does.',
  'One may bowl in the Arena, on the lowest floor. The shoes are rented. The shame is yours to keep.',
  'The Arena is below the basement, and under the stars. I have asked the architect. He has moved abroad.',
  'The lore trivia is held on the dance floor: look down at it to start. Wrong answers go through it.',
  'You may sing on the stage of the music room, past the claw machine. There is an option called "death metal". I would rather you did not.',
  'The claw machine allows three tries a day. Dignity allows fewer.',
  'Bedrooms are upstairs. Claim one before someone paints it pink.',
  'There are three wings upstairs, with a library, a bathroom and a gymnasium. I have seen the first two used.',
  'Do ring before entering a bedroom. The owner hears it wherever they are hiding.',
  'Every bedroom has a guestbook by the door. Leave a note, or a present. Not another potato.',
  'One may have a face of one’s own now, instead of a picture. At any mirror, or in the wardrobe. I have had mine for years. It has not helped.',
  'The train can be called from its platform. It comes at once, unless someone is in it. I wish that worked on people.',
  'Stand before any mirror to change clothes. Do be honest with yourself.',
  'One may print a picture of the starboard on a shirt. I have seen things on shirts that I cannot unsee.',
  'There is a camera in front of the whiteboard and one on the terrace. It has a timer, so nobody has to be left out. Not even you.',
  'If you see someone lying in bed, do tuck them in. It is what separates us from the animals.',
  'The darts are to the west. Kindly throw them in that direction only.',
  'Take the elevator down for the Museum of Lore. Everything in it is true, allegedly.',
  'The television accepts clips now. One pastes a link, the others vote. It is democracy, with cats.',
  'Above the paints in the studio, you can have a drawing of your own, which nobody else can improve. Five of them, even.',
  'There is a whiteboard in the studio, past the dining table. Everyone draws on it at once. The results speak for themselves.',
  'The jukebox has radios now. FIP is civilised. The others may be found with its search, at your own risk.',
  'People have discovered that they can jump on the couches. And the dining table. I have ordered plastic covers.',
  'Every floor has its own jukebox now, with its own music. If you do not like this one, take the elevator.',
  'The jukebox by the pillar plays from every speaker of this floor. There is a volume setting. I cannot recommend it enough.',
  'A television in a bedroom works. Its owner has the remote, and the guests have opinions.',
  'There is a second television in the studio, for those who cannot agree on the first one.',
  'Do sit down in the cinema. Whoever holds the remote holds the power.',
  'The music room has drums, a piano, two guitars and a saxophone. The guitars and the saxophone may be carried around. I beg you not to.',
  'There is a kitchen now, next to the bossman. He calls it unfair competition. Ask before touching the air fryer.',
  'There is a cookbook on the island of the kitchen. It is mostly photographs. I have yet to find a vegetable.',
  'Billiards and table football are by the arcade. I am undefeated, as I have never been asked.',
  "One may put one's own screen on the television of the cinema. Do close the embarrassing windows first.",
  'The go-karts now come with a banana and a shell, one of each per lap. Keep the banana for when you hear beeping behind you. I have said too much.',
  'There is a board for ideas by the entrance. Pin yours. I have asked for silence every week since it went up.',
  'The marquee says what we are watching next. Take a ticket: you will be sent for. The seats are free, like the opinions.',
  'There is a public house at the end of the terrace, to the west. Order whatever you like. He will pour whatever he likes.',
  'One may swim in the pool now. There is a slide, a diving board, and a bridge to dive under. I shall hold the towels.',
  'A proper cannonball starts from the diving board. Curl up in the air with the C key, then apologise to everyone.',
  'Should someone displease you, the G key is customary. I saw nothing.',
  'Hold the G key for gentler ways to greet someone. I am partial to none of them.',
  'Eating a whole doner makes one run about like a startled horse. Kindly finish it outside.'
];

const CHRISTMAS_LINES = [
  'I was asked to wear the hat. I was not asked twice.',
  'The presents under the tree are empty. So are most promises.',
  'I have counted the lights on the ceiling. It was that, or conversation.',
  'There is a snowman on the terrace. He is the quietest guest we have ever had.',
  'The train around the tree is punctual. I find that deeply moving.'
];

/** What goes on in the house: he has something to say about it. Names, null for nothing */
export type News = {
  channel: string | null;
  singer: string | null;
  isRacing: boolean;
  asleep: string | null;
  /** The next movie night */
  film: string | null;
  /** Of Discord, today */
  event: string | null;
  /** In the sink of the kitchen */
  plates: number;
};

export function newsLines({
  channel,
  singer,
  isRacing,
  asleep,
  film,
  event,
  plates
}: News): string[] {
  return [
    ...(singer ? [`${singer} is singing. I have removed my hearing aid.`] : []),
    ...(isRacing ? ['There are motor vehicles in the drawing room. Again.'] : []),
    ...(asleep ? [`${asleep} has retired for the night. Do keep it down.`] : []),
    ...(film ? [`“${film}” is next on the marquee. I have ironed the curtain.`] : []),
    ...(event
      ? [`“${event}” is today, on Discord. It is on the board. I have polished the board.`]
      : []),
    ...(plates >= 8
      ? [`There are ${plates} dirty plates in the sink. I counted them. I did not touch them.`]
      : []),
    ...(channel ? [`${channel} is on the television. I have seen worse. Not often.`] : [])
  ];
}

export function greeting(name: string, hour: number, visit: number): string {
  const time = hour < 5 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon';
  const more = [
    'Do come in.',
    'May I take your coat? No? Very well.',
    'We have been expecting you. Some of us with dread.',
    'You look well rested. I am paid to say that.',
    hour < 5 ? 'It is very late. I shall not tell anyone.' : 'A pleasure, as always.'
  ];
  return `Good ${time}, ${name}. ${more[visit % more.length]}`;
}

type Person = { id: number | null; x: number; z: number; username: string };

/** `isPartyNight` on New Year's Eve */
export function createButler(isPartyNight: boolean) {
  const character = createCharacter('0', 'Sir Globington', buildFace());
  const { head, body, leftArm, rightArm } = character.parts;
  const isSlopDay = isSlopOff(Date.now());
  const hat = isSlopDay
    ? buildWizardHat()
    : isPartyNight
      ? buildPartyHat(0x8b5cf6)
      : isChristmas(Date.now())
        ? buildSantaHat()
        : [];
  head.add(mergeBoxes([...buildHair(), ...hat]));
  if (isSlopDay) rightArm.add(mergeBoxes(buildLargeGlove()));
  body.add(mergeBoxes(buildTails()));
  const tray = mergeBoxes(buildTray());
  // At the end of the arm, which he holds in front of him
  tray.position.set(0, -0.6, -0.13);
  tray.rotation.x = -Math.PI / 2;
  leftArm.add(tray);
  for (const arm of [leftArm, rightArm]) {
    arm.add(
      mergeBoxes([
        box([0.15, 0.48, 0.18], [0, -0.22, 0], COAT),
        box([0.145, 0.15, 0.175], [0, -0.515, 0], 0xffffff)
      ])
    );
  }
  setTarget(character.group, { type: 'butler' });
  let partyLine: string | null = null;
  // What he told us last about our room
  let toldNews: string | null = null;
  // Where he said something last
  let spokeAt: number | null = null;
  // Whoever is here for the first time since the page was opened
  const greeted = new Set<number | null>();
  // Not the same first one for everyone
  let advice = Math.floor(Math.random() * ADVICE.length);
  let asked = 0;
  let door: { x: number; z: number } | null = null;

  return {
    group: character.group,
    /** For the doors of the elevator: in front of them also while he walks out */
    get door() {
      return door ?? character.group.position;
    },
    /** What the plugin makes him say, instead of his own lines */
    say: character.say,
    watch: character.watch,
    /** Without an order to bring. Null on another floor */
    usual(isParty: boolean) {
      const { x, z } = isParty ? PARTY_SPOT : butlerAt(Date.now() / 1000);
      return floorAt({ x, z }) === 'house' ? { x, z } : null;
    },
    /** Someone wants to know what there is to do. Every other time he lets slip what he shouldn't:
     * `takeHint` has it, or null */
    ask(takeHint: () => string | null) {
      const hint = asked++ % 2 === 1 ? takeHint() : null;
      character.say(hint ?? ADVICE[advice++ % ADVICE.length]);
    },
    /**
     * `people` are the ones in the house, us included. `newYearLine` is what he has to say on New
     * Year's Eve, null on other days. `guestbook` is what we haven't seen in our room, null for
     * nothing: only we see him say it. So is what `takeIdeaNews` has, once. `honoured` are the names of who knows everything
     */
    update(
      seconds: number,
      people: Person[],
      news: News,
      newYearLine: string | null,
      guestbook: string | null,
      takeIdeaNews: () => string | null,
      honoured: string[],
      errand: Errand | null
    ) {
      const { group } = character;
      const now = new Date(Date.now());
      const isParty = newYearLine !== null;
      const { x, z, yaw, round, stop } = errand
        ? { ...errand, round: 0, stop: null }
        : isParty
          ? { ...PARTY_SPOT, yaw: null, round: 0, stop: null }
          : butlerAt(now.getTime() / 1000);
      group.position.set(x, 0, z);
      const cabin = cabinAt({ x, z });
      door = cabin && stop === null ? inFrontOfCabin(cabin) : null;

      const near = people
        .map((person) => ({ ...person, distance: Math.hypot(person.x - x, person.z - z) }))
        .filter(({ distance }) => distance < NOTICE_DISTANCE)
        .toSorted((a, b) => a.distance - b.distance);
      const [closest] = near;
      // Towards the door of the house at the party
      const ahead = yaw ?? (isParty ? 0.5 : group.rotation.y);
      const wanted = closest && yaw === null ? Math.atan2(x - closest.x, z - closest.z) : ahead;
      const turn = wanted - group.rotation.y;
      group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-4 * seconds));

      if (errand) {
        // `errandLine` has what he says
      } else if (isParty) {
        if (newYearLine !== partyLine) character.say(newYearLine);
      } else if (!character.isTalking()) {
        const newcomer = near.find(({ id }) => !greeted.has(id));
        const lines = stop === null ? undefined : ROUTE[stop].lines;
        const isNearUs = near.some(({ id }) => id === null);
        const ideaNews = !newcomer && isNearUs ? takeIdeaNews() : null;
        if (newcomer) {
          greeted.add(newcomer.id);
          const hello = greeting(newcomer.username, now.getHours(), round + greeted.size);
          const knows = `Ah, ${newcomer.username}. You know everything now. I know nothing. Let us keep it that way.`;
          character.say(honoured.includes(newcomer.username) ? knows : hello);
        } else if (ideaNews) {
          character.say(ideaNews);
        } else if (guestbook && guestbook !== toldNews && isNearUs) {
          toldNews = guestbook;
          character.say(`${guestbook} I have not looked. I merely held it up to the light.`);
        } else if (lines && stop !== spokeAt) {
          // Every other time about what goes on
          const decorated = isChristmas(now.getTime()) ? CHRISTMAS_LINES : [];
          const ads = isSlopOff(now.getTime())
            ? SLOP_DAY_LINES
            : isSlopOffSoon(now.getTime())
              ? SLOP_OFF_LINES
              : [];
          const said = (round + stop!) % 2 === 0 ? [...newsLines(news), ...ads, ...decorated] : [];
          const denied = cityLines(now.getTime() / 1000);
          const options = denied.length > 0 ? denied : said.length > 0 ? said : lines;
          character.say(options[round % options.length]);
          spokeAt = stop;
        }
      }
      if (stop === null) spokeAt = null;
      if (!errand) partyLine = newYearLine;

      character.update(seconds, {
        speed: yaw === null ? 0 : errand ? KITCHENS.butler.speed : WALK_SPEED,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: false,
        point: null
      });
      leftArm.rotation.x = Math.PI / 2;
    }
  };
}

const COAT = 0x15161b;
const SKIN = '#e8b894';

function buildFace(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  context.fillStyle = SKIN;
  context.fillRect(0, 0, 128, 128);
  const rect = (color: string, ...at: [number, number, number, number]) => {
    context.fillStyle = color;
    context.fillRect(...at);
  };
  // Grey hair on the sides, one raised eyebrow
  rect('#b9bcc4', 0, 0, 128, 14);
  rect('#b9bcc4', 0, 0, 12, 62);
  rect('#b9bcc4', 116, 0, 12, 62);
  rect('#8b8f99', 26, 40, 26, 6);
  rect('#8b8f99', 76, 32, 26, 6);
  for (const x of [32, 82]) {
    rect('#ffffff', x, 50, 16, 12);
    rect('#1f2937', x + 5, 52, 7, 10);
  }
  rect('#d79f79', 58, 58, 12, 20);
  // A moustache that has seen things
  rect('#9ca0aa', 34, 82, 60, 9);
  rect('#9ca0aa', 28, 88, 12, 8);
  rect('#9ca0aa', 88, 88, 12, 8);
  rect('#8a4b3a', 54, 98, 20, 4);
  // His monocle
  context.strokeStyle = '#d4a53a';
  context.lineWidth = 4;
  context.beginPath();
  context.arc(90, 56, 15, 0, 2 * Math.PI);
  context.stroke();
  rect('#d4a53a', 104, 62, 3, 40);
  return canvasTexture(canvas);
}

function buildHair(): THREE.Object3D[] {
  const GREY = 0xb9bcc4;
  return [
    box([0.47, 0.05, 0.46], [0, 0.235, 0.01], GREY),
    box([0.47, 0.3, 0.05], [0, 0.1, 0.23], GREY),
    ...[-0.23, 0.23].map((x) => box([0.03, 0.2, 0.3], [x, 0.12, 0.08], GREY))
  ];
}

/** Over whatever `createCharacter` dressed him in */
function buildTails(): THREE.Object3D[] {
  return [
    box([0.47, 0.66, 0.27], [0, 1.04, 0], COAT),
    box([0.2, 0.5, 0.02], [0, 1.1, -0.14], 0xf5f5f0),
    box([0.22, 0.2, 0.02], [0, 0.86, -0.142], 0xc9b26a),
    ...[-1, 1].map((side) => {
      const bow = mesh(new THREE.ConeGeometry(0.045, 0.09, 4), 0xffffff, [
        side * 0.045,
        1.32,
        -0.155
      ]);
      bow.rotation.z = (side * Math.PI) / 2;
      return bow;
    }),
    // The tails
    ...[-0.12, 0.12].map((x) => box([0.18, 0.42, 0.04], [x, 0.56, 0.13], COAT))
  ];
}

function buildTray(): THREE.Object3D[] {
  const glasses = [
    [-0.13, 0.05],
    [0.02, -0.12],
    [0.13, 0.07],
    [-0.02, 0.13]
  ].flatMap(([x, z]) => [
    cylinder(0.035, 0.035, 0.008, [x, 0.02, z], 0xdfe7ee),
    cylinder(0.006, 0.006, 0.08, [x, 0.06, z], 0xdfe7ee),
    cylinder(0.028, 0.018, 0.12, [x, 0.16, z], 0xf2c14e)
  ]);
  return [cylinder(0.25, 0.23, 0.02, [0, 0, 0], 0xd5d9e0), ...glasses];
}
