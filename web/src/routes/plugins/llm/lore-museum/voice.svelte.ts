/* eslint-disable svelte/prefer-svelte-reactivity -- the map isn't reactive, on purpose */
import type { Vector3Like } from 'three';
import { createGrowl } from './growl';

// Voices, through the same connection as everything else: Opus packets of 20 ms, which the llm
// plugin passes on to whoever is close enough. The browser does the compression.

/** Same in the llm plugin, which doesn't send anything from further away */
const HEARING_DISTANCE = 14;
/** Same for whoever sings on the stage */
export const STAGE_HEARING_DISTANCE = 24;
// Up to here they're as loud as can be
const CLOSE_DISTANCE = 2.5;
const STAGE_CLOSE_DISTANCE = 9;
const BITS_PER_SECOND = 28_000;
const SINGING_BITS_PER_SECOND = 64_000;
const PLAYED_RATE = 48_000;
// Waiting for the first packet's followers: the network isn't regular
const DELAY_SECONDS = 0.12;
// Rather a gap than voices that lag further and further behind
const MAX_DELAY_SECONDS = 0.3;
// The end of the last word, after the key is up
const TAIL_MS = 200;
const TALKING_MS = 300;
// Then the browser stops showing that the microphone is on
const MIC_IDLE_MS = 60_000;
const NOTICE_MS = 5000;

// Collects 20 ms of the microphone at a time
const COLLECTOR = `const createGrowl = ${createGrowl};
registerProcessor('collector', class extends AudioWorkletProcessor {
  frame = new Float32Array(sampleRate / 50);
  filled = 0;
  growl = null;
  constructor() {
    super();
    this.port.onmessage = ({ data }) => (this.growl = data ? createGrowl(sampleRate) : null);
  }
  process([[samples]]) {
    for (const sample of samples ?? []) {
      this.frame[this.filled++] = this.growl ? this.growl(sample) : sample;
      if (this.filled < this.frame.length) continue;
      this.port.postMessage(this.frame);
      this.frame = new Float32Array(sampleRate / 50);
      this.filled = 0;
    }
    return true;
  }
});`;

const OPUS = { codec: 'opus', numberOfChannels: 1 };

/**
 * When to play what just arrived, given when the packet before it ends. Null to drop it. In seconds,
 * like the clock of the audio
 */
export function playAt(previousEnd: number, now: number): number | null {
  if (previousEnd < now) return now + DELAY_SECONDS;
  return previousEnd - now > MAX_DELAY_SECONDS ? null : previousEnd;
}

/** From 0 to 1, for a meter: people hear loudness, not amplitude */
export function levelOf(samples: Float32Array): number {
  const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
  // From -60 dB to -10 dB
  return Math.min(Math.max((10 * Math.log10(power + 1e-9) + 60) / 50, 0), 1);
}

type Speaker = {
  decoder: AudioDecoder;
  panner: PannerNode;
  end: number;
  heardAt: number;
};

export type Voices = ReturnType<typeof createVoices>;

