import { expect, it } from 'vitest';
import { ARENA_ZONES } from './arena';
import { inBedroom, type Bedroom } from './bedrooms';
import { layoutCity } from './city';
import { CABINS, FLOORS, floorAt, RIDES } from './floors';
import type { Door } from './furniture';
import { HOUSE_ZONES } from './house';
import { LASER_Z } from './laser-hall';
import { MALL_ZONES } from './mall';
import { closestFirst, onPlans, placeName, planOf, turnMap, wayTo, type Rooms } from './minimap';
import { SHARED_ZONES } from './shared-rooms';

const member = { user_id: '1', username: 'Zelda', avatar_url: null };
const doors = ['1', '2'].map((userId) => ({
  userId,
  member: { ...member, user_id: userId },
  factCount: 3,
  pendingCount: 0,
  emojis: []
})) as unknown as Door[];
const rooms: Rooms = {
  doors,
  city: layoutCity(doors),
  bedrooms: { 3: { member, name: '', choices: [] } as unknown as Bedroom }
};
// Of the train, from the house
const TRAIN_RIDE = { x: 500, z: 2000 };
const middleOf = (number: number) => inBedroom(number, { x: 0, y: 0, z: -3, rotationY: 0 });

it('says where people are', () => {
  for (const [floor, zones] of [
    ['The house', HOUSE_ZONES],
    ['The Arena', ARENA_ZONES],
    ['The mall', MALL_ZONES],
    ['Bedrooms', SHARED_ZONES]
  ] as const) {
    for (const zone of zones) expect(placeName(zone, rooms)).toBe(`${floor}, ${zone.name}`);
  }
  expect(placeName(middleOf(3), rooms)).toBe('Bedrooms, room of Zelda');
  expect(placeName(middleOf(4), rooms)).toBe('Bedrooms, a free room');
  const { left, right, north, south } = rooms.city.rooms[1];
  const inside = { x: (left + right) / 2, z: (north + south) / 2 };
  expect(placeName(inside, rooms)).toBe('Museum of Lore, room of Zelda');
  expect(wayTo(inside, rooms)).toEqual({ userId: '2' });
  expect(placeName(RIDES[0], rooms)).toBe('On the way to another floor');
});

it('goes next to people, or into the bedroom they are in', () => {
  expect(wayTo(middleOf(3), rooms)).toEqual({ bedroom: 3 });
  expect(wayTo({ x: 2, z: 5 }, rooms)).toMatchObject({ zone: { x: 2, yaw: 0 } });
  expect(wayTo(RIDES[0], rooms)).toBeNull();
});

it('shows who is in a place without a plan in front of it', () => {
  const own = { x: 0, z: 0 };
  const players = [1, 2, 3].map((x) => ({ x, z: LASER_Z }));
  const [us, walker, rider, onTrain, ...queue] = onPlans([
    own,
    own,
    RIDES[0],
    TRAIN_RIDE,
    ...players
  ]);
  expect([us, walker]).toEqual([own, own]);
  expect(rider).toMatchObject(CABINS[RIDES[0].to]);
  expect(floorAt(onTrain)).toBe('mall');
  expect(queue.map(floorAt)).toEqual(['arena', 'arena', 'arena']);
  expect(new Set(queue.map(({ x, z }) => `${x} ${z}`)).size).toBe(3);
  // But the ones who play see where the others are, and nobody travels into a round
  expect(onPlans(players)).toEqual(players);
  expect(placeName(players[0], rooms)).toBe('Laser tag');
  expect(wayTo(players[0], rooms)).toEqual({
    zone: ARENA_ZONES.find((z) => z.name === 'Laser tag')
  });
});

it('lists the closest people first, then the other floors', () => {
  const people = [MALL_ZONES[0], { x: 10, z: 0 }, { x: 1, z: 0 }];
  expect(closestFirst({ x: 0, z: 0 }, people)).toEqual([people[2], people[1], people[0]]);
});

it('draws every floor where it is', () => {
  for (const floor of FLOORS) {
    const { shapes, labels } = planOf(floor, rooms);
    expect(shapes.length).toBeGreaterThan(0);
    for (const label of labels) expect(floorAt(label)).toBe(floor);
  }
});

it('turns the map with what is in front of us at the top', () => {
  const own = { x: 4, z: -7, yaw: 0.8 };
  const [turn, zoom, x, z] = /^rotate\((.+)rad\) scale\((.+)\) translate\((.+)px, (.+)px\)$/
    .exec(turnMap(own, 5))!
    .slice(1)
    .map(Number);
  // As browsers do it: the last one first
  const onMap = (at: { x: number; z: number }) => {
    const [dx, dz] = [(at.x + x) * zoom, (at.z + z) * zoom];
    return [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)];
  };
  expect(Math.hypot(...onMap(own))).toBeCloseTo(0);
  // Characters look towards -z, and turn to the left
  const ahead = onMap({ x: own.x - Math.sin(own.yaw), z: own.z - Math.cos(own.yaw) });
  expect(ahead[0]).toBeCloseTo(0);
  expect(ahead[1]).toBeCloseTo(-5);
});
