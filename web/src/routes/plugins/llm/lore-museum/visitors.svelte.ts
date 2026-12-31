/* eslint-disable svelte/prefer-svelte-reactivity -- the maps aren't reactive, on purpose */
import { TOUCHES, type TouchName } from './touches';
import { VANISH } from './vanish';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import type { HighScores } from './arcade';
import type { Climbs, Finish } from './climb';
import type { Bedroom, Bedrooms } from './bedrooms';
import type { BilliardsGame, BilliardsShot } from './billiards';
import type { BowlingAim, BowlingGame, BowlingThrow } from './bowling';
import type { BoxingMove, BoxingNow, Stance } from './boxing';
import type { LaserBot, LaserLight, LaserNow, LaserShot, LaserTag } from './laser-tag';
import type { Chore, ChoreDone, Chores } from './chores';
import type { ClawDrop, ClawPlayers, Plushie } from './claw';
import type { Clip, ClipLink, Clips, ClipsNow } from './clips';
import type { Outfit, Outfits } from './outfits';
import type { PhotoTimer } from './photos';
import type { OnTv } from './tv';
import type { Karaoke, KaraokeNow } from './karaoke';
import type { Jukebox, Radio, Station } from './radio';
import { heardFloor, OPEN_FLOORS, type OpenFloor } from './floors';
import type { DiscordEvent } from './events';
import type { Idea, IdeaStatus } from './ideas';
import type { Resolution } from './resolutions';
import type { MovieNight, Plan } from './movie-nights';
import type { SlopNews } from './slop-live.svelte';
import type { ItemKind } from './kart-items';
import { KART } from './vehicles';
import type { BestLaps, Lap, LapEvent, Race, RaceNow } from './grand-prix';
import type { Orders, OrdersNow } from './orders';
import type { Follow, Following } from './pets';
import type { Note, Players } from './instruments';
import type { Trivia, TriviaNow } from './trivia';
import type { DartsGame } from './darts';
import type { FoosballGame, FoosballMoment } from './foosball';
import { loadChannels, type Cable, type Channel } from './cable';
import type { Paintings } from './easel';
import { addTo, type Drawn, type Line, type Stroke, type Whiteboard } from './whiteboard';
import {
  type CasinoAction,
  type CasinoNow,
  casinoNow,
  type CasinoState,
  type Spin
} from './casino';
import { type Emojis, withEmojis } from './chat-emojis';
import type { Host } from './chat-mentions';
import { addMessage, mergeLog, type ChatMessage, sayPictures, withPictures } from './chat-log';
import { loadSecrets, type SecretNews, type SecretsCard } from './secrets-card';
import type { Mall, MallAction, MallMessage, Wallet } from './shop';
import { afterShot, type Range, type RangeNow, type SentShot, type Shot } from './shooting';

/** The plugin knows who plays at these */
type SharedTable = 'billiards' | 'foosball';

/** Where a visitor is and what they do. Same as `Pose` in the llm plugin */
export type Pose = {
  // Whose room they're in, null in the hall. The position is in the coordinates of either
  place: string | null;
  x: number;
  // Above the floor, while jumping
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  // The door they have open
  door: string | null;
  // At the desk of the room
  is_writing: boolean;
  is_crouching: boolean;
  // Bits, see `ACCESSORIES`
  accessories: number;
  // What they ride, by index in `VEHICLES`. They look the way it goes
  vehicle: number | null;
  // What they point at, in the same coordinates as their position. Older versions don't send it
  point?: [number, number, number] | null;
  // On the couches, see `loungeSeat`. Older versions don't send it
  seat?: number | null;
  // The button they pressed in the elevator, by index in `FLOORS`. Older versions don't send it
  going_to?: number | null;
  // In a bed: `x` and `z` are where their feet are, `y` is what they lie on. Older versions don't
  // send it
  rest?: Rest | null;
  // What they do with their whole body, by index in `ACTS`. Older versions don't send it
  act?: number | null;
};

export type Rest = 'lying' | 'tucked_in';

/** What someone did to someone else */
export type Touch = { id: number; target: number; touch: TouchName };

export type Visitor = {
  id: number;
  member: DiscordMember;
  pose: Pose;
  // Until the scene shows them above their head
  emote: string | null;
  said: string | null;
};

/** Someone who posted on Discord lately */
export type Lounger = {
  member: DiscordMember;
  seat: number;
  // When they leave, unless they post again
  until: number;
  said: string | null;
};

type SentPhotos = {
  timer: (Omit<PhotoTimer, 'at'> & { left_ms: number }) | null;
  wait_ms: number;
};

/** The bot, which has its own character: see `bossman.ts` */
export type Bot = {
  member: DiscordMember;
  // Until the scene shows it above its head
  said: string | null;
};

/** What everyone watches in the lounge, and who picked it */
export type Tv = { channel: string; member: DiscordMember };

type SentLounger = { member: DiscordMember; seat: number; seconds_left: number };

type SentVisitor = Omit<Visitor, 'emote' | 'said'>;

type LoggedMessage = {
  said_at: number;
  // Null for the butler
  member: DiscordMember | null;
  text: string;
  emojis: Emojis;
  message_id: string | null;
  // Older versions don't count them
  pictures?: number;
  reply_to?: string | null;
};

/** `onTv` is what plays: a clip, or the channel. `clips` is null when the plugin has none */
export type ScreenNow = {
  tv: Tv | null;
  clips: ClipsNow | null;
  /** Null when it's off, undefined when the plugin has none */
  cable: Cable | null | undefined;
  onTv: OnTv | null;
};
function screenNow(
  tv: Tv | null,
  clips: ClipsNow | null,
  cable: Cable | null | undefined
): ScreenNow {
  const clip = clips?.playing?.clip;
  const channel: OnTv | null = tv && {
    name: tv.channel,
    member: tv.member,
    site: 'twitch',
    isClip: false
  };
  const onTv = clip
    ? { name: clip.title, member: clip.member, site: clip.site, isClip: true }
    : (channel ??
      (cable
        ? {
            name: 'Cable',
            member: cable.member,
            site: 'cable' as const,
            isClip: false,
            isDefault: cable.is_default
          }
        : null));
  return { tv, clips, cable, onTv };
}

/** While someone streams, clips wait and there's no channel */
const streamedScreen = ({ clips, cable }: ScreenNow, member: DiscordMember): ScreenNow => ({
  tv: null,
  clips: clips && { ...clips, playing: null },
  cable,
  onTv: { name: member.username, member, site: 'house', isClip: false }
});

