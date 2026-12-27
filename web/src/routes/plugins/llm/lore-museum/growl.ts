/**
 * Death metal: changes one sample after the other, into about an octave lower and distorted. Its
 * code is also sent to the thread of the microphone: it can't use anything from outside of it,
 * and it isn't in a file that Svelte compiles, which adds things from outside
 */
export function createGrowl(sampleRate: number): (sample: number) => number {
  // Played slower from two places that take turns: one fades out before it jumps ahead
  const span = Math.round(sampleRate * 0.05);
  const kept = new Float32Array(span * 2);
  let end = 0;
  let turn = 0;
  return (sample) => {
    kept[end] = sample;
    turn = (turn + 0.45 / span) % 1;
    let slow = 0;
    for (const share of [turn, (turn + 0.5) % 1]) {
      const at = (end - share * span + kept.length) % kept.length;
      const before = Math.floor(at);
      const after = (before + 1) % kept.length;
      // The one after the newest is the oldest
      const next = before === end ? kept[before] : kept[after];
      slow +=
        (kept[before] + (next - kept[before]) * (at - before)) * (1 - Math.abs(2 * share - 1));
    }
    end = (end + 1) % kept.length;
    // Not the noise between words
    return 0.6 * Math.tanh((9 * slow * Math.abs(slow)) / (Math.abs(slow) + 0.02));
  };
}
