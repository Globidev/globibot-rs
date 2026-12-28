// Drawings of members on the walls of the museum's hub. See `plugins/llm/src/art.rs`
import * as THREE from 'three';
import { ART_SPOTS } from './city';
import { box, buildNamePlate, mergeBoxes } from './furniture';
import { glow, place } from './living-room';
import { fitIn } from './starboard';

/** `user_id` is who is on it */
export type Art = { user_id: string; width: number; height: number };

const [GOLD, BORDER] = [0xb8862f, 0x3a2519];
const MAX_HEIGHT = 2.1;

/** Empty when there's none, or when the plugin doesn't have them yet */
export async function loadArts(): Promise<Art[]> {
  try {
    const response = await fetch('/plugin-api/llm/art');
    if (!response.ok) throw new Error(`${response.status}`);
    return await response.json();
  } catch (err) {
    console.warn('No art:', err);
    return [];
  }
}

/** `names` are the ones of who has lore, by user */
export function buildArts(
  arts: Art[],
  names: Map<string, string>,
  loadTexture: (url: string) => THREE.Texture
): THREE.Group {
  const group = new THREE.Group();
  // ponytail: whoever is drawn after the last place isn't shown, add places if that happens
  for (const [i, art] of arts.slice(0, ART_SPOTS.length).entries()) {
    const spot = ART_SPOTS[i];
    const { width, height } = fitIn(art, spot.width, MAX_HEIGHT);
    const picture = glow(new THREE.PlaneGeometry(width, height), {
      map: loadTexture(`/plugin-api/llm/art/image?user_id=${art.user_id}`),
      // They're mostly white, and not screens
      color: 0xc8c8c8
    });
    picture.position.z = 0.09;
    const frame = mergeBoxes([
      box([width + 0.24, height + 0.24, 0.06], [0, 0, 0.03], GOLD),
      box([width + 0.1, height + 0.1, 0.02], [0, 0, 0.07], BORDER)
    ]);
    const parts: THREE.Object3D[] = [frame, picture];
    const name = names.get(art.user_id);
    if (name) {
      const plate = buildNamePlate(1.2, name);
      plate.position.set(0, -height / 2 - 0.42, 0.03);
      parts.push(plate);
    }
    group.add(place(spot, parts));
  }
  return group;
}