type ServerMessage =
  | {
      type: 'everyone';
      your_id: number;
      // Older versions don't send it
      bot?: DiscordMember;
      visitors: SentVisitor[];
      lounge: SentLounger[];
      /** By TV, see `TVS` */
      screens?: { tv: Tv | null; clips: Clips | null; cable?: Cable | null }[];
      stream?: DiscordMember | null;
      can_share_screen?: boolean;
      /** Only the first TV. Same for `clips` */
      tv?: Tv | null;
      bedrooms?: Bedrooms;
      outfits?: Outfits;
      photos?: SentPhotos;
      darts?: DartsGame;
      arcade?: HighScores;
      billiards?: BilliardsGame;
      bowling?: BowlingGame[];
      boxing?: BoxingNow;
      laser_battle?: LaserTag;
      shooting?: Range;
      casino?: CasinoState;
      emojis?: Emojis;
      foosball?: FoosballGame;
      claw?: ClawPlayers;
      chores?: Chores;
      clips?: Clips;
      jukeboxes?: Jukebox[];
      music?: Clips;
      radio?: Radio;
      karaoke?: Karaoke;
      // Undefined from older versions, which don't have it
      trivia?: Trivia | null;
      has_touches?: boolean;
      // Newer versions say which ones they know
      touches?: TouchName[];
      race?: Race | null;
      best_laps?: BestLaps;
      climbs?: Climbs;
      orders?: Orders;
      pets?: Follow[];
      /** The post it's open at. Undefined from older versions */
      cookbook?: string | null;
      /** By index in `MOODS`. Undefined from older versions */
      mood?: number;
      /** In milliseconds. Undefined from older versions */
      train_shift?: number;
      instruments?: Players;
      has_butler?: boolean;
      hosts?: Host[];
      has_whiteboard?: boolean;
      paintings?: Paintings;
      ideas?: Idea[];
      resolutions?: Resolution[];
      /** Null until they were read, undefined from older versions */
      events?: DiscordEvent[] | null;
      movie_nights?: MovieNight[];
      has_chat_log?: boolean;
      mall?: Mall;
      has_secrets?: boolean;
      has_film_links?: boolean;
    }
  // Someone found one, nobody is told which. Only the first time
  | { type: 'secret_found'; id: number }
  // Only to who knocked
  | { type: 'appeal_denied'; number: number }
  | MallMessage
  | { type: 'whiteboard'; whiteboard: Whiteboard }
  | { type: 'chat_log'; lines: LoggedMessage[] }
  | ({ type: 'drawn' } & Drawn)
  | { type: 'erased'; ids: number[] }
  | { type: 'whiteboard_changed' }
  | { type: 'paintings_changed'; paintings: Paintings }
  | { type: 'painting'; painting: number; whiteboard: Whiteboard }
  | ({ type: 'painted'; painting: number } & Drawn)
  | { type: 'paint_erased'; painting: number; ids: number[] }
  | { type: 'painting_changed'; painting: number }
  | { type: 'idea_changed'; id: number; idea: Idea | null }
  | { type: 'can_answer_ideas' }
  | { type: 'resolution_changed'; user_id: string; resolution: Resolution | null }
  | { type: 'events_changed'; events: DiscordEvent[] }
  | { type: 'movie_nights_changed'; movie_nights: MovieNight[] }
  | SlopNews
  | { type: 'butler_said'; said_at?: number; text: string }
  | { type: 'cookbook_opened'; post: string }
  | { type: 'mood_changed'; mood: number }
  | { type: 'train_shifted'; shift: number }
  | { type: 'petted'; pet: number; id: number }
  | { type: 'instruments_changed'; instruments: Players }
  | { type: 'notes_played'; id: number; notes: Note[] }
  | { type: 'orders_changed'; orders: Orders }
  | { type: 'karaoke_changed'; karaoke: Karaoke }
  | { type: 'clips_changed'; screen?: number; clips: Clips }
  | ({ type: 'jukebox_changed'; floor: number } & Jukebox)
  | { type: 'music_changed'; music: Clips }
  | { type: 'radio_changed'; radio: Radio }
  | { type: 'trivia_changed'; trivia: Trivia | null }
  | { type: 'race_changed'; race: Race | null }
  | { type: 'best_laps_changed'; best_laps: BestLaps }
  | { type: 'climbs_changed'; climbs: Climbs }
  | { type: 'own_laps'; laps: Record<number, Lap> }
  | ({ type: 'claw_dropped'; claw: ClawPlayers } & ClawDrop)
  | { type: 'chores_changed'; chores: Chores }
  | ({ type: 'chore_done'; chores: Chores } & ChoreDone)
  | { type: 'billiards_changed'; billiards: BilliardsGame; shot: BilliardsShot | null }
  | { type: 'bowling_changed'; lane: number; game: BowlingGame; throw: BowlingThrow | null }
  | { type: 'foosball_changed'; foosball: FoosballGame }
  | { type: 'boxing_changed'; boxing: BoxingNow }
  | { type: 'laser_battle_changed'; laser_battle: LaserTag }
  | { type: 'laser_battle_shots'; shots: LaserShot[] }
  | { type: 'laser_battle_bots'; bots: LaserBot[]; lights?: LaserLight[] }
  | { type: 'shooting_changed'; shooting: Range }
  | { type: 'stream_changed'; stream: DiscordMember | null }
  | { type: 'casino_changed'; casino: CasinoState; spin: Spin | null }
  | { type: 'range_shot'; shot: Shot }
  | { type: 'boxing_moves'; events: BoxingMove[] }
  | { type: 'foosball_moved'; moment: FoosballMoment }
  | { type: 'arcade_changed'; arcade: HighScores }
  | { type: 'darts_changed'; darts: DartsGame }
  | { type: 'bedroom_changed'; number: number; bedroom: Bedroom | null }
  | { type: 'doorbell_rang'; number: number; id: number }
  | { type: 'photos_changed'; photos: SentPhotos }
  | { type: 'outfit_changed'; user_id: string; outfit: Outfit }
  | { type: 'tuned'; screen?: number; tv: Tv | null }
  | { type: 'cable_tuned'; screen: number; cable: Cable | null }
  | { type: 'entered'; visitor: SentVisitor }
  | { type: 'moved'; id: number; pose: Pose }
  | { type: 'emoted'; id: number; emote: number }
  | ({ type: 'touched' } & Touch)
  // `emojis` are the ones of other servers
  | { type: 'said'; said_at?: number; id: number; text: string; emojis?: Emojis }
  | { type: 'emojis_changed'; emojis: Emojis }
  | { type: 'left'; id: number }
  | {
      type: 'discord_said';
      // Older plugins don't keep what's said, and don't tell
      said_at?: number;
      message_id: string;
      pictures?: number;
      reply_to?: string | null;
      lounger: SentLounger;
      text: string;
      emojis?: Emojis;
    }
  | {
      type: 'bot_said';
      said_at?: number;
      /** None for what he says in the house, as the bossman */
      message_id: string | null;
      pictures?: number;
      reply_to?: string | null;
      member: DiscordMember;
      text: string;
      emojis?: Emojis;
    }
  | { type: 'sal_said'; said_at: number; member: DiscordMember; text: string }
  | { type: 'discord_deleted'; message_id: string }
  | { type: 'lore_changed' };

/** In the chat, he isn't on Discord */
// For whoever answered last to go on, when both can hear us
const SAME_TALK_MS = 60_000;

export const BUTLER: DiscordMember = {
  user_id: 'butler',
  username: 'Sir Globington',
  avatar_url: null
};

/** Same id in the llm plugin */
export const SAL: DiscordMember = { user_id: '1987', username: 'Sal', avatar_url: null };

/** Sent as indexes: add new ones at the end. Keys 1 to 7 */
export const EMOTES = ['👋', '😂', '❤️', '👏', '🤔', '🎉', '👎', VANISH];

/** Same limit in the llm plugin */
export const MAX_CHAT_CHARS = 200;

/** For the crank and the capsule, before anyone knows what's in it */
export const CAPSULE_MS = 3200;

const RECONNECT_MS = 3000;
// Of an instrument. The plugin takes a bit more in one message, and not that many messages
const NOTES_MS = 80;
const MAX_NOTES = 20;
// Before they leave the couch: that's 15 minutes after they last posted
const ASLEEP_MS = 15 * 60_000;

export const isAsleep = ({ until }: Lounger) => until - Date.now() < ASLEEP_MS;
// Of voice that couldn't be sent yet, about half a second
const MAX_WAITING_BYTES = 2000;

export type VisitorConnection = ReturnType<typeof connectVisitors>;

