import { describe, expect, it } from 'vitest';
import { createRide } from './elevator';
import {
  CABINS,
  cabinAt,
  canStandOnFloors,
  floorAt,
  inFrontOfCabin,
  isFurnitureAt,
  rideAt
} from './floors';
import {
  ARRIVAL,
  HOUSE,
  HOUSE_ZONES,
  loungeSeat,
  seatsOf,
  STUDIO,
  TERRACE,
  tvAt,
  tvOfSeat,
  TVS
} from './house';
import { layoutCity } from './city';

const { streets } = layoutCity([]);
const isFree = (x: number, z: number) => canStandOnFloors(streets, x, z) && !isFurnitureAt(x, z);

it('gives everyone their own seat in the house, then runs out', () => {
  const seats = TVS.flatMap((_, tv) => {
    const numbers = seatsOf(tv);
    expect(loungeSeat(numbers.at(-1)! + 1)).toBeNull();
    for (const seat of numbers) {
      expect(tvOfSeat(seat)).toBe(tv);
      // For whoever stands up to be able to sit down again
      const { x, z } = loungeSeat(seat)!;
      expect(tvAt(x, z)).toBe(tv);
    }
    return numbers;
  });
  const taken = seats.map((seat) => loungeSeat(seat)!);
  taken.forEach((seat, i) => {
    expect(seat.x > HOUSE.left && seat.x < STUDIO.right && seat.z > HOUSE.north).toBe(true);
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
  for (const seat of TVS.flatMap((_, tv) => seatsOf(tv))) {
    const { x, z } = loungeSeat(seat)!;
    expect(isNear(x, z, 1.5)).toBe(true);
  }
  // Into the elevator, and to the end of the terrace
  expect(isNear(CABINS.house.x, CABINS.house.z, 0.3)).toBe(true);
  expect(isNear(0, TERRACE.south - 1, 1)).toBe(true);
  // Not through its walls
  expect(isFree(CABINS.house.x - 1.5, CABINS.house.z)).toBe(false);
});

describe('the elevator', () => {
  type Rider = { ride: ReturnType<typeof createRide>; at: { x: number; z: number } };
  const step = (people: Rider[]) =>
    people.forEach(({ ride, at }, i) =>
      ride.update(
        0.05,
        at,
        people
          .filter((_, k) => k !== i)
          .map((other) => ({ ...other.at, goingTo: other.ride.goingTo }))
      )
    );

  it('takes everyone in it to the floor someone picks, and nobody else', () => {
    const { house, bedrooms } = CABINS;
    const people: Rider[] = [
      { ride: createRide(), at: { ...house } },
      { ride: createRide(), at: { x: house.x + 1, z: house.z } },
      // Comes in once they left
      { ride: createRide(), at: { x: house.x, z: house.z + 4 } },
      // On another floor
      { ride: createRide(), at: { ...bedrooms } }
    ];
    for (let i = 0; i < 40; i++) step(people);
    // It waits for a button, and not the one of this floor
    people[0].ride.press(people[0].at, 'house');
    expect(people[0].ride.isShut(people[0].at)).toBe(false);
    people[0].ride.press(people[0].at, 'museum');
    expect(people[0].ride.isShut(people[0].at)).toBe(true);

    let secondsTogether = 0;
    for (let i = 0; i < 200; i++) {
      if (i === 40) people[2].at.z = house.z;
      step(people);
      const isTogether = people.slice(0, 2).every(({ at }) => rideAt(at)?.to === 'museum');
      if (isTogether) secondsTogether += 0.05;
      for (const { at } of people.slice(0, 3)) {
        expect(canStandOnFloors(streets, at.x, at.z)).toBe(true);
      }
    }
    expect(secondsTogether).toBeGreaterThan(2);
    for (const { at, ride } of people.slice(0, 3)) {
      expect(cabinAt(at)).toBe('museum');
      expect(floorAt(at)).toBe('museum');
      expect(ride.isShut(at)).toBe(false);
    }
    expect(cabinAt(people[3].at)).toBe('bedrooms');
    // Where they were in it
    expect(people[1].at.x - people[0].at.x).toBeCloseTo(1);
    const { x, z } = inFrontOfCabin('museum');
    expect(isFree(x, z)).toBe(true);
  });
});
