import { FPS } from './sendcms-preset';
import { scheduleSfxAtTime } from './audio-engine';
import { scheduleBgmTrack } from './bgm-presets';
import { TimelinePlan, VIDEO_HEIGHT, VIDEO_WIDTH } from './video-renderer';

export interface MasterAudioMixOptions {
  bgmBuffer?: AudioBuffer | null;
  voiceVolume?: number;
  musicVolume?: number;
  autoDuck?: boolean;
}

export function encodeAudioBufferToWavBlob(audioBuffer: AudioBuffer): Blob {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Renders the entire master soundtrack (per-scene voices placed at st.voiceStartFrame + SFX cues + optional looping BGM)
 * offline in sample-exact time, completely immune to UI/CPU frame-rate drift.
 */
export async function renderOfflineMasterAudioWav(
  timeline: TimelinePlan,
  audioBuffers: Record<number, AudioBuffer>,
  options: MasterAudioMixOptions = {}
): Promise<Blob> {
  const sampleRate = 48000;
  const totalSec = Math.max(0.5, timeline.totalFrames / FPS);
  const totalSamples = Math.max(1, Math.ceil(totalSec * sampleRate));
  const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

  const voiceLevel = options.voiceVolume ?? 1;
  const musicLevel = options.musicVolume ?? 0.25;
  const autoDuck = options.autoDuck ?? true;

  const masterGain = offlineCtx.createGain();
  masterGain.gain.setValueAtTime(1, 0);
  masterGain.connect(offlineCtx.destination);

  const voiceGain = offlineCtx.createGain();
  voiceGain.gain.setValueAtTime(voiceLevel, 0);
  voiceGain.connect(masterGain);

  for (const st of timeline.scenes) {
    const buffer = audioBuffers[st.index];
    if (!buffer) continue;
    const src = offlineCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(voiceGain);
    src.start(st.voiceStartFrame / FPS);
  }

  for (const cue of timeline.sfxCues) {
    scheduleSfxAtTime(offlineCtx, masterGain, cue.sound, cue.frame / FPS, cue.gain);
  }

  if (options.bgmBuffer && musicLevel > 0.001) {
    const musicGain = offlineCtx.createGain();
    musicGain.gain.setValueAtTime(musicLevel, 0);
    musicGain.connect(masterGain);
    scheduleBgmTrack({
      ctx: offlineCtx,
      musicVolumeGain: musicGain,
      bgmBuffer: options.bgmBuffer,
      timeline,
      startFrame: 0,
      anchorTimeSec: 0,
      autoDuck,
      fps: FPS,
    });
  }

  const rendered = await offlineCtx.startRendering();
  return encodeAudioBufferToWavBlob(rendered);
}

/**
 * Encodes every single video frame deterministically using WebCodecs VideoEncoder (VP8 -> IVF)
 * so frame N is guaranteed to live at timestamp N/FPS regardless of render speed.
 */
export async function encodeFramesToIvfBlob(
  totalFrames: number,
  renderFrame: (ctx: CanvasRenderingContext2D, frame: number) => void,
  onProgress: (ratio: number, renderedFrame: number, totalFrames: number) => void,
  signal?: AbortSignal
): Promise<Blob | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  try {
    const support = await VideoEncoder.isConfigSupported({
      codec: 'vp8',
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      bitrate: 14_000_000,
      framerate: FPS,
    });
    if (!support.supported) {
      return null;
    }
  } catch {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const chunks: Uint8Array[] = [];
  let encoderErr: Error | null = null;

  const encoder = new VideoEncoder({
    output: (chunk) => {
      const payload = new Uint8Array(chunk.byteLength);
      chunk.copyTo(payload);

      const header = new ArrayBuffer(12);
      const hv = new DataView(header);
      hv.setUint32(0, payload.byteLength, true);
      const pts = Math.round((chunk.timestamp * FPS) / 1_000_000);
      hv.setUint32(4, pts >>> 0, true);
      hv.setUint32(8, Math.floor(pts / 0x100000000), true);

      chunks.push(new Uint8Array(header));
      chunks.push(payload);
    },
    error: (err) => {
      encoderErr = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec: 'vp8',
    width: VIDEO_WIDTH,
    height: VIDEO_HEIGHT,
    bitrate: 14_000_000,
    framerate: FPS,
    latencyMode: 'quality',
  });

  const frameDurationUs = Math.round(1_000_000 / FPS);

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal?.aborted) {
        throw new DOMException('Render cancelled by user', 'AbortError');
      }
      if (encoderErr) throw encoderErr;

      renderFrame(ctx, frame);
      const vf = new VideoFrame(canvas, {
        timestamp: Math.round((frame * 1_000_000) / FPS),
        duration: frameDurationUs,
      });
      encoder.encode(vf, { keyFrame: frame % (FPS * 2) === 0 });
      vf.close();

      if (encoder.encodeQueueSize > 12) {
        await encoder.flush();
      }
      if (frame % 12 === 0 || frame === totalFrames - 1) {
        onProgress((frame + 1) / Math.max(1, totalFrames), frame + 1, totalFrames);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    await encoder.flush();
    if (encoderErr) throw encoderErr;
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close();
    }
  }

  // 32-byte IVF file header (DKIF / VP80)
  const fileHeader = new ArrayBuffer(32);
  const fv = new DataView(fileHeader);
  fv.setUint8(0, 0x44); // D
  fv.setUint8(1, 0x4b); // K
  fv.setUint8(2, 0x49); // I
  fv.setUint8(3, 0x46); // F
  fv.setUint16(4, 0, true); // version
  fv.setUint16(6, 32, true); // header size
  fv.setUint8(8, 0x56); // V
  fv.setUint8(9, 0x50); // P
  fv.setUint8(10, 0x38); // 8
  fv.setUint8(11, 0x30); // 0
  fv.setUint16(12, VIDEO_WIDTH, true);
  fv.setUint16(14, VIDEO_HEIGHT, true);
  fv.setUint32(16, FPS, true); // timebase denominator (rate)
  fv.setUint32(20, 1, true); // timebase numerator (scale)
  fv.setUint32(24, totalFrames, true);
  fv.setUint32(28, 0, true);

  const blobParts: BlobPart[] = [
    fileHeader,
    ...chunks.map((c) => new Uint8Array(c).buffer),
  ];
  return new Blob(blobParts, { type: 'application/octet-stream' });
}
