// Group photos: a camera on a tripod, whose timer is kept by the plugin (`photos.rs`) for everyone
// to see. The page of whoever started it draws the picture (`takePhoto` in `scene.ts`), and the
// plugin posts it on Discord
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { TRIPODS, type HouseZone, type Tripod } from './house';
import { cylinder, glow } from './living-room';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

/** `at` is by the clock of the page, in milliseconds */
export type PhotoTimer = { by: number; member: DiscordMember; tripod: number; at: number };

export const PHOTO_SIZE = { width: 1920, height: 1080 };
/** Where the lens is, and how it looks */
export const LENS = { height: 1.55, pitch: 0.04, fov: 50 };
const REACH = 1.9;
/** Between the marks on the floor. `distance` is from the camera to their middle */
const GROUP = { distance: 5.2, width: 5, depth: 2.4 };
/** Of who's still in the picture, further than the marks */
export const PHOTO_DISTANCE = 14;
const FLASH_MS = 220;
const FACE = 0.24;

export function closestTripod({ x, z }: { x: number; z: number }): number | null {
  const tripod = TRIPODS.findIndex((spot) => Math.hypot(x - spot.x, z - spot.z) < REACH);
  return tripod === -1 ? null : tripod;
}

/** `across` and `away` are from the middle of the marks, as the camera sees it */
function inFrontOf({ x, z, yaw }: Tripod, across: number, away: number) {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  const distance = GROUP.distance + away;
  return { x: x + across * cos - distance * sin, z: z - across * sin - distance * cos };
}

// Between the marks: five in front and four behind, so that nobody hides anyone
const PLACES = [
  ...[-2, -1, 0, 1, 2].map((across) => ({ across, away: -0.6 })),
  ...[-1.5, -0.5, 0.5, 1.5].map((across) => ({ across: across * 1.2, away: 0.7 }))
];
export const placesInPhoto = (tripod: number): HouseZone[] =>
  PLACES.map(({ across, away }) => {
    const spot = TRIPODS[tripod];
    return { name: spot.name, ...inFrontOf(spot, across, away), yaw: spot.yaw + Math.PI };
  });

/** Any that's free: several people can choose at the same moment. Then any at all */
export function freePlaceInPhoto(tripod: number, others: { x: number; z: number }[]): HouseZone {
  const places = placesInPhoto(tripod);
  const free = places.filter((place) =>
    others.every(({ x, z }) => Math.hypot(x - place.x, z - place.z) > 0.6)
  );
  const choices = free.length > 0 ? free : places;
  return choices[Math.floor(Math.random() * choices.length)];
}

/** What's written at the bottom of the picture */
export function signPhoto(context: CanvasRenderingContext2D, date: Date) {
  const { width, height } = PHOTO_SIZE;
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  context.font = '600 26px Georgia, serif';
  context.textAlign = 'right';
  context.shadowColor = 'rgba(0, 0, 0, 0.8)';
  context.shadowBlur = 8;
  context.fillStyle = '#fef3c7';
  context.fillText(`The Movie Night Gaming House · ${day}`, width - 28, height - 26);
}

/** Null when it went well, else what to tell them */
export async function sendPhoto(picture: Blob, people: number[]): Promise<string | null> {
  try {
    const response = await fetch(`/plugin-api/llm/museum/photo?people=${people.join(',')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: picture
    });
    return response.ok ? null : await response.text();
  } catch {
    return "It couldn't be sent";
  }
}

export function createTripods() {
  const group = new THREE.Group();
  const cameras = TRIPODS.map((spot, index) => {
    const legs = [0, 1, 2].map((i) => {
      const angle = (i / 3) * 2 * Math.PI;
      const leg = cylinder(0.014, 0.018, 1.42, [0, 0, 0], 0x27272a);
      // Spread from the top
      const pivot = new THREE.Group();
      leg.position.y = -0.7;
      pivot.add(leg);
      pivot.position.y = 1.38;
      pivot.rotation.set(Math.cos(angle) * 0.22, 0, Math.sin(angle) * 0.22);
      return pivot;
    });
    const barrel = cylinder(0.055, 0.065, 0.14, [0, LENS.height, -0.14], 0x18181b);
    barrel.rotation.x = Math.PI / 2;
    const parts = new THREE.Group();
    parts.add(
      ...legs,
      box([0.06, 0.1, 0.06], [0, 1.41, 0], 0x3f3f46),
      box([0.26, 0.17, 0.15], [0, LENS.height, 0], 0x27272a),
      box([0.262, 0.05, 0.152], [0, LENS.height + 0.035, 0], 0xb8862f),
      barrel,
      // Holds the clock
      box([0.03, 0.12, 0.03], [0, LENS.height + 0.14, 0], 0x3f3f46),
      box([FACE + 0.04, FACE + 0.04, 0.04], [0, LENS.height + 0.32, 0], 0x18181b)
    );
    const camera = mergeBoxes([parts]);
    const glass = glow(new THREE.CircleGeometry(0.042, 20), { color: 0x1e3a5f });
    glass.position.set(0, LENS.height, -0.212);
    glass.rotation.y = Math.PI;

    const { canvas, context } = newCanvas(128, 128);
    const texture = canvasTexture(canvas);
    const face = glow(new THREE.PlaneGeometry(FACE, FACE), { map: texture });
    face.position.set(0, LENS.height + 0.32, -0.022);
    face.rotation.y = Math.PI;
    let shown = '';
    const show = (text: string) => {
      if (text === shown) return;
      shown = text;
      context.fillStyle = '#0a0a0c';
      context.fillRect(0, 0, 128, 128);
      context.fillStyle = '#fbbf24';
      context.font = '700 84px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(text, 64, 70);
      texture.needsUpdate = true;
    };
    show('📷');

    const flash = glow(new THREE.CircleGeometry(0.7, 32), {
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    flash.position.set(0, LENS.height + 0.1, -0.24);
    flash.rotation.y = Math.PI;
    flash.visible = false;

    const solid = new THREE.Group();
    solid.add(camera, glass, face, flash);
    solid.position.set(spot.x, 0, spot.z);
    solid.rotation.y = spot.yaw;
    setTarget(solid, { type: 'tripod', tripod: index });

    // The corners between which people stand, in white tape
    const marks = [-1, 1].flatMap((side) =>
      [-1, 1].flatMap((end) => {
        const [x, z] = [(side * GROUP.width) / 2, -GROUP.distance + (end * GROUP.depth) / 2];
        return [
          box([0.4, 0.004, 0.06], [x - side * 0.2, 0.008, z], 0xe7e5e4),
          box([0.06, 0.004, 0.4], [x, 0.008, z - end * 0.2], 0xe7e5e4)
        ];
      })
    );
    const tape = mergeBoxes(marks);
    tape.position.copy(solid.position);
    tape.rotation.copy(solid.rotation);
    tape.raycast = () => {};
    group.add(solid, tape);
    return { show, flash };
  });

  return {
    group,
    /** `now` is by the clock of the page, like the timer */
    update(now: number, timer: PhotoTimer | null, hasFlash: boolean) {
      cameras.forEach(({ show, flash }, i) => {
        const left = timer?.tripod === i ? timer.at - now : null;
        show(left === null || left < -1500 ? '📷' : left > 0 ? `${Math.ceil(left / 1000)}` : '😁');
        flash.visible = hasFlash && left !== null && left <= 0 && left > -FLASH_MS;
      });
    }
  };
}
