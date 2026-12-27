import { expect, it } from 'vitest';
import { GAMES, HEIGHT, WIDTH } from './arcade-games';

const FRAME = 1 / 60;

it.each(GAMES)('$name ends when nobody plays, and rewards who plays well', ({ create }) => {
  const nothing = create(() => {});
  let seconds = 0;
  // In a corner, where nothing happens
  for (; !nothing.isOver && seconds < 120; seconds += FRAME) {
    nothing.update(FRAME, { x: 0, y: HEIGHT, isPressed: false });
  }
  expect(nothing.isOver).toBe(true);

  const sounds = new Set<string>();
  const well = create((sound) => sounds.add(sound));
  for (let i = 0; i < 60 * 60 && !well.isOver; i++) {
    const at = well.hint();
    // Not faster than a hand
    const isPressed = at !== null && i % 15 === 0;
    well.update(FRAME, { x: at?.x ?? WIDTH / 2, y: at?.y ?? 0, isPressed });
  }
  expect(well.score).toBeGreaterThan(nothing.score + 15);
  expect(sounds).toContain('good');
});
