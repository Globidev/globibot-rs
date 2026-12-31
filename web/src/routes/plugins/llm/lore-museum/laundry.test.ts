import { expect, it } from 'vitest';
import { catchAt, createDrum, HATCH, isPink, placeOf, RED_SOCKS, redLeft, turn } from './laundry';

it('lets the keyboard catch all red socks in time, at the hatch', () => {
  for (const luck of [0, 0.3, 0.6, 0.99]) {
    const drum = createDrum(() => luck);
    let seconds = 0;
    for (; redLeft(drum) > 0 && seconds < 60; seconds += 1 / 60) {
      turn(drum, 1 / 60);
      const isThere = drum.socks.some((sock) => {
        const { x, y } = placeOf(sock, drum);
        const away = Math.hypot(x - HATCH.x, y - HATCH.y);
        return sock.isRed && !sock.isOut && away < HATCH.reach;
      });
      if (isThere) expect(catchAt(drum, HATCH, HATCH.reach)).toBe('caught');
    }
    expect(redLeft(drum), `${luck}`).toBe(0);
    expect(isPink(drum), `${luck}`).toBe(false);
  }
});

it('turns everything pink when nobody does anything, sooner with the wrong socks', () => {
  const drum = createDrum(() => 0.5);
  expect(catchAt(drum, { x: 5, y: 5 })).toBe('missed');
  const other = drum.socks.find(({ isRed }) => !isRed)!;
  other.far = 0.95;
  const before = drum.pink;
  expect(catchAt(drum, placeOf(other, drum), 0.01)).toBe('wrong');
  expect(drum.pink).toBeGreaterThan(before);
  expect(redLeft(drum)).toBe(RED_SOCKS);
  turn(drum, 30);
  expect(isPink(drum)).toBe(true);
});
