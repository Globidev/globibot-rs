import * as THREE from 'three';
import { canvasTexture, newCanvas } from './furniture';
import { TVS } from './house';

const FADE_SECONDS = 1.5;
// Of what's behind the audience
const DARKNESS = 0.82;
const THEATER_DARKNESS = 0.97;
// How much is left of the light on the audience
const AMBIENT = 0.22;
const GLOW = 2.4;

/**
 * Turns the lights down around a TV. Its glow only looks like it follows the stream: pages can't
 * see what Twitch's player shows
 */
export function createCinemaLights(
  sky: THREE.HemisphereLight,
  sun: THREE.DirectionalLight,
  lamps: THREE.PointLight[]
) {
  const usual = {
    sky: sky.intensity,
    sun: sun.intensity,
    sunColor: sun.color.clone(),
    from: sun.position.clone(),
    lamps: lamps.map(({ intensity }) => intensity)
  };
  // From the TV, a bit above everyone's head
  const fromTv = new THREE.Vector3(0, 0.6, -1);

  const group = new THREE.Group();
  group.visible = false;
  // Right in front of the wall: also for signs, that no light changes
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 20),
    new THREE.MeshBasicMaterial({ color: 0x05030a, transparent: true, depthWrite: false })
  );
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(TVS[0].width * 2, TVS[0].height * 2.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  for (const [i, mesh] of [shade, glow].entries()) {
    mesh.raycast = () => {};
    mesh.renderOrder = i - 2;
    group.add(mesh);
  }

  const color = new THREE.Color();
  let darkness = 0;
  let time = 0;

  return {
    group,
    /** `tv` is the one that's watched, from `eye` */
    update(
      seconds: number,
      {
        isDark,
        isTheater,
        tv,
        eye,
        isStill
      }: {
        isDark: boolean;
        isTheater: boolean;
        tv: { x: number; y: number; z: number };
        eye: THREE.Vector3;
        isStill: boolean;
      }
    ) {
      const before = darkness;
      const change = isStill ? 1 : seconds / FADE_SECONDS;
      darkness = THREE.MathUtils.clamp(darkness + (isDark ? change : -change), 0, 1);
      if (darkness === 0 && before === 0) return;
      if (!isStill) time += seconds;

      const share = THREE.MathUtils.smoothstep(darkness, 0, 1);
      // Slow waves that never quite repeat, like scenes that change
      const flicker =
        0.8 + 0.2 * Math.sin(time * 0.9) * Math.sin(time * 2.3 + 1) + 0.06 * Math.sin(time * 5.1);
      color.setHSL(0.68 + 0.09 * Math.sin(time * 0.31), 0.65, 0.66);

      group.visible = darkness > 0;
      shade.material.opacity = (isTheater ? THEATER_DARKNESS : DARKNESS) * share;
      shade.position.set(eye.x, eye.y, tv.z + 0.12);
      glow.material.opacity = (isTheater ? 0.25 : 0.55) * share * flicker;
      glow.material.color.copy(color);
      glow.position.set(tv.x, tv.y, tv.z + 0.13);

      sky.intensity = THREE.MathUtils.lerp(usual.sky, usual.sky * AMBIENT, share);
      lamps.forEach((lamp, i) => {
        lamp.intensity = usual.lamps[i] * (1 - 0.85 * share);
      });
      sun.intensity = THREE.MathUtils.lerp(usual.sun, GLOW * flicker, share);
      sun.color.lerpColors(usual.sunColor, color, share);
      sun.position.lerpVectors(usual.from, fromTv, share);
    },
    dispose() {
      for (const mesh of [shade, glow]) {
        mesh.geometry.dispose();
        mesh.material.map?.dispose();
        mesh.material.dispose();
      }
    }
  };
}

function glowTexture(): THREE.Texture {
  const { canvas, context } = newCanvas(256, 256);
  const gradient = context.createRadialGradient(128, 128, 40, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return canvasTexture(canvas);
}
