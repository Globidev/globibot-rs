import * as THREE from 'three';
import { canvasTexture, newCanvas } from './furniture';
import type { TvPlace } from './house';
import type { PictureLight } from './stream';

const FADE_SECONDS = 1.5;
// Of what's behind the audience
const DARKNESS = 0.82;
const THEATER_DARKNESS = 0.97;
// How much is left of the light on the audience
const AMBIENT = 0.22;
const GLOW = 2.4;
// Of a live stream, for who isn't on the couches: the lamp of the cinema is in front of the TV
const ROOM_GLOW = 0.7;
const TV_LAMP = 70;
/** Up to where it's as dark as it gets, and from where nothing changes. Also for the lamps */
const [CLOSE, FAR] = [11, 22];
/** How fast the light follows the picture, by second: too fast is tiring */
const FOLLOW_SPEED = 7;

/** From 1 in front of the TV to 0 in the rest of the house */
export const closenessTo = (tv: { x: number; z: number }, x: number, z: number) =>
  1 - THREE.MathUtils.smoothstep(Math.hypot(x - tv.x, z - tv.z), CLOSE, FAR);

/**
 * Turns the lights down around a TV. Its glow only looks like it follows what's on, pages can't see
 * what Twitch's player shows, except for live streams of members: `smallPicture` is a tiny copy
 */
export function createCinemaLights(
  sky: THREE.HemisphereLight,
  sun: THREE.DirectionalLight,
  lamps: THREE.PointLight[],
  smallPicture: THREE.Texture
) {
  const usualFrom = sun.position.clone();
  // From the TV, a bit above everyone's head
  const FROM_TV = new THREE.Vector3(0, 0.6, -1);

  const group = new THREE.Group();
  group.visible = false;
  // Right in front of the wall: also for signs, that no light changes
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 20),
    new THREE.MeshBasicMaterial({ color: 0x05030a, transparent: true, depthWrite: false })
  );
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  // Around live streams, each side with its own colors
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.5),
    new THREE.MeshBasicMaterial({
      map: smallPicture,
      alphaMap: haloTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  for (const mesh of [shade, glow, halo]) {
    mesh.raycast = () => {};
    mesh.renderOrder = mesh === shade ? -2 : -1;
    group.add(mesh);
  }

  const color = new THREE.Color();
  let darkness = 0;
  let time = 0;
  const pictureColor = new THREE.Color();
  let pictureLevel = 0;
  // 1 on the couches
  let seatedShare = 0;
  const TV_LAMP_PLACE = new THREE.Vector3();
  // Kept while the lights come back, also when the stream is over
  let place: TvPlace | null = null;
  let isLive = false;

  return {
    group,
    /**
     * After the lights were set for where we are: they're only dimmed here. `tv` is the one that's
     * watched. `eye` is where from, on its couches, null for who's elsewhere in the room, `closeness`
     * away. `picture` is the light of a live stream, null for what pages can't see
     */
    update(
      seconds: number,
      {
        isDark,
        isTheater,
        tv,
        eye,
        closeness,
        picture,
        isStill
      }: {
        isDark: boolean;
        isTheater: boolean;
        tv: TvPlace;
        eye: THREE.Vector3 | null;
        closeness: number;
        picture: PictureLight | null;
        isStill: boolean;
      }
    ) {
      const before = darkness;
      const change = isStill ? 1 : seconds / FADE_SECONDS;
      const seated = eye ? 1 : 0;
      seatedShare += THREE.MathUtils.clamp(seated - seatedShare, -change, change);
      darkness = THREE.MathUtils.clamp(darkness + (isDark ? change : -change), 0, 1);
      if (darkness === 0 && before === 0) return;
      if (!isStill) time += seconds;

      if (isDark || !place) {
        place = tv;
        isLive = picture !== null;
      }
      group.position.set(place.x, place.y, place.z);
      group.rotation.y = place.rotationY;
      const share =
        THREE.MathUtils.smoothstep(darkness, 0, 1) *
        THREE.MathUtils.lerp(closeness, 1, seatedShare);
      let level: number;
      if (isLive) {
        const follow = 1 - Math.exp(-seconds * FOLLOW_SPEED);
        if (picture) pictureColor.lerp(picture.color, follow);
        pictureLevel += ((picture?.level ?? 0) - pictureLevel) * follow;
        color.copy(pictureColor);
        level = pictureLevel;
      } else {
        // Slow waves that never quite repeat, like scenes that change
        level =
          0.8 + 0.2 * Math.sin(time * 0.9) * Math.sin(time * 2.3 + 1) + 0.06 * Math.sin(time * 5.1);
        color.setHSL(0.68 + 0.09 * Math.sin(time * 0.31), 0.65, 0.66);
      }

      group.visible = share > 0;
      shade.material.opacity = (isTheater ? THEATER_DARKNESS : DARKNESS) * share;
      shade.position.set(eye?.x ?? 0, eye?.y ?? 0, 0.12);
      glow.visible = !isLive;
      glow.material.opacity = (isTheater ? 0.25 : 0.55) * share * level;
      glow.material.color.copy(color);
      halo.visible = isLive;
      halo.material.opacity = (isTheater ? 0.35 : 0.75) * share;
      for (const mesh of [glow, halo]) {
        mesh.position.set(0, 0, 0.13);
        mesh.scale.set(place.width, place.height, 1);
      }

      sky.intensity = THREE.MathUtils.lerp(sky.intensity, sky.intensity * AMBIENT, share);
      for (const lamp of lamps) {
        const isClose = Math.max(closenessTo(place, lamp.position.x, lamp.position.z), seatedShare);
        lamp.intensity *= 1 - 0.85 * share * isClose;
      }
      const glowing = THREE.MathUtils.lerp(ROOM_GLOW, GLOW, seatedShare) * level;
      sun.intensity = THREE.MathUtils.lerp(sun.intensity, glowing, share);
      sun.color.lerp(color, share);
      const fromTv = FROM_TV.clone().applyAxisAngle(sun.up, place.rotationY);
      sun.position.lerpVectors(usualFrom, fromTv, share);
      if (isLive) {
        // The one of the cinema, for what's close to the TV to get more of its light
        const [lamp] = lamps;
        lamp.position.lerp(TV_LAMP_PLACE.set(place.x, place.y, place.z + 2), share);
        lamp.color.lerp(color, share);
        lamp.intensity = THREE.MathUtils.lerp(lamp.intensity, TV_LAMP * level, share);
      }
    },
    dispose() {
      halo.material.alphaMap?.dispose();
      for (const mesh of [shade, glow, halo]) {
        mesh.geometry.dispose();
        mesh.material.map?.dispose();
        mesh.material.dispose();
      }
    }
  };
}

function glowTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  const gradient = context.createRadialGradient(128, 128, 40, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return canvasTexture(canvas);
}

/** Black where there's none of it: at the edges */
function haloTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(128, 128);
  context.fillRect(0, 0, 128, 128);
  const gradient = context.createRadialGradient(64, 64, 16, 64, 64, 64);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.55, '#777');
  gradient.addColorStop(1, '#000');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return canvasTexture(canvas);
}
