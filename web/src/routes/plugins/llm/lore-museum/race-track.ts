// The Grand Prix in the house: the arch over its line, the way to go, and the ghost of the best lap
import * as THREE from 'three';
import { box, canvasTexture, mergeBoxes, newCanvas, setTarget } from './furniture';
import { formatTime, GATES, ghostAt, START, type BestLaps, type RaceNow } from './grand-prix';
import { glow } from './living-room';
import { buildVehicle, VEHICLES } from './vehicles';

const HEIGHT = 3.1;
const BANNER = { height: 1.05, width: START.south - START.north };
const ARROW_EVERY = 2.6;
const YELLOW = 0xfacc15;

export function createRaceTrack() {
  const group = new THREE.Group();
  const middle = (START.north + START.south) / 2;
  const arch = new THREE.Group();
  arch.position.set(START.x, 0, middle);
  const { canvas, context } = newCanvas(1024, 192);
  const texture = canvasTexture(canvas);
  const banners = [-1, 1].map((side) => {
    const banner = glow(new THREE.PlaneGeometry(BANNER.width, BANNER.height), { map: texture });
    banner.position.set(side * 0.09, HEIGHT + BANNER.height / 2, 0);
    banner.rotation.y = (side * Math.PI) / 2;
    return banner;
  });
  arch.add(
    mergeBoxes([
      ...[-1, 1].map((side) =>
        box([0.16, HEIGHT, 0.16], [0, HEIGHT / 2, (side * BANNER.width) / 2], 0x18181b)
      ),
      box([0.16, BANNER.height + 0.1, BANNER.width + 0.16], [0, HEIGHT + 0.52, 0], 0x18181b)
    ]),
    ...banners
  );
  setTarget(arch, { type: 'race' });
  group.add(arch, createLine(middle));

  const arrows = createArrows();
  const marker = createMarker();
  group.add(arrows, marker);

  let shown = '';
  let ghost: { vehicle: number; built: ReturnType<typeof buildVehicle> } | null = null;

  function removeGhost() {
    if (!ghost) return;
    group.remove(ghost.built.group);
    ghost.built.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      object.material.dispose();
    });
    ghost = null;
  }

  function drawBanner(race: RaceNow | null, bestLaps: BestLaps) {
    const best = Object.entries(bestLaps).flatMap(([vehicle, { best }]) =>
      best[0] && VEHICLES[Number(vehicle)]
        ? [
            `${VEHICLES[Number(vehicle)].emoji} ${formatTime(best[0].ms)}  ${best[0].member.username}`
          ]
        : []
    );
    const json = JSON.stringify([race?.phase, best]);
    if (json === shown) return;
    shown = json;
    context.fillStyle = '#0a0a0a';
    context.fillRect(0, 0, 1024, 192);
    // The flag, on both ends
    for (let i = 0; i < 24; i++) {
      const [column, row] = [i % 4, Math.floor(i / 4)];
      context.fillStyle = (column + row) % 2 === 0 ? '#ffffff' : '#18181b';
      context.fillRect(column * 32, row * 32, 32, 32);
      context.fillRect(896 + column * 32, row * 32, 32, 32);
    }
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#facc15';
    context.font = '900 76px system-ui, sans-serif';
    context.fillText('GRAND PRIX', 512, best.length > 0 ? 50 : 96, 740);
    context.fillStyle = '#ffffff';
    context.font = '600 34px system-ui, sans-serif';
    // Two by two
    best
      .slice(0, 4)
      .forEach((text, i) =>
        context.fillText(text, 326 + (i % 2) * 372, 116 + Math.floor(i / 2) * 46, 350)
      );
    texture.needsUpdate = true;
  }

  return {
    group,
    show(race: RaceNow | null, bestLaps: BestLaps) {
      drawBanner(race, bestLaps);
      arrows.visible = race !== null && race.phase !== 'over';
    },
    /**
     * `next` is the gate we go to, null when we don't race. The ghost is `share` of the way through
     * its lap
     */
    update(seconds: number, next: number | null, ghostLap: GhostLap | null) {
      marker.visible = next !== null;
      if (next !== null) {
        const { x, z } = GATES[next] ?? START;
        marker.position.set(x, 2.5 + 0.15 * Math.sin(seconds * 5), z);
        marker.rotation.y = seconds * 2;
      }
      const at = ghostLap && ghostAt(ghostLap.path, ghostLap.share);
      if (!at) {
        if (ghost) ghost.built.group.visible = false;
        return;
      }
      if (ghost?.vehicle !== ghostLap!.vehicle) {
        removeGhost();
        const built = buildVehicle(ghostLap!.vehicle, 0xffffff, null);
        built.group.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.material = new THREE.MeshBasicMaterial({
            color: 0x9fe8ff,
            transparent: true,
            opacity: 0.28,
            depthWrite: false
          });
          object.castShadow = false;
          object.raycast = () => {};
        });
        group.add(built.group);
        ghost = { vehicle: ghostLap!.vehicle, built };
      }
      const { group: car } = ghost!.built;
      car.visible = true;
      car.position.set(at.x, 0, at.z);
      car.rotation.y = at.heading;
    },
    dispose: removeGhost
  };
}

export type GhostLap = { vehicle: number; path: number[]; share: number };

/** Black and white squares on the floor */
function createLine(middle: number): THREE.Mesh {
  const { canvas, context } = newCanvas(32, 256);
  for (let i = 0; i < 64; i++) {
    const [column, row] = [i % 4, Math.floor(i / 4)];
    context.fillStyle = (column + row) % 2 === 0 ? '#f4f4f5' : '#18181b';
    context.fillRect(column * 8, row * 16, 8, 16);
  }
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, BANNER.width),
    new THREE.MeshStandardMaterial({ map: canvasTexture(canvas), roughness: 0.7 })
  );
  line.rotation.x = -Math.PI / 2;
  line.position.set(START.x, 0.012, middle);
  line.raycast = () => {};
  return line;
}

/** Over the gate to go to */
function createMarker(): THREE.Mesh {
  const marker = glow(new THREE.ConeGeometry(0.4, 0.8, 4), { color: YELLOW });
  marker.geometry.rotateX(Math.PI);
  marker.raycast = () => {};
  marker.visible = false;
  return marker;
}

/** On the floor, all along the course */
function createArrows(): THREE.InstancedMesh {
  const shape = new THREE.Shape(
    [
      [0, 0.4],
      [0.5, -0.1],
      [0.5, -0.4],
      [0, 0.1],
      [-0.5, -0.4],
      [-0.5, -0.1]
    ].map(([x, y]) => new THREE.Vector2(x, y))
  );
  // Towards -z, like vehicles
  const geometry = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const points = [START, ...GATES, START];
  const spots = points.slice(1).flatMap((to, i) => {
    const from = points[i];
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const count = Math.max(Math.round(Math.hypot(dx, dz) / ARROW_EVERY), 1);
    return Array.from({ length: count }, (_, arrow) => {
      const share = (arrow + 0.5) / count;
      return new THREE.Matrix4()
        .makeRotationY(Math.atan2(-dx, -dz))
        .setPosition(from.x + dx * share, 0.03, from.z + dz * share);
    });
  });
  const material = new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.7 });
  const arrows = new THREE.InstancedMesh(geometry, material, spots.length);
  spots.forEach((matrix, i) => arrows.setMatrixAt(i, matrix));
  arrows.raycast = () => {};
  arrows.visible = false;
  return arrows;
}
