// The TV of the lounge: what it shows, and where Twitch's player goes when someone watches it

/** The middle of its screen, in the hall. It faces +z */
export const TV = { x: 7.4, y: 2.05, z: -11.88, width: 3.2, height: 1.8 };

// Twitch refuses to play in anything smaller
const MIN_PLAYER = { width: 400, height: 300 };
// Of the page, around the player: Twitch doesn't want anything over it
export const PLAYER_MARGINS = { top: 56, bottom: 188, side: 12 };

// Of the chat to its right, between the buttons at the top and the emotes at the bottom
const CHAT_WIDTH = 340;
const CHAT_BOTTOM = 64;

export type PageRect = { left: number; top: number; width: number; height: number };

/**
 * Where the screen of the TV is on the page of someone who watches it: as big as possible. The
 * camera goes where it's right behind the player. `fits` is whether Twitch would play there. `chat`
 * is Twitch's, null when there's no room for both
 */
export function watchLayout(
  pageWidth: number,
  pageHeight: number,
  wantsChat: boolean
): { player: PageRect; fits: boolean; chat: PageRect | null } {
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
      return { ...beside, chat };
    }
  }
  return { ...playerRect(pageWidth, pageHeight), chat: null };
}

function playerRect(pageWidth: number, pageHeight: number): { player: PageRect; fits: boolean } {
  const { top, bottom, side } = PLAYER_MARGINS;
  const maxHeight = Math.max(pageHeight - top - bottom, 90);
  const width = Math.min(pageWidth - 2 * side, (maxHeight * TV.width) / TV.height);
  const height = (width * TV.height) / TV.width;
  return {
    player: {
      left: (pageWidth - width) / 2,
      top: top + (maxHeight - height) / 2,
      width,
      height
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
