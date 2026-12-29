// What everything people wear is sewn from, for `clothes.ts`, `dresses.ts`, `hair.ts` and `jewelry.ts`
import * as THREE from 'three';
import { box } from './furniture';

/**
 * What things move with, each in its own coordinates: the body from the ground, arms, legs and the
 * skirt from where they turn, the head from its middle. `hairTop` goes under hats, `hairSides` only
 * under helmets. `locks` hang straight down next to the face, `tress` down their back
 */
export type BodyPart =
  | 'body'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'skirt'
  | 'head'
  | 'hairTop'
  | 'hairSides'
  | 'tress'
  | 'locks';
/** Of the body itself, under the clothes */
export type OutfitColors = {
  skin: number;
  hair: number;
  shirt: number;
  jacket: number;
  trousers: number;
  shoes: number;
  dress: number;
  inHair: number;
  bag: number;
};
type Point = [x: number, y: number, z: number];
type Size = [width: number, depth: number];

export const WHITE = 0xeeeeea;
export const DARK = 0x1a1a1e;
export const SILVER = 0xc3c8d0;
export const GOLD = 0xe3b23c;
export const PEARL = 0xf7efe4;

/** What isn't made of fabric, each in a mesh of its own */
export type Finish = 'gold' | 'leather' | 'satin' | 'crystal' | 'light';
export const FINISHES: Record<Finish, THREE.MeshStandardMaterialParameters> = {
  // Shines a bit by itself: there's nothing around to reflect
  gold: { roughness: 0.2, metalness: 0.35, emissive: 0xc88a10, emissiveIntensity: 0.6 },
  leather: { roughness: 0.22, metalness: 0.15 },
  satin: { roughness: 0.3, metalness: 0.05 },
  crystal: { roughness: 0.1, metalness: 0.2, emissive: 0x9fb8d8, emissiveIntensity: 0.45 },
  light: {}
};
export const finished = (finish: Finish, parts: THREE.Mesh[]) => {
  for (const part of parts) part.userData.finish = finish;
  return parts;
};
/** On both sides, `build` gets -1 and 1 */
export const sides = (build: (side: number) => THREE.Mesh[]) => [-1, 1].flatMap(build);
export const tilted = (part: THREE.Mesh, angle: number) => {
  part.rotation.z = angle;
  return part;
};
export const shade = (color: number, lightness: number) =>
  new THREE.Color(color).offsetHSL(0, 0, lightness).getHex();
export const mixed = (color: number, other: number, share: number) =>
  new THREE.Color(color).lerp(new THREE.Color(other), share).getHex();

/** For folds and seams, also on what's dark already */
export const darker = (color: number) => mixed(color, 0x000000, 0.3);

/** A box that isn't as large at the top as at the bottom: skirts, sleeves, necklines */
export function flare(
  top: Size,
  bottom: Size,
  from: number,
  to: number,
  color: number,
  at = [0, 0]
) {
  const part = box([1, from - to, 1], [at[0], (from + to) / 2, at[1]], color);
  const { position } = part.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [width, depth] = position.getY(i) > 0 ? top : bottom;
    position.setXYZ(i, position.getX(i) * width, position.getY(i), position.getZ(i) * depth);
  }
  part.geometry.computeVertexNormals();
  return part;
}

/** Lets a skirt fall flat on the lap of who sits, however wide its hem is: `morphTargetInfluences` */
export function makeFoldable(skirt: THREE.Object3D) {
  const closer = (at: number, edge: number, share: number) =>
    Math.abs(at) <= edge ? at : Math.sign(at) * (edge + (Math.abs(at) - edge) * share);
  skirt.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const folded = part.geometry.attributes.position.clone();
    for (let i = 0; i < folded.count; i++) {
      folded.setX(i, closer(folded.getX(i), 0.225, 0.3));
      folded.setZ(i, closer(folded.getZ(i), 0.125, 0.12));
    }
    part.geometry.morphAttributes.position = [folded];
    part.updateMorphTargets();
  });
}

/** From one point to another: straps, pleats, locks of hair */
export function strip(from: Point, to: Point, width: number, depth: number, color: number) {
  const [start, end] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const along = end.clone().sub(start);
  const part = box([width, along.length(), depth], [0, 0, 0], color);
  part.position.copy(start).add(end).multiplyScalar(0.5);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
  return part;
}

/** Petals, for a pattern. `z` is how far the front is */
export const flower = (x: number, y: number, z: number, color: number, size = 1) => {
  const petal = 0.022 * size;
  const at = [
    [0, petal],
    [petal, 0],
    [0, -petal],
    [-petal, 0]
  ];
  return [
    ...at.map(([dx, dy]) => box([petal, petal, 0.004], [x + dx, y + dy, z], color)),
    box([petal, petal, 0.006], [x, y, z], GOLD)
  ];
};

export const hand = (skin: number) => box([0.136, 0.09, 0.166], [0, -0.542, 0], skin);
