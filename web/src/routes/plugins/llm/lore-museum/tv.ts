// The TVs of the house, see `TVS`: what they show, and where Twitch's player goes when someone watches one
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';
import { isWorn, PHONE } from './accessories';
import type { Channel } from './cable';

const ASPECT = 16 / 9;

// Twitch refuses to play in anything smaller
const MIN_PLAYER = { width: 400, height: 300 };
// Same for YouTube
const MIN_YOUTUBE = { width: 200, height: 200 };
// Of the page, around the player: Twitch doesn't want anything over it
export const PLAYER_MARGINS = { top: 56, side: 12 };
/** Of the buttons of the TV, from the bottom of the page. The audience is between them and the player */
export const CONTROLS_BOTTOM = 100;
/** Under the player: more for the audience on big pages */
export const bottomMargin = (pageHeight: number) => Math.min(Math.max(pageHeight * 0.34, 188), 290);

// Of the chat to its right, between the buttons at the top and the emotes at the bottom
const CHAT_WIDTH = 340;
const CHAT_BOTTOM = 64;

/** What's on: a channel of Twitch, a clip, cable, or the live stream of a member ('house') */
export type OnTv = {
  name: string;
  /** Who picked it */
  member: DiscordMember;
  site: 'youtube' | 'twitch' | 'house' | 'cable';
  isClip: boolean;
  /** What's on that channel, once we know it */
  cable?: Channel;
  /** Nobody picked it: anything else goes first */
  isDefault?: boolean;
};

export const watchOptions = (
  settings: {
    hasTwitchChat: boolean;
    hasClipQueue: boolean;
    isTheater: boolean;
    accessories: number;
  },
  screen: { clips: unknown; onTv: OnTv | null } | undefined
): WatchOptions => {
  const onTv = screen?.onTv ?? null;
  return {
    wantsChat:
      // Our phone is there instead
      isWorn(settings.accessories, PHONE) ||
      (settings.hasClipQueue && screen?.clips != null) ||
      (settings.hasTwitchChat && onTv?.site === 'twitch' && !onTv.isClip),
    wantsHouseChat: onTv !== null && (onTv.site !== 'twitch' || onTv.isClip),
    wantsTheater: settings.isTheater && onTv !== null,
    // Cable could be smaller, but not much
    isOnYoutube: onTv?.site === 'youtube' || onTv?.site === 'cable'
  };
};

type WatchOptions = {
  wantsChat: boolean;
  wantsTheater: boolean;
  // Nothing of Twitch has a chat then: in theater mode, the one of the house is there
  wantsHouseChat?: boolean;
  isOnYoutube?: boolean;
};

type Seen = { player: PageRect; audience: PageRect; fits: boolean };

// Theater mode: the player from the top left corner, everything else in a column on the right
const COLUMN_WIDTH = 352;
const COLUMN_TOP = 52;
const MIN_THEATER_WIDTH = 640;

export type PageRect = { left: number; top: number; width: number; height: number };

/**
 * Where the screen of the TV is on the page of someone who watches it: as big as possible. The
 * camera goes where it's right behind the player. `fits` is whether Twitch would play there. `chat`
 * is Twitch's, the queue of clips or the one of the house, null when there's no room for both. `audience` is for the people who watch with us
 */
export function watchLayout(
  pageWidth: number,
  pageHeight: number,
  { wantsChat, wantsTheater, wantsHouseChat = false, isOnYoutube = false }: WatchOptions
): Seen & {
  chat: PageRect | null;
  // Where everything that isn't the player is in theater mode, null when it's off or doesn't fit
  column: { left: number; width: number } | null;
} {
  if (wantsTheater) {
    const theater = theaterLayout(pageWidth, pageHeight, wantsChat || wantsHouseChat);
    if (theater) return theater;
  }
  const { top, side } = PLAYER_MARGINS;
  if (wantsChat) {
    const beside = playerRect(pageWidth - CHAT_WIDTH - side, pageHeight, isOnYoutube);
    if (beside.fits) {
      const chat = {
        left: pageWidth - CHAT_WIDTH - side,
        top,
        width: CHAT_WIDTH,
        height: pageHeight - top - CHAT_BOTTOM
      };
      return { ...beside, chat, column: null };
    }
  }
  return { ...playerRect(pageWidth, pageHeight, isOnYoutube), chat: null, column: null };
}