export function createVoices(send: (packet: Uint8Array<ArrayBuffer>) => void) {
  const isSupported =
    'AudioEncoder' in window && 'AudioDecoder' in window && 'AudioWorkletNode' in window;
  let isTalking = $state(false);
  let notice = $state('');
  let noticeTimeout: ReturnType<typeof setTimeout>;

  let output: { context: AudioContext; volume: GainNode } | null = null;
  let volume = 1;
  const speakers = new Map<number, Speaker>();

  // The id of the one to use, empty for the browser's default
  let microphone = '';
  // Browsers only tell once they may use one
  let microphones = $state.raw<{ id: string; label: string }[]>([]);
  // The microphone is on for its meter, nobody hears it
  let isTesting = $state(false);
  let level = $state(0);
  let mic = $state.raw<{
    label: string;
    growl: (isGrowling: boolean) => void;
    stop: () => void;
  } | null>(null);
  // On stage: it stays on, for more than words
  let isSinging = false;
  let isGrowling = false;
  let isAsking = false;
  // The key or the button is down
  let isHeld = false;
  let tailTimeout: ReturnType<typeof setTimeout>;
  let idleTimeout: ReturnType<typeof setTimeout>;
  let isClosed = false;

  function show(text: string) {
    notice = text;
    clearTimeout(noticeTimeout);
    noticeTimeout = setTimeout(() => (notice = ''), NOTICE_MS);
  }

  /** Browsers only play sound after a click or a key */
  function wake() {
    if (!isSupported || isClosed) return;
    if (!output) {
      const context = new AudioContext({ sampleRate: PLAYED_RATE });
      const gain = context.createGain();
      gain.gain.value = volume;
      gain.connect(context.destination);
      output = { context, volume: gain };
    }
    if (output.context.state !== 'running') output.context.resume().catch(() => {});
  }

  function addSpeaker(id: number, { context, volume }: NonNullable<typeof output>): Speaker {
    const panner = new PannerNode(context, {
      panningModel: 'HRTF',
      distanceModel: 'linear',
      refDistance: CLOSE_DISTANCE,
      maxDistance: HEARING_DISTANCE
    });
    panner.connect(volume);
    const decoder = new AudioDecoder({
      output(data) {
        const start = playAt(speaker.end, context.currentTime);
        if (start !== null) {
          const buffer = context.createBuffer(1, data.numberOfFrames, data.sampleRate);
          data.copyTo(buffer.getChannelData(0), { planeIndex: 0, format: 'f32-planar' });
          const source = new AudioBufferSourceNode(context, { buffer });
          source.connect(panner);
          source.start(start);
          speaker.end = start + buffer.duration;
        }
        data.close();
      },
      // Something that isn't Opus. The next packet starts over
      error: () => removeSpeaker(id)
    });
    decoder.configure({ ...OPUS, sampleRate: PLAYED_RATE });
    const speaker = { decoder, panner, end: 0, heardAt: 0 };
    speakers.set(id, speaker);
    return speaker;
  }

  function removeSpeaker(id: number) {
    const speaker = speakers.get(id);
    if (!speaker) return;
    speakers.delete(id);
    speaker.panner.disconnect();
    if (speaker.decoder.state !== 'closed') speaker.decoder.close();
  }

  async function openMic() {
    const ask = (deviceId?: ConstrainDOMString) =>
      navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId,
          echoCancellation: true,
          // They take singing for noise
          noiseSuppression: !isSinging,
          autoGainControl: !isSinging
        }
      });
    const stream = microphone
      ? await ask({ exact: microphone }).catch((why) => {
          // Unplugged: rather another one than none
          if (why instanceof DOMException && why.name === 'NotAllowedError') throw why;
          return ask();
        })
      : await ask();
    listMicrophones();
    // At the rate of the microphone, unlike the output: Firefox can't convert it
    const context = new AudioContext();
    const close = () => {
      stream.getTracks().forEach((track) => track.stop());
      context.close();
    };
    try {
      const url = URL.createObjectURL(new Blob([COLLECTOR], { type: 'text/javascript' }));
      await context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
      const encoder = new AudioEncoder({
        output(chunk) {
          const packet = new Uint8Array(chunk.byteLength);
          chunk.copyTo(packet);
          send(packet);
        },
        error(why) {
          console.error('Failed to encode the microphone:', why);
          closeMic();
        }
      });
      const { sampleRate } = context;
      const bitrate = isSinging ? SINGING_BITS_PER_SECOND : BITS_PER_SECOND;
      encoder.configure({ ...OPUS, sampleRate, bitrate });
      const collector = new AudioWorkletNode(context, 'collector', {
        numberOfOutputs: 0,
        channelCount: 1,
        channelCountMode: 'explicit'
      });
      collector.port.postMessage(isGrowling);
      let sent = 0;
      collector.port.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
        if (isTesting) level = Math.max(levelOf(data), level * 0.9);
        if (!isTalking || encoder.state !== 'configured') return;
        const audio = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: data.length,
          numberOfChannels: 1,
          timestamp: (sent++ * data.length * 1e6) / sampleRate,
          data
        });
        encoder.encode(audio);
        audio.close();
      };
      context.createMediaStreamSource(stream).connect(collector);
      return {
        label: stream.getAudioTracks()[0].label,
        growl: (isGrowling: boolean) => collector.port.postMessage(isGrowling),
        stop() {
          close();
          if (encoder.state !== 'closed') encoder.close();
        }
      };
    } catch (why) {
      close();
      throw why;
    }
  }

  function closeMic() {
    clearTimeout(idleTimeout);
    isTalking = false;
    level = 0;
    mic?.stop();
    mic = null;
  }

  async function listMicrophones() {
    const devices = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
    microphones = devices
      .filter(
        ({ kind, label, deviceId }) => kind === 'audioinput' && label && deviceId !== 'default'
      )
      .map(({ deviceId, label }) => ({ id: deviceId, label }));
  }
  if (isSupported) {
    listMicrophones();
    navigator.mediaDevices?.addEventListener('devicechange', listMicrophones);
  }

  /** Whether it's on now. Not when it's being asked for already */
  async function ensureMic(): Promise<boolean> {
    if (mic) return true;
    if (isAsking) return false;
    isAsking = true;
    try {
      let wanted: string;
      let opened: Awaited<ReturnType<typeof openMic>>;
      for (;;) {
        wanted = microphone;
        opened = await openMic();
        if (isClosed || wanted === microphone) break;
        // Another one was chosen in the meantime
        opened.stop();
      }
      if (isClosed) {
        opened.stop();
        return false;
      }
      mic = opened;
      return true;
    } catch (why) {
      console.warn('No microphone:', why);
      isTesting = false;
      show('No microphone: is it allowed for this site in your browser?');
      return false;
    } finally {
      isAsking = false;
    }
  }

  function closeMicLater() {
    clearTimeout(idleTimeout);
    idleTimeout = setTimeout(() => !isTesting && closeMic(), MIC_IDLE_MS);
  }

  async function startTest() {
    isTesting = true;
    // Stopped before the browser had an answer
    if ((await ensureMic()) && !isTesting && !isHeld) closeMic();
  }

  function stopTest() {
    if (!isTesting) return;
    isTesting = false;
    if (!isHeld) closeMic();
  }

  async function startTalking() {
    if (!isSupported || isHeld) return;
    isHeld = true;
    clearTimeout(tailTimeout);
    clearTimeout(idleTimeout);
    if (!mic) {
      if (!(await ensureMic())) return;
      // The browser's question took the key away
      if (!isHeld) {
        show('Ready! Hold F, or the microphone button, while you talk');
        closeMicLater();
        return;
      }
    }
    isTalking = true;
  }

  function stopTalking() {
    if (!isHeld || isSinging) return;
    isHeld = false;
    if (!isTalking) return;
    tailTimeout = setTimeout(() => (isTalking = false), TAIL_MS);
    closeMicLater();
  }

  function toggleSinging() {
    if (!isSinging) return;
    const wasTalking = isTalking;
    isTalking = false;
    isHeld = false;
    if (!wasTalking) startTalking();
  }

  return {
    isSupported,
    /** On stage the microphone stays on, without holding a key */
    setSinging(sings: boolean) {
      if (!isSupported || sings === isSinging) return;
      isSinging = sings;
      isHeld = false;
      clearTimeout(tailTimeout);
      // It's opened differently
      closeMic();
      if (sings) startTalking();
    },
    /** Mutes it, or tries again */
    toggleSinging,
    setGrowling(growls: boolean) {
      isGrowling = growls;
      mic?.growl(growls);
    },
    get isTalking() {
      return isTalking;
    },
    /** For a few seconds, empty the rest of the time */
    get notice() {
      return notice;
    },
    get microphones() {
      return microphones;
    },
    get isTesting() {
      return isTesting;
    },
    /** While testing, from 0 to 1 */
    get level() {
      return level;
    },
    /** The name of the one that's on */
    get usedMicrophone() {
      return mic?.label ?? null;
    },
    startTest,
    stopTest,
    setMicrophone(id: string) {
      if (id === microphone) return;
      microphone = id;
      if (!mic) return;
      closeMic();
      if (isTesting) startTest();
    },
    wake,
    startTalking,
    stopTalking,
    /** From 0 to 1 */
    setVolume(share: number) {
      volume = share;
      if (output) output.volume.gain.value = share;
    },
    receive(id: number, packet: Uint8Array<ArrayBuffer>) {
      if (output?.context.state !== 'running') return;
      const speaker = speakers.get(id) ?? addSpeaker(id, output);
      speaker.heardAt = performance.now();
      // The time doesn't matter, they're played in the order they come
      speaker.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: 0, data: packet }));
    },
    isHeard: (id: number) =>
      performance.now() - (speakers.get(id)?.heardAt ?? -Infinity) < TALKING_MS,
    /** Where everyone is, with every frame. Forgets the speakers who aren't there */
    place(
      ear: { position: Vector3Like; yaw: number },
      people: Map<number, Vector3Like>,
      singer: number | null = null
    ) {
      if (!output) return;
      const { listener } = output.context;
      const { x, y, z } = ear.position;
      const [forwardX, forwardZ] = [-Math.sin(ear.yaw), -Math.cos(ear.yaw)];
      if (listener.positionX) {
        listener.positionX.value = x;
        listener.positionY.value = y;
        listener.positionZ.value = z;
        listener.forwardX.value = forwardX;
        listener.forwardZ.value = forwardZ;
      } else {
        // Firefox
        listener.setPosition(x, y, z);
        listener.setOrientation(forwardX, 0, forwardZ, 0, 1, 0);
      }
      for (const [id, { panner }] of speakers) {
        const position = people.get(id);
        if (!position) {
          removeSpeaker(id);
          continue;
        }
        // From the speakers of the stage
        panner.maxDistance = id === singer ? STAGE_HEARING_DISTANCE : HEARING_DISTANCE;
        panner.refDistance = id === singer ? STAGE_CLOSE_DISTANCE : CLOSE_DISTANCE;
        panner.positionX.value = position.x;
        // From their mouth, about as high as our ears
        panner.positionY.value = y;
        panner.positionZ.value = position.z;
      }
    },
    close() {
      isClosed = true;
      clearTimeout(tailTimeout);
      clearTimeout(noticeTimeout);
      navigator.mediaDevices?.removeEventListener('devicechange', listMicrophones);
      closeMic();
      for (const id of [...speakers.keys()]) removeSpeaker(id);
      output?.context.close();
      output = null;
    }
  };
}
