import { expect, it } from 'vitest';
import { createGrowl } from './growl';
import { songAt, videoOf, type KaraokeNow } from './karaoke';

it('finds the video in any link to YouTube', () => {
  for (const link of [
    'https://www.youtube.com/watch?v=abc-DEF_123&t=12s',
    'youtube.com/watch?list=x&v=abc-DEF_123',
    ' https://youtu.be/abc-DEF_123?si=xyz ',
    'https://m.youtube.com/shorts/abc-DEF_123',
    'https://music.youtube.com/watch?v=abc-DEF_123'
  ]) {
    expect(videoOf(link)).toBe('abc-DEF_123');
  }
  for (const text of [
    '',
    'country roads',
    'https://evil.com/watch?v=abc-DEF_123',
    'youtu.be/x"y'
  ]) {
    expect(videoOf(text)).toBeNull();
  }
});

it('knows where the song is', () => {
  const karaoke = (is_playing: boolean): KaraokeNow => ({
    songs: [],
    playing: { at: 10, is_playing, changes: 1 },
    applause: 0,
    last: null,
    skip_in_ms: 0,
    receivedAt: 1000
  });
  expect(songAt(karaoke(true), 3500)).toBe(12.5);
  expect(songAt(karaoke(false), 3500)).toBe(10);
});

it('growls about an octave lower, and stays silent in silence', () => {
  const rate = 48_000;
  // On its own, like in the thread of the microphone
  const growl: ReturnType<typeof createGrowl> = new Function(`return (${createGrowl})`)()(rate);
  const crossings = (frequency: number) => {
    let count = 0;
    let before = 0;
    for (let i = 0; i < rate; i++) {
      const sample = growl(frequency && 0.2 * Math.sin((2 * Math.PI * frequency * i) / rate));
      expect(Math.abs(sample)).toBeLessThanOrEqual(1);
      if (before < 0 && sample >= 0) count++;
      before = sample;
    }
    return count;
  };
  expect(crossings(400) / 400).toBeGreaterThan(0.45);
  expect(crossings(400) / 400).toBeLessThan(0.7);
  crossings(0);
  expect(growl(0)).toBeCloseTo(0);
});
