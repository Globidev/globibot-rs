// Twitch's player tells the page what it does, and takes commands: these are the messages of its
// own script (player.twitch.tv/js/embed/v1.js), which would do more on our page than we need

const ORIGIN = 'https://player.twitch.tv';
// Not while it's still pausing
const RETRY_MS = 500;
const PLAY = 3;

/**
 * Some browsers pause the player when we switch to another tab. Plays it again, but only once until
 * we come back: it could have been us, with the keys of the keyboard. For the iframe of the player
 */
export function keepPlaying(iframe: HTMLIFrameElement) {
  let hasPausedWhileHidden = false;
  let retryTimeout: ReturnType<typeof setTimeout>;

  const play = () =>
    iframe.contentWindow?.postMessage(
      { eventName: PLAY, params: null, namespace: 'twitch-embed-player-proxy' },
      ORIGIN
    );

  function onmessage({ source, origin, data }: MessageEvent) {
    if (source !== iframe.contentWindow || origin !== ORIGIN) return;
    if (data?.namespace !== 'twitch-embed') return;
    if (data.eventName === 'playing') hasPausedWhileHidden = false;
    // In view, someone wanted it
    if (data.eventName !== 'pause' || !document.hidden) return;
    if (!hasPausedWhileHidden) retryTimeout = setTimeout(play, RETRY_MS);
    hasPausedWhileHidden = true;
  }

  function onvisibilitychange() {
    if (document.hidden || !hasPausedWhileHidden) return;
    hasPausedWhileHidden = false;
    play();
  }

  window.addEventListener('message', onmessage);
  document.addEventListener('visibilitychange', onvisibilitychange);
  return () => {
    clearTimeout(retryTimeout);
    window.removeEventListener('message', onmessage);
    document.removeEventListener('visibilitychange', onvisibilitychange);
  };
}
