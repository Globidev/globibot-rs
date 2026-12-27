import { expect, it } from 'vitest';
import { clipOf, clipSong, slugTitle, type ClipsNow } from './clips';
import { parseChannel } from './tv';

it('finds the clip or the video in links', () => {
  const twitch = { site: 'twitch', video: 'FunnyCat-a_1' };
  for (const [link, clip] of [
    ['https://clips.twitch.tv/FunnyCat-a_1', twitch],
    ['https://www.twitch.tv/some_channel/clip/FunnyCat-a_1?filter=clips&range=7d', twitch],
    [' m.twitch.tv/some_channel/clip/FunnyCat-a_1/ ', twitch],
    ['https://youtu.be/abc-DEF_123', { site: 'youtube', video: 'abc-DEF_123' }]
  ] as const) {
    expect(clipOf(link)).toEqual(clip);
    // Channels go through the same input
    expect(parseChannel(link)).toBeNull();
  }
  for (const text of [
    '',
    'some_channel',
    'https://www.twitch.tv/some_channel',
    'https://www.twitch.tv/videos/123',
    'https://clips.twitch.tv/a"b',
    'https://evil.com/clips.twitch.tv/FunnyCat'
  ]) {
    expect(clipOf(text)).toBeNull();
  }
  expect(slugTitle('FunnyCatDance-x8d')).toBe('Funny Cat Dance');
});

it('waits for the start, then follows', () => {
  const clips = { playing: { at: -3 }, receivedAt: 1000 } as ClipsNow;
  expect(clipSong(clips, 2000)?.playing).toBeNull();
  expect(clipSong(clips, 6000)).toMatchObject({ playing: { at: 2 }, receivedAt: 6000 });
});
