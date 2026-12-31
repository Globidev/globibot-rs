<script lang="ts">
  import { updated } from '$app/state';
  import { untrack, type Snippet } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import {
    DONER,
    heldSnack,
    IN_RIGHT_HAND,
    isWorn,
    PHONE,
    SECOND_DONER,
    holdSnack,
    toggleAccessory
  } from './accessories';
  import { saveVisit, wasLongAway } from './last-visit';
  import type { LookMode } from './mouse-look';
  import Ideas from './Ideas.svelte';
  import Resolutions from './Resolutions.svelte';
  import MovieNights from './MovieNights.svelte';
  import SlopBoard from './SlopBoard.svelte';
  import SlopPrompt from './SlopPrompt.svelte';
  import SlopSticker from './SlopSticker.svelte';
  import WheelPanel from './WheelPanel.svelte';
  import { SPIN_MS, wheelKind } from './slop-wheel';
  import { followSlopOff, gameOf, ownBets, rulesOf, THROWS, winnerOf } from './slop-live.svelte';
  import { BUILT, builtLine, newlyBuilt, sortIdeas } from './ideas';
  import { actionOf, giveKeys } from './hotkeys';
  import OrderPanel from './OrderPanel.svelte';
  import { COOKS, dishOf, emojiOfDish, orderedBy, presentFor } from './orders';
  import { authStore, type DiscordMember } from '../../../../lib/stores/auth.svelte';
  import BankPanel from './BankPanel.svelte';
  import Binoculars from './Binoculars.svelte';
  import BedroomPanel from './BedroomPanel.svelte';
  import CapsulePanel from './CapsulePanel.svelte';
  import { CAPSULES } from './capsules';
  import CityMap from './CityMap.svelte';
  import { ELEVATOR_FLOORS, floorAt, FLOOR_NAMES, type Floor } from './floors';
  import type { Exhibit } from './furniture';
  import { outfitChoice, PLAIN_OUTFIT } from './outfits';
  import Padlock from './Padlock.svelte';
  import Phone, { type PhoneApp } from './Phone.svelte';
  import type { SecretPanel } from './secrets';
  import Telescope from './Telescope.svelte';
  import { freePlaceInPhoto, sendPhoto } from './photos';
  import { createPreview } from './preview';
  import WardrobePanel from './WardrobePanel.svelte';
  import {
    createLoreMuseum,
    type Destination,
    type MuseumContent,
    type Reach,
    type StagePlace,
    type Use
  } from './scene';
  import { loadArts, type Art } from './art';
  import {
    callsSwarm,
    randomShout,
    type Shout,
    isSlopOff,
    isVoteOpen,
    RULES,
    SLOP_STEPS,
    slopNow,
    slopPicks,
    slopStep
  } from './slop-off';
  import { loadPosts, type Board, type StarboardPost } from './starboard';
  import type { FoodPost } from './food';
  import ChatPanel from './ChatPanel.svelte';
  import ChatPicture from './ChatPicture.svelte';
  import { splitLinks } from './chat-links';
  import type { ChatMessage } from './chat-log';
  import Cookbook from './Cookbook.svelte';
  import EventsPanel from './EventsPanel.svelte';
  import Guestbook from './Guestbook.svelte';
  import { doorOf } from './bedrooms';
  import { guestbookNews, newNotes } from './guestbook';
  import {
    isAlarmOn,
    beep,
    playAlarm,
    playDoorbell,
    playFanfare,
    playCountdown,
    playGong,
    playMidnight,
    playMention,
    wakeSounds
  } from './sounds';
  import StarredView from './StarredView.svelte';
  import { lockOf, tryOn, type Counter, type Good } from './shop';
  import ShopPanel from './ShopPanel.svelte';
  import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings';
  import { canShareScreen, shareScreen, type SharedScreen } from './stream';
  import {
    clockText,
    isCelebrating,
    newYearAt,
    PREVIEW_SECONDS,
    previewShift,
    shoutOf
  } from './newyear';
  import { GAMES } from './arcade-games';
  import ChoreList from './ChoreList.svelte';
  import ChorePanel from './ChorePanel.svelte';
  import LaundryPanel from './LaundryPanel.svelte';
  import {
    choreLine,
    inChips,
    isPlayed,
    isQuick,
    isSameChore,
    LEAST_CHORE_MS,
    PAY,
    type Chore
  } from './chores';
  import { createErrand, failLine, isErrand, LOST_ITEMS, type ErrandNow } from './errands';
  import { DROP_MS, triesLeft } from './claw';
  import type { TableName } from './table-game';
  import KaraokePanel from './KaraokePanel.svelte';
  import InstrumentPanel from './InstrumentPanel.svelte';
  import { createBand } from './instrument-sounds';
  import { createRhythm, INSTRUMENTS } from './instruments';
  import { MICROPHONE, TRIPODS } from './house';
  import LapTimer from './LapTimer.svelte';
  import GrandPrixPanel from './GrandPrixPanel.svelte';
  import TriviaPanel from './TriviaPanel.svelte';
  import { MIN_PEOPLE } from './trivia';
  import TablePanel from './TablePanel.svelte';
  import WhiteboardPanel from './WhiteboardPanel.svelte';
  import { WIDTHS, type Pen } from './whiteboard';
  import { callOf, DARTS_RULE, MAX_PLAYERS, SKIP_AFTER_MS } from './darts';
  import { createVoices } from './voice.svelte';
  import CableTuner from './CableTuner.svelte';
  import ClipQueue from './ClipQueue.svelte';
  import JukeboxPanel from './JukeboxPanel.svelte';
  import MoodPicker from './MoodPicker.svelte';
  import RemotePanel from './RemotePanel.svelte';
  import { clipOf, clipUrl, lookUpClip, MAX_CLIPS, MAX_CLIPS_EACH, type ClipLink } from './clips';
  import { createRadio, DUCKED, loudnessAt } from './radio';
  import {
    CONTROLS_BOTTOM,
    parseChannel,
    phoneBeside,
    phonePlayer,
    watchLayout,
    watchOptions
  } from './tv';
  import TvPlayer from './TvPlayer.svelte';
  import { FIRST_BEDROOM_TV } from './house';
  import { STAND_COUNT } from './arena';
  import { BLACKJACK, CHIPS, isCasinoTable, ROULETTE } from './casino';
  import CasinoPanel from './CasinoPanel.svelte';
  import {
    completeEmoji,
    emojiUrl,
    isOnlyEmojis,
    type ShownEmoji,
    splitEmojis,
    suggestEmojis
  } from './chat-emojis';
  import {
    completeMention,
    hasMention,
    hostFor,
    HOST_NAMES,
    type Host,
    isOneOf,
    splitMentions,
    endsWithMention,
    suggestMentions
  } from './chat-mentions';
  import { sideOf } from './boxing';
  import BoxingPanel from './BoxingPanel.svelte';
  import LaserPanel from './LaserPanel.svelte';
  import { ownPlayer } from './laser-tag';
  import Speedometer from './Speedometer.svelte';
  import { KART, VEHICLES } from './vehicles';
  import { VANISH } from './vanish';
  import { ACTS, actOf, suggestCommands } from './acts';
  import PickWheel from './PickWheel.svelte';
  import WrongWay from './WrongWay.svelte';
  import { radiusOf, TOUCHES, WHEEL, type TouchName } from './touches';
  import {
    BUTLER,
    EMOTES,
    MAX_CHAT_CHARS,
    SAL,
    type VisitorConnection,
    type ScreenNow
  } from './visitors.svelte';

  type Props = {
    content: MuseumContent;
    visitors: VisitorConnection;
    startAt: Destination;
    // What the quills write on the desks, and what went wrong. By whose room it's in
    drafts: Record<string, string>;
    errors: Record<string, string>;
    // The controls for the clicked exhibit, given whose room it's in
    panel: Snippet<[string, Exhibit]>;
    // The form to write the draft, given whose room we're in and what to call once it's sent
    writing: Snippet<[string, () => void]>;
    onenter: (userId: string) => void;
    onclose: () => void;
    // Can end the stream of anyone
    isAdmin: boolean;
  };
  const {
    isAdmin,
    content,
    visitors,
    startAt,
    drafts,
    errors,
    panel,
    writing,
    onenter,
    onclose
  }: Props = $props();

  // The digit to press for each emote
  // In meters
  const DOORBELL_DISTANCE = 14;
  const CONTROLS_IDLE_MS = 3000;
  const EMOTE_KEYS: Record<number, number> = Object.fromEntries(EMOTES.map((_, i) => [i + 1, i]));

  // How long messages stay in view
  const CHAT_SECONDS = 12;
  const fadeDelay = (at: number) => `${at + CHAT_SECONDS * 1000 - Date.now()}ms`;
  const isRecent = ({ at }: ChatMessage) => Date.now() - at < CHAT_SECONDS * 1000;
  // What was said is always in the corner of wider pages, next to the emotes
  const MIN_WIDTH_FOR_CHAT = 900;

  const TABLE_ICONS: Record<TableName, string> = {
    billiards: 'icon-[mdi--billiards]',
    foosball: 'icon-[mdi--soccer]',
    claw: 'icon-[mdi--teddy-bear]',
    bowling: 'icon-[mdi--bowling]',
    shooting: 'icon-[mdi--target]',
    slots: 'icon-[mdi--slot-machine]',
    roulette: 'icon-[mdi--poker-chip]',
    blackjack: 'icon-[mdi--cards-playing]'
  };

  const CONTROLS = [
    ['WASD, arrows', 'Walk'],
    ['Shift', 'Run'],
    ['Space', 'Jump, also on couches, benches and tables'],
    ['C', 'Crouch. In the pool: dive, or make a cannonball while in the air'],
    ['V', 'Get on or off your vehicle'],
    ['E, R', 'In a go-kart race: launch your shell, drop your banana. You get one of each per lap'],
    [
      'E',
      'Do what the button showing E says: sit down, play a game, pet a pet, draw on the whiteboard, change clothes at a mirror, claim or decorate a bedroom, lie down, tuck someone in... Otherwise, use the nearest door'
    ],
    [
      'R',
      'Order at the bar, take a slice of pizza, then a sip or a bite. A whole doner or slice of pizza makes you faster for a while'
    ],
    ['X', 'Sit down, or get up'],
    ['Other letters', 'What the buttons above the emotes say'],
    [
      'P',
      'Take out your phone, or put it away: a map, who is here, your chips, music, and food that is brought to you, or to someone else'
    ],
    ['B', 'Ask the butler'],
    [`1 to ${ELEVATOR_FLOORS.length}`, 'In the elevator: pick a floor'],
    ['M', 'Map, to travel anywhere'],
    [
      'At the mall',
      'The train leaves from the terrace, or use the map. E at a counter: spend the chips of the casino on clothes, accessories, phone cases, furniture and capsules, or go to the bank. There are 100 free ones every day'
    ],
    [`1 to ${EMOTES.length}`, 'React'],
    [
      'Y',
      'Dance, or do the last one again. Hold it to choose: sit, lie down, bow... Also /dance and others in the chat. Walk, or press it again, to stop'
    ],
    ['G', 'Slap whoever is in front of you. Hold it to hug, high five and more'],
    ['T, Enter', 'Chat with everyone here. :name: for an emoji, @name to call someone'],
    ['Page Up, Page Down', 'Read what was said before'],
    ['Hold F', 'Talk to the people near you'],
    ['N', 'Open your microphone, for them to hear you whenever you speak, or close it'],
    [
      'Hold, then release',
      'At the darts, billiards and bowling: throw, or shoot. Bowling: A and D step aside, moving the mouse while holding gives the ball spin'
    ],
    ['At the casino', 'Click, or Space: spin, or bet on what you point at'],
    ['At the shooting range', 'Click or Space: shoot. R: reload. Leave the pigeons alone'],
    [
      'At the laser tag',
      'Click: shoot, hold for more. Shift runs, C crouches behind low walls. Hit people, and aim at the base of the other team for 3 seconds'
    ],
    [
      'In the boxing ring',
      'Click or J: jab. Right click or K: a heavy punch. Hold Space to guard, C to duck. Press again and again to get up'
    ],
    [
      'With an instrument',
      "A to ' and the row above are its notes, Z and X lower and higher. The arrows still walk, Escape puts it down"
    ],
    ['Mouse', 'Look around. Without free look: drag'],
    ['Click', "Use what's at the dot, or point there. Without free look: what you click"],
    [
      'Hold Alt',
      'Free the mouse, for the buttons. Tap it, or Tab, for longer: click the house to look around again'
    ]
  ];

  let selectedKey = $state<string | null>(null);
  // Closes by itself when the exhibit is gone, e.g. an accepted suggestion
  let selected = $derived.by(() => {
    for (const { userId, exhibits } of Object.values(content.rooms)) {
      const exhibit = exhibits.find((exhibit) => exhibit.key === selectedKey);
      if (exhibit) return { userId, exhibit };
    }
  });
  let isWriting = $state(false);
  let isMenuOpen = $state(false);
  let isMapOpen = $state(false);
  let isRiding = $state(false);
  let isOnParkour = $state(false);
  let fallenFrom = $state.raw<{ height: number; isClean: boolean } | null>(null);
  // On a couch, with its TV in full view
  let isWatching = $state(false);
  // By index in `TVS`, also right after
  let watchedTv = $state(0);
  let screen = $derived(visitors.screens[watchedTv]);
  // A member streams on it
  let isStream = $derived(screen?.onTv?.site === 'house');
  // Ours, on the TV of the cinema. It goes on while we do something else
  let ownScreen = $state.raw<SharedScreen | null>(null);
  let screenStatus = $state<'idle' | 'starting' | `error:${string}`>('idle');
  let isGone = false;
  async function startSharing() {
    if (ownScreen || screenStatus === 'starting') return;
    screenStatus = 'starting';
    try {
      const shared = await shareScreen(() => (ownScreen = null));
      // We left while the browser asked
      if (isGone) return shared?.stop();
      ownScreen = shared;
      screenStatus = 'idle';
    } catch (err) {
      screenStatus = `error:${(err as Error).message}`;
    }
  }
  $effect(() => () => {
    isGone = true;
    untrack(() => ownScreen)?.stop();
  });
  // Ended by the admin: the browser only notices after a while
  let isOwnScreenLive = $derived(ownScreen !== null && visitors.screens[0]?.onTv?.site === 'house');
  $effect(() => {
    if (isOwnScreenLive) return () => untrack(() => ownScreen)?.stop();
  });
  // It's over for everyone: a misclick only asks, for a few seconds
  const STOP_ASKED_MS = 6000;
  // Nor does clicking twice, wherever the buttons end up
  const STOP_READY_MS = 1000;
  let isStopAsked = $state(false);
  let isStopReady = $state(false);
  $effect(() => {
    if (!isStopAsked) return;
    const ready = setTimeout(() => (isStopReady = true), STOP_READY_MS);
    const timeout = setTimeout(() => (isStopAsked = false), STOP_ASKED_MS);
    return () => {
      isStopReady = false;
      clearTimeout(ready);
      clearTimeout(timeout);
    };
  });
  function stopStream() {
    isStopAsked = false;
    if (ownScreen) return ownScreen.stop();
    fetch('/plugin-api/llm/stream/stop', { method: 'POST' }).catch((err) => console.warn(err));
  }
  // Who decides what's on it, null when we can: only in the bedrooms of others we can't
  let host = $derived.by(() => {
    const member = visitors.bedrooms[watchedTv - FIRST_BEDROOM_TV]?.member;
    return member && member.user_id !== authStore.user?.user_id ? member.username : null;
  });
  let channelText = $state('');
  // What's wrong with it
  let channelHint = $state('');
  let isCheckingClip = $state(false);
  let pageWidth = $state(0);
  let pageHeight = $state(0);
  // In the menu, on foot again when an accessory is picked: they're easier to see
  let isPreviewRiding = $state(false);
  // Counts travels, to fade in after each
  let travels = $state(0);
  // With the map: its name is on a sign for a moment
  let arrivedAt = $state<string | null>(null);
  let isChatting = $state(false);
  // Since we started writing: people are told before he hears them
  // Who of the ones who answer hears us, the closest first
  let hostsNear = $state.raw<Host[]>([]);
  let chatText = $state('');
  let lastHost = $state<Host | null>(null);
  let botMember = $state.raw<DiscordMember | null>(null);
  // Who of them it's for
  let listener = $derived.by(() => {
    const host = hostFor(chatText, hostsNear, lastHost, botMember?.username ?? null);
    return host && visitors.hosts.includes(host) ? host : null;
  });
  let chatInput = $state<HTMLInputElement>();
  let chatPanel = $state<ChatPanel>();
  // Who can be called, the closest to us first
  let chatPeople = $derived([
    ...visitors.members,
    // Not reactive, but who sits down has just said something
    ...visitors.loungers().map(({ member }) => member),
    BUTLER,
    SAL,
    ...(botMember ? [botMember] : []),
    ...visitors.messages.map(({ member }) => member).toReversed()
  ]);
  let knownPeople = $derived([
    ...chatPeople,
    ...Object.entries(content.rooms).map(([user_id, { member }]) => ({
      user_id,
      username: member.username
    })),
    ...(authStore.user ? [authStore.user] : [])
  ]);
  let knownNames = $derived([...new Set(knownPeople.map(({ username }) => username))]);
  // More than one when it changed lately
  let ownNames = $derived(
    knownPeople.filter(({ user_id }) => user_id === ownUserId).map(({ username }) => username)
  );
  const isForUs = ({ member, text }: ChatMessage) =>
    member.user_id !== ownUserId && hasMention(text, ownNames, knownNames);
  type Suggestion = {
    name: string;
    emoji?: ShownEmoji;
    /** Before the name, for the ones that aren't one of Discord's */
    icon?: string;
    avatarUrl?: string | null;
    /** What it does */
    about?: string;
    completed: string;
    /** Done at once, there's nothing to add */
    isCommand?: boolean;
  };
  let suggested = $derived.by((): Suggestion[] => {
    const emojis = suggestEmojis(chatText, visitors.emojis).map((emoji) => ({
      name: emoji.name,
      emoji,
      completed: completeEmoji(chatText, emoji.name)
    }));
    const others = chatPeople.filter(({ user_id }) => user_id !== ownUserId);
    const names = [...new Set(others.map(({ username }) => username))];
    const mentions = suggestMentions(chatText, names).map((name) => ({
      name: `@${name}`,
      icon: '👤',
      avatarUrl: others.find(({ username }) => username === name)?.avatar_url,
      completed: completeMention(chatText, name)
    }));
    const commands = suggestCommands(chatText).map((command) => ({
      name: `/${command}`,
      icon: ACTS.find((act) => act.command === command)?.emoji ?? '💃',
      about: ACTS.find((act) => act.command === command)?.name ?? 'Any dance',
      completed: `/${command}`,
      isCommand: true
    }));
    return [...commands, ...emojis, ...mentions].filter(
      ({ completed }) => completed.length <= MAX_CHAT_CHARS
    );
  });
  // By index in `suggested`: the first one again after each letter
  let picked = $derived.by(() => {
    void chatText;
    return 0;
  });
  let settings = $state(loadSettings());
  let layout = $derived(watchLayout(pageWidth, pageHeight, watchOptions(settings, screen)));
  // The ones who watch with us, and us, between the player and the buttons
  let hasAudience = $derived(isWatching && layout.fits);
  // The buttons of the TV are over the audience: they leave when the pointer rests
  let areControlsIdle = $state(false);
  let controls = $state<HTMLElement>();
  let idleTimeout: ReturnType<typeof setTimeout>;
  let hasRoomForChat = $derived(
    watchLayout(pageWidth, pageHeight, { wantsChat: true, wantsTheater: settings.isTheater })
      .chat !== null
  );
  let hasRoomForTheater = $derived(
    watchLayout(pageWidth, pageHeight, { wantsChat: true, wantsTheater: true }).column !== null
  );
  // In theater mode, everything is beside the player. Null otherwise
  let column = $derived(isWatching ? layout.column : null);
  // Of what's at the bottom of the page, from the emotes up: the panels stay above it, with --bottom
  let bottomHeight = $state(0);
  const hasMouse = window.matchMedia('(pointer: fine)').matches;
  let hasChatCorner = $derived(hasMouse && !isWatching && pageWidth >= MIN_WIDTH_FOR_CHAT);
  let isChatInCorner = $derived(hasChatCorner && (settings.hasChat || isChatting));
  // In theater mode, where the one of Twitch would be. Under the queue of clips while it's open
  let houseChat = $derived.by(() => {
    const { chat } = layout;
    if (!column || !chat || isPhoneShown) return null;
    if (!watchOptions(settings, screen).wantsHouseChat) return null;
    const share = screen?.clips && settings.hasClipQueue ? 0.5 : 0;
    return { ...chat, top: chat.top + chat.height * share, height: chat.height * (1 - share) };
  });
  let isChatShown = $derived(isChatInCorner || isChatting || houseChat !== null);
  // Someone mentions us. The chat may not be there to show it
  const MENTION_SOUND_EVERY_MS = 5000;
  // The click that brought us here counts
  wakeSounds();
  let mentionSoundAt = -Infinity;
  let mention = $state.raw<ChatMessage | null>(null);
  let isMentionShown = $state(false);
  // While the page is hidden
  let missedMentions = $state(0);
  $effect(() => {
    const { newMessage } = visitors;
    // From before we came
    if (!newMessage || Date.now() - newMessage.at > 1000) return;
    untrack(() => {
      if (callsSwarm(newMessage.text)) museum?.swarm(newMessage.member.user_id);
      if (!isForUs(newMessage)) return;
      if (document.hidden) missedMentions++;
      if (!isChatShown) {
        mention = newMessage;
        isMentionShown = true;
      }
      const now = performance.now();
      if (!settings.hasMentionSound || now - mentionSoundAt < MENTION_SOUND_EVERY_MS) return;
      mentionSoundAt = now;
      playMention();
    });
  });
  $effect(() => {
    if (isChatShown) isMentionShown = false;
    // It waits for the page to be looked at
    if (!mention || !isMentionShown || missedMentions > 0) return;
    const timeout = setTimeout(() => (isMentionShown = false), CHAT_SECONDS * 1000);
    return () => clearTimeout(timeout);
  });
  $effect(() => {
    if (missedMentions === 0) return;
    const { title } = document;
    document.title = `(${missedMentions}) ${title}`;
    return () => (document.title = title);
  });
  // Back to the latest messages
  $effect(() => {
    if (!isChatting) chatPanel?.scrollToEnd();
  });
  untrack(() => visitors.showChatLog());
  let museumDialog: HTMLDialogElement;
  const voices = untrack(() => createVoices(visitors.talk));
  // Its button is clicked when it's down for less than that, held otherwise
  const CLICK_MS = 300;
  let micPressedAt = 0;
  $effect(() => voices.setVolume(settings.voiceVolume));
  $effect(() => {
    const { microphone } = settings;
    untrack(() => voices.setMicrophone(microphone));
  });
  $effect(() => {
    if (!isMenuOpen) untrack(voices.stopTest);
  });
  // Whose room we're in, null in the hall
  let insideId = $state<string | null>(null);
  // In the elevator, waiting for someone to press a button
  let cabin = $state.raw<{ floor: Floor; goingTo: Floor | null } | null>(null);
  // The bedroom we're in, claimed or not
  let bedroomNumber = $state<number | null>(null);
  let bedroom = $derived(visitors.bedrooms[bedroomNumber ?? -1]);
  let ownBedroomNumber = $derived.by(() => {
    const own = Object.entries(visitors.bedrooms).find(
      ([, { member }]) => member.user_id === authStore.user?.user_id
    );
    return own ? Number(own[0]) : null;
  });
  // The buttons of the TV, or a panel, are where they'd be
  let areActionsOnTop = $derived(isWatching || isWriting || Boolean(selected));
  let isInOwnBedroom = $derived(bedroomNumber !== null && bedroomNumber === ownBedroomNumber);
  let wantsToDecorate = $state(false);
  // Its panel would be over the player of the TV
  let isDecorating = $derived(wantsToDecorate && isInOwnBedroom && !isWatching);
  let isReadingGuestbook = $state(false);
  let ownBedroom = $derived(visitors.bedrooms[ownBedroomNumber ?? -1]);
  let roomNews = $derived(ownBedroom ? guestbookNews(ownBedroom) : null);
  // Until there's something newer
  let dismissedNote = $state(0);
  let isNewsShown = $derived(
    ownBedroom !== undefined &&
      roomNews !== null &&
      !isReadingGuestbook &&
      newNotes(ownBedroom).at(-1)!.id > dismissedNote
  );
  // Someone rang, or what we hear after we did. `room` is where to go to answer
  let doorNews = $state.raw<{ text: string; room: number | null; icon?: string } | null>(null);
  $effect(() => {
    const { ring } = visitors;
    // From before we came
    if (!ring || performance.now() - ring.at > 1000) return;
    untrack(() => {
      const isOurs = ring.id === visitors.ownId;
      const isForUs = ring.number === ownBedroomNumber && !isOurs;
      const [own] = museum?.positions() ?? [];
      const door = doorOf(ring.number);
      const distance = own ? Math.hypot(own.x - door.x, own.z - door.z) : Infinity;
      const volume = isForUs ? 1 : 1 - distance / DOORBELL_DISTANCE;
      if (volume > 0) playDoorbell(volume);
      const host = visitors.bedrooms[ring.number]?.member;
      if (isForUs) doorNews = { text: `${ring.name} is at your door.`, room: ring.number };
      else if (isOurs && host) {
        const isHome = visitors.members.some(({ user_id }) => user_id === host.user_id);
        const text = isHome
          ? `${host.username} is in the house, and heard you.`
          : `${host.username} is out. Come in, and leave a note in the guestbook.`;
        doorNews = { text, room: null };
      }
    });
  });
  $effect(() => {
    if (!doorNews) return;
    const timeout = setTimeout(() => (doorNews = null), doorNews.room === null ? 6000 : 20_000);
    return () => clearTimeout(timeout);
  });
  // `?newyear` shows it before it's time, only to us. `?newyear=20` from 20 seconds before
  // midnight, `?newyear=-260` from 260 after
  const preview = new URLSearchParams(location.search).get('newyear');
  const clockShift =
    preview === null ? 0 : previewShift(Date.now(), Number(preview) || PREVIEW_SECONDS);
  const getNewYear = () => newYearAt(Date.now() + clockShift);
  let newYear = $state.raw(getNewYear());
  /** Cable that nobody picked isn't on during the countdown, like in `scene.ts` */
  const isPlaying = (screen: ScreenNow | undefined) =>
    screen?.onTv != null && !(screen.onTv.isDefault && newYear);
  $effect(() => {
    const interval = setInterval(() => (newYear = getNewYear()), 200);
    return () => clearInterval(interval);
  });
  // In big in the middle of the page, but never over Twitch's player
  let newYearText = $derived.by(() => {
    if (!newYear || (isWatching && isPlaying(screen))) return null;
    if (newYear.latest && newYear.latest.seconds < 7) return `Happy ${newYear.year}!`;
    const left = Math.ceil(newYear.next?.seconds ?? Infinity);
    return left <= 10 ? `${left}` : null;
  });

  $effect(() => {
    const text = newYearText;
    if (text === null || !untrack(() => settings.hasArcadeSounds)) return;
    const party = untrack(() => newYear);
    const left = Number(text);
    const shout = shoutOf((left ? party?.next : party?.latest)?.city ?? 'Paris');
    if (left) playCountdown(left, shout);
    else playMidnight(shout);
  });

  // By index in `GAMES`: the one in front of us, and the one we play
  let nearCabinet = $state<number | null>(null);
  let playedCabinet = $state<number | null>(null);
  let nearTable = $state<TableName | null>(null);
  // How many can still join
  let freePlaces = $derived({
    billiards: visitors.billiards ? 2 - visitors.billiards.players.length : 0,
    foosball: visitors.foosball?.players.filter((player) => !player).length ?? 0,
    // Everyone has the claw for themselves
    claw: visitors.claw ? 1 : 0,
    // The plugin knows which lanes are full
    bowling: visitors.bowling ? 1 : 0,
    shooting:
      visitors.shooting &&
      visitors.shooting.phase !== 'shooting' &&
      visitors.shooting.shooters.length < STAND_COUNT
        ? 1
        : 0,
    // Only the free ones are near
    slots: 1,
    roulette: visitors.casino && visitors.casino.roulette.players.length < 6 ? 1 : 0,
    blackjack: visitors.casino?.blackjack.seats.includes(null) ? 1 : 0
  });
  let isAtClaw = $state(false);
  // What each bet at the casino is
  let chip = $state(CHIPS[0]);
  let clawTries = $derived(
    visitors.claw ? triesLeft(visitors.claw, authStore.user?.user_id ?? '') : 0
  );
  $effect(() => {
    const { clawDrop } = visitors;
    // Everyone claps, once it's out
    if (!clawDrop?.is_won || clawDrop.id !== untrack(() => visitors.ownId)) return;
    const timeout = setTimeout(() => visitors.emote(EMOTES.indexOf('🎉')), DROP_MS);
    return () => clearTimeout(timeout);
  });
  function joinTable(table: TableName) {
    if (table === 'claw') isAtClaw = true;
    else if (table === 'bowling') {
      const lane = museum?.closestLane() ?? null;
      if (lane !== null) visitors.joinBowling(lane);
    } else if (table === 'shooting') visitors.joinShooting();
    else if (isCasinoTable(table)) {
      const machine = museum?.closestMachine() ?? null;
      const place = { slots: machine, roulette: ROULETTE, blackjack: BLACKJACK }[table];
      if (place !== null) visitors.gamble({ do: 'sit', table: place });
    } else visitors.joinTable(table);
  }
  function leaveTable(table: TableName) {
    if (table === 'claw') isAtClaw = false;
    else if (table === 'bowling') visitors.leaveBowling();
    else if (table === 'shooting') visitors.leaveShooting();
    else if (isCasinoTable(table)) visitors.gamble({ do: 'leave' });
    else visitors.leaveTable(table);
  }
  let playedTable = $derived.by((): TableName | null => {
    const isUs = (player: { id: number } | null) => player?.id === visitors.ownId;
    if (visitors.billiards?.players.some(isUs)) return 'billiards';
    if (visitors.foosball?.players.some(isUs)) return 'foosball';
    if (visitors.bowling?.some(({ players }) => players.some(isUs))) return 'bowling';
    if (visitors.shooting?.shooters.some(isUs)) return 'shooting';
    if (visitors.casino?.machines.some(isUs)) return 'slots';
    if (visitors.casino?.roulette.players.some(isUs)) return 'roulette';
    if (visitors.casino?.blackjack.seats.some(isUs)) return 'blackjack';
    return isAtClaw && visitors.claw ? 'claw' : null;
  });
  // Null when we don't hear it
  let stagePlace = $state.raw<StagePlace | null>(null);
  // One show at a time
  let canStartTrivia = $derived(
    visitors.hasTrivia &&
      !visitors.trivia &&
      visitors.karaoke?.songs.length === 0 &&
      content.doors.filter(({ factCount }) => factCount > 0).length >= MIN_PEOPLE
  );
  let reach = $state.raw<Reach>({
    slap: null,
    tuck: null,
    bed: false,
    isLying: false,
    butler: false,
    pet: null,
    pump: null,
    snack: null,
    chair: false,
    isSitting: false,
    attraction: null,
    thing: null,
    pizza: false,
    popcorn: false,
    jukebox: false,
    cookbook: false,
    chore: null,
    choreBoard: false,
    washer: false,
    easel: false,
    ideas: false,
    resolutions: false,
    events: false,
    marquee: false,
    slop: null,
    wheel: false,
    slopPrompt: false,
    guestbook: false,
    doorbell: null,
    remote: false,
    mood: false,
    train: null,
    stream: false,
    cable: null,
    ring: false,
    laserDoor: false,
    mirror: false,
    binoculars: false,
    zoom: null,
    instrument: null,
    tripod: null,
    tv: false,
    counter: null,
    energy: 0,
    use: null
  });
  let isNearStart = $state(false);
  let isRacing = $derived(visitors.race?.racers.some(({ id }) => id === visitors.ownId) ?? false);
  let ownRacer = $derived(
    visitors.race?.phase === 'racing'
      ? visitors.race.racers.find(({ id, total_ms }) => id === visitors.ownId && total_ms === null)
      : undefined
  );
  let isShellBehind = $state(false);
  let canJoinRace = $derived(
    visitors.bestLaps !== null &&
      !(isRacing && visitors.race?.phase !== 'over') &&
      visitors.race?.phase !== 'racing'
  );
  let boxingSide = $derived(sideOf(visitors.boxing, visitors.ownId));
  let canBox = $derived(visitors.boxing?.phase === 'waiting' && boxingSide === null);
  function joinBoxing() {
    if (canBox) visitors.joinBoxing();
  }
  let laserTag = $derived(visitors.laserTag);
  // In the hall of the laser tag
  let laserPlayer = $derived(ownPlayer(laserTag, visitors.ownId));
  // The others are only seen from up close in there: not on maps
  let hiddenFromUs = $derived(
    laserPlayer && laserTag?.phase === 'playing'
      ? laserTag.players.filter(({ team }) => team !== laserPlayer.team).map(({ id }) => id)
      : []
  );
  const shownPositions = () =>
    (museum?.positions() ?? []).filter(({ id }) => id === null || !hiddenFromUs.includes(id));
  function joinRace() {
    if (canJoinRace) visitors.joinRace(KART);
  }
  let isOrdering = $state(false);
  // On its way to us, from someone else
  let present = $derived(presentFor(visitors.orders?.queue ?? [], visitors.ownId));
  let heldDoners = $derived(
    [DONER, SECOND_DONER].filter((doner) => isWorn(settings.accessories, doner)).length
  );
  function holdDoners(count: number) {
    [DONER, SECOND_DONER].forEach((doner, i) => {
      if (isWorn(settings.accessories, doner) !== i < count)
        settings.accessories = toggleAccessory(settings.accessories, doner);
    });
  }
  let isTriviaShown = $derived(
    visitors.trivia !== null && (stagePlace?.seesTrivia ?? false) && !isWatching
  );
  let isPickingSong = $state(false);
  let isSongQueued = $derived(
    visitors.karaoke?.songs.some(({ singer }) => singer === visitors.ownId) ?? false
  );
  let singer = $derived(visitors.karaoke?.playing ? visitors.karaoke.songs[0].singer : null);
  // Our own turn can also come while we're somewhere else
  let hasKaraoke = $derived(
    visitors.karaoke !== null &&
      !visitors.trivia &&
      !isWatching &&
      (isPickingSong ||
        isSongQueued ||
        (stagePlace?.isInAudience && visitors.karaoke.songs.length > 0))
  );
  function pickSong() {
    if (!visitors.karaoke || visitors.trivia || isSongQueued) return;
    museum?.stopWalking();
    isPickingSong = true;
  }

  const band = createBand();
  $effect(() => band.setVolume(settings.instrumentVolume));
  $effect(() => band.show(visitors.instruments ?? [], visitors.ownId));
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing shows it
  const rhythms = new Map<number, ReturnType<typeof createRhythm>>();
  visitors.listenToNotes((id, notes) => {
    const instrument = visitors.instruments?.indexOf(id) ?? -1;
    if (instrument === -1 || !museum) return;
    const rhythm = rhythms.get(id) ?? createRhythm();
    rhythms.set(id, rhythm);
    for (const [pitch, at, isOn] of notes) {
      const now = performance.now();
      const delay = rhythm(at, now) - now;
      band.play(id, instrument, pitch, isOn, delay);
      if (isOn) setTimeout(() => museum?.showNote(id), delay);
    }
  });
  let ownInstrument = $derived.by(() => {
    const index = visitors.ownId === null ? -1 : visitors.instruments?.indexOf(visitors.ownId);
    return index === undefined || index === -1 ? null : index;
  });
  let instrumentPanel = $state<ReturnType<typeof InstrumentPanel>>();
  function putDownInstrument() {
    visitors.putDownInstrument();
    museum?.leaveChair();
  }

  let wantsMusic = $state(false);
  const isSomeoneTalking = () =>
    isAlarmOn() ||
    newYearText !== null ||
    voices.isTalking ||
    // Not someone, but it's the same for the music
    (reach.cable !== null && settings.streamVolume > 0) ||
    band.isHeard() ||
    visitors.others().some(({ id }) => voices.isHeard(id));
  let hasRadioProblem = $state(false);
  const radio = createRadio((hasProblem) => (hasRadioProblem = hasProblem));
  let radioStation = $derived(
    visitors.music?.playing ? null : (visitors.radio?.playing?.station ?? null)
  );
  let loudness = 0.5;
  $effect(() => {
    // Another jukebox: from silence, little by little
    void visitors.heardFloor;
    loudness = 0;
  });
  function hearRadio(ear: { x: number; z: number }) {
    const isOn = settings.hasRadio && !isMusicQuiet;
    // Little by little, for who gets out of the elevator or travels with the map
    loudness += (loudnessAt(ear) - loudness) * 0.05;
    const volume = settings.musicVolume * loudness * (isSomeoneTalking() ? DUCKED : 1);
    radio.update(radioStation?.url ?? null, isOn ? volume : 0);
  }
  // The wardrobe: at a mirror until we walk away, or anywhere from the menu
  let wantsOutfit = $state<'mirror' | 'anywhere' | null>(null);
  let isTryingOn = $derived(wantsOutfit !== null && !isDecorating && !isWatching);
  let ownUserId = $derived(authStore.user?.user_id);
  $effect(() => {
    if (!reach.mirror && wantsOutfit === 'mirror') wantsOutfit = null;
  });
  // The mall: at one of its counters, until we walk away
  let isAtMall = $state(false);
  let hasMall = $derived(visitors.mall !== null);
  $effect(() => {
    // For the free chips of the day
    if (isAtMall && hasMall) untrack(() => visitors.shop({ do: 'enter' }));
  });
  let wantsCounter = $state(false);
  let counter = $derived(
    wantsCounter && visitors.mall && !isWatching && !isDecorating && !isTryingOn
      ? reach.counter
      : null
  );
  $effect(() => {
    if (!reach.counter) wantsCounter = false;
  });
  // Only on our page, until its panel closes
  let tried = $state.raw<Good | null>(null);
  $effect(() => {
    if (counter !== 'clothes' && counter !== 'accessories' && counter !== 'phones') tried = null;
  });
  const lockHere = (good: Good | undefined) => lockOf(good, visitors.mall, visitors.wallet);
  let ownOutfit = $derived(visitors.outfits?.[ownUserId ?? ''] ?? PLAIN_OUTFIT);
  let shownLook = $derived.by(() => {
    const own = { outfit: ownOutfit, accessories: settings.accessories };
    return tried ? tryOn(tried, own) : own;
  });
  // In mirrors, and for our own eyes
  let shownOutfits = $derived(
    tried && visitors.outfits && ownUserId
      ? { ...visitors.outfits, [ownUserId]: shownLook.outfit }
      : visitors.outfits
  );
  function wearGood(good: Good) {
    const look = tryOn(good, { outfit: ownOutfit, accessories: settings.accessories });
    if ('accessory' in good.unlocks) settings.accessories = look.accessories;
    else visitors.wearOutfit(look.outfit);
    tried = null;
  }
  const COUNTER_ACTIONS: Record<Counter, string> = {
    clothes: '👘 Look at the clothes',
    accessories: '🎭 Look at the accessories',
    furniture: '🛋️ Look at the furniture',
    capsules: '🔮 Try the capsule machine',
    phones: '📱 Look at the phone cases',
    bank: '🏦 Go to the bank'
  };
  // Everyone at the mall hears about the best ones
  let mallNotice = $state<string | null>(null);
  $effect(() => {
    const opened = visitors.openedCapsule;
    if (!opened || opened.id === untrack(() => visitors.ownId) || !untrack(() => isAtMall)) return;
    const { name, emoji, rarity } = CAPSULES[opened.capsule] ?? CAPSULES[0];
    if (rarity !== 'very rare') return;
    mallNotice = `${emoji} ${opened.name} got a very rare capsule: ${name}!`;
    const timer = setTimeout(() => (mallNotice = null), 8000);
    return () => clearTimeout(timer);
  });

  let isPickingMusic = $derived(wantsMusic && reach.jukebox && visitors.music !== null);
  // Not again when we come back
  $effect(() => {
    if (!reach.jukebox) wantsMusic = false;
  });

  let wantsRemote = $state(false);
  let hasRemote = $derived(wantsRemote && reach.remote && !isWatching);
  $effect(() => {
    if (!reach.remote) wantsRemote = false;
  });
  function toggleRemote() {
    if (!reach.remote || !visitors.screens[0]) return;
    wantsRemote = !wantsRemote;
    // The one its buttons are for
    watchedTv = 0;
    channelHint = '';
  }

  let wantsMood = $state(false);
  let isPickingMood = $derived(wantsMood && reach.mood && visitors.mood !== null);
  $effect(() => {
    if (!reach.mood) wantsMood = false;
  });

  // The chores: the one we do, until the plugin says that it's done, or that it isn't ours
  let chore = $state.raw<Chore | null>(null);
  let choreCount = $state(0);
  let errand = $derived(isErrand(chore) ? createErrand(chore, performance.now()) : null);
  // The machine is on, with the sheets we carry
  let isWashing = $state(false);
  let isAtChore = $derived(isPlayed(chore) || (isWashing && errand !== null));
  let errandNow = $state.raw<ErrandNow | null>(null);
  let isReadingChores = $state(false);
  let choreNotice = $state<string | null>(null);
  let choreNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  let wasAtChore = false;
  function noticeChore(line: string) {
    choreNotice = line;
    clearTimeout(choreNoticeTimer);
    choreNoticeTimer = setTimeout(() => (choreNotice = null), 4000);
  }
  function startChore(asked: Chore) {
    const next: Chore =
      asked.kind === 'doner' ? { ...asked, to: museum?.donerCustomer() ?? null } : asked;
    if (isErrand(chore) || isSameChore(chore, next)) return;
    chore = next;
    errandNow = null;
    isWashing = false;
    choreCount++;
    wasAtChore = false;
    if (isPlayed(next)) museum?.stopWalking();
    visitors.startChore(next);
  }
  function leaveChore() {
    if (!chore) return;
    chore = null;
    visitors.stopChore();
  }
  function finishChore() {
    wasAtChore = true;
    visitors.finishChore();
  }
  function moveErrand(now: ErrandNow) {
    if (!isErrand(chore) || errandNow?.result) return;
    if (now.visited > (errandNow?.visited ?? 0) && settings.hasArcadeSounds) {
      beep([700, 1100, 0.12]);
    }
    errandNow = now;
    if (now.result === 'done') finishChore();
    else if (now.result) {
      noticeChore(failLine(chore.kind, now.result));
      leaveChore();
    }
  }
  $effect(() => {
    const { choreDone: done } = visitors;
    untrack(() => {
      if (!done) return;
      if (done.chore.kind === 'doner' && done.chore.to === visitors.ownId) {
        const from = visitors.others().find(({ id }) => id === done.id)?.member.username;
        noticeChore(`🥙 ${from ?? 'Someone'} brought you a doner`);
        if (heldDoners === 0) holdDoners(1);
      }
      if (done.id !== visitors.ownId) return;
      const ownUserId = authStore.user?.user_id;
      const own = visitors.chores?.helpers.find(({ member }) => member.user_id === ownUserId);
      const arePink = errandNow?.sheets === 'pink';
      noticeChore(choreLine(done.chore, done.chips, own?.chips ?? 0, arePink));
      if (done.chips > 0 && settings.hasArcadeSounds) beep([900, 1500, 0.12]);
      const wasWashing = chore?.kind === 'plate';
      chore = null;
      // One after the other
      if (wasWashing && reach.chore?.kind === 'plate' && visitors.chores?.plates) {
        startChore({ kind: 'plate' });
      }
    });
  });
  $effect(() => {
    const isOurs = visitors.chores?.doing.some(({ id }) => id === visitors.ownId) ?? false;
    untrack(() => {
      if (isOurs) wasAtChore = true;
      else if (wasAtChore) chore = null;
    });
  });
  // Nothing to play for these: only to stay there
  $effect(() => {
    if (!isQuick(chore)) return;
    const timer = setTimeout(finishChore, LEAST_CHORE_MS);
    return () => clearTimeout(timer);
  });
  $effect(() => {
    if (isQuick(chore) && !isSameChore(reach.chore, chore)) untrack(leaveChore);
  });

  // Group photos. Everyone sees the timer
  let photoTimer = $derived(visitors.photos?.timer ?? null);
  // Null without one, or when its picture never came
  let photoSeconds = $state<number | null>(null);
  let photoNotice = $state<string | null>(null);
  let photoNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  // The last one we took
  let ownPhoto = $state.raw<{ url: string; status: string } | null>(null);
  function startPhoto(tripod: number) {
    if (!visitors.photos || photoSeconds !== null) return;
    const wait = visitors.photos.freeAt - performance.now();
    if (wait <= 0) return visitors.startPhoto(tripod);
    photoNotice = `Out of film: the next photo in ${Math.ceil(wait / 60_000)} min`;
    clearTimeout(photoNoticeTimer);
    photoNoticeTimer = setTimeout(() => (photoNotice = null), 5000);
  }
  const othersInHouse = () =>
    visitors.others().flatMap(({ pose }) => (pose.place === null ? [pose] : []));
  function closeOwnPhoto() {
    if (ownPhoto) URL.revokeObjectURL(ownPhoto.url);
    ownPhoto = null;
  }
  $effect(() => {
    const timer = photoTimer;
    if (!timer) {
      photoSeconds = null;
      return;
    }
    const update = () => {
      const seconds = (timer.at - performance.now()) / 1000;
      photoSeconds = seconds < -20 ? null : Math.max(0, Math.ceil(seconds));
    };
    update();
    const interval = setInterval(update, 100);
    const shutter =
      timer.by === visitors.ownId
        ? setTimeout(() => developPhoto(timer.tripod), timer.at - performance.now())
        : undefined;
    return () => {
      clearInterval(interval);
      clearTimeout(shutter);
    };
  });
  async function developPhoto(tripod: number) {
    const photo = museum?.takePhoto(tripod);
    if (!photo) return;
    const picture = await new Promise<Blob | null>((done) =>
      photo.canvas.toBlob(done, 'image/jpeg', 0.92)
    );
    if (!picture) return;
    closeOwnPhoto();
    const url = URL.createObjectURL(picture);
    ownPhoto = { url, status: 'Sending it to Discord…' };
    const problem = await sendPhoto(picture, photo.people);
    if (ownPhoto?.url !== url) return;
    ownPhoto = { url, status: problem ?? 'Posted in the general channel' };
    if (!problem)
      setTimeout(() => {
        if (ownPhoto?.url === url) closeOwnPhoto();
      }, 12_000);
  }

  let isNearBoard = $state(false);
  let wantsToDraw = $state(false);
  let isDrawing = $derived(wantsToDraw && isNearBoard && visitors.hasWhiteboard);
  // Our own drawings, on the easel
  let wantsToPaint = $state(false);
  let ownPaintings = $derived(
    (visitors.paintings?.list ?? []).filter(
      ({ artist }) => artist.user_id === authStore.user?.user_id
    )
  );
  // The latest one until we pick another
  let pickedPainting = $state<number | null>(null);
  let painting = $derived(
    wantsToPaint && reach.easel
      ? (ownPaintings.find(({ id }) => id === pickedPainting) ?? ownPaintings.at(-1))
      : undefined
  );
  let isPainting = $derived(painting !== undefined);
  let paintingId = $derived(painting?.id ?? null);
  function startPainting() {
    if (ownPaintings.length === 0) visitors.addPainting();
    wantsToPaint = true;
  }
  function newPainting() {
    const empty = ownPaintings.find(({ is_empty }) => is_empty);
    pickedPainting = empty?.id ?? null;
    if (!empty) visitors.addPainting();
  }
  $effect(() => {
    if (!reach.easel) wantsToPaint = false;
  });
  $effect(() => {
    const id = paintingId;
    if (id === null) return;
    // The list changes with it: only for another drawing
    untrack(() => visitors.openPainting(id));
    return () => untrack(() => visitors.openPainting(null));
  });
  let pen = $state.raw<Pen>({ color: 1, width: WIDTHS[1].width });

  let isNearDarts = $state(false);
  let isPlayingDarts = $derived(
    visitors.darts?.players.some(({ id }) => id === visitors.ownId) ?? false
  );
  let dartsCall = $derived(visitors.darts && callOf(visitors.darts));
  // Only what's thrown while we play, once
  let announcedThrows: number | undefined;
  $effect(() => {
    const throws = visitors.darts?.throws;
    if (throws === announcedThrows) return;
    announcedThrows = throws;
    if (!dartsCall || !isPlayingDarts || !untrack(() => settings.hasAnnouncer)) return;
    const speech = new SpeechSynthesisUtterance(dartsCall);
    speech.lang = 'en-GB';
    // Once it's in the board
    setTimeout(() => {
      speechSynthesis.cancel();
      speechSynthesis.speak(speech);
    }, 350);
  });
  // Someone does nothing: the others can go on without them
  let canSkipTurn = $state(false);
  $effect(() => {
    const { turn, throws, winner } = visitors.darts ?? {};
    void throws;
    canSkipTurn = false;
    if (!isPlayingDarts || turn === visitors.ownId || winner !== null) return;
    const timeout = setTimeout(() => (canSkipTurn = true), SKIP_AFTER_MS + 500);
    return () => clearTimeout(timeout);
  });

  // What we look at closely, while we're in front of it
  let secretPanel = $state<SecretPanel | null>(null);
  $effect(() => {
    if (reach.thing === null) secretPanel = null;
  });

  // Our phone, an accessory like what we eat: only one of them is in our hand
  let isPhoneOut = $derived(isWorn(settings.accessories, PHONE));
  // What we held before, for when it's put away
  let setAside = $state(0);
  let phoneApp = $state<PhoneApp | null>(null);
  let isTypingOnPhone = $state(false);
  // On the couches it's next to the player, or under it
  let phonePlace = $derived(
    isWatching ? phoneBeside(pageWidth, pageHeight, watchOptions(settings, screen)) : null
  );
  // It leaves its place to everything else on the right, and to what takes both hands
  let hasRoomForPhone = $derived(
    (!isWatching || phonePlace !== null) &&
      !selected &&
      !isWriting &&
      !isDecorating &&
      !isTryingOn &&
      !isDrawing &&
      !isPainting &&
      !isPlayingDarts &&
      !isTriviaShown &&
      !hasKaraoke &&
      !hasRemote &&
      !isPickingMood &&
      counter === null &&
      secretPanel === null &&
      boxingSide === null &&
      !laserPlayer &&
      playedCabinet === null &&
      playedTable === null &&
      !(visitors.race && (isRacing || isNearStart)) &&
      // What's at the bottom of smaller pages
      !(isChatting && !isChatInCorner) &&
      // On its side it's wider: over the buttons of the elevator
      !(cabin && pageWidth < (phoneApp === 'tv' ? 1250 : 640))
  );
  let isPhoneShown = $derived(isPhoneOut && hasRoomForPhone && !isOrdering);
  const withoutPhone = () => (settings.accessories & ~(1 << PHONE)) | setAside;
  function togglePhone() {
    if (isPhoneShown) {
      settings.accessories = withoutPhone();
      return;
    }
    // Our order is on it too
    isOrdering = false;
    if (isPhoneOut) return;
    setAside = settings.accessories & IN_RIGHT_HAND;
    settings.accessories = toggleAccessory(settings.accessories, PHONE);
  }
  $effect(() => {
    if (!isTypingOnPhone) return;
    // Else the browser takes the mouse again as soon as we leave the field
    return () => (isMouseFree = true);
  });
  function mentionInChat(username: string) {
    startChatting();
    chatText = `${chatText}@${username} `;
    // When we were writing already
    chatInput?.focus();
  }

  // ponytail: loaded once, what's starred while we're here shows up on the next visit
  let starboard = $state.raw<StarboardPost[]>([]);
  loadPosts('starboard').then((posts) => (starboard = posts));
  let slop = $state.raw<StarboardPost[]>([]);
  if (isSlopOff(Date.now())) loadPosts('slop').then((posts) => (slop = slopPicks(posts)));
  // What goes on during the Slop-Off
  const slopLive = isSlopOff(Date.now()) ? followSlopOff() : null;
  // Whose game its panel starts with, by user. Undefined while it's closed
  let shownSlop = $state<string | null>();
  let isReadingWheel = $state(false);
  // The terminal
  let isPrompting = $state(false);
  let canVoteSlop = $state(false);
  $effect(() => {
    if (!slopLive) return;
    visitors.listenToSlop(slopLive.hear);
    return slopLive.stop;
  });
  $effect(() => {
    if (!slopLive) return;
    let step = slopStep(slopNow() / 1000);
    const update = () => {
      const now = slopNow() / 1000;
      canVoteSlop = isVoteOpen(now) && slopLive.slop?.winner === null;
      const last = step;
      step = slopStep(now);
      // Also back, when `?slopoff=` stops to count
      if (step <= last) return;
      // Announced by the admin, who can be early or late
      const isRule = RULES.some((rule) => rule.step === step);
      if (rulesOf(slopLive.slop).some((rule) => rule.step === step)) return;
      const { name, todo, line } = SLOP_STEPS[step];
      soundAlarm();
      museum?.announce(line);
      doorNews = {
        text: isRule ? `${name}: any moment now.` : `${name}! ${todo}.`,
        room: null,
        icon: '📣'
      };
    };
    untrack(update);
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  });
  let shout = $state.raw<Shout | null>(null);
  // Never over the players of Twitch and YouTube. Live streams of members aren't one
  let isShoutShown = $derived.by(() => {
    const { site } = visitors.screens[isWatching ? watchedTv : 0]?.onTv ?? {};
    const hasPlayer = isWatching || (phonePicture !== null && pageWidth < 640);
    return shout !== null && !(hasPlayer && (site === 'twitch' || site === 'youtube'));
  });
  function soundAlarm() {
    const next = (shout = randomShout());
    void playAlarm(next.said);
    // Once it's gone, also when it wasn't shown
    setTimeout(() => {
      if (shout === next) shout = null;
    }, 4250);
  }
  // To bet: with the chips of the day
  $effect(() => {
    if (shownSlop === undefined) return;
    untrack(() => {
      visitors.showWallet();
      visitors.shop({ do: 'enter' });
    });
  });
  // Undefined until we know whether our bets were paid
  let toldWon: number | null | undefined;
  $effect(() => {
    if (!slopLive?.slop) return;
    const won = slopLive.slop.own_won ?? null;
    const isNew = toldWon === null && won !== null && ownBets(slopLive.slop) > 0;
    toldWon = won;
    if (!isNew) return;
    const lost = 'You bet on the wrong slop. The pot goes to others.';
    doorNews = {
      text: won ? `Your bets on the Slop-Off gave you ${won} chips!` : lost,
      room: null,
      icon: '🪙'
    };
  });
  // Undefined until we know whether it was spun before
  let toldSpin: number | null | undefined;
  $effect(() => {
    if (!slopLive?.slop) return;
    const spin = slopLive.slop.wheel?.spin ?? null;
    const isNew = toldSpin !== undefined && spin !== null && spin.at !== toldSpin;
    toldSpin = spin?.at ?? null;
    if (!isNew || spin.age >= SPIN_MS) return;
    untrack(() => {
      const { name, icon } = RULES[wheelKind(slopLive.slop?.wheel)];
      const text = `${name}: the wheel is spinning, next to the TV of the cinema!`;
      doorNews = { text, room: null, icon };
    });
  });
  // When the latest was. Undefined until we know what was announced already
  let toldRuleAt: number | undefined;
  $effect(() => {
    if (!slopLive?.slop) return;
    const latest = rulesOf(slopLive.slop).toSorted((a, b) => b.at - a.at)[0];
    const isNew = toldRuleAt !== undefined && latest && latest.at > toldRuleAt;
    // One that's taken back doesn't make the other one new again
    toldRuleAt = Math.max(toldRuleAt ?? 0, latest?.at ?? 0);
    if (!isNew) return;
    untrack(() => {
      soundAlarm();
      museum?.announce(`${latest.name}: “${latest.text}”. ${latest.line}`);
      doorNews = { text: `${latest.name}: ${latest.text}`, room: null, icon: latest.icon };
    });
  });
  // Undefined until we know whether there's one already
  let toldWinner: string | null | undefined;
  $effect(() => {
    if (!slopLive?.slop) return;
    const winner = winnerOf(slopLive.slop)?.member ?? null;
    const isNew = toldWinner !== undefined && winner !== null && winner.user_id !== toldWinner;
    toldWinner = winner?.user_id ?? null;
    if (!isNew) return;
    untrack(() => {
      playGong();
      playFanfare();
      museum?.announce(
        `Ladies and gentlemen, the champion of slop: ${winner.username}! I have never been so proud, nor so confused.`
      );
      doorNews = { text: `${winner.username} wins the Slop-Off!`, room: null, icon: '🏆' };
    });
  });
  // Same as the starboard
  let food = $state.raw<FoodPost[]>([]);
  loadPosts<FoodPost>('food').then((posts) => (food = posts));
  // Someone left the cookbook open at a picture posted since then. Once each: it may be gone
  let reloadedFor: string | null = null;
  $effect(() => {
    const id = visitors.cookbook;
    if (!id || id === reloadedFor || food.length === 0 || food.some((post) => post.id === id)) {
      return;
    }
    reloadedFor = id;
    loadPosts<FoodPost>('food').then((posts) => {
      if (posts.length > 0) food = posts;
    });
  });
  let leftOpenAt = $derived(food.find(({ id }) => id === visitors.cookbook) ?? null);
  let isReadingCookbook = $state(false);
  let isReadingIdeas = $state(false);
  let isReadingResolutions = $state(false);
  let isReadingEvents = $state(false);
  // The movie nights of the marquee
  let isPlanning = $state(false);
  let ideas = $derived(sortIdeas(visitors.ideas ?? []));
  $effect(() => {
    if (!visitors.canAnswerIdeas) return;
    for (const { id } of newlyBuilt(visitors.ideas ?? [])) {
      visitors.answerIdea(id, 'done', BUILT[id]);
    }
  });
  // The ones of ours the butler already told us about, by id
  const TOLD_IDEAS_KEY = 'house_told_ideas';
  let ownBuilt = $derived(
    ideas.filter(
      ({ status, member }) => status === 'done' && member.user_id === authStore.user?.user_id
    )
  );
  function takeIdeaNews(): string | null {
    if (ownBuilt.length === 0) return null;
    const told: number[] = JSON.parse(localStorage.getItem(TOLD_IDEAS_KEY) ?? '[]');
    const idea = ownBuilt.find(({ id }) => !told.includes(id));
    if (!idea) return null;
    localStorage.setItem(TOLD_IDEAS_KEY, JSON.stringify([...told, idea.id]));
    return builtLine(idea);
  }
  // The one we look at up close
  // Whose pictures we look at
  let pictured = $state.raw<ChatMessage | null>(null);
  let starredAt = $state.raw<{ board: Board; id: string } | null>(null);
  let starred = $derived(
    (starredAt ? { food, slop, starboard }[starredAt.board] : []).find(
      ({ id }) => id === starredAt?.id
    )
  );
  let error = $derived(errors[selected?.userId ?? insideId ?? '']);
  let sceneError = $state(false);
  let museum = $state.raw<ReturnType<typeof createLoreMuseum>>();

  function mountMuseum(canvas: HTMLCanvasElement) {
    return untrack(() => {
      try {
        const callbacks: Parameters<typeof createLoreMuseum>[1] = {
          onlook: (isLocked, isLost) => {
            isLooking = isLocked;
            if (isLocked) isMouseFree = false;
            if (!isLost) return;
            isMouseFree = true;
            lookLostAt = performance.now();
          },
          onaim: (hasTarget) => (isAiming = hasTarget),
          onselect: (target) => {
            if (target.type === 'shop') {
              if (visitors.orders) isOrdering = !isOrdering;
              // From an older plugin
              else settings.accessories = toggleAccessory(settings.accessories, DONER);
              return;
            }
            if (target.type === 'bedroom') {
              // Moving out of the one we have needs a click on the button
              if (isInOwnBedroom) wantsToDecorate = !wantsToDecorate;
              else if (ownBedroomNumber === null) claimBedroom();
              return;
            }
            if (target.type === 'doorbell') {
              if (reach.doorbell === target.number) visitors.ringDoorbell(target.number);
              return;
            }
            if (target.type === 'guestbook') {
              if (reach.guestbook) openGuestbook();
              return;
            }
            if (target.type === 'darts') {
              if (visitors.darts) visitors.joinDarts();
              return;
            }
            if (target.type === 'jukebox') {
              if (reach.jukebox && visitors.music) wantsMusic = !wantsMusic;
              return;
            }
            if (target.type === 'remote') return toggleRemote();
            if (target.type === 'mood') {
              if (reach.mood) wantsMood = !wantsMood;
              return;
            }
            if (target.type === 'mirror') {
              if (reach.mirror) wantsOutfit = wantsOutfit ? null : 'mirror';
              return;
            }
            if (target.type === 'counter') {
              if (reach.counter === target.counter && visitors.mall) wantsCounter = !wantsCounter;
              return;
            }
            if (target.type === 'tripod') {
              if (reach.tripod !== null) startPhoto(reach.tripod);
              return;
            }
            if (target.type === 'whiteboard') {
              if (isNearBoard && visitors.hasWhiteboard) wantsToDraw = !wantsToDraw;
              return;
            }
            if (target.type === 'easel') {
              if (isPainting) wantsToPaint = false;
              else if (reach.easel) startPainting();
              return;
            }
            if (target.type === 'boxing') {
              if (reach.ring) joinBoxing();
              return;
            }
            if (target.type === 'laserTag') {
              if (reach.laserDoor) visitors.joinLaserTag();
              return;
            }
            if (target.type === 'race') {
              joinRace();
              return;
            }
            if (target.type === 'trivia') {
              if (canStartTrivia) visitors.startTrivia();
              return;
            }
            if (target.type === 'instrument') {
              visitors.takeInstrument(target.instrument);
              return;
            }
            if (target.type === 'stage') {
              pickSong();
              return;
            }
            if (target.type === 'table') {
              if (freePlaces[target.table] > 0) joinTable(target.table);
              return;
            }
            created.stopWalking();
            isMapOpen = target.type === 'map';
            isWriting = target.type === 'desk';
            selectedKey = target.type === 'exhibit' ? target.key : null;
            starredAt = target.type === 'starred' ? target : null;
            isReadingCookbook = target.type === 'cookbook';
            isReadingEvents = target.type === 'events' && visitors.events !== null;
            isReadingChores = target.type === 'chores';
            isWashing = target.type === 'washer';
            isReadingIdeas = target.type === 'ideas' && visitors.ideas !== undefined;
            isReadingResolutions =
              target.type === 'resolutions' && visitors.resolutions !== undefined;
            isPlanning = target.type === 'marquee';
            shownSlop = target.type === 'slop' ? (reach.slop?.game ?? null) : undefined;
            isReadingWheel = target.type === 'wheel' && slopLive?.slop?.wheel !== undefined;
            isPrompting = target.type === 'slopPrompt' && !!slopLive?.prompt;
          },
          onenter: (userId) => {
            insideId = userId;
            selectedKey = null;
            if (userId !== null) onenter(userId);
          },
          onbedroom: (number) => {
            bedroomNumber = number;
            wantsToDecorate = false;
            isReadingGuestbook = false;
          },
          onnearcabinet: (cabinet) => (nearCabinet = cabinet),
          onarcade: (cabinet) => (playedCabinet = cabinet),
          onarcadescore: (cabinet, score) => {
            const isRecord = score > (visitors.arcade?.[cabinet]?.[0]?.score ?? 0);
            visitors.addArcadeScore(cabinet, score);
            // For the others to notice
            if (isRecord) visitors.emote(EMOTES.indexOf('🎉'));
          },
          arcade: () => visitors.arcade,
          climbs: () => visitors.climbs,
          onclimbed: (finish) => {
            const best = visitors.climbs?.[finish.course];
            visitors.finishClimb(finish);
            const isAtTop = finish.course === 1;
            if (isAtTop && heldDoners === 0) holdDoners(1);
            if (isAtTop || (best && finish.ms < (best[0]?.ms ?? Infinity))) {
              visitors.emote(EMOTES.indexOf('🎉'));
            }
          },
          onnearboard: (isNear) => {
            isNearBoard = isNear;
            wantsToDraw = false;
          },
          pen: () => (isDrawing || isPainting ? pen : null),
          paintings: () => visitors.paintings,
          paintedAt: visitors.paintedAt,
          takePainted: visitors.takePainted,
          ownPainting: () => paintingId,
          takeDrawn: visitors.takeDrawn,
          ondraw: (line, painting) => {
            if (painting === null) visitors.draw(line);
            else visitors.paint(painting, line);
          },
          onneardarts: (isNear) => (isNearDarts = isNear),
          instruments: () => visitors.instruments,
          onputdown: visitors.putDownInstrument,
          onthrow: visitors.throwDart,
          darts: () => visitors.darts,
          onneartable: (table) => (nearTable = table),
          karaoke: () => visitors.karaoke,
          mood: () => visitors.mood ?? 0,
          trainShift: () => visitors.trainShift,
          onshifttrain: visitors.shiftTrain,
          trivia: () => visitors.trivia,
          race: () => ({
            race: visitors.race,
            bestLaps: visitors.bestLaps ?? {},
            ownLap: visitors.ownLap
          }),
          pets: visitors.pets,
          onpet: visitors.pet,
          chores: () => visitors.chores,
          onchore: startChore,
          errand: () => errand,
          onerrand: moveErrand,
          onleavebed: visitors.leaveBed,
          onhold: (snack) => {
            if (snack === null && heldSnack(settings.accessories) === null) return;
            settings.accessories = holdSnack(settings.accessories, snack);
          },
          onfinishdoner: () => {
            holdDoners(heldDoners - 1);
            ownEmotes.push({ id: nextEmoteId++, emoji: '⚡' });
          },
          takeButlerAnswer: visitors.takeButlerAnswer,
          takeSalAnswer: visitors.takeSalAnswer,
          takeSecretHint: visitors.takeSecretHint,
          ideas: () => ideas,
          resolutions: () => visitors.resolutions,
          events: () => visitors.events,
          slop: () => slopLive?.slop ?? null,
          slopPrompt: () => slopLive?.prompt ?? null,
          takeSlopThrows: () => slopLive?.takeThrows() ?? [],
          movieNights: () => visitors.movieNights,
          takeIdeaNews,
          hasSecrets: () => visitors.hasSecrets,
          onsecret: visitors.findSecret,
          onsecretpanel: (panel) => (secretPanel = panel),
          takeSecretNews: visitors.takeSecretNews,
          honoured: () => visitors.secrets?.honoured ?? [],
          // The parrot wouldn't dare to repeat the butler, nor the others who answer
          lastSaid: () =>
            visitors.messages.findLast(
              ({ discordId, member }) =>
                discordId === null &&
                member !== BUTLER &&
                member.user_id !== SAL.user_id &&
                member.user_id !== visitors.bot()?.member.user_id
            ) ?? null,
          guestbookNews: () => roomNews,
          orders: () => visitors.orders,
          ontakeorder: (order) => {
            visitors.takeOrder();
            isOrdering = false;
            const { count, snack } = dishOf(order);
            if (snack === null) holdDoners(count);
            else settings.accessories = holdSnack(settings.accessories, snack);
          },
          onbinorder: visitors.binOrder,
          takeTouches: visitors.takeTouches,
          ontouch: (target, touch) => {
            if (!visitors.knownTouches.includes(touch)) return;
            visitors.touch(target, touch);
            // They don't see their own hands
            ownEmotes.push({ id: nextEmoteId++, emoji: TOUCHES[touch].emoji });
          },
          onreach: (newReach) => (reach = newReach),
          onnearstart: (isNear) => (isNearStart = isNear),
          onracegate: visitors.passGate,
          onleaverace: visitors.leaveRace,
          onthrowitem: visitors.throwItem,
          onhititem: visitors.hitItem,
          onstopshell: visitors.stopShell,
          onshellbehind: (isBehind) => (isShellBehind = isBehind),
          onstage: (place) => {
            stagePlace = place;
            if (!place.isNear) isPickingSong = false;
          },
          onshoot: visitors.shootBilliards,
          billiards: () => ({ game: visitors.billiards, shot: visitors.billiardsShot }),
          bowling: () => ({ games: visitors.bowling, throws: visitors.bowlingThrows }),
          onbowl: visitors.throwBowling,
          shooting: () => visitors.shooting,
          takeShots: visitors.takeShots,
          onblast: visitors.shoot,
          casino: () => visitors.casino,
          chip: () => chip,
          oncasino: visitors.gamble,
          boxing: () => visitors.boxing,
          laserTag: () => laserTag,
          takeLaserShots: visitors.takeLaserShots,
          onlaser: visitors.shootLaser,
          onleavelaser: visitors.leaveLaserTag,
          takeBoxingMoves: visitors.takeBoxingMoves,
          onpunch: visitors.throwPunch,
          onstance: visitors.boxingStance,
          ongetup: visitors.boxingGetUp,
          onfoosball: visitors.playFoosball,
          foosball: () => ({ game: visitors.foosball, moment: visitors.foosballMoment() }),
          claw: () => ({
            isPlaying: playedTable === 'claw',
            triesLeft: clawTries,
            drop: visitors.clawDrop
          }),
          ondropclaw: visitors.dropClaw,
          ownId: () => visitors.ownId,
          onelevator: (newCabin) => (cabin = newCabin),
          onstopwriting: () => (isWriting = false),
          onride: (riding) => (isRiding = riding),
          onparkour: (isOnIt) => (isOnParkour = isOnIt),
          onfallen: (from) => (fallenFrom = from),
          own: visitors.own,
          ownMember: visitors.ownMember,
          outfits: () => shownOutfits,
          photoTimer: () => visitors.photos?.timer ?? null,
          onmove: (pose) => {
            visitors.move(pose);
            isAtMall = pose.place === null && floorAt(pose) === 'mall';
          },
          others: visitors.others,
          loungers: visitors.loungers,
          bot: visitors.bot,
          newYear: getNewYear,
          screens: () => visitors.screens,
          ownScreen: () => ownScreen?.stream ?? null,
          isTvOnPhone: () => phonePicture !== null,
          music: () => visitors.music?.playing?.clip.title ?? radioStation?.name ?? null,
          takenSeats: visitors.takenSeats,
          isHeard: voices.isHeard,
          isTalking: () => voices.isTalking,
          onhear: (ear, people) => {
            voices.place(ear, people, singer);
            band.place(ear, people);
            hearRadio(ear.position);
          },
          onwatch: (tv) => {
            isWatching = tv !== null;
            if (tv !== null) watchedTv = tv;
            // What's on is right there
            if (isWatching && phoneApp === 'tv') phoneApp = null;
            wakeControls();
            channelText = '';
            channelHint = '';
            // Twitch's player may have the keyboard
            museumDialog.focus();
          }
        };
        const created = createLoreMuseum(canvas, callbacks, startAt);
        museum = created;
        visitors.listen(voices.receive);
        visitors.watchWhiteboard();
        visitors.showWallet();
        return () => {
          clearTimeout(idleTimeout);
          visitors.listen(null);
          visitors.listenToNotes(null);
          voices.close();
          band.close();
          radio.close();
          visitors.leave();
          created.dispose();
        };
      } catch (err) {
        console.error('Failed to open the lore museum:', err);
        sceneError = true;
      }
    });
  }

  /** Our character, in the menu */
  function mountPreview(canvas: HTMLCanvasElement) {
    const member = untrack(() => visitors.ownMember());
    if (!member) return;
    const preview = createPreview(canvas, member);
    $effect(() => {
      const { outfit } = shownLook;
      preview.dress(outfit, starboard.find(({ id }) => id === outfit.picture) ?? null);
    });
    $effect(() => preview.wear(shownLook.accessories));
    $effect(() => preview.ride(isPreviewRiding ? settings.vehicle : null));
    return preview.dispose;
  }

  $effect(() => museum?.showStarboard(starboard, slop));
  $effect(() => museum?.showFood(food));
  $effect(() => museum?.showCookbook(leftOpenAt));
  let arts = $state.raw<Art[]>([]);
  loadArts().then((loaded) => (arts = loaded));
  $effect(() => museum?.showArts(arts));
  $effect(() => museum?.showBedrooms(visitors.bedrooms));
  $effect(() => museum?.showPlushies(visitors.claw ?? {}));
  $effect(() => museum?.showCapsules(visitors.mall?.capsules ?? {}));
  $effect(() => museum?.showWanted?.(visitors.mall?.wanted ?? null));
  $effect(() => museum?.setSettings({ ...settings }));
  $effect(() => saveSettings(isPhoneOut ? { ...settings, accessories: withoutPhone() } : settings));
  $effect(() => museum?.setDrafts({ ...drafts }));
  $effect(() => museum?.setWriting(isWriting));
  // Compared as text: every vote reloads the whole lore book, mostly unchanged
  let contentJson = $derived(JSON.stringify(content));
  $effect(() => museum?.show(JSON.parse(contentJson)));

  // Whoever comes back after a while starts in their bedroom, unless they came for something else.
  // Only at first: bedrooms are known once we're connected, mostly before we come in
  const HOME_WITHIN_MS = 5000;
  const cameAt = performance.now();
  let isGoingHome = untrack(
    () =>
      'floor' in startAt &&
      startAt.floor === 'house' &&
      !['newyear', 'slopoff'].some((key) => new URLSearchParams(location.search).has(key)) &&
      wasLongAway()
  );
  $effect(() => {
    if (!isGoingHome || !museum || visitors.ownId === null) return;
    isGoingHome = false;
    if (ownBedroomNumber !== null && performance.now() - cameAt < HOME_WITHIN_MS)
      museum.travel({ bedroom: ownBedroomNumber });
  });
  $effect(() => {
    saveVisit();
    const interval = setInterval(saveVisit, 60_000);
    return () => {
      clearInterval(interval);
      saveVisit();
    };
  });

  // Ours float up from the bottom: we don't see our own head, except in front of the TV
  let ownEmotes = $state<{ id: number; emoji: string }[]>([]);
  let nextEmoteId = 0;

  function emote(index: number) {
    museumDialog.focus();
    // It would be cheating
    if (laserPlayer && EMOTES[index] === VANISH) return;
    visitors.emote(index);
    museum?.sawUs(EMOTES[index]);
    if (EMOTES[index] === VANISH) museum?.vanish();
    if (!hasAudience) ownEmotes.push({ id: nextEmoteId++, emoji: EMOTES[index] });
  }

  /** The keyboard goes back to the house */
  let isUpdateShown = $state(false);
  $effect(() => {
    if (!updated.current) return;
    // The rest of the release may still be on its way to the server
    const timeout = setTimeout(() => (isUpdateShown = true), 20_000);
    return () => clearTimeout(timeout);
  });

  const houseButton = (action: () => void) => () => {
    action();
    museumDialog.focus();
  };

  // What G does to others and Y with our body: the last one, or a wheel to choose from while it's held
  type WheelName = 'touch' | 'act';
  const WHEEL_AFTER_MS = 180;
  let wheelTouches = $derived(WHEEL.filter((touch) => visitors.knownTouches.includes(touch)));
  let lastTouch = $state<TouchName>('slap');
  let lastAct = $state(0);
  let wheel = $state.raw<{ name: WheelName; x: number; y: number } | null>(null);
  let wheelOptions = $derived(
    wheel?.name === 'act'
      ? ACTS.map(({ emoji, name }) => ({ emoji, name, label: name }))
      : wheelTouches.map((touch) => {
          const { emoji, name, label } = TOUCHES[touch];
          return { emoji, name, label: label(reach.slap ?? '') };
        })
  );
  let wheelPicked = $state<number | null>(null);
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  let mouse: { x: number; y: number } | null = null;

  /** Around the mouse, or in the middle of the page */
  function openWheel(name: WheelName, at: { x: number; y: number } | null) {
    const count = name === 'act' ? ACTS.length : wheelTouches.length;
    // Not over the player on our phone, nor under it
    const isBeside = phonePicture !== null && pageWidth >= 640;
    const width = isBeside ? pageWidth - phonePicture!.width - 32 : pageWidth;
    const inside = (value: number, size: number) => {
      const margin = Math.min(radiusOf(count) + 50, size / 2);
      return Math.min(Math.max(value, margin), size - margin);
    };
    wheel = {
      name,
      x: inside(at?.x ?? width / 2, width),
      y: inside(at?.y ?? pageHeight / 2, pageHeight)
    };
    wheelPicked = null;
  }

  let controlsHeight = $state(0);

  function closeWheel() {
    clearTimeout(wheelTimer);
    wheelTimer = undefined;
    wheel = null;
  }
  // They walked away
  $effect(() => {
    if (!reach.slap && wheel?.name === 'touch') closeWheel();
  });

  function pickTouch(touch: TouchName | null) {
    closeWheel();
    museumDialog.focus();
    if (!touch) return;
    lastTouch = touch;
    museum?.touch(touch);
  }

  let actNotice = $state<string | null>(null);
  let actNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  /** By index in `ACTS` */
  function act(index: number | null) {
    closeWheel();
    museumDialog.focus();
    if (index === null || !museum) return;
    lastAct = index;
    clearTimeout(actNoticeTimer);
    actNotice = museum.act(index)
      ? null
      : 'Not here: you have to stand, with both feet on the floor';
    actNoticeTimer = setTimeout(() => (actNotice = null), 4000);
  }

  function pickOnWheel(index: number | null) {
    if (wheel?.name === 'act') act(index);
    else pickTouch(wheelTouches[index ?? -1] ?? null);
  }

  function pressWheelKey(name: WheelName) {
    if (name === 'touch' && (!reach.slap || wheelTouches.length === 0)) return;
    closeWheel();
    if (name === 'touch' && wheelTouches.length === 1) return pickTouch(wheelTouches[0]);
    wheelTimer = setTimeout(() => {
      wheelTimer = undefined;
      openWheel(name, mouse);
    }, WHEEL_AFTER_MS);
  }

  function releaseWheelKey(name: WheelName) {
    if (wheelTimer !== undefined) {
      if (name === 'touch') pickTouch(lastTouch);
      else if (museum?.stopActing()) closeWheel();
      else act(lastAct);
    } else if (wheel?.name === name) pickOnWheel(wheelPicked);
  }

  /** The free one we're in. We decorate it right away */
  function claimBedroom() {
    if (bedroomNumber === null || bedroom) return;
    visitors.claimBedroom(bedroomNumber);
    wantsToDecorate = true;
    museumDialog.focus();
  }

  /** To whoever rang */
  function openDoor() {
    const room = doorNews?.room ?? null;
    doorNews = null;
    if (room !== null) travel({ bedroom: room, isFacingDoor: true });
  }

  function openGuestbook() {
    museum?.stopWalking();
    isReadingGuestbook = true;
  }

  function goTo(floor: Floor) {
    museum?.goTo(floor);
    museumDialog.focus();
  }

  function wakeControls() {
    areControlsIdle = false;
    clearTimeout(idleTimeout);
    if (!isWatching) return;
    idleTimeout = setTimeout(() => {
      if (controls?.matches(':hover, :focus-within')) wakeControls();
      else areControlsIdle = true;
    }, CONTROLS_IDLE_MS);
  }

  function startChatting() {
    museum?.stopWalking();
    isChatting = true;
    hostsNear = (museum?.hostsNear() ?? []).filter((host) => visitors.hosts.includes(host));
    lastHost = visitors.lastHost();
    botMember = visitors.bot()?.member ?? null;
  }

  function complete({ completed, isCommand }: Suggestion) {
    chatText = completed;
    if (isCommand) return sendChat();
    chatInput?.focus();
  }

  const MAX_SUGGESTIONS_HEIGHT = 272;
  /** Up to the player of the TV at most: nothing can be over it */
  function fitSuggestions(list: HTMLElement) {
    const { player, fits, column } = layout;
    const top = isWatching && fits && !column ? player.top + player.height : 0;
    const room = list.getBoundingClientRect().bottom - top - 6;
    list.style.maxHeight = `${Math.max(Math.min(room, MAX_SUGGESTIONS_HEIGHT), 40)}px`;
  }

  const PICK_KEYS: Record<string, number> = {
    ArrowUp: -1,
    ArrowDown: 1
  };
  function pickSuggestion(event: KeyboardEvent) {
    const count = suggested.length;
    const hasModifier = event.shiftKey || event.ctrlKey || event.altKey || event.metaKey;
    if (count === 0 || hasModifier || event.isComposing) return;
    const step = PICK_KEYS[event.key];
    if (step) picked = (picked + step + count) % count;
    else if (event.key === 'Tab') complete(suggested[picked] ?? suggested[0]);
    // Sends it when there's nothing to complete
    else if (event.key === 'Enter' && (picked > 0 || !endsWithMention(chatText, knownNames))) {
      complete(suggested[picked] ?? suggested[0]);
    } else return;
    event.preventDefault();
  }

  function sendChat() {
    const command = actOf(chatText);
    if (command !== null) act(command);
    else if (chatText.trim()) {
      visitors.say(chatText, listener);
      museum?.heardUs(chatText);
    }
    chatText = '';
    isChatting = false;
  }

  function tune() {
    const clip = screen?.clips && clipOf(channelText);
    if (clip) return addClip(clip);
    const channel = parseChannel(channelText);
    if (channel === null || host !== null) {
      channelHint =
        host !== null
          ? `Only ${host} picks channels here. Clips and YouTube videos can be queued`
          : screen?.clips
            ? 'Only Twitch channels, Twitch clips and YouTube videos'
            : "That's not a Twitch channel";
      return;
    }
    visitors.tune(watchedTv, channel);
    channelText = '';
    museumDialog.focus();
  }

  async function addClip(clip: ClipLink) {
    if (isCheckingClip) return;
    // We can be somewhere else once it's checked
    const tv = watchedTv;
    const queue = screen?.clips?.queue ?? [];
    const own = queue.filter(({ member }) => member.user_id === authStore.user?.user_id);
    const isQueued = queue.some(({ site, video }) => site === clip.site && video === clip.video);
    if (!isQueued && (own.length >= MAX_CLIPS_EACH || queue.length >= MAX_CLIPS)) {
      channelHint =
        own.length >= MAX_CLIPS_EACH
          ? `You have ${MAX_CLIPS_EACH} clips in the queue already`
          : 'The queue is full';
      return;
    }
    isCheckingClip = true;
    const { title, problem } = await lookUpClip(clip);
    isCheckingClip = false;
    channelHint = problem ?? '';
    if (problem) return;
    visitors.addClip(tv, clip, title);
    channelText = '';
    settings.hasClipQueue = true;
    museumDialog.focus();
  }

  function closePanel() {
    selectedKey = null;
    isWriting = false;
  }

  // Menus would be over Twitch's player, which it doesn't allow
  function openMenu() {
    museum?.standUp();
    museum?.stopWalking();
    isMenuOpen = true;
  }

  function openMap() {
    museum?.standUp();
    museum?.stopWalking();
    isMapOpen = true;
  }

  function travel(to: Destination) {
    isMapOpen = false;
    isReadingChores = false;
    arrivedAt = null;
    closePanel();
    if (isPlayingDarts) visitors.leaveDarts();
    if (playedTable) leaveTable(playedTable);
    museum?.travel(to);
    travels++;
  }

  function putPhoneAway() {
    if (phoneApp) phoneApp = null;
    else togglePhone();
    museumDialog.focus();
  }

  /** Goes back one step. The house is only left from the menu */
  function goBack() {
    // Some browsers also tell us about the Escape that frees the mouse
    if (isLooking || performance.now() - lookLostAt < 300) {
      isMouseFree = true;
      return;
    }
    if (wheel) closeWheel();
    else if (isMenuOpen) isMenuOpen = false;
    else if (isMapOpen) isMapOpen = false;
    else if (pictured) pictured = null;
    else if (starred) starredAt = null;
    else if (isReadingCookbook) isReadingCookbook = false;
    else if (isReadingIdeas) isReadingIdeas = false;
    else if (isReadingResolutions) isReadingResolutions = false;
    else if (isReadingEvents) isReadingEvents = false;
    else if (isReadingChores) isReadingChores = false;
    // The sheets are still ours
    else if (isWashing && errand) isWashing = false;
    else if (chore) leaveChore();
    else if (shownSlop !== undefined) shownSlop = undefined;
    else if (isReadingWheel) isReadingWheel = false;
    else if (isPrompting) isPrompting = false;
    else if (isPlanning) isPlanning = false;
    else if (secretPanel) secretPanel = null;
    else if (isReadingGuestbook) isReadingGuestbook = false;
    else if (isChatting) isChatting = false;
    else if (isPickingSong) isPickingSong = false;
    else if (isWatching && isPhoneShown) putPhoneAway();
    else if (isWatching) museum?.standUp();
    else if (selected || isWriting) closePanel();
    else if (isDecorating) wantsToDecorate = false;
    else if (isTryingOn) wantsOutfit = null;
    else if (counter) wantsCounter = false;
    else if (isPickingMusic) wantsMusic = false;
    else if (isPickingMood) wantsMood = false;
    else if (isDrawing) wantsToDraw = false;
    else if (isPainting) wantsToPaint = false;
    else if (isPhoneShown) putPhoneAway();
    else if (ownInstrument !== null) putDownInstrument();
    else if (reach.zoom) museum?.putBinocularsDown();
    else if (isPlayingDarts) visitors.leaveDarts();
    else if (playedCabinet !== null) museum?.leaveArcade();
    else if (playedTable) leaveTable(playedTable);
    else openMenu();
  }

  // What's on the TV of the cinema, on our phone: its size, null when its app doesn't play anything.
  // Nothing can be over the players, menus neither
  let phonePicture = $derived.by(() => {
    const onTv = visitors.screens[0]?.onTv;
    if (!isPhoneShown || phoneApp !== 'tv' || !onTv) return null;
    if (
      isMenuOpen ||
      isMapOpen ||
      pictured ||
      starred ||
      isReadingCookbook ||
      isReadingIdeas ||
      isReadingResolutions ||
      isReadingEvents ||
      isReadingChores ||
      isAtChore ||
      shownSlop !== undefined ||
      isReadingWheel ||
      isPrompting ||
      isPlanning ||
      isReadingGuestbook
    )
      return null;
    return phonePlayer(pageWidth, pageHeight, bottomHeight, onTv.site);
  });
  // With a TV or the karaoke there's enough to listen to
  let isMusicQuiet = $derived(
    (isWatching && isPlaying(screen)) || hasKaraoke || phonePicture !== null
  );

  const areKeysForMuseum = () =>
    !isMenuOpen &&
    !isMapOpen &&
    !pictured &&
    !starred &&
    !isReadingCookbook &&
    !isReadingIdeas &&
    !isReadingResolutions &&
    !isReadingEvents &&
    !isReadingChores &&
    !isAtChore &&
    shownSlop === undefined &&
    !isReadingWheel &&
    !isPrompting &&
    !isPlanning &&
    !isReadingGuestbook &&
    !isChatting &&
    !isPickingSong &&
    !selected &&
    !isWriting;

  type Action = {
    /** For E to do it, when it comes first there */
    use?: Use;
    isMain?: boolean;
    icon?: string;
    name: string;
    run: () => void;
    /** Its own key, or any spare one. Null when it has to be clicked */
    own?: string | null;
    /** Next to it */
    more?: () => void;
  };
  /** What can be done where we stand, in this order */
  function listActions(): Action[] {
    const actions: Action[] = [];
    const add = (action: Action) => actions.push(action);
    // Nothing else is in there
    if (laserPlayer) {
      const { phase, left_ms } = laserTag!;
      if (phase === 'ready' && left_ms > 3500) {
        add({
          icon: 'icon-[mdi--play]',
          name: 'Start now',
          run: houseButton(visitors.startLaserTag)
        });
      } else if (phase === 'over') {
        add({
          icon: 'icon-[mdi--replay]',
          name: 'Another round',
          run: houseButton(visitors.joinLaserTag)
        });
      }
      add({
        icon: 'icon-[mdi--exit-run]',
        name: 'Leave the hall',
        run: houseButton(visitors.leaveLaserTag),
        own: 'L'
      });
      return actions;
    }
    if (photoTimer && photoSeconds !== null && photoSeconds > 1 && !isWatching) {
      const { tripod } = photoTimer;
      if (TRIPODS[tripod]) {
        add({
          name: 'Get in the photo',
          run: houseButton(() => travel({ zone: freePlaceInPhoto(tripod, othersInHouse()) }))
        });
      }
    }
    if (ownRacer?.shell) {
      add({
        use: 'shell',
        name: '🐢 Launch the shell',
        run: houseButton(() => museum?.throwItem('shell'))
      });
    }
    if (ownRacer?.banana) {
      add({
        name: '🍌 Drop the banana',
        run: houseButton(() => museum?.throwItem('banana')),
        own: 'R'
      });
    }
    if (fallenFrom !== null) {
      add({
        icon: 'icon-[mdi--stairs-up]',
        name: `Back up to ${Math.round(fallenFrom.height)} m${fallenFrom.isClean ? ' (ends 💀 No resets)' : ''}`,
        run: houseButton(() => museum?.backToLedge()),
        own: 'R'
      });
    }
    if (insideId && !isWriting) {
      add({
        icon: 'icon-[mdi--feather]',
        name: 'Suggest lore',
        run: () => {
          selectedKey = null;
          museum?.stopWalking();
          isWriting = true;
        }
      });
      add({
        name: 'To the hall',
        run: () => {
          closePanel();
          museum?.leaveRoom();
        }
      });
    }
    if (reach.isLying) {
      add({
        icon: 'icon-[mdi--bed]',
        name: 'Get up',
        run: houseButton(() => museum?.getUp()),
        isMain: true
      });
    } else if (reach.tuck && visitors.knownTouches.includes('tuck_in')) {
      add({
        use: 'tuck',
        icon: 'icon-[mdi--bed]',
        name: `Tuck ${reach.tuck} in`,
        run: houseButton(() => museum?.touch('tuck_in'))
      });
    } else if (reach.bed) {
      add({
        use: 'bed',
        icon: 'icon-[mdi--bed]',
        name: 'Lie down',
        run: houseButton(() => museum?.lieDown())
      });
    }
    if (reach.thing) {
      add({
        use: 'thing',
        name: reach.thing,
        run: houseButton(() => museum?.useThing())
      });
    }
    if (reach.tv) {
      add({
        use: 'couch',
        icon: 'icon-[mdi--television]',
        name: 'Watch TV',
        run: houseButton(() => museum?.sitDown())
      });
    }
    if (reach.pet) {
      add({
        use: 'pet',
        name: `🐾 Pet the ${reach.pet}`,
        run: houseButton(() => museum?.pet())
      });
    }
    if (reach.pump) {
      add({
        icon: 'icon-[mdi--glass-mug-variant]',
        name: `Order a ${reach.pump.toLowerCase()}`,
        run: houseButton(() => museum?.orderDrink()),
        // What we hold has it
        own: reach.snack ? undefined : 'R'
      });
    }
    if (reach.attraction) {
      add({
        use: 'attraction',
        icon: 'icon-[mdi--pool]',
        name: reach.attraction === 'slide' ? 'Go down the slide' : 'Dive off the board',
        run: houseButton(() => museum?.climb())
      });
    }
    if (reach.isSitting) {
      add({
        use: 'leaveChair',
        icon: 'icon-[mdi--seat]',
        name: 'Get up',
        run: houseButton(() => museum?.leaveChair()),
        own: 'X'
      });
    } else if (reach.chair) {
      add({
        use: 'takeChair',
        name: '🪑 Sit down',
        run: houseButton(() => museum?.takeChair()),
        own: 'X'
      });
    }
    if (reach.pizza) {
      add({
        name: '🍕 Take a slice',
        run: houseButton(() => museum?.takeSlice()),
        own: reach.snack ? undefined : 'R'
      });
    }
    if (reach.popcorn) {
      add({
        name: reach.snack ? '🍿 Fill it up again' : '🍿 Take some popcorn',
        run: houseButton(() => museum?.takePopcorn()),
        own: reach.snack ? undefined : 'R'
      });
    }
    if (reach.snack) {
      const names: Record<string, string> = {
        Doner: '🥙 Take a bite',
        'Pizza slice': '🍕 Take a bite',
        Tea: '🍵 Take a sip',
        Champagne: '🥂 Take a sip',
        Popcorn: '🍿 Have some popcorn'
      };
      add({
        name: names[reach.snack] ?? '🍺 Take a sip',
        run: houseButton(() => {
          // On the couch we don't see our hands
          if (museum?.sip() && reach.snack === 'Popcorn')
            ownEmotes.push({ id: nextEmoteId++, emoji: '🍿' });
        }),
        own: 'R'
      });
    }
    if (reach.butler) {
      add({
        use: 'butler',
        name: '🎩 Ask the butler',
        run: houseButton(() => museum?.askButler()),
        own: 'B'
      });
    }
    if (reach.slap && wheelTouches.length > 0) {
      add({
        name: `${TOUCHES[lastTouch].emoji} ${TOUCHES[lastTouch].label(reach.slap)}`,
        run: houseButton(() => museum?.touch(lastTouch)),
        // Holding it does more, see `pressTouchKey`
        own: 'G',
        more: wheelTouches.length > 1 ? houseButton(() => openWheel('touch', null)) : undefined
      });
    }
    if (isInOwnBedroom && !isWatching && !isDecorating) {
      add({
        use: 'bedroom',
        icon: 'icon-[mdi--brush]',
        name: 'Decorate',
        run: () => (wantsToDecorate = true)
      });
    } else if (bedroomNumber !== null && !isWatching && !bedroom) {
      const isMoving = ownBedroomNumber !== null;
      add({
        use: isMoving ? undefined : 'bedroom',
        icon: 'icon-[mdi--key-variant]',
        name: isMoving ? 'Move here with everything you have' : 'Claim this room',
        run: claimBedroom,
        // Moving out of the one we have needs a click
        own: isMoving ? null : undefined
      });
    }
    if (nearCabinet !== null) {
      const cabinet = nearCabinet;
      add({
        use: 'arcade',
        icon: 'icon-[mdi--gamepad-variant]',
        name: `Play ${GAMES[cabinet].name}`,
        run: houseButton(() => museum?.playArcade(cabinet))
      });
    }
    if (nearTable && freePlaces[nearTable] > 0) {
      const table = nearTable;
      const names: Partial<Record<typeof table, string>> = {
        claw: 'Play the claw machine',
        bowling: 'Bowl on this lane',
        shooting: 'Pick up a blaster',
        slots: 'Play this machine'
      };
      add({
        use: 'table',
        icon: TABLE_ICONS[table],
        name: names[table] ?? (freePlaces[table] === 2 ? `Play ${table}` : `Join the ${table}`),
        run: houseButton(() => joinTable(table))
      });
    }
    if (reach.easel && !isPainting && !isDrawing) {
      add({
        use: 'easel',
        icon: 'icon-[mdi--palette]',
        name: ownPaintings.length === 0 ? 'Make a drawing of your own' : 'Go on with your drawings',
        run: houseButton(startPainting)
      });
    }
    if (isNearBoard && visitors.hasWhiteboard && !isDrawing && !isPainting) {
      add({
        use: 'whiteboard',
        icon: 'icon-[mdi--brush]',
        name: 'Draw on the whiteboard',
        run: houseButton(() => (wantsToDraw = true))
      });
    }
    if (reach.binoculars) {
      add({
        use: 'binoculars',
        icon: 'icon-[mdi--binoculars]',
        name: reach.zoom ? `Zoom: ${reach.zoom}` : 'Watch the climbers',
        run: houseButton(() => museum?.useBinoculars())
      });
    }
    if (reach.zoom) {
      add({
        name: 'Put them down',
        run: houseButton(() => museum?.putBinocularsDown())
      });
    }
    if (reach.tripod !== null && visitors.photos && photoSeconds === null) {
      const { tripod } = reach;
      add({
        use: 'tripod',
        icon: 'icon-[mdi--camera-timer]',
        name: 'Take a group photo',
        run: houseButton(() => startPhoto(tripod))
      });
    }
    if (reach.instrument !== null) {
      const { name, emoji, isHeld } = INSTRUMENTS[reach.instrument];
      add({
        use: 'instrument',
        icon: 'icon-[mdi--music-clef-treble]',
        name: `${isHeld ? 'Pick up' : 'Play'} the ${name} ${emoji}`,
        run: houseButton(() => museum?.playInstrument())
      });
    }
    if (reach.mirror && !isTryingOn) {
      add({
        use: 'mirror',
        icon: 'icon-[mdi--hanger]',
        name: 'Change clothes',
        run: houseButton(() => (wantsOutfit = 'mirror'))
      });
    }
    if (reach.counter && visitors.mall && !counter) {
      add({
        use: 'counter',
        name: COUNTER_ACTIONS[reach.counter],
        run: houseButton(() => (wantsCounter = true))
      });
    }
    if (reach.jukebox && visitors.music && !isPickingMusic) {
      add({
        use: 'jukebox',
        icon: 'icon-[mdi--music]',
        name: 'Pick some music',
        run: () => (wantsMusic = true)
      });
    }
    if (reach.doorbell !== null) {
      const number = reach.doorbell;
      add({
        use: 'doorbell',
        icon: 'icon-[mdi--bell]',
        name: `Ring at ${visitors.bedrooms[number]?.member.username}'s door`,
        run: houseButton(() => visitors.ringDoorbell(number))
      });
    }
    if (reach.guestbook) {
      add({
        use: 'guestbook',
        icon: 'icon-[mdi--book-open-variant]',
        name: isInOwnBedroom ? 'Read your guestbook' : 'Sign the guestbook',
        run: openGuestbook
      });
    }
    if (reach.ideas && visitors.ideas) {
      add({
        use: 'ideas',
        icon: 'icon-[mdi--lightbulb-on-outline]',
        name: 'Pin an idea',
        run: () => (isReadingIdeas = true)
      });
    }
    if (reach.resolutions && visitors.resolutions) {
      const ownUserId = authStore.user?.user_id;
      const hasOne = visitors.resolutions.some(({ member }) => member.user_id === ownUserId);
      add({
        use: 'resolutions',
        icon: 'icon-[mdi--draw-pen]',
        name: hasOne ? 'Read the resolutions' : 'Write your resolution',
        run: () => (isReadingResolutions = true)
      });
    }
    if (reach.events) {
      add({
        use: 'events',
        icon: 'icon-[mdi--calendar-star]',
        name: 'See the Discord events',
        run: () => (isReadingEvents = true)
      });
    }
    if (reach.marquee && visitors.movieNights) {
      add({
        use: 'marquee',
        icon: 'icon-[mdi--ticket-confirmation-outline]',
        name: visitors.movieNights.length > 0 ? 'Movie night tickets' : 'Plan a movie night',
        run: () => (isPlanning = true)
      });
    }
    if (reach.slop) {
      const { game } = reach.slop;
      const entry = slopLive?.slop?.entries.find(({ member }) => member.user_id === game);
      const player = entry?.member;
      const link = entry && gameOf(entry);
      add({
        use: 'slop',
        icon: 'icon-[mdi--trophy-outline]',
        name: player ? `See the game of ${player.username}` : 'See the Slop-Off',
        run: () => (shownSlop = game)
      });
      if (player) {
        THROWS.forEach((emoji, kind) =>
          add({
            name: `${emoji} Throw one`,
            run: houseButton(() => void slopLive?.throwAt(player.user_id, kind))
          })
        );
      }
      // Last, for the keys of what's thrown to stay the same
      if (link) {
        add({ name: '🎮 Play it', run: () => window.open(link, '_blank', 'noopener,noreferrer') });
      }
    }
    if (reach.wheel) {
      add({
        use: 'wheel',
        icon: 'icon-[mdi--tire]',
        name: slopLive?.slop?.is_admin ? 'Change or spin the wheel' : 'See the wheel',
        run: () => (isReadingWheel = true)
      });
    }
    if (reach.slopPrompt) {
      add({
        use: 'slopPrompt',
        icon: 'icon-[mdi--console-line]',
        name: 'Prompt SLOP-1',
        run: () => (isPrompting = true)
      });
    }
    if (canVoteSlop && slopLive?.slop?.own_vote === null && !reach.slop) {
      add({ name: '🗳️ Vote for the Slop-Off', run: () => (shownSlop = null) });
    }
    if (reach.train) {
      add({
        use: 'train',
        icon: 'icon-[mdi--train]',
        // Another time does nothing but change our mind
        name: reach.train === 'called' ? 'Train called ✓' : 'Call the train',
        run: () => museum?.callTrain()
      });
    }
    if (reach.mood && visitors.mood !== null) {
      add({
        icon: 'icon-[mdi--lava-lamp]',
        name: 'Change the mood',
        run: () => (wantsMood = !wantsMood)
      });
    }
    if (reach.chore) {
      const next = reach.chore;
      const owner = next.kind === 'bed' ? visitors.bedrooms[next.number]?.member : undefined;
      const isOwn = owner?.user_id === authStore.user?.user_id;
      const names = {
        plate: `🍽️ Wash the dishes (${visitors.chores?.plates ?? 0})`,
        dropping: chore ? '🧽 Cleaning…' : '🧽 Clean this up',
        bed: `🧺 Wash ${isOwn ? 'your' : `${owner?.username ?? 'these'}'s`} sheets`,
        rubbish: chore ? '🥅 Fishing…' : '🥅 Fish it out',
        walk: '🐕 Walk the dog',
        doner: '🥙 Bring a doner to someone',
        pins: '🎳 Set up the pins',
        lost: `${LOST_ITEMS[visitors.chores?.lost?.item ?? 0]?.emoji ?? '🔎'} Pick up what someone lost`
      };
      add({
        use: 'chore',
        name: `${names[next.kind]}${isOwn || chore ? '' : `, ${inChips(PAY[next.kind])}`}`,
        run: houseButton(() => startChore(next))
      });
    }
    if (reach.washer) {
      add({ use: 'washer', name: '🧺 Put the sheets in', run: () => (isWashing = true) });
    }
    if (errand) {
      add({ icon: 'icon-[mdi--close]', name: 'Give up the chore', run: leaveChore });
    }
    if (reach.choreBoard) {
      add({
        use: 'choreBoard',
        icon: 'icon-[mdi--broom]',
        name: 'See the chores',
        run: () => (isReadingChores = true)
      });
    }
    if (reach.cookbook) {
      add({
        use: 'cookbook',
        icon: 'icon-[mdi--book-open-variant]',
        name: 'Read the cookbook',
        run: () => (isReadingCookbook = true)
      });
    }
    if (isNearDarts && visitors.darts && visitors.darts.players.length < MAX_PLAYERS) {
      add({
        use: 'darts',
        icon: 'icon-[mdi--bullseye-arrow]',
        name: visitors.darts.players.length === 0 ? 'Play darts' : 'Join the darts',
        run: houseButton(visitors.joinDarts)
      });
    }
    if (reach.ring && canBox) {
      add({
        use: 'boxing',
        icon: 'icon-[mdi--boxing-glove]',
        name: visitors.boxing?.boxers.some(Boolean) ? 'Accept the fight' : 'Step into the ring',
        run: houseButton(joinBoxing)
      });
    }
    if (reach.laserDoor && laserTag) {
      add({
        use: 'laserTag',
        icon: 'icon-[mdi--pistol]',
        name: laserTag.phase === 'waiting' ? 'Play laser tag' : 'Join the laser tag',
        run: houseButton(visitors.joinLaserTag)
      });
    }
    if (isNearStart && canJoinRace && !isPickingSong) {
      add({
        use: 'race',
        icon: 'icon-[mdi--flag-checkered]',
        name: 'Race go-karts',
        run: houseButton(joinRace)
      });
    }
    if (stagePlace?.isLookingAtDanceFloor && canStartTrivia && !isPickingSong) {
      add({
        use: 'trivia',
        icon: 'icon-[mdi--head-question]',
        name: 'Lore trivia',
        run: houseButton(visitors.startTrivia)
      });
    }
    if (
      stagePlace?.isNear &&
      visitors.karaoke &&
      !visitors.trivia &&
      !isSongQueued &&
      !isPickingSong
    ) {
      add({
        use: 'stage',
        icon: 'icon-[mdi--microphone-variant]',
        name: 'Sing karaoke',
        run: pickSong
      });
    }
    return actions;
  }
  // Their keys are the ones that `onkeydown` looks for: there's nothing else to add for a new one
  let hereActions = $derived(
    giveKeys(
      listActions().map((action) => {
        // These play notes
        if (ownInstrument !== null) return { ...action, isMain: false, own: null };
        const isMain = action.isMain ?? (action.use !== undefined && action.use === reach.use);
        return { ...action, isMain };
      })
    )
  );

  // The mouse looks around, as far as the browser lets it
  let isLooking = $state(false);
  // With something in the middle of the view to click on
  let isAiming = $state(false);
  // Until the next click on the house
  let isMouseFree = $state(false);
  let lookLostAt = -Infinity;
  let needsMouse = $derived(
    !areKeysForMuseum() ||
      wheel !== null ||
      isWatching ||
      isDecorating ||
      isTryingOn ||
      counter !== null ||
      isPickingMusic ||
      secretPanel !== null ||
      (isPhoneShown && isTypingOnPhone) ||
      hasRemote ||
      isPickingMood ||
      isDrawing ||
      isPainting ||
      isPlayingDarts ||
      playedCabinet !== null ||
      playedTable !== null ||
      // Not while he cooks
      (isOrdering && !orderedBy(visitors.orders?.queue ?? [], visitors.ownId)) ||
      // Someone has to start, or to leave
      (isRacing && visitors.race?.phase === 'ready') ||
      (boxingSide !== null && ['waiting', 'over'].includes(visitors.boxing?.phase ?? ''))
  );
  let lookMode = $derived.by((): LookMode => {
    if (!settings.hasFreeLook || !hasMouse || needsMouse) return 'off';
    return isMouseFree ? 'ready' : 'on';
  });
  $effect(() => museum?.setMouseLook(lookMode));
  $effect(() => {
    // It looks around again once that's closed
    if (needsMouse) isMouseFree = false;
  });

  // Alt frees the mouse while it's held, or until the next time after a tap
  const TAP_MS = 250;
  let alt: { since: number; wasFree: boolean; hasClicked: boolean } | null = null;
  function pressAlt() {
    alt = { since: performance.now(), wasFree: isMouseFree, hasClicked: false };
    isMouseFree = true;
  }
  function releaseAlt() {
    if (!alt) return;
    const isTap = performance.now() - alt.since < TAP_MS && !alt.hasClicked;
    // When a button opened something, that keeps it free: see `needsMouse`
    isMouseFree = isTap && !alt.wasFree && !needsMouse;
    alt = null;
  }

  // The keyboard would be left with a closed form otherwise
  $effect(() => {
    if (areKeysForMuseum()) museumDialog.focus();
  });

  /** Browsers don't tell us about keys that are released while their menu is open, or while they
   * drag a link, a picture or selected text (see `ondragstart`) */
  function oncontextmenu(event: MouseEvent) {
    const target = event.target as Element;
    // There it's of use
    if (target.closest('a, input')) museum?.stopWalking();
    else event.preventDefault();
  }

  function onkeydown(event: KeyboardEvent) {
    voices.wake();
    wakeSounds();
    // Nor do Macs, while this one is down
    if (event.key === 'Meta') museum?.stopWalking();
    // Not left to `cancel`: browsers close dialogs that prevent it twice in a row
    if (event.code === 'Escape' && !event.isComposing) {
      event.preventDefault();
      if (!event.repeat) goBack();
      return;
    }
    // Otherwise it goes from button to button
    if (event.key === 'Tab' && isLooking) {
      event.preventDefault();
      isMouseFree = true;
      return;
    }
    const isTyping = event.target instanceof HTMLInputElement;
    const pages = { PageUp: -1, PageDown: 1 } as const;
    if (
      (event.key === 'PageUp' || event.key === 'PageDown') &&
      chatPanel &&
      (isChatting || (areKeysForMuseum() && !isTyping))
    ) {
      event.preventDefault();
      chatPanel.turnPage(pages[event.key]);
      return;
    }
    // Typing a channel
    if (isTyping) return;
    // Not AltGr, which some keyboards type with. Browsers would open their menu
    if (event.key === 'Alt' && !event.ctrlKey && (alt || lookMode !== 'off')) {
      event.preventDefault();
      if (!event.repeat && !alt) pressAlt();
      return;
    }
    if (isDrawing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      visitors.undoDrawing();
      return;
    }
    if (
      paintingId !== null &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'z'
    ) {
      event.preventDefault();
      visitors.undoPainting(paintingId);
      return;
    }
    if (!areKeysForMuseum() || event.ctrlKey || event.metaKey || event.altKey) return;
    // Its keys are all over the keyboard: only the arrows still walk
    if (instrumentPanel?.keyDown(event)) {
      event.preventDefault();
      return;
    }
    const isOnButton = event.target instanceof HTMLButtonElement;
    if (event.code === 'KeyT' || (event.key === 'Enter' && !isOnButton && playedCabinet === null)) {
      event.preventDefault();
      startChatting();
      return;
    }
    if (event.key.toLowerCase() === 'm') {
      event.preventDefault();
      openMap();
      return;
    }
    if (event.code === 'KeyP' && hasRoomForPhone) {
      if (!event.repeat) togglePhone();
      return;
    }
    if (event.code === 'KeyF') {
      if (!event.repeat) voices.startTalking();
      return;
    }
    if (event.code === 'KeyN') {
      if (!event.repeat) voices.toggleOpen();
      return;
    }
    if (event.code === 'KeyG' || event.code === 'KeyY') {
      if (!event.repeat) pressWheelKey(event.code === 'KeyG' ? 'touch' : 'act');
      return;
    }
    const digit = /^Digit(\d)$/.exec(event.code);
    if (wheel && digit) {
      const index = (Number(digit[1]) + 9) % 10;
      pickOnWheel(index < wheelOptions.length ? index : null);
      return;
    }
    const floor = cabin && ELEVATOR_FLOORS[Number(digit?.[1]) - 1];
    if (floor) {
      goTo(floor);
      return;
    }
    if (digit && Number(digit[1]) in EMOTE_KEYS) {
      if (!event.repeat) emote(EMOTE_KEYS[Number(digit[1])]);
      return;
    }
    const action = actionOf(hereActions, event.code);
    if (action) {
      event.preventDefault();
      if (!event.repeat) action.run();
      return;
    }
    if (museum?.keyDown(event.code)) event.preventDefault();
  }
