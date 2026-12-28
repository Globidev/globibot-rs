import { expect, it } from 'vitest';
import { afterShot, placeOf, targetAt, type RangeNow, type Shooter, type Target } from './shooting';
import { AIM_Z } from './shooting-gallery';

const target = (kind: Target['kind'], slot = 0): Target => ({
  kind,
  at_ms: 1000,
  for_ms: 2000,
  slot,
  hit_by: null
});
const eye = { x: 0.7, y: 1.85, z: 1.3 };
/** Where to aim to hit what's at `at` */
const towards = (at: { x: number; y: number; z: number }) => {
  const share = (AIM_Z - eye.z) / (at.z - eye.z);
  return { x: eye.x + (at.x - eye.x) * share, y: eye.y + (at.y - eye.y) * share, z: AIM_Z };
};

it('hits what is in the line, wherever it is, while it is there', () => {
  for (const kind of ['duck', 'bullseye', 'doner', 'pigeon'] as const) {
    for (const slot of [0, 1]) {
      const targets = [target(kind, slot)];
      const at = towards(placeOf(targets[0], 700)!);
      expect(targetAt(targets, 1700, eye, at)).toBe(0);
      expect(targetAt(targets, 1700, eye, { ...at, x: at.x + 0.6 })).toBeNull();
      expect(targetAt(targets, 999, eye, at)).toBeNull();
      expect(targetAt(targets, 3001, eye, at)).toBeNull();
      expect(targetAt([{ ...targets[0], hit_by: 4 }], 1700, eye, at)).toBeNull();
    }
  }
});

it('hits the closest one first', () => {
  const targets = [target('duck', 1), target('duck', 0)];
  const [back, front] = targets.map((each) => placeOf(each, 1000)!);
  // Both are in the middle, one behind the other
  expect(front.z).toBeGreaterThan(back.z);
  const above = {
    ...eye,
    x: 0,
    y: back.y + ((back.y - front.y) * (eye.z - back.z)) / (back.z - front.z)
  };
  expect(targetAt(targets, 2000, above, { x: 0, y: front.y, z: front.z })).toBe(1);
});

it('keeps who hit what', () => {
  const shooter = { id: 7, score: 0 } as Shooter;
  const range = { shooters: [shooter], targets: [target('duck')] } as unknown as RangeNow;
  const shot = { shooter: { ...shooter, score: 10 }, target: 0, points: 10, at: [0, 0] } as const;
  const after = afterShot(range, { ...shot, at: [0, 0] });
  expect([after.shooters[0].score, after.targets[0].hit_by]).toEqual([10, 7]);
  expect(range.targets[0].hit_by).toBeNull();
});
