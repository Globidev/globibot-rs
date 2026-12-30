import * as THREE from 'three';
import { expect, it } from 'vitest';
import { HOUSE, HOUSE_HEIGHT, HOUSE_ZONES } from './house';
import { createLamps } from './house-shell';
import { dotOf, isNearLavaLamp, LAVA_LAMP, loungeShare } from './mood';

it('changes the lights of the lounge, not of the other rooms', () => {
  const shares = Object.fromEntries(HOUSE_ZONES.map(({ name, x, z }) => [name, loungeShare(x, z)]));
  expect(shares).toMatchObject({ Cinema: 1, 'Dance floor': 1 });
  for (const name of ['LAN party', 'Arcade', 'Karaoke', 'Doner', 'Kitchen', 'Terrace', 'Pool']) {
    expect(shares[name], name).toBe(0);
  }
});

it('moves the lamps of the cinema and of the entrance', () => {
  const [cinema, entrance] = [0, 6].map((i) => createLamps()[i].position);
  expect([cinema.x, cinema.z, entrance.x, entrance.z]).toEqual([0, -6, 0, 9]);
});

it('has its lava lamp in reach of the couches', () => {
  expect(isNearLavaLamp(LAVA_LAMP.x + 1, LAVA_LAMP.z + 1.5)).toBe(true);
  expect(isNearLavaLamp(0, 4)).toBe(false);
});

it('throws the dots of the disco ball on the floor, the ceiling and the wall of the TV', () => {
  const at = (...direction: [number, number, number]) =>
    dotOf(new THREE.Vector3(...direction).normalize())?.at;
  expect(at(0, -1, 0.01)!.y).toBeCloseTo(0.07);
  expect(at(0, 1, 0.01)!.y).toBeCloseTo(HOUSE_HEIGHT - 0.04);
  expect(at(0, 0, -1)!.z).toBeCloseTo(HOUSE.north + 0.16);
  // To the arcade
  expect(at(-1, -0.05, 0)).toBeUndefined();
});