</script>

{#snippet customEmoji({ id, name, isAnimated }: ShownEmoji, size: string)}
  <img
    src={emojiUrl(id, 48, isAnimated && !prefersReducedMotion.current)}
    alt=":{name}:"
    title=":{name}:"
    class="inline {size} object-contain align-text-bottom"
  />
{/snippet}

<!-- `isPlain` where nothing can be clicked -->
{#snippet chatParts(message: ChatMessage, isPlain: boolean)}
  {@const { member, text, discordId } = message}
  {@const isOurs = isForUs(message)}
  {#if isOurs}<span class="sr-only">Mentions you:</span>{/if}
  {#if discordId}
    <span class="icon-[mdi--discord] size-4 align-text-bottom text-indigo-300"></span>
    <span class="sr-only">On Discord:</span>
  {/if}
  <span class="font-semibold text-amber-200">{member.username}</span>
  {#if message.replyTo}
    <span class="text-xs text-gray-400">
      <span class="icon-[mdi--reply] size-3.5 align-text-bottom" aria-hidden="true"></span>
      <span class="sr-only">replying to</span>
      {message.replyTo}
    </span>
  {/if}
  {#each splitLinks(text) as linked, l (l)}
    {#if typeof linked === 'string'}
      {#each splitMentions(linked, knownNames) as part, i (i)}
        {#if typeof part === 'string'}
          {#each splitEmojis(part) as piece, j (j)}
            {#if typeof piece === 'string'}{piece}{:else}
              {@render customEmoji(piece, isOnlyEmojis(text) ? 'size-9' : 'size-5')}
            {/if}
          {/each}
        {:else}
          <span
            class="rounded box-decoration-clone px-1 {isOurs && isOneOf(part.name, ownNames)
              ? 'bg-amber-400 font-semibold text-amber-950 [text-shadow:none]'
              : 'bg-white/20 font-medium text-amber-100'}">@{part.name}</span
          >
        {/if}
      {/each}
    {:else if isPlain}
      <span class="wrap-anywhere text-sky-300">{linked.label}</span>
    {:else}
      <!-- eslint-disable svelte/no-navigation-without-resolve -- another website -->
      <a
        href={linked.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        title={linked.url}
        class="wrap-anywhere text-sky-300 underline hover:text-sky-200">{linked.label}</a
      >
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    {/if}
  {/each}
  {#if message.pictures}
    {@const label = message.pictures > 1 ? `${message.pictures} pictures` : 'picture'}
    {#if isPlain}
      <span class="text-sky-300">[{label}]</span>
    {:else}
      <button
        onclick={() => (pictured = message)}
        class="cursor-pointer text-sky-300 underline hover:text-sky-200">[{label}]</button
      >
    {/if}
  {/if}
{/snippet}
{#snippet chatLine(message: ChatMessage)}{@render chatParts(message, false)}{/snippet}
{#snippet plainChatLine(message: ChatMessage)}{@render chatParts(message, true)}{/snippet}
<!-- Above its pictures: only the text and its links -->
{#snippet picturedLine(message: ChatMessage)}
  {@render chatParts({ ...message, pictures: 0 }, false)}
{/snippet}

{#snippet mentionLine()}
  {#if mention}<span class="line-clamp-2 break-words">{@render plainChatLine(mention)}</span>{/if}
{/snippet}

{#snippet chatForm()}
  {#if suggested.length > 0}
    <ul
      {@attach fitSuggestions}
      id="chat-suggestions"
      role="listbox"
      aria-label="Suggestions"
      class="pointer-events-auto absolute inset-x-0 bottom-full z-10 mb-1.5 flex flex-col overflow-y-auto rounded-lg bg-gray-900 p-1 text-sm shadow-2xl ring-1 ring-white/20"
    >
      {#each suggested as suggestion, i (suggestion.name)}
        <li
          role="none"
          {@attach i === picked && ((row) => row.scrollIntoView({ block: 'nearest' }))}
        >
          <button
            onclick={() => complete(suggestion)}
            id="chat-suggestion-{i}"
            role="option"
            aria-selected={i === picked}
            class="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left hover:bg-white/10 aria-selected:bg-white/20 pointer-coarse:py-2"
          >
            <span class="grid size-5 shrink-0 place-items-center" aria-hidden="true">
              {#if suggestion.emoji}
                {@render customEmoji(suggestion.emoji, 'size-5')}
              {:else if suggestion.avatarUrl}
                <img src={suggestion.avatarUrl} alt="" class="size-5 rounded-full" />
              {:else}
                {suggestion.icon}
              {/if}
            </span>
            <span class="min-w-0 truncate">{suggestion.name}</span>
            {#if suggestion.about}
              <span class="truncate text-xs text-gray-400">{suggestion.about}</span>
            {/if}
            {#if i === picked}
              <kbd class="ml-auto shrink-0 text-xs text-gray-400 pointer-coarse:hidden">Enter</kbd>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  <form
    onsubmit={(event) => {
      event.preventDefault();
      sendChat();
    }}
    class="pointer-events-auto mx-auto flex w-full max-w-lg gap-2"
  >
    <input
      {@attach (input) => input.focus()}
      bind:this={chatInput}
      bind:value={chatText}
      onkeydown={pickSuggestion}
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={suggested.length > 0}
      aria-controls="chat-suggestions"
      aria-activedescendant={suggested.length > 0 ? `chat-suggestion-${picked}` : undefined}
      maxlength={MAX_CHAT_CHARS}
      enterkeyhint="send"
      autocomplete="off"
      placeholder={listener
        ? `${HOST_NAMES[listener]} (an AI) can hear you…`
        : 'Say something to everyone here…'}
      aria-label="Chat message"
      class="min-w-0 flex-1 rounded-full border border-gray-600 bg-black/80 px-4 py-2 outline-none focus:border-amber-400"
    />
    <button
      type="submit"
      class="cursor-pointer rounded-full bg-amber-400 px-4 py-2 font-semibold text-amber-950 hover:bg-amber-300"
    >
      Send
    </button>
  </form>
{/snippet}

<!-- What can be done here, each with its key. What E does stands out, before the others -->
{#snippet actions()}
  <div
    role="group"
    aria-label="Actions"
    class="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-1.5 text-xs empty:hidden {areActionsOnTop
      ? ''
      : '*:pointer-events-auto'}"
  >
    {#each hereActions as { use, icon, name, run, key, more } (use ?? name)}
      <span
        class="flex rounded-lg transition duration-300 motion-reduce:transition-none starting:translate-y-2 starting:opacity-0 {key ===
        'E'
          ? 'order-first bg-amber-400 text-sm font-semibold text-amber-950 shadow-lg'
          : 'bg-black/70'}"
      >
        <button
          onclick={run}
          class="flex cursor-pointer items-center gap-1.5 rounded-lg py-2 pointer-coarse:min-h-10 {key ===
          'E'
            ? 'px-4 hover:bg-amber-300'
            : 'px-3 hover:bg-black/80'}"
        >
          {#if icon}<span class="{icon} size-4 shrink-0" aria-hidden="true"></span>{/if}
          {name}
          <!-- Not while they do something else, or nothing -->
          {#if key && areKeysForMuseum()}
            <kbd
              class="rounded px-1.5 text-xs font-bold pointer-coarse:hidden {key === 'E'
                ? 'bg-amber-950 text-amber-100'
                : 'bg-white/20'}">{key}</kbd
            >
          {/if}
        </button>
        {#if more}
          <button
            onclick={more}
            aria-label="Something else"
            title="Something else (hold G)"
            class="grid cursor-pointer place-items-center rounded px-2 hover:bg-black/80"
          >
            <span class="icon-[mdi--dots-horizontal] size-5" aria-hidden="true"></span>
          </button>
        {/if}
      </span>
    {/each}
  </div>
{/snippet}

{#snippet news(
  text: string | Snippet,
  onanswer: (() => void) | null,
  answer: string,
  onhide: () => void
)}
  <div
    class="pointer-events-auto mx-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-lg bg-black/80 p-2 pl-3"
  >
    <span role="status" class="min-w-0">
      {#if typeof text === 'string'}{text}{:else}{@render text()}{/if}
    </span>
    {#if onanswer}
      <button
        onclick={houseButton(onanswer)}
        class="cursor-pointer rounded bg-amber-400 px-3 py-1 font-semibold text-amber-950 hover:bg-amber-300"
      >
        {answer}
      </button>
    {/if}
    <button
      onclick={houseButton(onhide)}
      class="cursor-pointer rounded bg-white/10 px-3 py-1 hover:bg-white/20"
    >
      {onanswer ? 'Later' : 'OK'}
    </button>
  </div>
{/snippet}

{#snippet toggle(name: string, setting: 'hasCinemaLights' | 'hasTwitchChat' | 'isTheater')}
  <button
    onclick={() => {
      settings[setting] = !settings[setting];
      museumDialog.focus();
    }}
    aria-pressed={settings[setting]}
    class="shrink-0 cursor-pointer rounded px-3 {settings[setting]
      ? 'bg-violet-700 hover:bg-violet-600'
      : 'bg-black/60 hover:bg-black/80'}"
  >
    {name}
  </button>
{/snippet}

<!-- What the couches have under the TV, and the remote on the wall -->
{#snippet tvVolume()}
  <input
    type="range"
    min="0"
    max="1"
    step="0.05"
    bind:value={settings.streamVolume}
    aria-label="Volume of the TV"
    class="w-24 accent-amber-400"
  />
{/snippet}

{#snippet tuner()}
  {#if !isStream}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        tune();
      }}
      class="flex min-w-0 gap-1"
    >
      <input
        bind:value={channelText}
        oninput={() => (channelHint = '')}
        placeholder={host !== null
          ? 'Link of a clip'
          : screen?.clips
            ? 'Channel, or clip link'
            : 'Twitch channel'}
        aria-label={screen?.clips
          ? 'Twitch channel, or the link of a clip or a YouTube video, for everyone'
          : 'Twitch channel, for everyone'}
        aria-invalid={channelHint !== ''}
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        class="{screen?.clips
          ? 'w-44'
          : 'w-36'} min-w-0 rounded border bg-black/80 px-2 outline-none focus:border-amber-400 {channelHint
          ? 'border-red-500'
          : 'border-gray-600'}"
      />
      <button
        type="submit"
        class="cursor-pointer rounded bg-amber-400 px-3 font-semibold text-amber-950 hover:bg-amber-300"
      >
        {host !== null || (screen?.clips && clipOf(channelText)) ? 'Add' : 'Play'}
      </button>
    </form>
  {/if}
  {#if !isStream}
    <CableTuner {visitors} tv={watchedTv} {screen} {host} onaction={() => museumDialog.focus()} />
  {/if}
  {#if channelHint}
    <p role="alert" class="flex items-center rounded bg-red-900/80 px-3">{channelHint}</p>
  {/if}
{/snippet}

{#snippet stopButton(label: string, look: string)}
  {#if isStopAsked}
    <button
      onclick={houseButton(() => (isStopAsked = false))}
      class="shrink-0 cursor-pointer rounded bg-black/60 px-3 py-1 hover:bg-black/80"
    >
      Keep it on
    </button>
    <button
      onclick={houseButton(() => isStopReady && stopStream())}
      aria-disabled={!isStopReady}
      class="shrink-0 cursor-pointer rounded bg-red-700 px-3 py-1 transition-opacity hover:bg-red-600 aria-disabled:opacity-50"
    >
      Stop for everyone
    </button>
  {:else}
    <button
      onclick={houseButton(() => (isStopAsked = true))}
      title="End the stream for everyone"
      class="shrink-0 cursor-pointer rounded {look}"
    >
      {label}
    </button>
  {/if}
{/snippet}

{#snippet streamButtons()}
  {#if isStream && !ownScreen && (isAdmin || screen?.onTv?.member.user_id === ownUserId)}
    {@render stopButton('Stop the stream', 'bg-black/60 px-3 hover:bg-black/80')}
  {/if}
  {#if watchedTv === 0 && !isStream && !ownScreen && visitors.hasScreenSharing && canShareScreen()}
    <button
      onclick={houseButton(startSharing)}
      disabled={screenStatus === 'starting'}
      title="Live on this TV, for everyone in the house"
      class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded bg-black/60 px-3 hover:bg-black/80 disabled:opacity-50"
    >
      <span class="icon-[mdi--monitor-share] size-4" aria-hidden="true"></span>
      Share your screen
    </button>
    {#if screenStatus.startsWith('error')}
      <p role="alert" class="flex items-center rounded bg-red-900/80 px-3">
        {screenStatus.slice(6)}
      </p>
    {/if}
  {/if}
  {#if screen?.onTv && !isStream && host === null}
    <button
      onclick={() => {
        // Or it goes on with that
        if (screen.cable) visitors.tuneCable(watchedTv, null);
        visitors.tune(watchedTv, '');
      }}
      title="Turn the TV off for everyone"
      class="shrink-0 cursor-pointer rounded bg-black/60 px-3 hover:bg-black/80"
    >
      Turn off
    </button>
  {/if}
{/snippet}

<svelte:document
  onvisibilitychange={() => {
    if (!document.hidden) missedMentions = 0;
  }}
/>
<svelte:window
  onkeydown={(event) => {
    // Browsers drop the focus of a button that's disabled or removed, like the ones of the elevator
    // when someone else picks a floor: keys wouldn't reach the dialog anymore
    if (event.target !== document.body) return;
    museumDialog.focus();
    onkeydown(event);
  }}
  onkeyup={(event) => {
    // Here for the same reason: we would walk forever
    museum?.keyUp(event.code);
    instrumentPanel?.keyUp(event.code);
    if (event.code === 'KeyF') voices.stopTalking();
    if (event.code === 'KeyG') releaseWheelKey('touch');
    if (event.code === 'KeyY') releaseWheelKey('act');
    if (event.key === 'Alt' && alt) {
      event.preventDefault();
      releaseAlt();
    }
    // Jumping isn't pressing the button that was clicked last
    if (event.code === 'Space' && areKeysForMuseum()) event.preventDefault();
  }}
  onblur={() => {
    // We won't know when it's released: the mouse stays free until the next click on the house
    alt = null;
    closeWheel();
    museum?.stopWalking();
    voices.stopTalking();
    instrumentPanel?.releaseAll();
  }}
/>

<dialog
  bind:this={museumDialog}
  tabindex="-1"
  {@attach (dialog) => dialog.showModal()}
  aria-label={insideId && content.rooms[insideId]
    ? `Lore room of ${content.rooms[insideId].member.username}`
    : 'The Movie House'}
  {onclose}
  oncancel={(event) => {
    // The back button of phones
    event.preventDefault();
    goBack();
  }}
  onpointermove={(event) => {
    if (event.pointerType === 'mouse') mouse = { x: event.clientX, y: event.clientY };
    wakeControls();
  }}
  onpointerdown={(event) => {
    if (alt) alt.hasClicked = true;
    wakeControls();
    voices.wake();
    wakeSounds();
    // Firefox opens its menu whatever we do when Shift is down, without a `contextmenu` event
    if (event.button === 2 && event.shiftKey && 'mozInputSource' in event) museum?.stopWalking();
  }}
  {oncontextmenu}
  {onkeydown}
  ondragstart={(event) => event.preventDefault()}
  style:--bottom="{bottomHeight + 12}px"
  class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-gray-950 text-left text-white outline-none"
>
  <canvas
    bind:clientWidth={pageWidth}
    bind:clientHeight={pageHeight}
    {@attach mountMuseum}
    class="block size-full touch-none"
  ></canvas>

  {#if isLooking && !laserPlayer}
    <span
      class="pointer-events-none absolute inset-0 m-auto rounded-full shadow-[0_0_3px_#000] {isAiming
        ? 'size-3 border-2 border-amber-300'
        : 'size-1.5 bg-white/80'}"
      aria-hidden="true"
    ></span>
  {/if}

  {#if sceneError}
    <p class="absolute inset-0 m-auto h-fit w-fit p-4 text-sm text-red-400">
      ⚠ This browser can't show the museum (it needs WebGL 2). The lore book has the same lore.
    </p>
  {/if}

  {#if reach.zoom}
    <Binoculars />
  {/if}
  <div
    class="pointer-events-none absolute inset-x-0 top-0 flex flex-col-reverse items-end justify-between gap-3 p-3 sm:flex-row sm:items-start"
  >
    <p
      class="rounded bg-black/60 px-3 py-2 text-xs text-gray-300 {isWriting ||
      isWatching ||
      isPlayingDarts ||
      playedTable ||
      isDrawing ||
      isPainting ||
      hasKaraoke ||
      isTriviaShown ||
      playedCabinet !== null
        ? 'invisible'
        : ''}"
    >
      <span class="pointer-coarse:hidden">
        {#if isLooking && laserPlayer}
          WASD to walk · click to shoot · Shift to run · C to crouch · hold Alt to free the mouse
        {:else if isLooking}
          WASD to walk · click to use what's at the dot · hold Alt to free the mouse
        {:else if lookMode !== 'off'}
          Click the house, or tap Alt, to look around with the mouse
        {:else}
          WASD to walk · drag to look around · click to point, or to open doors
        {/if}
      </span>
      <span class="hidden pointer-coarse:inline">
        {#if laserPlayer}
          Drag to look around · hold the buttons to walk and shoot
        {:else}
          Tap the floor to walk · drag to look around · hold to point · tap doors to open them
        {/if}
      </span>
    </p>
    <div
      class="flex shrink-0 flex-wrap justify-end gap-2 text-xs text-white transition-opacity duration-500 {column &&
      areControlsIdle &&
      // The only place that says so then
      !(voices.isOpen && isChatting)
        ? 'pointer-events-none opacity-0 focus-within:opacity-100'
        : 'pointer-events-auto'}"
    >
      {#if newYear}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200 tabular-nums">
          {#if newYear.latest && isCelebrating(newYear)}
            🎆 Happy New Year, {newYear.latest.city}!
          {:else if newYear.next}
            🎆 {newYear.next.city} in {clockText(newYear.next.seconds)}
          {:else}
            🎆 Happy {newYear.year}!
          {/if}
        </span>
      {/if}
      {#if (reach.stream || reach.cable !== null) && !isWatching}
        <label
          title="Volume of the TV"
          class="flex items-center gap-2 rounded bg-black/60 px-3 py-2"
        >
          {#if reach.cable === null}
            <span class="size-2 shrink-0 rounded-full bg-red-500" aria-hidden="true"></span>
          {/if}
          <span class="max-w-28 truncate">{reach.cable ?? visitors.screens[0]?.onTv?.name}</span>
          <span
            class="{settings.streamVolume > 0
              ? 'icon-[mdi--volume-high]'
              : 'icon-[mdi--volume-off]'} size-4 shrink-0"
            aria-hidden="true"
          ></span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            bind:value={settings.streamVolume}
            onchange={() => museumDialog.focus()}
            aria-label="Volume of the TV"
            class="w-24 accent-amber-400"
          />
        </label>
      {/if}
      {#if voices.isOpen}
        <span class="flex items-center gap-2 rounded bg-black/60 py-1 pr-1 pl-3">
          <span
            class="icon-[mdi--microphone] size-4 {voices.isTalking
              ? 'text-green-400'
              : 'text-red-400'}"
            aria-hidden="true"
          ></span>
          Open microphone
          <button
            onclick={() => {
              voices.toggleOpen();
              if (!isChatting) museumDialog.focus();
            }}
            class="cursor-pointer rounded bg-red-700 px-2 py-1 hover:bg-red-600"
          >
            Close
          </button>
        </span>
      {/if}
      {#if ownScreen}
        <span class="flex items-center gap-2 rounded bg-black/60 py-1 pr-1 pl-3">
          <span class="size-2 shrink-0 rounded-full bg-red-500" aria-hidden="true"></span>
          Your screen is on the TV
          {@render stopButton('Stop', 'bg-red-700 px-2 py-1 hover:bg-red-600')}
        </span>
      {/if}
      {#if photoTimer && photoSeconds !== null}
        {@const { by, member, tripod } = photoTimer}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200 tabular-nums">
          📸 {by === visitors.ownId ? 'Your' : `${member.username}'s`} group photo
          {TRIPODS[tripod]?.name ?? 'in the house'}, for the general channel:
          {photoSeconds > 0 ? `${photoSeconds} s` : 'cheese!'}
        </span>
      {:else if errand && errandNow}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200" role="status">
          {errandNow.text} ·
          <span class="tabular-nums" class:text-red-400={errandNow.secondsLeft <= 10}
            >{errandNow.secondsLeft} s</span
          >
        </span>
      {:else if actNotice}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200" role="status">{actNotice}</span>
      {:else if present}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200" role="status">
          {emojiOfDish(present)}
          {present.from?.username} sends you: {dishOf(present).name}
        </span>
      {:else if photoNotice}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200" role="status">{photoNotice}</span
        >
      {:else if choreNotice}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200" role="status">{choreNotice}</span
        >
      {:else if mallNotice}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-200" role="status">{mallNotice}</span>
      {/if}
      {#if visitors.members.length > 1}
        <span
          title={visitors.members.map(({ username }) => username).join(', ')}
          class="flex items-center gap-1.5 rounded bg-black/60 px-3 py-2"
        >
          <span class="size-2 rounded-full bg-green-400"></span>
          <!-- Else the menu is alone on a second line -->
          {visitors.members.length}<span class="max-sm:sr-only">people here</span>
        </span>
      {/if}
      {#if reach.energy > 0}
        <span class="rounded bg-black/60 px-3 py-2 text-amber-300">⚡ Faster: {reach.energy} s</span
        >
      {/if}
      {#if bedroom && !isInOwnBedroom && !isWatching}
        <span class="rounded bg-black/60 px-3 py-2">{bedroom.member.username}'s room</span>
      {/if}
      {#if areActionsOnTop}
        {@render actions()}
      {/if}
      {#if hasRoomForPhone}
        <button
          onclick={houseButton(togglePhone)}
          aria-pressed={isPhoneShown}
          class="flex cursor-pointer items-center gap-1.5 rounded px-3 py-2 {isPhoneShown
            ? 'bg-amber-800/90 hover:bg-amber-800'
            : 'bg-black/60 hover:bg-black/80'}"
        >
          <span class="icon-[mdi--cellphone] size-4" aria-hidden="true"></span>
          Phone <kbd class="text-gray-300 pointer-coarse:hidden">P</kbd>
          {#if visitors.hasNewSecret}
            <span class="size-2 rounded-full bg-red-500"></span>
            <span class="sr-only">Something new</span>
          {/if}
        </button>
      {/if}
      {#if !isWriting}
        <button
          onclick={openMap}
          class="flex cursor-pointer items-center gap-1.5 rounded bg-black/60 px-3 py-2 hover:bg-black/80"
        >
          <span class="icon-[mdi--map-outline] size-4" aria-hidden="true"></span>
          Map <kbd class="text-gray-400 pointer-coarse:hidden">M</kbd>
        </button>
      {/if}
      <button
        onclick={openMenu}
        class="flex cursor-pointer items-center gap-1.5 rounded bg-black/60 px-3 py-2 hover:bg-black/80"
      >
        <span class="icon-[mdi--menu] size-4" aria-hidden="true"></span>
        Menu <kbd class="text-gray-400 pointer-coarse:hidden">Esc</kbd>
      </button>
    </div>
  </div>

  {#if visitors.boxing && boxingSide !== null}
    <BoxingPanel
      boxing={visitors.boxing}
      side={boxingSide}
      onbot={houseButton(visitors.fightBot)}
      onleave={houseButton(visitors.leaveBoxing)}
      onbox={(isHeavy) => museum?.box(isHeavy)}
      onhold={(code, isHeld) => (isHeld ? museum?.keyDown(code) : museum?.keyUp(code))}
      onwin={() => visitors.emote(EMOTES.indexOf('🎉'))}
    />
  {/if}

  {#if laserTag && laserPlayer}
    <LaserPanel
      laser={laserTag}
      ownId={visitors.ownId}
      read={() => museum?.laserGauges()}
      onhold={(code, isHeld) => (isHeld ? museum?.keyDown(code) : museum?.keyUp(code))}
      onfire={(isHeld) => museum?.holdLaser(isHeld)}
      onwin={() => visitors.emote(EMOTES.indexOf('🎉'))}
    />
  {/if}

  {#if (isRiding || isOnParkour || fallenFrom !== null) && !isWatching}
    <LapTimer read={() => museum?.lapTime() ?? null} />
  {/if}
  {#if isRiding && !isWatching}
    <WrongWay read={() => museum?.wrongWayFor() ?? null} />
  {/if}
  {#if isRiding && !isPhoneShown}
    <Speedometer read={() => museum?.kartSpeed() ?? null} />
  {:else if isOnParkour && !isPhoneShown}
    <Speedometer read={() => museum?.parkourSpeed() ?? null} />
  {/if}

  {#if visitors.race && (isRacing || isNearStart) && !isWatching}
    <GrandPrixPanel
      race={visitors.race}
      {isShellBehind}
      bestLaps={visitors.bestLaps ?? {}}
      ownId={visitors.ownId}
      onstart={houseButton(visitors.startRace)}
      onleave={houseButton(visitors.leaveRace)}
    />
  {/if}

  {#if isOrdering && visitors.orders && !isWatching && !isTriviaShown}
    <OrderPanel
      cooks={COOKS.slice(0, 1)}
      queue={visitors.orders.queue}
      ownId={visitors.ownId}
      onorder={visitors.orderFood}
      oncancel={visitors.cancelOrder}
      ongiveback={heldDoners > 0 ? () => holdDoners(0) : null}
      onclose={houseButton(() => (isOrdering = false))}
    />
  {/if}

  {#if isTriviaShown && visitors.trivia}
    <TriviaPanel trivia={visitors.trivia} ownId={visitors.ownId} />
  {/if}

  {#if hasKaraoke}
    <KaraokePanel
      {visitors}
      {voices}
      bind:isPicking={isPickingSong}
      onstage={() => travel({ zone: MICROPHONE })}
      onaction={() => museumDialog.focus()}
    />
  {/if}

  {#if visitors.music && !isMusicQuiet && !isWriting && !selected}
    <JukeboxPanel
      {visitors}
      music={visitors.music}
      bind:isPicking={wantsMusic}
      canPick={isPickingMusic}
      bind:volume={settings.musicVolume}
      bind:isOn={settings.hasMusic}
      bind:isRadioOn={settings.hasRadio}
      bind:isSmall={settings.isMusicSmall}
      {hasRadioProblem}
      {isSomeoneTalking}
      hasSidePanel={isDecorating || isTryingOn || hasRemote || isPickingMood || counter !== null}
      hasPhone={isPhoneShown}
      onaction={() => museumDialog.focus()}
    />
  {/if}

  {#if isPickingMood}
    <section
      aria-label="Mood of the lounge"
      class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] flex flex-col gap-3 rounded-lg bg-gray-900/95 p-4 text-xs shadow-2xl ring-1 ring-[#b8862f] sm:top-16 sm:right-3 sm:bottom-auto sm:left-auto sm:w-80"
    >
      <header class="flex items-center justify-between">
        <h2 class="text-sm font-semibold">Mood of the lounge</h2>
        <button
          onclick={houseButton(() => (wantsMood = false))}
          class="cursor-pointer text-gray-400 hover:text-white">Close</button
        >
      </header>
      <MoodPicker {visitors} onaction={() => museumDialog.focus()} />
    </section>
  {/if}

  {#if hasRemote}
    <RemotePanel
      {visitors}
      {screen}
      onaction={() => museumDialog.focus()}
      onclose={houseButton(() => (wantsRemote = false))}
    >
      {#snippet controls()}
        {@render tuner()}
        {@render streamButtons()}
        {@render toggle('Cinema lights', 'hasCinemaLights')}
      {/snippet}
    </RemotePanel>
  {/if}

  {#if isWatching}
    {@const { player, fits, chat } = layout}
    {@const { left, top, width, height } = player}
    {@const clip = screen?.clips?.playing?.clip}
    <!-- Over the audience when there's no room beside the player. The buttons are above it, or under -->
    {@const { audience } = layout}
    {@const queueRect = chat
      ? { ...chat, height: chat.height - (houseChat ? houseChat.height + 4 : 0) }
      : {
          ...audience,
          top: audience.top + (fits ? 0 : controlsHeight + 12),
          height: audience.height - (fits ? Math.max(controlsHeight - 36, 0) : controlsHeight + 12)
        }}
    {#if fits}
      <TvPlayer {visitors} tv={watchedTv} rect={player} />
    {/if}
    <!-- Our phone is there instead while it's out -->
    {#if screen?.clips && settings.hasClipQueue && !isPhoneShown}
      <ClipQueue
        {visitors}
        tv={watchedTv}
        channel={screen.tv?.channel ?? null}
        clips={screen.clips}
        {host}
        rect={queueRect}
        onaction={() => museumDialog.focus()}
        onclose={houseButton(() => (settings.hasClipQueue = false))}
      />
    {:else if screen?.tv && !clip && chat && settings.hasTwitchChat && !(screen.clips && settings.hasClipQueue)}
      <iframe
        title="Twitch chat of {screen?.tv.channel}"
        src="https://www.twitch.tv/embed/{screen?.tv.channel}/chat?{new URLSearchParams({
          parent: location.hostname
        })}&darkpopout"
        style:left="{chat.left}px"
        style:top="{chat.top}px"
        style:width="{chat.width}px"
        style:height="{chat.height}px"
        class="absolute rounded bg-[#18181b] {isPhoneShown ? 'invisible' : ''}"
      ></iframe>
    {/if}
    <div
      bind:this={controls}
      bind:clientHeight={controlsHeight}
      onfocusin={wakeControls}
      style:top={fits ? undefined : `${top + height + 8}px`}
      style:bottom={fits ? `${Math.max(CONTROLS_BOTTOM - 36, bottomHeight + 20)}px` : undefined}
      style:left="{column ? column.left + 4 : left}px"
      style:width="{column ? column.width - 8 : width}px"
      class="absolute flex flex-wrap items-center justify-center text-xs transition-opacity duration-500 *:h-9 {column
        ? 'gap-1'
        : 'gap-2'} {hasAudience && (isChatting || (areControlsIdle && screen?.onTv))
        ? 'pointer-events-none opacity-0'
        : ''}"
    >
      {#if clip}
        <!-- eslint-disable svelte/no-navigation-without-resolve -- another website -->
        <a
          href={clipUrl(clip)}
          target="_blank"
          rel="noopener noreferrer"
          title="Added by {clip.member.username}"
          class="flex max-w-44 min-w-0 items-center gap-1.5 rounded bg-black/60 px-3 hover:bg-black/80"
        >
          <span
            class="{clip.site === 'youtube'
              ? 'icon-[mdi--youtube] text-red-500'
              : 'icon-[mdi--twitch] text-violet-400'} size-4 shrink-0"
            aria-hidden="true"
          ></span>
          <span class="truncate">{clip.title}</span>
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {:else if isStream}
        <span class="flex min-w-0 items-center gap-2 rounded bg-black/60 px-3">
          <span class="size-2 shrink-0 rounded-full bg-red-500" aria-hidden="true"></span>
          <span class="truncate">{screen?.onTv?.name} is live</span>
          {@render tvVolume()}
        </span>
      {:else if screen?.onTv?.site === 'cable'}
        <span class="flex shrink-0 items-center gap-2 rounded bg-black/60 px-3">
          <span class="icon-[mdi--volume-high] size-4" aria-hidden="true"></span>
          {@render tvVolume()}
        </span>
      {:else if screen?.tv}
        <a
          href="https://www.twitch.tv/{screen?.tv.channel}"
          target="_blank"
          rel="noopener noreferrer"
          title="Picked by {screen?.tv.member.username}"
          class="flex min-w-0 items-center gap-1.5 rounded bg-black/60 px-3 hover:bg-black/80"
        >
          <span class="icon-[mdi--twitch] size-4 shrink-0 text-violet-400" aria-hidden="true"
          ></span>
          <span class="truncate">
            {#if fits}{screen?.tv.channel}{:else}Watch {screen?.tv.channel} on Twitch{/if}
          </span>
        </a>
      {/if}
      {@render tuner()}
      {#if screen?.clips}
        <button
          onclick={houseButton(() => (settings.hasClipQueue = !settings.hasClipQueue))}
          aria-pressed={settings.hasClipQueue}
          class="shrink-0 cursor-pointer rounded px-3 {settings.hasClipQueue
            ? 'bg-violet-700 hover:bg-violet-600'
            : 'bg-black/60 hover:bg-black/80'}"
        >
          Clips{screen?.clips.queue.length > 0 ? ` (${screen?.clips.queue.length})` : ''}
        </button>
      {/if}
      {@render streamButtons()}
      {#if screen?.onTv && fits && !column}
        {@render toggle('Cinema', 'hasCinemaLights')}
      {/if}
      {#if screen?.onTv && hasRoomForTheater}
        {@render toggle('Theater', 'isTheater')}
      {/if}
      {#if screen?.tv && !clip && hasRoomForChat && !settings.hasClipQueue}
        {@render toggle('Twitch chat', 'hasTwitchChat')}
      {/if}
      <button
        onclick={() => museum?.standUp()}
        class="shrink-0 cursor-pointer rounded bg-black/60 px-3 hover:bg-black/80"
      >
        Stand up
      </button>
    </div>
  {/if}

  {#if cabin}
    <div
      role="group"
      aria-label="Elevator"
      class="absolute inset-x-0 bottom-[calc(var(--bottom)+1.5rem)] mx-auto flex w-56 flex-col gap-1.5 rounded-lg bg-black/75 p-2 text-sm"
    >
      {#each ELEVATOR_FLOORS as floor, i (floor)}
        {@const isHere = floor === cabin.floor}
        <button
          onclick={() => goTo(floor)}
          disabled={isHere || cabin.goingTo !== null}
          class="flex items-center justify-between rounded px-3 py-2 {floor === cabin.goingTo
            ? 'bg-amber-400 font-semibold text-amber-950'
            : isHere
              ? 'text-gray-400'
              : 'cursor-pointer bg-white/10 enabled:hover:bg-white/20'}"
        >
          {FLOOR_NAMES[floor]}
          {#if isHere}
            <span class="text-xs">You're here</span>
          {:else}
            <kbd class="text-xs opacity-70 pointer-coarse:hidden">{i + 1}</kbd>
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  {#if isDecorating && bedroom}
    <BedroomPanel
      {bedroom}
      lockOf={lockHere}
      {starboard}
      ondecorate={visitors.decorateBedroom}
      ongiveup={() => {
        visitors.giveUpBedroom();
        wantsToDecorate = false;
      }}
      onclose={() => {
        wantsToDecorate = false;
        museumDialog.focus();
      }}
    />
  {/if}

  {#if counter === 'bank' && visitors.mall}
    <BankPanel
      wallet={visitors.wallet}
      maxLoan={visitors.mall.max_loan}
      onask={visitors.shop}
      onclose={houseButton(() => (wantsCounter = false))}
    />
  {:else if counter === 'capsules' && visitors.mall}
    <CapsulePanel
      {visitors}
      wallet={visitors.wallet}
      price={visitors.mall.capsule_price}
      collection={visitors.mall.capsules[ownUserId ?? ''] ?? {}}
      hasBedroom={ownBedroomNumber !== null}
      onclose={houseButton(() => (wantsCounter = false))}
    />
  {:else if counter && visitors.mall}
    {#key counter}
      <ShopPanel
        {counter}
        prices={visitors.mall.prices}
        wallet={visitors.wallet}
        bind:tried
        mountPreview={counter === 'furniture' ? null : mountPreview}
        hasBedroom={ownBedroomNumber !== null}
        phoneCase={outfitChoice(ownOutfit, 'phoneCase')}
        onbuy={(good) => visitors.shop({ do: 'buy', item: good.key })}
        onwear={wearGood}
        onclose={houseButton(() => (wantsCounter = false))}
      />
    {/key}
  {/if}

  {#if ownPhoto && !isWatching}
    <figure
      class="absolute bottom-[calc(var(--bottom)+1.5rem)] left-3 w-72 max-w-[calc(100vw-1.5rem)] rounded bg-[#f3ead7] p-2 text-xs text-[#2b2118] shadow-2xl"
    >
      <img src={ownPhoto.url} alt="The one you took" class="w-full" />
      <figcaption class="flex items-center justify-between gap-2 pt-2">
        <span role="status">{ownPhoto.status}</span>
        <span class="flex shrink-0 gap-2">
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- not a page -->
          <a href={ownPhoto.url} download="movie-house.jpg" class="underline">Save</a>
          <button onclick={houseButton(closeOwnPhoto)} class="cursor-pointer underline"
            >Close</button
          >
        </span>
      </figcaption>
    </figure>
  {/if}

  {#if isTryingOn && ownUserId}
    <WardrobePanel
      userId={ownUserId}
      outfit={ownOutfit}
      lockOf={lockHere}
      onwear={visitors.outfits && visitors.wearOutfit}
      accessories={settings.accessories}
      onaccessories={(worn) => (settings.accessories = worn)}
      {starboard}
      loreEmojis={content.doors.find(({ userId }) => userId === ownUserId)?.emojis ?? []}
      mountPreview={wantsOutfit === 'anywhere' ? mountPreview : null}
      onclose={() => {
        wantsOutfit = null;
        museumDialog.focus();
      }}
    />
  {/if}

  {#if selected || isWriting}
    <div
      class="absolute inset-x-3 bottom-3 mx-auto flex max-h-[70dvh] max-w-xl flex-col gap-3 overflow-y-auto rounded-lg bg-gray-900 p-4 shadow-2xl ring-1 ring-gray-700"
    >
      <button
        onclick={closePanel}
        class="cursor-pointer self-end text-xs text-gray-400 hover:text-white"
      >
        Close
      </button>
      {#if selected}
        {@render panel(selected.userId, selected.exhibit)}
      {:else if insideId}
        {@render writing(insideId, () => (isWriting = false))}
      {/if}
      {#if error}<p class="text-xs text-red-400">⚠ {error}</p>{/if}
    </div>
  {:else if !sceneError}
    {#if isChatShown}
      {@const { audience } = layout}
      <section
        aria-label="Chat"
        style:left={isWatching ? `${(houseChat ?? audience).left}px` : undefined}
        style:top={isWatching ? `${(houseChat ?? audience).top}px` : undefined}
        style:width={isWatching
          ? `${houseChat?.width ?? Math.min(audience.width, 384)}px`
          : undefined}
        style:height={houseChat && `${houseChat.height}px`}
        style:max-height={houseChat
          ? undefined
          : isWatching
            ? `${Math.min(audience.height, pageHeight - audience.top - bottomHeight - 20)}px`
            : isChatInCorner && !isChatting && ownPhoto
              ? `${bottomHeight}px`
              : undefined}
        class="group absolute flex flex-col rounded-lg text-sm {isWatching
          ? // Under the player, instead of its buttons
            'bg-black/80'
          : isChatInCorner
            ? `bottom-3 left-3 w-76 ${isChatting ? `bg-black/75 ${hasKaraoke || isTriviaShown ? 'max-h-52' : 'max-h-[60dvh]'}` : 'max-h-42 bg-black/60'}`
            : 'inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] mx-auto max-h-[45dvh] max-w-lg bg-black/75'}"
      >
        <ChatPanel
          bind:this={chatPanel}
          messages={visitors.messages}
          line={chatLine}
          {isForUs}
          hasTimes={settings.hasChatTimes}
          class={houseChat ? 'grow' : ''}
        />
        {#if isChatInCorner}
          {#if isChatting}
            <div class="relative p-2">{@render chatForm()}</div>
          {:else if !isLooking}
            <button
              onclick={houseButton(() => (settings.hasChat = false))}
              aria-label="Hide the chat"
              title="Hide the chat"
              class="absolute top-1 right-3 grid size-6 cursor-pointer place-items-center rounded bg-black/50 text-gray-300 opacity-50 group-hover:opacity-100 hover:bg-black/80 hover:text-white focus-visible:opacity-100"
            >
              <span class="icon-[mdi--chevron-down] size-4" aria-hidden="true"></span>
            </button>
          {/if}
        {/if}
      </section>
    {:else if hasChatCorner}
      <button
        onclick={houseButton(() => (settings.hasChat = true))}
        aria-label="Show the chat"
        title="Show the chat"
        class="absolute bottom-3 left-3 grid size-9 cursor-pointer place-items-center rounded-full bg-black/60 hover:bg-black/80"
      >
        <span class="icon-[mdi--message-text-outline] size-5" aria-hidden="true"></span>
      </button>
    {/if}
    <div
      style:left={column && `${column.left + 4}px`}
      style:right={column && '4px'}
      class="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col gap-2 text-sm"
    >
      <!-- What's new, for a moment. Only said by screen readers when the chat shows it too -->
      <ol
        aria-live="polite"
        class="flex w-fit flex-col items-start justify-end gap-1 {isChatShown
          ? 'sr-only'
          : hasAudience
            ? // Next to the emotes. They're also above the heads of whoever said them
              column
              ? 'sr-only'
              : 'absolute bottom-0 left-0 max-h-11 max-w-[calc(50%-11.5rem)] overflow-hidden max-md:sr-only'
            : isWatching
              ? 'max-h-16 max-w-sm overflow-hidden'
              : 'max-w-sm'}"
      >
        <!-- The one that mentions us has its own notice -->
        {#each visitors.messages
          .slice(-4)
          .filter((message) => isRecent(message) && message.id !== mention?.id) as message (message.id)}
          <li
            style:animation-delay={fadeDelay(message.at)}
            class="chat-message rounded px-2 py-1 break-words {isForUs(message)
              ? 'border-l-4 border-amber-400 bg-amber-950/80'
              : 'bg-black/60'} {hasAudience ? 'line-clamp-2 shrink-0' : ''}"
          >
            {@render plainChatLine(message)}
          </li>
        {/each}
      </ol>
      <div
        bind:clientHeight={bottomHeight}
        class="flex flex-col gap-2 {isChatInCorner ? 'pl-78 xl:pr-78' : ''}"
      >
        {#if voices.notice}
          <p role="status" class="mx-auto rounded bg-black/80 px-3 py-2 text-xs">{voices.notice}</p>
        {/if}
        {#if isUpdateShown}
          {@render news(
            '🎩 The house has been improved while you were in it. Reload the page to see what’s new.',
            () => location.reload(),
            'Reload',
            () => (isUpdateShown = false)
          )}
        {/if}
        {#if isMentionShown}
          {@render news(
            mentionLine,
            startChatting,
            'Open the chat',
            () => (isMentionShown = false)
          )}
        {/if}
        {#if doorNews}
          {@render news(
            `${doorNews.icon ?? '🔔'} ${doorNews.text}`,
            doorNews.room === null || doorNews.room === bedroomNumber ? null : openDoor,
            'Open the door',
            () => (doorNews = null)
          )}
        {:else if isNewsShown && !isPickingMusic}
          {@render news(
            `🎩 ${roomNews}`,
            isInOwnBedroom ? openGuestbook : () => travel({ bedroom: ownBedroomNumber! }),
            isInOwnBedroom ? 'Read it' : 'Go to your room',
            () => (dismissedNote = newNotes(ownBedroom).at(-1)?.id ?? 0)
          )}
        {/if}
        {#if playedCabinet !== null}
          <div
            class="pointer-events-auto mx-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-lg bg-black/70 p-2 text-xs *:rounded *:px-2 *:py-1"
          >
            <span>
              {GAMES[playedCabinet].hint}
              <span class="text-gray-400 pointer-coarse:hidden">(or arrows and Space)</span>
            </span>
            <button
              onclick={houseButton(() => (settings.hasArcadeSounds = !settings.hasArcadeSounds))}
              aria-pressed={settings.hasArcadeSounds}
              class="cursor-pointer bg-white/10 hover:bg-white/20"
            >
              Sound {settings.hasArcadeSounds ? 'on' : 'off'}
            </button>
            <button
              onclick={houseButton(() => museum?.leaveArcade())}
              class="cursor-pointer bg-white/10 hover:bg-white/20"
            >
              Leave the game
            </button>
          </div>
        {/if}
        {#if playedTable && isCasinoTable(playedTable)}
          <CasinoPanel
            table={playedTable}
            {visitors}
            bind:chip
            bind:hasSounds={settings.hasArcadeSounds}
            onleave={() => visitors.gamble({ do: 'leave' })}
            onaction={() => museumDialog.focus()}
          />
        {:else if ownInstrument !== null}
          {@const instrument = ownInstrument}
          {#key instrument}
            <InstrumentPanel
              bind:this={instrumentPanel}
              {instrument}
              onnote={(pitch, isOn) => {
                band.play(null, instrument, pitch, isOn);
                visitors.playNote(pitch, isOn);
                if (isOn) museum?.showNote(null);
              }}
              onputdown={putDownInstrument}
              onaction={() => museumDialog.focus()}
            />
          {/key}
        {:else if playedTable}
          <TablePanel
            table={playedTable}
            {visitors}
            bind:hasSounds={settings.hasArcadeSounds}
            {clawTries}
            nameOf={(userId) =>
              content.doors.find((door) => door.userId === userId)?.member.username}
            onleave={() => playedTable && leaveTable(playedTable)}
            onhold={(isHeld) => museum?.holdTable(isHeld)}
            onaction={() => museumDialog.focus()}
          />
        {/if}
        {#if isDrawing}
          <WhiteboardPanel
            {visitors}
            bind:pen
            onleave={() => (wantsToDraw = false)}
            onaction={() => museumDialog.focus()}
          />
        {:else if painting}
          <WhiteboardPanel
            {visitors}
            bind:pen
            easel={{
              painting,
              own: ownPaintings,
              onpick: (id) => (pickedPainting = id),
              onnew: newPainting
            }}
            onleave={() => (wantsToPaint = false)}
            onaction={() => museumDialog.focus()}
          />
        {/if}
        {#if isPlayingDarts && visitors.darts}
          {@const { players, turn, winner } = visitors.darts}
          <div
            class="mx-auto flex max-w-full flex-col items-center gap-1.5 rounded-lg bg-black/70 p-2 text-xs"
          >
            <p role="status" class="text-sm font-semibold text-amber-200">
              {#if dartsCall}{dartsCall} ·{/if}
              {#if winner !== null}
                {players.find(({ id }) => id === winner)?.member.username} wins
              {:else if turn === visitors.ownId}
                Your throw: hold to steady your hand, release to throw
              {:else}
                {players.find(({ id }) => id === turn)?.member.username} throws
              {/if}
            </p>
            <ul class="flex flex-wrap justify-center gap-1.5">
              {#each players as { id, member, left } (id)}
                <li
                  aria-current={id === turn}
                  class="flex items-center gap-1.5 rounded px-2 py-1 {id === (winner ?? turn)
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-white/10'}"
                >
                  <span class="max-w-24 truncate">{member.username}</span>
                  <span class="text-sm font-bold tabular-nums">{left}</span>
                </li>
              {/each}
            </ul>
            <!-- Close enough to finish: 50 is the most a last dart is worth -->
            {#if winner === null && (players.find(({ id }) => id === turn)?.left ?? 301) <= 50}
              <p class="text-gray-300">{DARTS_RULE}</p>
            {/if}
            <div
              class="pointer-events-auto flex flex-wrap justify-center gap-1.5 *:cursor-pointer *:rounded *:bg-white/10 *:px-2 *:py-1 *:hover:bg-white/20"
            >
              {#if canSkipTurn}
                <button onclick={houseButton(visitors.skipDartsTurn)}>Skip their turn</button>
              {/if}
              <button onclick={houseButton(visitors.newDartsGame)}>
                {winner === null ? 'Start over' : 'Play again'}
              </button>
              <button
                onclick={houseButton(() => (settings.hasAnnouncer = !settings.hasAnnouncer))}
                aria-pressed={settings.hasAnnouncer}
              >
                Announcer {settings.hasAnnouncer ? 'on' : 'off'}
              </button>
              <button onclick={houseButton(visitors.leaveDarts)}>Leave the game</button>
            </div>
          </div>
        {/if}
        {#if isChatting && !isChatInCorner}
          <div class="relative mx-auto w-full max-w-lg">{@render chatForm()}</div>
        {:else}
          {#if !areActionsOnTop}
            {@render actions()}
          {/if}
          <div
            class="pointer-events-auto mx-auto flex w-fit max-w-full rounded-full bg-black/60 px-2 py-1 {column
              ? '[&>button]:size-8'
              : 'sm:gap-1 [&>button]:min-w-0'}"
          >
            {#each EMOTES as emoji, i (emoji)}
              <button
                onclick={() => emote(i)}
                aria-label="React with {emoji}"
                class="size-9 cursor-pointer rounded-full text-xl hover:bg-white/20"
              >
                {emoji}
              </button>
            {/each}
            {#if !isRiding && !isWatching && !isPlayingDarts && !playedTable && playedCabinet === null}
              <button
                onclick={() => openWheel('act', null)}
                aria-label="Dance, sit down and more"
                title="{ACTS[lastAct].name} (Y). Hold it to choose"
                class="ml-1 size-9 cursor-pointer rounded-full bg-white/10 text-xl hover:bg-white/20"
              >
                💃
              </button>
            {/if}
            {#if !insideId && !isWatching && !isPlayingDarts && !playedTable && playedCabinet === null}
              {@const vehicle = VEHICLES[settings.vehicle] ?? VEHICLES[0]}
              <button
                onclick={() => {
                  museumDialog.focus();
                  museum?.toggleVehicle();
                }}
                aria-pressed={isRiding}
                aria-label="Ride: {vehicle.name}"
                title="{isRiding ? 'Get off' : 'Ride'} (V)"
                class="ml-1 size-9 cursor-pointer rounded-full text-xl hover:bg-white/20 {isRiding
                  ? 'bg-amber-400/40'
                  : 'bg-white/10'}"
              >
                {vehicle.emoji}
              </button>
            {/if}
            {#if voices.isSupported}
              <!-- Held, or clicked. Keyboards have F: a button can't be held with every one of them -->
              <button
                onpointerdown={(event) => {
                  micPressedAt = event.timeStamp;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  voices.startTalking();
                }}
                onlostpointercapture={() => {
                  voices.stopTalking();
                  museumDialog.focus();
                }}
                onclick={(event) => {
                  // Without a pointer it's from the keyboard
                  if (event.detail > 0 && event.timeStamp - micPressedAt > CLICK_MS) return;
                  voices.toggleOpen();
                }}
                oncontextmenu={(event) => event.preventDefault()}
                aria-label="Open microphone"
                aria-pressed={voices.isOpen}
                title="Hold to talk to the people near you (F). Click to {voices.isOpen
                  ? 'close your microphone'
                  : 'keep your microphone open'} (N)"
                class="ml-1 grid size-9 cursor-pointer touch-none place-items-center rounded-full select-none {voices.isTalking
                  ? 'bg-green-600'
                  : voices.isOpen
                    ? 'bg-red-700 hover:bg-red-600'
                    : 'hover:bg-white/20'}"
              >
                <span
                  class="{voices.isOpen || voices.isTalking
                    ? 'icon-[mdi--microphone]'
                    : 'icon-[mdi--microphone-off]'} size-5"
                  aria-hidden="true"
                ></span>
              </button>
            {/if}
            <button
              onclick={startChatting}
              aria-label="Chat"
              title="Chat (T)"
              class="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/20"
            >
              <span class="icon-[mdi--chat-outline] size-5" aria-hidden="true"></span>
            </button>
          </div>
        {/if}
      </div>
    </div>
  {/if}
  {#if shout && isShoutShown}
    {#key shout}<SlopSticker {shout} />{/key}
  {/if}
  {#each ownEmotes as { id, emoji } (id)}
    <span
      style:--rise={isWatching ? '-2.5rem' : '-7rem'}
      onanimationend={() => (ownEmotes = ownEmotes.filter((own) => own.id !== id))}
      class="own-emote pointer-events-none absolute inset-x-0 bottom-[calc(var(--bottom)+0.5rem)] mx-auto w-fit text-5xl"
      aria-hidden="true"
    >
      {emoji}
    </span>
  {/each}
  {#if isPhoneShown && museum}
    <Phone
      bind:app={phoneApp}
      bind:isTyping={isTypingOnPhone}
      bind:settings
      {visitors}
      {museum}
      tvPicture={phonePicture}
      place={phonePlace}
      doors={content.doors}
      phoneCase={outfitChoice(ownOutfit, 'phoneCase')}
      {hasRadioProblem}
      ontravel={travel}
      onmap={openMap}
      onmention={mentionInChat}
      onmarquee={() => (isPlanning = true)}
      onputaway={togglePhone}
      onaction={() => museumDialog.focus()}
    />
  {/if}
  {#if wheel}
    <PickWheel
      options={wheelOptions}
      title={wheel.name === 'act' ? 'Dance or…' : (reach.slap ?? '')}
      label={wheel.name === 'act' ? 'What to do' : `What to do to ${reach.slap}`}
      x={wheel.x}
      y={wheel.y}
      bind:picked={wheelPicked}
      onpick={pickOnWheel}
    />
  {/if}

  {#key newYearText}
    {#if newYearText}
      <p
        role="status"
        class="new-year pointer-events-none absolute inset-x-0 top-1/4 text-center text-8xl font-extrabold text-amber-200 sm:text-9xl"
      >
        {newYearText}
      </p>
    {/if}
  {/key}

  {#key travels}
    {#if travels > 0}
      <div class="arriving pointer-events-none absolute inset-0 bg-black" aria-hidden="true"></div>
      {#if arrivedAt}
        <p
          onanimationend={() => (arrivedAt = null)}
          class="arrived pointer-events-none absolute inset-x-0 top-1/5 mx-auto w-fit max-w-[90%] border-8 border-[#492C21] border-t-[#6B4430] bg-[#B8862F] px-8 pt-2 pb-3 text-center font-serif text-3xl font-bold text-[#1F1405] first-letter:uppercase"
        >
          {arrivedAt}
        </p>
      {/if}
    {/if}
  {/key}

  {#if pictured}
    <ChatPicture message={pictured} line={picturedLine} onclose={() => (pictured = null)} />
  {/if}
  {#if starred && starredAt}
    <StarredView post={starred} board={starredAt.board} onclose={() => (starredAt = null)} />
  {/if}

  {#if secretPanel === 'padlock'}
    <Padlock
      onunlock={(digits) => museum?.unlockCloset(digits) ?? false}
      onclose={houseButton(() => (secretPanel = null))}
    />
  {:else if secretPanel === 'telescope'}
    <Telescope
      onfound={() => museum?.foundStar()}
      onclose={houseButton(() => (secretPanel = null))}
    />
  {/if}

  {#if isPlanning && visitors.movieNights}
    <MovieNights
      nights={visitors.movieNights}
      ownUserId={authStore.user?.user_id}
      isAdmin={visitors.canAnswerIdeas}
      hasLinks={visitors.hasFilmLinks}
      onplan={visitors.planMovieNight}
      onchange={visitors.changeMovieNight}
      oncancel={visitors.cancelMovieNight}
      onhold={visitors.holdTicket}
      onclose={() => (isPlanning = false)}
    />
  {/if}

  {#if slopLive && isPrompting}
    <SlopPrompt
      live={slopLive}
      ownUserId={authStore.user?.user_id}
      onclose={() => (isPrompting = false)}
    />
  {/if}

  {#if slopLive && isReadingWheel}
    <WheelPanel live={slopLive} onclose={() => (isReadingWheel = false)} />
  {/if}

  {#if slopLive && shownSlop !== undefined}
    <SlopBoard
      live={slopLive}
      ownUserId={authStore.user?.user_id}
      chips={visitors.wallet?.chips ?? null}
      first={shownSlop}
      onclose={() => (shownSlop = undefined)}
    />
  {/if}

  {#if isReadingEvents && visitors.events}
    <EventsPanel events={visitors.events} onclose={() => (isReadingEvents = false)} />
  {/if}

  {#if isReadingChores && visitors.chores}
    <dialog
      {@attach (dialog) => dialog.showModal()}
      onclose={() => (isReadingChores = false)}
      onclick={(event) => {
        // The backdrop
        if (event.target === event.currentTarget) isReadingChores = false;
      }}
      aria-labelledby="chores-title"
      class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-md rounded-lg border-2 border-[#8a5a33] bg-[#26352d] text-white shadow-2xl backdrop:bg-black/50"
    >
      <div class="flex flex-col gap-4 p-4 sm:p-6">
        <div class="flex items-center justify-between gap-6">
          <h2 id="chores-title" class="text-2xl font-extrabold">Chores</h2>
          <button
            onclick={() => (isReadingChores = false)}
            class="cursor-pointer text-xs hover:underline">Close</button
          >
        </div>
        <ChoreList
          chores={visitors.chores}
          bedrooms={visitors.bedrooms}
          ownUserId={authStore.user?.user_id}
          ontravel={travel}
        />
      </div>
    </dialog>
  {/if}

  {#if isPlayed(chore)}
    {#key choreCount}
      <ChorePanel
        {chore}
        plates={visitors.chores?.plates ?? 1}
        hasSounds={settings.hasArcadeSounds}
        onfinish={finishChore}
        onclose={leaveChore}
      />
    {/key}
  {/if}

  {#if isWashing && errand && chore?.kind === 'bed'}
    <LaundryPanel
      owner={visitors.bedrooms[chore.number]?.member.username ?? 'Someone'}
      hasSounds={settings.hasArcadeSounds}
      onfinish={(arePink) => {
        errand?.wash(arePink);
        isWashing = false;
      }}
      onclose={() => (isWashing = false)}
    />
  {/if}

  {#if isReadingResolutions}
    <Resolutions
      resolutions={visitors.resolutions ?? []}
      ownUserId={authStore.user?.user_id}
      isAdmin={visitors.canAnswerIdeas}
      onwrite={visitors.writeResolution}
      onremove={visitors.removeResolution}
      onclose={() => (isReadingResolutions = false)}
    />
  {/if}
  {#if isReadingIdeas}
    <Ideas
      {ideas}
      ownUserId={authStore.user?.user_id}
      canAnswer={visitors.canAnswerIdeas}
      onsuggest={visitors.suggestIdea}
      onvote={visitors.voteIdea}
      onanswer={visitors.answerIdea}
      onremove={visitors.removeIdea}
      onclose={() => (isReadingIdeas = false)}
    />
  {/if}

  {#if isReadingCookbook}
    <Cookbook
      posts={food}
      startAt={visitors.cookbook ?? null}
      left={visitors.cookbook}
      onleave={visitors.openCookbook}
      onclose={() => (isReadingCookbook = false)}
    />
  {/if}

  {#if isReadingGuestbook && bedroom && bedroomNumber !== null}
    {@const number = bedroomNumber}
    <Guestbook
      {bedroom}
      ownUserId={authStore.user?.user_id}
      emojis={visitors.emojis}
      {customEmoji}
      onwrite={(text, present) => visitors.writeNote(number, text, present)}
      onremove={(id) => visitors.removeNote(number, id)}
      onread={visitors.readGuestbook}
      onclose={() => (isReadingGuestbook = false)}
    />
  {/if}

  {#if isMapOpen}
    <dialog
      {@attach (dialog) => dialog.showModal()}
      onclose={() => (isMapOpen = false)}
      onclick={(event) => {
        // The backdrop
        if (event.target === event.currentTarget) isMapOpen = false;
      }}
      aria-labelledby="museum-map-title"
      class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-[80rem] bg-transparent shadow-[8px_8px_0_rgb(0_0_0/0.45)] backdrop:bg-black/30"
    >
      <CityMap
        doors={content.doors}
        bedrooms={visitors.bedrooms}
        {ownBedroomNumber}
        positions={shownPositions}
        loungers={visitors.loungers().map(({ member }) => member)}
        ontravel={(to, name) => {
          travel(to);
          arrivedAt = name;
        }}
        onclose={() => (isMapOpen = false)}
      />
    </dialog>
  {/if}

  {#if isMenuOpen}
    <!-- Its own dialog: keeps the focus inside. The view stays visible to try the settings on -->
    <dialog
      {@attach (dialog) => dialog.showModal()}
      onclose={() => (isMenuOpen = false)}
      onclick={(event) => {
        // The backdrop
        if (event.target === event.currentTarget) isMenuOpen = false;
      }}
      aria-labelledby="museum-menu-title"
      class="m-auto w-80 max-w-[calc(100vw-1.5rem)] rounded-lg bg-gray-900/95 text-sm text-white shadow-2xl ring-1 ring-[#b8862f] backdrop:bg-black/30 sm:w-[42rem]"
    >
      <div class="flex flex-col gap-4 p-5">
        <h2
          id="museum-menu-title"
          class="text-center font-serif text-xl font-semibold text-amber-100"
        >
          The Movie House
        </h2>
        <button
          onclick={() => (isMenuOpen = false)}
          class="cursor-pointer rounded bg-amber-400 px-3 py-2 font-semibold text-amber-950 hover:bg-amber-300"
        >
          Back to the house
        </button>

        <div class="grid gap-4 border-y border-gray-700 py-4 sm:grid-cols-2 sm:gap-8">
          <fieldset class="flex flex-col gap-2">
            <legend class="sr-only">Your character</legend>
            <canvas
              {@attach mountPreview}
              aria-label="Your character, as others see it"
              class="mx-auto"
            ></canvas>
            <button
              onclick={() => {
                isMenuOpen = false;
                wantsOutfit = 'anywhere';
              }}
              class="cursor-pointer rounded bg-white/10 px-3 py-2 hover:bg-white/20"
            >
              Change clothes
            </button>
            <div class="flex flex-col gap-1.5 pt-2" role="radiogroup" aria-label="Vehicle">
              <span class="text-gray-400">Vehicle</span>
              <div class="grid grid-cols-2 gap-x-4 gap-y-1.5">
                {#each VEHICLES as { name, emoji }, i (name)}
                  <label class="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="vehicle"
                      value={i}
                      bind:group={settings.vehicle}
                      onclick={() => (isPreviewRiding = true)}
                      class="size-4 accent-amber-400"
                    />
                    {emoji}
                    {name}
                  </label>
                {/each}
              </div>
            </div>
          </fieldset>

          <div class="flex flex-col gap-4">
            <div class="flex flex-col gap-3">
              <label class="flex flex-col gap-1">
                <span class="flex justify-between">
                  Field of view <span class="text-gray-400 tabular-nums">{settings.fov}°</span>
                </span>
                <input
                  type="range"
                  min="50"
                  max="100"
                  bind:value={settings.fov}
                  class="accent-amber-400"
                />
              </label>
              <label class="flex flex-col gap-1">
                <span class="flex justify-between">
                  Look speed
                  <span class="text-gray-400 tabular-nums"
                    >{Math.round(settings.lookSpeed * 100)}%</span
                  >
                </span>
                <input
                  type="range"
                  min="0.25"
                  max="3"
                  step="0.05"
                  bind:value={settings.lookSpeed}
                  class="accent-amber-400"
                />
              </label>
              <label
                class="flex cursor-pointer items-center justify-between gap-3 pointer-coarse:hidden"
              >
                Free look: no need to drag
                <input
                  type="checkbox"
                  bind:checked={settings.hasFreeLook}
                  class="size-4 accent-amber-400"
                />
              </label>
              <label class="flex flex-col gap-1">
                <span class="flex justify-between">
                  Live streams and cable on TV
                  <span class="text-gray-400 tabular-nums"
                    >{Math.round(settings.streamVolume * 100)}%</span
                  >
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  bind:value={settings.streamVolume}
                  class="accent-amber-400"
                />
              </label>
              <label class="flex flex-col gap-1">
                <span class="flex justify-between">
                  Instruments
                  <span class="text-gray-400 tabular-nums"
                    >{Math.round(settings.instrumentVolume * 100)}%</span
                  >
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  bind:value={settings.instrumentVolume}
                  class="accent-amber-400"
                />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-3">
                Sound when someone mentions you
                <input
                  type="checkbox"
                  bind:checked={settings.hasMentionSound}
                  class="size-4 accent-amber-400"
                />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-3">
                Time of each message in the chat
                <input
                  type="checkbox"
                  bind:checked={settings.hasChatTimes}
                  class="size-4 accent-amber-400"
                />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-3">
                See yourself while you dance, sit on the floor...
                <input
                  type="checkbox"
                  bind:checked={settings.seesActs}
                  class="size-4 accent-amber-400"
                />
              </label>
              {#if voices.isSupported}
                <label class="flex flex-col gap-1">
                  <span class="flex justify-between">
                    Voices of others
                    <span class="text-gray-400 tabular-nums"
                      >{Math.round(settings.voiceVolume * 100)}%</span
                    >
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    bind:value={settings.voiceVolume}
                    class="accent-amber-400"
                  />
                </label>
                {@const { microphones } = voices}
                <div class="flex flex-col gap-1">
                  <label for="microphone">Your microphone</label>
                  <div class="flex gap-2">
                    <select
                      id="microphone"
                      bind:value={settings.microphone}
                      class="min-w-0 flex-1 cursor-pointer rounded bg-gray-800 px-2 py-1"
                    >
                      <option value="">Your browser's default</option>
                      {#each microphones as { id, label } (id)}
                        <option value={id}>{label}</option>
                      {/each}
                      {#if settings.microphone && !microphones.some(({ id }) => id === settings.microphone)}
                        <option value={settings.microphone}>The one you chose before</option>
                      {/if}
                    </select>
                    <button
                      onclick={() => (voices.isTesting ? voices.stopTest() : voices.startTest())}
                      aria-pressed={voices.isTesting}
                      class="cursor-pointer rounded bg-gray-800 px-3 py-1 hover:bg-gray-700"
                    >
                      {voices.isTesting ? 'Stop' : 'Test'}
                    </button>
                  </div>
                  {#if voices.isTesting}
                    <meter
                      value={voices.level}
                      aria-label="How loud your microphone hears you"
                      class="h-3 w-full"
                    ></meter>
                    <p class="text-xs break-words text-gray-400">
                      {voices.usedMicrophone
                        ? `Say something! Only you see this. Using: ${voices.usedMicrophone}`
                        : 'Waiting for your browser…'}
                    </p>
                  {:else if voices.notice}
                    <p role="status" class="text-xs text-amber-200">{voices.notice}</p>
                  {:else if microphones.length === 0}
                    <p class="text-xs text-gray-400">Test it to see the others you have</p>
                  {/if}
                </div>
              {/if}
              <label class="flex cursor-pointer items-center justify-between gap-3">
                Invert drag direction
                <input
                  type="checkbox"
                  bind:checked={settings.isLookInverted}
                  class="size-4 accent-amber-400"
                />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-3">
                Cinema lights
                <input
                  type="checkbox"
                  bind:checked={settings.hasCinemaLights}
                  class="size-4 accent-amber-400"
                />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-3">
                Floor reflections
                <input
                  type="checkbox"
                  bind:checked={settings.hasReflections}
                  class="size-4 accent-amber-400"
                />
              </label>
              <button
                onclick={() =>
                  (settings = {
                    ...DEFAULT_SETTINGS,
                    accessories: settings.accessories,
                    vehicle: settings.vehicle
                  })}
                class="cursor-pointer self-end text-xs text-gray-400 hover:text-white"
              >
                Reset settings
              </button>
            </div>

            <dl
              class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-gray-400 pointer-coarse:hidden"
            >
              {#each CONTROLS as [keys, action] (keys)}
                <dt class="text-gray-200">{keys}</dt>
                <dd>{action}</dd>
              {/each}
            </dl>
          </div>
        </div>

        <button
          onclick={() => museumDialog.close()}
          class="cursor-pointer rounded bg-gray-800 px-3 py-2 hover:bg-gray-700"
        >
          Leave the house
        </button>
      </div>
    </dialog>
  {/if}
</dialog>

<style>
  .chat-message {
    animation: fade-out 1s forwards;
  }

  @keyframes fade-out {
    to {
      opacity: 0;
    }
  }

  .arrived {
    animation: arrived 2.2s both;
    rotate: -1.6deg;
  }
  @keyframes arrived {
    0%,
    100% {
      opacity: 0;
    }
    15%,
    80% {
      opacity: 1;
    }
  }
  .arriving {
    animation: fade-out 0.5s ease-in forwards;
  }

  .new-year {
    text-shadow:
      0 0 0.1em #ff9f1c,
      0 0 0.4em #ff3d9a;
    animation: pop 0.3s ease-out;
  }

  @keyframes pop {
    from {
      transform: scale(1.6);
      opacity: 0;
    }
  }

  .own-emote {
    animation: float-up 1.5s ease-out forwards;
  }

  @keyframes float-up {
    from {
      transform: scale(0.5);
    }
    20% {
      transform: translateY(-1rem) scale(1);
    }
    to {
      transform: translateY(var(--rise));
      opacity: 0;
    }
  }
</style>
