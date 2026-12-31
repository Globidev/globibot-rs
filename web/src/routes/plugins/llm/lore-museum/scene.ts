import { TOUCHES } from './touches';
import * as THREE from 'three';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { ACTS, CHEERS, LANTERN } from './acts';
import { buildBlanket, buildPointer, colorsOf, createCharacter } from './character';
import {
  citySigns,
  goAroundFountain,
  layoutCity,
  MUSEUM_Z,
  PORTRAIT_SPOT,
  streetCells,
  type City,
  type Rect
} from './city';
import {
  bedroomAreas,
  bedroomAt,
  bedroomFurniture,
  bedroomMirrors,
  corridorsOf,
  BEDROOM_TV,
  bedPlaces,
  bedroomTv,
  isAtBedroomTv,
  inBedroom,
  isAtGuestbook,
  ringableDoor,
  isNearBed,
  type BedPlace,
  LANDING,
  type Bedrooms,
  spotsOf
} from './bedrooms';
import { createElevator, createRide, createIntercom, cabinOf } from './elevator';
import type { Counter, Mall } from './shop';
import {
  ARENA_Z,
  CIRCUIT,
  GROUNDS,
  CASINO,
  isAtBinoculars,
  LANES,
  RANGE,
  RING,
  POPCORN_STANDS
} from './arena';
import { ARENA_LAMP_REACH, arenaLamps, createArenaShell } from './arena-shell';
import {
  alongBarrier,
  BARRIER_HEIGHT,
  BOOST_SECONDS,
  isOnBoostPad,
  isOnTrack,
  isWrongWay
} from './circuit';
import {
  cabinAt,
  canStandOnFloors,
  ceilingAt,
  floorAt,
  FLOORS,
  inFrontOfCabin,
  furnitureTops,
  isFurnitureAt,
  isInCircuitHall,
  toCircuit,
  type Floor
} from './floors';
import {
  ARRIVAL,
  COOKBOOK,
  DANCE_FLOOR,
  DARTS_SPOT,
  HOUSE,
  HOUSE_MIRROR,
  INSTRUMENT_SPOTS,
  KITCHEN,
  loungeSeat,
  MICROPHONE,
  MUSIC_ROOM,
  PUB,
  STUDIO,
  SEAT_HEIGHT,
  BILLIARDS_FURNITURE,
  TABLE_SPOT,
  tvAt,
  tvOfSeat,
  TVS,
  FIRST_BEDROOM_TV,
  type TvPlace,
  STATION,
  TERRACE,
  type HouseZone,
  TRIPODS,
  isChristmas,
  WHEEL_SPOT,
  EASEL,
  POPCORN_SPOT
} from './house';
import {
  buildDoner,
  buildSnack,
  DONER,
  DRINKS,
  heldSnack,
  POPCORN,
  HOLDING_ANGLE,
  PIZZA,
  SNACKS,
  isWorn,
  PHONE,
  SECOND_DONER
} from './accessories';
import { createAudience } from './audience';
import { createSecrets, type SecretPanel } from './secrets';
import type { SecretNews } from './secrets-card';
import { createBossman, createShop } from './bossman';
import {
  BIN_MS,
  binLine,
  type Cook,
  COOKS,
  createErrand,
  type Doing,
  dishOf,
  errandLine,
  KITCHENS,
  type Order,
  type OrdersNow
} from './orders';
import { closenessTo, createCinemaLights } from './cinema';
import { createCrowd } from './crowd';
import { createDesk } from './desk';
import {
  buildDoor,
  buildEasel,
  buildExit,
  buildHall,
  buildMapBoard,
  buildPlaque,
  buildPortrait,
  buildShell,
  buildHouseSign,
  buildSign,
  buildStatue,
  DETAILS_LAYER,
  disposeGroup,
  setLayer,
  setPanesClear,
  type Door,
  type Exhibit,
  type Member,
  type Target,
  newCanvas
} from './furniture';
import {
  canStandInDoorway,
  canStandInRoom,
  DESK_FRONT,
  DESK_SPOT,
  DOOR_WIDTH,
  layoutRoom,
  PASSAGE_LENGTH,
  WALL_MARGIN,
  ROOM_HEIGHT
} from './geometry';
import type { Print } from './clothes';
import { PLAIN_OUTFIT, type Outfit, type Outfits } from './outfits';
import {
  closestTripod,
  createTripods,
  LENS,
  PHOTO_DISTANCE,
  PHOTO_SIZE,
  signPhoto,
  type PhotoTimer
} from './photos';
import { DEFAULT_AVATAR } from './preview';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { STAGE_HEARING_DISTANCE } from './voice.svelte';
import { createStage } from './stage';
import {
  createDrive,
  gridSpot,
  isNearStart,
  type BestLaps,
  type Lap,
  type LapTime,
  createPace,
  isAtLine,
  type LapEvent,
  type RaceNow
} from './grand-prix';
import {
  bananaInTheWay,
  isShellBehind,
  itemThatHits,
  SAFE_MS,
  SPIN_SECONDS,
  SPIN_SLOWDOWN,
  throwFrom,
  type ItemKind
} from './kart-items';
import { createRaceTrack } from './race-track';
import { createPets, PETS, type Following } from './pets';
import { createMouseLook, MAX_PITCH, turnView } from './mouse-look';
import { bedroomChairs, chairAt, chairNear, CHAIRS, INSTRUMENT_CHAIRS, type Chair } from './chairs';
import { buildHeld, createInstruments, GRIPS, HOLDS } from './instrument-models';
import { SAXOPHONE, type Players } from './instruments';
import { createPuffs, VANISH, VANISH_SECONDS } from './vanish';
import { createPizzeria, isAtPizzeria } from './pizzeria';
import { createSnacking, createPub, isAtBar, pour, pumpAt } from './pub';
import {
  beep,
  createElevatorMusic,
  playDepartureMelody,
  playRails,
  playShutter,
  playSlap,
  playClink,
  playFirework,
  playSplash,
  playTick,
  playTrainDoors
} from './sounds';
import {
  attractionNear,
  ATTRACTIONS,
  canSwimTo,
  DOLPHIN_SPEED,
  FLOAT_HEIGHT,
  isInPool,
  isSwimmingAt,
  rideAttraction,
  swim,
  WATER_LEVEL,
  type Attraction
} from './pool';
import { createPool } from './pool-water';
import { hasFallen, laneAt, seesDanceFloor, type TriviaNow } from './trivia';
import type { Karaoke } from './karaoke';
import {
  COYOTE,
  EARLY,
  fall,
  groundOf,
  isInTheWay,
  JUMP_SPEED,
  roofOf,
  TALL,
  type Solid
} from './ground';
import { advance, newRunner, RUN_SPEED, WALK_SPEED } from './movement';
import {
  COURSE,
  isAroundTower,
  isAtGoal,
  isClimbing,
  isInInfield,
  LEADER_SCREEN,
  leaderOf,
  MIDDLE,
  parkourSolidsAt,
  pieceUnder
} from './parkour';
import { createParkourCourse } from './parkour-course';
import { createClimb, type Climbs, type Finish } from './climb';
import { createJukebox } from './jukebox';
import { isNearJukebox, JUKEBOXES } from './jukebox-spots';
import { createSpeakers } from './speakers';
import { buildCookbook, buildFood, createKitchen } from './kitchen';
import type { FoodPost } from './food';
import { moveLamp } from './house-shell';
import { counterAt, MALL_AREAS, MALL_ARRIVAL, MALL_MIRROR, MALL_Z } from './mall';
import { createMall, MALL_LAMP_REACH, mallLamps } from './mall-shell';
import { disposePhones } from './phone-cases';
import {
  canStandInTrain,
  canCall,
  carried,
  isInside,
  isInTrain,
  isOnRide,
  STOP_SECONDS,
  platformAt,
  skipFor,
  timetable,
  TRAIN_SEATS,
  waitAt,
  type Stop
} from './train';
import { createTrain } from './train-models';
import { createSkyline } from './skyline';
import { createLivingRoom, createTvPicture, SCREEN } from './living-room';
import { createMuseumHub } from './museum-hub';
import { closestMirror, TRY_ON_DISTANCE } from './mirrors';
import {
  captureSurroundings,
  createFloorMirror,
  createWallMirror,
  makeShiny,
  usePageColors
} from './reflections';
import { SHARED_MIRRORS } from './shared-rooms';
import { watchLayout, watchOptions } from './tv';
import { createUpstairs } from './upstairs';
import { GAMES } from './arcade-games';
import { closestCabinet, createArcade, playerSpot, type HighScores } from './arcade';
import { createMarquee, isAtMarquee, nightOnSign, type MovieNight } from './movie-nights';
import { createEventBoard, eventOfTheDay, isAtEvents, type DiscordEvent } from './events';
import { createIdeaBoard, isAtIdeas, type Idea } from './ideas';
import { createResolutionBoard, isAtResolutions, type Resolution } from './resolutions';
import type { Host } from './chat-mentions';
import { createButler, HEARING_DISTANCE, TALK_DISTANCE } from './butler';
import { createBilliards, type BilliardsGame, type BilliardsShot } from './billiards';
import { createBowling, type BowlingAim, type BowlingGame, type BowlingThrow } from './bowling';
import {
  cornerOf,
  createBoxing,
  isNearRing,
  type BoxingMove,
  type BoxingNow,
  type Stance
} from './boxing';
import { CABLE_DISTANCE, loudnessAt } from './cable';
import { createCableScreen } from './cable-screen';
import { choreAt, createChores, isAtChoreBoard, type Chore, type Chores } from './chores';
import { createChoreThings } from './chore-things';
import {
  createEasel,
  isNearEasel,
  placeOnEasel,
  pointOnEasel,
  shownPainting,
  type Paintings
} from './easel';
import {
  pickCustomer,
  type Errand,
  type ErrandNow,
  type Customer,
  type Place,
  type Sheets
} from './errands';
import { createClaw, type ClawDrop, type ClawPlayers, type Plushie } from './claw';
import { createFoosball, type FoosballGame, type FoosballMoment } from './foosball';
import { createCasino, type CasinoAction, type CasinoNow } from './casino';
import { createShooting, type RangeNow, type SentShot, type Shot } from './shooting';
import {
  createLaserTag,
  DOWN_SPEED,
  isAtLaserDoor,
  LASER_RUN_SPEED,
  outOfLaserDoor,
  type LaserBot,
  type LaserLight,
  type LaserNow,
  type LaserShot
} from './laser-tag';
import { briefingPlace, LASER_AREAS, LASER_Z, solidsAt } from './laser-hall';
import { LASER_FOG, LASER_LAMP_REACH, LASER_LAMPS } from './laser-looks';
import type { TableName } from './table-game';
import {
  createPenLine,
  createWhiteboard,
  isNearBoard,
  placeOnBoard,
  pointOnBoard,
  type Line,
  type Pen
} from './whiteboard';
import { createDarts, isNearDarts, standingSpot, sway, type DartsGame } from './darts';
import { createChristmas } from './christmas';
import { createConfetti, createDonerDrop } from './new-year-party';
import { createNewYearReel } from './new-year-reel';
import { createBalloons } from './party-balloons';
import { buildHeldPictures, createSlopDecor } from './slop-decor';
import { createSlopBoard, slopSign } from './slop-board';
import { createSlopPrompt, isAtPrompt } from './slop-prompt';
import { createWheel, isAtWheel, isCovered } from './slop-wheel';
import { ceremonySeconds, type SlopOff, type SlopPrompt, type SlopThrow } from './slop-live.svelte';
import { isSlopOff, isSlopOffSoon, SLOP_NEWS, slopNow, SWARM_SECONDS } from './slop-off';
import { createFireworks } from './fireworks';
import { createMoodLights, isNearLavaLamp, loungeShare } from './mood';
import { createRemote, isNearRemote } from './remote';
import { createStream } from './stream';
import { butlerLine, cityNewsOf, isCelebrating, type NewYear } from './newyear';
import { createLanterns, RELEASED_AT } from './lanterns';
import { buildArts, type Art } from './art';
import { buildGallery } from './gallery';
import { pictureUrl, type StarboardPost } from './starboard';
import { buildVehicle, KART, VEHICLES } from './vehicles';
import {
  isAsleep,
  type Bot,
  type Lounger,
  type Pose,
  type Visitor,
  type Rest,
  type Touch,
  type ScreenNow
} from './visitors.svelte';

export type Room = {
  userId: string;
  member: Member;
  exhibits: Exhibit[];
  // On the parchment of the writing desk while it's empty
  placeholder: string;
};

export type MuseumContent = {
  logoUrl: string;
  doors: Door[];
  // By user. Only the ones nearby are built
  rooms: Record<string, Room>;
};

type Callbacks = {
  /** The mouse looks around now, or not anymore. `isLost` when the browser took it back */
  onlook: (isLooking: boolean, isLost: boolean) => void;
  /** Whether there's something to use in the middle of the view, while the mouse looks around */
  onaim: (hasTarget: boolean) => void;
  onselect: (target: Exclude<Target, { type: 'door' | 'couch' | 'arcade' }>) => void;
  /** Whose room the visitor is in now, null in the hall */
  onenter: (userId: string | null) => void;
  /** Which bedroom we're in now, null outside of them */
  onbedroom: (number: number | null) => void;
  /** The arcade cabinet we could play on, null when there's none in front of us */
  onnearcabinet: (cabinet: number | null) => void;
  /** The one we play on now, null when we leave it */
  onarcade: (cabinet: number | null) => void;
  onarcadescore: (cabinet: number, score: number) => void;
  arcade: () => HighScores | null;
  /** Whether we're close enough to the darts to play */
  onneardarts: (isNear: boolean) => void;
  /** Ours, with where it lands: see `Dart` */
  /** Null when the plugin doesn't know about them */
  instruments: () => Players | null;
  /** We do something else now */
  onputdown: () => void;
  onthrow: (x: number, y: number) => void;
  darts: () => DartsGame | null;
  /** The table we could play at, null when there's none in front of us */
  onneartable: (table: TableName | null) => void;
  karaoke: () => Karaoke | null;
  /** The lights of the lounge, by index in `MOODS` */
  mood: () => number;
  /** How far the train is ahead of the clock in milliseconds, null when it can't be called */
  trainShift: () => number | null;
  onshifttrain: (from: number, to: number) => void;
  /** Whether we hear the stage, and whether we're close enough to sing */
  onstage: (place: StagePlace) => void;
  trivia: () => TriviaNow | null;
  /** Who the pets follow, null when they can't be petted */
  pets: () => ReadonlyMap<number, Following> | null;
  onpet: (pet: number) => void;
  /** Null from an older plugin */
  chores: () => Chores | null;
  onchore: (chore: Chore) => void;
  /** The one we're doing on foot */
  errand: () => Errand | null;
  onerrand: (now: ErrandNow) => void;
  /** We got up from the bed of this bedroom */
  onleavebed: (number: number) => void;
  /** What we hold from now on, by index in `SNACKS`. Null once it's empty */
  onhold: (drink: number | null) => void;
  /** One doner less in our hands */
  onfinishdoner: () => void;
  /** What the butler answers to someone, only once */
  takeButlerAnswer: () => string | null;
  takeSalAnswer: () => string | null;
  /** What he lets slip, null for nothing */
  takeSecretHint: () => string | null;
  /** Sorted */
  ideas: () => Idea[];
  /** Undefined when the plugin doesn't know about them */
  resolutions: () => Resolution[] | undefined;
  /** Of Discord. Null when the plugin doesn't know */
  events: () => DiscordEvent[] | null;
  /** Null without it */
  slop: () => SlopOff | null;
  /** Its terminal. Null with an older plugin */
  slopPrompt: () => SlopPrompt | null;
  /** Once each */
  takeSlopThrows: () => SlopThrow[];
  /** Undefined with an older plugin */
  movieNights: () => MovieNight[] | undefined;
  /** What the butler tells us about one of ours that's built, once */
  takeIdeaNews: () => string | null;
  /** Whether the plugin knows about them */
  hasSecrets: () => boolean;
  /** By number, see `secrets.ts` */
  onsecret: (secret: number) => void;
  onsecretpanel: (panel: SecretPanel) => void;
  takeSecretNews: () => SecretNews[];
  /** Who found all of them */
  honoured: () => string[];
  /** The last message written in the house */
  lastSaid: () => { id: number; text: string } | null;
  /** What's new in our room, null for nothing */
  guestbookNews: () => string | null;
  orders: () => OrdersNow | null;
  /** The bossman is in front of us with what we ordered */
  ontakeorder: (order: Order) => void;
  /** Nobody came for it */
  onbinorder: (number: number) => void;
  takeTouches: () => Touch[];
  ontouch: (target: number, touch: Touch['touch']) => void;
  /** Who and what is close to us changed */
  onreach: (reach: Reach) => void;
  race: () => { race: RaceNow | null; bestLaps: BestLaps; ownLap: Lap | null };
  /** We're at the start, or not anymore */
  onnearstart: (isNear: boolean) => void;
  /** We went through a gate */
  onracegate: (event: LapEvent) => void;
  /** Without our vehicle there's no race for us */
  onleaverace: () => void;
  /** Where it was thrown from, in centimeters from the middle of the circuit */
  onthrowitem: (item: { kind: ItemKind; x: number; z: number }) => void;
  /** We're the one it got */
  onhititem: (item: number) => void;
  onstopshell: (shell: number, banana: number) => void;
  onshellbehind: (isBehind: boolean) => void;
  /** See `Shoot` in the plugin */
  onshoot: (direction: [number, number], power: number) => void;
  billiards: () => { game: BilliardsGame | null; shot: BilliardsShot | null };
  /** By lane */
  bowling: () => { games: BowlingGame[] | null; throws: (BowlingThrow | null)[] };
  onbowl: (aim: BowlingAim) => void;
  shooting: () => RangeNow | null;
  /** Everyone's, since the last time */
  takeShots: () => Shot[];
  onblast: (shot: SentShot) => void;
  casino: () => CasinoNow | null;
  /** What we bet with, each time */
  chip: () => number;
  oncasino: (action: CasinoAction) => void;
  boxing: () => BoxingNow | null;
  laserTag: () => LaserNow | null;
  takeLaserShots: () => { shots: LaserShot[]; bots: LaserBot[]; lights: LaserLight[] };
  onlaser: (to: [number, number, number], target: number | null, hitsBase: boolean) => void;
  onleavelaser: () => void;
  /** Since the last time */
  takeBoxingMoves: () => BoxingMove[];
  onpunch: (isHeavy: boolean) => void;
  onstance: (stance: Stance) => void;
  /** Each time we press, once we're down */
  ongetup: () => void;
  onfoosball: (at: number, kicks: boolean) => void;
  foosball: () => { game: FoosballGame | null; moment: FoosballMoment | null };
  claw: () => { isPlaying: boolean; triesLeft: number; drop: ClawDrop | null };
  /** Of the easel */
  paintings: () => Paintings | null;
  paintedAt: ReadonlyMap<number, number>;
  takePainted: (id: number, isNew: boolean) => { lines: Line[]; isAll: boolean } | null;
  /** Ours, while we're at it. The pen draws there then */
  ownPainting: () => number | null;
  /** We could draw on the whiteboard, or not anymore */
  onnearboard: (isNear: boolean) => void;
  /** Null when we aren't drawing */
  pen: () => Pen | null;
  takeDrawn: () => { lines: Line[]; isAll: boolean };
  /** On the whiteboard, or on one of our own drawings */
  ondraw: (line: Line & { is_new: boolean }, painting: number | null) => void;
  /** With how well the claw is above its prize, from 0 to 1 */
  ondropclaw: (drop: { x: number; z: number; prize: Plushie | null; accuracy: number }) => void;
  /** Our connection, by which games know us */
  ownId: () => number | null;
  /** We walked into the elevator or out of it, or a button was pressed in it */
  onelevator: (cabin: { floor: Floor; goingTo: Floor | null } | null) => void;
  /** A click somewhere else while writing */
  onstopwriting: () => void;
  /** Where we are, for the others to see us. Only when it changes, at most every `POSE_MS` */
  onmove: (pose: Pose) => void;
  /** Whether we're on our vehicle now */
  onride: (isRiding: boolean) => void;
  /** On the parkour of the arena, or not anymore */
  onparkour: (isOnIt: boolean) => void;
  /** How high the ledge is they can go back to, null when they didn't fall from one */
  onfallen: (from: { height: number; isClean: boolean } | null) => void;
  /** Null with an older plugin */
  climbs: () => Climbs | null;
  onclimbed: (finish: Finish) => void;
  own: () => Visitor | null;
  ownMember: () => DiscordMember | null;
  outfits: () => Outfits | null;
  /** The one that's running */
  photoTimer: () => PhotoTimer | null;
  /** The other visitors, asked for with every frame */
  others: () => Visitor[];
  /** Who sits in the lounge, also asked for with every frame */
  loungers: () => Lounger[];
  /** Null until we know it */
  bot: () => Bot | null;
  /** Null when there's no party */
  newYear: () => NewYear | null;
  /** By TV */
  screens: () => ScreenNow[];
  /** The one we share on the first TV */
  ownScreen: () => MediaStream | null;
  /** Our phone shows what's on the first TV, on any floor */
  isTvOnPhone: () => boolean;
  /** What the jukebox of our floor plays */
  music: () => string | null;
  takenSeats: () => Set<number>;
  isHeard: (id: number) => boolean;
  /** Ours is on */
  isTalking: () => boolean;
  /** Where our ears and the others are now, with every frame */
  onhear: (
    ear: { position: THREE.Vector3; yaw: number },
    people: Map<number, THREE.Vector3>
  ) => void;
  /** The TV that fills the view as in `watchLayout`, null as soon as none does anymore */
  onwatch: (tv: number | null) => void;
};

/** Where to start, or to travel to: in front of someone's door, or where people come to a floor */
export type Destination =
  | { userId: string }
  | { floor: Floor }
  /** To see who's at the door, or what's inside */
  | { bedroom: number; isFacingDoor?: boolean }
  | { zone: HouseZone };

/** Of each of `PETS`, from one pitch to another in some seconds */
const PET_SOUNDS: [number, number, number][] = [
  [260, 110, 0.14],
  [1500, 700, 0.3],
  [340, 260, 0.35],
  [70, 60, 0.5]
];

/** Where we are around the stage of the karaoke, and the dance floor where the trivia is */
export type StagePlace = {
  isNear: boolean;
  isInAudience: boolean;
  isLookingAtDanceFloor: boolean;
  seesTrivia: boolean;
};

/** The names of who we can slap and tuck in, and whether we can lie down */
export type Reach = {
  slap: string | null;
  tuck: string | null;
  bed: boolean;
  isLying: boolean;
  butler: boolean;
  // Which one we can pet
  pet: string | null;
  /** At the bar: what we'd order */
  pump: string | null;
  /** In our hand, to drink or eat */
  snack: string | null;
  /** A free one, to sit down */
  chair: boolean;
  isSitting: boolean;
  /** The slide or the board of the pool */
  attraction: Attraction | null;
  /** What can be done with something small here, see `secrets.ts` */
  thing: string | null;
  pizza: boolean;
  popcorn: boolean;
  jukebox: boolean;
  cookbook: boolean;
  /** The one to do here */
  chore: Chore | null;
  choreBoard: boolean;
  /** With sheets to put in it */
  washer: boolean;
  /** To draw something of our own */
  easel: boolean;
  ideas: boolean;
  resolutions: boolean;
  events: boolean;
  marquee: boolean;
  /** The board of the Slop-Off is what we look at, `game` is whose, by user */
  slop: { game: string | null } | null;
  /** The one of the Slop-Off */
  wheel: boolean;
  slopPrompt: boolean;
  guestbook: boolean;
  /** The bedroom whose doorbell is in front of us */
  doorbell: number | null;
  /** The remote of the cinema can be used from the couches too */
  remote: boolean;
  /** The lava lamp of the lounge */
  mood: boolean;
  /** On a platform: whether the train can be called, or was by us */
  train: 'callable' | 'called' | null;
  /** The live stream on the TV of the cinema is heard here */
  stream: boolean;
  /** The channel of cable we hear without watching it */
  cable: string | null;
  /** Next to the boxing ring, not in it */
  ring: boolean;
  /** In front of the door of the laser tag */
  laserDoor: boolean;
  mirror: boolean;
  binoculars: boolean;
  /** How much closer things look through them. Null while we don't */
  zoom: string | null;
  /** A free one of the music room, to play. By index in `INSTRUMENTS` */
  instrument: number | null;
  /** The camera we're at */
  tripod: number | null;
  tv: boolean;
  /** Of the mall, that we're in front of */
  counter: Counter | null;
  /** For how many more seconds we're faster, after a meal */
  energy: number;
  /** What E does, so its button shows the key. Null while lying, playing or watching */
  use: Use | null;
};

/** What E does where we stand, see `useAction` */
export type Use =
  | 'leaveChair'
  | 'thing'
  | 'tuck'
  | 'bed'
  | 'bedroom'
  | 'couch'
  | 'arcade'
  | 'table'
  | 'mirror'
  | 'tripod'
  | 'boxing'
  | 'laserTag'
  | 'whiteboard'
  | 'easel'
  | 'jukebox'
  | 'cookbook'
  | 'chore'
  | 'choreBoard'
  | 'washer'
  | 'ideas'
  | 'resolutions'
  | 'events'
  | 'marquee'
  | 'slop'
  | 'wheel'
  | 'slopPrompt'
  | 'binoculars'
  | 'guestbook'
  | 'doorbell'
  | 'darts'
  | 'stage'
  | 'instrument'
  | 'race'
  | 'shell'
  | 'trivia'
  | 'takeChair'
  | 'counter'
  | 'attraction'
  | 'train'
  | 'pet'
  | 'butler'
  | 'door';

/** Where someone is in the house. Ours has no id */
export type Position = {
  id: number | null;
  x: number;
  z: number;
  username: string;
  avatarUrl: string;
  // The button they pressed in the elevator
  goingTo: Floor | null;
  isDancing: boolean;
};

/**
 * On the sign at the entrance. Goes up with each release that changes the house or its museum: the
 * minor version for new features, the patch for fixes
 */
const MUSEUM_VERSION = '1.126.0';

const SIP_SECONDS = 0.9;
// How long food makes us faster, and by how much
const DONER_ENERGY_SECONDS = 30;
const PIZZA_ENERGY_SECONDS = 15;
const POPCORN_HANDFULS = 10;
const MAX_ENERGY_SECONDS = 60;
const ENERGY_SPEED = 1.5;
const EYE_HEIGHT = 1.65;
// Long walks after a click go faster
const MAX_PATH_SPEED = 14;
// Through the dance floor, after a wrong answer
const FALL_SECONDS = 1.3;
// Slapping and tucking in. The plugin accepts a bit more
const TOUCH_DISTANCE = 2.6;
const INSTRUMENT_REACH = 2;
const TOUCH_SECONDS = 1;
// Whoever is slapped goes back a meter
const SHOVE_SECONDS = 0.3;
const SHOVE_SPEED = 6;
// Of the way a shove goes, and how far from them we stop when we step forward
const SHOVE_DISTANCE = (SHOVE_SECONDS * SHOVE_SPEED) / 2;
const UP_CLOSE = 0.75;
const BED_VIEW_SECONDS = 0.6;
// Doorways are lower than the hall
const MAX_JUMP_IN_DOORWAY = 0.3;
const CROUCH_DEPTH = 0.75;
// How fast people swim, as a share of how fast they walk
const SWIMMING = 0.7;
const CROUCH_SECONDS = 0.15;
const LOOK_SPEED = 0.004;
/** Of the binoculars: how high the view is, in degrees */
const ZOOMS = [
  { name: '×4', fov: 20 },
  { name: '×8', fov: 10 },
  { name: '×16', fov: 5 }
];
// Phones held upright see too little of the walls otherwise
const PORTRAIT_EXTRA_FOV = 20;
const TURN_SPEED = 5;
// A press that moves less than this is a click, not a drag
const CLICK_PIXELS = 6;
const DOOR_SECONDS = 0.7;
// How far from closed (0) to open (1) a door lets visitors through
const OPEN_ENOUGH = 0.7;
const REVERSE_SPEED = 4;
// Of the top speed, after a boost pad
const BOOST = 1.35;
const BRAKING = 28;
// Slowing down without braking, in meters per second each second
const COASTING = 7;
const NEAR = 0.05;
// High up, for what's flat on the ground not to flicker. Closer than walls
const HIGH_NEAR = 0.15;
const DARTS_VIEW_SECONDS = 0.6;
const POINT_SECONDS = 3;
// How far, when there is nothing there
const POINT_DISTANCE = 40;
// On touch screens, where a tap walks
const LONG_PRESS_MS = 400;
// Of the pixels of the page, for the mirror on the floor
const MIRROR_SCALE = 0.5;
// The ones on walls aren't blurry. They fade out before nobody is close enough to them
const WALL_MIRROR_SCALE = 1.5;
const MIRROR_REACH = 8;
const MIRROR_FADE_DISTANCE = 1.5;
const MIRROR_FADE_SECONDS = 0.4;
// In the museum, with the fountain in view
const SURROUNDINGS_FROM = new THREE.Vector3(5, 1.5, MUSEUM_Z + 5);
const WINDOW_SHINE = 1.5;
// From the middle of the LAN party, its screens show what others see
const LAN = { x: -16, z: -9, reach: 16 };
const SCREENS = new THREE.Box3(new THREE.Vector3(-24, 0.9, -15), new THREE.Vector3(-12.3, 1.6, -4));
// One screen at a time: each is the whole museum drawn once more
const SCREEN_MS = 60;
// More than they show, to smooth edges
const SCREEN_PIXELS = { width: 800, height: 452 };
const DOOR_REACH = 3;
// Rooms are built when their door is closer than the first, and removed further than the second
const BUILD_DISTANCE = 26;
const REMOVE_DISTANCE = 36;
// Building takes longer than a frame: not all at once, nor while going fast
const BUILD_MS = 120;
const TOO_FAST_TO_BUILD = 7;
// Then what's on their walls and floor, for this long in each frame
const FILL_MS = 3;
const PANE_SECONDS = 0.5;
const STATUE_TURN_SECONDS = 16;
const DESK_VIEW_SECONDS = 0.8;
const TV_VIEW_SECONDS = 0.9;
// After the mouse last moved, for the view of who drives to turn ahead again
const LOOK_BACK_MS = 1000;
// To know what's under the mouse
const HOVER_MS = 100;
const POSE_MS = 100;
// Others walk from one pose to the next. A bit longer than between two poses: they don't stop at each
const GLIDE_SECONDS = 0.14;
// Further than anyone runs between two poses: they went to the desk or came back online
const TELEPORT_DISTANCE = 8;
const OWN_LAYER = 2;
// Closer to our eyes than this they'd fill the view
const TOO_CLOSE = 0.6;
// How far away we see ourselves dance, and how long it takes to get there
const ACT_DISTANCE = 3;
const ACT_VIEW_SECONDS = 0.5;
// Glasses: once both are up, from how far
const [CLINK_AFTER, CLINK_DISTANCE] = [0.6, 2.8];
// Of the camera, from behind us: almost in front, otherwise from the side
const ACT_SIDES = [2.5, -2.5, 1.6, -1.6, 0];
// Of who brings something to the couch: from how close to the TV on, and how long it takes them to
// get in front of who ordered, to stay there once it's theirs, and to leave
const PASS_DISTANCE = 14;
const PASS_SECONDS = 2.5;
const SERVED_SECONDS = 1.5;
// From the eye, of who watches the TV with us
const AUDIENCE_DISTANCE = 1.2;
// Bubbles under the TV: the rest is in the chat
const MAX_AUDIENCE_CHARS = 60;
/** The time of a lap, after the line */
const LAP_SHOWN_MS = 4000;
const WRONG_WAY_MS = 1000;
const GAZE_MS = 3000;