/** Knows who is in the museum, and makes us a visitor once we `move` */
export function connectVisitors(onlorechange: () => void) {
  // Not reactive: poses change all the time, and the scene reads them with every frame
  const visitors = new Map<number, Visitor>();
  // By user
  const loungers = new Map<string, Lounger>();
  // Null until we're connected
  let bot: Bot | null = null;
  // Of our server. Empty when the plugin doesn't send them
  let emojis = $state.raw<Emojis>({});
  // Null when it's off
  // Same order as `TVS`. Older plugins only have the first one
  let screens = $state.raw<ScreenNow[]>([]);
  // Of cable
  let channels = $state.raw<Channel[]>([]);
  // Who streams on the first one, instead of what's on there
  let stream = $state.raw<DiscordMember | null>(null);
  const shownScreens = $derived(
    screens.map((screen, i) => {
      if (stream && i === 0) return streamedScreen(screen, stream);
      const { onTv, cable } = screen;
      if (onTv?.site !== 'cable') return screen;
      const channel = channels.find(({ id }) => id === cable?.channel);
      return { ...screen, onTv: { ...onTv, name: channel?.name ?? onTv.name, cable: channel } };
    })
  );
  // Everyone once, us included
  let members = $state.raw<DiscordMember[]>([]);
  let messages = $state.raw<ChatMessage[]>([]);
  // The last one we got as it was said, not from the log
  let newMessage = $state.raw<ChatMessage | null>(null);
  let bedrooms = $state.raw<Bedrooms>({});
  // The last one: `at` is by the clock of the page
  let ring = $state.raw<{ number: number; id: number; name: string; at: number } | null>(null);
  // Null when the plugin doesn't keep them yet
  let outfits = $state.raw<Outfits | null>(null);
  // Same. No picture can be taken until `freeAt`, by the clock of the page
  let photos = $state.raw<{ timer: PhotoTimer | null; freeAt: number } | null>(null);
  // Null until we're connected, or when the plugin doesn't have them yet
  let darts = $state.raw<DartsGame | null>(null);
  // Same
  let arcade = $state.raw<HighScores | null>(null);
  // Same
  let billiards = $state.raw<BilliardsGame | null>(null);
  // The last one we saw
  let billiardsShot = $state.raw<BilliardsShot | null>(null);
  // Null when the plugin doesn't know about it
  let boxing = $state.raw<BoxingNow | null>(null);
  let boxingMoves: BoxingMove[] = [];
  // Same
  let laserTag = $state.raw<LaserNow | null>(null);
  let laserShots: LaserShot[] = [];
  let laserBots: LaserBot[] = [];
  let laserLights: LaserLight[] = [];
  // Null when the plugin doesn't know about it
  let shooting = $state.raw<RangeNow | null>(null);
  let shots: Shot[] = [];
  // Same
  let casino = $state.raw<CasinoNow | null>(null);
  // By lane. Null when the plugin doesn't know about it
  let bowling = $state.raw<BowlingGame[] | null>(null);
  // The latest one of each
  let bowlingThrows = $state.raw<(BowlingThrow | null)[]>([]);
  // Same
  let foosball = $state.raw<FoosballGame | null>(null);
  // Same
  let karaoke = $state.raw<KaraokeNow | null>(null);
  // By floor. Only one for the whole house when the plugin is older, none when it's even older
  let jukeboxes = $state.raw<{ music: ClipsNow; station: Radio['playing'] }[]>([]);
  // What their radios have. Null when the plugin doesn't know about them
  let stations = $state.raw<Station[] | null>(null);
  let heard = $state.raw<OpenFloor>('house');
  // What the plugin thinks we hear
  let toldFloor: OpenFloor = 'house';
  const jukebox = $derived(jukeboxes[OPEN_FLOORS.indexOf(heard)] ?? jukeboxes[0]);
  const jukeboxNow = ({ music, station }: Jukebox) => ({
    music: { ...music, receivedAt: performance.now() },
    station
  });
  const hasJukeboxOnEachFloor = () => jukeboxes.length > 1;
  function tellFloor() {
    if (!hasJukeboxOnEachFloor() || !ownPose || heard === toldFloor) return;
    toldFloor = heard;
    send({ type: 'hear_floor', floor: OPEN_FLOORS.indexOf(heard) });
  }
  let trivia = $state.raw<TriviaNow | null>(null);
  let hasTrivia = $state(false);
  let knownTouches = $state.raw<TouchName[]>([]);
  // Whether he hears what's written close to him
  let hosts = $state.raw<Host[]>([]);
  // Who of them answered last, and when
  let lastHost: { host: Host; at: number } | null = null;
  // Whether the plugin knows about it
  let hasWhiteboard = $state(false);
  // Of the easel. Null from an older plugin
  let paintings = $state.raw<Paintings | null>(null);
  /** What's on the ones we showed. Without strokes until they come, `drawn` is null to draw it all */
  type Canvas = { strokes: Stroke[] | null; drawn: Line[] | null };
  const canvases = new Map<number, Canvas>();
  let cleared = $state.raw<number[]>([]);
  const paintedAt = new Map<number, number>();
  function showPaintings(next: Paintings | null) {
    for (const id of next?.open ?? []) {
      if (!paintings?.open.includes(id)) paintedAt.set(id, Date.now());
    }
    paintings = next;
  }
  // Undefined when the plugin doesn't know about them
  let ideas = $state.raw<Idea[] | undefined>(undefined);
  let resolutions = $state.raw<Resolution[] | undefined>(undefined);
  // Of Discord. Null when the plugin doesn't know about them
  let events = $state.raw<DiscordEvent[] | null>(null);
  let canAnswerIdeas = $state(false);
  // Undefined with an older plugin
  let onslop: ((news: SlopNews) => void) | null = null;
  let movieNights = $state.raw<MovieNight[] | undefined>(undefined);
  let hasScreenSharing = $state(false);
  // It's big: only once we're in the house
  let wantsWhiteboard = false;
  let hasChatLog = false;
  let wantsChatLog = false;
  let strokes: Stroke[] = [];
  // Until the scene shows them. Null when it has to draw all of them again
  let drawn: Line[] | null = null;
  // Who has something on it
  let artists = $state.raw<DiscordMember[]>([]);
  let canBringBackDrawing = $state(false);
  // Until the scene shows it
  let butlerAnswer: string | null = null;
  let salAnswer: string | null = null;
  // Until the scene shows them
  let touches: Touch[] = [];
  let race = $state.raw<RaceNow | null>(null);
  // Null when the plugin doesn't know about races
  let bestLaps = $state.raw<BestLaps | null>(null);
  let climbs = $state.raw<Climbs | null>(null);
  /** Our best one, on a kart */
  let ownLap: Lap | null = null;
  // Who the pets follow. Null when the plugin doesn't know about them. Read with every frame
  let pets: Map<number, Following> | null = null;
  // The post the cookbook lies open at, null at its cover. Undefined when the plugin doesn't know
  let cookbook = $state.raw<string | null | undefined>(undefined);
  // Of the lounge, by index in `MOODS`. Null when the plugin doesn't know about them
  let mood = $state<number | null>(null);
  // Kept while we're disconnected: we may be in it
  let trainShift = $state<number | null>(null);
  // Who plays which one. Null when the plugin doesn't know about them
  let instruments = $state.raw<Players | null>(null);
  let onnotes: ((id: number, notes: Note[]) => void) | null = null;
  // Sent a few at a time
  let ownNotes: Note[] = [];
  let notesTimeout: ReturnType<typeof setTimeout> | undefined;
  function sendNotes() {
    clearTimeout(notesTimeout);
    notesTimeout = undefined;
    if (instruments && ownNotes.length > 0) send({ type: 'play_notes', notes: ownNotes });
    ownNotes = [];
  }
  // Null when the plugin doesn't take orders
  let orders = $state.raw<OrdersNow | null>(null);
  // Null when the plugin doesn't have one
  let mall = $state.raw<Mall | null>(null);
  // Ours. Null until it comes
  let wallet = $state.raw<Wallet | null>(null);
  let wantsWallet = false;
  // Whether the plugin knows about them: without it the house has none
  let hasSecrets = $state(false);
  let hasFilmLinks = $state(false);
  // What we found, and riddles for the rest. Null until it comes
  let secrets = $state.raw<SecretsCard | null>(null);
  // Since we last looked at them
  let hasNewSecret = $state(false);
  // Until the scene shows them
  let secretNews: SecretNews[] = [];
  // Until our capsule opens
  let isCapsuleComing = $state(false);
  // The last one that opened
  let openedCapsule = $state.raw<{
    id: number;
    name: string;
    capsule: number;
    isNew: boolean;
  } | null>(null);
  let claw = $state.raw<ClawPlayers | null>(null);
  let chores = $state.raw<Chores | null>(null);
  // The last one we saw
  let choreDone = $state.raw<ChoreDone | null>(null);
  // The last one we saw
  let clawDrop = $state.raw<ClawDrop | null>(null);
  // Many times a second: only for who asks
  let foosballMoment: FoosballMoment | null = null;
  let ownId = $state<number | null>(null);
  let ownPose: Pose | null = null;
  let socket: WebSocket;
  let hasConnected = false;
  // Set while we're in the museum
  let onvoice: ((id: number, packet: Uint8Array<ArrayBuffer>) => void) | null = null;
  let isClosed = false;
  let reconnectTimeout: ReturnType<typeof setTimeout>;

  function connect() {
    const url = new URL('/plugin-api/llm/museum', location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    socket = new WebSocket(url);
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      if (ownPose) send({ type: 'move', pose: ownPose });
      // It may have changed while we were away
      if (hasConnected) {
        onlorechange();
        // Something may have happened meanwhile
        onslop?.({ type: 'slop_off_changed' });
      }
      hasConnected = true;
    };
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (typeof data === 'string') return receive(JSON.parse(data));
      // Who talks, then what they say
      onvoice?.(new DataView(data).getUint32(0, true), new Uint8Array(data, 4));
    };
    // Also after an error
    socket.onclose = () => {
      visitors.clear();
      updateMembers();
      // We aren't one of the players when we come back
      darts = null;
      billiards = null;
      bowling = null;
      boxing = null;
      laserTag = null;
      shooting = null;
      casino = null;
      mall = null;
      wallet = null;
      hasSecrets = false;
      isCapsuleComing = false;
      foosball = null;
      claw = null;
      chores = null;
      karaoke = null;
      trivia = null;
      hasTrivia = false;
      knownTouches = [];
      hosts = [];
      hasWhiteboard = false;
      showPaintings(null);
      canvases.clear();
      ideas = undefined;
      resolutions = undefined;
      events = null;
      movieNights = undefined;
      canAnswerIdeas = false;
      hasChatLog = false;
      race = null;
      bestLaps = null;
      climbs = null;
      orders = null;
      pets = null;
      cookbook = undefined;
      mood = null;
      instruments = null;
      if (!isClosed) reconnectTimeout = setTimeout(connect, RECONNECT_MS);
    };
  }

  function receive(message: ServerMessage) {
    if (message.type === 'everyone') {
      ownId = message.your_id;
      if (message.bot) bot = { member: message.bot, said: null };
      emojis = message.emojis ?? {};
      const { tv = null, clips = null } = message;
      screens = (message.screens ?? [{ tv, clips, cable: undefined }]).map((sent) =>
        screenNow(
          sent.tv,
          sent.clips && { ...sent.clips, receivedAt: performance.now() },
          sent.cable
        )
      );
      updateChannels();
      stream = message.stream ?? null;
      hasScreenSharing = message.can_share_screen ?? false;
      bedrooms = message.bedrooms ?? {};
      outfits = message.outfits ?? null;
      photos = message.photos ? photosNow(message.photos) : null;
      darts = message.darts ?? null;
      arcade = message.arcade ?? null;
      billiards = message.billiards ?? null;
      bowling = message.bowling ?? null;
      boxing = message.boxing ?? null;
      laserTag = message.laser_battle ? laserNow(message.laser_battle) : null;
      shooting = message.shooting ? rangeNow(message.shooting) : null;
      casino = message.casino ? casinoNow(message.casino, null, null, performance.now()) : null;
      foosball = message.foosball ?? null;
      claw = message.claw ?? null;
      chores = message.chores ?? null;
      karaoke = message.karaoke ? { ...message.karaoke, receivedAt: performance.now() } : null;
      const { music, radio } = message;
      stations = radio?.presets ?? null;
      jukeboxes = (
        message.jukeboxes ?? (music ? [{ music, station: radio?.playing ?? null }] : [])
      ).map(jukeboxNow);
      // Again after we lost the connection
      toldFloor = 'house';
      tellFloor();
      hasTrivia = message.trivia !== undefined;
      trivia = untilNow(message.trivia ?? null);
      knownTouches = message.touches ?? (message.has_touches ? ['slap', 'tuck_in'] : []);
      // Older plugins only have the butler
      hosts = message.hosts ?? (message.has_butler ? ['butler'] : []);
      hasWhiteboard = message.has_whiteboard ?? false;
      canvases.clear();
      showPaintings(message.paintings ?? null);
      ideas = message.ideas;
      resolutions = message.resolutions;
      events = message.events ?? null;
      movieNights = message.movie_nights;
      askForWhiteboard();
      hasChatLog = message.has_chat_log ?? false;
      askForChatLog();
      mall = message.mall ?? null;
      askForWallet();
      hasSecrets = message.has_secrets ?? false;
      hasFilmLinks = message.has_film_links ?? false;
      if (hasSecrets) void refreshSecrets();
      race = raceNow(message.race ?? null);
      bestLaps = message.best_laps ?? null;
      climbs = message.climbs ?? null;
      orders = message.orders ? ordersNow(message.orders) : null;
      pets = message.pets
        ? new Map(
            message.pets.map(({ pet, id, for_ms }) => [
              pet,
              { id, petted: performance.now() - for_ms }
            ])
          )
        : null;
      cookbook = message.cookbook;
      mood = message.mood ?? null;
      trainShift = message.train_shift ?? null;
      instruments = message.instruments ?? null;
      visitors.clear();
      for (const visitor of message.visitors)
        visitors.set(visitor.id, { ...visitor, emote: null, said: null });
      loungers.clear();
      for (const lounger of message.lounge) sit(lounger);
      updateMembers();
    } else if (message.type === 'entered') {
      visitors.set(message.visitor.id, { ...message.visitor, emote: null, said: null });
      updateMembers();
    } else if (message.type === 'left') {
      visitors.delete(message.id);
      updateMembers();
    } else if (message.type === 'discord_said') {
      sit(message.lounger);
      const { member } = message.lounger;
      const text = withEmojis(message.text, message.emojis ?? {}, emojis);
      const shown = withPictures(text, message.pictures);
      showSaid(member.user_id, sayPictures(shown));
      keepMessage(
        message.said_at,
        member,
        shown.text,
        message.message_id,
        shown.pictures,
        message.reply_to
      );
    } else if (message.type === 'bot_said') {
      const text = withEmojis(message.text, message.emojis ?? {}, emojis);
      const shown = withPictures(text, message.pictures);
      bot = { member: message.member, said: sayPictures(shown) };
      if (message.message_id === null) lastHost = { host: 'bossman', at: Date.now() };
      keepMessage(
        message.said_at,
        message.member,
        shown.text,
        message.message_id,
        shown.pictures,
        message.reply_to
      );
    } else if (message.type === 'discord_deleted') {
      const deleted = messages.find(({ discordId }) => discordId === message.message_id);
      if (!deleted) return;
      messages = messages.filter(({ id }) => id !== deleted.id);
      showSaid(deleted.member.user_id, '');
    } else if (message.type === 'arcade_changed') {
      arcade = message.arcade;
    } else if (message.type === 'billiards_changed') {
      billiards = message.billiards;
      billiardsShot = message.shot ?? billiardsShot;
    } else if (message.type === 'bowling_changed') {
      const { lane, game, throw: thrown } = message;
      bowling = (bowling ?? []).with(lane, game);
      if (thrown) {
        bowlingThrows = Array.from({ length: bowling.length }, (_, i) =>
          i === lane ? thrown : (bowlingThrows[i] ?? null)
        );
      }
    } else if (message.type === 'emojis_changed') {
      emojis = message.emojis;
    } else if (message.type === 'secret_found') {
      secretNews.push({ finder: message.id });
      if (message.id === ownId) hasNewSecret = true;
      // Also who is on the plaque
      void refreshSecrets();
    } else if (message.type === 'appeal_denied') {
      secretNews.push({ appeal: message.number });
    } else if (message.type === 'foosball_changed') {
      foosball = message.foosball;
    } else if (message.type === 'butler_said') {
      butlerAnswer = message.text;
      lastHost = { host: 'butler', at: Date.now() };
      keepMessage(message.said_at, BUTLER, message.text, null);
    } else if (message.type === 'sal_said') {
      salAnswer = message.text;
      lastHost = { host: 'sal', at: Date.now() };
      keepMessage(message.said_at, message.member, message.text, null);
    } else if (message.type === 'chat_log') {
      const log = message.lines.map(
        ({ said_at, member, text, emojis: own, message_id, pictures, reply_to }) => ({
          id: said_at,
          member: member ?? BUTLER,
          ...withPictures(withEmojis(text, own, emojis), message_id === null ? 0 : pictures),
          at: said_at,
          discordId: message_id,
          replyTo: reply_to
        })
      );
      messages = mergeLog(messages, log);
    } else if (message.type === 'whiteboard') {
      const { whiteboard } = message;
      strokes = whiteboard.strokes;
      drawn = null;
      canBringBackDrawing = whiteboard.can_bring_back;
      updateArtists(whiteboard.artists);
    } else if (message.type === 'drawn') {
      if (!wantsWhiteboard) return;
      const line = addTo(strokes, message);
      if (line) drawn?.push(line);
      const { artist } = message;
      if (line && artist && !artists.some(({ user_id }) => user_id === artist.user_id))
        artists = [...artists, artist];
    } else if (message.type === 'erased') {
      const erased = new Set(message.ids);
      strokes = strokes.filter(({ id }) => !erased.has(id));
      drawn = null;
      updateArtists(artists);
    } else if (message.type === 'idea_changed') {
      const { id, idea } = message;
      const others = (ideas ?? []).filter((other) => other.id !== id);
      ideas = idea ? [...others, idea] : others;
    } else if (message.type === 'resolution_changed') {
      const { user_id, resolution } = message;
      const before = resolutions ?? [];
      const isTheirs = ({ member }: Resolution) => member.user_id === user_id;
      if (!resolution) resolutions = before.filter((other) => !isTheirs(other));
      else if (!before.some(isTheirs)) resolutions = [...before, resolution];
      // At the same place
      else resolutions = before.map((other) => (isTheirs(other) ? resolution : other));
    } else if (message.type === 'movie_nights_changed') {
      movieNights = message.movie_nights;
    } else if (message.type === 'events_changed') {
      events = message.events;
    } else if (message.type === 'can_answer_ideas') {
      canAnswerIdeas = true;
    } else if (message.type === 'whiteboard_changed') {
      askForWhiteboard();
    } else if (message.type === 'paintings_changed') {
      showPaintings(message.paintings);
    } else if (message.type === 'painting') {
      const { strokes, can_bring_back } = message.whiteboard;
      canvases.set(message.painting, { strokes, drawn: null });
      cleared = cleared.filter((id) => id !== message.painting);
      if (can_bring_back) cleared = [...cleared, message.painting];
    } else if (message.type === 'painted') {
      paintedAt.set(message.painting, Date.now());
      const canvas = canvases.get(message.painting);
      const line = canvas?.strokes && addTo(canvas.strokes, message);
      if (line) canvas.drawn?.push(line);
    } else if (message.type === 'paint_erased') {
      const canvas = canvases.get(message.painting);
      if (!canvas?.strokes) return;
      canvas.strokes = canvas.strokes.filter(({ id }) => !message.ids.includes(id));
      canvas.drawn = null;
    } else if (message.type === 'painting_changed') {
      // What it was stays there until it comes
      if (canvases.has(message.painting)) {
        send({ type: 'show_painting', painting: message.painting });
      }
    } else if (message.type === 'petted') {
      pets?.set(message.pet, { id: message.id, petted: performance.now() });
    } else if (message.type === 'instruments_changed') {
      instruments = message.instruments;
    } else if (message.type === 'notes_played') {
      if (message.id !== ownId) onnotes?.(message.id, message.notes);
    } else if (message.type === 'cookbook_opened') {
      cookbook = message.post;
    } else if (message.type === 'train_shifted') {
      trainShift = message.shift;
    } else if (message.type === 'mood_changed') {
      mood = message.mood;
    } else if (message.type === 'orders_changed') {
      orders = ordersNow(message.orders);
    } else if (message.type === 'race_changed') {
      race = raceNow(message.race);
    } else if (message.type === 'own_laps') {
      ownLap = message.laps[KART] ?? null;
    } else if (message.type === 'climbs_changed') {
      climbs = message.climbs;
    } else if (message.type === 'best_laps_changed') {
      bestLaps = message.best_laps;
    } else if (message.type === 'trivia_changed') {
      trivia = untilNow(message.trivia);
    } else if (message.type === 'karaoke_changed') {
      karaoke = { ...message.karaoke, receivedAt: performance.now() };
    } else if (message.type === 'claw_dropped') {
      claw = message.claw;
      clawDrop = message;
    } else if (message.type === 'chores_changed') {
      chores = message.chores;
    } else if (message.type === 'chore_done') {
      chores = message.chores;
      choreDone = message;
    } else if (message.type === 'casino_changed') {
      casino = casinoNow(message.casino, message.spin, casino, performance.now());
    } else if (message.type === 'shooting_changed') {
      shooting = rangeNow(message.shooting);
    } else if (message.type === 'range_shot') {
      if (shooting) shooting = afterShot(shooting, message.shot);
      shots = [...shots.slice(-30), message.shot];
    } else if (message.type === 'laser_battle_changed') {
      laserTag = laserNow(message.laser_battle);
    } else if (message.type === 'laser_battle_shots') {
      laserShots = [...laserShots.slice(-20), ...message.shots];
    } else if (message.type === 'laser_battle_bots') {
      laserBots = message.bots;
      laserLights = message.lights ?? [];
    } else if (message.type === 'boxing_changed') {
      boxing = message.boxing;
    } else if (message.type === 'boxing_moves') {
      boxingMoves = [...boxingMoves.slice(-20), ...message.events];
    } else if (message.type === 'wallet') {
      wallet = message.wallet;
    } else if (message.type === 'wallet_changed') {
      if (message.user_id === visitors.get(ownId ?? -1)?.member.user_id) askForWallet();
    } else if (message.type === 'wanted_changed') {
      if (mall) mall = { ...mall, wanted: message.wanted };
    } else if (message.type === 'capsule_drawn') {
      openCapsule(message);
    } else if (message.type === 'bought') {
      // Nobody else has to know: our wallet comes too
    } else if (message.type === 'foosball_moved') {
      foosballMoment = message.moment;
    } else if (message.type === 'darts_changed') {
      darts = message.darts;
    } else if (message.type === 'clips_changed') {
      const clips = { ...message.clips, receivedAt: performance.now() };
      const changed = message.screen ?? 0;
      screens = screens.map((screen, i) =>
        i === changed ? screenNow(screen.tv, clips, screen.cable) : screen
      );
    } else if (message.type === 'stream_changed') {
      stream = message.stream;
    } else if (message.type === 'jukebox_changed') {
      const { floor: changed } = message;
      jukeboxes = jukeboxes.map((known, i) => (i === changed ? jukeboxNow(message) : known));
    } else if (message.type === 'radio_changed') {
      // The next two are for older pages, or from an older plugin
      if (!hasJukeboxOnEachFloor())
        jukeboxes = jukeboxes.map((known) => ({ ...known, station: message.radio.playing }));
    } else if (message.type === 'music_changed') {
      const music = { ...message.music, receivedAt: performance.now() };
      if (!hasJukeboxOnEachFloor()) jukeboxes = jukeboxes.map((known) => ({ ...known, music }));
    } else if (message.type === 'tuned') {
      const { tv } = message;
      const changed = message.screen ?? 0;
      screens = screens.map((screen, i) =>
        i === changed ? screenNow(tv, screen.clips, screen.cable) : screen
      );
    } else if (message.type === 'cable_tuned') {
      const { cable } = message;
      screens = screens.map((screen, i) =>
        i === message.screen ? screenNow(screen.tv, screen.clips, cable) : screen
      );
    } else if (message.type === 'bedroom_changed') {
      const changed = { ...bedrooms };
      if (message.bedroom) changed[message.number] = message.bedroom;
      else delete changed[message.number];
      bedrooms = changed;
    } else if (message.type === 'doorbell_rang') {
      const { number, id } = message;
      const name = visitors.get(id)?.member.username ?? 'Someone';
      ring = { number, id, name, at: performance.now() };
    } else if (message.type === 'photos_changed') {
      photos = photosNow(message.photos);
    } else if (message.type === 'outfit_changed') {
      outfits = { ...outfits, [message.user_id]: message.outfit };
    } else if (
      message.type === 'slop_off_changed' ||
      message.type === 'slop_thrown' ||
      message.type === 'slop_prompted'
    ) {
      onslop?.(message);
    } else if (message.type === 'lore_changed') {
      onlorechange();
    } else if (message.type === 'touched') {
      touches = [...touches.slice(-20), message];
      const by = visitors.get(message.id);
      const target = visitors.get(message.target);
      // Only between them
      if (by && target && message.target === ownId) {
        const touch = TOUCHES[message.touch];
        if (touch) keepMessage(undefined, by.member, `${touch.told} ${touch.emoji}`, null);
      }
    } else {
      const visitor = visitors.get(message.id);
      if (!visitor) return;
      if (message.type === 'moved') {
        visitor.pose = message.pose;
      } else if (message.type === 'said') {
        visitor.said = withEmojis(message.text, message.emojis ?? {}, emojis);
        keepMessage(message.said_at, visitor.member, visitor.said, null);
      } else visitor.emote = EMOTES[message.emote] ?? null;
    }
  }

  // Pages know the next hours: this is long before the end. Sooner when there's nothing yet
  const CHANNELS_MS = 20 * 60_000;
  const NO_CHANNELS_MS = 30_000;
  let channelsTimeout: ReturnType<typeof setTimeout> | undefined;
  async function updateChannels() {
    clearTimeout(channelsTimeout);
    if (screens[0]?.cable === undefined) {
      channels = [];
      return;
    }
    const loaded = await loadChannels();
    if (isClosed) return;
    if (loaded) channels = loaded;
    clearTimeout(channelsTimeout);
    channelsTimeout = setTimeout(updateChannels, loaded?.length ? CHANNELS_MS : NO_CHANNELS_MS);
  }

  function askForWhiteboard() {
    if (hasWhiteboard && wantsWhiteboard) send({ type: 'show_whiteboard' });
  }

  async function refreshSecrets() {
    secrets = (await loadSecrets()) ?? secrets;
  }

  function askForWallet() {
    if (mall && wantsWallet) send({ type: 'show_wallet' });
  }

  /** Not right away: its machine takes a while, and its collection would tell */
  function openCapsule(drawn: Extract<MallMessage, { type: 'capsule_drawn' }>) {
    const { id, user_id, capsule, is_new: isNew, capsules } = drawn;
    const name = visitors.get(id)?.member.username ?? 'Someone';
    const drawnOn = socket;
    if (id === ownId) isCapsuleComing = true;
    setTimeout(() => {
      // We have newer ones from the next connection
      if (socket !== drawnOn || !mall) return;
      mall = { ...mall, capsules: { ...mall.capsules, [user_id]: capsules } };
      openedCapsule = { id, name, capsule, isNew };
      if (id === ownId) isCapsuleComing = false;
    }, CAPSULE_MS);
  }

  function askForChatLog() {
    if (hasChatLog && wantsChatLog) send({ type: 'show_chat_log' });
  }

  function updateArtists(known: DiscordMember[]) {
    const left = new Set(strokes.map(({ by }) => by));
    artists = known.filter(({ user_id }) => left.has(user_id));
  }

  const photosNow = ({ timer, wait_ms }: SentPhotos) => ({
    timer: timer && { ...timer, at: performance.now() + timer.left_ms },
    freeAt: performance.now() + wait_ms
  });
  const untilNow = (sent: Trivia | null): TriviaNow | null =>
    sent && { ...sent, until: performance.now() + sent.left_ms };

  const ordersNow = ({ queue, first_for_ms, has_presents = false }: Orders): OrdersNow => ({
    queue,
    hasPresents: has_presents,
    firstSince: performance.now() - first_for_ms
  });

  const laserNow = (sent: LaserTag): LaserNow => ({ ...sent, receivedAt: performance.now() });

  function rangeNow(sent: Range): RangeNow {
    const now = performance.now();
    // Always the same for a round
    const isSame = sent.phase === 'shooting' && shooting?.phase === 'shooting';
    const startedAt = isSame ? shooting!.startedAt : now - sent.elapsed_ms;
    return { ...sent, until: now + sent.left_ms, startedAt };
  }

  function raceNow(sent: Race | null): RaceNow | null {
    if (!sent) return null;
    const now = performance.now();
    // Always the same for a race: our times start there
    const startedAt = isSameRace(sent) && race ? race.startedAt : now - sent.elapsed_ms;
    const items = sent.items?.map((item) => {
      // Always the same, or shells would jump
      const known = race?.items?.find(({ id }) => id === item.id && isSameRace(sent));
      return { ...item, thrownAt: known?.thrownAt ?? now - item.age_ms };
    });
    const hitAt = now - (sent.last_hit?.age_ms ?? 0);
    return { ...sent, until: now + sent.left_ms, startedAt, items, hitAt };
  }
  const isSameRace = (sent: Race) => sent.phase === 'racing' && race?.phase === 'racing';

  function sit({ member, seat, seconds_left }: SentLounger) {
    // Our clock can be late: whoever had the seat is gone
    for (const [userId, lounger] of loungers) if (lounger.seat === seat) loungers.delete(userId);
    const until = Date.now() + seconds_left * 1000;
    loungers.set(member.user_id, { member, seat, until, said: null });
  }

  /** Above the head of someone on Discord: on the couch, or walking around, like the bot */
  function showSaid(userId: string, text: string) {
    const lounger = loungers.get(userId);
    if (lounger) lounger.said = text;
    if (bot?.member.user_id === userId) bot.said = text;
    for (const visitor of visitors.values()) {
      if (visitor.member.user_id === userId) visitor.said = text;
    }
  }

  function keepMessage(
    saidAt: number | undefined,
    member: DiscordMember,
    text: string,
    discordId: string | null,
    pictures = 0,
    replyTo: string | null = null
  ) {
    const at = Date.now();
    const message = { id: saidAt ?? null, member, text, at, discordId, pictures, replyTo };
    const added = addMessage(messages, message);
    // We had it already
    if (added === messages) return;
    messages = added;
    newMessage = added.at(-1)!;
  }

  function updateMembers() {
    const byUser = new Map([...visitors.values()].map(({ member }) => [member.user_id, member]));
    members = [...byUser.values()];
  }

  function send(message: object) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  connect();

  return {
    get members() {
      return members;
    },
    get emojis() {
      return emojis;
    },
    /** Ours too, oldest first */
    get messages() {
      return messages;
    },
    get newMessage() {
      return newMessage;
    },
    /** Who sits on the couches: not the ones walking around the museum */
    loungers() {
      const now = Date.now();
      const visiting = new Set([...visitors.values()].map(({ member }) => member.user_id));
      return [...loungers.values()].filter(
        ({ member, until }) => until > now && !visiting.has(member.user_id)
      );
    },
    bot: () => bot,
    /** By TV */
    get screens() {
      return shownScreens;
    },
    addClip: (screen: number, { site, video }: ClipLink, title: string) =>
      send({ type: 'add_clip', screen, site, video, title }),
    voteClip: (screen: number, clip: Clip['id']) => send({ type: 'vote_clip', screen, clip }),
    removeClip: (screen: number, clip: Clip['id']) => send({ type: 'remove_clip', screen, clip }),
    skipClip: (screen: number, clip: Clip['id']) => send({ type: 'skip_clip', screen, clip }),
    clipLength: (screen: number, clip: Clip['id'], seconds: number) =>
      send({ type: 'clip_length', screen, clip, seconds }),
    playClips: (screen: number) => send({ type: 'play_clips', screen }),
    stopClips: (screen: number) => send({ type: 'stop_clips', screen }),
    /** Of the jukebox of the floor we're on. Null when the plugin doesn't know about it */
    get music() {
      return jukebox?.music ?? null;
    },
    get radio(): Radio | null {
      return stations && { presets: stations, playing: jukebox?.station ?? null };
    },
    get heardFloor() {
      return heard;
    },
    /** What's on at the jukeboxes of the other floors */
    get musicElsewhere(): { floor: OpenFloor; title: string }[] {
      if (jukeboxes.length < 2) return [];
      return OPEN_FLOORS.flatMap((floor, i) => {
        const title =
          jukeboxes[i]?.music.playing?.clip.title ?? jukeboxes[i]?.station?.station.name;
        return floor !== heard && title ? [{ floor, title }] : [];
      });
    },
    /** Null turns it off */
    tuneRadio: (station: string | null) => send({ type: 'tune_radio', station }),
    addMusic: (video: string, title: string) => send({ type: 'add_music', video, title }),
    voteMusic: (clip: Clip['id']) => send({ type: 'vote_music', clip }),
    removeMusic: (clip: Clip['id']) => send({ type: 'remove_music', clip }),
    skipMusic: (clip: Clip['id']) => send({ type: 'skip_music', clip }),
    musicLength: (clip: Clip['id'], seconds: number) =>
      send({ type: 'music_length', clip, seconds }),
    /** Seats of others, also the ones people on Discord come back to when they leave the museum */
    takenSeats() {
      const now = Date.now();
      const ownUserId = visitors.get(ownId ?? -1)?.member.user_id;
      const others = [...visitors.values()].filter(({ id }) => id !== ownId);
      return new Set([
        ...others.map(({ pose }) => pose.seat ?? -1),
        ...[...loungers.values()]
          .filter(({ member, until }) => until > now && member.user_id !== ownUserId)
          .map(({ seat }) => seat)
      ]);
    },
    /** Us, as the others see us. Null until we're in the museum */
    own: () => visitors.get(ownId ?? -1) ?? null,
    ownMember: () => visitors.get(ownId ?? -1)?.member ?? null,
    others: () => [...visitors.values()].filter(({ id }) => id !== ownId),
    move(pose: Pose) {
      ownPose = pose;
      send({ type: 'move', pose });
      heard = heardFloor(pose, heard);
      tellFloor();
    },
    emote: (index: number) => send({ type: 'emote', emote: index }),
    /** The ones the plugin knows about */
    get knownTouches() {
      return knownTouches;
    },
    touch: (target: number, touch: Touch['touch']) => send({ type: 'touch', target, touch }),
    /** The ones since the last time */
    takeTouches(): Touch[] {
      if (touches.length === 0) return touches;
      const taken = touches;
      touches = [];
      return taken;
    },
    /** `host` is who it's for, among `hosts` */
    say: (text: string, host: Host | null) =>
      send({
        type: 'say',
        text,
        host,
        // For older plugins
        is_near_butler: host === 'butler'
      }),
    /** The ones who listen, in this version of the plugin */
    get hosts() {
      return hosts;
    },
    /** Who answered last, if that's still the same conversation */
    lastHost: () => (lastHost && Date.now() - lastHost.at < SAME_TALK_MS ? lastHost.host : null),
    /** Only once */
    takeButlerAnswer() {
      const answer = butlerAnswer;
      butlerAnswer = null;
      return answer;
    },
    /** Same for Sal */
    takeSalAnswer() {
      const answer = salAnswer;
      salAnswer = null;
      return answer;
    },
    /** Of someone close enough, null to stop listening */
    listen: (listener: typeof onvoice) => void (onvoice = listener),
    talk(packet: Uint8Array<ArrayBuffer>) {
      const isKeepingUp = socket.bufferedAmount < MAX_WAITING_BYTES;
      if (socket.readyState === WebSocket.OPEN && isKeepingUp) socket.send(packet);
    },
    /** Empty to turn the TV off */
    tune: (screen: number, channel: string) => send({ type: 'tune', screen, channel }),
    /** Null turns it off */
    tuneCable: (screen: number, channel: string | null) =>
      send({ type: 'tune_cable', screen, channel }),
    /** Of cable, empty when there's none */
    get channels() {
      return channels;
    },
    get ring() {
      return ring;
    },
    get bedrooms() {
      return bedrooms;
    },
    /** By user */
    get outfits() {
      return outfits;
    },
    get photos() {
      return photos;
    },
    /** Of one of `TRIPODS` */
    startPhoto: (tripod: number) => send({ type: 'take_photo', tripod }),
    wearOutfit: (outfit: Outfit) => send({ type: 'dress', outfit }),
    /** Moves us out of the one we have */
    claimBedroom: (number: number) => send({ type: 'claim_bedroom', number }),
    giveUpBedroom: () => send({ type: 'give_up_bedroom' }),
    decorateBedroom: (name: string, choices: number[], pictures: (string | null)[]) =>
      send({ type: 'decorate_bedroom', name, choices, pictures }),
    ringDoorbell: (number: number) => send({ type: 'ring_doorbell', number }),
    /** `present` is an index in `PRESENTS` */
    writeNote: (number: number, text: string, present: number | null) =>
      send({ type: 'write_note', number, text, present }),
    removeNote: (number: number, note: number) => send({ type: 'remove_note', number, note }),
    /** We've seen everything in ours */
    readGuestbook: () => send({ type: 'read_guestbook' }),
    get ownId() {
      return ownId;
    },
    get darts() {
      return darts;
    },
    get arcade() {
      return arcade;
    },
    /** By index in `GAMES` */
    addArcadeScore(game: number, score: number) {
      // Older plugins close the connection for messages they don't know
      if (arcade) send({ type: 'arcade_score', game, score });
    },
    joinDarts: () => send({ type: 'join_darts' }),
    /** From the middle of the board, see `Dart` */
    throwDart: (x: number, y: number) => send({ type: 'throw_dart', x, y }),
    skipDartsTurn: () => send({ type: 'skip_darts_turn' }),
    newDartsGame: () => send({ type: 'new_darts_game' }),
    leaveDarts: () => send({ type: 'leave_darts' }),
    get billiards() {
      return billiards;
    },
    get bowling() {
      return bowling;
    },
    get casino() {
      return casino;
    },
    get shooting() {
      return shooting;
    },
    takeShots(): Shot[] {
      if (shots.length === 0) return shots;
      const taken = shots;
      shots = [];
      return taken;
    },
    get boxing() {
      return boxing;
    },
    get laserTag() {
      return laserTag;
    },
    /** Since the last time, and where the bots and the lights of the bases are now */
    takeLaserShots(): { shots: LaserShot[]; bots: LaserBot[]; lights: LaserLight[] } {
      const taken = { shots: laserShots, bots: laserBots, lights: laserLights };
      laserShots = [];
      laserBots = [];
      laserLights = [];
      return taken;
    },
    takeBoxingMoves(): BoxingMove[] {
      if (boxingMoves.length === 0) return boxingMoves;
      const taken = boxingMoves;
      boxingMoves = [];
      return taken;
    },
    get bowlingThrows() {
      return bowlingThrows;
    },
    get billiardsShot() {
      return billiardsShot;
    },
    get foosball() {
      return foosball;
    },
    foosballMoment: () => foosballMoment,
    get trivia() {
      return trivia;
    },
    /** Whether the plugin knows about it */
    get hasTrivia() {
      return hasTrivia;
    },
    get race() {
      return race;
    },
    get ownLap() {
      return ownLap;
    },
    /** On the parkour. Null with an older plugin */
    get climbs() {
      return climbs;
    },
    finishClimb(finish: Finish) {
      if (climbs) send({ type: 'finish_climb', ...finish });
    },
    get bestLaps() {
      return bestLaps;
    },
    pets: () => pets,
    pet(pet: number) {
      // Older plugins close the connection for messages they don't know
      if (pets) send({ type: 'pet', pet });
    },
    get instruments() {
      return instruments;
    },
    takeInstrument(instrument: number) {
      if (instruments) send({ type: 'take_instrument', instrument });
    },
    putDownInstrument() {
      const own = ownId === null ? -1 : (instruments?.indexOf(ownId) ?? -1);
      if (!instruments || own === -1) return;
      // The end of the last notes
      sendNotes();
      send({ type: 'put_down_instrument' });
      // Not again before the plugin answers
      instruments = instruments.with(own, null);
    },
    playNote(pitch: number, isOn: boolean) {
      ownNotes.push([pitch, Math.round(performance.now()), isOn]);
      if (ownNotes.length >= MAX_NOTES) sendNotes();
      else notesTimeout ??= setTimeout(sendNotes, NOTES_MS);
    },
    /** What others play, as it comes */
    listenToNotes(listener: typeof onnotes) {
      onnotes = listener;
    },
    get cookbook() {
      return cookbook;
    },
    /** Leaves it open there for everyone */
    openCookbook: (post: string) => send({ type: 'open_cookbook', post }),
    get mood() {
      return mood;
    },
    /** For everyone */
    /** How far the train is ahead of the clock, null when it can't be called */
    get trainShift() {
      return trainShift;
    },
    shiftTrain: (from: number, to: number) => send({ type: 'shift_train', from, to }),
    setMood: (mood: number) => send({ type: 'set_mood', mood }),
    get hasScreenSharing() {
      return hasScreenSharing;
    },
    get events() {
      return events;
    },
    get resolutions() {
      return resolutions;
    },
    get ideas() {
      return ideas;
    },
    get canAnswerIdeas() {
      return canAnswerIdeas;
    },
    get movieNights() {
      return movieNights;
    },
    /** Whether they can have one */
    get hasFilmLinks() {
      return hasFilmLinks;
    },
    /** On the day of the Slop-Off */
    listenToSlop(listener: (news: SlopNews) => void) {
      onslop = listener;
    },
    planMovieNight: (plan: Plan) => send({ type: 'plan_movie_night', plan }),
    changeMovieNight: (night: number, plan: Plan) =>
      send({ type: 'change_movie_night', night, plan }),
    cancelMovieNight: (night: number) => send({ type: 'cancel_movie_night', night }),
    holdTicket: (night: number, is_held: boolean) => send({ type: 'hold_ticket', night, is_held }),
    writeResolution: (text: string) => send({ type: 'write_resolution', text }),
    removeResolution: (user_id: string) => send({ type: 'remove_resolution', user_id }),
    suggestIdea: (text: string) => send({ type: 'suggest_idea', text }),
    removeIdea: (idea: number) => send({ type: 'remove_idea', idea }),
    voteIdea: (idea: number, is_wanted: boolean) => send({ type: 'vote_idea', idea, is_wanted }),
    answerIdea: (idea: number, status: IdeaStatus, note: string) =>
      send({ type: 'answer_idea', idea, status, note }),
    get hasWhiteboard() {
      return hasWhiteboard;
    },
    get artists() {
      return artists;
    },
    get canBringBackDrawing() {
      return canBringBackDrawing;
    },
    watchWhiteboard() {
      wantsWhiteboard = true;
      askForWhiteboard();
    },
    /** What was said before comes too, from now on */
    showChatLog() {
      wantsChatLog = true;
      askForChatLog();
    },
    get mall() {
      return mall;
    },
    get wallet() {
      return wallet;
    },
    get isCapsuleComing() {
      return isCapsuleComing;
    },
    get openedCapsule() {
      return openedCapsule;
    },
    /** From now on, also when it changes */
    showWallet() {
      wantsWallet = true;
      askForWallet();
    },
    get hasSecrets() {
      return hasSecrets;
    },
    get secrets() {
      return secrets;
    },
    get hasNewSecret() {
      return hasNewSecret;
    },
    /** We look at them: loads them again, there may be a hint by now */
    showSecrets() {
      hasNewSecret = false;
      if (hasSecrets) void refreshSecrets();
    },
    /** For the butler to let slip. The next one will be another */
    takeSecretHint(): string | null {
      const hint = (hasSecrets && secrets?.hint) || null;
      if (hint) void refreshSecrets();
      return hint;
    },
    /** By number, from 1. The plugin may not agree */
    findSecret(secret: number) {
      if (hasSecrets) send({ type: 'find_secret', secret });
    },
    /** What happened since the last time */
    takeSecretNews(): SecretNews[] {
      if (secretNews.length === 0) return secretNews;
      const taken = secretNews;
      secretNews = [];
      return taken;
    },
    shop(action: MallAction) {
      // Older plugins close the connection for messages they don't know
      if (mall) send({ type: 'mall', action });
    },
    /** What's new since the last time, or everything when it has to be drawn again */
    takeDrawn(): { lines: Line[]; isAll: boolean } {
      const taken = drawn ? { lines: drawn, isAll: false } : { lines: strokes, isAll: true };
      drawn = [];
      return taken;
    },
    draw: (line: Line & { is_new: boolean }) => send({ type: 'draw', line }),
    get paintings() {
      return paintings;
    },
    /** When each was last drawn on */
    paintedAt: paintedAt as ReadonlyMap<number, number>,
    /** The ones whose strokes can come back after they were cleared */
    get clearedPaintings() {
      return cleared;
    },
    /** Same as `takeDrawn`, for one of the easel. Null until it's there. All of it when it's `new` there */
    takePainted(id: number, isNew: boolean): { lines: Line[]; isAll: boolean } | null {
      const canvas = canvases.get(id);
      if (!canvas) {
        canvases.set(id, { strokes: null, drawn: null });
        send({ type: 'show_painting', painting: id });
        return null;
      }
      if (!canvas.strokes) return null;
      const lines = isNew ? null : canvas.drawn;
      canvas.drawn = [];
      return lines ? { lines, isAll: false } : { lines: canvas.strokes, isAll: true };
    },
    addPainting: () => send({ type: 'add_painting' }),
    removePainting: (painting: number) => send({ type: 'remove_painting', painting }),
    openPainting(painting: number | null) {
      if (paintings) send({ type: 'open_painting', painting });
    },
    paint: (painting: number, line: Line & { is_new: boolean }) =>
      send({ type: 'paint', painting, line }),
    undoPainting: (painting: number) => send({ type: 'undo_painting', painting }),
    wipePainting: (painting: number) => send({ type: 'wipe_painting', painting }),
    bringBackPainting: (painting: number) => send({ type: 'bring_back_painting', painting }),
    undoDrawing: () => send({ type: 'undo_drawing' }),
    /** All of it, or what one person drew */
    wipeWhiteboard: (by: string | null) => send({ type: 'wipe_whiteboard', by }),
    bringBackDrawing: () => send({ type: 'bring_back_drawing' }),
    get orders() {
      return orders;
    },
    /** `to` is another visitor, null for ourselves */
    orderFood: (dish: number, sauce: number, to: number | null) =>
      send({ type: 'order_food', dish, sauce, to }),
    takeOrder: () => send({ type: 'take_order' }),
    cancelOrder: (number: number) => send({ type: 'cancel_order', number }),
    binOrder: (number: number) => send({ type: 'bin_order', number }),
    joinRace: (vehicle: number) => send({ type: 'join_race', vehicle }),
    startRace: () => send({ type: 'start_race' }),
    leaveRace: () => send({ type: 'leave_race' }),
    passGate({ gates, lap }: LapEvent) {
      send({ type: 'pass_gate', gates });
      if (!lap) return;
      send({ type: 'finish_lap', ...lap });
      if (!ownLap || lap.ms < ownLap.ms) ownLap = lap;
    },
    throwItem: (item: { kind: ItemKind; x: number; z: number }) =>
      send({ type: 'throw_item', ...item }),
    hitItem: (item: number) => send({ type: 'hit_item', item }),
    stopShell: (shell: number, banana: number) => send({ type: 'stop_shell', shell, banana }),
    startTrivia: () => send({ type: 'start_trivia' }),
    get karaoke() {
      return karaoke;
    },
    /** The id of a video on YouTube */
    queueKaraoke: (video: string) => send({ type: 'queue_karaoke', video }),
    playKaraoke: (at: number, isPlaying: boolean) =>
      send({ type: 'play_karaoke', at, is_playing: isPlaying }),
    skipKaraoke: () => send({ type: 'skip_karaoke' }),
    leaveKaraoke: () => send({ type: 'leave_karaoke' }),
    get claw() {
      return claw;
    },
    get clawDrop() {
      return clawDrop;
    },
    /** What there is to do in the house, null from an older plugin */
    get chores() {
      return chores;
    },
    get choreDone() {
      return choreDone;
    },
    startChore: (chore: Chore) => send({ type: 'start_chore', chore }),
    stopChore: () => send({ type: 'stop_chore' }),
    finishChore: () => send({ type: 'finish_chore' }),
    /** The bed we get up from, in this bedroom */
    leaveBed(number: number) {
      if (chores) send({ type: 'leave_bed', number });
    },
    dropClaw: (drop: { x: number; z: number; prize: Plushie | null; accuracy: number }) =>
      send({ type: 'drop_claw', ...drop }),
    joinTable: (table: SharedTable) => send({ type: `join_${table}` }),
    leaveTable: (table: SharedTable) => send({ type: `leave_${table}` }),
    /** With a power from 0 to 1 */
    shootBilliards: (direction: [number, number], power: number) =>
      send({ type: 'shoot_billiards', direction, power }),
    gamble: (action: CasinoAction) => send({ type: 'casino', action }),
    joinShooting: () => send({ type: 'join_shooting' }),
    startShooting: () => send({ type: 'start_shooting' }),
    shoot: (shot: SentShot) => send({ type: 'shoot', ...shot }),
    leaveShooting: () => send({ type: 'leave_shooting' }),
    joinLaserTag: () => send({ type: 'join_laser_tag' }),
    startLaserTag: () => send({ type: 'start_laser_tag' }),
    shootLaser: (to: [number, number, number], target: number | null, hitsBase: boolean) =>
      send({ type: 'shoot_laser', to, target, hits_base: hitsBase }),
    leaveLaserTag: () => send({ type: 'leave_laser_tag' }),
    joinBoxing: () => send({ type: 'join_boxing' }),
    fightBot: () => send({ type: 'fight_bot' }),
    boxingStance: (stance: Stance) => send({ type: 'boxing_stance', stance }),
    throwPunch: (isHeavy: boolean) => send({ type: 'throw_punch', is_heavy: isHeavy }),
    /** Again and again */
    boxingGetUp: () => send({ type: 'get_up' }),
    leaveBoxing: () => send({ type: 'leave_boxing' }),
    joinBowling: (lane: number) => send({ type: 'join_bowling', lane }),
    throwBowling: (aim: BowlingAim) => send({ type: 'throw_bowling', ...aim }),
    skipBowlingTurn: () => send({ type: 'skip_bowling_turn' }),
    newBowlingGame: () => send({ type: 'new_bowling_game' }),
    leaveBowling: () => send({ type: 'leave_bowling' }),
    skipBilliardsTurn: () => send({ type: 'skip_billiards_turn' }),
    newBilliardsGame: () => send({ type: 'new_billiards_game' }),
    /** Where our rods are, from -1 to 1 */
    playFoosball: (at: number, kicks: boolean) => send({ type: 'play_foosball', at, kicks }),
    newFoosballGame: () => send({ type: 'new_foosball_game' }),
    leave() {
      ownPose = null;
      wantsWhiteboard = false;
      wantsChatLog = false;
      wantsWallet = false;
      strokes = [];
      drawn = null;
      send({ type: 'leave' });
      toldFloor = 'house';
    },
    close() {
      isClosed = true;
      clearTimeout(reconnectTimeout);
      clearTimeout(channelsTimeout);
      socket.close();
    }
  };
}
