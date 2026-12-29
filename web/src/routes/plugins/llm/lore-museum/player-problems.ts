// The players of Twitch and YouTube tell the page what they do. When one says nothing at all, the
// browser didn't let it load, which it often doesn't show either

const SILENT_AFTER_MS = 15_000;

export type Player = 'twitch' | 'youtube';
const ORIGINS: Record<Player, string> = {
  twitch: 'https://player.twitch.tv',
  youtube: 'https://www.youtube-nocookie.com'
};
const NAMES: Record<Player, string> = { twitch: 'Twitch', youtube: 'YouTube' };

/** What a message of the player says is wrong. Undefined when it says nothing about it */
export function problemIn(player: Player, data: unknown): string | null | undefined {
  if (player === 'youtube') {
    const { event, info } = JSON.parse(String(data));
    if (event === 'onError') return `YouTube can't play this video (error ${info})`;
    return info?.playerState === 1 ? null : undefined;
  }
  const { namespace, eventName, params } = (data ?? {}) as {
    namespace?: string;
    eventName?: string;
    params?: unknown;
  };
  if (namespace !== 'twitch-embed') return undefined;
  if (eventName === 'error') {
    // Like 4000 for a format the browser doesn't have. How it's sent isn't documented
    const code = /\d{4}/.exec(JSON.stringify(params ?? ''))?.[0];
    return `Twitch can't play it in this browser${code ? ` (error ${code})` : ''}`;
  }
  if (eventName === 'playbackBlocked') return "Your browser didn't let it start: click on play";
  return eventName === 'playing' ? null : undefined;
}

/** For the iframe of the player. `onproblem` with null once all is well */
export function watchPlayer(player: Player, onproblem: (problem: string | null) => void) {
  return (iframe: HTMLIFrameElement) => {
    let isSilent = true;
    const timeout = setTimeout(
      () =>
        onproblem(
          `${NAMES[player]}'s player doesn't load. An ad blocker or a privacy setting may block it`
        ),
      SILENT_AFTER_MS
    );
    function onmessage({ source, origin, data }: MessageEvent) {
      if (source !== iframe.contentWindow || origin !== ORIGINS[player]) return;
      const problem = problemIn(player, data);
      if (problem !== undefined) onproblem(problem);
      else if (isSilent) onproblem(null);
      isSilent = false;
      clearTimeout(timeout);
    }
    window.addEventListener('message', onmessage);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', onmessage);
      onproblem(null);
    };
  };
}
