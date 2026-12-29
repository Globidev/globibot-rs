// The live stream of a member, on the TV of the cinema: it's ours, so unlike the players of Twitch and
// YouTube it's a texture like any other, in the house instead of over it. See `plugins/llm/src/stream.rs`
import * as THREE from 'three';
import { TVS } from './house';

const RETRY_MS = 2500;
/** MediaMTX only answers once we know how we can be reached. Browsers can take long to be sure */
const GATHERING_MS = 1500;
/** Behind who streams: what got lost on its way to MediaMTX is sent again, and comes this late */
const BUFFER_MS = 500;
/** From the TV, in meters: up to where it's as loud as it gets, and from where it's silent */
const [LOUD, SILENT] = [13, 26];

/** From 0 to 1, by how far we are from the TV */
export const loudnessAt = (distance: number) =>
  Math.min(Math.max((SILENT - distance) / (SILENT - LOUD), 0), 1) ** 1.5;

/** How much of the TV it takes, which is in 16:9: as big as possible */
export function fitOnTv(width: number, height: number) {
  const ratio = width / height / (16 / 9);
  return ratio > 1 ? { x: 1, y: 1 / ratio } : { x: ratio, y: 1 };
}

/** A tiny copy of the picture, to know its colors */
const [SMALL_WIDTH, SMALL_HEIGHT] = [16, 9];
const LOOK_MS = 100;

/** The light of a picture: `level` is from 0 when it's black to 1 when it's white */
export type PictureLight = { color: THREE.Color; level: number };

/** From the bytes of a picture (RGBA) */
export function lightOf(pixels: ArrayLike<number>): PictureLight {
  const color = new THREE.Color(0, 0, 0);
  const pixel = new THREE.Color();
  for (let i = 0; i < pixels.length; i += 4) {
    // Light adds up in linear colors, which three.js turns it into
    pixel.setRGB(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255, THREE.SRGBColorSpace);
    color.add(pixel);
  }
  const { r, g, b } = color.multiplyScalar(4 / pixels.length);
  const brightest = Math.max(r, g, b);
  if (brightest < 0.0005) return { color: color.set(0xffffff), level: 0 };
  // Films are mostly dark: as eyes see it
  return { color: color.multiplyScalar(1 / brightest), level: Math.sqrt(brightest) };
}

/** Browsers send and play music in mono, unless both sides ask for more */
export const inStereo = (sdp: string) => {
  const opus = /a=rtpmap:(\d+) opus\//i.exec(sdp)?.[1];
  return sdp.replace(
    new RegExp(`^a=fmtp:${opus} .*`, 'm'),
    (line) => `${line.trimEnd()};stereo=1;sprop-stereo=1;maxaveragebitrate=160000`
  );
};

/**
 * Why there's no picture: the browser can't play it, the video doesn't get through, or it does and
 * nothing is shown. `login` is for sessions that are over, `server` for all other answers
 */
export type StreamProblem = 'format' | 'blocked' | 'stuck' | 'autoplay' | 'login' | 'server';

/** The answer leaves out the video of who can't play it, like H.264 in some browsers made from Firefox */
export const hasNoVideo = (answer: string) => /^m=video 0 /m.test(answer);

/** Of tries in a row that didn't work, before we say so: these often do the next time */
const FAILED_AFTER = 2;
/** To get through, then for the first picture, which OBS can take a few seconds to send */
const CONNECTED_WITHIN_MS = 12_000;
const PICTURE_WITHIN_MS = 10_000;
const CHECK_MS = 500;

/** The server said no. The message is for people to read */
class RefusedError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Null when they don't stream anymore: we're about to know */
export function problemOf(status: number | null): StreamProblem | null {
  if (status === 404) return null;
  return status === 401 ? 'login' : 'server';
}

// Firefox has "data" without any picture too
const hasPictureOf = (video: HTMLVideoElement) =>
  video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0;

