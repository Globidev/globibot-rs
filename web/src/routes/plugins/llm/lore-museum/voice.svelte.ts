/* eslint-disable svelte/prefer-svelte-reactivity -- the map isn't reactive, on purpose */
import type { Vector3Like } from 'three';

// Voices, through the same connection as everything else: Opus packets of 20 ms, which the llm
// plugin passes on to whoever is close enough. The browser does the compression.

/** Same in the llm plugin, which doesn't send anything from further away */
const HEARING_DISTANCE = 14;
// Up to here they're as loud as can be
const CLOSE_DISTANCE = 2.5;
const BITS_PER_SECOND = 28_000;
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
const COLLECTOR = `registerProcessor('collector', class extends AudioWorkletProcessor {
  frame = new Float32Array(sampleRate / 50);
  filled = 0;
  process([[samples]]) {
    for (const sample of samples ?? []) {
      this.frame[this.filled++] = sample;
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

  let mic: { stop: () => void } | null = null;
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
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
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
      encoder.configure({ ...OPUS, sampleRate, bitrate: BITS_PER_SECOND });
      const collector = new AudioWorkletNode(context, 'collector', {
        numberOfOutputs: 0,
        channelCount: 1,
        channelCountMode: 'explicit'
      });
      let sent = 0;
      collector.port.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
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
    mic?.stop();
    mic = null;
  }

  async function startTalking() {
    if (!isSupported || isHeld) return;
    isHeld = true;
    clearTimeout(tailTimeout);
    clearTimeout(idleTimeout);
    if (!mic) {
      if (isAsking) return;
      isAsking = true;
      try {
        const opened = await openMic();
        if (isClosed) return opened.stop();
        mic = opened;
      } catch (why) {
        console.warn('No microphone:', why);
        show('No microphone: is it allowed for this site in your browser?');
        return;
      } finally {
        isAsking = false;
      }
      // The browser's question took the key away
      if (!isHeld) {
        show('Ready! Hold F, or the microphone button, while you talk');
        idleTimeout = setTimeout(closeMic, MIC_IDLE_MS);
        return;
      }
    }
    isTalking = true;
  }

  function stopTalking() {
    if (!isHeld) return;
    isHeld = false;
    if (!isTalking) return;
    tailTimeout = setTimeout(() => (isTalking = false), TAIL_MS);
    idleTimeout = setTimeout(closeMic, MIC_IDLE_MS);
  }

  return {
    isSupported,
    get isTalking() {
      return isTalking;
    },
    /** For a few seconds, empty the rest of the time */
    get notice() {
      return notice;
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
    place(ear: { position: Vector3Like; yaw: number }, people: Map<number, Vector3Like>) {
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
      closeMic();
      for (const id of [...speakers.keys()]) removeSpeaker(id);
      output?.context.close();
      output = null;
    }
  };
}
