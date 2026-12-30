// What the parkour of the arena looks like, for now in plain blocks. From the middle of the circuit
import * as THREE from 'three';
import { box, mergeBoxes } from './furniture';
import { buildNeon } from './living-room';
import { BRIDGE, PARKOUR_PIECES, shiftOf, type Piece } from './parkour';

const EDGE = 0.06;

/** With a light top, to see where to land */
function buildPiece({ left, right, north, south, bottom, top, color }: Piece): THREE.Object3D[] {
  const [x, z] = [(left + right) / 2, (north + south) / 2];
  const light = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex();
  return [
    box(
      [right - left, top - bottom - EDGE, south - north],
      [x, (top + bottom - EDGE) / 2, z],
      color
    ),
    box([right - left, EDGE, south - north], [x, top - EDGE / 2, z], light)
  ];
}

export function createParkourCourse() {
  const group = new THREE.Group();
  group.add(mergeBoxes(PARKOUR_PIECES.filter(({ moves }) => !moves).flatMap(buildPiece)));
  const moving = PARKOUR_PIECES.filter(({ moves }) => moves).map((piece) => {
    const mesh = mergeBoxes(buildPiece(piece));
    group.add(mesh);
    return { piece, mesh };
  });
  // Over the first step, towards the paddock
  const sign = buildNeon('PARKOUR PRACTICE', 5, '#22c55e', '#ffffff');
  sign.position.set((BRIDGE.left + BRIDGE.right) / 2, BRIDGE.height + 2.9, BRIDGE.north);
  sign.rotation.y = Math.PI;
  group.add(sign);
  return {
    group,
    /** `now` is the time in seconds, the same for what people stand on */
    update(now: number) {
      for (const { piece, mesh } of moving) {
        const { x, z } = shiftOf(piece, now);
        mesh.position.set(x, 0, z);
      }
    }
  };
}
