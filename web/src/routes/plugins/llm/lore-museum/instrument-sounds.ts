// What the instruments of the music room sound like, made here: there are no recordings to load
import type { Vector3Like } from 'three';
import { BASS, DRUMS, GUITAR, PIANO, SOLO_PITCH, type Players } from './instruments';

/** As far as the karaoke */
const HEARING_DISTANCE = 24;
// Up to here they're as loud as can be
const CLOSE_DISTANCE = 4;
// Someone may have left with a finger on a key
const LONGEST_NOTE_SECONDS = 12;
const HEARD_MS = 1500;

const hzOf = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

type Sound = {
  output: GainNode;
  /** The ones to stop when it's released */
  sources: AudioScheduledSourceNode[];
  releaseSeconds: number;
};
type Player = {
  /** How loud from here, and from which side */
  gain: GainNode;
  panner: StereoPannerNode;
  /** The amp of the guitar, for its strings to be distorted together */
  amp: AudioNode;
  /** By pitch. The damper is what ends a note */
  sounds: Map<number, Sound & { damper: GainNode }>;
  loudness: number;
  heardAt: number;
};

/** Everyone who plays, by connection. We're null */
export function createBand() {
  let context: AudioContext | null = null;
  let output: GainNode | null = null;
  let volume = 1;
  let noise: AudioBuffer;
  const strings = new Map<string, AudioBuffer>();
  const players = new Map<number | null, Player>();

  function open() {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = volume;
      // Five people at once would be too much for the speakers
      output.connect(context.createDynamicsCompressor()).connect(context.destination);
      noise = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
    }
    // It has to wait for a click or a key
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function playerOf(id: number | null, audio: AudioContext): Player {
    const known = players.get(id);
    if (known) return known;
    const [gain, panner] = [audio.createGain(), audio.createStereoPanner()];
    gain.gain.value = id === null ? 1 : 0;
    gain.connect(panner).connect(output!);
    const player = {
      gain,
      panner,
      amp: createAmp(audio, gain),
      sounds: new Map(),
      loudness: id === null ? 1 : 0,
      heardAt: -Infinity
    };
    players.set(id, player);
    return player;
  }

  function stopSound(sound: Sound & { damper: GainNode }, at: number) {
    const { damper, sources, releaseSeconds } = sound;
    damper.gain.setTargetAtTime(0, at, releaseSeconds / 4);
    for (const source of sources) source.stop(at + 2 * releaseSeconds);
  }

  /** The ones of the drums, and of plucked strings, are over by themselves */
  function makeSound(audio: AudioContext, instrument: number, pitch: number, at: number): Sound {
    if (instrument === DRUMS) return hit(audio, noise, pitch, at);
    if (instrument === PIANO) return strike(audio, pitch, at);
    if (instrument === GUITAR || instrument === BASS) {
      const isBass = instrument === BASS;
      // A power chord on the low strings
      const steps = !isBass && pitch < SOLO_PITCH ? [0, 7, 12] : [0];
      const buffers = steps.map((step) => {
        const key = `${instrument} ${pitch + step}`;
        const string = strings.get(key) ?? pluck(audio, pitch + step, isBass);
        strings.set(key, string);
        return string;
      });
      return playStrings(audio, buffers, pitch, isBass ? 1.1 : 0.45, at);
    }
    return blow(audio, noise, pitch, at);
  }

  return {
    /** `delay` in milliseconds from now */
    play(id: number | null, instrument: number, pitch: number, isOn: boolean, delay = 0) {
      const audio = open();
      const player = playerOf(id, audio);
      const at = audio.currentTime + delay / 1000;
      const before = player.sounds.get(pitch);
      // The open hi-hat is closed by the other one
      const choked = instrument === DRUMS && pitch === 42 ? player.sounds.get(46) : undefined;
      if (!isOn) {
        if (before && instrument !== DRUMS) {
          stopSound(before, at);
          player.sounds.delete(pitch);
        }
        return;
      }
      for (const sound of [before, choked]) if (sound) stopSound(sound, at);
      const sound = makeSound(audio, instrument, pitch, at);
      const damper = audio.createGain();
      sound.output.connect(damper).connect(instrument === GUITAR ? player.amp : player.gain);
      for (const source of sound.sources) source.stop(at + LONGEST_NOTE_SECONDS);
      player.sounds.set(pitch, { ...sound, damper });
      player.heardAt = performance.now() + delay;
    },
    /** Whoever doesn't play anymore stops. With every change */
    show(playing: Players, ownId: number | null) {
      for (const [id, player] of players) {
        if (playing.includes(id ?? ownId)) continue;
        for (const sound of player.sounds.values()) stopSound(sound, context!.currentTime);
        player.sounds.clear();
        if (id === null) continue;
        // After the end of the last notes
        setTimeout(() => player.panner.disconnect(), 2000);
        players.delete(id);
      }
    },
    /** Where everyone is, with every frame */
    place(ear: { position: Vector3Like; yaw: number }, people: Map<number, Vector3Like>) {
      if (!context) return;
      for (const [id, player] of players) {
        if (id === null) continue;
        const at = people.get(id);
        const [dx, dz] = at ? [at.x - ear.position.x, at.z - ear.position.z] : [Infinity, 0];
        const distance = Math.hypot(dx, dz);
        const fade = (HEARING_DISTANCE - distance) / (HEARING_DISTANCE - CLOSE_DISTANCE);
        player.loudness = Math.min(Math.max(fade, 0), 1) ** 1.5;
        player.gain.gain.setTargetAtTime(player.loudness, context.currentTime, 0.05);
        // Towards our right
        const right = dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw);
        const side = distance < HEARING_DISTANCE ? (0.7 * right) / Math.max(distance, 1) : 0;
        player.panner.pan.setTargetAtTime(side, context.currentTime, 0.05);
      }
    },
    /** Someone plays, close enough to be heard */
    isHeard: () =>
      volume > 0 &&
      [...players.values()].some(
        ({ loudness, heardAt }) => loudness > 0.05 && performance.now() - heardAt < HEARD_MS
      ),
    /** From 0 to 1 */
    setVolume(share: number) {
      volume = share;
      if (output) output.gain.value = share;
    },
    close() {
      void context?.close();
      context = null;
      players.clear();
    }
  };
}

