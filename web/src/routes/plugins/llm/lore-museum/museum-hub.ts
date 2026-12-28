// What's in the middle of the lore museum: the fountain, with trees and benches around it
import * as THREE from 'three';
import { mesh } from './accessories';
import { BENCH_SPOTS, FOUNTAIN_RADIUS, MUSEUM_Z, TREE_SPOTS } from './city';
import { box, mergeBoxes } from './furniture';
import { cylinder, DARK_WOOD, place, STONE, WOOD, type Moving } from './living-room';

const LEAVES = 0x3f7d4a;
const WATER = 0x3f93bd;
const DROP_COUNT = 90;

export function createMuseumHub(): Moving & { water: THREE.Mesh[] } {
  const fountain = createFountain();
  fountain.group.add(
    // Placed from the middle of the hub
    mergeBoxes([
      ...TREE_SPOTS.map((spot) => place({ ...spot, z: spot.z - MUSEUM_Z }, buildTree())),
      ...BENCH_SPOTS.map((spot) => place({ ...spot, z: spot.z - MUSEUM_Z }, buildBench()))
    ])
  );
  return fountain;
}

export function buildBench(): THREE.Object3D[] {
  return [
    ...[-0.18, 0, 0.18].map((z) => box([1.7, 0.05, 0.15], [0, 0.46, z], WOOD)),
    ...[0.62, 0.8].map((y) => box([1.7, 0.13, 0.04], [0, y, -0.28], WOOD)),
    ...[-0.7, 0.7].flatMap((x) => [
      box([0.07, 0.44, 0.5], [x, 0.22, 0], DARK_WOOD),
      box([0.07, 0.5, 0.05], [x, 0.65, -0.25], DARK_WOOD)
    ])
  ];
}

function buildTree(): THREE.Object3D[] {
  const leaves: [number, number, number, number][] = [
    [0, 3.3, 0, 0.95],
    [0.6, 2.8, 0.25, 0.65],
    [-0.55, 2.9, -0.3, 0.7],
    [0.05, 2.7, -0.6, 0.55]
  ];
  return [
    box([1.3, 0.5, 1.3], [0, 0.25, 0], WOOD),
    box([1.16, 0.04, 1.16], [0, 0.5, 0], DARK_WOOD),
    cylinder(0.1, 0.15, 2.2, [0, 1.5, 0], 0x6b4a2f),
    ...leaves.map(([x, y, z, radius]) =>
      mesh(new THREE.SphereGeometry(radius, 9, 7), LEAVES, [x, y, z])
    )
  ];
}

function createFountain(): Moving & { water: THREE.Mesh[] } {
  // Its outline, from the ground to the top
  const outline = [
    [FOUNTAIN_RADIUS, 0],
    [FOUNTAIN_RADIUS, 0.46],
    [FOUNTAIN_RADIUS - 0.2, 0.46],
    [FOUNTAIN_RADIUS - 0.2, 0.1],
    [0.3, 0.1],
    [0.18, 0.4],
    [0.16, 0.95],
    [0.72, 1.16],
    [0.72, 1.26],
    [0.62, 1.24],
    [0.12, 1.1],
    [0.09, 1.5],
    [0, 1.56]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const stone = new THREE.Mesh(
    new THREE.LatheGeometry(outline, 32),
    new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.85, side: THREE.DoubleSide })
  );
  const pools = [
    [FOUNTAIN_RADIUS - 0.19, 0.36],
    [0.64, 1.21]
  ].map(([radius, y]) => {
    const pool = mesh(new THREE.CircleGeometry(radius, 32), WATER, [0, y, 0]);
    pool.rotation.x = -Math.PI / 2;
    pool.material.roughness = 0.15;
    return pool;
  });
  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 6, 4),
    new THREE.MeshBasicMaterial({ color: 0xd8f1ff }),
    DROP_COUNT
  );
  drops.raycast = () => {};
  // Instances are placed by `update`
  drops.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  return {
    group: place({ x: 0, y: 0, z: MUSEUM_Z, rotationY: 0 }, [stone, ...pools, drops]),
    water: pools,
    update(seconds) {
      for (let i = 0; i < DROP_COUNT; i++) {
        const share = (seconds * 1.1 + i * 0.618) % 1;
        // From the top into the bowl, then from the bowl into the basin
        const isTop = i % 3 === 0;
        const radius = isTop ? 0.5 * share : 0.7 + 0.42 * share;
        const y = isTop
          ? 1.55 + 1.7 * share - 2.04 * share ** 2
          : 1.25 + 0.2 * share - 1.09 * share ** 2;
        const angle = Math.floor(i / 3) * ((2 * Math.PI) / (DROP_COUNT / 3)) + (i % 3) * 0.1;
        matrix.makeTranslation(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        drops.setMatrixAt(i, matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
  };
}