function theaterLayout(pageWidth: number, pageHeight: number, wantsChat: boolean) {
  const maxWidth = pageWidth - COLUMN_WIDTH;
  const width = Math.min(maxWidth, pageHeight * ASPECT);
  const height = width / ASPECT;
  if (width < MIN_THEATER_WIDTH) return null;
  // No wider than needed: on wide pages the column gets the rest
  const column = { left: width, width: pageWidth - width };
  const audienceBottom = pageHeight - CONTROLS_BOTTOM - 4;
  const audienceTop = wantsChat
    ? audienceBottom - Math.min(Math.max(pageHeight * 0.24, 130), 260)
    : COLUMN_TOP;
  return {
    player: { left: 0, top: (pageHeight - height) / 2, width, height },
    audience: {
      left: column.left + 8,
      top: audienceTop,
      width: column.width - 16,
      height: audienceBottom - audienceTop
    },
    fits: true,
    chat: wantsChat ? { ...column, top: COLUMN_TOP, height: audienceTop - COLUMN_TOP - 4 } : null,
    column
  };
}

function playerRect(pageWidth: number, pageHeight: number, isOnYoutube: boolean): Seen {
  const min = isOnYoutube ? MIN_YOUTUBE : MIN_PLAYER;
  const { top, side } = PLAYER_MARGINS;
  const maxHeight = Math.max(pageHeight - top - bottomMargin(pageHeight), 90);
  const width = Math.min(pageWidth - 2 * side, maxHeight * ASPECT);
  const height = width / ASPECT;
  const playerTop = top + (maxHeight - height) / 2;
  const audienceTop = playerTop + height + 4;
  return {
    player: { left: (pageWidth - width) / 2, top: playerTop, width, height },
    audience: {
      left: side,
      top: audienceTop,
      width: pageWidth - 2 * side,
      height: pageHeight - CONTROLS_BOTTOM - 4 - audienceTop
    },
    fits: width >= min.width && height >= min.height
  };
}

// Of our phone on its side: how wide it is, and what's around the picture. Under it are a row of
// controls (h-9) and the bar (h-6), around it all its casing
const PHONE_WIDTH = 500;
const PHONE_BORDERS = 20;
const PHONE_AROUND = 36 + 24 + PHONE_BORDERS;
const PHONE_TOP = 80;
/** From there on it's next to what's at the bottom of the page instead of above it */
const PHONE_BESIDE = 1750;

/**
 * The picture of what's on the TV on our phone, null when there's no room for its player: the phone
 * stays upright then. `bottomHeight` is of what's at the bottom of the page, which it covers on small ones
 */
export function phonePlayer(
  pageWidth: number,
  pageHeight: number,
  bottomHeight: number,
  site: OnTv['site']
): { width: number; height: number } | null {
  const isSmall = pageWidth < 640;
  const bottom = isSmall ? 0 : pageWidth >= PHONE_BESIDE ? 12 : bottomHeight + 20;
  const maxHeight = pageHeight - PHONE_TOP - bottom - PHONE_AROUND;
  const maxWidth = Math.min(pageWidth - (isSmall ? 0 : 24), PHONE_WIDTH) - PHONE_BORDERS;
  // Ours can be as small as we want, but not too small to see anything
  const ours = { width: 160, height: 90 };
  const min = { twitch: MIN_PLAYER, youtube: MIN_YOUTUBE, house: ours, cable: ours }[site];
  const width = Math.min(maxWidth, Math.max(maxHeight * ASPECT, min.width));
  const height = Math.max(width / ASPECT, min.height);
  return width >= min.width && height <= maxHeight ? { width, height } : null;
}

// Less isn't worth it
const MIN_PHONE_HEIGHT = 200;

/** Where our phone goes while we watch: instead of the chat, or under the player when there's no
 * room beside it. Null when there's none at all: nothing can be over the player */
export function phoneBeside(pageWidth: number, pageHeight: number, options: WatchOptions) {
  const { chat, player } = watchLayout(pageWidth, pageHeight, { ...options, wantsChat: true });
  const top = player.top + player.height + 4;
  const { side } = PLAYER_MARGINS;
  const room = chat ?? { left: side, top, width: pageWidth - 2 * side, height: pageHeight - top };
  if (room.height < MIN_PHONE_HEIGHT) return null;
  const width = Math.min(room.width, chat ? 270 : 360);
  const height = Math.min(room.height, 540);
  return {
    left: room.left + (room.width - width) / 2,
    top: room.top + room.height - height,
    width,
    height
  };
}

/** From a name or the link of a channel, null when it's neither. Same limits in the llm plugin */
export function parseChannel(text: string): string | null {
  const match = /^(?:(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/)?(\w{1,25})\/?(?:[?#].*)?$/i.exec(
    text.trim()
  );
  return match ? match[1].toLowerCase() : null;
}