/** Throws what's wrong, for people to read. `signal` gives up. Returns the answer */
async function shakeHands(connection: RTCPeerConnection, url: string, signal?: AbortSignal) {
  const gathered = new Promise<void>((resolve) => {
    connection.addEventListener('icecandidate', ({ candidate }) => candidate ?? resolve());
    setTimeout(resolve, GATHERING_MS);
  });
  const offer = await connection.createOffer();
  await connection.setLocalDescription({ type: 'offer', sdp: inStereo(offer.sdp!) });
  await gathered;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/sdp' },
    body: connection.localDescription!.sdp,
    signal
  });
  if (!response.ok) {
    const { status } = response;
    throw new RefusedError(status, (await response.text()) || `Error ${status}`);
  }
  const answer = inStereo(await response.text());
  await connection.setRemoteDescription({ type: 'answer', sdp: answer });
  return answer;
}

/** Until it's over, or until we don't want it anymore. `onproblem` with null once there's a picture */
async function connect(
  userId: string,
  video: HTMLVideoElement,
  signal: AbortSignal,
  isMuted: () => boolean,
  onproblem: (problem: StreamProblem | null) => void
) {
  // Some turn it off for privacy
  if (!('RTCPeerConnection' in window)) return onproblem('blocked');
  const connection = new RTCPeerConnection();
  let giveUp = () => {};
  const over = new Promise<void>((resolve) => {
    giveUp = resolve;
    signal.addEventListener('abort', () => resolve());
    connection.addEventListener('connectionstatechange', () => {
      if (['disconnected', 'failed', 'closed'].includes(connection.connectionState)) resolve();
    });
  });
  const stream = new MediaStream();
  let hasHadPicture = false;
  let isAutoplayBlocked = false;
  let interval: ReturnType<typeof setInterval> | undefined;
  try {
    connection.addEventListener('track', ({ track }) => stream.addTrack(track));
    for (const kind of ['video', 'audio']) {
      const { receiver } = connection.addTransceiver(kind, { direction: 'recvonly' });
      receiver.jitterBufferTarget = BUFFER_MS;
    }
    const url = `/plugin-api/llm/stream/whep?user_id=${userId}`;
    const answer = await shakeHands(connection, url, signal);
    signal.throwIfAborted();
    video.srcObject = stream;
    video.muted = isMuted();
    // Only with sound after a click somewhere in the page, which "Come in" is. Not awaited: it waits
    // for the first picture, which may never come
    video.play().catch(() => {
      if (signal.aborted) return;
      video.muted = true;
      video.play().catch((err) => (isAutoplayBlocked = err?.name === 'NotAllowedError'));
    });
    const startedAt = performance.now();
    let connectedAt: number | null = null;
    interval = setInterval(() => {
      const now = performance.now();
      if (hasPictureOf(video)) {
        hasHadPicture = true;
        clearInterval(interval);
        onproblem(null);
      } else if (connection.connectionState !== 'connected') {
        // Some browsers never say that it failed
        if (now - startedAt > CONNECTED_WITHIN_MS) giveUp();
      } else {
        connectedAt ??= now;
        if (hasNoVideo(answer)) onproblem('format');
        else if (isAutoplayBlocked) onproblem('autoplay');
        else if (now - connectedAt > PICTURE_WITHIN_MS) onproblem('stuck');
      }
    }, CHECK_MS);
    await over;
    if (!hasHadPicture && !signal.aborted) onproblem(hasNoVideo(answer) ? 'format' : 'blocked');
  } finally {
    clearInterval(interval);
    connection.close();
    if (video.srcObject === stream) video.srcObject = null;
  }
}

const MAX_BITRATE = 6_000_000;

export const canShareScreen = () => 'getDisplayMedia' in (navigator.mediaDevices ?? {});

export type SharedScreen = { stream: MediaStream; stop: () => void };

/**
 * Sends our screen to the TV of the cinema, until `stop`, the button of the browser, or a problem:
 * `onend` is called for all of them. Null when we changed our mind in the dialog of the browser.
 * Throws what's wrong, for people to read
 */
