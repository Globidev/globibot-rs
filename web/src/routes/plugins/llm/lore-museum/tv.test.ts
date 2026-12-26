import { expect, it } from 'vitest';
import { parseChannel, PLAYER_MARGINS, playerRect } from './tv';

it('reads the names and the links of channels', () => {
  for (const text of [
    'Some_Channel1',
    ' https://www.twitch.tv/some_channel1 ',
    'twitch.tv/some_channel1/?referrer=raid'
  ]) {
    expect(parseChannel(text)).toBe('some_channel1');
  }
  for (const text of ['', 'two words', 'https://example.com/some', 'a'.repeat(26), 'x&parent=y']) {
    expect(parseChannel(text)).toBeNull();
  }
});

it('leaves room around the player, and only plays when Twitch would', () => {
  for (const [width, height, fits] of [
    [1000, 640, true],
    [1920, 1080, true],
    [390, 800, false],
    [800, 380, false]
  ] as const) {
    const rect = playerRect(width, height);
    expect(rect.fits).toBe(fits);
    expect(rect.width / rect.height).toBeCloseTo(16 / 9);
    expect(rect.left).toBeGreaterThanOrEqual(PLAYER_MARGINS.side);
    if (fits) {
      expect(rect.top).toBeGreaterThanOrEqual(PLAYER_MARGINS.top);
      expect(rect.top + rect.height).toBeLessThanOrEqual(height - PLAYER_MARGINS.bottom + 0.01);
    }
  }
});
