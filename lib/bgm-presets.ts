import { BgmTrackId } from './video-types';
import { TimelinePlan } from './video-renderer';

export interface BgmPresetInfo {
  id: Exclude<BgmTrackId, 'custom'>;
  label: string;
  mood: string;
  bpm?: number;
}

export const BGM_PRESETS: BgmPresetInfo[] = [
  { id: 'none', label: 'No Music', mood: 'Voice + SFX only' },
  { id: 'ambient-tech', label: 'Ambient Pulse', mood: 'Warm synth · 100 BPM', bpm: 100 },
  { id: 'lofi-chill', label: 'Lo-Fi Focus', mood: 'Mellow keys · 80 BPM', bpm: 80 },
  { id: 'upbeat-modern', label: 'Modern Drive', mood: 'Crisp pulse · 120 BPM', bpm: 120 },
  { id: 'cinematic-rise', label: 'Clean Cinematic', mood: 'Soft strings · 75 BPM', bpm: 75 },
];

const cachedBuiltinBuffers = new Map<string, AudioBuffer>();

function wrapTailIntoLoopBuffer(rendered: AudioBuffer, loopSec: number): AudioBuffer {
  const sampleRate = rendered.sampleRate;
  const loopSamples = Math.round(loopSec * sampleRate);
  const out = new AudioBuffer({
    numberOfChannels: rendered.numberOfChannels,
    length: loopSamples,
    sampleRate,
  });

  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const src = rendered.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < loopSamples; i++) {
      dst[i] = src[i] ?? 0;
    }
    const tailLen = Math.min(loopSamples, src.length - loopSamples);
    for (let i = 0; i < tailLen; i++) {
      dst[i] = Math.max(-0.98, Math.min(0.98, dst[i] + (src[loopSamples + i] ?? 0)));
    }
  }
  return out;
}

function scheduleWarmPad(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  freqs: number[],
  startSec: number,
  durationSec: number,
  gainAmount: number,
  cutoffHz = 850
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, startSec);
  filter.Q.setValueAtTime(0.6, startSec);

  const env = ctx.createGain();
  const attack = Math.min(0.35, durationSec * 0.25);
  const release = Math.min(0.55, durationSec * 0.3);
  env.gain.setValueAtTime(0.0001, startSec);
  env.gain.linearRampToValueAtTime(gainAmount, startSec + attack);
  env.gain.setValueAtTime(gainAmount * 0.88, Math.max(startSec + attack, startSec + durationSec - release));
  env.gain.exponentialRampToValueAtTime(0.0001, startSec + durationSec + 0.35);

  filter.connect(env);
  env.connect(dest);

  freqs.forEach((f, idx) => {
    [-4, 4].forEach((detuneCents) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, startSec);
      osc.detune.setValueAtTime(detuneCents, startSec);
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.5 / freqs.length, startSec);
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(startSec);
      osc.stop(startSec + durationSec + 0.4);
    });
  });
}

function schedulePluckNote(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  freq: number,
  startSec: number,
  decaySec: number,
  gainAmount: number,
  waveform: OscillatorType = 'triangle',
  cutoffHz = 1600
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, startSec);
  filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoffHz * 0.35), startSec + decaySec);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startSec);
  env.gain.linearRampToValueAtTime(gainAmount, startSec + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, startSec + decaySec);

  const osc = ctx.createOscillator();
  osc.type = waveform;
  osc.frequency.setValueAtTime(freq, startSec);

  const overtone = ctx.createOscillator();
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2, startSec);
  const overtoneGain = ctx.createGain();
  overtoneGain.gain.setValueAtTime(0.22, startSec);

  osc.connect(filter);
  overtone.connect(overtoneGain);
  overtoneGain.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc.start(startSec);
  osc.stop(startSec + decaySec + 0.04);
  overtone.start(startSec);
  overtone.stop(startSec + decaySec + 0.04);
}

function scheduleSoftKick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  startSec: number,
  gainAmount: number
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(118, startSec);
  osc.frequency.exponentialRampToValueAtTime(46, startSec + 0.11);

  env.gain.setValueAtTime(0.0001, startSec);
  env.gain.linearRampToValueAtTime(gainAmount, startSec + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.16);

  osc.connect(env);
  env.connect(dest);
  osc.start(startSec);
  osc.stop(startSec + 0.18);
}

