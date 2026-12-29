import { expect, it } from 'vitest';
import { problemIn } from './player-problems';

it('knows from the messages of the players what is wrong, and when it is over', () => {
  const twitch = (eventName: string) =>
    problemIn('twitch', { namespace: 'twitch-embed', eventName });
  expect(twitch('error')).toContain('in this browser');
  const failed = { namespace: 'twitch-embed', eventName: 'error', params: { code: 4000 } };
  expect(problemIn('twitch', failed)).toContain('error 4000');
  expect(twitch('playbackBlocked')).toContain('click on play');
  expect(twitch('playing')).toBeNull();
  expect(twitch('pause')).toBeUndefined();
  expect(problemIn('twitch', 'something else')).toBeUndefined();
  const youtube = (message: object) => problemIn('youtube', JSON.stringify(message));
  expect(youtube({ event: 'onError', info: 150 })).toContain('150');
  expect(youtube({ event: 'infoDelivery', info: { playerState: 1 } })).toBeNull();
  expect(youtube({ event: 'infoDelivery', info: { currentTime: 3 } })).toBeUndefined();
});
