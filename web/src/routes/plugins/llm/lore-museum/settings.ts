/** Kept in this browser */
export type Settings = {
  // Vertical field of view in degrees. Phones held upright get a bit more
  fov: number;
  // Times the normal speed
  lookSpeed: number;
  // The mouse looks around without dragging, see `mouse-look.ts`
  hasFreeLook: boolean;
  // Dragging pulls the view along, instead of turning towards where it goes like in most games
  isLookInverted: boolean;
  // Bits, see `ACCESSORIES`
  /** Of the clips, next to the TV. Instead of the chat of Twitch */
  hasClipQueue: boolean;
  accessories: number;
  // Index in `VEHICLES`
  vehicle: number;
  // On the floor. The museum is drawn twice for them
  hasReflections: boolean;
  // Next to the TV, when there's room
  hasTwitchChat: boolean;
  // Dark around the TV while it's on
  hasCinemaLights: boolean;
  // The player as big as possible, when there's room
  isTheater: boolean;
  // Of the others, from 0 to 1
  voiceVolume: number;
  // Of the jukebox, also from 0 to 1
  musicVolume: number;
  // Of the live streams of members, also from 0 to 1
  streamVolume: number;
  // Of what others and ourselves play in the music room, also from 0 to 1
  instrumentVolume: number;
  hasMusic: boolean;
  // Of the jukebox too, which has no player to see
  hasRadio: boolean;
  // Its player as small as YouTube allows
  isMusicSmall: boolean;
  // The id the browser gives to ours, empty for its default
  microphone: string;
  // Says the scores of the darts out loud
  hasAnnouncer: boolean;
  hasArcadeSounds: boolean;
  // When someone mentions us in the chat
  hasMentionSound: boolean;
  // From a few steps away, while we dance and the like
  seesActs: boolean;
  // What was said, at the bottom left. Without it, only what's new shows up for a moment
  hasChat: boolean;
  // Before each message. Without them, only after some silence
  hasChatTimes: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  fov: 65,
  lookSpeed: 1,
  hasFreeLook: true,
  isLookInverted: false,
  hasClipQueue: false,
  accessories: 0,
  vehicle: 0,
  // Phones have enough to do
  hasReflections: !window.matchMedia('(pointer: coarse)').matches,
  hasTwitchChat: true,
  hasCinemaLights: true,
  isTheater: false,
  voiceVolume: 1,
  musicVolume: 0.3,
  streamVolume: 0.8,
  instrumentVolume: 0.7,
  // Its player has to be visible: it would hide a third of a phone
  isMusicSmall: false,
  hasRadio: true,
  hasMusic: !window.matchMedia('(pointer: coarse)').matches,
  microphone: '',
  hasAnnouncer: true,
  hasArcadeSounds: true,
  hasMentionSound: true,
  seesActs: true,
  hasChat: true,
  hasChatTimes: true
};

const STORAGE_KEY = 'lore_museum_settings';

/** The defaults for whatever is missing: nothing saved, older settings, no access to storage */
export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // They last until the page closes
  }
}
