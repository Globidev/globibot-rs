import { expect, it } from 'vitest';
import { PIN_CRATE } from './arena';
import { choreAt, DONER_PASS, RUBBISH_SPOTS, rubbishAt, type Chores } from './chores';
import { BED_SPOT, bedroomAreas, doorOf, inBedroom, inFrontOf, isNearBed } from './bedrooms';
import { layoutCity } from './city';
import { createErrand, homeOf, LOST_ITEMS, LOST_PLACES, pickCustomer, WASHERS } from './errands';
import { canStandOnFloors, isFurnitureAt } from './floors';
import { FLOATS, HOUSE_ZONES, HYDRANTS } from './house';
import { isInPool } from './pool';
import { findWay } from './way';

const areas = [...layoutCity([]).streets, ...bedroomAreas(0)];
type Point = { x: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const isFree = ({ x, z }: Point) => canStandOnFloors(areas, x, z) && !isFurnitureAt(x, z);
/** Where people can stand around */
const standsNear = (at: Point, reach: number) =>
  Array.from({ length: 24 * 8 }, (_, i) => {
    const [angle, far] = [(i % 24) * (Math.PI / 12), (reach * (1 + Math.floor(i / 24))) / 8.2];
    return { x: at.x + far * Math.cos(angle), z: at.z + far * Math.sin(angle) };
  }).filter(isFree);
const chores: Chores = {
  plates: 0,
  droppings: [],
  beds: [],
  rubbish: RUBBISH_SPOTS.map((_, i) => i),
  doners: 1,
  is_dog_bored: true,
  has_pins: true,
  lost: { item: 0, place: 0 },
  doing: [],
  helpers: []
};
const at = (position: Point, some = chores, dog: Point | null = null) =>
  choreAt(some, 1, position, null, false, dog);

it('can be started where people can stand, by one person each', () => {
  RUBBISH_SPOTS.forEach((spot, i) => {
    for (const seconds of [0, 7, 19, 31]) expect(isInPool(rubbishAt(i, seconds))).toBe(true);
    for (const float of FLOATS) expect(distance(float, spot), `${i}`).toBeGreaterThan(1.7);
    const kinds = standsNear(spot, 3.6).map((position) => at(position));
    expect(kinds, `${i}`).toContainEqual({ kind: 'rubbish', spot: i });
  });
  expect(standsNear(DONER_PASS, 1.5).map((p) => at(p))).toContainEqual({ kind: 'doner', to: null });
  expect(standsNear(PIN_CRATE, 1.9).map((p) => at(p))).toContainEqual({ kind: 'pins' });
  LOST_PLACES.forEach((place, i) => {
    expect([i, isFree(place)]).toEqual([i, true]);
    expect(at(place, { ...chores, lost: { item: 0, place: i } })).toEqual({ kind: 'lost' });
  });
  const dog = { x: 2.5, z: 12 };
  expect(at(dog, chores, dog)).toEqual({ kind: 'walk' });
  const doing: Chores['doing'] = [
    { id: 2, kind: 'walk' },
    { id: 3, kind: 'lost' },
    { id: 4, kind: 'doner', to: null },
    { id: 5, kind: 'pins' }
  ];
  expect(at(dog, { ...chores, doing }, dog)).toBeNull();
  expect(at(LOST_PLACES[0], { ...chores, doing })).toBeNull();
  // An older plugin has none of it
  const old: Chores = { plates: 0, droppings: [], beds: [], doing: [], helpers: [] };
  for (const place of [dog, LOST_PLACES[0], RUBBISH_SPOTS[0]])
    expect(at(place, old, dog)).toBeNull();
});

it('walks the dog past all the hydrants, which he can get to', () => {
  const errand = createErrand({ kind: 'walk' }, 0);
  const world = { own: HYDRANTS[0], people: [], lostItem: null };
  HYDRANTS.forEach((hydrant, i) => {
    const dog = findWay({ x: 0, z: 12 }, hydrant).at(-1)!;
    expect(distance(dog, hydrant)).toBeLessThan(1.5);
    const now = errand.update(20_000, { ...world, dog });
    expect([now.visited, now.goals.length]).toEqual([i + 1, HYDRANTS.length - i - 1]);
    expect(now.result).toBe(i === HYDRANTS.length - 1 ? 'done' : null);
  });
  const late = createErrand({ kind: 'walk' }, 0);
  expect(late.update(200_000, { ...world, dog: { x: 0, z: 0 } }).result).toBe('late');
});

it('brings a doner to someone who is not next to us', () => {
  const own = { x: 18, z: -8 };
  const dog = own;
  const people = [
    { id: 2, name: 'Next', x: 19, z: -8 },
    { id: 3, name: 'Far', x: 0, z: 4 },
    { id: null, name: 'Butler', x: 0, z: 12 }
  ];
  expect(pickCustomer(own, people)).toBe(3);
  expect(pickCustomer(own, people.slice(2))).toBeNull();
  const errand = createErrand({ kind: 'doner', to: 3 }, 0);
  expect(errand.update(1000, { own, dog, people, lostItem: null }).result).toBeNull();
  expect(errand.update(5000, { own: people[1], dog, people, lostItem: null }).result).toBe('done');
  expect(errand.update(5000, { own, dog, people: [], lostItem: null }).result).toBe('gone');
  // Who lives there, whoever is still there
  const other = createErrand({ kind: 'doner', to: null }, 0);
  const sal = { id: null, name: 'Sal', x: -16, z: 30 };
  expect(other.update(1000, { own, dog, people, lostItem: null }).text).toContain('Butler');
  expect(other.update(2000, { own, dog, people: [sal], lostItem: null }).text).toContain('Sal');
});

it('brings each lost thing back to a place that people can get to', () => {
  LOST_ITEMS.forEach((_, item) => {
    const home = homeOf(item);
    expect(HOUSE_ZONES).toContain(home);
    expect(isFree(home)).toBe(true);
    const errand = createErrand({ kind: 'lost' }, 0);
    const world = { own: home, dog: home, people: [], lostItem: item };
    // The plugin wouldn't believe it yet
    expect(errand.update(500, world).result).toBeNull();
    expect(errand.update(9000, world).result).toBe('done');
  });
});

it('takes the sheets to the laundry room, and back to the bed they are from', () => {
  expect(canStandOnFloors([...areas, ...bedroomAreas(4)], WASHERS.x, WASHERS.z)).toBe(true);
  expect(isFurnitureAt(WASHERS.x, WASHERS.z)).toBe(false);
  const world = (own: Point) => ({ own, dog: own, people: [], lostItem: null });
  const headboard = inBedroom(2, BED_SPOT);
  const bed = inFrontOf(headboard, 0, 2.6);
  expect(canStandOnFloors([...areas, ...bedroomAreas(4)], bed.x, bed.z)).toBe(true);
  for (const arePink of [false, true]) {
    const errand = createErrand({ kind: 'bed', number: 2 }, 0);
    const before = errand.update(5000, world(bed));
    expect([before.result, before.isAtWasher, before.sheets]).toEqual([null, false, 'dirty']);
    expect(errand.update(20_000, world(WASHERS)).isAtWasher).toBe(true);
    errand.wash(arePink);
    const after = errand.update(40_000, world(WASHERS));
    expect([after.result, after.isAtWasher]).toEqual([null, false]);
    expect(after.sheets).toBe(arePink ? 'pink' : 'clean');
    expect(errand.update(50_000, world(doorOf(2))).result).toBeNull();
    expect(errand.update(60_000, world(bed)).result).toBe('done');
  }
  // Not from behind the wall
  const errand = createErrand({ kind: 'bed', number: 2 }, 0);
  errand.wash(false);
  const { x, z, rotationY } = headboard;
  const behind = { x: x - 0.5 * Math.sin(rotationY), z: z - 0.5 * Math.cos(rotationY) };
  expect(isNearBed(2, behind)).toBe(true);
  expect(errand.update(60_000, world(behind)).result).toBeNull();
});
