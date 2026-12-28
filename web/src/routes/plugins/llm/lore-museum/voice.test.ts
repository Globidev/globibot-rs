import { expect, it } from 'vitest';
import { createSpeechGate, levelOf, playAt } from './voice.svelte';

it('plays voices without gaps, and never far behind', () => {
  // The first packet waits a little for the next ones
  let end = playAt(0, 10)!;
  expect(end).toBeCloseTo(10.12);
  // They come irregularly, but are played one after the other
  for (const now of [10.02, 10.02, 10.11, 10.12]) {
    expect(playAt(end, now)).toBe(end);
    end += 0.02;
  }
  // Silence, then they talk again
  expect(playAt(end, 15)).toBeCloseTo(15.12);
  // A lot at once, after the network was stuck
  expect(playAt(15.7, 15.1)).toBeNull();
});

it('shows silence and voices apart on the meter', () => {
  expect(levelOf(new Float32Array(960))).toBe(0);
  expect(levelOf(new Float32Array(960).fill(0.05))).toBeCloseTo(0.68, 1);
  expect(levelOf(new Float32Array(960).fill(1))).toBe(1);
});

it('only sends speech from an open microphone', () => {
  const gate = createSpeechGate<Float32Array>();
  let heard = 0;
  /** Which of these packets, all that loud, are sent. Their first sample is their number */
  const hear = (count: number, volume: number, isForced = false) =>
    Array.from({ length: count }, () => {
      const samples = new Float32Array(960).fill(volume);
      samples[0] = heard++ / 1e6;
      return gate(samples, isForced).map(([number]) => Math.round(number * 1e6));
    }).flat();
  const [SILENCE, FAN, SPEECH] = [0.0005, 0.01, 0.08];
  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);

  expect(hear(50, SILENCE)).toEqual([]);
  // A key of the keyboard
  expect(hear(2, SPEECH)).toEqual([]);
  expect(hear(48, SILENCE)).toEqual([]);
  // From a bit before, in order
  expect(hear(20, SPEECH)).toEqual(range(96, 120));
  // Between words, then for good
  expect(hear(20, SILENCE)).toHaveLength(20);
  expect(hear(20, SPEECH)).toHaveLength(20);
  expect(hear(100, SILENCE)).toHaveLength(25);

  // A fan that starts is heard, then it isn't anymore, but whoever speaks louder is
  hear(300, FAN);
  expect(hear(200, FAN)).toEqual([]);
  expect(hear(20, SPEECH).length).toBeGreaterThan(20);
  hear(100, FAN);

  // Held: everything, and nothing twice after that
  const from = heard;
  expect(hear(3, FAN, true)).toEqual(range(from, from + 3));
  expect(hear(10, SPEECH)).toEqual(range(from + 3, from + 13));
});