function envelope(audio: AudioContext, at: number, loudness: number, seconds: number): GainNode {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(loudness, at);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + seconds);
  return gain;
}

function filter(audio: AudioContext, type: BiquadFilterType, hz: number, q = 0.7) {
  const result = audio.createBiquadFilter();
  result.type = type;
  result.frequency.value = hz;
  result.Q.value = q;
  return result;
}

/** By pitch, see `PADS` */
function hit(audio: AudioContext, noise: AudioBuffer, pitch: number, at: number): Sound {
  const output = audio.createGain();
  output.gain.value = 1.4;
  const sources: AudioScheduledSourceNode[] = [];
  const drum = (from: number, to: number, loudness: number, seconds: number) => {
    const skin = audio.createOscillator();
    skin.frequency.setValueAtTime(from, at);
    skin.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.4);
    skin.connect(envelope(audio, at, loudness, seconds)).connect(output);
    skin.start(at);
    sources.push(skin);
  };
  const hiss = (hz: number, loudness: number, seconds: number) => {
    const source = audio.createBufferSource();
    source.buffer = noise;
    source
      .connect(filter(audio, 'highpass', hz))
      .connect(envelope(audio, at, loudness, seconds))
      .connect(output);
    // Not the same one every time
    source.start(at, Math.random() * 0.3);
    sources.push(source);
  };
  if (pitch === 36) {
    drum(160, 46, 1.3, 0.38);
    hiss(2500, 0.15, 0.02);
  } else if (pitch === 38) {
    drum(230, 150, 0.5, 0.14);
    hiss(1400, 0.6, 0.2);
  } else if (pitch === 42) hiss(8000, 0.35, 0.06);
  else if (pitch === 46) hiss(7500, 0.35, 0.45);
  else if (pitch === 49) hiss(4500, 0.55, 1.6);
  else if (pitch === 51) {
    hiss(9000, 0.16, 0.8);
    for (const hz of [3140, 4270, 5480]) drum(hz, hz * 0.999, 0.035, 0.7);
  } else {
    const hz = { 45: 95, 47: 135, 50: 185 }[pitch] ?? 135;
    drum(hz * 1.5, hz, 0.9, 0.42);
    hiss(2000, 0.08, 0.03);
  }
  return { output, sources, releaseSeconds: 0.05 };
}

function strike(audio: AudioContext, pitch: number, at: number): Sound {
  const hz = hzOf(pitch);
  // Low strings ring for longer
  const seconds = 5 * 2 ** ((60 - pitch) / 24);
  const output = audio.createGain();
  const hammer = envelope(audio, at, 0.0005, seconds);
  hammer.gain.cancelScheduledValues(at);
  hammer.gain.setValueAtTime(0, at);
  hammer.gain.linearRampToValueAtTime(0.4, at + 0.004);
  hammer.gain.exponentialRampToValueAtTime(0.13, at + 0.35);
  hammer.gain.exponentialRampToValueAtTime(0.0005, at + seconds);
  const lid = filter(audio, 'lowpass', hz * 9);
  lid.frequency.setValueAtTime(Math.min(hz * 9, 12_000), at);
  lid.frequency.exponentialRampToValueAtTime(hz * 2.5, at + Math.min(1.2, seconds));
  const harmonics = Float32Array.from([0, 1, 0.55, 0.3, 0.2, 0.1, 0.08, 0.05, 0.03]);
  const wave = audio.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
  // Pianos have several strings for each note, never quite the same
  const sources = [-2, 2].map((cents) => {
    const string = audio.createOscillator();
    string.setPeriodicWave(wave);
    string.frequency.value = hz;
    string.detune.value = cents;
    string.connect(lid);
    string.start(at);
    return string;
  });
  lid.connect(hammer).connect(output);
  return { output, sources, releaseSeconds: 0.25 };
}

