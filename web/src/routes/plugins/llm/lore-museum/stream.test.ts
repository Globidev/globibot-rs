import { expect, it } from 'vitest';
import { fitOnTv, hasNoVideo, inStereo, lightOf, loudnessAt, problemOf } from './stream';

it('fits any picture on the TV, and is quieter from further away', () => {
  expect(fitOnTv(1920, 1080)).toEqual({ x: 1, y: 1 });
  expect(fitOnTv(1080, 1080).x).toBeCloseTo(9 / 16);
  expect(fitOnTv(2560, 1080).y).toBeCloseTo(0.75);
  expect([0, 13, 26, 90].map(loudnessAt)).toEqual([1, 1, 0, 0]);
  expect(loudnessAt(16)).toBeGreaterThan(loudnessAt(20));
});

it('knows when the browser cannot play the video', () => {
  const audio = 'm=audio 9 UDP/TLS/RTP/SAVPF 109';
  expect(hasNoVideo(`v=0\r\nm=video 0 UDP/TLS/RTP/SAVPF 0\r\n${audio}\r\n`)).toBe(true);
  expect(hasNoVideo(`v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 126\r\n${audio}\r\n`)).toBe(false);
});

it('says why the server refuses, but not when the stream is over', () => {
  expect([401, 404, 502, null].map(problemOf)).toEqual(['login', null, 'server', 'server']);
});

it('asks for stereo, and leaves the rest as it is', () => {
  const sdp = [
    'm=audio 9 UDP/TLS/RTP/SAVPF 111 63',
    'a=rtpmap:111 opus/48000/2',
    'a=fmtp:111 minptime=10;useinbandfec=1',
    'a=rtpmap:63 red/48000/2',
    'a=fmtp:63 111/111',
    ''
  ];
  const lines = inStereo(sdp.join('\r\n')).split('\r\n');
  expect(lines[2]).toBe(`${sdp[2]};stereo=1;sprop-stereo=1;maxaveragebitrate=160000`);
  expect(lines.toSpliced(2, 1)).toEqual(sdp.toSpliced(2, 1));
  const silent = 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=fmtp:96 x=1\r\n';
  expect(inStereo(silent)).toBe(silent);
});

it('gives the light of a picture', () => {
  expect(lightOf([0, 0, 0, 255]).level).toBe(0);
  const white = lightOf([255, 255, 255, 255, 255, 255, 255, 255]);
  expect(white.level).toBeCloseTo(1);
  const red = lightOf([128, 0, 0, 255, 0, 0, 0, 255]);
  expect(red.color.toArray()).toEqual([1, 0, 0]);
  expect(red.level).toBeGreaterThan(0.2);
  expect(red.level).toBeLessThan(0.5);
});
