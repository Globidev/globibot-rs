let audio: AudioContext | null = null;

/** Noise that's over at once */
export function playSlap(volume = 0.35) {
  playNoise(volume, 0.016, null);
}

/** Someone falls in the pool. `size` is from 0 to 1 */
export function playSplash(volume: number, size: number) {
  playNoise(volume, 0.08 + 0.14 * size, 1800 - 900 * size);
}

/** Ding dong. `volume` is from 0 to 1 */
export function playDoorbell(volume: number) {
  playBells(volume, [
    [659, 0],
    [523, 0.45]
  ]);
}

/** Someone wrote our name in the chat. Two quick notes that go up, unlike the doorbell */
export function playMention() {
  // They would all come at once later
  if (audio?.state !== 'running') return;
  playBells(0.6, [
    [880, 0],
    [1319, 0.13]
  ]);
}

/** Browsers only play sound after a click or a key, and some only when it started during one: for
 * what we hear while the page is hidden */
export function wakeSounds() {
  audio ??= new AudioContext();
  if (audio.state !== 'running') audio.resume().catch(() => {});
}

/** Of the station, before the train leaves. Every line of Tokyo has its own */
export function playDepartureMelody(volume: number) {
  playBells(
    volume,
    [784, 988, 1175, 988, 1319, 1175, 988, 1175, 880, 1047, 1319, 1568].map((pitch, i) => [
      pitch,
      i * 0.21
    ])
  );
}

/** Of the doors of the train: three times, then they move */
export function playTrainDoors(volume: number) {
  playBells(
    volume,
    [0, 1, 2].flatMap((i) => [
      [1319, i * 0.36],
      [1047, i * 0.36 + 0.18]
    ])
  );
  playNoise(0.12 * volume, 0.09, 900);
}

/** The wheels, from a rail to the next one */
export function playRails(volume: number) {
  playNoise(volume, 0.018, 320);
}

/** Of a wheel of fortune, at each of its pins */
export function playTick(volume: number) {
  playNoise(volume, 0.004, 3200);
}

/** Something begins, for the whole house */
export function playGong() {
  playBells(
    1,
    [98, 147, 196, 233, 311].flatMap((pitch, i) => [
      [pitch, i * 0.01],
      [pitch * 1.01, 0.35 + i * 0.01]
    ])
  );
}

/** Of a DJ: notes that clash, so loud that they're distorted, which fall when the air is gone */
const HORN = { pitches: [554, 561, 698, 709], drive: 5, fall: 0.8, echo: 0.3 };
const SHOUT_AFTER_MS = 1450;
let alarmUntil = 0;
// While it goes on: browsers forget to say that it's over when nothing refers to it
let shouting: SpeechSynthesisUtterance | null = null;

/** For the music to be quieter */
export const isAlarmOn = () => performance.now() < alarmUntil;

/** An airhorn, a voice, and the airhorn again: about 3 seconds */
export function playAlarm(shout: string) {
  // All of it would come later, when nothing begins anymore
  if (audio?.state !== 'running') return;
  alarmUntil = performance.now() + 5000;
  const blow = createHorn(audio);
  blow(0, 0.13);
  blow(0.2, 0.13);
  blow(0.4, 0.75);
  const speech = (shouting = new SpeechSynthesisUtterance(shout));
  speech.lang = 'en-US';
  speech.voice = clearVoice();
  const finish = () => {
    if (shouting !== speech) return;
    shouting = null;
    blow(0.05, 0.9);
    alarmUntil = performance.now() + 1200;
  };
  speech.onend = speech.onerror = finish;
  setTimeout(() => {
    speechSynthesis.cancel();
    speechSynthesis.speak(speech);
    // Without any voice
    setTimeout(finish, 2600);
  }, SHOUT_AFTER_MS);
}

/** The first one of a Mac is a joke, and they come in any order */
function clearVoice(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices().filter(({ lang }) => /^en[-_]/.test(lang));
  for (const name of ['Samantha', 'Aria', 'Guy', 'Google US', 'Zira', 'David', 'Daniel', 'Karen']) {
    const found = voices.find((voice) => voice.name.includes(name));
    if (found) return found;
  }
  return null;
}