/** Karplus-Strong: noise that goes around and around, a bit smoother each time */
function pluck(audio: AudioContext, pitch: number, isBass: boolean): AudioBuffer {
  const { sampleRate } = audio;
  const seconds = isBass ? 3 : 4;
  const length = Math.round(sampleRate / hzOf(pitch));
  const line = Float32Array.from({ length }, () => 2 * Math.random() - 1);
  // Fingers are softer than a pick
  for (let pass = 0; pass < (isBass ? 12 : 2); pass++)
    for (let i = 0; i < length; i++) line[i] = (line[i] + line[(i + 1) % length]) / 2;
  const loudest = line.reduce((most, value) => Math.max(most, Math.abs(value)), 0.01);
  const buffer = audio.createBuffer(1, seconds * sampleRate, sampleRate);
  const samples = buffer.getChannelData(0);
  const kept = 0.0005 ** (length / (seconds * sampleRate));
  for (let i = 0; i < samples.length; i++) {
    const at = i % length;
    samples[i] = line[at] / loudest;
    line[at] = kept * (0.5 * line[at] + 0.5 * line[(at + 1) % length]);
  }
  return buffer;
}

function playStrings(
  audio: AudioContext,
  buffers: AudioBuffer[],
  pitch: number,
  loudness: number,
  at: number
): Sound {
  const output = audio.createGain();
  output.gain.value = loudness;
  const steps = [0, 7, 12];
  const sources = buffers.map((buffer, i) => {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    // It goes around in half a sample less than a whole number of them: not quite in tune
    const { sampleRate } = buffer;
    const hz = hzOf(pitch + steps[i]);
    source.playbackRate.value = (hz * (Math.round(sampleRate / hz) - 0.5)) / sampleRate;
    source.connect(output);
    // From the lowest string to the highest
    source.start(at + i * 0.008);
    return source;
  });
  return { output, sources, releaseSeconds: 0.12 };
}

function createAmp(audio: AudioContext, output: AudioNode): AudioNode {
  const input = filter(audio, 'highpass', 90);
  const tubes = audio.createWaveShaper();
  tubes.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 9));
  tubes.oversample = '4x';
  const loudness = audio.createGain();
  loudness.gain.value = 0.28;
  input
    .connect(tubes)
    .connect(filter(audio, 'peaking', 900))
    .connect(filter(audio, 'lowpass', 3800))
    .connect(loudness)
    .connect(output);
  return input;
}

function blow(audio: AudioContext, noise: AudioBuffer, pitch: number, at: number): Sound {
  const hz = hzOf(pitch);
  const output = audio.createGain();
  output.gain.setValueAtTime(0, at);
  output.gain.linearRampToValueAtTime(0.42, at + 0.045);
  output.gain.linearRampToValueAtTime(0.32, at + 0.2);
  const reed = audio.createOscillator();
  reed.type = 'sawtooth';
  reed.frequency.value = hz;
  // From slightly below, like players do
  reed.detune.setValueAtTime(-70, at);
  reed.detune.linearRampToValueAtTime(0, at + 0.07);
  const vibrato = audio.createOscillator();
  vibrato.frequency.value = 5.2;
  const depth = audio.createGain();
  depth.gain.setValueAtTime(0, at + 0.25);
  depth.gain.linearRampToValueAtTime(14, at + 0.7);
  vibrato.connect(depth).connect(reed.detune);
  const body = filter(audio, 'peaking', 1100, 1.2);
  body.gain.value = 9;
  const bell = filter(audio, 'lowpass', Math.min(hz * 5, 4200), 1);
  reed.connect(body).connect(bell).connect(output);
  const breath = audio.createBufferSource();
  breath.buffer = noise;
  breath.loop = true;
  const air = audio.createGain();
  air.gain.value = 0.05;
  breath
    .connect(filter(audio, 'bandpass', 2600))
    .connect(air)
    .connect(output);
  const sources = [reed, vibrato, breath];
  for (const source of sources) source.start(at);
  return { output, sources, releaseSeconds: 0.12 };
}