const MOVE_KEYS: Record<string, [right: number, forward: number]> = {
  // Physical keys: ZQSD on an AZERTY keyboard
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0]
};

/** For the melody of the station, since the train is there */
const MELODY_AT = 9.5;

// The house is lit by its lamps at night, the museum from its ceiling
const LIGHTS = {
  house: { sky: [0xffe2cc, 0x4a3840, 1.5], sun: [0x93a8ff, 0.45] },
  bedrooms: { sky: [0xffe2cc, 0x4a3840, 1.1], sun: [0x93a8ff, 0.35] },
  museum: { sky: [0xfff1dd, 0x4a3328, 2.1], sun: [0xffe2b8, 1.1] },
  arena: { sky: [0x9fb0ff, 0x2a2440, 0.9], sun: [0x93a8ff, 0.5] },
  mall: { sky: [0xffe6cf, 0x4a3a44, 1.2], sun: [0x93a8ff, 0.4] },
  // Under black light
  laser: { sky: [0x8f7bff, 0x2a1a50, 2.2], sun: [0x8f7bff, 0.15] }
} as const;

/**
 * The house, and its museum with the rooms nearby. A door is open for everyone as long as someone
 * holds it open: each visitor holds the last one they opened.
 *
 * Starts at `startAt`, walking into the room when it's someone's. Throws when the browser has no
 * WebGL.
 */
