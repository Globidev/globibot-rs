import { expect, it } from 'vitest';
import { rowsFor } from './rows';
import {
  bottomMargin,
  CONTROLS_BOTTOM,
  parseChannel,
  phoneBeside,
  phonePlayer,
  PLAYER_MARGINS,
  watchLayout
} from './tv';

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
    const {
      player: rect,
      chat,
      audience,
      ...layout
    } = watchLayout(width, height, {
      wantsChat,
      wantsTheater: false
    });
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

it('gives the player nearly the whole page in theater mode, with the rest beside it', () => {
  for (const [width, height] of [
    [1000, 640],
    [1920, 970],
    // Very wide
    [2560, 900]
  ]) {
    for (const wantsChat of [true, false]) {
      const layout = watchLayout(width, height, { wantsChat, wantsTheater: true });
      const { player, audience, chat, column } = layout;
      const usual = watchLayout(width, height, { wantsChat, wantsTheater: false }).player;
      expect(player.width).toBeGreaterThan(wantsChat ? usual.width : 0);
      expect(player.top).toBeGreaterThanOrEqual(0);
      expect(player.width / player.height).toBeCloseTo(16 / 9);
      expect(column!.left).toBeGreaterThanOrEqual(player.width);
      expect(audience.left).toBeGreaterThan(column!.left);
      expect(audience.left + audience.width).toBeLessThan(width);
      expect(audience.height).toBeGreaterThan(120);
      if (chat) expect(chat.top + chat.height).toBeLessThan(audience.top);
      if (chat) expect(chat.height).toBeGreaterThan(300);
    }
  }
  // The chat of the house is only there in theater mode
  for (const wantsTheater of [true, false]) {
    const options = { wantsChat: false, wantsHouseChat: true, wantsTheater };
    expect(watchLayout(1280, 720, options).chat !== null).toBe(wantsTheater);
  }
  // It would be smaller than Twitch wants
  expect(watchLayout(900, 640, { wantsChat: true, wantsTheater: true }).column).toBeNull();
});

it('seats everyone in as many rows as it takes for them to be big', () => {
  expect(rowsFor(11, 1200, 170).rows).toBe(1);
  expect(rowsFor(3, 336, 240).rows).toBe(1);
  expect(rowsFor(11, 336, 240).rows).toBe(2);
  expect(rowsFor(15, 336, 800).rows).toBeGreaterThan(2);
});

it('is as big on our phone as the players want, or not there', () => {
  // As wide as a small page
  expect(phonePlayer(390, 800, 90, 'house')).toEqual({ width: 370, height: 370 / (16 / 9) });
  expect(phonePlayer(390, 800, 90, 'twitch')).toBeNull();
  expect(phonePlayer(360, 640, 90, 'youtube')).toEqual({ width: 340, height: 200 });
  for (const [width, height] of [
    [900, 600],
    [1280, 720],
    [1920, 1080]
  ]) {
    expect(phonePlayer(width, height, 90, 'twitch')).toEqual({ width: 480, height: 300 });
    expect(phonePlayer(width, height, 90, 'youtube')).toEqual({ width: 480, height: 270 });
  }
  // A phone held on its side
  expect(phonePlayer(844, 390, 90, 'youtube')).toBeNull();
  expect(phonePlayer(844, 390, 90, 'house')?.height).toBeCloseTo(120);
  expect(phonePlayer(700, 250, 90, 'house')).toBeNull();
});

it('puts our phone next to the player or under it, never over it', () => {
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [900, 640],
    [390, 800],
    [480, 1000],
    [844, 390]
  ]) {
    for (const wantsTheater of [false, true]) {
      const options = { wantsChat: true, wantsTheater };
      const phone = phoneBeside(width, height, options);
      if (height === 390) {
        expect(phone).toBeNull();
        continue;
      }
      const { player } = watchLayout(width, height, options);
      const isBeside = phone!.left >= player.left + player.width;
      const isUnder = phone!.top >= player.top + player.height;
      expect([width, height, isBeside || isUnder]).toEqual([width, height, true]);
      expect(phone!.left + phone!.width).toBeLessThanOrEqual(width);
      expect(phone!.top + phone!.height).toBeLessThanOrEqual(height);
    }
  }
});
