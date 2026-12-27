import * as THREE from 'three';
import { createCharacter } from './character';
import type { Print } from './clothes';
import { disposeGroup } from './furniture';
import type { Outfit } from './outfits';
import { pictureUrl, type StarboardPost } from './starboard';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

const WIDTH = 260;
const HEIGHT = 200;

/** How others see us, turning around slowly */
export function createPreview(
  canvas: HTMLCanvasElement,
  { user_id, username, avatar_url }: DiscordMember
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // Not measured: the menu isn't on screen yet
  renderer.setSize(WIDTH, HEIGHT);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x4a3328, 2.6));
  const camera = new THREE.PerspectiveCamera(32, WIDTH / HEIGHT, 0.1, 10);
  camera.position.set(0, 1.35, -5);
  camera.lookAt(0, 1.02, 0);

  const loader = new THREE.TextureLoader();
  const avatar = loader.load(avatar_url ?? DEFAULT_AVATAR);
  avatar.colorSpace = THREE.SRGBColorSpace;
  const character = createCharacter(user_id, username, avatar);
  scene.add(character.group);

  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setAnimationLoop((now) => {
    // Mostly from the front
    character.group.rotation.y = isStill ? 0.5 : Math.sin(now / 1500) * 0.7;
    renderer.render(scene, camera);
  });

  function pose() {
    character.update(0, {
      speed: 0,
      pitch: 0,
      isWriting: false,
      isCrouching: false,
      isSitting: false,
      point: null
    });
  }

  let printed: { id: string; print: Print } | null = null;

  return {
    /** `picture` is the one of the outfit */
    dress(outfit: Outfit, picture: StarboardPost | null) {
      if (picture?.id !== printed?.id) {
        printed?.print.texture.dispose();
        printed = null;
      }
      if (picture?.image && !printed) {
        const texture = loader.load(pictureUrl(picture, true));
        texture.colorSpace = THREE.SRGBColorSpace;
        printed = { id: picture.id, print: { texture, ...picture.image } };
      }
      character.dress(outfit, printed?.print ?? null);
      pose();
    },
    wear(accessories: number) {
      character.wear(accessories);
      pose();
    },
    ride(index: number | null) {
      character.ride(index, null);
      pose();
    },
    dispose() {
      renderer.setAnimationLoop(null);
      disposeGroup(character.group, new Set());
      renderer.dispose();
      // Browsers only allow a few at once, and the menu can be opened many times
      renderer.forceContextLoss();
    }
  };
}

export const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';
