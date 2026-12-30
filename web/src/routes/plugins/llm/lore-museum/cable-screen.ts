// The picture of cable on a TV of the house. Browsers don't let us draw videos of archive.org: the player is
// behind the page's 3D picture instead, put exactly where the TV is, which has a hole there
import * as THREE from 'three';
import { createCableVideo, type Channel } from './cable';
import type { TvPlace } from './house';

// Of the player, before it's put in perspective
const PIXELS = 1280;

/**
 * The CSS transform of something `width` by `height` pixels, for it to be over a plane of 1 by 1 seen on a page.
 * `plane` is where that is in the world
 */
export function transformTo(
  plane: THREE.Matrix4,
  camera: THREE.Camera,
  page: { width: number; height: number },
  { width, height }: { width: number; height: number }
): THREE.Matrix4 {
  // From its pixels, the first one in the top left corner
  const fromPixels = new THREE.Matrix4().set(
    ...[1 / width, 0, 0, -0.5],
    ...[0, -1 / height, 0, 0.5],
    ...[0, 0, 1, 0],
    ...([0, 0, 0, 1] as [number, number, number, number])
  );
  const toPage = new THREE.Matrix4().set(
    ...[page.width / 2, 0, 0, page.width / 2],
    ...[0, -page.height / 2, 0, page.height / 2],
    ...[0, 0, 1, 0],
    ...([0, 0, 0, 1] as [number, number, number, number])
  );
  return toPage
    .multiply(camera.projectionMatrix)
    .multiply(camera.matrixWorldInverse)
    .multiply(plane)
    .multiply(fromPixels);
}

/** The canvas needs an alpha channel, and to be in front of the page's own background */
export function createCableScreen(canvas: HTMLCanvasElement) {
  const player = createCableVideo();
  const { video } = player;
  Object.assign(video.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    maxWidth: 'none',
    zIndex: '-1',
    transformOrigin: '0 0',
    objectFit: 'contain',
    background: 'black',
    visibility: 'hidden'
  });
  video.setAttribute('aria-hidden', 'true');
  canvas.before(video);

  const hole = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    // Nothing at all, instead of what's behind it. "Transparent" to be drawn after what dims the cinema
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      opacity: 0,
      transparent: true,
      blending: THREE.NoBlending,
      fog: false,
      toneMapped: false
    })
  );
  hole.raycast = () => {};
  hole.visible = false;
  let place: TvPlace | null = null;

  return {
    hole,
    /** On the TV that is at `newPlace`, null when there's none to see */
    update(newPlace: TvPlace | null, channel: Channel | undefined, volume: number) {
      place = channel ? newPlace : null;
      player.tune(place ? channel : undefined, volume);
      if (!place) return;
      const { x, y, z, rotationY, width, height } = place;
      const FRONT = 0.012;
      hole.position.set(x + FRONT * Math.sin(rotationY), y, z + FRONT * Math.cos(rotationY));
      hole.rotation.y = rotationY;
      hole.scale.set(width, height, 1);
      hole.updateMatrixWorld();
    },
    /** Right before the page is drawn, and only then: mirrors and photos can't show it */
    open(camera: THREE.Camera) {
      camera.updateMatrixWorld();
      const isInFront =
        place !== null && hole.worldToLocal(camera.getWorldPosition(new THREE.Vector3())).z > 0.05;
      hole.visible = isInFront && player.hasPicture();
      video.style.visibility = hole.visible ? 'visible' : 'hidden';
      if (!hole.visible || !place) return;
      const size = { width: PIXELS, height: (PIXELS * place.height) / place.width };
      const page = { width: canvas.clientWidth, height: canvas.clientHeight };
      const { elements } = transformTo(hole.matrixWorld, camera, page, size);
      video.style.width = `${size.width}px`;
      video.style.height = `${size.height}px`;
      video.style.transform = `matrix3d(${elements.join(',')})`;
    },
    close: () => (hole.visible = false),
    dispose() {
      player.dispose();
      hole.geometry.dispose();
      hole.material.dispose();
    }
  };
}