/** What it gives blows it in `delay` seconds */
function createHorn(audio: AudioContext) {
  const { pitches, drive, fall, echo } = HORN;
  const filterOf = (type: BiquadFilterType, frequency: number, gain = 0) => {
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.gain.value = gain;
    return filter;
  };
  const gainOf = (value: number) => {
    const gain = audio.createGain();
    gain.gain.value = value;
    return gain;
  };
  const bell = filterOf('highpass', 480);
  const volume = gainOf(0.17);
  bell
    .connect(filterOf('peaking', 2700, 8))
    .connect(filterOf('lowpass', 7500))
    .connect(volume)
    .connect(audio.destination);
  const delay = audio.createDelay();
  delay.delayTime.value = 0.17;
  volume.connect(delay).connect(gainOf(echo)).connect(delay);
  delay.connect(gainOf(echo)).connect(audio.destination);
  const curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(drive * (i / 512 - 1)));
  const air = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  air.getChannelData(0).forEach((_, i, samples) => (samples[i] = Math.random() * 2 - 1));

  return (delay: number, length: number) => {
    const from = audio.currentTime + 0.02 + delay;
    const to = from + length;
    const blast = audio.createGain();
    blast.gain.setValueAtTime(0, from);
    blast.gain.linearRampToValueAtTime(1, from + 0.006);
    blast.gain.setValueAtTime(1, to - 0.03);
    blast.gain.linearRampToValueAtTime(0, to + 0.05);
    blast.connect(bell);
    const loud = audio.createWaveShaper();
    loud.curve = curve;
    loud.oversample = '4x';
    loud.connect(blast);
    const together = gainOf(1 / pitches.length);
    together.connect(loud);
    for (const pitch of pitches) {
      const oscillator = audio.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(pitch, from);
      oscillator.frequency.setValueAtTime(pitch, to - Math.min(0.16, length / 2));
      oscillator.frequency.exponentialRampToValueAtTime(pitch * fall, to + 0.05);
      oscillator.connect(together);
      oscillator.start(from);
      oscillator.stop(to + 0.05);
    }
    const hiss = audio.createBufferSource();
    hiss.buffer = air;
    hiss.loop = true;
    hiss.connect(gainOf(0.16)).connect(blast);
    hiss.start(from);
    hiss.stop(to + 0.05);
  };
}

/** Someone won */
export function playFanfare() {
  const notes = [523, 523, 523, 698, 880, 784, 880, 1047];
  const at = [0, 0.15, 0.3, 0.45, 0.8, 1.15, 1.35, 1.6];
  playBells(
    1,
    notes.flatMap((pitch, i) => [
      [pitch, at[i]],
      [pitch / 2, at[i]]
    ])
  );
}

/** Each is a pitch, and in how many seconds it comes */
function playBells(volume: number, bells: number[][]) {
  audio ??= new AudioContext();
  for (const [pitch, delay] of bells) {
    const start = audio.currentTime + delay;
    const [oscillator, gain] = [audio.createOscillator(), audio.createGain()];
    oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(0.0005, start);
    gain.gain.exponentialRampToValueAtTime(0.25 * volume + 0.001, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + 1.2);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 1.2);
  }
}

/** Of a camera */
export function playShutter() {
  playNoise(0.25, 0.007, null);
}

/** Fades out in some times `fade` seconds. Only below `highest`, in hertz */
function playNoise(volume: number, fade: number, highest: number | null) {
  audio ??= new AudioContext();
  const buffer = audio.createBuffer(1, audio.sampleRate * fade * 7.5, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * fade));
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const gain = audio.createGain();
  gain.gain.value = volume;
  if (highest === null) source.connect(gain);
  else {
    const filter = audio.createBiquadFilter();
    filter.frequency.value = highest;
    source.connect(filter).connect(gain);
  }
  gain.connect(audio.destination);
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

const BEAT_SECONDS = 0.22;
// In half tones from the A below the middle C, two beats of silence as null
const BASS = [5, null, 12, 5, 10, null, 5, 10, 3, null, 10, 3, 8, null, 3, 8];
const MELODY = [17, 20, null, 24, 22, null, 20, null, 19, null, 22, 26, 24, null, 20, null];
const CHORDS = [
  [17, 20, 24],
  [20, 26, 29],
  [19, 22, 26],
  [18, 24, 27]
];

/** The music of the elevator, for as long as `update` wants it */
export function createElevatorMusic(volume = 0.035) {
  let output: GainNode | null = null;
  let beat = 0;
  let nextAt = 0;
  function play(tone: number, at: number, seconds: number, share: number, type: OscillatorType) {
    if (!audio || !output) return;
    const [oscillator, gain] = [audio.createOscillator(), audio.createGain()];
    oscillator.type = type;
    oscillator.frequency.value = 110 * 2 ** (tone / 12);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(share, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    oscillator.connect(gain).connect(output);
    oscillator.start(at);
    oscillator.stop(at + seconds);
  }
  return {
    update(isPlaying: boolean) {
      if (!isPlaying && !output) return;
      audio ??= new AudioContext();
      const now = audio.currentTime;
      if (!isPlaying) {
        // Fades out behind the doors
        output!.gain.setTargetAtTime(0, now, 0.25);
        output = null;
        return;
      }
      if (!output) {
        output = audio.createGain();
        output.gain.value = volume;
        output.connect(audio.destination);
        nextAt = now;
      }
      // Tabs in the background fall behind
      nextAt = Math.max(nextAt, now);
      while (nextAt < now + 0.15) {
        const at = beat % BASS.length;
        const [bass, note] = [BASS[at], MELODY[at]];
        if (bass !== null) play(bass - 5, nextAt, 0.35, 1, 'triangle');
        if (note !== null) play(note + 7, nextAt, 0.5, 0.45, 'sine');
        if (at % 4 === 1 || at % 4 === 2) {
          for (const tone of CHORDS[Math.floor(at / 4)]) play(tone, nextAt, 0.2, 0.22, 'triangle');
        }
        nextAt += BEAT_SECONDS;
        beat++;
      }
    }
  };
}
