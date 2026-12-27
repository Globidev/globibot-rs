import { expect, it } from 'vitest';
import { createRide } from './elevator';
import {
  CABINS,
  cabinAt,
  canStandOnFloors,
  floorAt,
  inFrontOfCabin,
  isFurnitureAt,
  ridingTo,
  SHAFTS
} from './floors';
import { ARRIVAL, HOUSE, HOUSE_ZONES, loungeSeat, SEAT_COUNT, TERRACE } from './house';
import { layoutCity } from './city';

const { streets } = layoutCity([]);
const isFree = (x: number, z: number) => canStandOnFloors(streets, x, z) && !isFurnitureAt(x, z);

it('gives everyone their own seat in the house, then runs out', () => {
  const seats = Array.from({ length: SEAT_COUNT + 1 }, (_, i) => loungeSeat(i));
  expect(seats[SEAT_COUNT]).toBeNull();
  const taken = seats.slice(0, SEAT_COUNT).map((spot) => spot!);
  taken.forEach((seat, i) => {
    expect(seat.x > HOUSE.left && seat.x < HOUSE.right && seat.z > HOUSE.north).toBe(true);
    const others = taken.slice(i + 1).map(({ x, z }) => Math.hypot(x - seat.x, z - seat.z));
    expect(Math.min(...others)).toBeGreaterThan(0.89);
  });
});

it('lets people walk from the entrance to every part of the house', () => {
  // Everywhere that can be reached, in steps of 25 cm
  const key = (x: number, z: number) => `${x},${z}`;
  const reached = new Set([key(ARRIVAL.x, ARRIVAL.z)]);
  const next = [ARRIVAL];
  for (let at = next.pop(); at; at = next.pop()) {
    for (const [dx, dz] of [
      [0.25, 0],
      [-0.25, 0],
      [0, 0.25],
      [0, -0.25]
    ]) {
      const to = { x: at.x + dx, z: at.z + dz };
      if (reached.has(key(to.x, to.z)) || !isFree(to.x, to.z)) continue;
      reached.add(key(to.x, to.z));
      next.push(to);
    }
  }
  const isNear = (x: number, z: number, distance: number) =>
    [...reached].some((point) => {
      const [px, pz] = point.split(',').map(Number);
      return Math.hypot(px - x, pz - z) < distance;
    });
  for (const { x, z } of HOUSE_ZONES) expect(isNear(x, z, 4)).toBe(true);
  for (let seat = 0; seat < SEAT_COUNT; seat++) {
    const { x, z } = loungeSeat(seat)!;
    expect(isNear(x, z, 1.5)).toBe(true);
  }
  // Into the elevator, and to the end of the terrace
  expect(isNear(CABINS.house.x, CABINS.house.z, 0.3)).toBe(true);
  expect(isNear(0, TERRACE.south - 1, 1)).toBe(true);
  // Not through its walls
  expect(isFree(CABINS.house.x - 1.5, CABINS.house.z)).toBe(false);
});

it('takes people to the other floor together, and lets them out', () => {
  const people = [
    { ride: createRide(), at: { ...CABINS.house } },
    // Comes in a second later
    { ride: createRide(), at: { x: CABINS.house.x + 1, z: CABINS.house.z + 4 } }
  ];
  let secondsTogether = 0;
  for (let time = 0; time < 12; time += 0.05) {
    if (Math.abs(time - 1) < 0.001) people[1].at.z = CABINS.house.z;
    people.forEach(({ ride, at }, i) => ride.update(0.05, at, [people[1 - i].at]));
    if (people.every(({ at }) => ridingTo(at) === 'museum')) secondsTogether += 0.05;
    for (const { at } of people) expect(canStandOnFloors(streets, at.x, at.z)).toBe(true);
  }
  expect(secondsTogether).toBeGreaterThan(2);
  for (const { at, ride } of people) {
    expect(floorAt(at)).toBe('museum');
    expect(cabinAt(at)).toBe('museum');
    // It waits for them to leave before it takes them back
    expect(ride.isShut(at)).toBe(false);
  }
  // Where they were in it
  expect(people[1].at.x - people[0].at.x).toBeCloseTo(1);
  const { x, z } = inFrontOfCabin('museum');
  expect(isFree(x, z)).toBe(true);
  expect(floorAt(SHAFTS.museum)).toBeNull();
});