function scheduleSoftTick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  startSec: number,
  gainAmount: number
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(5200, startSec);
  filter.Q.setValueAtTime(2.2, startSec);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startSec);
  env.gain.linearRampToValueAtTime(gainAmount, startSec + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.045);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);
  src.start(startSec);
  src.stop(startSec + 0.05);
}

function createWhiteNoiseBuffer(ctx: OfflineAudioContext, sec = 0.08): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * sec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Deterministic LCG PRNG so audio renders identically every time
  let seed = 0x1337beef;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buf;
}

/**
 * Generates a warm, studio-clean, seamlessly looping stereo AudioBuffer for the selected preset.
 * Rendered once and cached in memory for zero-latency live preview + deterministic MP4 export.
 */
export async function getBuiltinBgmBuffer(
  trackId: Exclude<BgmTrackId, 'none' | 'custom'>,
  sampleRate = 48000
): Promise<AudioBuffer> {
  const cacheKey = `${trackId}:${sampleRate}`;
  const cached = cachedBuiltinBuffers.get(cacheKey);
  if (cached) return cached;

  let loopSec = 9.6;
  if (trackId === 'lofi-chill') loopSec = 12.0;
  else if (trackId === 'upbeat-modern') loopSec = 8.0;
  else if (trackId === 'cinematic-rise') loopSec = 12.8;

  const tailSec = 1.6;
  const offlineCtx = new OfflineAudioContext(
    2,
    Math.ceil((loopSec + tailSec) * sampleRate),
    sampleRate
  );

  const bus = offlineCtx.createGain();
  bus.gain.setValueAtTime(0.72, 0);
  bus.connect(offlineCtx.destination);

  const noiseBuf = createWhiteNoiseBuffer(offlineCtx);

  if (trackId === 'ambient-tech') {
    // 100 BPM: 1 beat = 0.6s, 1 bar = 2.4s, 4 bars = 9.6s
    const bar = 2.4;
    const beat = 0.6;
    const chords = [
      { bass: 130.81, notes: [261.63, 329.63, 392.0, 493.88, 587.33] }, // Cmaj9
      { bass: 110.0, notes: [220.0, 261.63, 329.63, 392.0, 493.88] }, // Am9
      { bass: 87.31, notes: [174.61, 220.0, 261.63, 329.63, 392.0] }, // Fmaj9
      { bass: 98.0, notes: [196.0, 246.94, 293.66, 329.63, 440.0] }, // G6
    ];

    chords.forEach((ch, b) => {
      const t0 = b * bar;
      scheduleWarmPad(offlineCtx, bus, ch.notes.slice(0, 4), t0, bar, 0.24, 780);
      schedulePluckNote(offlineCtx, bus, ch.bass, t0, 1.4, 0.22, 'sine', 420);
      schedulePluckNote(offlineCtx, bus, ch.bass, t0 + beat * 2.5, 0.85, 0.14, 'sine', 380);
      // Soft ambient arp
      for (let step = 0; step < 4; step++) {
        const arpFreq = ch.notes[(step + 1) % ch.notes.length];
        schedulePluckNote(
          offlineCtx,
          bus,
          arpFreq,
          t0 + step * beat,
          0.55,
          0.085,
          'sine',
          1300
        );
      }
      scheduleSoftKick(offlineCtx, bus, t0, 0.16);
      scheduleSoftKick(offlineCtx, bus, t0 + beat * 2, 0.11);
    });
  } else if (trackId === 'lofi-chill') {
    // 80 BPM: 1 beat = 0.75s, 1 bar = 3.0s, 4 bars = 12.0s
    const bar = 3.0;
    const beat = 0.75;
    const chords = [
      { bass: 73.42, keys: [293.66, 349.23, 440.0, 523.25, 659.25] }, // Dm9
      { bass: 98.0, keys: [246.94, 329.63, 349.23, 440.0, 587.33] }, // G13
      { bass: 65.41, keys: [261.63, 329.63, 392.0, 493.88, 587.33] }, // Cmaj9
      { bass: 110.0, keys: [220.0, 293.66, 329.63, 392.0, 523.25] }, // Am11
    ];

    chords.forEach((ch, b) => {
      const t0 = b * bar;
      // Warm Rhodes chord strum
      ch.keys.slice(0, 4).forEach((f, idx) => {
        schedulePluckNote(offlineCtx, bus, f, t0 + idx * 0.025, 2.2, 0.095, 'sine', 1050);
      });
      scheduleWarmPad(offlineCtx, bus, ch.keys.slice(0, 3), t0, bar, 0.14, 650);
      schedulePluckNote(offlineCtx, bus, ch.bass, t0, 1.8, 0.24, 'triangle', 360);
      schedulePluckNote(offlineCtx, bus, ch.bass * 1.5, t0 + beat * 2.5, 0.9, 0.12, 'triangle', 360);

      // Gentle lo-fi groove
      scheduleSoftKick(offlineCtx, bus, t0, 0.22);
      scheduleSoftKick(offlineCtx, bus, t0 + beat * 2.5, 0.15);
      for (let h = 0; h < 8; h++) {
        scheduleSoftTick(offlineCtx, bus, noiseBuf, t0 + h * (beat * 0.5), h % 2 === 1 ? 0.032 : 0.018);
      }
    });
  } else if (trackId === 'upbeat-modern') {
    // 120 BPM: 1 beat = 0.5s, 1 bar = 2.0s, 4 bars = 8.0s
    const bar = 2.0;
    const beat = 0.5;
    const chords = [
      { bass: 82.41, notes: [329.63, 392.0, 493.88, 587.33] }, // Em7
      { bass: 65.41, notes: [261.63, 329.63, 392.0, 493.88] }, // Cmaj7
      { bass: 98.0, notes: [293.66, 392.0, 493.88, 587.33] }, // G
      { bass: 73.42, notes: [293.66, 392.0, 440.0, 587.33] }, // Dsus4
    ];

    chords.forEach((ch, b) => {
      const t0 = b * bar;
      scheduleWarmPad(offlineCtx, bus, ch.notes.slice(0, 3), t0, bar, 0.16, 950);
      // 8th-note modern tech pluck
      for (let step = 0; step < 8; step++) {
        const freq = ch.notes[step % ch.notes.length];
        schedulePluckNote(
          offlineCtx,
          bus,
          freq,
          t0 + step * (beat * 0.5),
          0.32,
          step % 2 === 0 ? 0.11 : 0.075,
          'triangle',
          1650
        );
      }
      // Four-on-the-floor soft bass + pulse kick
      for (let k = 0; k < 4; k++) {
        scheduleSoftKick(offlineCtx, bus, t0 + k * beat, 0.22);
        schedulePluckNote(offlineCtx, bus, ch.bass, t0 + k * beat + 0.25, 0.28, 0.18, 'triangle', 450);
        scheduleSoftTick(offlineCtx, bus, noiseBuf, t0 + k * beat + 0.25, 0.036);
      }
    });
  } else {
    // cinematic-rise: 75 BPM: 1 beat = 0.8s, 1 bar = 3.2s, 4 bars = 12.8s
    const bar = 3.2;
    const beat = 0.8;
    const chords = [
      { bass: 110.0, notes: [220.0, 261.63, 329.63, 493.88] }, // Am9
      { bass: 87.31, notes: [174.61, 261.63, 329.63, 392.0] }, // Fmaj9
      { bass: 65.41, notes: [261.63, 329.63, 392.0, 523.25] }, // C
      { bass: 98.0, notes: [196.0, 293.66, 392.0, 440.0] }, // G6
    ];

    chords.forEach((ch, b) => {
      const t0 = b * bar;
      scheduleWarmPad(offlineCtx, bus, ch.notes, t0, bar, 0.28, 920);
      schedulePluckNote(offlineCtx, bus, ch.bass, t0, 2.5, 0.22, 'sine', 340);
      // Felt piano motif
      [0, 1, 2, 3].forEach((p) => {
        schedulePluckNote(
          offlineCtx,
          bus,
          ch.notes[p % ch.notes.length] * (p === 3 ? 1.5 : 1),
          t0 + p * beat,
          1.4,
          0.095,
          'sine',
          1200
        );
      });
    });
  }

  const rendered = await offlineCtx.startRendering();
  const loopBuf = wrapTailIntoLoopBuffer(rendered, loopSec);
  cachedBuiltinBuffers.set(cacheKey, loopBuf);
  return loopBuf;
}

