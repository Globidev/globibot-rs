// What's heard around the secrets of the house, without recordings. Only after a click or a key, and
// only on the page of who does it
let audio: AudioContext | null = null;

type Tone = {
  // In hertz, from one to the other
  from: number;
  to?: number;
  // In seconds
  at?: number;
  lasts: number;
  volume: number;
  type?: OscillatorType;
  // Seconds until it's as loud as it gets
  rises?: number;
};

function play(tones: Tone[]) {
  audio ??= new AudioContext();
  // Browsers want a click first: everything would come at once then
  if (audio.state !== 'running') void audio.resume().catch(() => {});
  for (const { from, to = from, at = 0, lasts, volume, type = 'sine', rises = 0.01 } of tones) {
    const start = audio.currentTime + at;
    const [oscillator, gain] = [audio.createOscillator(), audio.createGain()];
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + lasts);
    gain.gain.setValueAtTime(0.0005, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + rises);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + lasts);
  }
}

/** Two chords of voices, each a bit out of tune with the next one */
export const playChoir = () =>
  play(
    [
      [220, 277, 330, 440],
      [247, 311, 370, 494, 740]
    ].flatMap((chord, i) =>
      chord.flatMap((from) =>
        [0.995, 1, 1.006].map((tune) => ({
          from: from * tune,
          at: i * 1.6,
          lasts: 2.6,
          rises: 0.6,
          volume: 0.028,
          type: 'triangle' as const
        }))
      )
    )
  );

/** Four notes down, the last one gives up */
export const playSadTrombone = () =>
  play(
    [
      [311, 304],
      [294, 288],
      [277, 271],
      [262, 208]
    ].map(([from, to], i) => ({
      from,
      to,
      at: i * 0.42,
      lasts: i === 3 ? 1.5 : 0.4,
      rises: 0.05,
      volume: 0.09,
      type: 'sawtooth'
    }))
  );

/** Of a truck, far below. `volume` is from 0 to 1 */
export const playHonk = (volume: number) =>
  play(
    [0, 0.42].flatMap((at) =>
      [185, 233].map((from) => ({
        from,
        at,
        lasts: 0.36,
        volume: 0.09 * volume,
        type: 'sawtooth' as const
      }))
    )
  );

/** A blind on its way down */
export const playClatter = () =>
  play(
    Array.from({ length: 16 }, (_, i) => ({
      from: 900 + ((i * 7) % 5) * 260,
      to: 300,
      at: 0.05 + i * 0.035,
      lasts: 0.06,
      volume: 0.06,
      type: 'square'
    }))
  );

export const playKnock = () =>
  play([{ from: 190, to: 70, lasts: 0.09, volume: 0.4, type: 'triangle' }]);
/** A lock that opens, or a tape that goes back */
export const playClick = () =>
  play([
    { from: 1900, to: 700, lasts: 0.03, volume: 0.09, type: 'square' },
    { from: 900, to: 300, at: 0.09, lasts: 0.05, volume: 0.09, type: 'square' }
  ]);
export const playCreak = () =>
  play([{ from: 210, to: 340, lasts: 0.5, rises: 0.2, volume: 0.03, type: 'sawtooth' }]);
export const playSparkle = () =>
  play(
    [1047, 1319, 1568, 2093].map((from, i) => ({ from, at: i * 0.09, lasts: 0.7, volume: 0.05 }))
  );
