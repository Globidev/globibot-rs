import { expect, it } from 'vitest';
import { levelOf, playAt } from './voice.svelte';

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
