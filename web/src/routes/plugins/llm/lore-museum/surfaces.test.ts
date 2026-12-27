import * as THREE from 'three';
import { expect, it } from 'vitest';
import { madeOf, setSurface, surfaceMaterial, surfaceOf } from './surfaces';

it('covers things in meters, with the grain along them', () => {
  // A post, 2.6 m high: wood repeats every 1.3 m
  const post = setSurface(new THREE.BoxGeometry(0.1, 2.6, 0.1), 'wood');
  const { surface } = post.attributes;
  const span = (get: (i: number) => number) => {
    const values = Array.from({ length: 4 }, (_, i) => get(i));
    return Math.max(...values) - Math.min(...values);
  };
  expect(span((i) => surface.getX(i))).toBeCloseTo(2);
  expect(span((i) => surface.getY(i))).toBeCloseTo(0.1 / 1.3);
});

it('knows what colors are made of, and is told about the others', () => {
  const part = new THREE.Mesh();
  const chosen = new THREE.Color(0x33466b);
  expect(surfaceOf(part, chosen)).toBe('plain');
  madeOf('plaster', [part]);
  expect(surfaceOf(part, chosen)).toBe('plaster');
  expect(surfaceOf(part, new THREE.Color(0x8b5e34))).toBe('wood');
});

it('finds where to add itself in the shader of three.js', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  const material = surfaceMaterial({});
  material.onBeforeCompile(shader as never, null as never);
  expect(shader.vertexShader).toContain('vLayer = surface.z');
  for (const added of ['made.r', 'made.g', 'made.b'])
    expect(shader.fragmentShader).toContain(added);
});
