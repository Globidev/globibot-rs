// Sky lanterns, let go of with `/lantern` (`acts.ts`): they go up over the city, or up to the
// ceiling. Each page sees them leave by itself, from what people do
import * as THREE from 'three';
import { haloTexture } from './city-life';
import { canvasTexture, newCanvas } from './furniture';

/** When it leaves the hands of who holds it */
export const RELEASED_AT = 2.2;
const MOST = 60;
const HEIGHT = 0.44;
/** In the sky, and below a ceiling */
const [SKY_SECONDS, INDOORS_SECONDS] = [150, 25];
const FADE_SECONDS = 5;

const paper = () => new THREE.CylinderGeometry(0.2, 0.14, HEIGHT, 10, 1, true);
const lit = () => new THREE.MeshBasicMaterial({ map: paperTexture(), side: THREE.DoubleSide });

/** The one in someone's hands */
export function buildLantern(): THREE.Group {
  const lantern = new THREE.Mesh(paper(), lit());
  lantern.raycast = () => {};
  return new THREE.Group().add(lantern);
}

/** Where it is after some seconds, from where it left. Slow at first, then with the wind, away from
 * the house */
export function flightOf(seconds: number, seed: number) {
  const rise = 0.9 * seconds * Math.min(seconds / 6, 1);
  const wind = Math.max(seconds - 4, 0);
  return {
    x: 0.5 * Math.sin(seconds * 0.35 + seed) - 0.5 * Math.sin(seed) + (seed % 1) * 0.24 * wind,
    y: rise,
    z: 0.55 * wind
  };
}

type Flight = { from: THREE.Vector3; top: number; seed: number; age: number };

export function createLanterns() {
  const mesh = new THREE.InstancedMesh(paper(), lit(), MOST);
  const halos = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({
      map: haloTexture(),
      color: 0xff9d3c,
      size: 1.7,
      opacity: 0.5,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  const spots = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3);
  halos.geometry.setAttribute('position', spots);
  for (const part of [mesh, halos]) {
    part.frustumCulled = false;
    part.raycast = () => {};
  }
  const group = new THREE.Group().add(mesh, halos);
  let flights: Flight[] = [];
  const piece = new THREE.Object3D();
  return {
    group,
    /** `ceiling` is how high it can go */
    release(from: THREE.Vector3, ceiling: number) {
      const flight = { from, top: ceiling - HEIGHT / 2, seed: Math.random() * 10, age: 0 };
      flights = [...flights, flight].slice(-MOST);
    },
    update(seconds: number) {
      flights = flights.filter((flight) => {
        flight.age += seconds;
        return flight.age < (flight.top === Infinity ? SKY_SECONDS : INDOORS_SECONDS);
      });
      group.visible = flights.length > 0;
      flights.forEach(({ from, top, seed, age }, i) => {
        const isInSky = top === Infinity;
        const { x, y, z } = flightOf(age, seed);
        // No wind in the house
        piece.position.set(from.x, Math.min(from.y + y, top), from.z);
        if (isInSky) piece.position.add(new THREE.Vector3(x, 0, z));
        piece.rotation.set(0.06 * Math.sin(age + seed), seed + age * 0.2, 0.06 * Math.cos(age));
        const left = (isInSky ? SKY_SECONDS : INDOORS_SECONDS) - age;
        piece.scale.setScalar(Math.min(left / FADE_SECONDS, 1));
        piece.updateMatrix();
        mesh.setMatrixAt(i, piece.matrix);
        spots.setXYZ(i, piece.position.x, piece.position.y, piece.position.z);
      });
      mesh.count = flights.length;
      halos.geometry.setDrawRange(0, flights.length);
      mesh.instanceMatrix.needsUpdate = spots.needsUpdate = true;
    }
  };
}

/** The flame shines through from below */
function paperTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(64, 64);
  const gradient = context.createLinearGradient(0, 64, 0, 0);
  gradient.addColorStop(0, '#fff3b0');
  gradient.addColorStop(0.35, '#ffb347');
  gradient.addColorStop(1, '#d9541e');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return canvasTexture(canvas);
}