export async function shareScreen(onend: () => void): Promise<SharedScreen | null> {
  // The newer ones aren't in the types yet, and browsers leave out what they don't know
  const options = {
    video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: 30 } },
    // As it is: it isn't a voice. Without the house itself, which would echo
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      restrictOwnAudio: true
    },
    selfBrowserSurface: 'exclude',
    surfaceSwitching: 'include',
    systemAudio: 'include',
    windowAudio: 'window'
  };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(options);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotAllowedError') return null;
    throw err;
  }
  const connection = new RTCPeerConnection();
  let isOver = false;
  const stop = () => {
    if (isOver) return;
    isOver = true;
    connection.close();
    for (const track of stream.getTracks()) track.stop();
    onend();
  };
  try {
    const [picture] = stream.getVideoTracks();
    // The button of the browser
    picture.addEventListener('ended', stop);
    await firstPicture(picture);
    if (isOver) return null;
    // Rather smooth than sharp when there isn't room for both
    picture.contentHint = 'motion';
    // As the browser prefers, VP8 in Chrome: H.264 took it 4 s to start next to the house, too late
    // for MediaMTX (see `firstPicture`)
    connection.addTransceiver(picture, {
      direction: 'sendonly',
      sendEncodings: [{ maxBitrate: MAX_BITRATE }]
    });
    for (const track of stream.getAudioTracks()) {
      connection.addTransceiver(track, { direction: 'sendonly' });
    }
    await shakeHands(connection, '/plugin-api/llm/stream/share');
    // Not when it's only "disconnected": it often comes back
    connection.addEventListener('connectionstatechange', () => {
      if (connection.connectionState === 'failed') stop();
    });
  } catch (err) {
    stop();
    throw err;
  }
  return isOver ? null : { stream, stop };
}

/**
 * MediaMTX only keeps what comes in the first seconds: without a picture by then, there's never one.
 * None comes when the computer doesn't let the browser see the screen
 */
async function firstPicture(picture: MediaStreamTrack) {
  const video = document.createElement('video');
  video.muted = true;
  video.srcObject = new MediaStream([picture]);
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener('loadeddata', () => resolve());
      picture.addEventListener('ended', () => resolve());
      video.play().catch(() => {});
      const problem = 'No picture: is your browser allowed to record the screen?';
      setTimeout(() => reject(new Error(problem)), 10_000);
    });
  } finally {
    video.srcObject = null;
  }
}

/** Each pixel is the average of 64 of its part of the video, as light adds up */
const SHRINK_SHADER = {
  vertexShader: /* glsl */ `
    varying vec2 at;
    void main() {
      at = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D video;
    varying vec2 at;
    void main() {
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 64; i++) {
        vec2 offset = (vec2(i % 8, i / 8) + 0.5) / 8.0 - 0.5;
        vec2 size = vec2(${SMALL_WIDTH}.0, ${SMALL_HEIGHT}.0);
        // three.js doesn't decode the colors of videos by itself
        sum += pow(texture2D(video, at + offset / size).rgb, vec3(2.2));
      }
      gl_FragColor = vec4(sum / 64.0, 1.0);
    }`
};

