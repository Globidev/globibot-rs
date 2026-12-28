// The live stream of a member, on the TV of the cinema: it's ours, so unlike the players of Twitch and
// YouTube it's a texture like any other, in the house instead of over it. See `plugins/llm/src/stream.rs`
import * as THREE from 'three';
import { TVS } from './house';

const RETRY_MS = 2500;
/** MediaMTX only answers once we know how we can be reached. Browsers can take long to be sure */
const GATHERING_MS = 1500;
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

/** Until it's over, or until we don't want it anymore */
async function connect(userId: string, video: HTMLVideoElement, signal: AbortSignal) {
  const connection = new RTCPeerConnection();
  const over = new Promise<void>((resolve) => {
    signal.addEventListener('abort', () => resolve());
    connection.addEventListener('connectionstatechange', () => {
      if (['disconnected', 'failed', 'closed'].includes(connection.connectionState)) resolve();
    });
  });
  const stream = new MediaStream();
  try {
    connection.addEventListener('track', ({ track }) => stream.addTrack(track));
    for (const kind of ['video', 'audio']) {
      connection.addTransceiver(kind, { direction: 'recvonly' });
    }
    const gathered = new Promise<void>((resolve) => {
      connection.addEventListener('icecandidate', ({ candidate }) => candidate ?? resolve());
      setTimeout(resolve, GATHERING_MS);
    });
    await connection.setLocalDescription();
    await gathered;
    const response = await fetch(`/plugin-api/llm/stream/whep?user_id=${userId}`, {
      method: 'POST',
      headers: { 'content-type': 'application/sdp' },
      body: connection.localDescription!.sdp,
      signal
    });
    if (!response.ok) throw new Error(`${response.status}`);
    await connection.setRemoteDescription({ type: 'answer', sdp: await response.text() });
    signal.throwIfAborted();
    video.srcObject = stream;
    // Only with sound after a click somewhere in the page, which "Come in" is. Not awaited: it waits
    // for the first picture, which may never come
    video.play().catch(() => {
      if (signal.aborted) return;
      video.muted = true;
      video.play().catch(() => {});
    });
    await over;
  } finally {
    connection.close();
    if (video.srcObject === stream) video.srcObject = null;
  }
}

export function createStream() {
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

  let watched: string | null = null;
  let leaving = new AbortController();

  async function watch(userId: string, signal: AbortSignal) {
    while (!signal.aborted) {
      await connect(userId, video, signal).catch((err) => {
        if (!signal.aborted) console.warn('No stream:', err);
      });
      // Until the plugin says that it's over
      if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }

  function tune(userId: string | null) {
    if (userId === watched) return;
    watched = userId;
    leaving.abort();
    leaving = new AbortController();
    if (userId !== null) watch(userId, leaving.signal);
  }

  return {
    group,
    /**
     * `userId` is who streams, null when nobody does or when we're somewhere else. `distance` is from
     * the TV, and `volume` from 0 to 1. `isHidden` when something else is on the TV
     */
    update(userId: string | null, distance: number, volume: number, isHidden: boolean) {
      tune(userId);
      const hasPicture = video.readyState >= video.HAVE_CURRENT_DATA;
      group.visible = userId !== null && hasPicture && !isHidden;
      if (hasPicture) {
        const { x, y } = fitOnTv(video.videoWidth || 16, video.videoHeight || 9);
        picture.scale.set(x, y, 1);
      }
      video.volume = isHidden ? 0 : volume * loudnessAt(distance);
    },
    dispose() {
      tune(null);
      texture.dispose();
    }
  };
}
