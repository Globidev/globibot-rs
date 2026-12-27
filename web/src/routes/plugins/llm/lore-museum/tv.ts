// The TV of the lounge: what it shows, and where Twitch's player goes when someone watches it

/** The middle of its screen, on the north wall of the house. It faces +z */
export const TV = { x: 0, y: 2.5, z: -14.8, width: 5.12, height: 2.88 };

// Twitch refuses to play in anything smaller
const MIN_PLAYER = { width: 400, height: 300 };
// Of the page, around the player: Twitch doesn't want anything over it
export const PLAYER_MARGINS = { top: 56, side: 12 };
/** Of the buttons of the TV, from the bottom of the page. The audience is between them and the player */
export const CONTROLS_BOTTOM = 100;
/** Under the player: more for the audience on big pages */
export const bottomMargin = (pageHeight: number) => Math.min(Math.max(pageHeight * 0.34, 188), 290);

// Of the chat to its right, between the buttons at the top and the emotes at the bottom
const CHAT_WIDTH = 340;
const CHAT_BOTTOM = 64;

type Seen = { player: PageRect; audience: PageRect; fits: boolean };

// Theater mode: the player from the top left corner, everything else in a column on the right
const COLUMN_WIDTH = 352;
const COLUMN_TOP = 52;
const MIN_THEATER_WIDTH = 640;

export type PageRect = { left: number; top: number; width: number; height: number };

/**
 * Where the screen of the TV is on the page of someone who watches it: as big as possible. The
 * camera goes where it's right behind the player. `fits` is whether Twitch would play there. `chat`
 * is Twitch's, null when there's no room for both. `audience` is for the people who watch with us
 */
export function watchLayout(
  pageWidth: number,
  pageHeight: number,
  { wantsChat, wantsTheater }: { wantsChat: boolean; wantsTheater: boolean }
): Seen & {
  chat: PageRect | null;
  // Where everything that isn't the player is in theater mode, null when it's off or doesn't fit
  column: { left: number; width: number } | null;
} {
  if (wantsTheater) {
    const theater = theaterLayout(pageWidth, pageHeight, wantsChat);
    if (theater) return theater;
  }
  const { top, side } = PLAYER_MARGINS;
  if (wantsChat) {
    const beside = playerRect(pageWidth - CHAT_WIDTH - side, pageHeight);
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
  return { ...playerRect(pageWidth, pageHeight), chat: null, column: null };
}

function theaterLayout(pageWidth: number, pageHeight: number, wantsChat: boolean) {
  const maxWidth = pageWidth - COLUMN_WIDTH;
  const width = Math.min(maxWidth, (pageHeight * TV.width) / TV.height);
  const height = (width * TV.height) / TV.width;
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

function playerRect(pageWidth: number, pageHeight: number): Seen {
  const { top, side } = PLAYER_MARGINS;
  const maxHeight = Math.max(pageHeight - top - bottomMargin(pageHeight), 90);
  const width = Math.min(pageWidth - 2 * side, (maxHeight * TV.width) / TV.height);
  const height = (width * TV.height) / TV.width;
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
    fits: width >= MIN_PLAYER.width && height >= MIN_PLAYER.height
  };
}

/** From a name or the link of a channel, null when it's neither. Same limits in the llm plugin */
export function parseChannel(text: string): string | null {
  const match = /^(?:(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/)?(\w{1,25})\/?(?:[?#].*)?$/i.exec(
    text.trim()
  );
  return match ? match[1].toLowerCase() : null;
}
