// Leaving a conversation in a puff of smoke, with only a boarding pass on the floor
import * as THREE from 'three';
import { canvasTexture, disposeGroup, newCanvas } from './furniture';
import { glow } from './living-room';

export const VANISH = '💨';
export const VANISH_SECONDS = 6;
const PUFF_SECONDS = 1;
const PASS_SECONDS = 15;
const CLOUDS = 12;

const DESTINATIONS = ['Elsewhere', 'Anywhere but here', 'Bed, allegedly', 'A better chat', 'Out'];

export function createPuffs() {
  const group = new THREE.Group();
  const puffs: { group: THREE.Group; clouds: THREE.Mesh[]; age: number; seconds: number }[] = [];
  return {
    group,
    /** `username` is on the boarding pass. Null for whoever comes back */
    puff({ x, z }: { x: number; z: number }, username: string | null) {
      const puff = new THREE.Group();
      puff.position.set(x, 0, z);
      const clouds = Array.from({ length: CLOUDS }, (_, i) => {
        const cloud = glow(new THREE.SphereGeometry(0.24, 8, 6), {
          color: i % 2 ? 0xe5e7eb : 0xcbd5e1,
          transparent: true,
          depthWrite: false
        });
        cloud.position.set(
          0.22 * Math.cos(i * 2.4),
          0.15 + (i / CLOUDS) * 1.6,
          0.22 * Math.sin(i * 2.4)
        );
        return cloud;
      });
      puff.add(...clouds);
      if (username !== null) puff.add(buildPass(username));
      group.add(puff);
      const seconds = username === null ? PUFF_SECONDS : PASS_SECONDS;
      puffs.push({ group: puff, clouds, age: 0, seconds });
    },
    update(seconds: number) {
      for (const puff of [...puffs]) {
        puff.age += seconds;
        const share = Math.min(puff.age / PUFF_SECONDS, 1);
        for (const cloud of puff.clouds) {
          cloud.visible = share < 1;
          cloud.scale.setScalar(0.6 + 1.5 * share);
          (cloud.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - share);
        }
        if (puff.age < puff.seconds) continue;
        puffs.splice(puffs.indexOf(puff), 1);
        group.remove(puff.group);
        disposeGroup(puff.group, new Set());
      }
    }
  };
}

function buildPass(username: string): THREE.Mesh {
  const { canvas, context } = newCanvas(640, 260);
  context.fillStyle = '#f8f5ec';
  context.fillRect(0, 0, 640, 260);
  context.fillStyle = '#be123c';
  context.fillRect(0, 0, 640, 54);
  context.fillStyle = '#ffffff';
  context.font = '700 32px system-ui, sans-serif';
  context.fillText('BOARDING PASS', 24, 38);
  const to = DESTINATIONS[Math.floor(Math.random() * DESTINATIONS.length)];
  [
    ['PASSENGER', username, 24, 90],
    ['FROM', 'This conversation', 24, 170],
    ['TO', to, 340, 170],
    ['GATE', 'Closed', 340, 90]
  ].forEach(([title, text, x, y]) => {
    context.fillStyle = '#6b7280';
    context.font = '600 18px system-ui, sans-serif';
    context.fillText(String(title), Number(x), Number(y));
    context.fillStyle = '#1f2937';
    context.font = '700 32px system-ui, sans-serif';
    context.fillText(String(text), Number(x), Number(y) + 36, 290);
  });
  const pass = glow(new THREE.PlaneGeometry(0.64, 0.26), { map: canvasTexture(canvas) });
  // Above the carpets
  pass.position.y = 0.06;
  pass.rotation.set(-Math.PI / 2, 0, Math.random() * 2 * Math.PI);
  return pass;
}
