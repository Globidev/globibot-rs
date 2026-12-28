import { expect, it } from 'vitest';
import { alongTrack, isOnTrack, onTrack, placeOnTrack, TRACK, TRACK_LENGTH } from './circuit';
import {
  bananaInTheWay,
  isShellBehind,
  itemAt,
  itemThatHits,
  throwFrom,
  type Item
} from './kart-items';

const thrown = (id: number, by: number, item: ReturnType<typeof throwFrom>): Item => ({
  id,
  by,
  ...item,
  age_ms: 0,
  thrownAt: 0
});

it('finds places along the track, and back', () => {
  expect(TRACK_LENGTH).toBeCloseTo(287, 0);
  for (let i = 0; i < 100; i++) {
    const place = { along: (i * TRACK_LENGTH) / 100, aside: (i % 7) - 3 };
    const at = alongTrack(place);
    const back = alongTrack(placeOnTrack(at));
    expect(Math.hypot(back.x - at.x, back.z - at.z)).toBeLessThan(0.3);
  }
});

it('moves shells along the track until they are gone', () => {
  for (let i = 0; i < 20; i++) {
    const { x, z, heading } = onTrack(i / 20);
    const at = { x: x + Math.cos(heading) * 3, z: z - Math.sin(heading) * 3 };
    const shell = thrown(1, 1, throwFrom('shell', at, heading));
    let last = itemAt(shell, 0)!;
    for (let now = 16; now <= 3000; now += 16) {
      const next = itemAt(shell, now)!;
      expect(isOnTrack(next)).toBe(true);
      expect(Math.hypot(next.x - last.x, next.z - last.z)).toBeLessThan(1.6);
      last = next;
    }
    expect(itemAt(shell, 3001)).toBeNull();
  }
});

it('hits who is ahead or drives over a banana, not who is next to it', () => {
  // The long straight, over the line
  const start = placeOnTrack(onTrack(0.88));
  const kart = (meters: number, aside = 0) => alongTrack({ along: start.along + meters, aside });
  const shell = thrown(1, 1, throwFrom('shell', kart(0), 0));
  /** When it gets who drives in front of it at full speed */
  const hitAt = (id: number, aside: number) => {
    for (let now = 16; now < 3000; now += 16) {
      const [from, to] = [now - 16, now].map((ms) => kart(20 + (ms / 1000) * 21, aside));
      if (itemThatHits([shell], id, { from, to }, now)) return now;
    }
    return null;
  };
  expect(hitAt(2, 0)).toBeGreaterThan(1000);
  expect(hitAt(2, 2.5)).toBeNull();
  expect(hitAt(1, 0)).toBeNull();
  expect(isShellBehind([shell], 2, kart(20), 0)).toBe(true);
  expect(isShellBehind([shell], 1, kart(20), 0)).toBe(false);
  expect(isShellBehind([shell], 2, kart(-5), 0)).toBe(false);

  // Dropped behind us, wherever we look, and whoever drops it isn't on it
  for (const point of TRACK.filter((_, i) => i % 20 === 0)) {
    for (const heading of [0, 2, 4]) {
      const banana = thrown(2, 1, throwFrom('banana', point, heading));
      expect(isOnTrack({ x: banana.x / 100, z: banana.z / 100 })).toBe(true);
      expect(itemThatHits([banana], 1, { from: point, to: point }, 0)).toBeUndefined();
    }
  }
  const banana = thrown(2, 2, throwFrom('banana', kart(32.2), kart(32.2).heading));
  // In one long frame, right over it
  expect(itemThatHits([banana], 1, { from: kart(26), to: kart(34) }, 0)).toBe(banana);
  expect(itemThatHits([banana], 1, { from: kart(26, 2), to: kart(34, 2) }, 0)).toBeUndefined();
  expect(bananaInTheWay([shell, banana], shell, 700, 900)).toBe(banana);
  expect(bananaInTheWay([shell, banana], shell, 100, 200)).toBeUndefined();
});
