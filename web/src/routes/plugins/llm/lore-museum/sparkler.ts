// A sparkler, held at the end of an arm (`/sparkler` in `acts.ts`). Its sparks stay where they flew
// off: whoever waves it draws in the air
import * as THREE from 'three';
import { mesh } from './accessories';
import { canvasTexture, newCanvas } from './furniture';
import { glow } from './living-room';

const HAND = -0.54;
const LENGTH = 0.36;
const PER_SECOND = 220;
const LIFE_SECONDS = 0.6;
const SPARKS = Math.ceil(PER_SECOND * LIFE_SECONDS);

type Spark = { from: THREE.Vector3; speed: THREE.Vector3; age: number };

export function createSparkler() {
  const group = new THREE.Group();
  const tip = new THREE.Vector3(0, HAND - LENGTH, 0);
  const light = glow(new THREE.SphereGeometry(0.022, 10, 8), { color: 0xfff6d8 });
  light.position.copy(tip);
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setDrawRange(0, 0);
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.085,
      map: sparkTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  points.frustumCulled = false;
  points.raycast = () => {};
  // Where they are in the scene, not from the hand
  points.matrixWorldAutoUpdate = false;
  group.add(
    mesh(new THREE.CylinderGeometry(0.006, 0.006, LENGTH, 6), 0x8d8f96, [0, HAND - LENGTH / 2, 0]),
    light,
    points
  );

  const halo = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints([tip]),
    new THREE.PointsMaterial({
      color: 0xffc469,
      size: 0.5,
      map: sparkTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  halo.raycast = () => {};
  group.add(halo);

  let sparks: Spark[] = [];
  let due = 0;
  return {
    group,
    /** Once the arm is where it will be drawn */
    update(seconds: number) {
      group.updateWorldMatrix(true, false);
      const at = group.localToWorld(tip.clone());
      light.scale.setScalar(0.8 + 0.5 * Math.random());
      halo.material.opacity = 0.45 + 0.25 * Math.random();
      for (const spark of sparks) spark.age += seconds;
      sparks = sparks.filter(({ age }) => age < LIFE_SECONDS);
      due = Math.min(due + seconds * PER_SECOND, SPARKS - sparks.length);
      for (; due >= 1; due--) {
        const speed = new THREE.Vector3().randomDirection();
        sparks.push({
          from: at.clone(),
          speed: speed.multiplyScalar(0.25 + 1.1 * Math.random() ** 2),
          age: 0
        });
      }
      sparks.forEach(({ from, speed, age }, i) => {
        const left = 1 - age / LIFE_SECONDS;
        positions.setXYZ(
          i,
          from.x + speed.x * age,
          from.y + speed.y * age - 0.9 * age * age,
          from.z + speed.z * age
        );
        // From white to orange
        colors.setXYZ(i, left ** 0.5, 0.85 * left, 0.6 * left ** 2.5);
      });
      geometry.setDrawRange(0, sparks.length);
      positions.needsUpdate = colors.needsUpdate = true;
    }
  };
}

function sparkTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(32, 32);
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'white');
  gradient.addColorStop(0.3, 'rgb(255 255 255 / 0.75)');
  gradient.addColorStop(1, 'transparent');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return canvasTexture(canvas);
}
