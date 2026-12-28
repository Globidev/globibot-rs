// What the capsule machine of the mall gives, at random: the plugin draws, and counts how many of each
// everyone has. They stand on a shelf in their bedroom
import * as THREE from 'three';
import { mesh } from './accessories';
import { box, buildVoxelEmoji, mergeBoxes } from './furniture';

export type Rarity = 'common' | 'rare' | 'very rare';
export type Capsule = {
  name: string;
  emoji: string;
  rarity: Rarity;
  isGolden?: boolean;
  isCrowned?: boolean;
};

/** Sent as indexes, and the plugin knows how rare each one is */
export const CAPSULES: Capsule[] = [
  { name: 'Pigeon', emoji: '🐦', rarity: 'common' },
  { name: 'Doner', emoji: '🥙', rarity: 'common' },
  { name: 'Lemon', emoji: '🍋', rarity: 'common' },
  { name: 'Rubber duck', emoji: '🦆', rarity: 'common' },
  { name: 'Tiny TV', emoji: '📺', rarity: 'common' },
  { name: 'Popcorn', emoji: '🍿', rarity: 'common' },
  { name: 'Movie ticket', emoji: '🎫', rarity: 'rare' },
  { name: 'Tiny train', emoji: '🚃', rarity: 'rare' },
  { name: 'Tiny guitar', emoji: '🎸', rarity: 'rare' },
  { name: 'Lucky cat', emoji: '🐱', rarity: 'rare' },
  { name: 'Golden doner', emoji: '🥙', rarity: 'very rare', isGolden: true },
  { name: 'King of the pigeons', emoji: '🐦', rarity: 'very rare', isCrowned: true }
];
export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#9ca3af',
  rare: '#38bdf8',
  'very rare': '#fbbf24'
};
/** By index in `CAPSULES`, how many of each */
export type Collection = Record<number, number>;

/** On the wall of a bedroom, below the plushies. Each has its place, so the missing ones show */
export function buildCapsuleShelf(collection: Collection): THREE.Object3D[] {
  const owned = CAPSULES.flatMap((capsule, i) => (collection[i] > 0 ? [{ capsule, i }] : []));
  if (owned.length === 0) return [];
  const GOLD = new THREE.Color(0xf2bd3c);
  const PER_ROW = CAPSULES.length / 2;
  const at = (i: number) => ({
    x: (i % PER_ROW) * 0.18 - 0.45,
    y: i < PER_ROW ? 0.82 : 0.47
  });
  const figures = owned.flatMap(({ capsule: { emoji, isGolden, isCrowned }, i }) => {
    const figure = buildVoxelEmoji(emoji, { height: 0.14, voxels: 16, isStone: false });
    if (!figure) return [];
    const { x, y } = at(i);
    figure.position.set(x, y + 0.12, 0.12);
    if (isGolden) {
      const color = new THREE.Color();
      for (let voxel = 0; voxel < figure.count; voxel++) {
        figure.getColorAt(voxel, color);
        const { l } = color.getHSL({ h: 0, s: 0, l: 0 });
        figure.setColorAt(voxel, color.copy(GOLD).multiplyScalar(0.55 + l));
      }
      figure.material.setValues({ roughness: 0.25, metalness: 0.4 });
    }
    if (!isCrowned) return [figure];
    const crown = [
      mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.02, 12), 0xe0b03c, [x, y + 0.195, 0.12]),
      ...[-0.02, 0, 0.02].map((dx) =>
        mesh(new THREE.ConeGeometry(0.009, 0.03, 6), 0xe0b03c, [x + dx, y + 0.215, 0.13])
      )
    ];
    return [figure, mergeBoxes(crown)];
  });
  const stands = CAPSULES.map(({ rarity }, i) => {
    const { x, y } = at(i);
    const color = new THREE.Color(RARITY_COLORS[rarity]).getHex();
    return mesh(new THREE.CylinderGeometry(0.06, 0.066, 0.025, 16), color, [x, y + 0.028, 0.12]);
  });
  return [
    mergeBoxes([
      ...[0.82, 0.47].map((y) => box([1.14, 0.03, 0.22], [0, y, 0.11], 0x8b5e34)),
      ...stands
    ]),
    ...figures
  ];
}
