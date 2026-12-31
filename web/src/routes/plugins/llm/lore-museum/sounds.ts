// By pfranzen, CC0: https://freesound.org/s/528807/
import airhorn from '$lib/assets/airhorn.mp3';

// Made with ElevenLabs
import bell from '$lib/assets/new-year/bell.mp3';
import crowd from '$lib/assets/new-year/crowd.mp3';

let audio: AudioContext | null = null;

const recordings = new Map<string, Promise<AudioBuffer>>();
/** Only once each, unless it failed */
function load(context: AudioContext, url: string): Promise<AudioBuffer> {
  const loaded =
    recordings.get(url) ??
    fetch(url)
      .then((response) => response.arrayBuffer())
      .then((bytes) => context.decodeAudioData(bytes));
  recordings.set(url, loaded);
  loaded.catch(() => recordings.delete(url));
  return loaded;
}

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

/** For each of the last seconds of the year. `shout` is what `playMidnight` gets after it */
export function playCountdown(left: number, shout: string) {
  if (audio?.state !== 'running') return;
  // For midnight to be on time
  for (const url of [bell, crowd, shout]) load(audio, url).catch(() => {});
  playBells(0.6, [[left <= 3 ? 1047 : 784, 0]]);
}

/** A clock tower, a crowd, and a voice over them: `shout` is the address of its recording */
export async function playMidnight(shout: string) {
  const context = audio;
  if (context?.state !== 'running') return;
  try {
    const [toll, cheers, voice] = await Promise.all(
      [bell, crowd, shout].map((url) => load(context, url))
    );
    // Together they're too loud
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    const play = (buffer: AudioBuffer, volume: number, delay: number) => {
      const [source, gain] = [context.createBufferSource(), context.createGain()];
      source.buffer = buffer;
      gain.gain.value = volume;
      source.connect(gain).connect(limiter);
      source.start(context.currentTime + delay);
    };
    for (const delay of [0, 3.5, 7]) play(toll, delay === 0 ? 0.6 : 0.35, delay);
    play(cheers, 4.5, 0.2);
    play(voice, 1, 0.9);
    alarmUntil = performance.now() + cheers.duration * 1000;
  } catch (err) {
    console.warn('No bells:', err);
  }
}

/** Two glasses */
export function playClink(volume: number) {
  if (audio?.state !== 'running') return;
  playBells(
    0.25 * volume,
    [2790, 4470, 6630].map((pitch) => [pitch, 0]),
    0.7
  );
}

/** Of fireworks, far away over the city: a low rumble that comes after the light. `isMuffled`
 * through the walls */
export function playFirework(volume: number, isMuffled: boolean) {
  // All of them would come at once later
  if (audio?.state !== 'running') return;
  const start = audio.currentTime + 0.35 + 0.5 * Math.random();
  const seconds = 1.8;
  const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const [filter, gain] = [audio.createBiquadFilter(), audio.createGain()];
  // Lower and lower, without a bang
  filter.frequency.setValueAtTime(isMuffled ? 110 : 210, start);
  filter.frequency.exponentialRampToValueAtTime(60, start + seconds);
  gain.gain.setValueAtTime(0.0005, start);
  gain.gain.exponentialRampToValueAtTime(FIREWORK_VOLUME * volume + 0.001, start + 0.07);
  gain.gain.exponentialRampToValueAtTime(0.0005, start + seconds);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(start);
}
const FIREWORK_VOLUME = 0.35;

let alarmUntil = 0;
/** For the music to be quieter */
export const isAlarmOn = () => performance.now() < alarmUntil;

/** An airhorn, then a voice: `shout` is the address of its recording */
export async function playAlarm(shout: string) {
  const context = audio;
  // All of it would come later, when nothing begins anymore
  if (context?.state !== 'running') return;
  try {
    let at = 0;
    for (const buffer of await Promise.all([airhorn, shout].map((url) => load(context, url)))) {
      at ||= context.currentTime;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(at);
      at += buffer.duration;
    }
    alarmUntil = performance.now() + (at - context.currentTime) * 1000;
  } catch (err) {
    console.warn('No airhorn:', err);
  }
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
function playBells(volume: number, bells: number[][], seconds = 1.2) {
  audio ??= new AudioContext();
  for (const [pitch, delay] of bells) {
    const start = audio.currentTime + delay;
    const [oscillator, gain] = [audio.createOscillator(), audio.createGain()];
    oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(0.0005, start);
    gain.gain.exponentialRampToValueAtTime(0.25 * volume + 0.001, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + seconds);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds);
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
