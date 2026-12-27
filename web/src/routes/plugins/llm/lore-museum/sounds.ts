let audio: AudioContext | null = null;

/** Noise that's over at once */
export function playSlap(volume = 0.35) {
  audio ??= new AudioContext();
  const buffer = audio.createBuffer(1, audio.sampleRate * 0.12, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * 0.016));
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const gain = audio.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(audio.destination);
  source.start();
}

/** Only after a click or a key: browsers wouldn't play anything before. From one pitch to another */
export function beep([from, to, seconds]: readonly [number, number, number], volume = 0.05) {
  audio ??= new AudioContext();
  const now = audio.currentTime;
  const [oscillator, gain] = [audio.createOscillator(), audio.createGain()];
  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(from, now);
  oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + seconds);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + seconds);
}
