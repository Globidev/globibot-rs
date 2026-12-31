import { expect, test } from 'vitest';
import { ACTS, actOf, ARM_LENGTH, SHOULDER_HEIGHT, stanceOf, suggestCommands } from './acts';

test('commands of the chat', () => {
  expect(actOf('/sit')).toBe(3);
  expect(actOf(' /Bow ')).toBe(7);
  for (const random of [0, 0.5, 0.999]) expect(ACTS[actOf('/dance', random)!].isDance).toBe(true);
  // Only messages
  for (const text of ['sit', '/sit down', '/', '/nothing', 'a /sit'])
    expect(actOf(text)).toBeNull();
  expect(suggestCommands('/')).toHaveLength(ACTS.length + 1);
  expect(suggestCommands('/D')).toEqual(['dance', 'disco']);
  expect(suggestCommands('/s')).toEqual(['sit', 'shrug', 'sparkler']);
  expect(suggestCommands('hey /s')).toEqual([]);
});

test('every act has a stance, without jumps from one frame to the next', () => {
  expect(new Set(ACTS.map(({ command }) => command)).size).toBe(ACTS.length);
  const numbers = (index: number, beat: number) =>
    Object.values(stanceOf(index, beat)).flat().map(Number);
  for (const [index, { command }] of ACTS.entries()) {
    let furthest = 0;
    for (let beat = 0; beat < 16; beat += 0.02) {
      const [now, next] = [numbers(index, beat), numbers(index, beat + 0.02)];
      furthest = Math.max(furthest, ...now.map((value, i) => Math.abs(next[i] - value)));
    }
    // Not NaN either
    expect(furthest, command).toBeLessThan(0.3);
  }
});

test('the hands stay on the floor during push-ups', () => {
  const index = actOf('/pushups')!;
  for (let beat = 0; beat < 8; beat += 0.1) {
    const { tilt, leftArm } = stanceOf(index, beat);
    // Straight down, but for how far apart they are
    expect(tilt + leftArm[0]).toBeCloseTo(0);
    expect(SHOULDER_HEIGHT * Math.cos(tilt)).toBeCloseTo(ARM_LENGTH * Math.cos(leftArm[1]));
  }
});