/** `isLive` says if someone still streams, also while the page is hidden and nothing is drawn */
export function createStream(renderer: THREE.WebGLRenderer, isLive: (userId: string) => boolean) {
  const video = document.createElement('video');
  video.playsInline = true;
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  const { place } = TVS[0];
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(place.width, place.height),
    // "Transparent" to be drawn after what dims the cinema, see `cinema.ts`
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  // Around pictures that aren't in 16:9
  const black = new THREE.Mesh(
    picture.geometry,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true })
  );
  picture.position.z = 0.004;
  black.renderOrder = -0.5;
  // Clicks go through to the TV
  picture.raycast = black.raycast = () => {};
  const group = new THREE.Group();
  group.position.set(place.x, place.y, place.z + 0.006);
  group.add(black, picture);
  group.visible = false;

  const small = new THREE.WebGLRenderTarget(SMALL_WIDTH, SMALL_HEIGHT, {
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: false
  });
  const shrink = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ ...SHRINK_SHADER, uniforms: { video: { value: texture } } })
  );
  shrink.frustumCulled = false;
  const shrinkCamera = new THREE.Camera();
  const pixels = new Uint8Array(SMALL_WIDTH * SMALL_HEIGHT * 4);
  let light: PictureLight = { color: new THREE.Color(), level: 0 };
  let lookedAt = 0;
  async function look() {
    if (performance.now() - lookedAt < LOOK_MS) return;
    // Not before this one is done
    lookedAt = Infinity;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(small);
    renderer.render(shrink, shrinkCamera);
    renderer.setRenderTarget(before);
    // Without waiting for the graphics card, which takes longer than a frame has
    await renderer
      .readRenderTargetPixelsAsync(small, 0, 0, SMALL_WIDTH, SMALL_HEIGHT, pixels)
      .then(() => (light = lightOf(pixels)))
      .catch((err) => console.warn('No light from the stream:', err));
    lookedAt = performance.now();
  }

  let watched: string | MediaStream | null = null;
  let loudness = 0;
  let leaving = new AbortController();
  let problem: StreamProblem | null = null;
  let isOnPhone = false;
  const isMuted = () => isOnPhone;

  async function watch(userId: string, signal: AbortSignal) {
    let failures = 0;
    const say = (newProblem: StreamProblem | null) => {
      const isFailure = newProblem === 'blocked' || newProblem === 'server';
      failures = isFailure ? failures + 1 : 0;
      if (!isFailure || failures >= FAILED_AFTER) problem = newProblem;
    };
    while (!signal.aborted) {
      // Hidden pages stay here between two streams, and hear the next one
      if (isLive(userId)) {
        await connect(userId, video, signal, isMuted, say).catch((err) => {
          if (signal.aborted) return;
          console.warn('No stream:', err);
          // The browser doesn't want the answer
          if (err instanceof DOMException) say('stuck');
          else say(problemOf(err instanceof RefusedError ? err.status : null));
        });
      }
      if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }

  function tune(source: string | MediaStream | null) {
    if (source === watched) return;
    watched = source;
    leaving.abort();
    leaving = new AbortController();
    problem = null;
    video.srcObject = null;
    if (typeof source === 'string') watch(source, leaving.signal);
    if (source instanceof MediaStream) {
      // We hear it already
      video.muted = true;
      video.srcObject = source;
      video.play().catch(() => {});
    }
  }

  return {
    group,
    /** The picture, blurred by its few pixels */
    smallPicture: small.texture,
    /** Null when all is well, or when we don't know yet */
    problem: () => problem,
    /** What's on, for our phone. Another one each time it connects again */
    source: () => video.srcObject,
    /** Someone else's, close enough */
    isHeard: () => typeof watched === 'string' && loudness > 0,
    /** What the picture gives now, null without any */
    light: () => (group.visible ? light : null),
    /**
     * `source` is the user id of who streams, or our own screen. Null when nobody streams or when we're
     * somewhere else. `distance` is from the TV, and `volume` from 0 to 1. `isHidden` when something else is on the
     * TV, or when it's too far to see. `isHeardOnPhone`: only our phone makes the sound then
     */
    update(
      source: string | MediaStream | null,
      distance: number,
      volume: number,
      isHidden: boolean,
      isHeardOnPhone: boolean
    ) {
      tune(source);
      if (isHeardOnPhone !== isOnPhone) {
        isOnPhone = isHeardOnPhone;
        // Not with the volume, which iPhones don't let pages change. Our own screen is always muted
        if (typeof source === 'string') video.muted = isOnPhone;
      }
      const hasPicture = hasPictureOf(video);
      group.visible = source !== null && hasPicture && !isHidden;
      if (hasPicture) {
        const { x, y } = fitOnTv(video.videoWidth, video.videoHeight);
        picture.scale.set(x, y, 1);
        if (group.visible) look();
      }
      loudness = isHidden ? 0 : loudnessAt(distance);
      video.volume = volume * loudness;
    },
    dispose() {
      tune(null);
      texture.dispose();
      small.dispose();
      shrink.geometry.dispose();
      shrink.material.dispose();
    }
  };
}
