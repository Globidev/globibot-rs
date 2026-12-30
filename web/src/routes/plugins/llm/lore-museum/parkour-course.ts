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

/** They glow from below, to be seen from the ground and to find the next one in the dark */
function buildGlow(pieces: Piece[]): THREE.InstancedMesh {
  const glows = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    pieces.length
  );
  const matrix = new THREE.Matrix4();
  pieces.forEach(({ left, right, north, south, bottom, color }, i) => {
    matrix.makeScale(right - left + 0.05, 0.07, south - north + 0.05);
    glows.setMatrixAt(i, matrix.setPosition((left + right) / 2, bottom, (north + south) / 2));
    glows.setColorAt(i, new THREE.Color(color));
  });
  glows.frustumCulled = false;
  return glows;
}

export function createParkourCourse() {
  const group = new THREE.Group();
  group.add(buildGlow(PARKOUR_PIECES.filter(({ moves, bottom }) => !moves && bottom > 3)));
  group.add(mergeBoxes(PARKOUR_PIECES.filter(({ moves }) => !moves).flatMap(buildPiece)));
  const moving = PARKOUR_PIECES.filter(({ moves }) => moves).map((piece) => {
    const mesh = new THREE.Group();
    mesh.add(mergeBoxes(buildPiece(piece)), buildGlow([piece]));
    group.add(mesh);
    return { piece, mesh };
  });
  // Over the first step, towards the paddock
  const sign = buildNeon('PARKOUR', 5, '#22c55e', '#ffffff');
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
