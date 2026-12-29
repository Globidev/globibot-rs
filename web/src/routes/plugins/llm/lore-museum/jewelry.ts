// Jewelry and bags of `outfits.ts`
import * as THREE from 'three';
import { mesh } from './accessories';
import { box } from './furniture';
import {
  finished,
  GOLD,
  PEARL,
  shade,
  sides,
  strip,
  type BodyPart,
  type OutfitColors
} from './tailoring';

const pearl = (radius: number, at: [number, number, number]) =>
  mesh(new THREE.SphereGeometry(radius, 8, 6), PEARL, at);

/** On both sides of the head, further out than any hair next to the face */
export function earringsOf(name: string): THREE.Mesh[] {
  if (name === 'Gold hoops')
    return finished(
      'gold',
      sides((side) => [
        mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 18).rotateY(side * 0.9), GOLD, [
          side * 0.264,
          -0.13,
          -0.08
        ])
      ])
    );
  if (name === 'Pearl earrings')
    return [
      ...finished(
        'leather',
        sides((side) => [pearl(0.022, [side * 0.264, -0.125, -0.08])])
      ),
      ...finished(
        'gold',
        sides((side) => [box([0.014, 0.03, 0.014], [side * 0.26, -0.095, -0.08], GOLD)])
      )
    ];
  return [];
}

/** `front` is how far what's on their chest is */
export function necklaceOf(name: string, front: number): THREE.Mesh[] {
  if (name === 'Pearl necklace')
    return finished(
      'leather',
      Array.from({ length: 13 }, (_, i) => {
        const share = (i - 6) / 6;
        return pearl(0.0155, [share * 0.13, 1.225 + share * share * 0.1, -front - 0.006]);
      })
    );
  if (name === 'Choker') {
    const depth = 2 * front + 0.012;
    return [
      box([0.27, 0.03, depth], [0, 1.322, 0], 0x17151a),
      ...finished('gold', [
        box([0.026, 0.034, 0.012], [0, 1.298, -depth / 2 - 0.002], GOLD),
        box([0.012, 0.012, 0.016], [0, 1.322, -depth / 2], GOLD)
      ])
    ];
  }
  return [];
}

/** On the body. `front` is the same all around */
export function bagOn(
  name: string,
  part: BodyPart,
  front: number,
  { bag }: Pick<OutfitColors, 'bag'>
): THREE.Mesh[] {
  if (part !== 'body') return [];
  const [dark, light] = [shade(bag, -0.08), shade(bag, 0.1)];
  if (name === 'Tote bag') {
    // On their back from a shoulder, with what they got at the market
    const z = front + 0.07;
    return [
      box([0.32, 0.32, 0.11], [-0.08, 0.86, z], bag),
      box([0.326, 0.03, 0.116], [-0.08, 1.005, z], dark),
      box([0.14, 0.14, 0.006], [-0.08, 0.86, z + 0.056], light),
      ...[-0.17, 0.0].map((x) =>
        strip([x, 1.0, z + 0.03], [-0.15 + (x + 0.085) * 0.3, 1.33, front], 0.022, 0.012, dark)
      ),
      box([0.06, 0.012, 2 * front + 0.01], [-0.15, 1.332, 0], dark),
      strip([-0.15, 1.33, -front - 0.003], [-0.19, 1.12, -front - 0.003], 0.026, 0.01, dark),
      strip([-0.19, 1.13, -front - 0.003], [-0.235, 1.0, 0], 0.026, 0.01, dark),
      strip([-0.235, 1.01, 0], [-0.22, 0.94, z], 0.026, 0.01, dark),
      // Bread and tulips
      strip([-0.17, 0.95, z], [-0.21, 1.2, z + 0.01], 0.055, 0.05, 0xd39a55),
      ...[0.0, 0.05].flatMap((x, i) => [
        strip([x, 0.95, z], [x + 0.02, 1.1 + i * 0.05, z + 0.01], 0.012, 0.012, 0x5f8f4e),
        box([0.045, 0.055, 0.045], [x + 0.022, 1.12 + i * 0.05, z + 0.01], [0xf08aa8, 0xf7d774][i])
      ])
    ];
  }
  if (name === 'Quilted bag') {
    const [x, y, z] = [0.19, 0.84, -front - 0.045];
    const links = (depth: number) =>
      Array.from({ length: 15 }, (_, i) => {
        const share = i / 14;
        const link = box(
          [0.02, 0.026, 0.012],
          [0.17 - share * 0.33, 0.92 + share * 0.405, depth],
          i % 2 ? 0xf0cf6a : GOLD
        );
        link.rotation.z = 0.68;
        return link;
      });
    return [
      ...finished('leather', [
        box([0.23, 0.15, 0.07], [x, y, z], bag),
        box([0.236, 0.085, 0.078], [x, y + 0.036, z - 0.002], light),
        // Stitched in diamonds
        ...[-0.075, -0.025, 0.025, 0.075].flatMap((dx) =>
          sides((side) => {
            const seam = box([0.005, 0.1, 0.004], [x + dx, y - 0.03, z - 0.036], dark);
            seam.rotation.z = side * 0.6;
            return [seam];
          })
        )
      ]),
      ...finished('gold', [
        box([0.04, 0.026, 0.012], [x, y + 0.0, z - 0.044], GOLD),
        ...links(-front - 0.008),
        ...links(front + 0.008),
        box([0.02, 0.012, 2 * front + 0.02], [-0.16, 1.333, 0], GOLD),
        box([0.012, 0.02, 2 * front + 0.02], [0.236, 0.915, 0], GOLD)
      ])
    ];
  }
  return [];
}
