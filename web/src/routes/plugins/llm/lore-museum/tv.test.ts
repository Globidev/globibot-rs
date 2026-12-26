import { expect, it } from 'vitest';
import { bottomMargin, CONTROLS_BOTTOM, parseChannel, PLAYER_MARGINS, watchLayout } from './tv';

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
  for (const [width, height, wantsChat, fits, hasChat] of [
    [1000, 640, false, true, false],
    [1000, 640, true, true, true],
    [1920, 1080, true, true, true],
    // Only the player
    [800, 640, true, true, false],
    [390, 800, true, false, false],
    [800, 380, true, false, false]
  ] as const) {
    const { player: rect, chat, audience, ...layout } = watchLayout(width, height, wantsChat);
    expect(layout.fits).toBe(fits);
    expect(chat !== null).toBe(hasChat);
    if (chat) expect(rect.left + rect.width).toBeLessThan(chat.left);
    expect(rect.width / rect.height).toBeCloseTo(16 / 9);
    expect(rect.left).toBeGreaterThanOrEqual(PLAYER_MARGINS.side);
    if (fits) {
      expect(rect.top).toBeGreaterThanOrEqual(PLAYER_MARGINS.top);
      expect(rect.top + rect.height).toBeLessThanOrEqual(height - bottomMargin(height) + 0.01);
      expect(audience.top).toBeGreaterThan(rect.top + rect.height);
      expect(audience.height).toBeGreaterThan(80);
      expect(audience.top + audience.height).toBeLessThan(height - CONTROLS_BOTTOM);
    }
  }
});
