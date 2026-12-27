let audio: AudioContext | null = null;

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
