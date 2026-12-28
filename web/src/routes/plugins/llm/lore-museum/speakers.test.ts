import { expect, it } from 'vitest';
import { BEDROOM, BEDROOM_DOOR, doorOf, doorIn, SHARED_WIDTH, WINGS } from './bedrooms';
import { ART_SPOTS } from './city';
import { FLOORS, floorAt, isFurnitureAt } from './floors';
import type { Spot } from './geometry';
import {
  HOUSE,
  KITCHEN_DOOR,
  MUSIC_DOOR,
  SPEAKER_POLES,
  TERRACE_DOOR,
  TVS,
  WHITEBOARD
} from './house';
import { sizeOf, SPEAKER, SPEAKERS } from './speakers';
import { GALLERY_SPOTS } from './starboard';

it('has some on every floor, above the heads of people', () => {
  for (const floor of FLOORS)
    expect(SPEAKERS.filter((at) => floorAt(at) === floor).length).toBeGreaterThan(2);
  for (const at of SPEAKERS) expect(at.y - (sizeOf(at) * SPEAKER.height) / 2).toBeGreaterThan(2);
  for (const { x, z } of SPEAKER_POLES) expect(isFurnitureAt(x, z)).toBe(true);
});

it('hangs them on nothing that is on a wall already, nor in a door', () => {
  const WEST = Math.PI / 2;
  const door = (x: number, z: number, rotationY: number, width: number, height: number) => ({
    at: { x, y: height / 2, z, rotationY },
    width,
    height
  });
  const middle = ({ north, south }: { north: number; south: number }) => (north + south) / 2;
  const taken: { at: Spot; width: number; height: number }[] = [
    ...TVS.map(({ place }) => ({ at: place, width: place.width, height: place.height })),
    ...GALLERY_SPOTS.map((at) => ({ at, width: 2, height: 1.7 })),
    ...ART_SPOTS.map((at) => ({ at, width: at.width + 0.24, height: 2.4 })),
    { at: { ...WHITEBOARD, rotationY: -WEST }, width: WHITEBOARD.width, height: WHITEBOARD.height },
    door(0, HOUSE.south, 0, TERRACE_DOOR.right - TERRACE_DOOR.left, 3.4),
    door(HOUSE.right, middle(KITCHEN_DOOR), WEST, 3.5, KITCHEN_DOOR.height),
    door(HOUSE.left, middle(MUSIC_DOOR), WEST, MUSIC_DOOR.south - MUSIC_DOOR.north, 5.2),
    ...[
      ...WINGS.flatMap((_, wing) => [-1, 1].map((side) => doorIn(wing, side, SHARED_WIDTH / 2))),
      ...Array.from({ length: 6 }, (_, number) => doorOf(number))
    ].map(({ x, z, rotationY }) => door(x, z, rotationY, BEDROOM_DOOR.width, BEDROOM_DOOR.height)),
    // The corridors, open up to the ceiling
    ...WINGS.map(({ spot: { x, z, rotationY } }) => door(x, z, rotationY, 5, BEDROOM.height))
  ];
  for (const speaker of SPEAKERS) {
    const size = sizeOf(speaker);
    const over = taken.filter(({ at, width, height }) => {
      const [dx, dz] = [speaker.x - at.x, speaker.z - at.z];
      const across = dx * Math.cos(at.rotationY) - dz * Math.sin(at.rotationY);
      const along = dx * Math.sin(at.rotationY) + dz * Math.cos(at.rotationY);
      return (
        Math.abs(along) < 0.4 &&
        Math.abs(across) < (width + size * SPEAKER.width) / 2 &&
        Math.abs(speaker.y - at.y) < (height + size * SPEAKER.height) / 2
      );
    });
    expect([speaker, over]).toEqual([speaker, []]);
  }
});