export function createLoreMuseum(
  canvas: HTMLCanvasElement,
  callbacks: Callbacks,
  startAt: Destination
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  // Only what `cable-screen.ts` leaves out is transparent
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  scene.background = new THREE.Color(0x05060c);
  const sky = new THREE.HemisphereLight();
  scene.add(sky);
  const sun = new THREE.DirectionalLight();
  sun.position.set(2, 5, 4);
  scene.add(sun);
  const city = createSkyline();
  scene.add(city.group);
  const donerDrop = createDonerDrop();
  city.group.add(donerDrop.group);
  /** `eye` is where the floor is looked at from */
  function light(floor: Floor, eye: THREE.Vector3) {
    city.showFrom(floor);
    const [color, groundColor, intensity] = LIGHTS[floor].sky;
    sky.color.set(color);
    sky.groundColor.set(groundColor);
    sky.intensity = intensity;
    sun.color.set(LIGHTS[floor].sun[0]);
    sun.intensity = LIGHTS[floor].sun[1];
    upstairs.group.visible = floor === 'bedrooms';
    arena.visible = floor === 'arena';
    mall.group.visible = floor === 'mall';
    laser.hall.visible = laser.shown.visible = floor === 'laser';
    scene.fog = floor === 'laser' ? LASER_FOG : null;
    if (floor === 'bedrooms') return upstairs.light(house.lamps, eye);
    if (floor === 'arena') {
      const lamps = arenaLamps(eye.z - ARENA_Z);
      house.lamps.forEach((lamp, i) => {
        const [color, intensity, x, y, z] = lamps[i];
        lamp.position.set(x, y, ARENA_Z + z);
        lamp.color.set(color);
        lamp.intensity = intensity;
        lamp.distance = ARENA_LAMP_REACH;
      });
      return;
    }
    if (floor === 'laser') {
      house.lamps.forEach((lamp, i) => {
        const [color, intensity, x, y, z] = LASER_LAMPS[i];
        lamp.position.set(x, y, LASER_Z + z);
        lamp.color.set(color);
        lamp.intensity = intensity;
        lamp.distance = LASER_LAMP_REACH;
      });
      return;
    }
    if (floor === 'mall') {
      const lamps = mallLamps(eye.z - MALL_Z);
      house.lamps.forEach((lamp, i) => {
        const [color, intensity, x, y, z] = lamps[i];
        lamp.position.set(x, y, MALL_Z + z);
        lamp.color.set(color);
        lamp.intensity = intensity;
        lamp.distance = MALL_LAMP_REACH;
      });
      return;
    }
    house.lamps.forEach((lamp, i) => {
      const { position, color, intensity, distance } = houseLamps[i];
      lamp.position.copy(position);
      lamp.color.copy(color);
      lamp.intensity = intensity;
      lamp.distance = distance;
    });
    moveLamp(house.lamps.at(-1)!, eye);
  }
  /** To draw what someone else sees. Returns what puts ours back as they were, with the mood of the lounge */
  function borrowLights() {
    const groundColor = sky.groundColor.clone();
    const before = [sky, sun, ...house.lamps].map((one) => ({
      one,
      color: one.color.clone(),
      intensity: one.intensity,
      position: one.position.clone()
    }));
    return () => {
      light('house', camera.position);
      sky.groundColor.copy(groundColor);
      for (const { one, color, intensity, position } of before) {
        one.color.copy(color);
        one.intensity = intensity;
        one.position.copy(position);
      }
    };
  }
  /** In the train between two stops. It's lit by itself, the lamps are for who is in it */
  function lightRide({ x, z }: { x: number; z: number }) {
    light('house', visitor.position);
    if (cityOnRide) city.showAround(cityOnRide);
    house.lamps.slice(-3).forEach((lamp, i) => {
      lamp.position.set(x + (i - 1) * 3.6, 2.35, z);
      lamp.color.set(0xfff3dc);
      lamp.intensity = 9;
    });
  }

  const camera = new THREE.PerspectiveCamera(DEFAULT_SETTINGS.fov, 1, NEAR, 300);
  camera.rotation.order = 'YXZ';

  camera.layers.enable(DETAILS_LAYER);
  // In our own hand: only our own camera sees it, not the mirror or the screens
  const ownDoners = [DONER, SECOND_DONER].map((accessory) => {
    const doner = buildDoner();
    setLayer(doner, OWN_LAYER);
    return { accessory, doner, side: accessory === DONER ? 1 : -1 };
  });
  camera.layers.enable(OWN_LAYER);
  camera.add(...ownDoners.map(({ doner }) => doner));
  const ownSnacks = SNACKS.map((_, i) => {
    const snack = buildSnack(i);
    setLayer(snack.group, OWN_LAYER);
    return snack;
  });
  camera.add(...ownSnacks.map(({ group }) => group));
  const snacking = createSnacking();
  // The doner that's in our hands for the shortest time
  const eating = createSnacking();
  let isDonerRaised = false;
  let sippedAgo = Infinity;
  let energy = 0;

  const eatenDoner = () =>
    ownDoners.findLast((held) => isWorn(settings.accessories, held.accessory));
  /** What's in our hands to drink or eat */
  const snackName = () =>
    SNACKS[heldSnack(settings.accessories) ?? -1]?.name ?? (eatenDoner() ? 'Doner' : null);

  /** `asked` is an index of `DRINKS` */
  function orderDrink(asked: number) {
    if (!isAtBar(visitor.position)) return;
    if (heldSnack(settings.accessories) !== null) return pub.refuse();
    const given = pour(asked, Math.random());
    snacking.fill();
    pub.serve(asked, given);
    callbacks.onhold(given);
  }

  const isNearPizza = () =>
    isAtPizzeria(visitor.position) ||
    Math.hypot(visitor.position.x - TABLE_SPOT.x, visitor.position.z - TABLE_SPOT.z) < 3;

  // The one downstairs isn't there on the day of the Slop-Off
  const popcornMachines = [...(isSlopOff(Date.now()) ? [] : [POPCORN_SPOT]), ...POPCORN_STANDS];
  /** Also for who wants more */
  const canTakePopcorn = () => {
    const held = heldSnack(settings.accessories);
    if (insideId !== null || (held !== null && (held !== POPCORN || snacking.level === 1)))
      return false;
    const bedroom = bedroomNumber === null ? undefined : bedrooms[bedroomNumber];
    const machines = bedroom
      ? spotsOf(bedroom, 'Popcorn machine').map((at) => inBedroom(bedroomNumber!, at))
      : popcornMachines;
    const { x, z } = visitor.position;
    return machines.some((at) => Math.hypot(at.x - x, at.z - z) < 1.9);
  };

  function takePopcorn() {
    if (!canTakePopcorn()) return;
    snacking.fill(POPCORN_HANDFULS);
    callbacks.onhold(POPCORN);
  }

  function takeSlice() {
    if (!isNearPizza() || heldSnack(settings.accessories) !== null) return;
    snacking.fill();
    callbacks.onhold(PIZZA);
    if (isAtPizzeria(visitor.position)) pizzeria.serve();
  }

  /** Or takes a bite. False when we're not done with the one before */
  function sip(): boolean {
    const snack = heldSnack(settings.accessories);
    if (snackName() === null || sippedAgo < SIP_SECONDS) return false;
    sippedAgo = 0;
    isDonerRaised = snack === null;
    if (snack === null) {
      if (!eating.sip()) return true;
      eating.fill();
      callbacks.onfinishdoner();
      energize(DONER_ENERGY_SECONDS);
    } else if (snacking.sip(SNACKS[snack].isStrong)) {
      callbacks.onhold(null);
      if (snack === PIZZA) energize(PIZZA_ENERGY_SECONDS);
    }
    return true;
  }

  function stopWalking() {
    pressedKeys.clear();
    path = [];
  }

  function energize(seconds: number) {
    energy = Math.min(energy + seconds, MAX_ENERGY_SECONDS);
  }

  /** What the drinks do to our head, after the camera is where it should be */
  function updateSnacking(seconds: number, now: number) {
    snacking.update(seconds);
    energy = Math.max(energy - seconds, 0);
    sippedAgo += seconds;
    const isFree = !isPlaying() && !isWatching && !isWriting;
    if (!isFree || reducedMotion.matches) return;
    const sway = 0.07 * snacking.tipsiness;
    camera.rotation.z += sway * Math.sin(now / 1100);
    camera.rotation.y += sway * 0.6 * Math.sin(now / 1700);
  }
  scene.add(camera);

  function updateOwnDoner() {
    const isShown =
      deskView === 0 &&
      actView === 0 &&
      tvView === 0 &&
      dartsView === 0 &&
      arcadeView === 0 &&
      tableView === 0 &&
      // It takes both hands
      ownInstrument() === null;
    const halfWidth = 0.8 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    // Up to our mouth and back
    const raised = sippedAgo < SIP_SECONDS ? Math.sin((sippedAgo / SIP_SECONDS) * Math.PI) : 0;
    const eaten = eatenDoner();
    // The next one is a whole one
    if (!eaten) eating.fill();
    for (const held of ownDoners) {
      const { accessory, doner, side } = held;
      doner.visible = isShown && isWorn(settings.accessories, accessory);
      const up = held === eaten && isDonerRaised ? raised : 0;
      const aside = side * Math.min(0.58, halfWidth * 0.75);
      doner.position.set(aside * (1 - 0.8 * up), -0.43 + 0.16 * up, -0.8 + 0.2 * up);
      doner.rotation.set(0.15 + 0.4 * up, 0, side * 0.12);
      doner.scale.y = held === eaten ? 0.4 + 0.6 * eating.level : 1;
    }
    const held = heldSnack(settings.accessories);
    ownSnacks.forEach(({ group: glass, fill }, i) => {
      glass.visible = isShown && i === held;
      if (!glass.visible) return;
      fill(snacking.level);
      const aside = Math.min(0.5, halfWidth * 0.7);
      const up = isDonerRaised ? 0 : raised;
      glass.position.set(aside * (1 - 0.75 * up), -0.36 + 0.16 * up, -0.8 + 0.2 * up);
      glass.rotation.set(0.1 + 0.7 * up, 0, 0);
    });
  }

  // Avatars and pictures of the starboard. Kept until the museum closes: they'd flicker if they
  // loaded again with every vote
  const textures = new Map<string, THREE.Texture>();
  let starboardPosts = new Map<string, StarboardPost>();
  function loadTexture(url: string): THREE.Texture {
    let texture = textures.get(url);
    if (!texture) {
      texture = new THREE.TextureLoader().load(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.set(url, texture);
    }
    return texture;
  }

  // The hall and the rooms, each replaced as a whole when its content changes
  const level = new THREE.Group();
  scene.add(level);
  const house = createLivingRoom();
  scene.add(house.group);
  // Also after the party, for as long as the decor stays
  const isNewYear = callbacks.newYear() !== null || new Date().getMonth() === 0;
  const slopDecor = isSlopOff(Date.now()) ? createSlopDecor() : null;
  const decor = slopDecor ?? (isChristmas(Date.now()) ? createChristmas(isNewYear) : null);
  // Who called the small robots of the Slop-Off. `until` is by the clock of the page
  let swarmed: { userId: string; until: number } | null = null;
  if (decor) house.group.add(decor.group);
  const slopBoard = isSlopOff(Date.now()) ? createSlopBoard() : null;
  if (slopBoard) house.group.add(slopBoard.group);
  const wheel = slopBoard && createWheel();
  if (wheel) house.group.add(wheel.group);
  const slopPrompt = slopBoard && createSlopPrompt();
  if (slopPrompt) house.group.add(slopPrompt.group);
  const isNearPrompt = () =>
    insideId === null && isAtPrompt(visitor.position) && callbacks.slopPrompt() !== null;
  // Nothing to see or to spin with an older plugin
  const isNearWheel = () =>
    insideId === null && isAtWheel(visitor.position) && callbacks.slop()?.wheel !== undefined;
  const lookedAtSlop = () => {
    if (!slopBoard || insideId !== null || floorAt(visitor.position) !== 'house') return null;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const entry = slopBoard.lookedAt(camera.position, direction);
    return entry === undefined ? null : { game: entry?.member.user_id ?? null };
  };
  function updateSlop(seconds: number) {
    if (!slopBoard) return;
    const by = (userId: string) => {
      if (userId === callbacks.ownMember()?.user_id) return camera.position;
      const pose = callbacks.others().find(({ member }) => member.user_id === userId)?.pose;
      const at = pose && toScene(pose)?.position;
      return at && floorAt(at) === 'house' ? { x: at.x, y: 1.5, z: at.z } : null;
    };
    for (const thrown of callbacks.takeSlopThrows()) slopBoard.throwAt(thrown, by(thrown.by));
    slopBoard.update(callbacks.slop(), slopNow(), Date.now(), seconds, reducedMotion.matches);
    slopPrompt?.update(
      callbacks.slopPrompt(),
      performance.now(),
      floorAt(visitor.position) === 'house',
      reducedMotion.matches
    );
    const isTicking = wheel?.update(
      callbacks.slop()?.wheel,
      isCovered(callbacks.slop()?.wheel, slopNow() / 1000),
      performance.now(),
      reducedMotion.matches
    );
    if (isTicking && floorAt(visitor.position) === 'house') {
      const { x, z } = visitor.position;
      const away = Math.hypot(x - WHEEL_SPOT.x, z - WHEEL_SPOT.z);
      if (away < 18) playTick(0.5 * (1 - away / 18));
    }
  }
  const stream = createStream(renderer, (userId) => {
    const onTv = callbacks.screens()[0]?.onTv;
    return onTv?.site === 'house' && onTv.member.user_id === userId;
  });
  const moodLights = createMoodLights();
  const cableScreen = createCableScreen(canvas);
  scene.add(cableScreen.hole);
  house.group.add(stream.group, createRemote(), moodLights.group);
  let gallery = new THREE.Group();
  let food = new THREE.Group();
  let cookbook = buildCookbook(null, loadTexture);
  house.group.add(cookbook);
  // Of the walls of the museum, until someone goes there: they're large
  let artsToHang: Art[] = [];
  let memberNames = new Map<string, string>();
  function hangArts() {
    if (artsToHang.length === 0) return;
    scene.add(buildArts(artsToHang, memberNames, loadTexture));
    artsToHang = [];
  }
  const shop = createShop();
  const chores = createChores();
  const choreThings = createChoreThings();
  house.group.add(shop.group, createKitchen(), chores.ground);
  scene.add(chores.beds, choreThings.group);
  const puffs = createPuffs();
  scene.add(puffs.group);
  // By visitor, for how long they're still gone
  const vanished = new Map<number, number>();
  let ownVanishing = 0;
  const intercom = createIntercom();
  scene.add(intercom.group);
  const elevatorMusic = createElevatorMusic();
  const pub = createPub();
  house.group.add(pub.group);
  const isPartyNight = callbacks.newYear() !== null;
  const pizzeria = createPizzeria(isPartyNight);
  house.group.add(pizzeria.group);
  const museumHub = createMuseumHub();
  scene.add(museumHub.group);
  const houseLamps = house.lamps.map((lamp) => lamp.clone());
  const upstairs = createUpstairs(loadTexture);
  scene.add(upstairs.group);
  // What's in it is where it is in the scene
  const arena = new THREE.Group();
  const arenaShell = createArenaShell();
  arena.add(arenaShell.group);
  scene.add(arena);
  const mall = createMall(loadTexture);
  scene.add(mall.group);
  const train = createTrain(mall.station);
  scene.add(train.group);
  // Where the middle of the city is while we ride, for it to be around the train
  let cityOnRide: { x: number; z: number } | null = null;
  const laser = createLaserTag({
    ownId: callbacks.ownId,
    characterOf: (id) => characters.get(id) ?? null,
    onshoot: callbacks.onlaser,
    hasSound: () => settings.hasArcadeSounds,
    help: () => (window.matchMedia('(pointer: coarse)').matches ? 0.35 : 0.04)
  });
  arena.add(laser.door);
  scene.add(laser.hall, laser.shown);
  setLayer(laser.ownGun, OWN_LAYER);
  camera.add(laser.ownGun);
  light('house', new THREE.Vector3());
  const elevator = createElevator();
  scene.add(elevator.group);
  const elevatorRide = createRide();
  const butler = createButler(isPartyNight);
  scene.add(butler.group);
  const pets = createPets((pet, distance) => {
    const volume = 0.05 * (1 - distance / 12);
    if (!settings.hasArcadeSounds || volume <= 0 || floorAt(visitor.position) !== 'house') return;
    beep(PET_SOUNDS[pet], volume);
  }, isPartyNight);
  scene.add(pets.group);
  const secrets = createSecrets({
    find: callbacks.onsecret,
    onpanel(panel) {
      stopWalking();
      callbacks.onsecretpanel(panel);
    },
    energize
  });
  scene.add(secrets.group);
  function updateSecrets(seconds: number) {
    const ownId = callbacks.ownId();
    secrets.update(seconds, {
      isOn: callbacks.hasSecrets(),
      own: visitor.position,
      ownId,
      isCrouching: !ride && pressedKeys.has('KeyC'),
      isRiding: ride !== null,
      bossman: bossman?.group.position ?? null,
      orders: callbacks.orders(),
      news: callbacks.takeSecretNews(),
      placeOf: (id) =>
        id === ownId ? visitor.position : (positions().find((other) => other.id === id) ?? null),
      honoured: callbacks.honoured()
    });
  }
  const pool = createPool((size, at) => {
    const volume = 0.5 * (0.3 + size) * (1 - at.distanceTo(visitor.position) / 25);
    if (settings.hasArcadeSounds && volume > 0) playSplash(volume, size);
  });
  house.group.add(pool.group);
  // Only the one of our floor is ever close enough to be drawn
  const jukeboxGroup = new THREE.Group();
  const jukeboxes = Object.values(JUKEBOXES).map(createJukebox);
  jukeboxGroup.add(...jukeboxes.map(({ group }) => group));
  scene.add(jukeboxGroup);
  const speakers = createSpeakers();
  scene.add(speakers.group);
  const tripods = createTripods();
  house.group.add(tripods.group);
  const ideaBoard = createIdeaBoard();
  const resolutionBoard = createResolutionBoard();
  const eventBoard = createEventBoard();
  house.group.add(ideaBoard.group, resolutionBoard.group, eventBoard.group);
  const marquee = createMarquee();
  house.group.add(marquee.group);
  const whiteboard = createWhiteboard();
  house.group.add(whiteboard.group);
  let isAtBoard = false;
  // From further away, or through the walls, nobody can tell what's on it
  const EASEL_SEEN = 30;
  // Ours, while the button is down
  let penLine: ReturnType<typeof createPenLine> | null = null;
  function updateWhiteboard(now: number) {
    const { x, z } = visitor.position;
    const isNear = insideId === null && !isWatching && isNearBoard(x, z);
    if (isNear !== isAtBoard) callbacks.onnearboard(isNear);
    isAtBoard = isNear;
    const { lines, isAll } = callbacks.takeDrawn();
    if (isAll) whiteboard.redraw(lines);
    else lines.forEach(whiteboard.draw);
    if (!callbacks.pen()) finishLine();
    penLine?.update(now);
  }

  const easel = createEasel();
  house.group.add(easel.group);
  // The one that's drawn on it
  let onEasel: number | null = null;
  function updateEasel() {
    const paintings = callbacks.paintings();
    easel.group.visible = paintings !== null;
    const { x, z } = visitor.position;
    if (!paintings || Math.hypot(x - EASEL.x, z - EASEL.z) > EASEL_SEEN) return;
    const own = callbacks.ownPainting();
    const shown = shownPainting(paintings, callbacks.paintedAt, Date.now());
    const id = own ?? shown?.painting.id ?? null;
    if (own !== null) easel.write('Yours: nobody else can touch it');
    else if (!shown) easel.write('A drawing of your own? Yours could be here');
    else if (shown.isBusy) {
      easel.write(`✏️ ${shown.painting.artist.username} is drawing…`, shown.painting.artist);
    } else easel.write(`by ${shown.painting.artist.username}`, shown.painting.artist);
    if (id === null) {
      if (onEasel !== null) easel.redraw([]);
      onEasel = null;
      return;
    }
    const painted = callbacks.takePainted(id, id !== onEasel);
    // The one before stays until it's there
    if (!painted) return;
    if (painted.isAll) easel.redraw(painted.lines);
    else painted.lines.forEach(easel.draw);
    onEasel = id;
  }

  /** True when it's on the board */
  function drawTo(event: PointerEvent): boolean {
    const isOnEasel = callbacks.ownPainting() !== null;
    const at = (isOnEasel ? pointOnEasel : pointOnBoard)(rayOf(event));
    if (!at || !penLine) return false;
    const line = penLine.add(at);
    if (line) (isOnEasel ? easel : whiteboard).draw(line);
    // Others see who draws
    pointing = { at: (isOnEasel ? placeOnEasel : placeOnBoard)(at), secondsLeft: 0.6 };
    return true;
  }

  function finishLine() {
    penLine?.finish();
    penLine = null;
  }

  let nearPet: number | null = null;
  const floorMirror = createFloorMirror();
  scene.add(floorMirror.mirror);
  let mirrorStrength = 0;
  const wallMirror = createWallMirror();
  scene.add(wallMirror.mirror);
  const HOUSE_MIRRORS = [HOUSE_MIRROR, MALL_MIRROR, ...SHARED_MIRRORS];
  let mirrors = HOUSE_MIRRORS;
  // Null until the hall is there
  let surroundings: THREE.WebGLRenderTarget | null = null;

  function updateReflections(seconds: number) {
    if (!surroundings && hall.doors.size > 0) {
      scene.updateMatrixWorld();
      light('museum', SURROUNDINGS_FROM);
      surroundings = captureSurroundings(renderer, scene, SURROUNDINGS_FROM);
      for (const water of [...museumHub.water, pool.water])
        makeShiny(water, surroundings.texture, 0.7);
      arenaShell.shine(surroundings.texture);
      shineWindows();
    }
    // Rooms have a wooden floor
    const change = seconds / MIRROR_FADE_SECONDS;
    // Nor is there much of the floor to see around the TV
    const isOn = settings.hasReflections && insideId === null && !isWatching;
    mirrorStrength = THREE.MathUtils.clamp(mirrorStrength + (isOn ? change : -change), 0, 1);
    floorMirror.setStrength(mirrorStrength);
  }

  function shineWindows() {
    if (!surroundings) return;
    // Those of a door share their material
    for (const { panes } of hall.doors.values()) {
      makeShiny(panes[0], surroundings.texture, WINDOW_SHINE);
    }
  }
  type HallDoor = ReturnType<typeof buildDoor>;
  let hall = {
    json: '',
    city: layoutCity([]) as City,
    group: new THREE.Group(),
    doors: new Map<string, HallDoor>(),
    mapBoard: null as ReturnType<typeof buildMapBoard> | null
  };
  type BuiltRoom = {
    json: string;
    depth: number;
    group: THREE.Group;
    // What turns on the pedestals
    figures: THREE.Object3D[];
    desk: ReturnType<typeof createDesk>;
    // What to add to it next
    missing: (() => THREE.Object3D | null)[];
  };
  const rooms = new Map<string, BuiltRoom>();
  let content: MuseumContent | null = null;

  // How far doors are open, from closed (0) to open (1)
  const openness = new Map<string, number>();
  // How far windows are clear, from dark (0) to clear (1)
  const clearness = new Map<string, number>();
  let builtAt = 0;
  // The door we hold open: the last one we opened, until we close it
  let ownDoorId: string | null = null;

  type Character = ReturnType<typeof createCharacter> & {
    userId: string;
    username: string;
    pose: Pose;
    // Where they were when it came, and for how long they've been walking to it
    from: { position: THREE.Vector3; yaw: number };
    age: number;
  };
  const characters = new Map<number, Character>();
  // By user
  const seated = new Map<string, ReturnType<typeof createCharacter>>();
  // Whose rooms they're writing in
  const writingIn = new Set<string>();

  // Where the visitor is, which the camera leaves while writing
  const visitor = { position: new THREE.Vector3(), yaw: 0, pitch: 0 };
  arrive();
  // In meters per second
  let speed = 0;
  /** Through the binoculars, by index in `ZOOMS`. Null when we don't use them */
  let scope: number | null = null;
  const canUseBinoculars = () => insideId === null && !ride && isAtBinoculars(visitor.position);
  /** The closer things look, the slower we look around */
  const steadiness = () => (scope === null ? 1 : ZOOMS[scope].fov / DEFAULT_SETTINGS.fov);
  // Added to `position`: how high a jump is, and how fast it goes up. Crouched is 1
  let jump = { height: 0, speed: 0 };
  let crouch = 0;
  // In seconds: since they pressed the key for a jump that's still to be done, and since the ground
  let sinceJumpKey = Infinity;
  let sinceGround = 0;
  // On foot, null when we move in another way: see `updateRunner`
  let runner: ReturnType<typeof newRunner> | null = null;
  let isOnParkour = false;
  // The highest one they got to, until they leave the arena
  let ledge: { x: number; z: number; height: number } | null = null;
  let fallenFrom: number | null = null;
  const ownClimb = createClimb();
  // In the pool, or in the air above it
  let isSwimming = false;
  // On the slide or the board. Then how fast we fly off it
  let attraction: { name: Attraction; age: number; heading: number } | null = null;
  let leap: { x: number; z: number } | null = null;
  // Of the eyes, on a vehicle
  let extraHeight = 0;
  let insideId: string | null = null;
  // Our vehicle. We look around freely on it, it goes towards `heading`
  let ride: {
    index: number;
    vehicle: ReturnType<typeof buildVehicle>;
    heading: number;
    speed: number;
  } | null = null;
  // Points to walk to. Turning is for going through doors
  let path: THREE.Vector3[] = [];
  let turnsAlongPath = false;
  const pressedKeys = new Set<string>();

  let settings = DEFAULT_SETTINGS;
  let drafts: Record<string, string> = {};
  let isWriting = false;
  // From the visitor's eyes (0) to above the desk (1)
  let deskView = 0;
  // In front of a TV. All seats can be taken: then we stand
  let isWatching = false;
  // Which one, also right after
  let watchedTv = 0;
  let watchedPlace: TvPlace = TVS[0].place;
  /** Null when it isn't there (anymore) */
  const placeOfTv = (tv: number) => {
    const number = tv - FIRST_BEDROOM_TV;
    return TVS[tv]?.place ?? bedroomTv(number, bedrooms[number]);
  };
  const onTvAt = (tv: number) => {
    const onTv = callbacks.screens()[tv]?.onTv ?? null;
    if (!onTv?.isDefault) return onTv;
    // Nobody picked it: the countdown goes first, and the poster of the Slop-Off for who doesn't watch
    const hasPoster = isSlopOffSoon(Date.now()) && !(isWatching && watchedTv === tv);
    return hasPoster || callbacks.newYear() ? null : onTv;
  };
  const watchesWithUs = (seat: number | null | undefined) =>
    isWatching && seat != null && tvOfSeat(seat) === watchedTv;
  let ownSeat: Chair | null = null;
  // From the visitor's eyes (0) to right in front of the TV (1)
  let tvView = 0;
  // What's seen around it, from where it is
  const aroundTv = new THREE.Group();
  scene.add(aroundTv);
  // Where the camera goes for it, from there
  let tvEye = new THREE.Vector3();
  const cinema = createCinemaLights(sky, sun, house.lamps, stream.smallPicture);
  scene.add(cinema.group);
  // Who's in front of the couch with an order for someone. `way` goes from -1, on the left of
  // everyone, to 0, in front of them, and to 1, on the right
  let pass: { cook: Cook; order: Order; way: number; heldFor: number } | null = null;
  const audience = createAudience();
  aroundTv.add(audience.group);
  const crowd = createCrowd();
  // Who's there, and where the others see them
  let inAudience: { person: Person; yaw: number }[] = [];
  // Who spoke last on the couches: the others turn to them
  let looked: { userId: string; at: number } | null = null;

  function arrive(floor: Floor = 'house') {
    // Out of the elevator, looking at the fountain or down the corridor. In the mall, down its street
    const { x, z } =
      floor === 'house'
        ? ARRIVAL
        : floor === 'mall'
          ? MALL_ARRIVAL
          : // Through its door
            floor === 'laser'
            ? outOfLaserDoor()
            : inFrontOfCabin(floor);
    visitor.position.set(x, EYE_HEIGHT, z);
    visitor.yaw = {
      house: 0,
      museum: Math.atan2(x, z - MUSEUM_Z),
      bedrooms: Math.PI,
      arena: Math.PI,
      mall: 0,
      laser: 0
    }[floor];
    visitor.pitch = 0;
  }

  /** As close as possible to the middle of it */
  function arriveInZone({ x, z, yaw }: HouseZone) {
    const spot = Array.from({ length: 160 }, (_, i) => {
      // Further and further, in a spiral
      const [angle, distance] = [i * 2.4, 0.4 * Math.sqrt(i)];
      return { x: x + distance * Math.cos(angle), z: z + distance * Math.sin(angle) };
    }).find((point) => canStand(point.x, point.z) && !isFurnitureAt(point.x, point.z));
    if (!spot) return arrive('house');
    visitor.position.set(spot.x, EYE_HEIGHT, spot.z);
    visitor.yaw = yaw;
    visitor.pitch = 0;
  }

  /** Right behind its door */
  function arriveInBedroom(number: number, isFacingDoor = false) {
    if (number >= upstairs.count) return arrive('bedrooms');
    const spot = isFacingDoor
      ? { x: 0, y: 0, z: -2, rotationY: Math.PI }
      : { x: 0, y: 0, z: -1.2, rotationY: 0 };
    const { x, z, rotationY } = inBedroom(number, spot);
    visitor.position.set(x, EYE_HEIGHT, z);
    visitor.yaw = rotationY;
    visitor.pitch = 0;
  }

  // Where people walk, wherever that depends on who's there
  let areas: Rect[] = [];
  let bedroomThings: Rect[] = [];
  function updateAreas() {
    areas = [...hall.city.streets, ...bedroomAreas(upstairs.count)];
    floorMirror.cover([
      HOUSE,
      STUDIO,
      KITCHEN,
      MUSIC_ROOM,
      TERRACE,
      PUB,
      STATION,
      GROUNDS,
      // The rest of the lanes
      { ...LANES, right: GROUNDS.left },
      LANDING,
      ...corridorsOf(upstairs.count),
      ...streetCells(hall.city.streets),
      ...streetCells(MALL_AREAS),
      ...LASER_AREAS
    ]);
  }

  function show(newContent: MuseumContent) {
    const isFirst = content === null;
    content = newContent;
    const hallJson = JSON.stringify(content.doors);
    claw.stock(content.doors);
    if (hallJson !== hall.json) {
      // Doors can move when there are more or fewer of them: whoever is in a room moves along
      const inRoom = insideId && fromDoor(insideId, visitor.position);
      const oldYaw = insideId == null ? undefined : hall.doors.get(insideId)?.group.rotation.y;
      replaceHall(content, hallJson);
      const movedDoor = insideId && hall.doors.get(insideId)?.group;
      if (inRoom && movedDoor && oldYaw != null) {
        visitor.position.copy(movedDoor.localToWorld(inRoom));
        visitor.yaw += movedDoor.rotation.y - oldYaw;
      } else if (
        !canStand(visitor.position.x, visitor.position.z) &&
        // On its benches
        !isInTrain(visitor.position)
      ) {
        // The avenues moved
        arrive('museum');
      }
      for (const userId of rooms.keys()) placeRoom(userId);
    }

    for (const [userId, room] of rooms) {
      const newRoom = content.rooms[userId];
      const json = JSON.stringify(newRoom);
      if (!newRoom || json === room.json) continue;
      removeGroup(room.group);
      buildRoom(newRoom, json);
      if (insideId === userId) keepInRoom(rooms.get(userId)!);
    }

    if (!isFirst) return;
    if ('floor' in startAt) return arrive(startAt.floor);
    if ('bedroom' in startAt) return arriveInBedroom(startAt.bedroom, startAt.isFacingDoor);
    if ('zone' in startAt) return arriveInZone(startAt.zone);
    const start = hall.doors.get(startAt.userId)?.group;
    if (!start) return arrive('museum');
    visitor.position.copy(start.localToWorld(new THREE.Vector3(0, EYE_HEIGHT, 3.4)));
    visitor.yaw = start.rotation.y;
    goThrough(startAt.userId);
  }

  function replaceHall({ doors, logoUrl }: MuseumContent, json: string) {
    removeGroup(hall.group);
    const city = layoutCity(doors);
    const group = new THREE.Group();
    const doorsByUser = new Map<string, HallDoor>();
    doors.forEach((data, i) => {
      const built = buildDoor(data, city.doors[i], loadTexture(data.member.avatar_url));
      doorsByUser.set(data.userId, built);
      group.add(built.group);
    });
    const names = doors.map(({ member }) => member.username);
    memberNames = new Map(doors.map(({ userId, member }) => [userId, member.username]));
    const faces = doors.map(({ member }) => loadTexture(member.avatar_url));
    const version = `v${MUSEUM_VERSION}`;
    const welcome = {
      spot: { x: 0, y: 0, z: MUSEUM_Z + 3.5, rotationY: 0 },
      front: [
        { text: 'Museum of Lore', doors: [] },
        { text: version, doors: [] }
      ],
      back: []
    };
    const mapBoard = buildMapBoard(city);
    group.add(
      buildHall(city),
      mapBoard.group,
      buildPortrait(loadTexture(logoUrl), 'Hall of lore', PORTRAIT_SPOT),
      // Not in front of the countdown of the Slop-Off
      buildHouseSign(
        { x: ARRIVAL.x + (isSlopOff(Date.now()) ? 3.8 : 0), z: ARRIVAL.z - 5 },
        version
      ),
      ...[welcome, ...citySigns(city, names)].map((sign) => buildSign(sign, faces))
    );
    level.add(group);
    group.updateMatrixWorld(true);
    hall = { json, city, group, doors: doorsByUser, mapBoard };
    updateAreas();
    shineWindows();
    clearness.clear();
  }

  function buildRoom({ userId, member, exhibits, placeholder }: Room, json: string) {
    const facts = exhibits.filter((exhibit) => exhibit.kind === 'fact');
    const suggestions = exhibits.filter((exhibit) => exhibit.kind !== 'fact');
    const layout = layoutRoom(facts.length, suggestions.length);
    const figures: THREE.Object3D[] = [];
    const desk = createDesk({ placeholder, draft: drafts[userId] ?? '' });

    const group = new THREE.Group();
    group.add(
      buildShell(layout.depth),
      buildExit(userId),
      buildPortrait(loadTexture(member.avatar_url), member.username, {
        x: 0,
        y: 0,
        z: -layout.depth,
        rotationY: 0
      }),
      desk.group
    );
    level.add(group);
    const room: BuiltRoom = {
      json,
      depth: layout.depth,
      group,
      figures,
      desk,
      missing: [
        ...facts.map((fact, i) => () => buildPlaque(fact, layout.facts[i])),
        ...suggestions.map((sug, i) => () => buildEasel(sug, layout.suggestions[i])),
        ...facts.map((fact, i) => () => {
          const statue = fact.emoji && buildStatue(fact, fact.emoji, layout.statues[i]);
          if (!statue) return null;
          figures.push(statue.figure);
          return statue.group;
        })
      ]
    };
    // When it replaces another one, its content shouldn't blink
    if (rooms.has(userId)) fillRoom(room, Infinity);
    rooms.set(userId, room);
    placeRoom(userId);
  }

  /** Adds what's missing, one thing at least, until the time `end` */
  function fillRoom({ group, missing }: BuiltRoom, end: number) {
    do {
      const object = missing.shift()?.();
      if (!object) continue;
      setLayer(object, DETAILS_LAYER);
      group.add(object);
    } while (missing.length > 0 && performance.now() < end);
  }

  /** Behind its door */
  function placeRoom(userId: string) {
    const doorGroup = hall.doors.get(userId)?.group;
    const group = rooms.get(userId)?.group;
    if (!doorGroup || !group) return;
    group.position.copy(doorGroup.localToWorld(new THREE.Vector3(0, 0, -PASSAGE_LENGTH)));
    group.rotation.y = doorGroup.rotation.y;
    group.updateMatrixWorld(true);
  }

  /** A room gets shorter when a suggestion goes away */
  function keepInRoom({ group, depth }: BuiltRoom) {
    const position = group.worldToLocal(visitor.position.clone());
    position.z = Math.max(position.z, WALL_MARGIN - depth);
    visitor.position.copy(group.localToWorld(position));
  }

  function removeGroup(group: THREE.Group) {
    level.remove(group);
    disposeGroup(group, new Set(textures.values()));
  }

  /** A position as seen from a door: z > 0 is the hall's side */
  function fromDoor(userId: string, position: THREE.Vector3): THREE.Vector3 | null {
    return hall.doors.get(userId)?.group.worldToLocal(position.clone()) ?? null;
  }

  const isOpenEnough = (userId: string) => (openness.get(userId) ?? 0) >= OPEN_ENOUGH;

  /** Whose doorway we're in: between the hall and the room */
  function doorwayId(): string | null {
    const { x, z } = visitor.position;
    if (canStandOnFloors(areas, x, z)) return null;
    for (const userId of insideId === null ? rooms.keys() : [insideId]) {
      const position = fromDoor(userId, visitor.position);
      const room = rooms.get(userId);
      if (!position || !room || !canStandInDoorway(position.x, position.z)) continue;
      return canStandInRoom(position.x, position.z, room.depth) ? null : userId;
    }
    return null;
  }

  const isHeldByOthers = (userId: string) =>
    [...characters.values()].some(({ pose }) => pose.door === userId);

  /** Opens a door and walks to its other side, leaving the room we're in first */
  function goThrough(userId: string) {
    ownDoorId = userId;
    const ids = insideId === null || insideId === userId ? [userId] : [insideId, userId];
    const points = ids.flatMap((id) => {
      const doorGroup = hall.doors.get(id)?.group;
      return doorGroup ? doorPoints(doorGroup, id === insideId ? 'out' : 'in') : [];
    });
    walkPath(points, true);
  }

  /** From one side of a door to the other */
  function doorPoints(doorGroup: THREE.Group, direction: 'in' | 'out'): THREE.Vector3[] {
    const points = [1.1, -PASSAGE_LENGTH - 1.1].map((z) =>
      doorGroup.localToWorld(new THREE.Vector3(0, EYE_HEIGHT, z))
    );
    return direction === 'in' ? points : points.reverse();
  }

  function walkPath(points: THREE.Vector3[], turns: boolean) {
    path = points;
    turnsAlongPath = turns;
  }

  /** To a point of a room with an open door, or of the hall */
  function walkTo(point: THREE.Vector3, roomId: string | null) {
    if (roomId === insideId) {
      walkPath([point], false);
      return;
    }
    const points: THREE.Vector3[] = [];
    const ownRoomDoor = insideId !== null && hall.doors.get(insideId)?.group;
    if (ownRoomDoor) points.push(...doorPoints(ownRoomDoor, 'out'));
    const otherDoor = roomId !== null && hall.doors.get(roomId)?.group;
    if (otherDoor) points.push(...doorPoints(otherDoor, 'in'));
    walkPath([...points, point], true);
  }

  function clickDoor(userId: string) {
    // Closing it would do nothing while someone else holds it
    if (ownDoorId === userId && !isHeldByOthers(userId)) ownDoorId = null;
    else goThrough(userId);
  }

  /** The one we're close to the seats of, -1 for none. Older plugins don't have all of them */
  const closeTv = () => {
    if (insideId !== null) return -1;
    const { position } = visitor;
    const isInBedroom =
      bedroomNumber !== null && isAtBedroomTv(bedroomNumber, bedrooms[bedroomNumber], position);
    const tv = isInBedroom ? FIRST_BEDROOM_TV + bedroomNumber! : tvAt(position.x, position.z);
    return tv < callbacks.screens().length ? tv : -1;
  };

  /** On the closest free seat, to watch a TV */
  function sitDown(tv: number) {
    if (isWatching || insideId !== null || !callbacks.screens()[tv]) return;
    getOff();
    ownChair = null;
    path = [];
    pressedKeys.clear();
    pointing = null;
    const taken = callbacks.takenSeats();
    const { position } = visitor;
    const [closest] = chairs
      .filter(({ seat }) => seat !== undefined && tvOfSeat(seat) === tv && !taken.has(seat))
      .map((chair) => ({
        chair,
        distance: Math.hypot(chair.x - position.x, chair.z - position.z)
      }))
      .toSorted((a, b) => a.distance - b.distance);
    isWatching = true;
    watchedTv = tv;
    if (!closest) return;
    ownSeat = closest.chair;
    // In front of it, for when we stand up. Poufs are smaller than couches
    const { x, z, yaw, height } = ownSeat;
    const step = height < SEAT_HEIGHT ? 0.5 : 0.85;
    position.set(x - step * Math.sin(yaw), EYE_HEIGHT, z - step * Math.cos(yaw));
    visitor.yaw = yaw;
    visitor.pitch = 0;
  }

  function standUp() {
    if (!isWatching) return;
    isWatching = false;
    ownSeat = null;
    if (tvView === 1) callbacks.onwatch(null);
  }

  /** Opens or closes the closest door within reach */
  function toggleClosestDoor() {
    const candidates = insideId ? [insideId] : [...hall.doors.keys()];
    const closest = candidates
      .map((userId) => ({ userId, distance: fromDoor(userId, visitor.position)!.setY(0).length() }))
      .filter(({ distance }) => distance <= DOOR_REACH)
      .toSorted((a, b) => a.distance - b.distance)[0];
    if (closest) ownDoorId = ownDoorId === closest.userId ? null : closest.userId;
  }

  const raycaster = new THREE.Raycaster();
  raycaster.layers.enable(DETAILS_LAYER);
  type OnPage = { clientX: number; clientY: number };
  /** Of the view, where we aim while the mouse looks around */
  function middle(): OnPage {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    return { clientX: left + width / 2, clientY: top + height / 2 };
  }

  function rayOf(event: OnPage): THREE.Ray {
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray;
  }

  /** What's under the pointer, and whose room that is in: null for the hall */
  function pick(event: OnPage): {
    target?: Target;
    point: THREE.Vector3;
    isFloor: boolean;
    roomId: string | null;
  } | null {
    rayOf(event);
    let closest: { hit: THREE.Intersection; roomId: string | null } | null = null;
    const places: [string | null, THREE.Group][] = [
      [null, hall.group],
      [null, house.group],
      [null, jukeboxGroup],
      [null, museumHub.group],
      [null, upstairs.group],
      [null, elevator.group],
      [null, arena],
      [null, mall.group],
      [null, train.group],
      [null, butler.group],
      [null, pets.group]
    ];
    for (const [userId, { group }] of rooms) places.push([userId, group]);
    for (const [roomId, group] of places) {
      const hit = raycaster.intersectObject(group, true)[0];
      if (hit && (!closest || hit.distance < closest.hit.distance)) closest = { hit, roomId };
    }
    if (!closest) return null;
    const { target, isFloor } = closest.hit.object.userData;
    return {
      target,
      point: closest.hit.point,
      isFloor: isFloor === true,
      roomId: closest.roomId
    };
  }

  let pointing: { at: THREE.Vector3; secondsLeft: number } | null = null;
  let ownPointer: ReturnType<typeof buildPointer> | null = null;
  /** For everyone to see, people included */
  function pointAt(event: OnPage) {
    const hit = pick(event);
    const { origin, direction } = raycaster.ray;
    const people = [
      ...characters.values(),
      ...seated.values(),
      butler,
      ...(bossman ? [bossman] : [])
    ]
      .map(({ group }) => group)
      .filter((group) => group.visible);
    const person = raycaster.intersectObjects(people, true)[0];
    const distance = Math.min(
      hit ? hit.point.distanceTo(origin) : POINT_DISTANCE,
      person?.distance ?? POINT_DISTANCE
    );
    const at = origin.clone().addScaledVector(direction, distance);
    pointing = { at, secondsLeft: POINT_SECONDS };
  }

  const arcade = createArcade({
    onover: callbacks.onarcadescore,
    hasSound: () => settings.hasArcadeSounds
  });
  house.group.add(arcade.group);
  let nearCabinet: number | null = null;
  // From 0 to 1, how close our eyes are to its screen
  let arcadeView = 0;
  // Also while we step back from it
  let viewedCabinet = 0;

  function playArcade(cabinet: number) {
    if (isPlaying() || isWatching) return;
    getOff();
    path = [];
    pressedKeys.clear();
    pointing = null;
    viewedCabinet = cabinet;
    visitor.yaw = arcade.yaw;
    visitor.pitch = 0;
    arcade.play(cabinet);
    callbacks.onarcade(cabinet);
  }

  function leaveArcade() {
    if (arcade.playing === null) return;
    arcade.play(null);
    callbacks.onarcade(null);
  }

  /** Something that keeps us in place, and has the pointer and the keys */
  const isPlaying = () =>
    dartsPlayer() !== null || arcade.playing !== null || playedTable() !== null || isInRing();

  function moveKeys(): [number, number] {
    let [right, forward] = [0, 0];
    for (const code of pressedKeys) {
      if (!(code in MOVE_KEYS)) continue;
      right += MOVE_KEYS[code][0];
      forward += MOVE_KEYS[code][1];
    }
    return [right, forward];
  }

  function updateArcade(seconds: number) {
    arcade.showScores(callbacks.arcade());
    const { x, z } = visitor.position;
    const near = insideId === null && !isPlaying() ? closestCabinet(x, z) : null;
    if (near !== nearCabinet) callbacks.onnearcabinet(near);
    nearCabinet = near;
    if (arcade.playing === null) return;
    const spot = playerSpot(arcade.playing);
    const share = 1 - Math.exp(-5 * seconds);
    visitor.position.x += (spot.x - x) * share;
    visitor.position.z += (spot.z - z) * share;
    arcade.update(seconds, ...moveKeys());
  }

  /** From our own eyes to something we play on */
  function lookCloser(
    share: number,
    eye: THREE.Vector3,
    { yaw, pitch }: { yaw: number; pitch: number }
  ) {
    const smooth = THREE.MathUtils.smoothstep(share, 0, 1);
    camera.position.lerp(eye, smooth);
    camera.rotation.set(
      THREE.MathUtils.lerp(visitor.pitch, pitch, smooth),
      visitor.yaw + angleBetween(visitor.yaw, yaw) * smooth,
      0
    );
  }

  function updateArcadeView(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / DARTS_VIEW_SECONDS;
    arcadeView = THREE.MathUtils.clamp(
      arcadeView + (arcade.playing !== null ? change : -change),
      0,
      1
    );
    if (arcadeView === 0) return;
    lookCloser(arcadeView, arcade.eye(viewedCabinet, camera.fov, camera.aspect), arcade);
  }

  const darts = createDarts();
  house.group.add(darts.group);
  // Where the pointer aims from, and for how long it has been held. Null when nothing is held
  let aim: { event: PointerEvent; held: number | null } | null = null;
  // Until the plugin answers, or for a while
  let thrownFor = Infinity;
  let throwsSeen = -1;
  // From 0 to 1, how close our eyes are to the board
  let dartsView = 0;
  let wasNearDarts = false;
  let aimedAt: { x: number; y: number } | null = null;

  const dartsPlayer = () => {
    const ownId = callbacks.ownId();
    const index = callbacks.darts()?.players.findIndex(({ id }) => id === ownId) ?? -1;
    return index === -1 ? null : index;
  };
  const isOurThrow = () => {
    const game = callbacks.darts();
    return (
      game !== null &&
      game.winner === null &&
      dartsPlayer() !== null &&
      game.turn === callbacks.ownId()
    );
  };

  function updateDarts(seconds: number) {
    const game = callbacks.darts();
    darts.show(game, callbacks.ownId());
    darts.update(seconds);
    const index = dartsPlayer();
    const { x, z } = visitor.position;
    const isNear = insideId === null && index === null && isNearDarts(x, z);
    if (isNear !== wasNearDarts) callbacks.onneardarts(isNear);
    wasNearDarts = isNear;

    if (game && game.throws !== throwsSeen) {
      // Time to see it fly and land
      thrownFor = throwsSeen === -1 ? Infinity : 0;
      throwsSeen = game.throws;
    }
    thrownFor += seconds;
    const isOurs = isOurThrow() && !isWriting;
    // The last one of the others stays in view first
    const isReady = isOurs && thrownFor > (game?.is_turn_over ? 1.6 : 0.6);
    // Pressed too early: starts once they can throw
    if (!isReady && aim?.held) aim.held = 0;
    if (index !== null) {
      if (ride) getOff();
      path = [];
      const spot = standingSpot(index, isOurs || game?.winner === callbacks.ownId());
      const share = 1 - Math.exp(-5 * seconds);
      visitor.position.x += (spot.x - x) * share;
      visitor.position.z += (spot.z - z) * share;
      if (dartsIndex === null) {
        visitor.yaw = DARTS_SPOT.rotationY;
        visitor.pitch = 0;
      }
    }
    dartsIndex = index;

    aimedAt = null;
    if (isReady && aim && dartsView > 0.9) {
      if (aim.held !== null) aim.held += seconds;
      const isTouch = aim.event.pointerType !== 'mouse';
      const wanted = darts.aimAt(rayOf(aim.event), isTouch);
      const off = sway(performance.now() / 1000, aim.held);
      // Fingers only aim while they're down
      if (wanted && (!isTouch || aim.held !== null)) {
        aimedAt = { x: wanted.x + off.x, y: wanted.y + off.y };
      }
    }
    const at = darts.showAim(aimedAt);
    if (at) pointing = { at, secondsLeft: 0.3 };
  }
  let dartsIndex: number | null = null;

  /** Closer to the board for our throw */
  function updateDartsView(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / DARTS_VIEW_SECONDS;
    dartsView = THREE.MathUtils.clamp(dartsView + (isOurThrow() ? change : -change), 0, 1);
    if (dartsView === 0) return;
    lookCloser(dartsView, darts.eye(camera.fov, camera.aspect), {
      yaw: DARTS_SPOT.rotationY,
      pitch: 0
    });
  }

  const billiards = createBilliards({
    ownId: callbacks.ownId,
    onshoot: callbacks.onshoot,
    hasSound: () => settings.hasArcadeSounds
  });
  const foosball = createFoosball({
    ownId: callbacks.ownId,
    onplay: callbacks.onfoosball,
    hasSound: () => settings.hasArcadeSounds
  });
  const claw = createClaw({
    isPlaying: () => callbacks.claw().isPlaying,
    triesLeft: () => callbacks.claw().triesLeft,
    ondrop: callbacks.ondropclaw,
    hasSound: () => settings.hasArcadeSounds
  });
  const bowling = createBowling({
    ownId: callbacks.ownId,
    onthrow: callbacks.onbowl,
    hasSound: () => settings.hasArcadeSounds,
    loudness: ({ x, z }) =>
      Math.max(0, 1 - Math.hypot(x - visitor.position.x, z - visitor.position.z) / 25)
  });
  arena.add(bowling.group);
  const boxing = createBoxing({
    ownId: callbacks.ownId,
    bodyOf: (id) => characters.get(id) ?? null,
    loadAvatar: ({ avatar_url }) => loadTexture(avatar_url ?? DEFAULT_AVATAR),
    onpunch: callbacks.onpunch,
    onstance: callbacks.onstance,
    isStill: () => reducedMotion.matches,
    loudness: () => {
      const { x, z } = visitor.position;
      if (!settings.hasArcadeSounds) return 0;
      return Math.max(0, 1 - Math.hypot(x - RING.x, z - RING.z) / 26);
    }
  });
  arena.add(boxing.group);
  camera.add(boxing.ownGloves);
  const isInRing = () => boxing.side() !== null;
  let wasInRing = false;

  /** Where we are in the ring, and what we do there */
  function updateBoxing(seconds: number) {
    const now = callbacks.boxing();
    boxing.show(now, callbacks.takeBoxingMoves());
    const side = boxing.side();
    if (side === null) {
      if (!wasInRing) return;
      wasInRing = false;
      // Out of it, where nobody sits
      if (floorAt(visitor.position) !== 'arena') return;
      visitor.position.set(RING.x, EYE_HEIGHT, RING.z + 5.1);
      visitor.yaw = visitor.pitch = 0;
      jump = { height: 0, speed: 0 };
      return;
    }
    if (!wasInRing) {
      getOff();
      leaveChair();
      path = [];
      pressedKeys.clear();
      pointing = null;
      visitor.yaw = cornerOf(side).yaw;
      visitor.pitch = 0;
    }
    wasInRing = true;
    const canFight = now?.phase === 'fighting';
    const stance: Stance = !canFight
      ? 'open'
      : pressedKeys.has('KeyC')
        ? 'duck'
        : pressedKeys.has('Space')
          ? 'guard'
          : 'open';
    const { x, z, yaw } = boxing.move(visitor.position, moveKeys(), stance, seconds);
    visitor.position.x = x;
    visitor.position.z = z;
    jump = { height: RING.height, speed: 0 };
    // They look around while they wait
    if (now?.phase === 'waiting' || now?.phase === 'over') return;
    const share = 1 - Math.exp(-14 * seconds);
    visitor.yaw += angleBetween(visitor.yaw, yaw) * share;
    visitor.pitch += (-0.06 - visitor.pitch) * share;
  }

  /** A punch, or one more try to get up */
  function box(isHeavy: boolean) {
    if (callbacks.boxing()?.phase === 'down') callbacks.ongetup();
    else boxing.punch(isHeavy);
  }

  const isInLaser = () => laser.own() !== null;
  // The round we took our place for, null out of the hall
  // Which round, and whether we're still in the briefing room
  let laserRound: string | null = null;
  let postersOf: typeof starboardPosts | null = null;

  /** Into the hall and out of it. In there we walk like anywhere */
  function updateLaser() {
    const now = callbacks.laserTag();
    const { shots, bots, lights } = callbacks.takeLaserShots();
    laser.show(now, shots, bots, lights);
    const own = laser.own();
    const isInHall = floorAt(visitor.position) === 'laser';
    if (!now || !own) {
      laserRound = null;
      if (!isInHall) return;
      const { x, z, yaw } = outOfLaserDoor();
      visitor.position.set(x, EYE_HEIGHT, z);
      visitor.yaw = yaw;
      visitor.pitch = 0;
      return;
    }
    if (laserRound !== null && !isInHall) {
      // They traveled, until the plugin knows
      callbacks.onleavelaser();
      return;
    }
    const isBriefing = now.phase === 'ready';
    const round = `${now.round} ${isBriefing}`;
    if (laserRound === round) return;
    laserRound = round;
    if (postersOf !== starboardPosts) {
      postersOf = starboardPosts;
      laser.hangPosters([...starboardPosts.values()], loadTexture, new Set(textures.values()));
    }
    getOff();
    leaveChair();
    path = [];
    pointing = null;
    const [x, z, yaw] = own.place;
    const at = isBriefing ? briefingPlace(own.place) : { x, z: LASER_Z + z };
    visitor.position.set(at.x, EYE_HEIGHT, at.z);
    visitor.yaw = isBriefing ? 0 : yaw;
    visitor.pitch = 0;
    jump = { height: 0, speed: 0 };
  }

  const shooting = createShooting({
    ownId: callbacks.ownId,
    bodyOf: (id) => characters.get(id) ?? null,
    onshoot: callbacks.onblast,
    hasSound: () => settings.hasArcadeSounds,
    loudness: () => {
      const { x, z } = visitor.position;
      return Math.max(0, 1 - Math.hypot(x - RANGE.x, z - RANGE.z) / 26);
    }
  });
  arena.add(shooting.group);
  setLayer(shooting.ownGun, OWN_LAYER);
  camera.add(shooting.ownGun);

  const casino = createCasino({
    ownId: callbacks.ownId,
    chip: callbacks.chip,
    onact: callbacks.oncasino,
    hasSound: () => settings.hasArcadeSounds,
    loudness: () => {
      const { x, z } = visitor.position;
      return Math.max(0, 1 - Math.hypot(x - CASINO.x, z - CASINO.z) / 20);
    }
  });
  arena.add(casino.group);

  const tables = { billiards, foosball, claw, bowling, shooting, ...casino.games };
  const tableNames = Object.keys(tables) as TableName[];
  house.group.add(billiards.group, foosball.group, claw.group);
  const stage = createStage();
  house.group.add(stage.group);
  let shownStagePlace = '';
  // Not just on it: it's on the way to everything, and in front of the marquee
  const isLookingAtDanceFloor = () =>
    insideId === null && seesDanceFloor(visitor.position, visitor.yaw, visitor.pitch);
  let isNearStage = false;
  function updateStage(seconds: number, now: number) {
    const hears = ({ x, z }: { x: number; z: number }) =>
      Math.hypot(x - MICROPHONE.x, z - MICROPHONE.z) < STAGE_HEARING_DISTANCE;
    const { x, z } = visitor.position;
    const isNear = insideId === null && Math.hypot(x - MICROPHONE.x, z - MICROPHONE.z) < 3.4;
    const place: StagePlace = {
      isNear,
      isInAudience: insideId === null && hears(visitor.position),
      isLookingAtDanceFloor: isLookingAtDanceFloor(),
      seesTrivia:
        insideId === null &&
        Math.hypot(x - DANCE_FLOOR.x, z - DANCE_FLOOR.z) < STAGE_HEARING_DISTANCE
    };
    isNearStage = isNear && !isPlaying();
    const json = JSON.stringify(place);
    if (json !== shownStagePlace) callbacks.onstage(place);
    shownStagePlace = json;
    const audience = positions().filter(hears).length - 1;
    stage.update(seconds, reducedMotion.matches ? 0 : now / 1000, callbacks.karaoke(), audience);
  }

  const instruments = createInstruments();
  house.group.add(instruments.group);
  // In our own hands: seen like the doners
  const ownHeld = new Map(
    Object.keys(HOLDS).map((index) => {
      const held = buildHeld(Number(index));
      setLayer(held, OWN_LAYER);
      return [Number(index), held] as const;
    })
  );
  camera.add(...ownHeld.values());
  let playedNoteAgo = Infinity;

  const ownInstrument = (): number | null => {
    const id = callbacks.ownId();
    const index = id === null ? -1 : (callbacks.instruments()?.indexOf(id) ?? -1);
    return index === -1 ? null : index;
  };

  /** The one in front of us, or whose seat we're on */
  function freeInstrument(): number | null {
    const players = callbacks.instruments();
    if (!players || insideId !== null || ownInstrument() !== null || ride) return null;
    const { x, z } = visitor.position;
    // Not from the arcade, through the wall
    if (x > MUSIC_ROOM.right) return null;
    const near = INSTRUMENT_SPOTS.map((spot, index) => {
      const at = INSTRUMENT_CHAIRS[index] ?? spot;
      return { index, distance: Math.hypot(at.x - x, at.z - z) };
    })
      .filter(({ index, distance }) => players[index] === null && distance < INSTRUMENT_REACH)
      .toSorted((a, b) => a.distance - b.distance)[0];
    if (!near) return null;
    const chair: Chair | undefined = INSTRUMENT_CHAIRS[near.index];
    // Someone else can sit there without playing
    const isSeatFree = !chair || ownChair?.chair === chair || freeChair(chair) === chair;
    return isSeatFree && (!ownChair || ownChair.chair === chair) ? near.index : null;
  }

  function playInstrument() {
    const instrument = freeInstrument();
    if (instrument === null) return;
    const chair = INSTRUMENT_CHAIRS[instrument];
    if (chair) takeChair(chair);
    path = [];
    pressedKeys.clear();
    callbacks.onselect({ type: 'instrument', instrument });
  }

  /** Puts ours down when we do something else */
  function updateInstruments(seconds: number) {
    const players = callbacks.instruments();
    instruments.show(players);
    const own = ownInstrument();
    const chair = INSTRUMENT_CHAIRS[own ?? -1];
    const isBusy = isPlaying() || isWatching || isWriting || isSwimming || ride || ownBed;
    if (own !== null && (isBusy || attraction || (chair && ownChair?.chair !== chair)))
      callbacks.onputdown();
    playedNoteAgo += seconds;
    const move = Math.exp(-playedNoteAgo * 12) * (reducedMotion.matches ? 0 : 1);
    for (const [index, held] of ownHeld) {
      held.visible = index === own && actView === 0;
      const isSaxophone = index === SAXOPHONE;
      // Next to its keys on the page
      const halfWidth = 0.8 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      held.position.set(Math.min(0.55, halfWidth * 0.6), isSaxophone ? -0.3 : -0.27, -0.8);
      held.rotation.set(isSaxophone ? 0.3 : 0.5, isSaxophone ? 0.5 : 0, isSaxophone ? 0 : -0.45);
      held.position.y -= 0.012 * move;
    }
  }

  // The place in a bed we're in. We're next to it, for when we get up
  let ownBed: (BedPlace & { rest: Rest }) | null = null;
  // Where our eyes are in it, also while we get up. From 0 to 1, how close they are to it
  let pillow = new THREE.Vector3();
  let bedView = 0;
  let ownBlanket: THREE.Group | null = null;
  let bedrooms: Bedrooms = {};
  let touchedAgo = Infinity;
  let shove = { x: 0, z: 0, age: Infinity, isHit: false };
  let inReach: { slap: number | null; tuck: number | null; bed: boolean } = {
    slap: null,
    tuck: null,
    bed: false
  };
  let shownReach = '';

  function lieDown() {
    const bedroom = bedrooms[bedroomNumber ?? -1];
    if (bedroomNumber === null || !bedroom || ownBed) return;
    const others = callbacks.others().filter(({ pose }) => pose.rest != null);
    const { x, z } = visitor.position;
    const [place] = bedPlaces(bedroomNumber, bedroom)
      .filter((place) =>
        others.every(({ pose }) => Math.hypot(pose.x - place.x, pose.z - place.z) > 0.3)
      )
      .toSorted((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    if (!place) return;
    getOff();
    path = [];
    pressedKeys.clear();
    pointing = null;
    ownBed = { ...place, rest: 'lying' };
    // From the feet to the head
    const [sin, cos] = [Math.sin(place.yaw), Math.cos(place.yaw)];
    pillow = new THREE.Vector3(place.x + 1.5 * sin, place.y + 0.4, place.z + 1.5 * cos);
    visitor.yaw = place.yaw;
    visitor.pitch = 0.15;
  }

  // Where we go back to, null when we stand
  // `height` is how high our feet were there
  let ownChair: { chair: Chair; from: THREE.Vector3; height: number } | null = null;

  // The ones of the bedrooms too
  const HOUSE_CHAIRS = [...CHAIRS, ...TRAIN_SEATS];
  let chairs = HOUSE_CHAIRS;
  // ponytail: people of Discord may get the seat of who sits without watching, the plugin only
  // knows who watches
  const freeChair = (at: { x: number; z: number } = visitor.position) => {
    if (insideId !== null) return undefined;
    const loungers = callbacks.loungers().flatMap(({ seat }) => loungeSeat(seat) ?? []);
    // The ones of the train only from inside
    const inTrain = isInside(visitor.position);
    return chairNear(
      at,
      [...positions().slice(1), ...loungers],
      chairs.filter((chair) => isInTrain(chair) === inTrain)
    );
  };

  function takeChair(chair = freeChair()) {
    if (!chair || ownChair || attraction) return;
    getOff();
    path = [];
    pressedKeys.clear();
    ownChair = { chair, from: visitor.position.clone(), height: jump.height };
    jump = { height: 0, speed: 0 };
    visitor.position.set(chair.x, EYE_HEIGHT, chair.z);
    visitor.yaw = chair.yaw;
    visitor.pitch = 0;
  }

  function leaveChair() {
    if (!ownChair) return;
    const { chair, from, height } = ownChair;
    // Unless something else moved us
    if (Math.hypot(visitor.position.x - chair.x, visitor.position.z - chair.z) < 0.01) {
      visitor.position.copy(from);
      jump = { ...jump, height };
    }
    ownChair = null;
  }

  /** What was clicked, when that's a chair next to us */
  function chairAtHit({ x, z }: THREE.Vector3) {
    const chair = freeChair({ x, z });
    const isClicked = chair && Math.hypot(chair.x - x, chair.z - z) < 0.6;
    const { position } = visitor;
    const isClose = chair && Math.hypot(chair.x - position.x, chair.z - position.z) < 2.5;
    return isClicked && isClose ? chair : undefined;
  }

  /** Before we walk. Whatever moves us, or puts us in front of something else, gets us up */
  function updateChair() {
    if (!ownChair) return;
    const { x, z } = ownChair.chair;
    const isMoved = Math.hypot(visitor.position.x - x, visitor.position.z - z) > 0.01;
    const isLeaving =
      moveKeys().some((key) => key !== 0) || path.length > 0 || sinceJumpKey < EARLY;
    if (isMoved || isLeaving || ride || isWatching || isPlaying()) leaveChair();
  }

  /** Leaves the conversation */
  function vanish() {
    puffs.puff(visitor.position, callbacks.ownMember()?.username ?? '');
    ownVanishing = VANISH_SECONDS;
  }

  function updateVanished(seconds: number) {
    ownVanishing -= seconds;
    for (const [id, left] of vanished) {
      if (left > seconds) vanished.set(id, left - seconds);
      else {
        vanished.delete(id);
        const group = characters.get(id)?.group;
        if (group) puffs.puff(group.position, null);
      }
    }
    puffs.update(seconds);
  }

  function getUp() {
    if (ownBed && bedroomNumber !== null) callbacks.onleavebed(bedroomNumber);
    ownBed = null;
    if (!ownBlanket) return;
    scene.remove(ownBlanket);
    disposeGroup(ownBlanket, new Set());
    ownBlanket = null;
  }

  const isNearButler = (reach = TALK_DISTANCE) => {
    const { x, z } = butler.group.position;
    return Math.hypot(x - visitor.position.x, z - visitor.position.z) < reach;
  };

  function petIt() {
    if (nearPet !== null) callbacks.onpet(nearPet);
  }

  function touch(kind: Touch['touch']) {
    const target = kind === 'tuck_in' ? inReach.tuck : inReach.slap;
    if (target === null || touchedAgo < TOUCH_SECONDS) return;
    touchedAgo = 0;
    const at = characters.get(target)?.group.position;
    if (TOUCHES[kind].isUpClose && at && !ride && !ownChair) {
      const way = at.clone().sub(visitor.position).setY(0);
      way.setLength(Math.max(way.length() - UP_CLOSE, 0) / SHOVE_DISTANCE);
      shove = { x: way.x, z: way.z, age: 0, isHit: false };
    }
    callbacks.ontouch(target, kind);
  }

  /** Someone did something to someone, maybe to us */
  function showTouch({ id, target, touch }: Touch) {
    const ownId = callbacks.ownId();
    const [by, whom] = [characters.get(id), characters.get(target)];
    // Someone's newer version may have more of them
    if (!TOUCHES[touch]) return;
    if (id === ownId) {
      if (touch === 'slap') ownCharacter?.slap();
      else ownCharacter?.touch(touch, true);
    } else if (target === ownId && touch !== 'slap') ownCharacter?.touch(touch, false);
    const { emoji, reply } = TOUCHES[touch];
    if (touch === 'slap') {
      by?.slap();
      whom?.getSlapped();
    } else {
      by?.touch(touch, true);
      by?.showEmote(emoji);
      whom?.touch(touch, false);
      if (reply) whom?.showEmote(reply);
    }
    if (touch === 'slap' || touch === 'high_five') {
      const at = target === ownId ? visitor.position : whom?.group.position;
      const distance = at?.distanceTo(visitor.position) ?? Infinity;
      if (settings.hasArcadeSounds && distance < 12) playSlap(0.35 * (1 - distance / 12));
    }
    if (target !== ownId) return;
    if (touch === 'tuck_in') {
      if (!ownBed || ownBed.rest === 'tucked_in') return;
      ownBed.rest = 'tucked_in';
      ownBlanket = buildBlanket(colorsOf(callbacks.ownMember()?.user_id ?? '0').shirt);
      ownBlanket.position.set(ownBed.x, ownBed.y + 0.12, ownBed.z);
      ownBlanket.rotation.set(Math.PI / 2, ownBed.yaw, 0, 'YXZ');
      scene.add(ownBlanket);
      return;
    }
    if (touch !== 'slap') return;
    const isInBed = ownBed !== null;
    getUp();
    leaveChair();
    const away = visitor.position.clone();
    if (by) away.sub(by.group.position);
    away.setY(0).normalize();
    // Those who drive or play stay where they are
    const isHeld = isInBed || ride !== null || isWatching || isWriting || isPlaying();
    shove = { x: isHeld ? 0 : away.x, z: isHeld ? 0 : away.z, age: 0, isHit: true };
    path = [];
  }

  /** After others moved, before we do */
  function updateTouches(seconds: number) {
    touchedAgo += seconds;
    shove.age += seconds;
    callbacks.takeTouches().forEach(showTouch);
    if (shove.age < SHOVE_SECONDS) {
      const distance = SHOVE_SPEED * (1 - shove.age / SHOVE_SECONDS) * seconds;
      moveBy(shove.x * distance, shove.z * distance);
    }
    // The room was given up
    if (ownBed && !bedrooms[bedroomNumber ?? -1]) getUp();

    const isFree = !isPlaying() && !isWatching && !isWriting && !ownBed && !isOnGrid && !attraction;
    const close = isFree
      ? callbacks
          .others()
          .flatMap(({ id, member, pose }) => {
            const group = characters.get(id)?.group;
            if (!group?.visible || pose.place !== insideId) return [];
            const { x, z } = group.position;
            const [dx, dz] = [x - visitor.position.x, z - visitor.position.z];
            const distance = Math.hypot(dx, dz);
            const turn = Math.abs(angleBetween(visitor.yaw, Math.atan2(-dx, -dz)));
            // In front of us, or everywhere when they're in our face
            const isSeen = turn < 1.2 || distance < 0.5;
            return distance < TOUCH_DISTANCE ? [{ id, member, pose, distance, isSeen }] : [];
          })
          .toSorted((a, b) => a.distance - b.distance)
      : [];
    const slapped = close.find(({ isSeen }) => isSeen);
    const tucked = close.find(({ pose }) => pose.rest === 'lying');
    const bed =
      isFree &&
      bedroomNumber !== null &&
      bedrooms[bedroomNumber] !== undefined &&
      isNearBed(bedroomNumber, visitor.position);
    inReach = { slap: slapped?.id ?? null, tuck: tucked?.id ?? null, bed };
    nearPet =
      isFree && callbacks.pets() && floorAt(visitor.position) === 'house'
        ? pets.near(visitor.position)
        : null;
    const reach: Reach = {
      slap: slapped?.member.username ?? null,
      tuck: tucked?.member.username ?? null,
      bed,
      isLying: ownBed !== null,
      butler: isFree && isNearButler(),
      pet: nearPet === null ? null : PETS[nearPet].name,
      pump:
        isFree && isAtBar(visitor.position) && heldSnack(settings.accessories) === null
          ? DRINKS[pumpAt(visitor.position)].name
          : null,
      // Also on the couch: that's what popcorn is for
      snack: isFree || isWatching ? snackName() : null,
      chair: isFree && !ownChair && freeChair() !== undefined,
      isSitting: ownChair !== null,
      attraction: isFree ? closeAttraction() : null,
      thing: isFree ? secrets.reach(visitor.position) : null,
      tv: isFree && closeTv() !== -1,
      jukebox: isFree && isAtJukebox(),
      cookbook: isFree && isAtCookbook(),
      chore: isFree ? closeChore() : null,
      choreBoard: isFree && isNearChoreBoard(),
      washer: isFree && isAtWasher,
      easel: isFree && isAtEasel(),
      ideas: isFree && insideId === null && isAtIdeas(visitor.position),
      resolutions: isFree && isAtResolutionBoard(),
      events: isFree && isAtEventBoard(),
      marquee: isFree && insideId === null && isAtMarquee(visitor.position),
      slop: isFree ? lookedAtSlop() : null,
      wheel: isFree && isNearWheel(),
      slopPrompt: isFree && isNearPrompt(),
      guestbook: isFree && isAtOwnedGuestbook(),
      doorbell: isFree ? doorToRing() : null,
      remote: isFree && insideId === null && isNearRemote(visitor.position.x, visitor.position.z),
      mood: isFree && insideId === null && isNearLavaLamp(visitor.position.x, visitor.position.z),
      train: isFree ? trainInReach() : null,
      stream: stream.isHeard(),
      cable: !isWatching && cableLoudness > 0 ? cableName : null,
      ring: isFree && isNearRing(visitor.position),
      laserDoor: isFree && isAtLaserDoor(visitor.position),
      mirror: isFree && isAtMirror(),
      binoculars: isFree && canUseBinoculars(),
      zoom: scope === null ? null : ZOOMS[scope].name,
      instrument: isFree ? freeInstrument() : null,
      tripod: isFree ? nearTripod() : null,
      popcorn: isFree && canTakePopcorn(),
      pizza: isFree && isNearPizza() && heldSnack(settings.accessories) === null,
      counter: isFree ? closeCounter() : null,
      energy: Math.ceil(energy),
      use: isFree ? useAction() : null
    };
    const json = JSON.stringify(reach);
    if (json !== shownReach) callbacks.onreach(reach);
    shownReach = json;
  }

  const closeCounter = () => (insideId === null ? counterAt(visitor.position) : null);
  const isAtMirror = () =>
    insideId === null && closestMirror(mirrors, visitor.position, TRY_ON_DISTANCE) !== undefined;
  const closeAttraction = () =>
    insideId === null && !isSwimming ? attractionNear(visitor.position) : null;
  const nearTripod = () => (insideId === null ? closestTripod(visitor.position) : null);
  const isAtOwnedGuestbook = () =>
    bedroomNumber !== null &&
    bedrooms[bedroomNumber]?.guestbook !== undefined &&
    isAtGuestbook(bedroomNumber, visitor.position);
  /** Not ours */
  const doorToRing = () => {
    const number = bedroomNumber === null ? ringableDoor(visitor.position, bedrooms) : null;
    const host = bedrooms[number ?? -1]?.member.user_id;
    return host === callbacks.ownMember()?.user_id ? null : number;
  };
  const isAtEasel = () =>
    insideId === null &&
    callbacks.paintings() !== null &&
    isNearEasel(visitor.position.x, visitor.position.z);
  const isNearChoreBoard = () =>
    insideId === null && callbacks.chores() !== null && isAtChoreBoard(visitor.position);
  const closeChore = () => {
    // One at a time
    const isBusy = isSwimming || callbacks.errand() !== null;
    const chores = insideId === null && !isBusy ? callbacks.chores() : null;
    const isBedFree = (number: number) =>
      callbacks.others().every(({ pose }) => pose.rest == null || !isNearBed(number, pose));
    return (
      chores &&
      choreAt(
        chores,
        callbacks.ownId(),
        visitor.position,
        bedroomNumber,
        bedroomNumber !== null && isBedFree(bedroomNumber),
        pets.dogAt()
      )
    );
  };
  /** Who a doner can be for: the others, then who lives here, without an id */
  const customers = (): Customer[] =>
    [
      ...positions().flatMap(({ id, x, z, username }) =>
        id === null ? [] : [{ id, x, z, name: username }]
      ),
      ...[
        { name: 'Sir Globington', group: butler.group },
        { name: 'Sal', group: pizzeria.sal }
      ].map(({ name, group }) => ({ id: null, x: group.position.x, z: group.position.z, name }))
    ].filter((person) => floorAt(person) === 'house');
  /** For what's carried, or the net. Ours are below what we see */
  const handsOf = (id: number): THREE.Vector3 | null => {
    if (id === callbacks.ownId()) {
      return new THREE.Vector3(0.3, -0.42, -0.95).applyEuler(camera.rotation).add(camera.position);
    }
    const body = characters.get(id)?.group;
    return body ? body.localToWorld(new THREE.Vector3(0.2, 1, -0.4)) : null;
  };
  let shownErrand = '';
  let isAtWasher = false;
  function updateErrand() {
    const errand = callbacks.errand();
    let goals: Place[] = [];
    let sheets: Sheets | null = null;
    isAtWasher = false;
    if (errand) {
      const now = errand.update(performance.now(), {
        own: visitor.position,
        dog: pets.dogAt(),
        people: customers(),
        lostItem: callbacks.chores()?.lost?.item ?? null
      });
      ({ goals, sheets, isAtWasher } = now);
      const key = JSON.stringify([now.text, now.secondsLeft, now.result, isAtWasher]);
      if (key !== shownErrand) callbacks.onerrand(now);
      shownErrand = key;
    } else shownErrand = '';
    choreThings.show(callbacks.chores(), goals, handsOf, performance.now() / 1000, {
      id: callbacks.ownId(),
      sheets
    });
  }
  const isAtResolutionBoard = () =>
    insideId === null && callbacks.resolutions() !== undefined && isAtResolutions(visitor.position);
  const isAtEventBoard = () =>
    insideId === null && callbacks.events() !== null && isAtEvents(visitor.position);
  const isAtCookbook = () =>
    Math.hypot(visitor.position.x - COOKBOOK.x, visitor.position.z - COOKBOOK.z) < 1.25;
  const isAtJukebox = () =>
    insideId === null && isNearJukebox(visitor.position.x, visitor.position.z);

  /** What E does here, first come first served. Food and drinks are on R, so they're left out */
  function useAction(): Use {
    if (heldItem('shell')) return 'shell';
    if (freeInstrument() !== null) return 'instrument';
    if (ownChair) return 'leaveChair';
    if (inReach.tuck !== null) return 'tuck';
    // Before lying down in it
    if (closeChore()) return 'chore';
    if (isAtWasher) return 'washer';
    if (inReach.bed) return 'bed';
    // Before the couches: some are right behind them
    if (secrets.reach(visitor.position) !== null) return 'thing';
    if (canUseBinoculars()) return 'binoculars';
    // It's seen from the couches
    if (lookedAtSlop()) return 'slop';
    if (isNearWheel()) return 'wheel';
    if (isNearPrompt()) return 'slopPrompt';
    if (closeTv() !== -1) return 'couch';
    if (isAtOwnedGuestbook()) return 'guestbook';
    if (doorToRing() !== null) return 'doorbell';
    // To claim it, or to decorate ours
    const host = bedrooms[bedroomNumber ?? -1]?.member.user_id;
    if (bedroomNumber !== null && (!host || host === callbacks.ownMember()?.user_id)) {
      return 'bedroom';
    }
    if (nearCabinet !== null) return 'arcade';
    if (nearTable !== null) return 'table';
    if (isAtEasel()) return 'easel';
    if (isAtBoard) return 'whiteboard';
    if (isAtJukebox()) return 'jukebox';
    if (isAtCookbook()) return 'cookbook';
    if (isNearChoreBoard()) return 'choreBoard';
    if (insideId === null && isAtIdeas(visitor.position)) return 'ideas';
    if (isAtResolutionBoard()) return 'resolutions';
    if (isAtEventBoard()) return 'events';
    if (closeCounter() !== null) return 'counter';
    if (isAtMirror()) return 'mirror';
    if (nearTripod() !== null) return 'tripod';
    if (isNearRing(visitor.position) && callbacks.boxing()) return 'boxing';
    if (isAtLaserDoor(visitor.position) && callbacks.laserTag()) return 'laserTag';
    if (wasNearDarts) return 'darts';
    if (isNearStage) return 'stage';
    if (wasNearStart) return 'race';
    if (isLookingAtDanceFloor()) return 'trivia';
    if (closeAttraction()) return 'attraction';
    if (trainInReach() === 'callable') return 'train';
    if (freeChair()) return 'takeChair';
    if (nearPet !== null) return 'pet';
    if (isNearButler()) return 'butler';
    // It's reached from far away: what's closer comes first
    if (insideId === null && callbacks.movieNights() && isAtMarquee(visitor.position)) {
      return 'marquee';
    }
    return 'door';
  }

  const askButler = () => butler.ask(callbacks.takeSecretHint);

  function doUse(use: Use) {
    if (attraction) return;
    if (use === 'shell') throwItem('shell');
    else if (use === 'leaveChair') leaveChair();
    else if (use === 'tuck') touch('tuck_in');
    else if (use === 'thing') secrets.act();
    else if (use === 'binoculars') useBinoculars();
    else if (use === 'bed') lieDown();
    else if (use === 'bedroom') callbacks.onselect({ type: 'bedroom' });
    else if (use === 'couch') sitDown(closeTv());
    else if (use === 'arcade' && nearCabinet !== null) playArcade(nearCabinet);
    else if (use === 'table' && nearTable !== null)
      callbacks.onselect({ type: 'table', table: nearTable });
    else if (use === 'whiteboard') callbacks.onselect({ type: 'whiteboard' });
    else if (use === 'easel') callbacks.onselect({ type: 'easel' });
    else if (use === 'mirror') callbacks.onselect({ type: 'mirror' });
    else if (use === 'counter') {
      const counter = closeCounter();
      if (counter) callbacks.onselect({ type: 'counter', counter });
    } else if (use === 'tripod') callbacks.onselect({ type: 'tripod', tripod: nearTripod() ?? 0 });
    else if (use === 'boxing') callbacks.onselect({ type: 'boxing' });
    else if (use === 'laserTag') callbacks.onselect({ type: 'laserTag' });
    else if (use === 'guestbook') callbacks.onselect({ type: 'guestbook' });
    else if (use === 'doorbell')
      callbacks.onselect({ type: 'doorbell', number: doorToRing() ?? 0 });
    else if (use === 'chore') {
      const chore = closeChore();
      if (chore) callbacks.onchore(chore);
    } else if (use === 'washer') callbacks.onselect({ type: 'washer' });
    else if (use === 'choreBoard') callbacks.onselect({ type: 'chores' });
    else if (use === 'cookbook') callbacks.onselect({ type: 'cookbook' });
    else if (use === 'ideas') callbacks.onselect({ type: 'ideas' });
    else if (use === 'resolutions') callbacks.onselect({ type: 'resolutions' });
    else if (use === 'events') callbacks.onselect({ type: 'events' });
    else if (use === 'marquee') callbacks.onselect({ type: 'marquee' });
    else if (use === 'slop') callbacks.onselect({ type: 'slop' });
    else if (use === 'wheel') callbacks.onselect({ type: 'wheel' });
    else if (use === 'slopPrompt') callbacks.onselect({ type: 'slopPrompt' });
    else if (use === 'jukebox') callbacks.onselect({ type: 'jukebox' });
    else if (use === 'darts') callbacks.onselect({ type: 'darts' });
    else if (use === 'stage') callbacks.onselect({ type: 'stage' });
    else if (use === 'instrument') playInstrument();
    else if (use === 'race') callbacks.onselect({ type: 'race' });
    else if (use === 'trivia') callbacks.onselect({ type: 'trivia' });
    else if (use === 'attraction') climb();
    else if (use === 'train') callTrain();
    else if (use === 'takeChair') takeChair();
    else if (use === 'pet') petIt();
    else if (use === 'butler') askButler();
    else if (use === 'door') toggleClosestDoor();
  }

  /** On the pillow, and what a slap does to our head */
  function updateBedView(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / BED_VIEW_SECONDS;
    bedView = THREE.MathUtils.clamp(bedView + (ownBed ? change : -change), 0, 1);
    if (bedView > 0) camera.position.lerp(pillow, THREE.MathUtils.smoothstep(bedView, 0, 1));
    if (shove.isHit && shove.age < 1 && !reducedMotion.matches && actView === 0) {
      const hit = Math.exp(-shove.age * 5);
      camera.rotation.set(visitor.pitch, visitor.yaw + 0.5 * hit, 0.3 * hit);
    }
    if (!reducedMotion.matches) camera.rotation.y += spin();
  }

  const raceTrack = createRaceTrack();
  raceTrack.group.position.set(CIRCUIT.x, 0, CIRCUIT.z);
  arena.add(raceTrack.group);
  const parkour = createParkourCourse();
  raceTrack.group.add(parkour.group);
  let leader: { id: number; name: string; height: number } | null = null;
  function showClimbers() {
    const others = callbacks.others().flatMap(({ id, member, pose }) => {
      if (pose.place !== null) return [];
      return [{ id, name: member.username, x: pose.x, z: pose.z, height: pose.y }];
    });
    const name = callbacks.ownMember()?.username ?? 'You';
    const us = { id: -1, name, ...visitor.position, height: jump.height };
    const everyone = isOnParkour ? [us, ...others] : others;
    const climbers = everyone.filter(
      (at) => floorAt(at) === 'arena' && isClimbing({ ...toCircuit(at), height: at.height })
    );
    parkour.showTimes(callbacks.climbs(), climbers);
    // Not us: we can't see it from there
    leader = leaderOf(
      climbers.filter((climber) => climber !== us),
      leader?.id ?? null
    );
  }
  function useBinoculars() {
    if (scope !== null) {
      scope = (scope + 1) % ZOOMS.length;
      return;
    }
    if (!canUseBinoculars()) return;
    scope = 0;
    // At whoever leads, or at the middle of the tower
    const at = characters.get(leader?.id ?? -1)?.group.position ?? {
      x: CIRCUIT.x + MIDDLE.x,
      y: 40,
      z: CIRCUIT.z + MIDDLE.z
    };
    const [dx, dz] = [at.x - visitor.position.x, at.z - visitor.position.z];
    visitor.yaw = Math.atan2(-dx, -dz);
    visitor.pitch = Math.atan2(at.y + 1 - EYE_HEIGHT, Math.hypot(dx, dz));
  }
  /** Whoever moves puts them down */
  function updateScope() {
    if (scope === null) return;
    const [right, forward] = moveKeys();
    const isStill = right === 0 && forward === 0 && jump.height === 0;
    if (!isStill || isWatching || isPlaying() || !canUseBinoculars()) scope = null;
  }

  const leaderLens = new THREE.PerspectiveCamera(65, 16 / 9, HIGH_NEAR, 300);
  leaderLens.rotation.order = 'YXZ';
  let leaderPicture: THREE.WebGLRenderTarget | null = null;
  let leaderDrawnAt = 0;
  const LEADER_BOX = new THREE.Box3(
    new THREE.Vector3(
      CIRCUIT.x + LEADER_SCREEN.left,
      LEADER_SCREEN.bottom,
      CIRCUIT.z + LEADER_SCREEN.z - 0.1
    ),
    new THREE.Vector3(
      CIRCUIT.x + LEADER_SCREEN.right,
      LEADER_SCREEN.top,
      CIRCUIT.z + LEADER_SCREEN.z
    )
  );
  /** What the highest climber sees, for who can see the screen */
  function updateLeaderCam(now: number) {
    const character = characters.get(leader?.id ?? -1);
    if (!leader || !character) return parkour.leaderScreen.show(null);
    const isBefore = camera.position.z < LEADER_BOX.min.z;
    const isClose = LEADER_BOX.distanceToPoint(camera.position) < (scope === null ? 45 : 90);
    if (floorAt(visitor.position) !== 'arena' || !isBefore || !isClose || !sees(LEADER_BOX)) return;
    if (now - leaderDrawnAt < SCREEN_MS) return;
    leaderDrawnAt = now;
    if (!leaderPicture) {
      leaderPicture = new THREE.WebGLRenderTarget(SCREEN_PIXELS.width, SCREEN_PIXELS.height);
      usePageColors(leaderPicture);
    }
    // Their head turns a few times a second only
    const pitch = THREE.MathUtils.lerp(leaderLens.rotation.x, character.pose.pitch, 0.4);
    drawSeenBy(character, leaderLens, leaderPicture, parkour.leaderScreen.parts);
    leaderLens.rotation.x = pitch;
    parkour.leaderScreen.show({ ...leader, seen: leaderPicture.texture });
  }

  let wasNearStart = false;
  // Ours, from the green light to the end
  let ownDrive: ReturnType<typeof createDrive> | null = null;
  // Same on a kart without a race, from the line on. Its laps don't count
  let practice: ReturnType<typeof createDrive> | null = null;
  let wasAtLine = false;
  let lapTime: LapTime | null = null;
  let lapShownUntil = 0;
  let paces: { of: Lap; pace: (meters: number) => number }[] = [];
  let isOnGrid = false;
  let countedDown = 0;

  /** Before we walk or drive */
  function updateRace(now: number) {
    const { race, bestLaps, ownLap } = callbacks.race();
    raceTrack.show(race, bestLaps);
    const at = toCircuit(visitor.position);
    const isNear = floorAt(visitor.position) === 'arena' && isNearStart(at) && !isPlaying();
    if (isNear !== wasNearStart) callbacks.onnearstart(isNear);
    wasNearStart = isNear;

    const ownId = callbacks.ownId();
    const index = race?.racers.findIndex(({ id }) => id === ownId) ?? -1;
    const wasRacing = isOnGrid || ownDrive !== null;
    const isIn = race !== null && race.phase !== 'over' && race.racers[index]?.total_ms === null;
    if (!isIn) {
      isOnGrid = false;
      ownDrive = null;
    } else if (wasRacing && !ride) {
      // Off it, whatever they do instead
      callbacks.onleaverace();
      isOnGrid = false;
      ownDrive = null;
      hasLeftRace = true;
    } else if (race.phase === 'ready' && !hasLeftRace) {
      if (!isOnGrid) {
        getOff();
        getOn(race.vehicle);
        visitor.yaw = -Math.PI / 2;
        visitor.pitch = 0;
      }
      isOnGrid = true;
      path = [];
      const spot = gridSpot(index);
      visitor.position.x = CIRCUIT.x + spot.x;
      visitor.position.z = CIRCUIT.z + spot.z;
      if (ride) {
        ride.heading = -Math.PI / 2;
        ride.speed = 0;
      }
      const left = Math.ceil((race.until - now) / 1000);
      if (left !== countedDown && left <= 3 && left > 0) playRaceSound([440, 440, 0.15]);
      countedDown = left;
    } else if (isOnGrid) {
      isOnGrid = false;
      ownDrive = createDrive(race.startedAt);
      playRaceSound([880, 880, 0.5]);
    }
    if (!isIn) hasLeftRace = false;

    updateWrongWay(at, now);
    updateItems(race, at, now);
    const event = ownDrive?.update(at, now) ?? null;
    if (event) {
      playRaceSound(event.lap ? [660, 1320, 0.3] : [990, 990, 0.05]);
      callbacks.onracegate(event);
    }
    const lap = event?.lap ?? updatePractice(at, now);
    const drive = ownDrive ?? practice;
    const best = bestLaps[KART];
    const fastest = best?.best[0]
      ? { ms: best.best[0].ms, path: best.ghost, member: best.best[0].member }
      : null;
    showLapTime(drive, lap, { ownLap, fastest }, now);
    raceTrack.update(
      drive && fastest
        ? { path: fastest.path, share: (now - drive.lapStartedAt) / fastest.ms }
        : null
    );
  }

  let wrongWaySince: number | null = null;
  function updateWrongWay(at: { x: number; z: number }, now: number) {
    const isDriving = ride?.index === KART && floorAt(visitor.position) === 'arena';
    // Backwards out of a barrier takes less than `WRONG_WAY_MS`
    const heading = isDriving ? ride!.heading + (ride!.speed < -1 ? Math.PI : 0) : 0;
    if (!isDriving || !isWrongWay(at, heading)) wrongWaySince = null;
    else wrongWaySince ??= now;
  }

  /** The lap we just finished, if any */
  function updatePractice(at: { x: number; z: number }, now: number): Lap | null {
    const isThere = isAtLine(at);
    const isCrossing = isThere && !wasAtLine;
    wasAtLine = isThere;
    const isDriving = ride?.index === KART && floorAt(visitor.position) === 'arena';
    if (ownDrive || isOnGrid || !isDriving || !isOnTrack(at)) {
      practice = null;
      return null;
    }
    const lap = practice?.update(at, now)?.lap ?? null;
    // Also when they cut the last one short
    if (isCrossing && !lap) practice = createDrive(now);
    if (lap) playRaceSound([660, 1320, 0.3]);
    return lap;
  }

  /** `lap` is the one that just ended: its time stays for a while */
  function showLapTime(
    drive: ReturnType<typeof createDrive> | null,
    lap: Lap | null,
    { ownLap, fastest }: { ownLap: Lap | null; fastest: (Lap & { member: DiscordMember }) | null },
    now: number
  ) {
    if (ride?.index !== KART) lapShownUntil = 0;
    if (!lap && now < lapShownUntil) return;
    if (!lap && !drive) {
      lapTime = null;
      return;
    }
    const ms = lap?.ms ?? now - drive!.lapStartedAt;
    const diffTo = (other: Lap) => ms - (lap ? other.ms : paceOf(other)(drive!.meters));
    const isOurs = fastest !== null && fastest.member.user_id === callbacks.ownMember()?.user_id;
    lapTime = {
      ms,
      isDone: lap !== null,
      isPractice: practice !== null,
      toOwn: ownLap && !isOurs ? diffTo(ownLap) : null,
      toFastest: fastest && {
        diff: diffTo(fastest),
        username: fastest.member.username,
        isOurs
      }
    };
    if (lap) lapShownUntil = now + LAP_SHOWN_MS;
  }

  /** Of our best lap and of the fastest: found once, not with every frame */
  function paceOf(lap: Lap) {
    const known = paces.find(({ of }) => of.path === lap.path);
    if (known) return known.pace;
    const pace = createPace(lap);
    paces = [...paces.slice(-1), { of: lap, pace }];
    return pace;
  }
  let hasLeftRace = false;

  // By the clock of the page
  let spunAt = -Infinity;
  let wasThere = { x: 0, z: 0, now: 0 };
  let hadShell = false;
  let warnedAt = -Infinity;
  let isWarned = false;
  // What we hit, until the plugin has removed it
  const goneItems = new Set<number>();

  /** How far we're turned by a hit: once around */
  function spin() {
    const age = (performance.now() - spunAt) / 1000;
    return age < SPIN_SECONDS ? 2 * Math.PI * THREE.MathUtils.smoothstep(age, 0, SPIN_SECONDS) : 0;
  }

  const ownRacer = () => callbacks.race().race?.racers.find(({ id }) => id === callbacks.ownId());
  const heldItem = (kind: ItemKind) => ownDrive !== null && ownRacer()?.[kind] === true;

  function throwItem(kind: ItemKind) {
    if (!ride || !heldItem(kind) || spin() > 0) return;
    callbacks.onthrowitem(throwFrom(kind, toCircuit(visitor.position), ride.heading));
    playRaceSound(kind === 'shell' ? [250, 1100, 0.2] : [500, 250, 0.15]);
  }

  function updateItems(race: RaceNow | null, at: { x: number; z: number }, now: number) {
    if (race?.phase !== 'racing') goneItems.clear();
    const items = (race?.items ?? []).filter(({ id }) => !goneItems.has(id));
    raceTrack.showItems(items, race?.items !== undefined && race.phase !== 'over', now);

    const ownId = callbacks.ownId();
    for (const shell of items) {
      if (shell.kind !== 'shell' || shell.by !== ownId) continue;
      const banana = bananaInTheWay(items, shell, wasThere.now, now);
      if (!banana) continue;
      goneItems.add(shell.id).add(banana.id);
      callbacks.onstopshell(shell.id, banana.id);
    }

    const isSafe = now - spunAt < SAFE_MS;
    const way = { from: wasThere, to: at };
    const hit = ownDrive && !isSafe ? itemThatHits(items, ownId, way, now) : undefined;
    wasThere = { ...at, now };
    if (hit) {
      goneItems.add(hit.id);
      spunAt = now;
      boostLeft = 0;
      if (ride) ride.speed *= SPIN_SLOWDOWN;
      playRaceSound([600, 80, 0.5]);
      callbacks.onhititem(hit.id);
    }

    const isBehind = ownDrive !== null && !isSafe && isShellBehind(items, ownId, at, now);
    if (isBehind !== isWarned) callbacks.onshellbehind(isBehind);
    isWarned = isBehind;
    if (isBehind && now - warnedAt > 200) {
      warnedAt = now;
      playRaceSound([1500, 1500, 0.06]);
    }

    const hasShell = heldItem('shell');
    if (hasShell && !hadShell) playRaceSound([700, 1400, 0.2]);
    hadShell = hasShell;
  }

  const playRaceSound = (sound: [number, number, number]) => {
    if (settings.hasArcadeSounds) beep(sound, 0.03);
  };

  // Since when we fall through the dance floor, in seconds
  let fallAge: number | null = null;
  let wasRevealed = false;
  /** After `updateHeight`: nobody lands in the middle of it */
  function updateTrivia(seconds: number) {
    const trivia = callbacks.trivia();
    house.showTrivia(trivia);
    const isRevealed = trivia?.phase === 'revealing';
    if (isRevealed && !wasRevealed && hasFallen(trivia, callbacks.ownId())) {
      getOff();
      path = [];
      fallAge = 0;
    }
    wasRevealed = isRevealed;
    if (fallAge === null) return;
    fallAge += seconds;
    const isGone = laneAt(visitor.position.x, visitor.position.z) === null;
    if (fallAge < FALL_SECONDS && !isGone) {
      // Our eyes stay above the floor
      jump = { height: reducedMotion.matches ? 0 : -Math.min(4.9 * fallAge ** 2, 1.3), speed: 0 };
      return;
    }
    fallAge = null;
    jump = { height: 0, speed: 0 };
    // Back next to it, unless they traveled
    if (!isGone) visitor.position.z = DANCE_FLOOR.z + 3;
  }

  /** The one we play at */
  const playedTable = () => tableNames.find((name) => tables[name].spot() !== null) ?? null;
  let wasAtTable: TableName | null = null;
  let nearTable: TableName | null = null;
  // Also while we step back from it, with how close our eyes are to it, from 0 to 1
  let viewedTable: TableName = 'billiards';
  let tableView = 0;

  function updateTables(seconds: number) {
    const { game, shot } = callbacks.billiards();
    billiards.show(game, shot);
    const { game: foosballGame, moment } = callbacks.foosball();
    foosball.show(foosballGame);
    if (moment) foosball.move(moment);
    claw.show(callbacks.claw().drop);
    const { games, throws } = callbacks.bowling();
    bowling.show(games, throws);
    shooting.show(callbacks.shooting(), callbacks.takeShots());
    casino.show(callbacks.casino());
    casino.update(seconds);

    const { position } = visitor;
    const played = playedTable();
    const isFree = insideId === null && !isPlaying();
    const near =
      (isFree && tableNames.find((name) => tables[name].isNear(position.x, position.z))) || null;
    if (near !== nearTable) callbacks.onneartable(near);
    nearTable = near;

    if (played) {
      const spot = tables[played].spot()!;
      if (played !== wasAtTable) {
        getOff();
        path = [];
        pressedKeys.clear();
        visitor.yaw = spot.yaw;
        visitor.pitch = 0;
      }
      viewedTable = played;
      const share = 1 - Math.exp(-5 * seconds);
      position.x += (spot.x - position.x) * share;
      position.z += (spot.z - position.z) * share;
    }
    wasAtTable = played;
    for (const name of tableNames) {
      const at = tables[name].update(seconds, name === played ? moveKeys() : [0, 0]);
      if (at) pointing = { at, secondsLeft: 0.3 };
    }
  }

  /** Over it for as long as we play */
  function updateTableView(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / DARTS_VIEW_SECONDS;
    tableView = THREE.MathUtils.clamp(tableView + (playedTable() ? change : -change), 0, 1);
    if (tableView === 0) return;
    const { eye, near, ...angles } = tables[viewedTable].view(camera.fov, camera.aspect);
    lookCloser(tableView, eye, angles);
    if (tableView === 1) camera.near = near;
    camera.updateProjectionMatrix();
  }

  function aimAtTable(table: TableName, event: PointerEvent) {
    const at = tables[table].toTable(rayOf(event));
    if (at) tables[table].pointAt(at.x, at.z);
  }

  function updatePointing(seconds: number) {
    if (pointing) {
      pointing.secondsLeft -= seconds;
      if (pointing.secondsLeft <= 0 || isWriting) pointing = null;
    }
    if (pointing && !ownPointer) {
      ownPointer = buildPointer(colorsOf(callbacks.ownMember()?.user_id ?? '0').shirt);
      scene.add(ownPointer.group);
    }
    // We see the marker on the board instead
    ownPointer?.show(
      aimedAt || playedTable() || callbacks.pen() ? null : (pointing?.at ?? null),
      null,
      camera.position
    );
  }

  // The last move of the mouse, until we know what's under it
  let hover: PointerEvent | null = null;
  let hoveredAt = 0;
  const aimedFrom = new THREE.Matrix4();
  function updateCursor(now: number) {
    if (look.isLocked()) {
      // Half as often: walking around changes it all the time
      if (now - hoveredAt < 2 * HOVER_MS || aimedFrom.equals(camera.matrixWorld)) return;
      hoveredAt = now;
      aimedFrom.copy(camera.matrixWorld);
      callbacks.onaim(pick(middle())?.target !== undefined);
      return;
    }
    if (!hover || press || isWriting || isWatching || now - hoveredAt < HOVER_MS) return;
    const pointOnIt = callbacks.ownPainting() === null ? pointOnBoard : pointOnEasel;
    const isOnBoard = callbacks.pen() !== null && pointOnIt(rayOf(hover)) !== null;
    canvas.style.cursor = isOnBoard ? 'crosshair' : pick(hover)?.target ? 'pointer' : 'grab';
    hover = null;
    hoveredAt = now;
  }

  let press: { x: number; y: number; dragged: boolean } | null = null;

  // Ours is down since the mouse looks around: the click that locks it does nothing else
  let isLookPress = false;
  let lookedAt = -Infinity;
  const look = createMouseLook(canvas, (isLocked, isLost) => {
    press = null;
    hover = null;
    isLookPress = false;
    callbacks.onlook(isLocked, isLost);
  });

  // The one that looks around in the laser tag: others are on the buttons, maybe since before
  let lookingFinger: number | null = null;
  const isOtherFinger = (event: PointerEvent) =>
    isInLaser() ? event.pointerId !== (lookingFinger ?? event.pointerId) : !event.isPrimary;

  function onPointerDown(event: PointerEvent) {
    if (isOtherFinger(event) || isWatching) return;
    lookingFinger = event.pointerId;
    const isLooking = look.isLocked();
    if (!isLooking) {
      canvas.setPointerCapture(event.pointerId);
      if (event.pointerType === 'mouse') look.request();
    }
    if (arcade.playing !== null) {
      arcade.pointAt(rayOf(event));
      if (event.button === 0) arcade.press();
      return;
    }
    const table = playedTable();
    if (table) {
      aimAtTable(table, event);
      // Fingers only aim the cue and the claw: there's a button for the rest
      const isAim = table === 'billiards' || table === 'claw' || table === 'bowling';
      const isPress = !isAim || event.pointerType === 'mouse';
      if (event.button === 0 && isPress) tables[table].press();
      return;
    }
    if (isOurThrow()) {
      if (event.button === 0) aim = { event, held: 0 };
      return;
    }
    // Fingers have buttons for it
    if (isInRing() && event.pointerType === 'mouse' && callbacks.boxing()?.phase !== 'waiting') {
      if (event.button === 0 || event.button === 2) box(event.button === 2);
      return;
    }
    if (isInLaser() && event.pointerType === 'mouse') {
      if (event.button === 0) laser.press(camera);
      return;
    }
    if (isLooking) {
      isLookPress = event.button === 0;
      return;
    }
    const pen = callbacks.pen();
    // The other button still looks around
    if (pen && event.button === 0) {
      // Where it started, also for what's left of it once the pen is down
      const painting = callbacks.ownPainting();
      const ondraw = (line: Line & { is_new: boolean }) => callbacks.ondraw(line, painting);
      penLine = createPenLine(pen, ondraw, performance.now());
      if (drawTo(event)) return;
      penLine = null;
    }
    press = { x: event.clientX, y: event.clientY, dragged: false };
    if (event.pointerType === 'mouse') return;
    const pressed = press;
    setTimeout(() => {
      // Dragging makes another one
      if (press !== pressed || isWriting) return;
      pointAt(event);
      press = { ...pressed, dragged: true };
    }, LONG_PRESS_MS);
  }

  function onPointerMove(event: PointerEvent) {
    if (isOtherFinger(event)) return;
    if (look.isLocked()) {
      turnsAlongPath = false;
      lookedAt = performance.now();
      Object.assign(
        visitor,
        turnView(visitor, event.movementX, event.movementY, settings.lookSpeed * steadiness())
      );
      return;
    }
    if (isWriting || isWatching) {
      canvas.style.cursor = 'default';
      return;
    }
    if (arcade.playing !== null) {
      arcade.pointAt(rayOf(event));
      canvas.style.cursor = 'none';
      return;
    }
    const table = playedTable();
    if (table) {
      aimAtTable(table, event);
      canvas.style.cursor = 'crosshair';
      return;
    }
    if (isOurThrow()) {
      aim = { event, held: aim?.held ?? null };
      canvas.style.cursor = 'none';
      return;
    }
    if (penLine) {
      // Browsers only tell about the last move in each frame otherwise
      const moves = event.getCoalescedEvents?.() ?? [];
      for (const move of moves.length > 0 ? moves : [event]) drawTo(move);
      return;
    }
    if (!press) {
      hover = event;
      return;
    }
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.dragged && Math.hypot(dx, dy) < CLICK_PIXELS) return;
    press = { x: event.clientX, y: event.clientY, dragged: true };
    canvas.style.cursor = 'grabbing';
    turnsAlongPath = false;
    const turn =
      LOOK_SPEED * settings.lookSpeed * steadiness() * (settings.isLookInverted ? 1 : -1);
    visitor.yaw += dx * turn;
    visitor.pitch = THREE.MathUtils.clamp(visitor.pitch + dy * turn, -MAX_PITCH, MAX_PITCH);
  }

  function onPointerUp(event: PointerEvent) {
    if (isOtherFinger(event)) return;
    lookingFinger = null;
    if (penLine) return finishLine();
    if (event.pointerType === 'mouse') laser.release();
    const table = playedTable();
    if (table) {
      if (event.pointerType === 'mouse') tables[table].release();
      press = null;
      return;
    }
    if (aim?.held != null) {
      if (aimedAt) {
        callbacks.onthrow(aimedAt.x, aimedAt.y);
        // Until the plugin answers
        thrownFor = -2;
      }
      aim.held = null;
      return;
    }
    const isClick = event.button === 0 && (isLookPress || (press && !press.dragged));
    const at = isLookPress ? middle() : event;
    press = null;
    isLookPress = false;
    canvas.style.cursor = 'grab';
    if (!isClick || isWatching || ownBed || isInLaser()) return;
    // What's in there is too far away to walk to
    if (scope !== null) return useBinoculars();
    const hit = pick(at);
    if (isWriting) {
      if (hit?.target?.type !== 'desk') callbacks.onstopwriting();
      return;
    }
    const isMouse = event.pointerType === 'mouse';
    if (isMouse) pointAt(at);
    // Players stay where they are
    if (isPlaying()) return;
    if (hit?.target?.type === 'door') clickDoor(hit.target.userId);
    else if (hit?.target?.type === 'butler') askButler();
    else if (hit?.target?.type === 'pump') orderDrink(hit.target.drink);
    else if (hit?.target?.type === 'pizza') takeSlice();
    else if (hit?.target?.type === 'popcorn') takePopcorn();
    else if (hit?.target?.type === 'instrument') {
      if (hit.target.instrument === freeInstrument()) playInstrument();
    } else if (hit?.target?.type === 'pet') {
      // Not from across the room
      if (hit.target.pet === nearPet) petIt();
    } else if (hit?.target?.type === 'counter') {
      if (hit.target.counter === closeCounter()) callbacks.onselect(hit.target);
    }
    // Writing is for who is in the room
    else if (hit?.target?.type === 'desk' && hit.roomId !== insideId) goThrough(hit.roomId!);
    else if (hit?.target?.type === 'couch' && callbacks.screens()[hit.target.tv]) {
      sitDown(hit.target.tv);
    } else if (hit?.target?.type === 'arcade') playArcade(hit.target.cabinet);
    else if (hit?.target && hit.target.type !== 'couch') callbacks.onselect(hit.target);
    else if (hit && !hit.isFloor && chairAtHit(hit.point)) takeChair(chairAtHit(hit.point));
    // Without a keyboard, it's the only way to walk
    else if (hit?.isFloor && !isMouse) walkTo(hit.point, hit.roomId);
  }

  function onPointerCancel() {
    lookingFinger = null;
    finishLine();
    press = null;
    aim = null;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  /** In seconds. Ahead of the clock when it was called */
  const trainTime = () => (Date.now() + (callbacks.trainShift() ?? 0)) / 1000;

  // ponytail: visitors walk through furniture, only walls and closed doors stop them
  function canStand(x: number, z: number): boolean {
    if (canStandOnFloors(areas, x, z)) return true;
    if (canStandInTrain({ x, z }, timetable(trainTime()))) return true;
    const point = new THREE.Vector3(x, 0, z);
    if (insideId !== null) {
      const position = fromDoor(insideId, point);
      const room = rooms.get(insideId);
      if (!position || !room) return false;
      return (
        canStandInRoom(position.x, position.z, room.depth) ||
        (isOpenEnough(insideId) && canStandInDoorway(position.x, position.z))
      );
    }
    return [...rooms].some(([userId, { depth }]) => {
      const position = isOpenEnough(userId) && fromDoor(userId, point);
      if (!position) return false;
      // Straight into the room when a frame takes long
      const isRightBehind =
        Math.abs(position.x) <= DOOR_WIDTH / 2 && canStandInRoom(position.x, position.z, depth);
      return isRightBehind || canStandInDoorway(position.x, position.z);
    });
  }

  /** How high the furniture is there, see `ground.ts` */
  function topsAt({ x, z }: { x: number; z: number }): Solid[] {
    const floor = floorAt({ x, z });
    if (floor === 'laser') return solidsAt({ x, z });
    // Only vehicles stay out of the pool
    if (!ride && isInPool({ x, z })) return [];
    // Not among the balls
    const isPlayedOn = (callbacks.billiards().game?.players.length ?? 0) > 0;
    const solid = ({ bottom }: Solid) => ({ bottom, top: Infinity });
    const game = isPlayedOn ? furnitureTops(x, z, [BILLIARDS_FURNITURE]).map(solid) : [];
    const above = floor === 'arena' ? parkourSolidsAt(toCircuit({ x, z }), Date.now() / 1000) : [];
    // People jump over the barriers of the circuit
    const isBarrier = !ride && isInCircuitHall({ x, z });
    const furniture = furnitureTops(x, z).map((solid) =>
      isBarrier && solid.top === Infinity ? { ...solid, top: BARRIER_HEIGHT } : solid
    );
    const tops = [...furniture, ...furnitureTops(x, z, bedroomThings), ...above, ...game];
    return ride ? tops.map(solid) : tops;
  }
  const highestJump = (at: { x: number; z: number }) =>
    doorwayId() ? MAX_JUMP_IN_DOORWAY : (insideId === null ? ceilingAt(at) : ROOM_HEIGHT) - TALL;
  const isBlocked = (at: { x: number; z: number }) => isInTheWay(topsAt(at), jump.height);

  /** Of the barriers of the circuit */
  function stayOnSide(from: THREE.Vector3, to: { x: number; z: number }) {
    const { x, z } = alongBarrier(toCircuit(from), toCircuit(to));
    return { x: CIRCUIT.x + x, z: CIRCUIT.z + z };
  }

  function moveBy(x: number, z: number): boolean {
    const { position } = visitor;
    const isShutIn = elevatorRide.isShut(position);
    // Slides along walls
    for (const [dx, dz] of [
      [x, z],
      [x, 0],
      [0, z]
    ]) {
      if (dx === 0 && dz === 0) continue;
      const around = goAroundFountain(position, dx, dz);
      const to = ride && isInCircuitHall(around) ? stayOnSide(position, around) : around;
      if (!canStand(to.x, to.z)) continue;
      if (isShutIn && !elevatorRide.isShut(to)) continue;
      // Whoever is in it already can get out
      if (isBlocked(to) && !isBlocked(position)) continue;
      if (isSwimming && !canSwimTo(to, jump)) continue;
      position.x = to.x;
      position.z = to.z;
      return true;
    }
    return false;
  }

  /** `wanted` is an index of `VEHICLES` */
  function getOn(wanted = settings.vehicle) {
    if (isInLaser()) return;
    const { x, z } = visitor.position;
    // Not inside: they stay at the door
    if (insideId !== null || !canStandOnFloors(areas, x, z)) return;
    if (attraction || isSwimming) return;
    // Not from a table
    if (topsAt(visitor.position).length > 0) return;
    const index = VEHICLES[wanted] ? wanted : 0;
    const vehicle = buildVehicle(
      index,
      colorsOf(callbacks.ownMember()?.user_id ?? '0').shirt,
      surroundings?.texture ?? null
    );
    ride = { index, vehicle, heading: visitor.yaw, speed: 0 };
    scene.add(vehicle.group);
    callbacks.onride(true);
  }

  function getOff() {
    if (!ride) return;
    scene.remove(ride.vehicle.group);
    disposeGroup(ride.vehicle.group, new Set());
    ride = null;
    callbacks.onride(false);
  }

  let boostLeft = 0;
  /** With the keys: `right` steers, `forward` speeds up, brakes and backs up */
  function drive(right: number, forward: number, seconds: number) {
    if (!ride) return;
    if (spin() > 0) right = forward = 0;
    const { speed: topSpeed, acceleration, turnSpeed } = VEHICLES[ride.index];
    if (isInCircuitHall(visitor.position) && isOnBoostPad(toCircuit(visitor.position))) {
      if (boostLeft <= 0) playRaceSound([300, 900, 0.25]);
      boostLeft = BOOST_SECONDS;
    }
    boostLeft -= seconds;
    const maxSpeed = topSpeed * (boostLeft > 0 ? BOOST : 1);
    // A bit even when it stands still, to get away from walls
    const grip = 0.35 + 0.65 * Math.min(Math.abs(ride.speed) / 5, 1);
    const turn = -Math.sign(right) * turnSpeed * grip * seconds * (ride.speed < -0.1 ? -1 : 1);
    ride.heading += turn;
    visitor.yaw += turn;

    const wanted = forward > 0 ? maxSpeed : forward < 0 ? -REVERSE_SPEED : 0;
    const isBraking = wanted * ride.speed < 0;
    const rate = isBraking
      ? BRAKING
      : forward === 0
        ? COASTING
        : acceleration * (boostLeft > 0 ? 2 : 1);
    const change = THREE.MathUtils.clamp(wanted - ride.speed, -rate * seconds, rate * seconds);
    ride.speed += change;
    if (Math.abs(ride.speed) < 0.01) return;

    const distance = ride.speed * seconds;
    const before = visitor.position.clone();
    moveBy(-Math.sin(ride.heading) * distance, -Math.cos(ride.heading) * distance);
    const moved = before.distanceTo(visitor.position);
    if (moved === 0) ride.speed = 0;
    // Along a wall
    else if (moved < Math.abs(distance) * 0.98) ride.speed *= Math.exp(-2 * seconds);
  }

  function updateRide(before: THREE.Vector3, seconds: number) {
    if (!ride) return;
    const { x, z } = visitor.position;
    if (!canStandOnFloors(areas, x, z)) {
      // In a doorway
      getOff();
      return;
    }
    const { group } = ride.vehicle;
    group.position.set(x, jump.height, z);
    group.rotation.y = ride.heading + spin();
    const isBackwards = ride.speed < 0;
    const moved = before.distanceTo(visitor.position);
    // Not when it traveled
    if (moved < TELEPORT_DISTANCE) ride.vehicle.roll(isBackwards ? -moved : moved, seconds);
    // Back to looking ahead
    if (moved > 0.5 * seconds && !press?.dragged && performance.now() - lookedAt > LOOK_BACK_MS) {
      const share = 1 - Math.exp(-3 * seconds);
      visitor.yaw += angleBetween(visitor.yaw, ride.heading) * share;
    }
  }

  /** Moves us from floor to floor. After everything that depends on how far we went */
  function updateElevator(seconds: number, now: number) {
    const own = visitor.position;
    const others = positions().slice(1);
    elevatorRide.update(seconds, own, others);
    const time = reducedMotion.matches ? 0 : now / 1000;
    elevator.update(seconds, time, own, [...others, butler.door], elevatorRide.isShut(own));
    intercom.update(own, others);
    elevatorMusic.update(settings.hasArcadeSounds && cabinOf(own) !== undefined);
  }

  /** Null when we don't wait for it */
  let calledTo: Stop | null = null;
  let shiftedAt = 0;
  /** For as long as we wait on its platform */
  function callTrain() {
    calledTo = calledTo ? null : platformAt(visitor.position);
  }
  function trainInReach(): Reach['train'] {
    const stop = insideId === null ? platformAt(visitor.position) : null;
    if (!stop || callbacks.trainShift() === null) return null;
    if (calledTo) return 'called';
    return canCall(stop, timetable(trainTime())) ? 'callable' : null;
  }
  function updateCall(now: ReturnType<typeof timetable>) {
    const shift = callbacks.trainShift();
    if (!calledTo) return;
    if (
      shift === null ||
      platformAt(visitor.position) !== calledTo ||
      waitAt(calledTo, now).isThere
    ) {
      calledTo = null;
      return;
    }
    const skipped = Math.round(skipFor(calledTo, now, positions().slice(1)) * 1000);
    // Not again before we know about the last one
    if (skipped < 500 || performance.now() - shiftedAt < 1000) return;
    shiftedAt = performance.now();
    callbacks.onshifttrain(shift, shift + skipped);
  }

  let trainClock = 0;
  let railsPassed = 0;
  /** Takes us along when we're in it, on a seat or not. After the elevator, for the same reason */
  function updateTrain() {
    const own = visitor.position;
    const clock = trainTime();
    const now = timetable(clock);
    updateCall(now);
    if (insideId === null && ride && isInTrain(own)) getOff();
    const moved = insideId === null ? carried(own, now) : null;
    if (moved) {
      const [dx, dz] = [moved.x - own.x, moved.z - own.z];
      const { from, height = 0 } = ownChair ?? {};
      own.set(moved.x, own.y, moved.z);
      // The same seat, where the train is now
      const chair = from && chairAt(own, TRAIN_SEATS);
      if (chair) ownChair = { chair, from: from.clone().add(new THREE.Vector3(dx, 0, dz)), height };
      path = [];
    }
    const isRiding = isOnRide(own);
    const floor = floorAt(own);
    const from = isRiding ? 'ride' : floor === 'house' || floor === 'mall' ? floor : null;
    cityOnRide = train.update(clock, from, reducedMotion.matches);
    if (floor === 'mall') mall.update(reducedMotion.matches ? 0 : performance.now() / 1000);

    const before = timetable(trainClock);
    // Not what we missed in the background
    const isInTime = clock - trainClock < 1;
    trainClock = clock;
    if (!isInTime || !settings.hasArcadeSounds) return;
    const rails = Math.floor(clock * 1.15);
    if (isRiding && rails !== railsPassed && now.ridden > 2 && now.ridden < 23) playRails(0.15);
    railsPassed = rails;
    if (!now.isStopped) return;
    const comes = (second: number) => before.seconds < second && now.seconds >= second;
    const volume = 1 - Math.hypot(own.x - now.place.x, own.z - now.place.z) / 26;
    if (volume <= 0) return;
    if (comes(MELODY_AT)) playDepartureMelody(0.35 * volume);
    if (comes(STOP_SECONDS - 2)) playTrainDoors(0.3 * volume);
  }

  let bedroomNumber: number | null = null;
  let elevatorState = '';
  /** Tells the page about where we are */
  function updatePlace() {
    const number = bedroomAt(visitor.position, upstairs.count);
    if (number !== bedroomNumber) {
      bedroomNumber = number;
      callbacks.onbedroom(number);
    }
    const floor = cabinAt(visitor.position);
    const cabin = floor ? { floor, goingTo: elevatorRide.goingTo } : null;
    const state = JSON.stringify(cabin);
    if (state === elevatorState) return;
    elevatorState = state;
    callbacks.onelevator(cabin);
  }

  /** Everyone here, for the maps. We're the first, without an id */
  /** Where someone is on the ground floor, also from Discord on a couch */
  function placeInHouse(userId: string): THREE.Vector3 | null {
    const { x, z } = visitor.position;
    const other = [...characters.values()].find((one) => one.userId === userId);
    const place =
      callbacks.own()?.member.user_id === userId
        ? new THREE.Vector3(x, jump.height, z)
        : (other ?? seated.get(userId))?.group.position;
    return place && floorAt(place) === 'house' ? place : null;
  }

  function positions(): Position[] {
    const { x, z } = visitor.position;
    const others = callbacks.others().flatMap(({ id, member, pose }) => {
      const at = toScene(pose)?.position;
      const { username, avatar_url } = member;
      return at
        ? [
            {
              id,
              x: at.x,
              z: at.z,
              username,
              avatarUrl: avatar_url ?? DEFAULT_AVATAR,
              goingTo: FLOORS[pose.going_to ?? -1] ?? null,
              isDancing: ACTS[pose.act ?? -1]?.isDance ?? false
            }
          ]
        : [];
    });
    const avatarUrl = callbacks.ownMember()?.avatar_url ?? DEFAULT_AVATAR;
    const { goingTo } = elevatorRide;
    const isDancing = (ownAct && ACTS[ownAct.index].isDance) ?? false;
    return [{ id: null, x, z, username: 'You', avatarUrl, goingTo, isDancing }, ...others];
  }

  function updatePool(seconds: number, now: number) {
    const { x, z } = visitor.position;
    const people = [...characters].map(([id, { group, pose }]) => ({
      id,
      x: group.position.x,
      y: group.position.y,
      z: group.position.z,
      isBall: pose.is_crouching
    }));
    const y = ownChair ? ownChair.chair.height - SEAT_HEIGHT : jump.height;
    const own = { id: null, x, y, z, isBall: isCrouching() };
    pool.update(seconds, now, camera.position, [own, ...people], reducedMotion.matches);
  }

  function updateMapBoard() {
    hall.mapBoard?.show(
      positions()
        .filter((position) => floorAt(position) === 'museum')
        .map(({ id, x, z, avatarUrl }) => ({
          x,
          z,
          avatar: loadTexture(avatarUrl),
          isOwn: id === null
        }))
    );
  }

  function walk(seconds: number) {
    const [right, forward] = moveKeys();
    const isRunning = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');
    // Nobody is faster than the others in there
    const inLaser = laser.own();
    const laserBoost = inLaser?.is_down ? DOWN_SPEED : 1;
    const boost = energy > 0 && !inLaser ? ENERGY_SPEED : laserBoost;
    const speed = (isRunning ? RUN_SPEED : WALK_SPEED) * boost;
    const slowness = isSwimming ? SWIMMING : isCrouching() ? 0.5 : 1;
    const distance = speed * slowness * seconds;
    const step = new THREE.Vector3(right, 0, -forward);
    if (ride && (step.lengthSq() > 0 || path.length === 0)) {
      path = [];
      drive(right, forward, seconds);
    } else if (step.lengthSq() > 0) {
      path = [];
      step.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, visitor.yaw);
      step.multiplyScalar(distance);
      moveBy(step.x, step.z);
    } else if (path.length > 0) {
      step.subVectors(path[0], visitor.position).setY(0);
      const pathDistance =
        THREE.MathUtils.clamp(
          step.length() * 1.5,
          WALK_SPEED,
          ride ? VEHICLES[ride.index].speed : MAX_PATH_SPEED
        ) *
        (ride ? 1 : boost) *
        seconds;
      if (ride && step.length() > 0.05) {
        const turn = angleBetween(ride.heading, Math.atan2(-step.x, -step.z));
        ride.heading += turn * (1 - Math.exp(-TURN_SPEED * seconds));
        ride.speed = 0;
      }
      if (turnsAlongPath && step.length() > 0.05) {
        const turn = angleBetween(visitor.yaw, Math.atan2(-step.x, -step.z));
        const share = 1 - Math.exp(-TURN_SPEED * seconds);
        visitor.yaw += turn * share;
        visitor.pitch *= 1 - share;
      }
      if (step.length() <= pathDistance) path.shift();
      else step.setLength(pathDistance);
      const isWaitingForDoor = ownDoorId !== null && !isOpenEnough(ownDoorId);
      const isMoving = step.length() > 0.001;
      if (isMoving && !moveBy(step.x, step.z) && !isWaitingForDoor) path = [];
    }
  }

  /**
   * Before we walk: whether we're on foot, and move as in `movement.ts`. Not while we go somewhere by
   * ourselves after a click, but to jump
   */
  function updateRunner(isFalling: boolean) {
    const { position } = visitor;
    const isGoing =
      path.length > 0 &&
      jump.speed === 0 &&
      sinceJumpKey >= EARLY &&
      moveKeys().every((key) => !key);
    const isOnFoot =
      !ride && !attraction && !ownChair && !ownBed && !isInRing() && !isSwimming && !isFalling;
    if (!isOnFoot || isGoing) runner = null;
    // As fast as they came
    else if (!runner) {
      const { x: vx, z: vz } = ownVelocity;
      runner = { ...newRunner({ ...position, ...jump }), speed: jump.speed, vx, vz };
    }

    const at = toCircuit(position);
    const isOnPiece = () =>
      pieceUnder({ ...at, height: jump.height }, Date.now() / 1000, 0) !== undefined;
    const isIt =
      isOnFoot &&
      floorAt(position) === 'arena' &&
      (isInInfield(at) || (jump.height > 0 && (isOnParkour || isOnPiece())));
    if (isIt !== isOnParkour) callbacks.onparkour(isIt);
    isOnParkour = isIt;

    const { piece } =
      (isIt &&
        jump.speed === 0 &&
        pieceUnder({ ...at, height: jump.height }, Date.now() / 1000, 0)) ||
      {};
    // A new climb
    if (piece === COURSE[0]) ledge = null;
    if (piece?.isLedge && piece.top > (ledge?.height ?? 0)) {
      if (ledge) playRaceSound([660, 1320, 0.2]);
      ledge = {
        x: CIRCUIT.x + (piece.left + piece.right) / 2,
        z: CIRCUIT.z + (piece.north + piece.south) / 2,
        height: piece.top
      };
    }
    // Whoever walks away from it is done with it
    const isThere =
      floorAt(position) === 'arena' &&
      insideId === null &&
      isOnFoot &&
      (jump.height > 0 || isAroundTower(at));
    if (!isThere) ledge = null;
    const now = performance.now();
    const hasGoal = isIt && isAtGoal({ ...at, height: jump.height });
    const finish = ownClimb.update(now, piece, isThere, hasGoal);
    if (finish) {
      ownClimb.showFinish(finish, callbacks.climbs(), callbacks.ownMember()?.user_id ?? null, now);
      callbacks.onclimbed(finish);
      if (hasGoal) parkour.grab(Date.now() / 1000);
      playRaceSound([880, 1760, 0.5]);
    }
    const fallen = ledge && jump.height < ledge.height - 1.5 ? ledge.height : null;
    if (fallen !== fallenFrom) {
      callbacks.onfallen(fallen === null ? null : { height: fallen, isClean: ownClimb.isClean() });
    }
    fallenFrom = fallen;
  }

  function backToLedge() {
    if (!ledge || fallenFrom === null) return;
    ownClimb.goBack();
    visitor.position.set(ledge.x, EYE_HEIGHT, ledge.z);
    jump = { height: ledge.height, speed: 0 };
    path = [];
    // They stand still there
    runner = null;
    ownVelocity.setScalar(0);
  }

  /** Instead of `walk` and `updateHeight` */
  function run(seconds: number, isFree: boolean) {
    if (!runner) return;
    const [right, forward] = isFree ? moveKeys() : [0, 0];
    const wish = new THREE.Vector3(right, 0, -forward);
    if (wish.lengthSq() > 0) {
      path = [];
      const isRunning = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');
      // Nobody is faster than the others in there
      const inLaser = laser.own();
      const isBoosted = energy > 0 && !inLaser && !isOnParkour;
      const boost = isBoosted ? ENERGY_SPEED : inLaser?.is_down ? DOWN_SPEED : 1;
      const running = isInLaser() ? LASER_RUN_SPEED : RUN_SPEED;
      wish.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, visitor.yaw);
      wish.multiplyScalar((isRunning ? running : WALK_SPEED) * boost * (isCrouching() ? 0.5 : 1));
    }
    const world: Parameters<typeof advance>[5] = {
      move(from, x, z) {
        visitor.position.set(from.x, EYE_HEIGHT, from.z);
        jump.height = from.height;
        moveBy(x, z);
        return { x: visitor.position.x, z: visitor.position.z };
      },
      solidsAt: topsAt,
      mostAt: highestJump,
      under: (at, now, seconds) =>
        pieceUnder({ ...toCircuit(at), height: at.height }, now, seconds),
      // Its walls are there to go around
      hasTricks: !isInLaser()
    };
    const { x, z } = visitor.position;
    // Something else may have moved us
    runner = { ...runner, x, z, height: jump.height, speed: jump.speed };
    const steps = Math.max(Math.ceil(seconds * 60 - 0.01), 1);
    for (let i = 0; i < steps; i++) {
      const before = runner;
      const isJumping = isFree && sinceJumpKey < EARLY;
      const step = seconds / steps;
      const now = Date.now() / 1000 - (steps - 1 - i) * step;
      const { runner: next, did } = advance(before, wish, isJumping, step, now, world);
      runner = next;
      sinceJumpKey = did && did !== 'bounce' ? Infinity : sinceJumpKey + step;
      // Our eyes follow slower, up and down steps. Not on ramps: they'd stay behind all the way
      const change = next.height - before.height;
      const isStep = Math.abs(change) > Math.hypot(next.vx, next.vz) * step;
      if (isStep && next.speed === 0 && (before.speed === 0 || change > 0)) extraHeight -= change;
      if (did === 'bounce') playRaceSound([180, 520, 0.2]);
      else if (did === 'hop') {
        const pitch = 440 * 2 ** (Math.min(next.hops, 12) / 12);
        playRaceSound([pitch, pitch * 1.5, 0.08]);
      }
    }
    jump = { height: runner.height, speed: runner.speed };
  }

  // Also how people sit on the slide
  const isCrouching = () =>
    !ride &&
    (pressedKeys.has('KeyC') ||
      secrets.isBowing() ||
      (attraction?.name === 'slide' && jump.height > 0.5));

  /** Up the slide, or the diving board */
  function climb() {
    const name = closeAttraction();
    if (!name || attraction) return;
    getOff();
    leaveChair();
    const { start, yaw } = ATTRACTIONS[name];
    attraction = { name, age: 0, heading: yaw };
    visitor.position.set(start.x, EYE_HEIGHT, start.z);
    visitor.yaw = yaw;
    visitor.pitch = 0;
  }

  function updateAttraction(seconds: number) {
    if (!attraction) return;
    path = [];
    const { position } = visitor;
    const before = rideAttraction(attraction.name, attraction.age)!;
    attraction.age += seconds;
    const at = rideAttraction(attraction.name, attraction.age);
    // They traveled
    if (Math.hypot(position.x - before.x, position.z - before.z) > 2) attraction = null;
    else if (!at) {
      const { up, x, z } = ATTRACTIONS[attraction.name].leap;
      jump = { height: before.y, speed: up };
      leap = { x, z };
      attraction = null;
    } else {
      jump = { height: at.y, speed: 0 };
      position.x = at.x;
      position.z = at.z;
      const [dx, dz] = [at.x - before.x, at.z - before.z];
      // Along the slide, but we can look around. Ladders are in the way of nobody's eyes
      if (attraction.name === 'board' || dx * dx + dz * dz < 1e-6 || at.y > before.y) return;
      const heading = Math.atan2(-dx, -dz);
      visitor.yaw += angleBetween(attraction.heading, heading);
      attraction.heading = heading;
    }
  }

  /** After we moved: whether we're in the pool now, or climbed out of it */
  function updateSwimming() {
    const { x, z } = visitor.position;
    const isDry = insideId !== null || ownChair !== null || ride !== null || attraction !== null;
    const isIn = !isDry && isSwimmingAt({ x, z }, isSwimming, jump);
    if (isSwimming && !isIn && jump.height < 0) {
      // Our eyes come up slower
      extraHeight += jump.height;
      jump = { height: 0, speed: 0 };
    }
    // Whoever runs into it goes on in the air
    if (isIn && runner && !leap) leap = { x: runner.vx, z: runner.vz };
    isSwimming = isIn;
  }

  function updateHeight(seconds: number) {
    if (attraction || isInRing() || runner) {
      // They have their own height
    } else if (isSwimming) {
      const isInAir = jump.height > WATER_LEVEL;
      if (leap && isInAir) moveBy(leap.x * seconds, leap.z * seconds);
      else leap = null;
      jump = swim(jump, visitor.position, pressedKeys.has('KeyC') && !isInAir, seconds);
    } else if (!ownChair) {
      sinceGround = jump.speed === 0 ? 0 : sinceGround + seconds;
      if (sinceJumpKey < EARLY && sinceGround < COYOTE) {
        jump.speed = JUMP_SPEED;
        sinceJumpKey = sinceGround = Infinity;
      }
      sinceJumpKey += seconds;
      const solids = topsAt(visitor.position);
      const most = Math.min(roofOf(solids, jump.height), highestJump(visitor.position));
      const next = fall(jump, groundOf(solids, jump.height), seconds, most);
      // Our eyes follow slower, up and down steps. Not on ramps: they'd stay behind all the way
      const isStep = Math.abs(next.height - jump.height) > speed * seconds;
      if (next.speed === 0 && isStep) extraHeight += jump.height - next.height;
      jump = next;
    }
    const change = seconds / CROUCH_SECONDS;
    crouch = THREE.MathUtils.clamp(crouch + (isCrouching() ? change : -change), 0, 1);
  }

  /** Builds the rooms nearby, one at a time, and removes the ones left behind */
  function updateRooms(now: number, seconds: number) {
    const distanceTo = (userId: string) =>
      hall.doors.get(userId)?.group.position.distanceTo(visitor.position) ?? Infinity;
    for (const [userId, room] of rooms) {
      if (userId === insideId || distanceTo(userId) < REMOVE_DISTANCE) continue;
      removeGroup(room.group);
      rooms.delete(userId);
    }

    const isOwnMissing = ownDoorId !== null && !rooms.has(ownDoorId);
    if (isOwnMissing || (now - builtAt >= BUILD_MS && speed < TOO_FAST_TO_BUILD)) {
      const [next] = isOwnMissing
        ? [ownDoorId!]
        : [...hall.doors.keys()]
            .filter((userId) => !rooms.has(userId) && distanceTo(userId) < BUILD_DISTANCE)
            .toSorted((a, b) => distanceTo(a) - distanceTo(b));
      const room = next === undefined ? undefined : content?.rooms[next];
      if (room) {
        buildRoom(room, JSON.stringify(room));
        builtAt = now;
      }
    }

    const [unfilled] = [...rooms]
      .filter(([, { missing }]) => missing.length > 0)
      .toSorted(([a], [b]) => distanceTo(a) - distanceTo(b));
    if (unfilled) fillRoom(unfilled[1], performance.now() + FILL_MS);

    for (const [userId, { panes }] of hall.doors) {
      const before = clearness.get(userId) ?? 0;
      const change = reducedMotion.matches ? 1 : seconds / PANE_SECONDS;
      // Dark right away when the room behind is gone
      const after = rooms.has(userId) ? Math.min(before + change, 1) : 0;
      if (after === before && clearness.has(userId)) continue;
      clearness.set(userId, after);
      setPanesClear(panes, after);
    }
  }

  /** Opens and closes them. The ones of rooms that aren't built stay closed */
  function updateDoors(seconds: number) {
    const held = new Set<string | null>([ownDoorId, doorwayId()]);
    for (const { pose } of characters.values()) held.add(pose.door);
    // On our way out, even to open another one
    if (path.length > 0) held.add(insideId);

    const change = reducedMotion.matches ? 1 : seconds / DOOR_SECONDS;
    for (const [userId, { leaf }] of hall.doors) {
      const isOpening = held.has(userId) && rooms.has(userId);
      const now = THREE.MathUtils.clamp(
        (openness.get(userId) ?? 0) + (isOpening ? change : -change),
        0,
        1
      );
      openness.set(userId, now);
      leaf.rotation.y = (THREE.MathUtils.smoothstep(now, 0, 1) * Math.PI) / 2;
    }
  }

  /** Where someone is in the scene, null when we don't have that door */
  function toScene({ place, x, y, z, yaw }: Pose): { position: THREE.Vector3; yaw: number } | null {
    if (place === null) return { position: new THREE.Vector3(x, y, z), yaw };
    const doorGroup = hall.doors.get(place)?.group;
    if (!doorGroup) return null;
    return {
      position: doorGroup.localToWorld(new THREE.Vector3(x, y, z - PASSAGE_LENGTH)),
      yaw: yaw + doorGroup.rotation.y
    };
  }

  // Pictures of the starboard on clothes, by post
  const prints = new Map<string, Print>();
  /** Null without any, or until the starboard is there */
  function printOf({ picture }: Outfit): Print | null {
    if (!picture) return null;
    const post = starboardPosts.get(picture);
    if (!post?.image) return null;
    let print = prints.get(picture);
    if (!print) {
      print = { texture: loadTexture(pictureUrl(post, true)), ...post.image };
      prints.set(picture, print);
    }
    return print;
  }
  /** Again and again: it only does something when they change clothes */
  function dress(character: ReturnType<typeof createCharacter>, userId: string) {
    const outfit = callbacks.outfits()?.[userId] ?? PLAIN_OUTFIT;
    character.dress(outfit, printOf(outfit));
  }

  function updateCharacters(seconds: number) {
    // Before the first `show`
    if (hall.doors.size === 0) return;
    const others = callbacks.others();
    const present = new Set(others.map(({ id }) => id));
    for (const [id, { group }] of characters) {
      if (present.has(id)) continue;
      removeCharacter(group);
      characters.delete(id);
    }

    writingIn.clear();
    for (const visitor of others) {
      const { id, member, pose } = visitor;
      const target = toScene(pose);
      let character = characters.get(id);
      if (!character) {
        const avatar = loadTexture(member.avatar_url ?? DEFAULT_AVATAR);
        const from = target ?? { position: new THREE.Vector3(), yaw: 0 };
        character = {
          ...createCharacter(member.user_id, member.username, avatar),
          userId: member.user_id,
          username: member.username,
          pose,
          from,
          age: GLIDE_SECONDS
        };
        character.group.position.copy(from.position);
        character.group.rotation.y = from.yaw;
        characters.set(id, character);
        scene.add(character.group);
      }

      const { group } = character;
      dress(character, member.user_id);
      character.wear(pose.accessories);
      const instrument = callbacks.instruments()?.indexOf(id) ?? -1;
      character.hold(instrument === -1 ? null : instrument);
      character.ride(pose.vehicle ?? null, surroundings?.texture ?? null);
      const isBeside = watchesWithUs(pose.seat);
      if (visitor.emote === VANISH && target) {
        puffs.puff(group.position, member.username);
        vanished.set(id, VANISH_SECONDS);
      } else if (visitor.emote) character.showEmote(visitor.emote);
      if (visitor.said !== null) character.say(isBeside ? shorten(visitor.said) : visitor.said);
      if (visitor.emote && isBeside) reactFromCouch(member.user_id, visitor.emote);
      if (visitor.said && isBeside) lookAt(member.user_id);
      visitor.emote = visitor.said = null;
      const isHeard = callbacks.isHeard(id);
      character.speak(isHeard);
      if (isHeard && isBeside) lookAt(member.user_id);
      if (character.pose !== pose) {
        character.pose = pose;
        character.from = { position: group.position.clone(), yaw: group.rotation.y };
        character.age = 0;
      }
      if (!target) {
        group.visible = false;
        continue;
      }

      character.age += seconds;
      const isFar = character.from.position.distanceTo(target.position) > TELEPORT_DISTANCE;
      const share = isFar ? 1 : Math.min(character.age / GLIDE_SECONDS, 1);
      const before = group.position.clone();
      group.position.lerpVectors(character.from.position, target.position, share);
      group.rotation.y = character.from.yaw + angleBetween(character.from.yaw, target.yaw) * share;
      const [x, y, z] = pose.point ?? [0, 0, 0];
      const at = pose.point && toScene({ ...pose, x, y, z })?.position;
      const speed = isFar || seconds === 0 ? 0 : before.distanceTo(group.position) / seconds;
      character.update(seconds, {
        speed,
        pitch: pose.pitch,
        isWriting: pose.is_writing,
        isCrouching: pose.is_crouching,
        isSitting:
          pose.seat != null || (pose.place === null && chairAt(pose, chairs) !== undefined),
        isTvOn: pose.seat != null && onTvAt(tvOfSeat(pose.seat)) !== null,
        rest: pose.rest,
        act: pose.act,
        point: at ? { at, eye: camera.position } : null
      });

      const isInSight = pose.place === null || rooms.has(pose.place);
      const distance = Math.hypot(
        group.position.x - camera.position.x,
        group.position.z - camera.position.z
      );
      group.visible = isInSight && distance > TOO_CLOSE && !vanished.has(id);
      if (pose.place !== null && pose.is_writing) writingIn.add(pose.place);
    }
  }

  function updateLounge(seconds: number) {
    const loungers = callbacks.loungers();
    const present = new Set(loungers.map(({ member }) => member.user_id));
    for (const [userId, { group }] of seated) {
      if (present.has(userId)) continue;
      removeCharacter(group);
      seated.delete(userId);
    }

    for (const lounger of loungers) {
      const spot = loungeSeat(lounger.seat);
      if (!spot) continue;
      const { user_id, username, avatar_url } = lounger.member;
      let character = seated.get(user_id);
      if (!character) {
        character = createCharacter(user_id, username, loadTexture(avatar_url ?? DEFAULT_AVATAR));
        seated.set(user_id, character);
        scene.add(character.group);
      }
      character.group.position.set(spot.x, spot.y, spot.z);
      character.group.rotation.y = spot.rotationY;
      dress(character, user_id);
      if (lounger.said !== null)
        character.say(watchesWithUs(lounger.seat) ? shorten(lounger.said) : lounger.said);
      if (lounger.said) lookAt(user_id);
      lounger.said = null;
      character.update(seconds, {
        speed: 0,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: true,
        isAsleep: isAsleep(lounger),
        isTvOn: onTvAt(tvOfSeat(lounger.seat)) !== null,
        point: null
      });
    }
  }

  let bossman: (ReturnType<typeof createBossman> & { avatarUrl: string }) | null = null;

  const errands = {
    bossman: createErrand('bossman'),
    sal: createErrand('sal'),
    butler: createErrand('butler')
  };
  // With the first order. Null while there are none
  let errandDoing: Doing | null = null;
  // To say or send it only once
  const errandSteps: Partial<Record<Cook, string>> = {};
  let takenOrder: number | null = null;
  let binnedOrder: number | null = null;

  /** Where one of them is with the orders. Null when that's where they are without any: `usual` */
  function bringOrders(
    cook: Cook,
    seconds: number,
    usual: { x: number; z: number } | null,
    say: (text: string) => void
  ) {
    const orders = callbacks.orders();
    const first = orders?.queue[0] ?? null;
    const order = first && dishOf(first).cook === cook ? first : null;
    const now = performance.now();
    const isOurs = order !== null && order.customer === callbacks.ownId();
    const customer = order && positions().find(({ id }) => id === (isOurs ? null : order.customer));
    const state = errands[cook].update(
      seconds,
      now,
      order && {
        order,
        firstSince: orders!.firstSince,
        customer: customer && floorAt(customer) === 'house' ? customer : null
      },
      usual
    );
    if (order) errandDoing = state?.doing ?? null;
    else if (!first) errandDoing = null;
    const step = state ? `${order?.number} ${state.doing}` : '';
    if (state && step !== errandSteps[cook]) {
      const line = errandLine(state.doing, order);
      if (line) say(line);
    }
    errandSteps[cook] = step;
    if (order && isOurs && state?.doing === 'serving' && takenOrder !== order.number) {
      takenOrder = order.number;
      if (dishOf(order).snack !== null) snacking.fill();
      callbacks.ontakeorder(order);
    }
    if (order && now - orders!.firstSince > BIN_MS && binnedOrder !== order.number) {
      binnedOrder = order.number;
      say(binLine(order));
      callbacks.onbinorder(order.number);
    }
    return state;
  }

  function updateBossman(seconds: number) {
    const bot = callbacks.bot();
    if (!bot) return;
    const avatarUrl = bot.member.avatar_url ?? DEFAULT_AVATAR;
    // Another personality, with its own face
    if (bossman && bossman.avatarUrl !== avatarUrl) {
      removeCharacter(bossman.group);
      bossman = null;
    }
    if (!bossman) {
      bossman = {
        ...createBossman(bot.member.user_id, loadTexture(avatarUrl), isPartyNight),
        avatarUrl
      };
      scene.add(bossman.group);
    }
    if (bot.said !== null) bossman.say(bot.said);
    bot.said = null;
    const { say } = bossman;
    bossman.update(
      seconds,
      positions(),
      bringOrders('bossman', seconds, KITCHENS.bossman.counter.at, (text) => say(text, true))
    );
    const { x, z } = bossman.group.position;
    bossman.group.visible = Math.hypot(x - camera.position.x, z - camera.position.z) > TOO_CLOSE;
  }

  /** For the blimp over the city */
  const nextFilm = () => nightOnSign(callbacks.movieNights() ?? [], Date.now() / 1000)?.title;

  function cityNews(): string[] {
    const film = nextFilm();
    const karaoke = callbacks.karaoke();
    const singer = karaoke?.playing ? karaoke.songs[0]?.member.username : undefined;
    const channel = onTvAt(0)?.name;
    const records = Object.entries(callbacks.arcade() ?? {}).flatMap(([game, [best]]) =>
      best && GAMES[+game]
        ? [`${best.member.username} holds the record at ${GAMES[+game].name}: ${best.score}`]
        : []
    );
    return [
      ...(isSlopOff(Date.now()) ? SLOP_NEWS : []),
      ...cityNewsOf(callbacks.newYear()),
      ...(singer ? [`${singer} is singing at the Movie House`] : []),
      ...(channel ? [`On the big screen: ${channel}`] : []),
      ...(film ? [`Next movie night: ${film}`] : []),
      ...records
    ];
  }

  /** From 0 to 1, how loud what's in the sky is where we are */
  function skyLoudness() {
    if (insideId !== null) return 0;
    const floor = floorAt(visitor.position);
    if (floor === 'arena') return 1;
    if (floor === 'bedrooms') return 0.35;
    if (floor !== 'house') return 0;
    // Quieter for who watches something
    return isOutside() ? 1 : isWatching ? 0.15 : 0.45;
  }
  const isOutside = () => visitor.position.z > HOUSE.south;
  const fireworks = createFireworks((size) => {
    const loudness = settings.hasArcadeSounds ? skyLoudness() : 0;
    if (loudness > 0) playFirework(size * loudness, loudness < 1);
  });
  const confetti = createConfetti();
  house.group.add(confetti.mesh);
  const partyYear = callbacks.newYear()?.year;
  const balloons = partyYear === undefined ? null : createBalloons(partyYear);
  if (balloons) house.group.add(balloons.group);
  const reel = partyYear === undefined ? null : createNewYearReel();

  const lanterns = createLanterns();
  scene.add(lanterns.group);
  // Who does what with something that others see happen, and for how long
  const doing = new Map<number | null, { index: number; age: number; isDone: boolean }>();
  /** Lanterns leave, and glasses clink */
  function updateDoing(seconds: number) {
    const own = visitor.position.clone().setY(jump.height);
    const people = [
      { id: null, index: ownAct?.index, position: own, yaw: ownAct?.yaw ?? 0 },
      ...callbacks.others().flatMap(({ id, pose }) => {
        const at = toScene(pose);
        return at ? [{ id, index: pose.act, position: at.position, yaw: at.yaw }] : [];
      })
    ];
    const cheering: typeof people = [];
    const present = new Set(people.map(({ id }) => id));
    for (const id of doing.keys()) if (!present.has(id)) doing.delete(id);
    for (const person of people) {
      const { id, index, position, yaw } = person;
      if (index !== LANTERN && index !== CHEERS) {
        doing.delete(id);
        continue;
      }
      const before = doing.get(id);
      const now = before?.index === index ? before : { index, age: 0, isDone: false };
      doing.set(id, now);
      now.age += seconds;
      if (index === CHEERS && now.age > CLINK_AFTER) cheering.push(person);
      if (index !== LANTERN || now.isDone || now.age < RELEASED_AT) continue;
      now.isDone = true;
      // From their hands
      const hands = new THREE.Vector3(-Math.sin(yaw) * 0.47, 1.82, -Math.cos(yaw) * 0.47);
      const ceiling = insideId === null ? ceilingAt(position) : ROOM_HEIGHT;
      lanterns.release(hands.add(position), ceiling);
    }
    for (const { id, position } of cheering) {
      const now = doing.get(id)!;
      const isWith = (other: (typeof people)[number]) =>
        other.id !== id && other.position.distanceTo(position) < CLINK_DISTANCE;
      const other = now.isDone ? undefined : cheering.find(isWith);
      if (!other) continue;
      now.isDone = doing.get(other.id)!.isDone = true;
      const volume = 1 - position.distanceTo(own) / 14;
      if (volume > 0 && settings.hasArcadeSounds) playClink(volume);
    }
    lanterns.update(seconds);
  }
  scene.add(fireworks.points);

  // ponytail: only for the room we're in, the others show their usual picture
  const bedroomPicture = createTvPicture(BEDROOM_TV.screen.width, BEDROOM_TV.screen.height);
  bedroomPicture.screen.raycast = () => {};
  scene.add(bedroomPicture.screen);
  function showBedroomTv(newYear: NewYear | null, reelTexture: THREE.Texture | null) {
    const tv = FIRST_BEDROOM_TV + (bedroomNumber ?? 0);
    const place = bedroomNumber !== null && callbacks.screens()[tv] ? placeOfTv(tv) : null;
    const { screen, show } = bedroomPicture;
    screen.visible = place !== null;
    if (!place) return;
    const { x, y, z, rotationY } = place;
    // Right in front of it
    screen.position.set(x + 0.004 * Math.sin(rotationY), y, z + 0.004 * Math.cos(rotationY));
    screen.rotation.y = rotationY;
    const queue = callbacks.screens()[tv].clips?.queue ?? [];
    show(onTvAt(tv), queue, isWatching && watchedTv === tv, newYear, null, null, reelTexture);
  }

  /** Only on one TV: ours, or the closest */
  function cableTv(): number | null {
    if (insideId !== null || callbacks.isTvOnPhone()) return null;
    if (isWatching) return watchedTv;
    if (bedroomNumber !== null) return FIRST_BEDROOM_TV + bedroomNumber;
    if (floorAt(visitor.position) !== 'house') return null;
    const { x, z } = visitor.position;
    const distanceTo = (tv: number) => Math.hypot(x - TVS[tv].place.x, z - TVS[tv].place.z);
    const [closest] = TVS.map((_, i) => i)
      .filter((tv) => onTvAt(tv)?.site === 'cable' && distanceTo(tv) < CABLE_DISTANCE)
      .sort((a, b) => distanceTo(a) - distanceTo(b));
    return closest ?? null;
  }
  // From 0 to 1, without the volume
  let cableLoudness = 0;
  let cableName = '';
  function updateCable() {
    const tv = cableTv();
    const onTv = tv === null ? null : onTvAt(tv);
    const isOn = onTv?.site === 'cable' && !(tv === 0 && callbacks.trivia());
    const place = isOn ? placeOfTv(tv!) : null;
    const { x, z } = visitor.position;
    cableLoudness = !place ? 0 : isWatching ? 1 : loudnessAt(Math.hypot(x - place.x, z - place.z));
    cableName = onTv?.name ?? '';
    cableScreen.update(place, onTv?.cable, settings.streamVolume * cableLoudness);
  }

  function updateNewYear(seconds: number) {
    const newYear = callbacks.newYear();
    const hasTvs = bedroomNumber !== null || floorAt(visitor.position) === 'house';
    const isReelOn = hasTvs && reel?.update(newYear, Date.now() / 1000, reducedMotion.matches);
    const reelTexture = isReelOn ? reel!.texture : null;
    house.tvs.forEach((tv, i) => {
      const queue = callbacks.screens()[i]?.clips?.queue ?? [];
      // The trivia is on the one in front of the dance floor
      const trivia = i === 0 ? callbacks.trivia() : null;
      const problem = i === 0 ? stream.problem() : null;
      tv.show(
        onTvAt(i),
        queue,
        isWatching && watchedTv === i,
        newYear,
        trivia,
        problem,
        reelTexture
      );
    });
    showBedroomTv(newYear, reelTexture);
    const onMainTv = onTvAt(0);
    const { place: mainTv } = TVS[0];
    const isInHouse = floorAt(visitor.position) === 'house' && insideId === null;
    const isOnPhone = callbacks.isTvOnPhone();
    stream.update(
      (isInHouse || isOnPhone) && onMainTv?.site === 'house'
        ? (callbacks.ownScreen() ?? onMainTv.member.user_id)
        : null,
      isWatching && watchedTv === 0
        ? 0
        : Math.hypot(visitor.position.x - mainTv.x, visitor.position.z - mainTv.z),
      settings.streamVolume,
      !isInHouse || callbacks.trivia() !== null,
      isOnPhone
    );
    updateCable();
    // The butler isn't told about the ones of the bedrooms
    const screens = callbacks.screens().slice(0, FIRST_BEDROOM_TV);
    const channel = screens.find(({ onTv }) => onTv && !onTv.isClip && !onTv.isDefault)?.onTv?.name;
    const isOn = newYear !== null && isCelebrating(newYear) && !reducedMotion.matches;
    const ceremony = reducedMotion.matches
      ? null
      : ceremonySeconds(callbacks.slop(), Date.now() / 1000);
    fireworks.update(isOn ? newYear.latest!.seconds : ceremony, isOn ? newYear.year : null);
    // Around whichever windows we look through, or the grounds of the Arena
    const floor = floorAt(visitor.position);
    if (floor === 'bedrooms') fireworks.points.position.set(0, -4, visitor.position.z);
    else if (floor === 'arena') {
      fireworks.points.position.set(0, 14, (GROUNDS.north + GROUNDS.south) / 2);
    } else fireworks.points.position.set(0, 0, 0);
    donerDrop.update(newYear, reducedMotion.matches ? 0 : Date.now() / 1000);
    confetti.update(newYear, reducedMotion.matches);
    balloons?.update(reducedMotion.matches ? 0 : Date.now() / 1000);
    const { karaoke, race } = { karaoke: callbacks.karaoke(), race: callbacks.race().race };
    const [own, ...others] = positions();
    const ownName = callbacks.ownMember()?.username;
    butler.update(
      seconds,
      // Once we know who we are
      ownName ? [{ ...own, username: ownName }, ...others] : others,
      {
        channel: channel ?? null,
        singer: karaoke?.playing ? (karaoke.songs[0]?.member.username ?? null) : null,
        isRacing: race?.phase === 'racing',
        asleep:
          callbacks.others().find(({ pose }) => pose.rest === 'tucked_in')?.member.username ?? null,
        film: nextFilm() ?? null,
        plates: callbacks.chores()?.plates ?? 0,
        event: eventOfTheDay(callbacks.events() ?? [], Date.now() / 1000)
      },
      newYear && butlerLine(newYear),
      callbacks.guestbookNews(),
      callbacks.takeIdeaNews,
      callbacks.honoured(),
      bringOrders('butler', seconds, butler.usual(newYear !== null), butler.say)
    );
    const answer = callbacks.takeButlerAnswer();
    if (answer) butler.say(answer);
    const { x, z } = butler.group.position;
    const distance = Math.hypot(x - camera.position.x, z - camera.position.z);
    // Always on their way past the couch, see `deliver`
    butler.group.visible = distance > TOO_CLOSE || !butler.group.matrixAutoUpdate;
  }

  const view = new THREE.Frustum();
  function sees(box: THREE.Box3) {
    view.setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    );
    return view.intersectsBox(box);
  }
  function seesScreens() {
    const { x, z } = camera.position;
    if (insideId !== null || Math.hypot(x - LAN.x, z - LAN.z) > LAN.reach) return false;
    return sees(SCREENS);
  }

  const screenCamera = new THREE.PerspectiveCamera(60, SCREEN.width / SCREEN.height, 0.05, 300);
  screenCamera.rotation.order = 'YXZ';
  // By screen, made when someone first shows on it
  const pictures: THREE.WebGLRenderTarget[] = [];
  // Us, as others see us: only there while a screen is drawn, or in the audience of the TV
  let ownCharacter: ReturnType<typeof createCharacter> | null = null;
  let screenDrawnAt = 0;
  let nextScreen = 0;

  function getOwnCharacter(own: DiscordMember) {
    if (!ownCharacter) {
      const avatar = loadTexture(own.avatar_url ?? DEFAULT_AVATAR);
      ownCharacter = createCharacter(own.user_id, own.username, avatar);
      scene.add(ownCharacter.group);
    }
    dress(ownCharacter, own.user_id);
    return ownCharacter;
  }

  /** The way `eye` sees us now. Whoever draws it shows it, and hides it again */
  function poseOwnCharacter(own: DiscordMember, seconds: number, eye: THREE.Vector3) {
    const character = getOwnCharacter(own);
    character.wear(settings.accessories);
    character.hold(ownInstrument());
    character.ride(ride?.index ?? null, surroundings?.texture ?? null);
    const lift = ownChair ? ownChair.chair.height - SEAT_HEIGHT : jump.height;
    character.group.position.copy(visitor.position).setY(lift);
    character.group.rotation.y = ride ? ride.heading + spin() : bodyYaw();
    character.speak(callbacks.isTalking());
    character.update(seconds, {
      speed,
      pitch: visitor.pitch,
      isWriting: false,
      isCrouching: isCrouching(),
      isSitting: ownChair !== null,
      act: ownAct?.index ?? null,
      point: pointing && { at: pointing.at, eye }
    });
    character.group.updateMatrixWorld();
    return character;
  }

  const handAt = new THREE.Vector3();
  let isBodyShown = false;
  /**
   * What we see of ourselves when we look down, and our hands. The same character, right before the
   * page is drawn: moved back a bit for our eyes to be in front of it, and its arms to what we hold
   */
  function showOwnBody(seconds: number) {
    const own = callbacks.ownMember();
    // On the couch it's with the audience
    if (!own || isWatching || tvView > 0) return;
    const character = poseOwnCharacter(own, seconds, camera.position);
    const isElsewhere =
      deskView > 0 || dartsView > 0 || arcadeView > 0 || tableView > 0 || scope !== null;
    // Not while we lie down or get up
    const isInBetween = bedView > 0 && (!ownBed || bedView < 1);
    if (isElsewhere || isInBetween || isInRing() || ownVanishing > 0) return;

    isBodyShown = true;
    const { group, parts } = character;
    if (actView > 0 && camera.position.distanceTo(actMiddle) > TOO_CLOSE) {
      group.visible = true;
      return;
    }
    character.seeAsOurs(true);
    group.visible = true;
    if (ownBed) {
      group.position.set(ownBed.x, ownBed.y, ownBed.z);
      group.rotation.set(Math.PI / 2, ownBed.yaw, 0);
    } else {
      // Further back the more we look down. Crouched, our eyes are as low as our chest
      const back = Math.max(0.14 * THREE.MathUtils.smoothstep(-visitor.pitch, 0, 1), 0.24 * crouch);
      group.position.x += Math.sin(group.rotation.y) * back;
      group.position.z += Math.cos(group.rotation.y) * back;
      // On a step, not above our eyes
      if (!ride && !ownChair && !ownAct) group.position.y += Math.min(extraHeight, 0);
    }
    const { leftArm, rightArm } = parts;
    if (ride && VEHICLES[ride.index].posture !== 'standing') {
      // Closer to the wheel
      leftArm.rotation.set(1.3, 0, 0.35);
      rightArm.rotation.set(1.3, 0, -0.35);
    } else if (ownInstrument() === null && !ride) {
      // Our phone is on the page: we'd hold up an empty hand. Not while it does something else
      const isUpForPhone = Math.abs(rightArm.rotation.x - HOLDING_ANGLE) < 0.1;
      if (isWorn(settings.accessories, PHONE) && isUpForPhone) rightArm.rotation.x = 0;
      // Arms go up for others to see: ours stay where we look
      if (rightArm.rotation.x > 2 && leftArm.rotation.x < 2) rightArm.rotation.z -= 0.25;
      for (const { rotation } of [leftArm, rightArm])
        if (rotation.x > 1.2) rotation.x = Math.min(rotation.x + 0.3, 2.1);
    }
    group.updateMatrixWorld();
    for (const { doner, side } of ownDoners)
      if (doner.visible) character.reach(side === 1 ? 'right' : 'left', holdFrom(doner));
    for (const { group: snack } of ownSnacks)
      if (snack.visible) character.reach('right', holdFrom(snack));
    for (const [index, held] of ownHeld) {
      if (!held.visible) continue;
      const [left, right] = GRIPS[index];
      character.reach('left', held.localToWorld(handAt.set(...left)));
      character.reach('right', held.localToWorld(handAt.set(...right)));
    }
    group.updateMatrixWorld();
  }
  /** Below its middle, on our side */
  const holdFrom = (held: THREE.Object3D) => held.localToWorld(handAt.set(0, -0.09, 0.05));

  /** Until the next frame, for nobody else to see us like that */
  function hideOwnBody() {
    if (!isBodyShown || !ownCharacter) return;
    isBodyShown = false;
    ownCharacter.seeAsOurs(false);
    ownCharacter.group.visible = false;
  }

  /** What the closest mirror shows, us included. After everything else has moved */
  function updateWallMirror() {
    // In bed we're somewhere else than our character
    const isFree = insideId === null && tvView === 0 && !ownBed;
    const closest = isFree && closestMirror(mirrors, camera.position, MIRROR_REACH);
    wallMirror.mirror.visible = false;
    if (!closest) return;
    const { mirror, distance } = closest;
    wallMirror.hang(mirror, Math.min(1, (MIRROR_REACH - distance) / MIRROR_FADE_DISTANCE));
    if (!wallMirror.isSeenBy(camera)) return;
    const own = callbacks.ownMember();
    // As if whoever is in the mirror looked at us
    const ownCharacter = own && poseOwnCharacter(own, 0, camera.position);
    // Our character has its own vehicle, and what the floor mirrors is only right from our eyes
    const hidden = [ride?.vehicle.group, floorMirror.mirror].filter(
      (object) => object?.visible === true
    ) as THREE.Object3D[];
    for (const object of hidden) object.visible = false;
    if (ownCharacter) ownCharacter.group.visible = ownVanishing <= 0;
    wallMirror.draw(renderer, scene, camera);
    if (ownCharacter) ownCharacter.group.visible = false;
    for (const object of hidden) object.visible = true;
    wallMirror.mirror.visible = true;
  }

  let heardPhotoSecond: number | null = null;
  function updateTripods() {
    const timer = callbacks.photoTimer();
    const now = performance.now();
    tripods.update(now, timer, !reducedMotion.matches);
    const second = timer && Math.max(0, Math.ceil((timer.at - now) / 1000));
    if (second === heardPhotoSecond) return;
    heardPhotoSecond = second;
    if (!timer || second === null || second > 3 || insideId !== null) return;
    const { x, z } = TRIPODS[timer.tripod] ?? TRIPODS[0];
    if (Math.hypot(x - visitor.position.x, z - visitor.position.z) > PHOTO_DISTANCE) return;
    if (second === 0) playShutter();
    else beep([880, 880, 0.12]);
  }

  /** What a camera sees now, and who's in it. Null when we left the house in the meantime */
  function takePhoto(tripod: number): { canvas: HTMLCanvasElement; people: number[] } | null {
    const own = callbacks.ownMember();
    const spot = TRIPODS[tripod];
    if (!own || !spot || insideId !== null || floorAt(visitor.position) !== 'house') return null;
    const { width, height } = PHOTO_SIZE;
    const lens = new THREE.PerspectiveCamera(LENS.fov, width / height, 0.3, 300);
    lens.rotation.order = 'YXZ';
    lens.position.set(spot.x, LENS.height, spot.z);
    lens.rotation.set(LENS.pitch, spot.yaw, 0);
    lens.layers.enable(DETAILS_LAYER);

    const ownCharacter = poseOwnCharacter(own, 0, lens.position);
    // What's only right from our eyes, and the camera itself
    const hidden = [
      ride?.vehicle.group,
      ownPointer?.group,
      floorMirror.mirror,
      wallMirror.mirror,
      tripods.group
    ].filter((object) => object?.visible === true) as THREE.Object3D[];
    for (const object of hidden) object.visible = false;
    ownCharacter.group.visible = ownVanishing <= 0;

    // On our own canvas, where its colors and edges are the best. The next frame covers it
    const size = renderer.getSize(new THREE.Vector2());
    const pixelRatio = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    scene.updateMatrixWorld();
    renderer.render(scene, lens);
    const { canvas: picture, context } = newCanvas(width, height);
    context.drawImage(renderer.domElement, 0, 0);
    signPhoto(context, new Date());
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(size.x, size.y, false);
    ownCharacter.group.visible = false;
    for (const object of hidden) object.visible = true;
    renderer.render(scene, camera);

    const view = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)
    );
    const isSeen = ({ group }: { group: THREE.Group }) => {
      const chest = group.position.clone().setY(group.position.y + 1.1);
      return chest.distanceTo(lens.position) < PHOTO_DISTANCE && view.containsPoint(chest);
    };
    const people = [...characters]
      .filter(([, { group, pose }]) => group.visible && pose.place === null && isSeen({ group }))
      .map(([id]) => id);
    return { canvas: picture, people };
  }

  /** Draws what someone sees on one of the screens of the LAN party */
  function updateScreens(now: number) {
    if (now - screenDrawnAt < SCREEN_MS || tvView > 0 || cinema.group.visible || !seesScreens())
      return;
    screenDrawnAt = now;

    const watched = [...characters.values()].slice(0, house.screens.length);
    house.screens.forEach((screen, i) => {
      if (i >= watched.length) screen.show(null, '');
    });
    const own = callbacks.ownMember();
    if (watched.length === 0 || !own) return;
    nextScreen = (nextScreen + 1) % watched.length;
    const screen = house.screens[nextScreen];
    const { group, pose, username } = watched[nextScreen];
    if (pose.place !== null && !rooms.has(pose.place)) {
      // Only the rooms near us are built
      const owner = content?.doors.find(({ userId }) => userId === pose.place)?.member.username;
      screen.show(null, `${username} · in ${owner ?? 'someone'}'s room`);
      return;
    }

    // Only drawn around who is in it
    if (pose.place === null && isInTrain(group.position)) {
      screen.show(null, `${username} · on the train`);
      return;
    }

    // Details are most of what there is to see in a room, too small in the hall
    const floor = floorAt(group.position) ?? 'museum';
    if (pose.place === null && floor !== 'bedrooms') screenCamera.layers.disable(DETAILS_LAYER);
    else screenCamera.layers.enable(DETAILS_LAYER);
    if (floor === 'bedrooms') upstairs.update(now / 1000, group.position);

    if (!pictures[nextScreen]) {
      const { width, height } = SCREEN_PIXELS;
      pictures[nextScreen] = new THREE.WebGLRenderTarget(width, height);
      usePageColors(pictures[nextScreen]);
    }
    const picture = pictures[nextScreen];
    drawSeenBy(
      watched[nextScreen],
      screenCamera,
      picture,
      house.screens.map((other) => other.screen),
      floor
    );
    screen.show(picture.texture, username);
  }

  /** `screens` can't show themselves. `floor` is where they are, null when it's the one we're on */
  function drawSeenBy(
    { group, pose }: { group: THREE.Group; pose: Pose },
    lens: THREE.PerspectiveCamera,
    picture: THREE.WebGLRenderTarget,
    screens: THREE.Object3D[],
    floor: Floor | null = null
  ) {
    const own = callbacks.ownMember();
    if (!own) return;
    const ownCharacter = poseOwnCharacter(own, 0, group.position);
    const vehicle = pose.vehicle == null ? undefined : VEHICLES[pose.vehicle];
    const eyeHeight = vehicle?.eyeHeight ?? EYE_HEIGHT;
    lens.position.copy(group.position);
    lens.position.y += eyeHeight - (pose.is_crouching ? CROUCH_DEPTH : 0);
    lens.rotation.set(pose.pitch, group.rotation.y, 0);
    // They don't see themselves
    const hidden = [group, ride?.vehicle.group, ownPointer?.group, floorMirror.mirror].filter(
      (object) => object?.visible === true
    ) as THREE.Object3D[];
    hidden.push(...screens.filter(({ visible }) => visible));
    for (const object of hidden) object.visible = false;
    ownCharacter.group.visible = ownVanishing <= 0;
    renderer.setRenderTarget(picture);
    const giveLightsBack = floor && borrowLights();
    if (floor) {
      light(floor, group.position);
      upstairs.group.updateMatrixWorld();
    }
    renderer.render(scene, lens);
    giveLightsBack?.();
    renderer.setRenderTarget(null);
    for (const object of hidden) object.visible = true;
    ownCharacter.group.visible = false;
  }

  function removeCharacter(group: THREE.Group) {
    scene.remove(group);
    disposeGroup(group, new Set(textures.values()));
  }

  let sentPose = '';
  let sentAt = 0;
  /** On a chair, only our head would turn that far */
  function bodyYaw() {
    // We look around ourselves, not with our body
    if (ownAct) return ownAct.yaw;
    if (!ownChair) return visitor.yaw;
    const { yaw } = ownChair.chair;
    return yaw + THREE.MathUtils.clamp(angleBetween(yaw, visitor.yaw), -0.6, 0.6);
  }

  function sendPose(now: number) {
    if (now - sentAt < POSE_MS || hall.doors.size === 0) return;
    const round = (value: number) => Math.round(value * 100) / 100;
    const doorGroup = insideId ? hall.doors.get(insideId)?.group : undefined;
    const position = doorGroup
      ? doorGroup.worldToLocal(visitor.position.clone())
      : visitor.position.clone();
    if (doorGroup) position.z += PASSAGE_LENGTH;
    const isAtDesk = isWriting && doorGroup !== undefined;
    if (ownSeat) position.set(ownSeat.x, 0, ownSeat.z);
    if (ownBed) position.set(ownBed.x, 0, ownBed.z);
    let point: Pose['point'] = null;
    if (pointing) {
      const at = doorGroup ? doorGroup.worldToLocal(pointing.at.clone()) : pointing.at;
      point = [round(at.x), round(at.y), round(at.z + (doorGroup ? PASSAGE_LENGTH : 0))];
    }
    const pose: Pose = {
      place: doorGroup ? insideId : null,
      x: round(isAtDesk ? DESK_FRONT.x : position.x),
      // Above their back
      y: isAtDesk
        ? 0
        : round(
            ownBed
              ? ownBed.y + 0.12
              : (ownChair?.chair ?? ownSeat)
                ? (ownChair?.chair ?? ownSeat)!.height - SEAT_HEIGHT
                : jump.height
          ),
      z: round(isAtDesk ? DESK_FRONT.z : position.z),
      yaw: round(
        isAtDesk
          ? DESK_SPOT.rotationY
          : (ownBed?.yaw ?? (ride ? ride.heading + spin() : bodyYaw())) -
              (doorGroup?.rotation.y ?? 0)
      ),
      pitch: round(visitor.pitch),
      door: ownDoorId,
      is_writing: isAtDesk,
      is_crouching: !isAtDesk && isCrouching(),
      accessories: settings.accessories,
      vehicle: ride?.index ?? null,
      point,
      seat: ownSeat?.seat ?? null,
      going_to: elevatorRide.goingTo && FLOORS.indexOf(elevatorRide.goingTo),
      rest: ownBed?.rest ?? null,
      act: ownAct?.index ?? null
    };
    const json = JSON.stringify(pose);
    if (json === sentPose) return;
    sentPose = json;
    sentAt = now;
    callbacks.onmove(pose);
  }

  function updateInside() {
    const isBehind = (userId: string) => {
      const position = fromDoor(userId, visitor.position);
      const room = rooms.get(userId);
      return (
        position !== null &&
        room !== undefined &&
        // Not in the room behind it
        position.z > -PASSAGE_LENGTH - room.depth &&
        position.z < -PASSAGE_LENGTH / 2 &&
        // In a room we can be next to the door, but we come in through it
        (userId === insideId || Math.abs(position.x) <= DOOR_WIDTH / 2)
      );
    };
    const { x, z } = visitor.position;
    const candidates = canStandOnFloors(areas, x, z) ? [] : [...rooms.keys()];
    const nowInside =
      insideId !== null && isBehind(insideId) ? insideId : (candidates.find(isBehind) ?? null);
    if (nowInside === insideId) return;
    insideId = nowInside;
    callbacks.onenter(insideId);
  }

  // What we do with our whole body, until we walk away. We face the same way meanwhile
  let ownAct: { index: number; yaw: number; age: number } | null = null;
  // From 0, our own eyes, to 1, a few steps away
  let actView = 0;
  let actSide = 0;
  let actDistance = 0;
  // Of our body
  const actMiddle = new THREE.Vector3();

  const canAct = () =>
    !ride &&
    !ownBed &&
    !isWatching &&
    !isWriting &&
    !isPlaying() &&
    !isSwimming &&
    !isOnGrid &&
    !attraction &&
    !isInLaser() &&
    fallAge === null &&
    jump.speed === 0 &&
    !isCrouching();

  /** Ends with the first step, a jump, or anything else to do */
  function updateAct(seconds: number) {
    if (!ownAct) return;
    ownAct.age += seconds;
    const [right, forward] = moveKeys();
    const isWalking = right !== 0 || forward !== 0 || path.length > 0;
    const isOver = ownAct.age > (ACTS[ownAct.index].seconds ?? Infinity);
    if (isOver || isWalking || ownChair || !canAct()) ownAct = null;
  }

  const behind = (yaw: number, pitch: number) =>
    new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    );
  /** How far the camera can go from us, before a wall or furniture */
  function roomTowards(direction: THREE.Vector3) {
    let distance = 0;
    while (distance < ACT_DISTANCE) {
      const next = actMiddle.clone().addScaledVector(direction, distance + 0.2);
      const isInside = topsAt(next).some(
        ({ bottom, top }) => bottom < next.y && next.y < top + 0.2
      );
      if (isInside || !canStand(next.x, next.z)) break;
      distance += 0.2;
    }
    return distance;
  }

  function updateActView(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / ACT_VIEW_SECONDS;
    const isSeen = ownAct !== null && settings.seesActs;
    const before = actView;
    actView = THREE.MathUtils.clamp(actView + (isSeen ? change : -change), 0, 1);
    if (actView === 0) return;
    if (ownAct) {
      const { yaw, index } = ownAct;
      const { middle = 0, eyes = EYE_HEIGHT } = ACTS[index];
      const { x, z } = visitor.position;
      const y = jump.height + eyes * 0.65;
      actMiddle.set(x - Math.sin(yaw) * middle, y, z - Math.cos(yaw) * middle);
      if (before === 0) {
        const rooms = ACT_SIDES.map((side) => roomTowards(behind(yaw + side, 0)));
        const enough = Math.min(2.2, Math.max(...rooms));
        actSide = ACT_SIDES[rooms.findIndex((room) => room >= enough)];
        actDistance = ACT_DISTANCE;
      }
    }
    const share = THREE.MathUtils.smoothstep(actView, 0, 1);
    const yaw = visitor.yaw + actSide * share;
    // From higher when we're on the floor
    const above = actMiddle.y - jump.height < 0.8 ? 0.45 : 0.15;
    const seenFrom = THREE.MathUtils.clamp(visitor.pitch - above, -1.2, 0.3);
    const pitch = THREE.MathUtils.lerp(visitor.pitch, seenFrom, share);
    const direction = behind(yaw, pitch);
    const room = roomTowards(direction);
    // Never through a wall, and back without a jump
    actDistance = Math.min(room, actDistance + (room - actDistance) * (1 - Math.exp(-6 * seconds)));
    const seen = actMiddle.clone().addScaledVector(direction, actDistance);
    seen.y = THREE.MathUtils.clamp(seen.y, jump.height + 0.2, jump.height + 2.6);
    camera.position.lerp(seen, share);
    camera.rotation.set(pitch, yaw, 0);
  }

  function updateCamera(seconds: number) {
    const change = reducedMotion.matches ? 1 : seconds / DESK_VIEW_SECONDS;
    const room = insideId === null ? undefined : rooms.get(insideId);
    const isAtDesk = isWriting && room !== undefined;
    deskView = THREE.MathUtils.clamp(deskView + (isAtDesk ? change : -change), 0, 1);
    camera.position.copy(visitor.position);
    const sittingHeight = ownChair && EYE_HEIGHT - 0.2 + ownChair.chair.height - SEAT_HEIGHT;
    const actHeight = ownAct && ACTS[ownAct.index].eyes;
    const eyeHeight = ride
      ? VEHICLES[ride.index].eyeHeight
      : (sittingHeight ?? actHeight ?? EYE_HEIGHT);
    const rise = reducedMotion.matches ? 1 : 1 - Math.exp(-10 * seconds);
    extraHeight += (eyeHeight - EYE_HEIGHT - extraHeight) * rise;
    camera.position.y += extraHeight + jump.height - crouch * CROUCH_DEPTH;
    const knock = boxing.eye();
    camera.position.y -= knock.drop;
    camera.rotation.set(visitor.pitch + knock.pitch, visitor.yaw, knock.roll);
    const share = THREE.MathUtils.smoothstep(deskView, 0, 1);
    // The desk is always seen the same: its parchment has to fit above the panel
    const extraFov = camera.aspect < 1 ? PORTRAIT_EXTRA_FOV : 0;
    const deskFov = DEFAULT_SETTINGS.fov + extraFov;
    camera.fov = THREE.MathUtils.lerp(settings.fov + extraFov, deskFov, share);
    if (scope !== null) camera.fov = ZOOMS[scope].fov;
    camera.near = jump.height > 6 ? HIGH_NEAR : NEAR;
    camera.updateProjectionMatrix();
    updateActView(seconds);
    updateTvView(seconds);
    updateDartsView(seconds);
    updateArcadeView(seconds);
    updateTableView(seconds);
    if (deskView === 0 || !room) return;

    // Far enough to see the whole parchment, whose lower half would be behind the panel
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(deskFov / 2)) * camera.aspect;
    const distance = Math.max(0.8, 0.5 / halfWidth);
    const eye = room.desk.group.localToWorld(
      new THREE.Vector3(-0.05, 0.95 + distance * 0.85, 0.2 + distance * 0.5)
    );
    const look = room.desk.group
      .localToWorld(new THREE.Vector3(-0.05, 0.95, distance * 0.22))
      .sub(eye);
    const pitch = Math.asin(look.y / look.length());
    camera.position.lerp(eye, share);
    camera.rotation.set(
      THREE.MathUtils.lerp(visitor.pitch, pitch, share),
      visitor.yaw + angleBetween(visitor.yaw, Math.atan2(-look.x, -look.z)) * share,
      0
    );
  }

  /** Until the screen of the TV is right behind Twitch's player */
  type Person = Pick<ReturnType<typeof createCharacter>, 'group' | 'watch' | 'showEmote'>;

  /** On the couches of the TV we watch, by seat. Everyone sees them in the same order */
  function watchers(): {
    userId: string;
    username: string;
    seat: number;
    person: Person;
    isAsleep?: boolean;
  }[] {
    const own = callbacks.own();
    return [
      ...(own && isWatching && ownCharacter
        ? [
            {
              userId: own.member.user_id,
              username: own.member.username,
              // After everyone
              seat: ownSeat?.seat ?? Infinity,
              person: ownCharacter
            }
          ]
        : []),
      ...[...characters.values()].flatMap((person) =>
        person.pose.seat != null && tvOfSeat(person.pose.seat) === watchedTv
          ? [{ userId: person.userId, username: person.username, seat: person.pose.seat, person }]
          : []
      ),
      ...callbacks.loungers().flatMap((lounger) => {
        const { user_id, username } = lounger.member;
        const person = seated.get(user_id);
        return person && tvOfSeat(lounger.seat) === watchedTv
          ? [{ userId: user_id, username, seat: lounger.seat, person, isAsleep: isAsleep(lounger) }]
          : [];
      })
    ].toSorted((a, b) => a.seat - b.seat);
  }

  /** Back where the others see them, until `updateAudience` */
  function leaveAudience() {
    for (const { person, yaw } of inAudience) {
      person.group.rotation.y = yaw;
      person.group.matrixAutoUpdate = true;
    }
  }

  function updateAudience(seconds: number) {
    const own = callbacks.own();
    if (own) {
      // While we walk only mirrors and cameras see them above our head
      const { emote, said } = own;
      own.emote = own.said = null;
      if (isWatching) {
        const character = getOwnCharacter(own.member);
        if (emote) character.showEmote(emote);
        if (said !== null) character.say(shorten(said));
        if (emote) reactFromCouch(own.member.user_id, emote);
        if (said) lookAt(own.member.user_id);
      } else if (emote && emote !== VANISH) ownCharacter?.showEmote(emote);
    }

    const { clientWidth: width, clientHeight: height } = canvas;
    const { audience: rect, fits, column } = layoutNow();
    // While the camera is nearly there
    const isShown = tvView > 0.5 && fits;
    const people = isShown ? watchers() : [];
    const present = new Set(people.map(({ person }) => person));
    for (const { person } of inAudience) if (!present.has(person)) person.watch(null);
    inAudience = people.map(({ person }) => ({
      person,
      yaw: person.group.rotation.y
    }));
    audience.group.visible = isShown;
    // Before the cinema dims them
    const floor = floorAt(visitor.position) ?? 'museum';
    if (isOnRide(visitor.position)) lightRide(timetable(trainTime()).place);
    else light(floor, visitor.position);
    if (floor === 'museum') hangArts();
    if (floor === 'bedrooms') {
      upstairs.update(reducedMotion.matches ? 0 : performance.now() / 1000, visitor.position);
    }
    const { x, z } = visitor.position;
    moodLights.update(
      seconds,
      reducedMotion.matches ? 0 : performance.now() / 1000,
      callbacks.mood(),
      floor === 'house' && insideId === null && !isOnRide(visitor.position) ? loungeShare(x, z) : 0,
      { sky, sun, lamps: house.lamps },
      cinema.group.visible,
      reducedMotion.matches
    );
    const isSeated = isShown && isWatching;
    // A live stream is for the whole room
    const streamLight = stream.light();
    const tv = !isSeated && streamLight ? TVS[0].place : watchedPlace;
    cinema.update(seconds, {
      isDark:
        (settings.hasCinemaLights || (isSeated && column !== null)) &&
        (isSeated ? onTvAt(watchedTv) !== null : streamLight !== null && insideId === null),
      isTheater: column !== null,
      tv,
      eye: isSeated ? tvEye : null,
      closeness: closenessTo(tv, visitor.position.x, visitor.position.z),
      picture: tv === TVS[0].place ? streamLight : null,
      // Right away when we left its floor
      isStill: reducedMotion.matches || floor !== floorAt(tv)
    });
    if (ownCharacter) ownCharacter.group.visible = false;
    if (!isShown) {
      audience.stopEffect();
      endPass();
      return;
    }

    if (ownCharacter && isWatching) {
      ownCharacter.wear(settings.accessories);
      ownCharacter.ride(null, null);
      ownCharacter.speak(callbacks.isTalking());
      ownCharacter.update(seconds, {
        speed: 0,
        pitch: 0,
        isWriting: false,
        isCrouching: false,
        isSitting: true,
        isTvOn: onTvAt(watchedTv) !== null,
        point: null
      });
    }
    audience.update(seconds);
    audience.layOut(
      people.length,
      rect,
      { width, height },
      {
        eye: tvEye,
        // Closer to small ones, which are watched from closer
        distance: (AUDIENCE_DISTANCE * watchedPlace.height) / TVS[0].place.height,
        fov: camera.fov,
        risen: THREE.MathUtils.smoothstep(tvView, 0.5, 1)
      }
    );
    const isLooking = looked !== null && performance.now() - looked.at < GAZE_MS;
    const spoke = isLooking ? people.findIndex(({ userId }) => userId === looked?.userId) : -1;
    people.forEach(({ person, isAsleep }, i) => {
      const cheer = isAsleep ? 0 : audience.cheer(i);
      audience.seat(person.group, i, cheer);
      person.watch({
        gaze: spoke === -1 ? 0 : audience.gaze(i, spoke),
        cheer,
        room: audience.roomAt(i)
      });
    });
    deliver(people, seconds);
    // Not while they walk past the real TV
    for (const cook of cooks()) {
      if (column && cook.group.matrixAutoUpdate) cook.group.visible = false;
    }
  }

  const cookOf = (cook: Cook) =>
    ({
      bossman,
      sal: { group: pizzeria.sal, watch: pizzeria.watch },
      butler
    })[cook];
  const cooks = () => COOKS.flatMap(({ cook }) => cookOf(cook) ?? []);

  /** Back where the others see them */
  function endPass() {
    if (pass) cookOf(pass.cook)?.watch(null);
    pass = null;
    for (const { group } of cooks()) group.matrixAutoUpdate = true;
    pizzeria.sal.visible = true;
  }

  /** Whoever brings an order to someone on this couch squeezes past the others, once */
  function deliver(people: ReturnType<typeof watchers>, seconds: number) {
    const first = callbacks.orders()?.queue[0];
    const isComing = errandDoing === 'bringing' || errandDoing === 'serving';
    if (!pass && first && isComing) {
      const { cook } = dishOf(first);
      const at = cookOf(cook)?.group.position;
      const isClose =
        at && Math.hypot(at.x - watchedPlace.x, at.z - watchedPlace.z) < PASS_DISTANCE;
      if (isClose) pass = { cook, order: first, way: -1, heldFor: 0 };
    }
    const userId = pass?.order.member.user_id;
    const index = people.findIndex((one) => one.userId === userId);
    const cook = pass && cookOf(pass.cook);
    if (!pass || !cook || index === -1 || pass.way >= 1) return endPass();
    if (pass.way < 0) {
      pass.way = Math.min(pass.way + seconds / PASS_SECONDS, 0);
      if (pass.way === 0) people[index].person.showEmote(emojiOf(pass.cook));
    } else if (first?.number !== pass.order.number) {
      pass.heldFor += seconds;
      if (pass.heldFor > SERVED_SECONDS) pass.way += seconds / PASS_SECONDS;
    }
    cook.watch({ gaze: 0, cheer: 0, room: audience.walkPast(cook.group, index, pass.way) });
  }
  const emojiOf = (cook: Cook) => COOKS.find((one) => one.cook === cook)!.emoji;

  const lookAt = (userId: string) => (looked = { userId, at: performance.now() });
  const shorten = (text: string) =>
    text.length > MAX_AUDIENCE_CHARS ? `${text.slice(0, MAX_AUDIENCE_CHARS)}…` : text;

  /** Someone on the couches, maybe not the only one */
  function reactFromCouch(userId: string, emoji: string) {
    const watching = callbacks.others().filter(({ pose }) => watchesWithUs(pose.seat)).length;
    const isCrowd = crowd.react(emoji, userId, watching + Number(isWatching), performance.now());
    if (isCrowd && tvView > 0.5 && !reducedMotion.matches) audience.start(emoji);
  }

  function layoutNow() {
    return watchLayout(
      canvas.clientWidth,
      canvas.clientHeight,
      watchOptions(settings, callbacks.screens()[watchedTv])
    );
  }

  function updateTvView(seconds: number) {
    const before = tvView;
    const change = reducedMotion.matches ? 1 : seconds / TV_VIEW_SECONDS;
    tvView = THREE.MathUtils.clamp(tvView + (isWatching ? change : -change), 0, 1);
    if (tvView === 1 && before < 1) callbacks.onwatch(watchedTv);
    if (tvView === 0) return;
    watchedPlace = placeOfTv(watchedTv) ?? watchedPlace;
    const { clientWidth, clientHeight } = canvas;
    const { player: rect } = layoutNow();
    const tv = watchedPlace;
    const metersPerPixel = tv.height / rect.height;
    const above = clientHeight / 2 - (rect.top + rect.height / 2);
    const beside = clientWidth / 2 - (rect.left + rect.width / 2);
    const distance =
      (clientHeight * metersPerPixel) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const eye = new THREE.Vector3(beside * metersPerPixel, -above * metersPerPixel, distance);
    aroundTv.position.set(tv.x, tv.y, tv.z);
    aroundTv.rotation.y = tv.rotationY;
    aroundTv.updateMatrixWorld();
    const share = THREE.MathUtils.smoothstep(tvView, 0, 1);
    tvEye = eye;
    camera.position.lerp(aroundTv.localToWorld(eye.clone()), share);
    camera.rotation.set(
      visitor.pitch * (1 - share),
      visitor.yaw + angleBetween(visitor.yaw, tv.rotationY) * share,
      0
    );
  }

  const resizeObserver = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    floorMirror.setSize(clientWidth * MIRROR_SCALE, clientHeight * MIRROR_SCALE);
    wallMirror.setSize(clientWidth * WALL_MIRROR_SCALE, clientHeight * WALL_MIRROR_SCALE);
    camera.aspect = clientWidth / clientHeight;
  });
  resizeObserver.observe(canvas);

  const ownVelocity = new THREE.Vector3();
  let lastFrame = performance.now();
  renderer.setAnimationLoop((now) => {
    // Capped: a tab coming back from the background shouldn't jump across the room
    const seconds = Math.max(0, Math.min((now - lastFrame) / 1000, 0.1));
    lastFrame = now;
    updateRooms(now, seconds);
    updateDoors(seconds);
    const before = visitor.position.clone();
    updateDarts(seconds);
    updateArcade(seconds);
    updateTables(seconds);
    updateBoxing(seconds);
    updateLaser();
    updateStage(seconds, now);
    updateInstruments(seconds);
    updateWhiteboard(now);
    updateEasel();
    ideaBoard.show(callbacks.ideas());
    resolutionBoard.show(callbacks.resolutions());
    chores.show(callbacks.chores(), bedrooms);
    eventBoard.show(callbacks.events() ?? [], Date.now() / 1000);
    const slopLines = slopBoard ? slopSign(callbacks.slop(), slopNow() / 1000) : null;
    marquee.update(callbacks.movieNights(), Date.now(), now, slopLines);
    updateSlop(seconds);
    updateChair();
    updateRace(now);
    updateTouches(seconds);
    const isFree = !isWriting && !isWatching && !isPlaying() && !ownBed;
    updateAttraction(seconds);
    updateRunner(fallAge !== null);
    if (runner) run(seconds, isFree);
    else if (isFree && fallAge === null && !isOnGrid && !attraction) walk(seconds);
    if (seconds > 0) {
      ownVelocity.subVectors(visitor.position, before).divideScalar(seconds);
      // They traveled
      if (ownVelocity.length() > 20) ownVelocity.setScalar(0);
    }
    updateSwimming();
    updateRide(before, seconds);
    updateReflections(seconds);
    updateMapBoard();
    house.update(reducedMotion.matches ? 0 : now, positions());
    if (swarmed && swarmed.until < performance.now()) swarmed = null;
    slopDecor?.swarmTo(swarmed && placeInHouse(swarmed.userId));
    decor?.update(reducedMotion.matches ? 0 : now / 1000, positions());
    museumHub.update(reducedMotion.matches ? 0 : now / 1000, []);
    arenaShell.update(reducedMotion.matches ? 0 : now / 1000);
    updateScope();
    // Also with less motion: people stand on it
    parkour.update(Date.now() / 1000);
    showClimbers();
    city.update(reducedMotion.matches ? 0 : Date.now() / 1000, cityNews());
    updatePointing(seconds);
    if (seconds > 0) speed = before.distanceTo(visitor.position) / seconds;
    updateElevator(seconds, now);
    updateTrain();
    updateHeight(seconds);
    updateAct(seconds);
    updateDoing(seconds);
    updateTrivia(seconds);
    updateInside();
    updatePlace();
    sendPose(now);
    updateCamera(seconds);
    updateBedView(seconds);
    updateSnacking(seconds, now);
    updateVanished(seconds);
    leaveAudience();
    updateCharacters(seconds);
    boxing.update(seconds, now / 1000);
    laser.update(seconds, reducedMotion.matches ? 0 : now / 1000, camera, {
      yaw: visitor.yaw,
      feet: jump.height
    });
    updateLounge(seconds);
    updateBossman(seconds);
    updateAudience(seconds);
    // Those who watch the TV with us are where we see them, on the couch in front of us
    const people = [...characters].map(([id, { group }]) => [id, group.position] as const);
    callbacks.onhear({ position: camera.position, yaw: camera.rotation.y }, new Map(people));
    updateNewYear(seconds);
    updateSecrets(seconds);
    pets.update(seconds, {
      now: performance.now(),
      follows: callbacks.pets() ?? new Map(),
      placeOf(id) {
        const own = id === callbacks.ownId();
        const place = positions().find((person) => person.id === (own ? null : id));
        return place && floorAt(place) === 'house' ? place : null;
      },
      own: visitor.position,
      lastSaid: callbacks.lastSaid(),
      catFollowsUs: secrets.catFollowsUs() && floorAt(visitor.position) === 'house',
      dogWalker: callbacks.chores()?.doing.find(({ kind }) => kind === 'walk')?.id ?? null,
      pigeonNods: secrets.pigeonNods()
    });
    updateErrand();
    shop.update(reducedMotion.matches ? 0 : now / 1000, []);
    for (const jukebox of jukeboxes)
      jukebox.update(reducedMotion.matches ? 0 : now / 1000, callbacks.music());
    speakers.update(now / 1000, !reducedMotion.matches && callbacks.music() !== null);
    updateTripods();
    updatePool(seconds, now);
    pub.update(seconds, reducedMotion.matches ? 0 : now, visitor.position);
    pizzeria.update(
      seconds,
      reducedMotion.matches ? 0 : now,
      positions(),
      bringOrders('sal', seconds, KITCHENS.sal.counter.at, pizzeria.say)
    );
    const salAnswer = callbacks.takeSalAnswer();
    if (salAnswer) pizzeria.say(salAnswer);
    updateOwnDoner();
    for (const [userId, { desk, figures }] of rooms) {
      const isOurs = isWriting && userId === insideId;
      const writer = isOurs ? 'us' : writingIn.has(userId) ? 'someone else' : null;
      desk.update(seconds, writer, reducedMotion.matches);
      if (reducedMotion.matches) continue;
      figures.forEach((figure, i) => {
        figure.rotation.y = (now / 1000 / STATUE_TURN_SECONDS) * 2 * Math.PI + i;
      });
    }
    updateCursor(now);
    // Once, instead of each time something is drawn
    scene.updateMatrixWorld();
    updateScreens(now);
    updateLeaderCam(now);
    updateWallMirror();
    floorMirror.draw(renderer, scene, camera);
    showOwnBody(seconds);
    cableScreen.open(camera);
    renderer.render(scene, camera);
    cableScreen.close();
    hideOwnBody();
  });

  return {
    show,
    takePhoto,
    /** To the platform we're on, or not anymore */
    callTrain,
    /** By index in `ACTS`. False when it can't be done here */
    act(index: number): boolean {
      const { canHold } = ACTS[index];
      // It takes both hands, or a seat
      if (ownInstrument() !== null && (!canHold || ownChair)) return false;
      if (!canAct()) return false;
      leaveChair();
      path = [];
      ownAct = { index, yaw: ownAct?.yaw ?? visitor.yaw, age: 0 };
      return true;
    },
    /** Whether there was something to stop */
    stopActing() {
      const wasActing = ownAct !== null;
      ownAct = null;
      return wasActing;
    },
    /** Once */
    showArts(arts: Art[]) {
      artsToHang = arts;
    },
    /** `slop` is what else hangs in the house, on the day of the Slop-Off */
    showStarboard(posts: StarboardPost[], slop: StarboardPost[]) {
      starboardPosts = new Map(posts.map((post) => [post.id, post]));
      reel?.setPosts({ starboard: posts });
      house.group.remove(gallery);
      disposeGroup(gallery, new Set(textures.values()));
      gallery = buildGallery(posts, slop, loadTexture);
      if (slop.length > 0) gallery.add(buildHeldPictures(slop, loadTexture));
      house.group.add(gallery);
      upstairs.setPosts(posts);
    },
    /** By the butler, wherever he is */
    announce: (line: string) => butler.say(line),
    /** On the poster of the bank */
    showWanted: mall.showWanted,
    /** Open at a page, or at its cover */
    showCookbook(post: FoodPost | null) {
      house.group.remove(cookbook);
      disposeGroup(cookbook, new Set(textures.values()));
      cookbook = buildCookbook(post, loadTexture);
      house.group.add(cookbook);
    },
    showFood(posts: FoodPost[]) {
      reel?.setPosts({ food: posts });
      house.group.remove(food);
      disposeGroup(food, new Set(textures.values()));
      food = buildFood(posts, loadTexture);
      house.group.add(food);
    },
    showBedrooms(newBedrooms: Bedrooms) {
      bedrooms = newBedrooms;
      const before = upstairs.count;
      upstairs.show(bedrooms);
      chairs = [...HOUSE_CHAIRS, ...bedroomChairs(bedrooms)];
      mirrors = [...HOUSE_MIRRORS, ...bedroomMirrors(bedrooms)];
      // It's gone, maybe with the room
      if (isWatching && !placeOfTv(watchedTv)) standUp();
      bedroomThings = Object.entries(bedrooms).flatMap(([number, bedroom]) =>
        bedroomFurniture(Number(number), bedroom)
      );
      if (upstairs.count === before) return;
      updateAreas();
      const { x, z } = visitor.position;
      // The end of the corridor went away with us in it
      if (floorAt(visitor.position) === 'bedrooms' && !canStand(x, z)) arrive('bedrooms');
    },
    /** In the ring: a punch, or a try to get up */
    box,
    /** For fingers */
    holdLaser(isHeld: boolean) {
      if (isHeld) laser.press(camera);
      else laser.release();
    },
    laserGauges: laser.gauges,
    /** Of the bowling, in front of us */
    /** Same for the slot machines, only the free ones */
    closestMachine: () => casino.closestMachine(visitor.position.x, visitor.position.z),
    closestLane: () => bowling.laneAt(visitor.position.x, visitor.position.z),
    /** In the elevator */
    goTo: (floor: Floor) => elevatorRide.press(visitor.position, floor),
    setSettings(newSettings: Settings) {
      settings = newSettings;
      // Races have their own
      if (!ride || ride.index === settings.vehicle || isOnGrid || ownDrive) return;
      const { heading } = ride;
      getOff();
      getOn();
      if (ride) (ride as { heading: number }).heading = heading;
    },
    toggleVehicle() {
      if (ride) getOff();
      else getOn();
    },
    /** What the quill writes, by whose room it's in */
    setDrafts(newDrafts: Record<string, string>) {
      for (const [userId, { desk }] of rooms) {
        const draft = newDrafts[userId] ?? '';
        if (draft !== (drafts[userId] ?? '')) desk.setDraft(draft);
      }
      drafts = newDrafts;
    },
    setMouseLook: look.setMode,
    setWriting(writing: boolean) {
      isWriting = writing;
    },
    playArcade,
    leaveArcade,
    touch,
    askButler,
    /** The button of `Reach.thing` */
    useThing: secrets.act,
    /** We wrote that, or sent that emote */
    heardUs: secrets.heard,
    sawUs: secrets.emoted,
    unlockCloset: secrets.unlockCloset,
    foundStar: secrets.foundStar,
    /** Who of the ones who answer can hear us, the closest first */
    hostsNear(): Host[] {
      if (insideId !== null) return [];
      const hosts: [Host, THREE.Object3D | undefined][] = [
        ['butler', butler.group],
        ['bossman', bossman?.group],
        ['sal', pizzeria.sal]
      ];
      return hosts
        .map(([host, group]) => ({
          host,
          distance: group
            ? Math.hypot(
                group.position.x - visitor.position.x,
                group.position.z - visitor.position.z
              )
            : Infinity
        }))
        .filter(({ distance }) => distance < HEARING_DISTANCE)
        .toSorted((a, b) => a.distance - b.distance)
        .map(({ host }) => host);
    },
    pet: petIt,
    useBinoculars,
    putBinocularsDown: () => (scope = null),
    throwItem,
    /** Also of the parkour. Null when we do neither */
    lapTime: () => (ride ? lapTime : ownClimb.read(performance.now())),
    /** Of our kart, in meters per second. Null on foot and on other vehicles */
    kartSpeed: () =>
      ride?.index === KART ? { speed: ride.speed, isBoosted: boostLeft > 0 } : null,
    /** For how long we drive our kart the wrong way, in milliseconds. Null when we don't */
    wrongWayFor() {
      const ms = wrongWaySince === null ? 0 : performance.now() - wrongWaySince - WRONG_WAY_MS;
      return ms > 0 ? ms : null;
    },
    /** Along the ground, in meters per second, and how many hops in time. Null when we're not on it */
    backToLedge,
    parkourSpeed: () =>
      runner && isOnParkour
        ? {
            height: jump.height,
            speed: Math.hypot(runner.vx, runner.vz),
            isBoosted: runner.hops > 0
          }
        : null,
    lieDown,
    getUp,
    playInstrument,
    /** Someone's arms move, or ours when it's null */
    showNote(id: number | null) {
      if (id === null) playedNoteAgo = 0;
      (id === null ? ownCharacter : characters.get(id))?.playNote();
    },
    /** The button for touch screens */
    holdTable(isHeld: boolean) {
      const table = playedTable();
      if (table) tables[table][isHeld ? 'press' : 'release']();
    },
    /** By user */
    showPlushies: (players: ClawPlayers) => upstairs.setPlushies(players),
    showCapsules: (capsules: Mall['capsules']) => upstairs.setCapsules(capsules),
    travel(to: Destination) {
      standUp();
      getUp();
      ownChair = null;
      leaveArcade();
      path = [];
      ownDoorId = null;
      pointing = null;
      getOff();
      if ('floor' in to) return arrive(to.floor);
      if ('bedroom' in to) return arriveInBedroom(to.bedroom, to.isFacingDoor);
      if ('zone' in to) return arriveInZone(to.zone);
      const doorGroup = hall.doors.get(to.userId)?.group;
      if (!doorGroup) return arrive('museum');
      // Within reach of the door
      const inFront = new THREE.Vector3(0, EYE_HEIGHT, DOOR_REACH - 0.2);
      visitor.position.copy(doorGroup.localToWorld(inFront));
      visitor.yaw = doorGroup.rotation.y;
      visitor.pitch = 0;
    },
    positions,
    /** For the phone. Us, right now */
    own: () => ({ x: visitor.position.x, z: visitor.position.z, yaw: visitor.yaw }),
    /** Who works here, for its map */
    staff: () =>
      [
        { name: 'Sir Globington', emoji: '🎩', group: butler.group },
        { name: 'The bossman', emoji: '🥙', group: bossman?.group },
        { name: 'Sal', emoji: '🍕', group: pizzeria.sal }
      ].flatMap(({ name, emoji, group }) =>
        group ? [{ name, emoji, x: group.position.x, z: group.position.z }] : []
      ),
    errandDoing: () => errandDoing,
    donerCustomer: () => pickCustomer(visitor.position, customers()),
    /** The live stream of the first TV, for our phone */
    streamSource: stream.source,
    streamProblem: stream.problem,
    sip,
    takeSlice,
    takePopcorn,
    climb,
    takeChair: () => takeChair(),
    leaveChair,
    sitDown: () => sitDown(closeTv()),
    vanish,
    /** Those of the Slop-Off, around that one for a while */
    swarm(userId: string) {
      swarmed = { userId, until: performance.now() + SWARM_SECONDS * 1000 };
    },
    orderDrink: () => orderDrink(pumpAt(visitor.position)),
    standUp,
    leaveRoom() {
      if (insideId) goThrough(insideId);
    },
    /** True when the key does something. The ones of the buttons are in `LoreMuseum.svelte`, but E */
    keyDown(code: string): boolean {
      if (arcade.playing !== null) {
        const isPress = code === 'Space' || code === 'Enter';
        if (!isPress && !(code in MOVE_KEYS)) return false;
        if (isPress && !pressedKeys.has(code)) arcade.press();
        pressedKeys.add(code);
        return true;
      }
      const table = playedTable();
      if (table) {
        if (table === 'shooting' && code === 'KeyR') {
          shooting.reload();
          return true;
        }
        if (code !== 'Space' && !(code in MOVE_KEYS)) return false;
        if (code === 'Space' && !pressedKeys.has(code)) tables[table].press();
        pressedKeys.add(code);
        return true;
      }
      if (isInRing()) {
        const isPunch = code === 'KeyJ' || code === 'KeyK';
        if (!isPunch && !(code in MOVE_KEYS) && code !== 'KeyC' && code !== 'Space') return false;
        const isDown = callbacks.boxing()?.phase === 'down';
        if (!pressedKeys.has(code) && (isPunch || (isDown && code === 'Space'))) {
          box(code === 'KeyK');
        }
        pressedKeys.add(code);
        return true;
      }
      // Players only look around
      if (dartsPlayer() !== null) return false;
      if (isWatching) {
        if (code !== 'KeyE' && !(code in MOVE_KEYS)) return false;
        standUp();
      } else if (ownBed) {
        if (code !== 'KeyE' && !(code in MOVE_KEYS)) return false;
        getUp();
      } else if (code === 'KeyE') {
        // Not again while it's held
        if (!pressedKeys.has(code)) doUse(useAction());
      } else if (code === 'KeyV') {
        if (pressedKeys.has(code)) return true;
        if (ride) getOff();
        else getOn();
      } else if (code === 'Space') {
        // Out of the water too, like a dolphin
        if (isSwimming) {
          if (Math.abs(jump.height - FLOAT_HEIGHT) < 0.15 && !attraction)
            jump.speed = DOLPHIN_SPEED;
          // Not again while it's held: hops are about the right time
        } else if (!attraction && !isInRing() && !pressedKeys.has(code)) {
          sinceJumpKey = 0;
        }
      } else if (!(code in MOVE_KEYS) && code !== 'KeyC' && !code.startsWith('Shift')) {
        return false;
      }
      pressedKeys.add(code);
      return true;
    },
    keyUp(code: string) {
      const wasPressed = pressedKeys.delete(code);
      const table = playedTable();
      if (table && wasPressed && code === 'Space') tables[table].release();
    },
    stopWalking,
    dispose() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      look.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      if (ride) disposeGroup(ride.vehicle.group, new Set());
      if (ownPointer) disposeGroup(ownPointer.group, new Set());
      for (const { group } of characters.values()) removeCharacter(group);
      for (const { group } of seated.values()) removeCharacter(group);
      if (ownCharacter) removeCharacter(ownCharacter.group);
      if (bossman) removeCharacter(bossman.group);
      removeCharacter(butler.group);
      fireworks.dispose();
      audience.dispose();
      boxing.dispose();
      laser.dispose();
      shooting.dispose();
      cinema.dispose();
      donerDrop.dispose();
      city.dispose();
      stream.dispose();
      cableScreen.dispose();
      for (const { doner } of ownDoners) disposeGroup(doner, new Set());
      for (const held of ownHeld.values()) disposeGroup(held, new Set());
      for (const picture of pictures) picture.dispose();
      floorMirror.dispose();
      wallMirror.dispose();
      surroundings?.dispose();
      upstairs.dispose();
      secrets.dispose();
      disposeGroup(secrets.group, new Set());
      for (const screen of house.screens) screen.dispose();
      for (const { group } of [house, museumHub, elevator, speakers, mall, train, { group: arena }])
        disposeGroup(group, new Set());
      disposeGroup(level, new Set());
      disposePhones();
      for (const texture of textures.values()) texture.dispose();
      renderer.dispose();
    }
  };
}

/** The shortest turn from one angle to another */
function angleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