/**
 * Schedules a looping background music buffer onto `musicVolumeGain` with smooth fade-in/fade-out
 * and optional automatic speech ducking so Urdu voiceover stays crisp and intelligible.
 */
export function scheduleBgmTrack(params: {
  ctx: BaseAudioContext;
  musicVolumeGain: AudioNode;
  bgmBuffer: AudioBuffer;
  timeline: TimelinePlan;
  startFrame: number;
  stopFrame?: number;
  anchorTimeSec: number;
  autoDuck: boolean;
  fps: number;
}): AudioNode[] {
  const {
    ctx,
    musicVolumeGain,
    bgmBuffer,
    timeline,
    startFrame,
    stopFrame,
    anchorTimeSec,
    autoDuck,
    fps,
  } = params;

  const endFrame = stopFrame !== undefined ? Math.min(timeline.totalFrames, stopFrame + 1) : timeline.totalFrames;
  const totalSec = Math.max(0.2, endFrame / fps);
  const startSec = Math.max(0, startFrame / fps);
  const remainingSec = Math.max(0.05, totalSec - startSec);
  const loopOffset = startSec % Math.max(0.05, bgmBuffer.duration);

  const src = ctx.createBufferSource();
  src.buffer = bgmBuffer;
  src.loop = true;

  // Fade envelope node (independent of duckGain so ramps never collide)
  const fadeGain = ctx.createGain();
  const fadeInDuration = stopFrame !== undefined ? 0.25 : 0.7;
  if (stopFrame !== undefined) {
    fadeGain.gain.setValueAtTime(0.001, anchorTimeSec);
    fadeGain.gain.linearRampToValueAtTime(1, anchorTimeSec + Math.min(fadeInDuration, remainingSec * 0.25));
  } else if (startSec < fadeInDuration) {
    const initialLevel = Math.max(0.001, startSec / fadeInDuration);
    fadeGain.gain.setValueAtTime(initialLevel, anchorTimeSec);
    fadeGain.gain.linearRampToValueAtTime(1, anchorTimeSec + (fadeInDuration - startSec));
  } else {
    fadeGain.gain.setValueAtTime(1, anchorTimeSec);
  }

  const fadeOutDuration = Math.min(stopFrame !== undefined ? 0.35 : 1.2, remainingSec * 0.25);
  const fadeOutAnchor = anchorTimeSec + Math.max(0, remainingSec - fadeOutDuration);
  fadeGain.gain.setValueAtTime(1, fadeOutAnchor);
  fadeGain.gain.linearRampToValueAtTime(0.0001, anchorTimeSec + remainingSec);

  // Auto-ducking envelope node
  const duckGain = ctx.createGain();
  const DUCK_LEVEL = 0.42;
  const FULL_LEVEL = 1.0;

  if (!autoDuck) {
    duckGain.gain.setValueAtTime(FULL_LEVEL, anchorTimeSec);
  } else {
    const isSpeakingAtStart = timeline.scenes.some((st) => {
      const vs = st.voiceStartFrame / fps;
      const ve = (st.voiceStartFrame + st.speechFrames) / fps;
      return startSec >= vs && startSec < ve;
    });
    duckGain.gain.setValueAtTime(isSpeakingAtStart ? DUCK_LEVEL : FULL_LEVEL, anchorTimeSec);

    for (const st of timeline.scenes) {
      const voiceStartGlobal = st.voiceStartFrame / fps;
      const voiceEndGlobal = (st.voiceStartFrame + st.speechFrames) / fps;
      if (voiceEndGlobal <= startSec || voiceStartGlobal >= totalSec) continue;

      const duckDownStartGlobal = Math.max(startSec, voiceStartGlobal - 0.22);
      const duckDownStartAnchor = anchorTimeSec + Math.max(0, duckDownStartGlobal - startSec);
      const voiceStartAnchor = anchorTimeSec + Math.max(0, voiceStartGlobal - startSec);
      const voiceEndAnchor = anchorTimeSec + Math.max(0, voiceEndGlobal - startSec);
      const recoverAnchor = Math.min(
        anchorTimeSec + remainingSec,
        voiceEndAnchor + 0.28
      );

      if (voiceStartGlobal > startSec) {
        duckGain.gain.setValueAtTime(FULL_LEVEL, duckDownStartAnchor);
        duckGain.gain.linearRampToValueAtTime(DUCK_LEVEL, voiceStartAnchor);
      } else {
        duckGain.gain.setValueAtTime(DUCK_LEVEL, anchorTimeSec);
      }

      duckGain.gain.setValueAtTime(DUCK_LEVEL, voiceEndAnchor);
      if (recoverAnchor > voiceEndAnchor) {
        duckGain.gain.linearRampToValueAtTime(FULL_LEVEL, recoverAnchor);
      }
    }
  }

  src.connect(fadeGain);
  fadeGain.connect(duckGain);
  duckGain.connect(musicVolumeGain);

  src.start(anchorTimeSec, loopOffset);
  src.stop(anchorTimeSec + remainingSec + 0.05);

  return [src, fadeGain, duckGain];
}
