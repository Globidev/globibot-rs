// What makes the lore museum shine: a mirror over its floor, and its surroundings on shiny things
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rect } from './city';
import { DETAILS_LAYER } from './furniture';
import type { Mirror } from './mirrors';

/** See-through, for the tiles under it. Stronger towards the horizon, like polished stone */
const SHADER = {
  name: 'FloorMirror',
  uniforms: {
    // Set by the reflector
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    strength: { value: 0 }
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vPosition;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float strength;
    varying vec4 vUv;
    varying vec3 vPosition;
    void main() {
      vec2 uv = vUv.xy / vUv.w;
      // A bit blurry
      vec3 sum = vec3(0.0);
      for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
          sum += texture2D(tDiffuse, uv + vec2(x, y) * 0.0022).rgb;
        }
      }
      float facing = abs(normalize(cameraPosition - vPosition).y);
      float share = 0.1 + 0.5 * pow(1.0 - facing, 3.0);
      // Already in the colors of the page
      gl_FragColor = vec4(sum / 9.0, share * strength);
    }`
};

/**
 * ponytail: a flag meant for headsets, to draw in the same color space as on the page. Otherwise
 * three.js looks for the shader of every material again when it changes: about 2 ms each time. If an
 * update of three.js drops it, pictures get darker: convert them in their shader then
 *
 * Pictures with `samples` stay black with it.
 */
export function usePageColors(picture: THREE.WebGLRenderTarget) {
  (picture as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  picture.texture.colorSpace = THREE.SRGBColorSpace;
}

/** Like glass that nothing is in front of when it's not strong */
const WALL_SHADER = {
  ...SHADER,
  name: 'WallMirror',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float strength;
    varying vec4 vUv;
    void main() {
      vec3 seen = texture2D(tDiffuse, vUv.xy / vUv.w).rgb;
      gl_FragColor = vec4(mix(vec3(0.42, 0.48, 0.53), seen * vec3(0.95, 0.98, 0.97), strength), 1.0);
    }`
};

/** Only draws its picture when it's told to */
function createReflector(geometry: THREE.BufferGeometry, shader: typeof SHADER) {
  const mirror = new Reflector(geometry, {
    shader,
    // The blur smooths edges already
    multisample: 0
    // Missing from its types
  }) as Reflector & { getReflectionCamera: (camera: THREE.Camera) => THREE.Camera };
  usePageColors(mirror.getRenderTarget());
  mirror.visible = false;
  // Clicks are for what's behind
  mirror.raycast = () => {};
  const drawPicture = mirror.onBeforeRender as unknown as (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ) => void;
  mirror.onBeforeRender = () => {};
  return { mirror, material: mirror.material as THREE.ShaderMaterial, drawPicture };
}

/** Floors are close to a multiple of this, see `MUSEUM_Z` */
const FLOORS_EVERY = 500;

/** Draws the scene once more in every frame it's visible in */
export function createFloorMirror() {
  const { mirror, material, drawPicture } = createReflector(new THREE.BufferGeometry(), SHADER);
  material.transparent = true;
  material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  // Between the floor and the carpets, far enough from both to not flicker in the distance
  mirror.position.y = 0.01;
  // Before names, bubbles and glass
  mirror.renderOrder = -2;
  mirror.frustumCulled = false;
  let covered: Rect[] = [];
  // Its shapes, seen from the middle of each floor. Graphics cards only keep about 7 digits: seen from
  // the house, those of the other floors are off by enough to flicker against what's 1 cm below or above
  const shapes = new Map<number, THREE.BufferGeometry>();
  function showAround({ z }: THREE.Vector3) {
    const middle = Math.round(z / FLOORS_EVERY) * FLOORS_EVERY;
    let shape = shapes.get(middle);
    if (!shape) {
      shape = mergeGeometries(
        covered.map(({ left, right, north, south }) =>
          new THREE.PlaneGeometry(right - left, south - north).translate(
            (left + right) / 2,
            middle - (north + south) / 2,
            0
          )
        )
      );
      shapes.set(middle, shape);
    }
    mirror.geometry = shape;
    mirror.position.z = middle;
  }
  function forget() {
    for (const shape of shapes.values()) shape.dispose();
    shapes.clear();
  }
  return {
    mirror,
    /** Over these rectangles, which don't overlap */
    cover(rects: Rect[]) {
      covered = rects;
      forget();
    },
    /**
     * Before the scene is drawn, not while it is like reflectors do: three.js would look for the
     * shader of every material again, twice in each frame
     */
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
      if (!mirror.visible || covered.length === 0) return;
      showAround(camera.position);
      camera.updateMatrixWorld();
      mirror.updateMatrixWorld();
      // A copy of ours, which also sees details and what's in our hand
      mirror.getReflectionCamera(camera).layers.set(0);
      drawPicture.call(mirror, renderer, scene, camera);
    },
    /** From 0 to 1 */
    setStrength(strength: number) {
      material.uniforms.strength.value = strength;
      mirror.visible = strength > 0.01;
    },
    setSize(width: number, height: number) {
      mirror.getRenderTarget().setSize(Math.ceil(width), Math.ceil(height));
    },
    dispose() {
      forget();
      mirror.dispose();
    }
  };
}

/**
 * There's one, which hangs wherever someone is close to a mirror: it draws the scene once more in
 * every frame it's seen in
 */
export function createWallMirror() {
  const { mirror, material, drawPicture } = createReflector(
    new THREE.PlaneGeometry(1, 1),
    WALL_SHADER
  );
  // The one on the floor is too blurry for it
  mirror.layers.set(DETAILS_LAYER);
  const view = new THREE.Frustum();
  return {
    mirror,
    /** `strength` is from 0 to 1 */
    hang({ x, y, z, rotationY, width, height }: Mirror, strength: number) {
      mirror.position.set(x, y, z);
      mirror.rotation.y = rotationY;
      mirror.scale.set(width, height, 1);
      mirror.updateMatrixWorld();
      material.uniforms.strength.value = strength;
    },
    isSeenBy(camera: THREE.Camera) {
      view.setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      );
      return view.intersectsObject(mirror);
    },
    /** Before the scene is drawn, see `createFloorMirror` */
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
      // Not what's in our hand: our character holds it already
      const { layers } = mirror.getReflectionCamera(camera);
      layers.set(0);
      layers.enable(DETAILS_LAYER);
      drawPicture.call(mirror, renderer, scene, camera);
    },
    setSize(width: number, height: number) {
      mirror.getRenderTarget().setSize(Math.ceil(width), Math.ceil(height));
    },
    dispose() {
      mirror.geometry.dispose();
      mirror.dispose();
    }
  };
}

/** What shiny things reflect: everything around a point, as it is now */
export function captureSurroundings(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  position: THREE.Vector3
): THREE.WebGLRenderTarget {
  const generator = new THREE.PMREMGenerator(renderer);
  const surroundings = generator.fromScene(scene, 0, 0.1, 100, { size: 256, position });
  generator.dispose();
  return surroundings;
}

export function makeShiny(object: THREE.Object3D, surroundings: THREE.Texture, intensity: number) {
  object.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const { material } = part;
    if (!(material instanceof THREE.MeshStandardMaterial)) return;
    material.envMap = surroundings;
    material.envMapIntensity = intensity;
    material.roughness = 0.12;
    material.needsUpdate = true;
  });
}
