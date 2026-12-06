'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Code2,
  ExternalLink,
  FileText,
  Film,
  GitFork,
  Layers,
  Loader2,
  Mic,
  Music,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Sparkles,
  Square,
  Star,
  Terminal,
  Type,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { FPS, SENDCMS_PROJECT } from '@/lib/sendcms-preset';
import {
  BgmTrackId,
  CaptionFontWeight,
  CaptionStyleSettings,
  RepoVideoProject,
  VideoThemeId,
  VideoTransitionId,
  VoiceName,
} from '@/lib/video-types';
import {
  DEFAULT_CAPTION_STYLE,
  formatFactsIntoSceneCaptions,
} from '@/lib/caption-engine';
import {
  LoadedMedia,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  computeTimeline,
  renderVideoFrame,
} from '@/lib/video-renderer';
import { decodeWavBase64, scheduleSfxAtTime } from '@/lib/audio-engine';
import {
  BGM_PRESETS,
  getBuiltinBgmBuffer,
  scheduleBgmTrack,
} from '@/lib/bgm-presets';
import {
  encodeFramesToIvfBlob,
  renderOfflineMasterAudioWav,
} from '@/lib/video-exporter';
import { ExportModal, ExportModalState } from './ExportModal';
import { VideoPreviewStage } from './VideoPreviewStage';

type WorkspaceTab = 'preview' | 'script' | 'facts' | 'setup';

const AUTOSAVE_STORAGE_KEY = 'reporeel_studio_autosave_v1';

interface StudioAutosaveSnapshot {
  version: 1;
  savedAt: string;
  repoInput: string;
  activeTab: WorkspaceTab;
  channelName: string;
  voiceName: VoiceName;
  pitchSemitones: number;
  themeId: VideoThemeId;
  transitionId: VideoTransitionId;
  bgmTrackId: BgmTrackId;
  voiceVolume: number;
  musicVolume: number;
  autoDuckMusic: boolean;
  captionStyle: CaptionStyleSettings;
  project: RepoVideoProject;
}

const CAPTION_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Crisp White', hex: '#F8FAFC' },
  { label: 'Studio Teal', hex: '#5EEAD4' },
  { label: 'Warm Amber', hex: '#FDE047' },
  { label: 'Neon Rose', hex: '#F9A8D4' },
  { label: 'Sky Blue', hex: '#93C5FD' },
];

const CAPTION_WEIGHT_OPTIONS: Array<{ value: CaptionFontWeight; label: string }> = [
  { value: 400, label: 'Regular' },
  { value: 600, label: 'SemiBold' },
  { value: 700, label: 'Bold' },
  { value: 800, label: 'ExtraBold' },
];

const VOICES: Array<{ id: VoiceName; tone: string }> = [
  { id: 'Kore', tone: 'Balanced' },
  { id: 'Puck', tone: 'Upbeat' },
  { id: 'Charon', tone: 'Deep' },
  { id: 'Fenrir', tone: 'Crisp' },
  { id: 'Zephyr', tone: 'Warm' },
];

const STYLE_THEMES: Array<{
  id: VideoThemeId;
  label: string;
  desc: string;
  swatches: [string, string];
}> = [
  { id: 'studio', label: 'Studio Dark', desc: 'Teal & Deep Navy', swatches: ['#060b14', '#2dd4bf'] },
  { id: 'minimalist', label: 'Minimalist', desc: 'Clean Paper & Slate', swatches: ['#f8fafc', '#0f172a'] },
  { id: 'cyberpunk', label: 'Cyberpunk', desc: 'Neon Magenta & Cyan', swatches: ['#070312', '#e879f9'] },
  { id: 'soft', label: 'Soft Pastel', desc: 'Warm Peach & Indigo', swatches: ['#fbf6f0', '#e07a5f'] },
];

const SCENE_TRANSITIONS: Array<{
  id: VideoTransitionId;
  label: string;
  desc: string;
}> = [
  { id: 'fade', label: 'Fade', desc: 'Smooth dip fade between scenes' },
  { id: 'slide', label: 'Slide', desc: 'Horizontal glide across frame' },
  { id: 'zoom', label: 'Zoom', desc: 'Dynamic camera scale push' },
  { id: 'dissolve', label: 'Dissolve', desc: 'Seamless cross-blend overlap' },
];

function formatPitchLabel(semitones: number): string {
  if (Math.abs(semitones) < 0.05) return '0.0 st · Natural';
  const sign = semitones > 0 ? '+' : '';
  const tone = semitones > 0 ? 'Higher' : 'Deeper';
  return `${sign}${semitones.toFixed(1)} st · ${tone}`;
}

export function StudioWorkspace() {
  const [project, setProject] = useState<RepoVideoProject>(SENDCMS_PROJECT);
  const [repoInput, setRepoInput] = useState('https://github.com/DashingMZA/sendcms');
  const [isLoadingRepo, setIsLoadingRepo] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('script');
  const [channelName, setChannelName] = useState('SENDCMS REEL');
  const [voiceName, setVoiceName] = useState<VoiceName>('Kore');
  const [pitchSemitones, setPitchSemitones] = useState<number>(0);
  const [appliedPitch, setAppliedPitch] = useState<number>(0);
  const [themeId, setThemeId] = useState<VideoThemeId>('studio');
  const [transitionId, setTransitionId] = useState<VideoTransitionId>('fade');
  const [captionStyle, setCaptionStyle] = useState<CaptionStyleSettings>(DEFAULT_CAPTION_STYLE);

  // Auto-save state (persists to localStorage every 30s)
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<string | null>(null);
  const hasRestoredAutosaveRef = useRef(false);

  // Background music & volume balance state
  const [bgmTrackId, setBgmTrackId] = useState<BgmTrackId>('none');
  const [customBgmName, setCustomBgmName] = useState<string | null>(null);
  const [customBgmDuration, setCustomBgmDuration] = useState<number>(0);
  const [isLoadingBgm, setIsLoadingBgm] = useState(false);
  const [isAuditioningBgm, setIsAuditioningBgm] = useState(false);
  const [bgmError, setBgmError] = useState<string | null>(null);
  const [voiceVolume, setVoiceVolume] = useState<number>(1.0);
  const [musicVolume, setMusicVolume] = useState<number>(0.25);
  const [autoDuckMusic, setAutoDuckMusic] = useState<boolean>(true);
  const bgmBufferRef = useRef<AudioBuffer | null>(null);
  const customBgmBufferRef = useRef<AudioBuffer | null>(null);
  const bgmFileInputRef = useRef<HTMLInputElement | null>(null);
  const liveVoiceGainRef = useRef<GainNode | null>(null);
  const liveMusicGainRef = useRef<GainNode | null>(null);
  const auditionNodesRef = useRef<AudioNode[]>([]);
  const auditionGainRef = useRef<GainNode | null>(null);

  // Audio cache per scene index
  const [sceneAudioBase64, setSceneAudioBase64] = useState<Record<number, string>>({});
  const [sceneAudioDurations, setSceneAudioDurations] = useState<Record<number, number>>({});
  const audioBuffersRef = useRef<Record<number, AudioBuffer>>({});
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeNodesRef = useRef<AudioNode[]>([]);

  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioProgressLabel, setAudioProgressLabel] = useState('');
  const [ttsError, setTtsError] = useState<string | null>(null);

  // Playback state
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingSegmentIndex, setPlayingSegmentIndex] = useState<number | null>(null);
  const playingSegmentEndFrameRef = useRef<number | null>(null);
  const playStartTimeRef = useRef<number>(0);
  const playStartFrameRef = useRef<number>(0);
  const playAudioCtxAnchorRef = useRef<{ audioStartSec: number; startFrame: number } | null>(null);
  const [playbackEpoch, setPlaybackEpoch] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStageLabel, setExportStageLabel] = useState('');
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportModal, setExportModal] = useState<ExportModalState>({ open: false });
  const exportAbortRef = useRef<AbortController | null>(null);
  const [savedOutFiles, setSavedOutFiles] = useState<
    Array<{ name: string; exists: boolean; sizeBytes: number }>
  >([]);

  // Loaded media for Canvas renderer
  const mediaRef = useRef<LoadedMedia>({ ownerImg: null, cardImg: null });
  const [mediaTick, setMediaTick] = useState(0);

  // Restore draft from localStorage cleanly after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    let active = true;
    try {
      const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StudioAutosaveSnapshot>;
      if (!parsed || !parsed.project || !Array.isArray(parsed.project.scenes) || !parsed.project.meta) {
        return;
      }
      hasRestoredAutosaveRef.current = true;
      const restoredProject = parsed.project;
      queueMicrotask(() => {
        if (!active) return;
        setProject(restoredProject);
        if (typeof parsed.repoInput === 'string') setRepoInput(parsed.repoInput);
        if (parsed.activeTab) setActiveTab(parsed.activeTab);
        if (typeof parsed.channelName === 'string') setChannelName(parsed.channelName);
        if (parsed.voiceName) setVoiceName(parsed.voiceName);
        if (typeof parsed.pitchSemitones === 'number' && Number.isFinite(parsed.pitchSemitones)) {
          setPitchSemitones(parsed.pitchSemitones);
        }
        if (parsed.themeId) setThemeId(parsed.themeId);
        if (parsed.transitionId) setTransitionId(parsed.transitionId);
        if (parsed.bgmTrackId && parsed.bgmTrackId !== 'custom') {
          setBgmTrackId(parsed.bgmTrackId);
        }
        if (typeof parsed.voiceVolume === 'number') setVoiceVolume(parsed.voiceVolume);
        if (typeof parsed.musicVolume === 'number') setMusicVolume(parsed.musicVolume);
        if (typeof parsed.autoDuckMusic === 'boolean') setAutoDuckMusic(parsed.autoDuckMusic);
        if (parsed.captionStyle) {
          setCaptionStyle({
            ...DEFAULT_CAPTION_STYLE,
            ...parsed.captionStyle,
          });
        }
        if (typeof parsed.savedAt === 'string') {
          setLastAutosavedAt(parsed.savedAt);
          setAutosaveStatus('Restored auto-saved draft');
        }
      });
    } catch {
      // ignore corrupted localStorage snapshot
    }
    return () => {
      active = false;
    };
  }, []);

  const latestSnapshotRef = useRef<Omit<StudioAutosaveSnapshot, 'version' | 'savedAt'>>({
    repoInput,
    activeTab,
    channelName,
    voiceName,
    pitchSemitones,
    themeId,
    transitionId,
    bgmTrackId,
    voiceVolume,
    musicVolume,
    autoDuckMusic,
    captionStyle,
    project,
  });

  useEffect(() => {
    latestSnapshotRef.current = {
      repoInput,
      activeTab,
      channelName,
      voiceName,
      pitchSemitones,
      themeId,
      transitionId,
      bgmTrackId,
      voiceVolume,
      musicVolume,
      autoDuckMusic,
      captionStyle,
      project,
    };
  }, [
    repoInput,
    activeTab,
    channelName,
    voiceName,
    pitchSemitones,
    themeId,
    transitionId,
    bgmTrackId,
    voiceVolume,
    musicVolume,
    autoDuckMusic,
    captionStyle,
    project,
  ]);

  const persistAutosaveSnapshot = useCallback((reason: 'auto' | 'manual' | 'unload' = 'auto') => {
    try {
      const nowIso = new Date().toISOString();
      const snap: StudioAutosaveSnapshot = {
        version: 1,
        savedAt: nowIso,
        ...latestSnapshotRef.current,
        bgmTrackId:
          latestSnapshotRef.current.bgmTrackId === 'custom'
            ? 'none'
            : latestSnapshotRef.current.bgmTrackId,
      };
      window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(snap));
      if (reason !== 'unload') {
        setLastAutosavedAt(nowIso);
        setAutosaveStatus(reason === 'manual' ? 'Saved manually' : 'Auto-saved');
      }
    } catch {
      // ignore storage quota errors
    }
  }, []);

  // Periodic 30-second auto-save + page unload safety save
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      persistAutosaveSnapshot('auto');
    }, 30_000);
    const onBeforeUnload = () => {
      persistAutosaveSnapshot('unload');
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [persistAutosaveSnapshot]);

  const handleResetDraft = () => {
    setIsPlaying(false);
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    playAudioCtxAnchorRef.current = null;
    stopActiveAudio();
    try {
      window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    hasRestoredAutosaveRef.current = false;
    setProject(SENDCMS_PROJECT);
    setRepoInput('https://github.com/DashingMZA/sendcms');
    setChannelName('SENDCMS REEL');
    setVoiceName('Kore');
    setPitchSemitones(0);
    setThemeId('studio');
    setTransitionId('fade');
    setBgmTrackId('none');
    setVoiceVolume(1.0);
    setMusicVolume(0.25);
    setAutoDuckMusic(true);
    setCaptionStyle(DEFAULT_CAPTION_STYLE);
    setCurrentFrame(0);
    setLastAutosavedAt(null);
    setAutosaveStatus('Draft reset');
  };

  const refreshOutFiles = useCallback(async (topicName: string) => {
    try {
      const res = await fetch(`/api/out/file?topic=${encodeURIComponent(topicName)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.files)) {
        setSavedOutFiles(data.files);
      }
    } catch {
      // ignore non-fatal listing error
    }
  }, []);

  const scenesRef = useRef(project.scenes);
  useEffect(() => {
    scenesRef.current = project.scenes;
  }, [project.scenes]);

  useEffect(() => {
    let cancelled = false;
    const currentScenes = scenesRef.current;
    fetch(`/api/out/file?topic=${encodeURIComponent(project.meta.topicName)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.files)) {
          setSavedOutFiles(data.files);
        }
        const savedCaptionTimings =
          data.captionTimings && typeof data.captionTimings === 'object'
            ? (data.captionTimings as Record<string, Array<{ startSec: number; endSec: number }>>)
            : null;
        if (savedCaptionTimings && !hasRestoredAutosaveRef.current) {
          setProject((prev) => ({
            ...prev,
            scenes: prev.scenes.map((s) =>
              Array.isArray(savedCaptionTimings[s.id])
                ? { ...s, captionTimings: savedCaptionTimings[s.id] }
                : s
            ),
          }));
        }

        const cachedIds: string[] = Array.isArray(data.cachedScenes) ? data.cachedScenes : [];
        if (cachedIds.length === 0) return;

        const offlineCtx = new OfflineAudioContext(1, 1, 24000);
        const loadedBase64: Record<number, string> = {};
        const loadedDurations: Record<number, number> = {};
        const loadedBuffers: Record<number, AudioBuffer> = {};

        for (let i = 0; i < currentScenes.length; i++) {
          const s = currentScenes[i];
          if (!cachedIds.includes(s.id)) continue;
          try {
            const wavRes = await fetch(
              `/api/out/file?topic=${encodeURIComponent(project.meta.topicName)}&name=${encodeURIComponent(`audio/${s.id}.wav`)}`
            );
            if (!wavRes.ok) continue;
            const arrBuf = await wavRes.arrayBuffer();
            const bytes = new Uint8Array(arrBuf);
            let bin = '';
            for (let b = 0; b < bytes.length; b++) bin += String.fromCharCode(bytes[b]);
            const b64 = btoa(bin);
            const decoded = await offlineCtx.decodeAudioData(arrBuf.slice(0));
            loadedBase64[i] = b64;
            loadedDurations[i] = decoded.duration;
            loadedBuffers[i] = decoded;
          } catch {
            // ignore corrupted cached wav
          }
        }

        if (!cancelled && Object.keys(loadedBuffers).length > 0) {
          audioBuffersRef.current = { ...audioBuffersRef.current, ...loadedBuffers };
          setSceneAudioBase64((prev) => ({ ...loadedBase64, ...prev }));
          setSceneAudioDurations((prev) => ({ ...loadedDurations, ...prev }));
          if (typeof data.pitchSemitones === 'number' && Number.isFinite(data.pitchSemitones)) {
            setAppliedPitch(data.pitchSemitones);
            if (!hasRestoredAutosaveRef.current) {
              setPitchSemitones(data.pitchSemitones);
            }
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [project.meta.topicName]);

  useEffect(() => {
    const ownerImg = new Image();
    ownerImg.crossOrigin = 'anonymous';
    ownerImg.onload = () => setMediaTick((t) => t + 1);
    ownerImg.onerror = () => {
      if (!ownerImg.src.includes('/api/repo-image')) {
        ownerImg.src = `/api/repo-image?type=owner&owner=${encodeURIComponent(project.meta.owner)}`;
      }
    };
    ownerImg.src = project.meta.ownerImageUrl;

    const cardImg = new Image();
    cardImg.crossOrigin = 'anonymous';
    cardImg.onload = () => setMediaTick((t) => t + 1);
    cardImg.onerror = () => {
      if (!cardImg.src.includes('/api/repo-image')) {
        cardImg.src = `/api/repo-image?type=card&owner=${encodeURIComponent(project.meta.owner)}&repo=${encodeURIComponent(project.meta.repo)}`;
      }
    };
    cardImg.src = project.meta.cardImageUrl;

    mediaRef.current = { ownerImg, cardImg };
  }, [project.meta.ownerImageUrl, project.meta.cardImageUrl, project.meta.owner, project.meta.repo]);

  const timeline = useMemo(
    () => computeTimeline(project, sceneAudioDurations),
    [project, sceneAudioDurations]
  );

  const hasAllAudio = useMemo(
    () => project.scenes.every((_, idx) => Boolean(sceneAudioBase64[idx])),
    [project.scenes, sceneAudioBase64]
  );

  const totalWords = useMemo(
    () =>
      project.scenes.reduce(
        (sum, s) => sum + s.narration.trim().split(/\s+/).filter(Boolean).length,
        0
      ),
    [project.scenes]
  );

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const stopActiveAudio = useCallback(() => {
    for (const node of activeNodesRef.current) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    activeNodesRef.current = [];
    liveVoiceGainRef.current = null;
    liveMusicGainRef.current = null;
  }, []);

  const stopBgmAudition = useCallback(() => {
    for (const node of auditionNodesRef.current) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    auditionNodesRef.current = [];
    auditionGainRef.current = null;
    setIsAuditioningBgm(false);
  }, []);

  useEffect(() => {
    if (liveVoiceGainRef.current && audioCtxRef.current) {
      liveVoiceGainRef.current.gain.setTargetAtTime(
        voiceVolume,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [voiceVolume]);

  useEffect(() => {
    if (liveMusicGainRef.current && audioCtxRef.current) {
      liveMusicGainRef.current.gain.setTargetAtTime(
        musicVolume,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
    if (auditionGainRef.current && audioCtxRef.current) {
      auditionGainRef.current.gain.setTargetAtTime(
        Math.max(0.08, musicVolume),
        audioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [musicVolume]);

  useEffect(() => {
    return () => {
      stopBgmAudition();
    };
  }, [stopBgmAudition]);

  const resolveActiveBgmBuffer = useCallback(
    async (targetTrackId: BgmTrackId = bgmTrackId): Promise<AudioBuffer | null> => {
      if (targetTrackId === 'none') {
        bgmBufferRef.current = null;
        return null;
      }
      if (targetTrackId === 'custom') {
        bgmBufferRef.current = customBgmBufferRef.current;
        return customBgmBufferRef.current;
      }
      setIsLoadingBgm(true);
      try {
        const buf = await getBuiltinBgmBuffer(targetTrackId);
        bgmBufferRef.current = buf;
        return buf;
      } finally {
        setIsLoadingBgm(false);
      }
    },
    [bgmTrackId]
  );

  const synthesizeScenes = useCallback(
    async (
      indices: number[],
      overrideVoice?: VoiceName,
      force = false
    ): Promise<{
      buffers: Record<number, AudioBuffer>;
      timingsBySceneId: Record<string, Array<{ startSec: number; endSec: number }>>;
    } | null> => {
      const targetVoice = overrideVoice ?? voiceName;
      const ctx = ensureAudioContext();
      setIsGeneratingAudio(true);
      setTtsError(null);

      const newBase64: Record<number, string> = { ...sceneAudioBase64 };
      const newDurations: Record<number, number> = { ...sceneAudioDurations };
      const buffers: Record<number, AudioBuffer> = { ...audioBuffersRef.current };
      const timingsBySceneId: Record<string, Array<{ startSec: number; endSec: number }>> = {};

      try {
        for (let step = 0; step < indices.length; step++) {
          const idx = indices[step];
          const scene = project.scenes[idx];
          if (!scene) continue;
          setAudioProgressLabel(
            `Synthesizing Urdu voice ${step + 1} of ${indices.length} (${scene.label})...`
          );

          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: scene.narration,
              caption: scene.caption,
              voiceName: targetVoice,
              pitchSemitones,
              topicName: project.meta.topicName,
              sceneId: scene.id,
              force,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.audioBase64) {
            throw new Error(data.error || `Failed to synthesize scene ${idx + 1}`);
          }

          const decoded = await decodeWavBase64(ctx, data.audioBase64);
          newBase64[idx] = data.audioBase64;
          newDurations[idx] = decoded.duration;
          buffers[idx] = decoded;
          if (Array.isArray(data.captionTimings)) {
            timingsBySceneId[scene.id] = data.captionTimings;
          }
        }

        if (Object.keys(timingsBySceneId).length > 0) {
          setProject((prev) => ({
            ...prev,
            scenes: prev.scenes.map((s) =>
              timingsBySceneId[s.id] ? { ...s, captionTimings: timingsBySceneId[s.id] } : s
            ),
          }));
        }

        audioBuffersRef.current = buffers;
        setSceneAudioBase64(newBase64);
        setSceneAudioDurations(newDurations);
        setAppliedPitch(pitchSemitones);

        const allReady = project.scenes.every((_, i) => Boolean(newBase64[i]));
        if (allReady) {
          setAudioProgressLabel(`Saving voice.mp3 to out/repo-research/${project.meta.topicName}/...`);
          const saveRes = await fetch('/api/out/save-voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              topicName: project.meta.topicName,
              scenes: project.scenes.map((s, i) => ({
                id: s.id,
                audioBase64: newBase64[i],
              })),
            }),
          });
          if (saveRes.ok) {
            await refreshOutFiles(project.meta.topicName);
          }
        }

        return { buffers, timingsBySceneId };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Voice synthesis failed';
        setTtsError(msg);
        return null;
      } finally {
        setIsGeneratingAudio(false);
        setAudioProgressLabel('');
      }
    },
    [
      ensureAudioContext,
      pitchSemitones,
      project.meta.topicName,
      project.scenes,
      refreshOutFiles,
      sceneAudioBase64,
      sceneAudioDurations,
      voiceName,
    ]
  );

  const applyPitchToCachedScenes = useCallback(
    async (
      targetPitch: number,
      indicesToProcess?: number[]
    ): Promise<Record<number, AudioBuffer> | null> => {
      const cachedIndices =
        indicesToProcess ??
        project.scenes
          .map((_, i) => i)
          .filter((i) => Boolean(audioBuffersRef.current[i] || sceneAudioBase64[i]));

      if (cachedIndices.length === 0) {
        setAppliedPitch(targetPitch);
        return audioBuffersRef.current;
      }

      const ctx = ensureAudioContext();
      setIsGeneratingAudio(true);
      setTtsError(null);

      const newBase64: Record<number, string> = { ...sceneAudioBase64 };
      const newDurations: Record<number, number> = { ...sceneAudioDurations };
      const buffers: Record<number, AudioBuffer> = { ...audioBuffersRef.current };

      try {
        for (let step = 0; step < cachedIndices.length; step++) {
          const idx = cachedIndices[step];
          const scene = project.scenes[idx];
          if (!scene) continue;
          setAudioProgressLabel(
            `Adjusting voice pitch (${formatPitchLabel(targetPitch)}) · ${step + 1}/${cachedIndices.length}...`
          );

          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pitchOnly: true,
              pitchSemitones: targetPitch,
              voiceName,
              topicName: project.meta.topicName,
              sceneId: scene.id,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.audioBase64) {
            throw new Error(data.error || `Failed to pitch-shift scene ${idx + 1}`);
          }

          const decoded = await decodeWavBase64(ctx, data.audioBase64);
          newBase64[idx] = data.audioBase64;
          newDurations[idx] = decoded.duration;
          buffers[idx] = decoded;
        }

        audioBuffersRef.current = buffers;
        setSceneAudioBase64(newBase64);
        setSceneAudioDurations(newDurations);
        setAppliedPitch(targetPitch);

        const allReady = project.scenes.every((_, i) => Boolean(newBase64[i]));
        if (allReady) {
          setAudioProgressLabel(`Updating voice.mp3 in out/repo-research/${project.meta.topicName}/...`);
          const saveRes = await fetch('/api/out/save-voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              topicName: project.meta.topicName,
              scenes: project.scenes.map((s, i) => ({
                id: s.id,
                audioBase64: newBase64[i],
              })),
            }),
          });
          if (saveRes.ok) {
            await refreshOutFiles(project.meta.topicName);
          }
        }

        return buffers;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Pitch adjustment failed';
        setTtsError(msg);
        return null;
      } finally {
        setIsGeneratingAudio(false);
        setAudioProgressLabel('');
      }
    },
    [
      ensureAudioContext,
      project.meta.topicName,
      project.scenes,
      refreshOutFiles,
      sceneAudioBase64,
      sceneAudioDurations,
      voiceName,
    ]
  );

  // Track total frames in ref for synchronized animation loop
  const totalFramesRef = useRef<number>(timeline.totalFrames);
  useEffect(() => {
    totalFramesRef.current = timeline.totalFrames;
  }, [timeline.totalFrames]);

  const schedulePlaybackFromFrame = useCallback(
    (
      startFrame: number,
      activeTimeline = timeline,
      overrideMuted?: boolean,
      overrideAutoDuck?: boolean,
      stopAtFrame?: number
    ) => {
      stopBgmAudition();
      stopActiveAudio();
      const effectiveMuted = overrideMuted ?? isMuted;
      if (effectiveMuted) {
        playAudioCtxAnchorRef.current = null;
        return;
      }

      const ctx = ensureAudioContext();
      const now = ctx.currentTime + 0.04;
      playAudioCtxAnchorRef.current = { audioStartSec: now, startFrame };

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(1, now);
      masterGain.connect(ctx.destination);
      activeNodesRef.current.push(masterGain);

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(voiceVolume, now);
      voiceGain.connect(masterGain);
      liveVoiceGainRef.current = voiceGain;
      activeNodesRef.current.push(voiceGain);

      // Schedule each scene's TTS AudioBuffer at voiceStartFrame (clamped to segment boundary if previewing a single segment)
      for (const st of activeTimeline.scenes) {
        const buffer = audioBuffersRef.current[st.index];
        if (!buffer) continue;
        const voiceEndFrame = st.voiceStartFrame + st.speechFrames;
        if (voiceEndFrame <= startFrame) continue;
        if (stopAtFrame !== undefined && st.voiceStartFrame > stopAtFrame) continue;

        const offsetSec = Math.max(0, (startFrame - st.voiceStartFrame) / FPS);
        const delaySec = Math.max(0, (st.voiceStartFrame - startFrame) / FPS);
        const maxRemainingSec =
          stopAtFrame !== undefined
            ? Math.max(0.05, (stopAtFrame - Math.max(startFrame, st.voiceStartFrame) + 1) / FPS)
            : undefined;
        if (offsetSec < buffer.duration) {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(voiceGain);
          if (maxRemainingSec !== undefined) {
            src.start(now + delaySec, offsetSec, Math.min(buffer.duration - offsetSec, maxRemainingSec));
          } else {
            src.start(now + delaySec, offsetSec);
          }
          activeNodesRef.current.push(src);
        }
      }

      // Schedule SFX cues
      for (const cue of activeTimeline.sfxCues) {
        if (cue.frame < startFrame) continue;
        if (stopAtFrame !== undefined && cue.frame > stopAtFrame) continue;
        const delaySec = (cue.frame - startFrame) / FPS;
        scheduleSfxAtTime(ctx, masterGain, cue.sound, now + delaySec, cue.gain);
      }

      // Schedule looping background music track with optional auto-ducking
      if (bgmBufferRef.current && musicVolume > 0.001) {
        const musicGain = ctx.createGain();
        musicGain.gain.setValueAtTime(musicVolume, now);
        musicGain.connect(masterGain);
        liveMusicGainRef.current = musicGain;
        activeNodesRef.current.push(musicGain);

        const bgmNodes = scheduleBgmTrack({
          ctx,
          musicVolumeGain: musicGain,
          bgmBuffer: bgmBufferRef.current,
          timeline: activeTimeline,
          startFrame,
          stopFrame: stopAtFrame,
          anchorTimeSec: now,
          autoDuck: overrideAutoDuck ?? autoDuckMusic,
          fps: FPS,
        });
        activeNodesRef.current.push(...bgmNodes);
      }
    },
    [
      autoDuckMusic,
      ensureAudioContext,
      isMuted,
      musicVolume,
      stopActiveAudio,
      stopBgmAudition,
      timeline,
      voiceVolume,
    ]
  );

  const handleSelectBgmTrack = async (nextId: BgmTrackId) => {
    setBgmError(null);
    stopBgmAudition();

    if (nextId === 'custom' && !customBgmBufferRef.current) {
      bgmFileInputRef.current?.click();
      return;
    }

    setBgmTrackId(nextId);
    await resolveActiveBgmBuffer(nextId);

    if (isPlaying) {
      schedulePlaybackFromFrame(currentFrame, timeline);
      setPlaybackEpoch((e) => e + 1);
    }
  };

  const handleUploadBgmFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setBgmError('Audio file is too large (max 50 MB).');
      return;
    }

    setBgmError(null);
    setIsLoadingBgm(true);
    stopBgmAudition();
    try {
      const ctx = ensureAudioContext();
      const arrBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      customBgmBufferRef.current = decoded;
      bgmBufferRef.current = decoded;
      setCustomBgmName(file.name);
      setCustomBgmDuration(decoded.duration);
      setBgmTrackId('custom');
      if (musicVolume < 0.05) {
        setMusicVolume(0.25);
      }
      if (isPlaying) {
        schedulePlaybackFromFrame(currentFrame, timeline);
        setPlaybackEpoch((e) => e + 1);
      }
    } catch {
      setBgmError('Could not decode audio file. Please upload a valid MP3, WAV, M4A, or OGG track.');
    } finally {
      setIsLoadingBgm(false);
    }
  };

  const handleRemoveCustomBgm = () => {
    stopBgmAudition();
    customBgmBufferRef.current = null;
    setCustomBgmName(null);
    setCustomBgmDuration(0);
    if (bgmTrackId === 'custom') {
      bgmBufferRef.current = null;
      setBgmTrackId('none');
      if (isPlaying) {
        schedulePlaybackFromFrame(currentFrame, timeline);
        setPlaybackEpoch((e) => e + 1);
      }
    }
  };

  const handleToggleBgmAudition = async () => {
    if (isAuditioningBgm) {
      stopBgmAudition();
      return;
    }
    if (bgmTrackId === 'none') return;

    if (isPlaying) {
      setIsPlaying(false);
      playAudioCtxAnchorRef.current = null;
      stopActiveAudio();
    }

    const buf = await resolveActiveBgmBuffer();
    if (!buf) return;

    const ctx = ensureAudioContext();
    const now = ctx.currentTime + 0.02;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.08, musicVolume), now);
    gain.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(gain);
    src.start(now);

    auditionGainRef.current = gain;
    auditionNodesRef.current = [src, gain];
    setIsAuditioningBgm(true);
  };

  const handleToggleAutoDuck = () => {
    const nextDuck = !autoDuckMusic;
    setAutoDuckMusic(nextDuck);
    if (isPlaying) {
      const segmentEnd = playingSegmentEndFrameRef.current ?? undefined;
      schedulePlaybackFromFrame(currentFrame, timeline, undefined, nextDuck, segmentEnd);
      setPlaybackEpoch((e) => e + 1);
    }
  };

  useEffect(() => {
    if (!isPlaying) return;
    playStartTimeRef.current = performance.now();
    playStartFrameRef.current = currentFrame;

    let rafId = 0;
    const tick = (nowMs: number) => {
      const anchor = playAudioCtxAnchorRef.current;
      const ctx = audioCtxRef.current;
      const totalFrames = totalFramesRef.current;
      const segEnd = playingSegmentEndFrameRef.current;
      const stopLimit =
        segEnd !== null ? Math.min(totalFrames - 1, segEnd) : totalFrames - 1;

      let nextFrame: number;
      if (anchor && ctx && ctx.state === 'running') {
        const elapsedSec = Math.max(0, ctx.currentTime - anchor.audioStartSec);
        nextFrame = Math.floor(anchor.startFrame + elapsedSec * FPS);
      } else {
        const elapsedSec = (nowMs - playStartTimeRef.current) / 1000;
        nextFrame = Math.floor(playStartFrameRef.current + elapsedSec * FPS);
      }

      if (nextFrame >= stopLimit) {
        setCurrentFrame(stopLimit);
        setIsPlaying(false);
        setPlayingSegmentIndex(null);
        playingSegmentEndFrameRef.current = null;
        playAudioCtxAnchorRef.current = null;
        stopActiveAudio();
        return;
      }

      setCurrentFrame(nextFrame);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackEpoch, stopActiveAudio]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTogglePlay = async () => {
    if (isPlaying) {
      setIsPlaying(false);
      setPlayingSegmentIndex(null);
      playingSegmentEndFrameRef.current = null;
      playAudioCtxAnchorRef.current = null;
      stopActiveAudio();
      return;
    }

    stopBgmAudition();
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;

    const startFrom = currentFrame >= timeline.totalFrames - 2 ? 0 : currentFrame;
    if (startFrom !== currentFrame) {
      setCurrentFrame(startFrom);
    }

    await resolveActiveBgmBuffer();

    const missing = project.scenes
      .map((_, i) => i)
      .filter((i) => !audioBuffersRef.current[i]);

    let updatedProject = project;
    let updatedTimeline = timeline;
    const durMap: Record<number, number> = {};
    for (let i = 0; i < project.scenes.length; i++) {
      const buf = audioBuffersRef.current[i];
      if (buf) durMap[i] = buf.duration;
    }

    if (missing.length > 0 && !ttsError) {
      const synthResult = await synthesizeScenes(missing);
      if (synthResult) {
        for (let i = 0; i < project.scenes.length; i++) {
          const buf = synthResult.buffers[i] ?? audioBuffersRef.current[i];
          if (buf) durMap[i] = buf.duration;
        }
        updatedProject = {
          ...project,
          scenes: project.scenes.map((s) =>
            synthResult.timingsBySceneId[s.id]
              ? { ...s, captionTimings: synthResult.timingsBySceneId[s.id] }
              : s
          ),
        };
        updatedTimeline = computeTimeline(updatedProject, durMap);
      }
    }

    const existingForPitch = project.scenes
      .map((_, i) => i)
      .filter((i) => Boolean(audioBuffersRef.current[i]) && !missing.includes(i));
    if (existingForPitch.length > 0 && Math.abs(pitchSemitones - appliedPitch) >= 0.05) {
      const pitchedBuffers = await applyPitchToCachedScenes(pitchSemitones, existingForPitch);
      if (pitchedBuffers) {
        for (let i = 0; i < project.scenes.length; i++) {
          if (pitchedBuffers[i]) durMap[i] = pitchedBuffers[i].duration;
        }
        updatedTimeline = computeTimeline(updatedProject, durMap);
      }
    }

    schedulePlaybackFromFrame(startFrom, updatedTimeline);
    setPlaybackEpoch((e) => e + 1);
    setIsPlaying(true);
  };

  const handlePreviewSegment = async (sceneIndex: number) => {
    if (isPlaying && playingSegmentIndex === sceneIndex) {
      setIsPlaying(false);
      setPlayingSegmentIndex(null);
      playingSegmentEndFrameRef.current = null;
      playAudioCtxAnchorRef.current = null;
      stopActiveAudio();
      return;
    }

    setIsPlaying(false);
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    playAudioCtxAnchorRef.current = null;
    stopBgmAudition();
    stopActiveAudio();

    await resolveActiveBgmBuffer();

    let updatedProject = project;
    let updatedTimeline = timeline;
    const durMap: Record<number, number> = {};
    for (let i = 0; i < project.scenes.length; i++) {
      const buf = audioBuffersRef.current[i];
      if (buf) durMap[i] = buf.duration;
    }

    const needsSynth = !audioBuffersRef.current[sceneIndex];
    if (needsSynth && !ttsError) {
      const synthResult = await synthesizeScenes([sceneIndex]);
      if (synthResult) {
        const buf = synthResult.buffers[sceneIndex] ?? audioBuffersRef.current[sceneIndex];
        if (buf) durMap[sceneIndex] = buf.duration;
        updatedProject = {
          ...project,
          scenes: project.scenes.map((s) =>
            synthResult.timingsBySceneId[s.id]
              ? { ...s, captionTimings: synthResult.timingsBySceneId[s.id] }
              : s
          ),
        };
        updatedTimeline = computeTimeline(updatedProject, durMap);
      }
    } else if (!needsSynth && Math.abs(pitchSemitones - appliedPitch) >= 0.05) {
      const pitchedBuffers = await applyPitchToCachedScenes(pitchSemitones, [sceneIndex]);
      if (pitchedBuffers?.[sceneIndex]) {
        durMap[sceneIndex] = pitchedBuffers[sceneIndex].duration;
        updatedTimeline = computeTimeline(updatedProject, durMap);
      }
    }

    const st = updatedTimeline.scenes[sceneIndex];
    if (!st) return;

    const segStart = st.startFrame;
    const segEnd = st.startFrame + st.durationFrames - 1;

    setCurrentFrame(segStart);
    playingSegmentEndFrameRef.current = segEnd;
    setPlayingSegmentIndex(sceneIndex);
    schedulePlaybackFromFrame(segStart, updatedTimeline, undefined, undefined, segEnd);
    setPlaybackEpoch((e) => e + 1);
    setIsPlaying(true);
  };

  const handleSeekFrame = (frame: number) => {
    setCurrentFrame(frame);
    if (isPlaying) {
      const segEnd = playingSegmentEndFrameRef.current;
      if (segEnd !== null && playingSegmentIndex !== null) {
        const activeSeg = timeline.scenes[playingSegmentIndex];
        if (!activeSeg || frame < activeSeg.startFrame || frame > segEnd) {
          playingSegmentEndFrameRef.current = null;
          setPlayingSegmentIndex(null);
        }
      }
      schedulePlaybackFromFrame(
        frame,
        timeline,
        undefined,
        undefined,
        playingSegmentEndFrameRef.current ?? undefined
      );
      setPlaybackEpoch((e) => e + 1);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    playAudioCtxAnchorRef.current = null;
    stopActiveAudio();
    setCurrentFrame(0);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nextMuted) {
      playAudioCtxAnchorRef.current = null;
      stopActiveAudio();
    } else if (isPlaying) {
      schedulePlaybackFromFrame(
        currentFrame,
        timeline,
        false,
        undefined,
        playingSegmentEndFrameRef.current ?? undefined
      );
      setPlaybackEpoch((e) => e + 1);
    }
  };

  const handleVoiceChange = (nextVoice: VoiceName) => {
    setVoiceName(nextVoice);
    setIsPlaying(false);
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    playAudioCtxAnchorRef.current = null;
    stopActiveAudio();
    setSceneAudioBase64({});
    setSceneAudioDurations({});
    audioBuffersRef.current = {};
  };

  const handleUpdateSceneField = (
    idx: number,
    field: 'narration' | 'caption',
    value: string
  ) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, i) =>
        i === idx ? { ...s, [field]: value, captionTimings: undefined } : s
      ),
    }));
    if (field === 'narration') {
      // Clear cached audio for modified scene
      setSceneAudioBase64((prev) => {
        const copy = { ...prev };
        delete copy[idx];
        return copy;
      });
      delete audioBuffersRef.current[idx];
    }
  };

  const handleFormatFactsToCaptions = () => {
    setProject((prev) => ({
      ...prev,
      scenes: formatFactsIntoSceneCaptions(prev),
    }));
    setCaptionStyle((prev) => ({ ...prev, showFactOverlays: true }));
    setAutosaveStatus('Captions auto-formatted from grounded facts');
  };

  const handleUpdateSceneTransition = (
    idx: number,
    value: VideoTransitionId | 'default'
  ) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, i) =>
        i === idx
          ? { ...s, transition: value === 'default' ? undefined : value }
          : s
      ),
    }));
  };

  const handleApplyTransitionToAll = (nextTransition: VideoTransitionId) => {
    setTransitionId(nextTransition);
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => ({ ...s, transition: undefined })),
    }));
  };

  const handleLoadRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) return;
    setIsPlaying(false);
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    stopActiveAudio();
    setIsLoadingRepo(true);
    setRepoError(null);
    setExportMessage(null);

    try {
      const res = await fetch('/api/repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: repoInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Could not load repository');
      }

      setProject(data.project);
      setChannelName(`${data.project.meta.repo.toUpperCase()} REEL`);
      setSceneAudioBase64({});
      setSceneAudioDurations({});
      audioBuffersRef.current = {};
      setCurrentFrame(0);
      await refreshOutFiles(data.project.meta.topicName);
    } catch (err) {
      setRepoError(err instanceof Error ? err.message : 'Failed to load repository');
    } finally {
      setIsLoadingRepo(false);
    }
  };

  const handlePlayVisualOnly = () => {
    const startFrom = currentFrame >= timeline.totalFrames - 2 ? 0 : currentFrame;
    if (startFrom !== currentFrame) {
      setCurrentFrame(startFrom);
    }
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    schedulePlaybackFromFrame(startFrom, timeline);
    setPlaybackEpoch((e) => e + 1);
    setIsPlaying(true);
  };

  const handleExportVideo = async () => {
    if (isExporting) return;
    setIsPlaying(false);
    setPlayingSegmentIndex(null);
    playingSegmentEndFrameRef.current = null;
    playAudioCtxAnchorRef.current = null;
    stopActiveAudio();
    setExportMessage(null);

    const missing = project.scenes
      .map((_, i) => i)
      .filter((i) => !audioBuffersRef.current[i]);

    let activeProject = project;
    let activeTimeline = timeline;
    const durMap: Record<number, number> = {};
    for (let i = 0; i < project.scenes.length; i++) {
      const buf = audioBuffersRef.current[i];
      if (buf) durMap[i] = buf.duration;
    }

    if (missing.length > 0 && !ttsError) {
      const synthResult = await synthesizeScenes(missing);
      if (synthResult) {
        for (let i = 0; i < project.scenes.length; i++) {
          const buf = synthResult.buffers[i] ?? audioBuffersRef.current[i];
          if (buf) durMap[i] = buf.duration;
        }
        activeProject = {
          ...project,
          scenes: project.scenes.map((s) =>
            synthResult.timingsBySceneId[s.id]
              ? { ...s, captionTimings: synthResult.timingsBySceneId[s.id] }
              : s
          ),
        };
        activeTimeline = computeTimeline(activeProject, durMap);
      }
      // If TTS returned quota error, continue exporting visual + SFX video instead of blocking
    }

    const existingForPitch = project.scenes
      .map((_, i) => i)
      .filter((i) => Boolean(audioBuffersRef.current[i]) && !missing.includes(i));
    if (existingForPitch.length > 0 && Math.abs(pitchSemitones - appliedPitch) >= 0.05) {
      const pitchedBuffers = await applyPitchToCachedScenes(pitchSemitones, existingForPitch);
      if (pitchedBuffers) {
        for (let i = 0; i < project.scenes.length; i++) {
          if (pitchedBuffers[i]) durMap[i] = pitchedBuffers[i].duration;
        }
        activeTimeline = computeTimeline(activeProject, durMap);
      }
    }

    const abortController = new AbortController();
    exportAbortRef.current = abortController;
    const { signal } = abortController;

    setIsExporting(true);
    setExportProgress(0);
    setExportStageLabel('Mixing sample-exact master audio...');
    setExportModal({
      open: true,
      status: 'rendering',
      progress: 0.02,
      stageLabel: 'Mixing sample-exact master audio...',
    });

    try {
      // 1. Render sample-exact stereo audio track offline (immune to CPU/tab frame drift)
      const activeBgmBuffer = await resolveActiveBgmBuffer();
      const audioWavBlob = await renderOfflineMasterAudioWav(
        activeTimeline,
        audioBuffersRef.current,
        {
          bgmBuffer: activeBgmBuffer,
          voiceVolume,
          musicVolume,
          autoDuck: autoDuckMusic,
        }
      );
      if (signal.aborted) {
        throw new DOMException('Render cancelled by user', 'AbortError');
      }

      // 2. Render video frames deterministically via WebCodecs VideoEncoder (100% HD 14Mbps -> FFmpeg CRF 15)
      let videoExt: 'ivf' | 'webm' = 'ivf';
      let videoBlob = await encodeFramesToIvfBlob(
        activeTimeline.totalFrames,
        (ctx, frame) =>
          renderVideoFrame(
            ctx,
            activeProject,
            activeTimeline,
            frame,
            channelName,
            mediaRef.current,
            themeId,
            transitionId,
            captionStyle
          ),
        (ratio, renderedFrame, totalFrames) => {
          const overall = 0.05 + ratio * 0.8;
          const label = `Rendering frame ${renderedFrame} of ${totalFrames} (1080×1920)...`;
          setExportProgress(overall);
          setExportStageLabel(label);
          setExportModal({
            open: true,
            status: 'rendering',
            progress: overall,
            stageLabel: label,
          });
        },
        signal
      );

      // Fallback for browsers without WebCodecs VideoEncoder: video-only MediaRecorder
      if (!videoBlob) {
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('Video export is not supported in this browser.');
        }
        videoExt = 'webm';
        const offscreen = document.createElement('canvas');
        offscreen.width = VIDEO_WIDTH;
        offscreen.height = VIDEO_HEIGHT;
        const ctx = offscreen.getContext('2d');
        if (!ctx) throw new Error('Could not initialize 2D export context');

        renderVideoFrame(
          ctx,
          activeProject,
          activeTimeline,
          0,
          channelName,
          mediaRef.current,
          themeId,
          transitionId,
          captionStyle
        );
        const canvasStream = offscreen.captureStream(FPS);
        const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
        const mimeType =
          mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
        const recorder = new MediaRecorder(canvasStream, {
          mimeType,
          videoBitsPerSecond: 10_000_000,
        });
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        const recordingDone = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        });

        const totalExportSec = activeTimeline.totalFrames / FPS;
        const startPerf = performance.now();
        let lastUiUpdate = 0;
        recorder.start(250);

        await new Promise<void>((resolve, reject) => {
          const step = () => {
            if (signal.aborted) {
              recorder.stop();
              reject(new DOMException('Render cancelled by user', 'AbortError'));
              return;
            }
            const elapsedSec = (performance.now() - startPerf) / 1000;
            const frame = Math.min(
              activeTimeline.totalFrames - 1,
              Math.floor(elapsedSec * FPS)
            );
            renderVideoFrame(
              ctx,
              activeProject,
              activeTimeline,
              frame,
              channelName,
              mediaRef.current,
              themeId,
              transitionId,
              captionStyle
            );
            if (elapsedSec - lastUiUpdate >= 0.35) {
              lastUiUpdate = elapsedSec;
              const ratio = Math.min(1, elapsedSec / Math.max(0.1, totalExportSec));
              const overall = 0.05 + ratio * 0.8;
              const label = `Rendering frame ${frame + 1} of ${activeTimeline.totalFrames} (1080×1920)...`;
              setExportProgress(overall);
              setExportStageLabel(label);
              setExportModal({
                open: true,
                status: 'rendering',
                progress: overall,
                stageLabel: label,
              });
            }
            if (elapsedSec >= totalExportSec) {
              resolve();
              return;
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });

        recorder.stop();
        videoBlob = await recordingDone;
      }

      const CHUNK_SIZE = 2 * 1024 * 1024;
      const uploadId = `${Date.now()}`;
      type SaveVideoResponse = {
        ok?: boolean;
        downloadUrl?: string;
        relativePath?: string;
        sizeBytes?: number;
        error?: string;
      };
      let serverSaveFailedReason = '';

      const uploadChunks = async (
        blobToUpload: Blob,
        fileType: 'video' | 'audio',
        finalizeOnLast: boolean,
        baseProgress: number,
        progressSpan: number
      ): Promise<SaveVideoResponse | null> => {
        const totalChunks = Math.max(1, Math.ceil(blobToUpload.size / CHUNK_SIZE));
        let lastResponse: SaveVideoResponse | null = null;
        for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
          if (signal.aborted) {
            throw new DOMException('Render cancelled by user', 'AbortError');
          }
          const start = chunkIndex * CHUNK_SIZE;
          const end = Math.min(blobToUpload.size, start + CHUNK_SIZE);
          const chunkBlob = blobToUpload.slice(start, end);
          const isLast = chunkIndex === totalChunks - 1;

          const overall = Math.min(
            0.98,
            baseProgress + ((chunkIndex + 0.5) / totalChunks) * progressSpan
          );
          const label =
            isLast && finalizeOnLast
              ? 'Encoding 1080×1920 HD MP4 via FFmpeg...'
              : `Uploading ${fileType} (${chunkIndex + 1}/${totalChunks})...`;
          setExportProgress(overall);
          setExportStageLabel(label);
          setExportModal({
            open: true,
            status: 'rendering',
            progress: overall,
            stageLabel: label,
          });

          const formData = new FormData();
          formData.append('topicName', activeProject.meta.topicName);
          formData.append('uploadId', uploadId);
          formData.append('fileType', fileType);
          formData.append('videoExt', videoExt);
          formData.append('chunkIndex', String(chunkIndex));
          formData.append('totalChunks', String(totalChunks));
          if (isLast && finalizeOnLast) {
            formData.append('finalize', '1');
          }
          formData.append('video', chunkBlob, `${activeProject.meta.topicName}.${fileType}`);

          const saveRes = await fetch('/api/out/save-video', {
            method: 'POST',
            body: formData,
            signal,
          });
          const rawText = await saveRes.text();
          let parsed: SaveVideoResponse | null = null;
          try {
            parsed = JSON.parse(rawText) as SaveVideoResponse;
          } catch {
            serverSaveFailedReason = `Server returned HTTP ${saveRes.status}`;
            return null;
          }

          if (!saveRes.ok) {
            serverSaveFailedReason = parsed?.error || `Server returned HTTP ${saveRes.status}`;
            return null;
          }
          lastResponse = parsed;
        }
        return lastResponse;
      };

      const videoResult = await uploadChunks(videoBlob, 'video', false, 0.85, 0.06);
      const saveData = videoResult
        ? await uploadChunks(audioWavBlob, 'audio', true, 0.91, 0.08)
        : null;

      if (saveData?.ok && saveData.downloadUrl) {
        await refreshOutFiles(activeProject.meta.topicName);
        const cacheBustedPreviewUrl = `${saveData.downloadUrl}&v=${Date.now()}`;
        const cacheBustedDownloadUrl = `${saveData.downloadUrl}&download=1&v=${Date.now()}`;
        setExportMessage(
          `Saved ${saveData.relativePath} (${((saveData.sizeBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB)`
        );
        setExportModal({
          open: true,
          status: 'complete',
          videoUrl: cacheBustedPreviewUrl,
          downloadUrl: cacheBustedDownloadUrl,
          downloadFilename: `${activeProject.meta.topicName}-video.mp4`,
          sizeBytes: saveData.sizeBytes ?? 0,
          codecLabel: 'FFmpeg MP4 (H.264 High · CRF 15)',
          savedRelativePath:
            saveData.relativePath ?? `out/repo-research/${activeProject.meta.topicName}/video.mp4`,
        });
      } else {
        setExportModal({ open: false });
        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${activeProject.meta.topicName}-1080x1920.${videoExt}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setExportMessage(
          `Downloaded video (${serverSaveFailedReason || 'server MP4 save skipped'})`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportModal({ open: false });
      } else {
        setExportModal({ open: false });
        setRepoError(err instanceof Error ? err.message : 'Video export failed');
      }
    } finally {
      exportAbortRef.current = null;
      setIsExporting(false);
      setExportProgress(0);
      setExportStageLabel('');
    }
  };

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'script', label: 'Script & Voice' },
    { id: 'facts', label: 'Facts Sheet' },
    { id: 'setup', label: 'Tech Setup' },
    { id: 'preview', label: 'Stage Focus' },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-[#0B0F17] text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-4/gap-8 */}
      <header className="border-b border-slate-800/80 bg-[#0D131F]/90 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#top"
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          RepoReel
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === item.id
                  ? 'text-teal-300 border-teal-400'
                  : 'text-slate-400 border-transparent hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Compact GitHub link / mobile video jump */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="#video-stage"
            className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            Video
          </a>
          <a
            href={`https://github.com/${project.meta.fullName}`}
            target="_blank"
            rel="noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            GitHub
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      {/* Main Split Studio */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Mobile Tabs (always accessible above workbench/stage on < md) */}
        <div className="md:hidden w-full grid grid-cols-2 gap-1.5 p-1.5 bg-[#111827] border border-slate-800 rounded-xl">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-2 text-xs font-medium rounded-lg text-center transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-slate-800 text-teal-300 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Left / Main Workbench */}
        <section
          className={`${
            activeTab === 'preview' ? 'hidden lg:flex lg:col-span-5' : 'lg:col-span-7'
          } min-w-0 w-full flex flex-col gap-5 sm:gap-6`}
        >
          {/* GitHub Repo Input Bar */}
          <form
            onSubmit={handleLoadRepo}
            className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="https://github.com/owner/repo"
                aria-label="GitHub repository URL"
                className="w-full pl-10 pr-3 py-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400/70"
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingRepo}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoadingRepo ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {isLoadingRepo ? 'Fetching Repo...' : 'Load Repo'}
            </button>
          </form>

          {/* Repository Summary Strip (Zero-pill clean unboxed metadata) */}
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <h1
                className="text-2xl font-bold text-white tracking-tight"
                style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
              >
                {project.meta.fullName}
              </h1>
              <a
                href={`https://github.com/${project.meta.fullName}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-teal-300 hover:text-teal-200 whitespace-nowrap shrink-0"
              >
                github.com/{project.meta.fullName}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{project.meta.description}</p>

            {/* Unboxed metadata with typographic separators */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono tabular-nums pt-1 border-t border-slate-800/80">
              <span className="inline-flex items-center gap-1 text-slate-200">
                <Star className="w-3.5 h-3.5 text-amber-400" />
                {project.meta.stars} stars
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <GitFork className="w-3.5 h-3.5" />
                {project.meta.forks} forks
              </span>
              {project.meta.language && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{project.meta.language}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{project.meta.license ? `${project.meta.license} License` : 'No License'}</span>
              <span aria-hidden="true">·</span>
              <span>{totalWords} spoken words</span>
              <span aria-hidden="true">·</span>
              <span>{(timeline.totalFrames / FPS).toFixed(1)}s total</span>
            </div>

            {project.warnings.length > 0 && (
              <div className="mt-1 p-3 rounded-lg bg-amber-950/30 border border-amber-700/40 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>{project.warnings.join(' ')}</div>
              </div>
            )}

            {/* Saved output directory & 30s Auto-Save bar */}
            <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-2 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-mono text-slate-400 break-all">
                  out/repo-research/{project.meta.topicName}/
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
                  {savedOutFiles
                    .filter((f) => ['facts.md', 'meta.json', 'README.md', 'voice.mp3', 'video.mp4'].includes(f.name))
                    .map((f) =>
                      f.exists ? (
                        <a
                          key={f.name}
                          href={`/api/out/file?topic=${encodeURIComponent(project.meta.topicName)}&name=${encodeURIComponent(f.name)}${f.name === 'video.mp4' || f.name === 'voice.mp3' ? '&download=1' : ''}`}
                          download={
                            f.name === 'video.mp4' || f.name === 'voice.mp3'
                              ? `${project.meta.topicName}-${f.name}`
                              : undefined
                          }
                          className="text-teal-300 hover:text-teal-200 underline underline-offset-2"
                        >
                          {f.name}
                        </a>
                      ) : (
                        <span key={f.name} className="text-slate-600">
                          {f.name}
                        </span>
                      )
                    )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60 text-[11px] text-slate-400">
                <span className="font-mono tabular-nums">
                  Auto-saves every 30s
                  {lastAutosavedAt
                    ? ` · ${autosaveStatus ?? 'Saved'} at ${new Date(lastAutosavedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}`
                    : ''}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => persistAutosaveSnapshot('manual')}
                    className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-medium cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3 h-3" />
                    Save Now
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-300 font-medium cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Draft
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Error / Success Alerts */}
          {(repoError || ttsError || exportMessage) && (
            <div
              className={`rounded-xl px-4 py-3 text-xs border flex flex-wrap items-center justify-between gap-3 ${
                repoError || ttsError
                  ? 'bg-rose-950/40 border-rose-800/60 text-rose-200'
                  : 'bg-teal-950/40 border-teal-800/60 text-teal-200'
              }`}
            >
              <span className="flex-1 min-w-[220px]">{repoError || ttsError || exportMessage}</span>
              <div className="flex items-center gap-3 shrink-0">
                {ttsError && (
                  <button
                    type="button"
                    onClick={handlePlayVisualOnly}
                    className="px-2.5 py-1 rounded-md bg-teal-400 text-slate-950 font-semibold hover:bg-teal-300 transition-colors cursor-pointer"
                  >
                    Play Visual + SFX
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRepoError(null);
                    setTtsError(null);
                    setExportMessage(null);
                  }}
                  className="text-xs underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* TAB: Script & Voice */}
          {activeTab !== 'facts' && activeTab !== 'setup' && (
            <motion.div
              key="script-tab"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-5"
            >
              {/* Voice, Pitch, Style Theme & Channel Bar */}
              <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col gap-4 min-w-0">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-slate-400">
                      Gemini TTS Urdu Voice
                    </span>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
                      {VOICES.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleVoiceChange(v.id)}
                          className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer text-center ${
                            voiceName === v.id
                              ? 'bg-teal-400 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          {v.id} · {v.tone}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Voice Pitch Slider */}
                  <div className="flex flex-col gap-2 p-3 rounded-lg bg-[#0B0F17] border border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="tts-pitch-slider"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300"
                      >
                        <Sliders className="w-3.5 h-3.5 text-teal-400" />
                        Voice Pitch
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-teal-300">
                          {formatPitchLabel(pitchSemitones)}
                        </span>
                        {Math.abs(pitchSemitones) >= 0.05 && (
                          <button
                            type="button"
                            onClick={() => setPitchSemitones(0)}
                            disabled={isGeneratingAudio || isExporting}
                            className="text-[11px] font-medium text-slate-400 hover:text-slate-200 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                          >
                            Reset
                          </button>
                        )}
                        {Object.keys(sceneAudioBase64).length > 0 &&
                          Math.abs(pitchSemitones - appliedPitch) >= 0.05 && (
                            <button
                              type="button"
                              onClick={() => void applyPitchToCachedScenes(pitchSemitones)}
                              disabled={isGeneratingAudio || isExporting}
                              className="px-2.5 py-1 rounded-md bg-teal-400 text-slate-950 text-[11px] font-semibold hover:bg-teal-300 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Apply Pitch
                            </button>
                          )}
                      </div>
                    </div>

                    <input
                      id="tts-pitch-slider"
                      type="range"
                      min={-4}
                      max={4}
                      step={0.5}
                      value={pitchSemitones}
                      onChange={(e) => setPitchSemitones(Number(e.target.value))}
                      disabled={isGeneratingAudio || isExporting}
                      className="w-full accent-teal-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg disabled:opacity-50"
                    />

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>-4.0 st Deeper</span>
                      <span>0.0 Natural</span>
                      <span>+4.0 st Higher</span>
                    </div>
                  </div>

                  {/* Style Theme Switcher */}
                  <div className="flex flex-col gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                      <Palette className="w-3.5 h-3.5 text-teal-400" />
                      Style Theme
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {STYLE_THEMES.map((t) => {
                        const isSelected = themeId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setThemeId(t.id)}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-teal-400/10 border-teal-400 text-white'
                                : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                            }`}
                          >
                            <span
                              className="w-5 h-5 rounded-md border border-white/15 shrink-0 flex overflow-hidden"
                              aria-hidden="true"
                            >
                              <span
                                className="w-1/2 h-full"
                                style={{ backgroundColor: t.swatches[0] }}
                              />
                              <span
                                className="w-1/2 h-full"
                                style={{ backgroundColor: t.swatches[1] }}
                              />
                            </span>
                            <span className="min-w-0 flex flex-col">
                              <span className="text-xs font-semibold leading-tight truncate">
                                {t.label}
                              </span>
                              <span className="text-[10px] text-slate-400 leading-tight truncate">
                                {t.desc}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scene Transition Selection Menu */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1 border-t border-slate-800/80">
                    <div className="flex flex-col gap-1.5 flex-1">
                      <label
                        htmlFor="scene-transition-select"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400"
                      >
                        <Layers className="w-3.5 h-3.5 text-teal-400" />
                        Scene Transition Effect
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          id="scene-transition-select"
                          value={transitionId}
                          onChange={(e) =>
                            handleApplyTransitionToAll(e.target.value as VideoTransitionId)
                          }
                          disabled={isExporting}
                          className="flex-1 min-w-[200px] px-3 py-2 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-medium text-slate-100 focus:outline-none focus:border-teal-400/70 cursor-pointer disabled:opacity-50"
                        >
                          {SCENE_TRANSITIONS.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.label} — {tr.desc}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const scene2Start = timeline.scenes[1]?.startFrame ?? 0;
                            handleSeekFrame(Math.max(0, scene2Start + 4));
                          }}
                          disabled={isExporting}
                          className="px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          Preview Transition
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex flex-col gap-1 flex-1 sm:max-w-[200px]">
                      <label
                        htmlFor="channel-badge-input"
                        className="text-xs font-medium text-slate-400"
                      >
                        Top Badge Label
                      </label>
                      <input
                        id="channel-badge-input"
                        type="text"
                        value={channelName}
                        onChange={(e) => setChannelName(e.target.value)}
                        className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono text-slate-100 focus:outline-none focus:border-teal-400/70"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => synthesizeScenes([0, 1, 2, 3, 4, 5], undefined, hasAllAudio)}
                      disabled={isGeneratingAudio || isExporting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isGeneratingAudio ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-teal-400" />
                      )}
                      {hasAllAudio ? 'Regenerate All TTS' : 'Synthesize All 6 Scenes'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Background Music & Volume Balance */}
              <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col gap-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <Music className="w-3.5 h-3.5 text-teal-400" />
                      Background Music & Mix Balance
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Select a built-in loop or upload your own MP3/WAV track
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {bgmTrackId !== 'none' && (
                      <button
                        type="button"
                        onClick={() => void handleToggleBgmAudition()}
                        disabled={isLoadingBgm || isExporting}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                          isAuditioningBgm
                            ? 'bg-teal-400 text-slate-950 border-teal-400 font-semibold'
                            : 'bg-[#0B0F17] border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {isAuditioningBgm ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        {isAuditioningBgm ? 'Stop Preview' : 'Preview Music'}
                      </button>
                    )}

                    <input
                      ref={bgmFileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleUploadBgmFile}
                      className="sr-only"
                      aria-label="Upload background music audio file"
                    />
                    <button
                      type="button"
                      onClick={() => bgmFileInputRef.current?.click()}
                      disabled={isLoadingBgm || isExporting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingBgm ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-400" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-teal-400" />
                      )}
                      Upload Audio
                    </button>
                  </div>
                </div>

                {/* Track Selector Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {BGM_PRESETS.map((track) => {
                    const isSelected = bgmTrackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => void handleSelectBgmTrack(track.id)}
                        disabled={isExporting}
                        className={`flex flex-col items-start px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? 'bg-teal-400/10 border-teal-400 text-white'
                            : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        <span className="text-xs font-semibold leading-tight truncate w-full">
                          {track.label}
                        </span>
                        <span className="text-[10px] text-slate-400 leading-tight truncate w-full mt-0.5">
                          {track.mood}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => void handleSelectBgmTrack('custom')}
                    disabled={isExporting}
                    className={`flex flex-col items-start px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                      bgmTrackId === 'custom'
                        ? 'bg-teal-400/10 border-teal-400 text-white'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight truncate w-full">
                      {customBgmName ? customBgmName : 'Custom File'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono tabular-nums leading-tight truncate w-full mt-0.5">
                      {customBgmName
                        ? `${Math.floor(customBgmDuration / 60)}:${String(
                            Math.round(customBgmDuration % 60)
                          ).padStart(2, '0')} · Uploaded`
                        : 'MP3, WAV, M4A, OGG'}
                    </span>
                  </button>
                </div>

                {customBgmName && (
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                    <span className="truncate font-mono text-[11px]">
                      Uploaded: {customBgmName} ({customBgmDuration.toFixed(1)}s)
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveCustomBgm}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-300 transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                )}

                {bgmError && (
                  <p className="text-xs text-rose-300">{bgmError}</p>
                )}

                {/* Volume Balance Controls */}
                <div className="pt-3.5 border-t border-slate-800/80 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Voiceover & Music Balance
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceVolume(1.0);
                          setMusicVolume(0.15);
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-800 bg-[#0B0F17] text-[11px] font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Voice Focus
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceVolume(1.0);
                          setMusicVolume(0.28);
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-800 bg-[#0B0F17] text-[11px] font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Balanced
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceVolume(0.9);
                          setMusicVolume(0.48);
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-800 bg-[#0B0F17] text-[11px] font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Music Forward
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleAutoDuck}
                        aria-pressed={autoDuckMusic}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          autoDuckMusic
                            ? 'bg-teal-400/15 border-teal-400/60 text-teal-300'
                            : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Auto-Duck: {autoDuckMusic ? 'On' : 'Off'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Voiceover Volume Slider */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="voice-volume-slider" className="text-slate-300 font-medium">
                          Voiceover Volume
                        </label>
                        <span className="font-mono tabular-nums text-teal-300">
                          {Math.round(voiceVolume * 100)}%
                        </span>
                      </div>
                      <input
                        id="voice-volume-slider"
                        type="range"
                        min={0}
                        max={150}
                        step={5}
                        value={Math.round(voiceVolume * 100)}
                        onChange={(e) => setVoiceVolume(Number(e.target.value) / 100)}
                        className="w-full accent-teal-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                      />
                    </div>

                    {/* Music Volume Slider */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="music-volume-slider" className="text-slate-300 font-medium">
                          Music Volume
                        </label>
                        <span
                          className={`font-mono tabular-nums ${
                            bgmTrackId === 'none' ? 'text-slate-500' : 'text-teal-300'
                          }`}
                        >
                          {Math.round(musicVolume * 100)}%
                        </span>
                      </div>
                      <input
                        id="music-volume-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(musicVolume * 100)}
                        onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                        disabled={bgmTrackId === 'none'}
                        className="w-full accent-teal-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg disabled:opacity-40"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Auto-Captioning Engine & Persistent Font Settings */}
              <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col gap-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <Type className="w-3.5 h-3.5 text-teal-400" />
                      Auto-Captioning Engine & Font Settings
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Formats grounded repository facts into styled overlays across all 6 scenes
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCaptionStyle((prev) => ({
                          ...prev,
                          showFactOverlays: !prev.showFactOverlays,
                        }))
                      }
                      aria-pressed={captionStyle.showFactOverlays}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        captionStyle.showFactOverlays
                          ? 'bg-teal-400/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Fact Overlays: {captionStyle.showFactOverlays ? 'On' : 'Off'}
                    </button>

                    <button
                      type="button"
                      onClick={handleFormatFactsToCaptions}
                      disabled={isExporting || project.facts.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                      Auto-Format Facts
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80">
                  {/* Caption Font Size */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="caption-font-size" className="text-slate-300 font-medium">
                        Font Size
                      </label>
                      <span className="font-mono tabular-nums text-teal-300">
                        {captionStyle.fontSize}px
                      </span>
                    </div>
                    <input
                      id="caption-font-size"
                      type="range"
                      min={26}
                      max={44}
                      step={1}
                      value={captionStyle.fontSize}
                      onChange={(e) =>
                        setCaptionStyle((prev) => ({
                          ...prev,
                          fontSize: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-teal-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                  </div>

                  {/* Caption Font Weight */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-slate-300 font-medium">Font Weight</span>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0F17] border border-slate-800">
                      {CAPTION_WEIGHT_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setCaptionStyle((prev) => ({ ...prev, fontWeight: opt.value }))
                          }
                          className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            captionStyle.fontWeight === opt.value
                              ? 'bg-teal-400 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {opt.value}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Caption Text Color */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">Overlay Color</span>
                      <span className="font-mono text-[11px] text-slate-400 uppercase">
                        {captionStyle.color}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {CAPTION_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() =>
                            setCaptionStyle((prev) => ({ ...prev, color: preset.hex }))
                          }
                          title={preset.label}
                          aria-label={`Set caption color ${preset.label}`}
                          className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                            captionStyle.color.toLowerCase() === preset.hex.toLowerCase()
                              ? 'border-white scale-110'
                              : 'border-slate-700 hover:scale-105'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={captionStyle.color}
                        onChange={(e) =>
                          setCaptionStyle((prev) => ({ ...prev, color: e.target.value }))
                        }
                        aria-label="Custom caption text color"
                        className="w-7 h-6 p-0 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 6 Scene Cards */}
              <div className="flex flex-col gap-3">
                {project.scenes.map((scene, idx) => {
                  const st = timeline.scenes[idx];
                  const isCurrent =
                    currentFrame >= st.startFrame &&
                    currentFrame < st.startFrame + st.durationFrames;
                  const isSegmentPreviewing = isPlaying && playingSegmentIndex === idx;
                  const hasAudio = Boolean(sceneAudioBase64[idx]);
                  const captionChunks = scene.caption
                    .split('|')
                    .map((c) => c.trim())
                    .filter(Boolean);
                  const maxChunkLen = Math.max(0, ...captionChunks.map((c) => c.length));

                  return (
                    <div
                      key={scene.id}
                      className={`bg-[#111827] border rounded-xl p-4 transition-colors ${
                        isCurrent ? 'border-teal-400/60' : 'border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => handleSeekFrame(st.startFrame)}
                          className="text-left flex items-center gap-2.5 cursor-pointer group"
                        >
                          <span className="font-mono text-xs text-teal-400 tabular-nums">
                            0{idx + 1}
                          </span>
                          <span className="text-sm font-semibold text-white group-hover:text-teal-300 transition-colors">
                            {scene.label} — {scene.title}
                          </span>
                        </button>

                        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums text-slate-400">
                          {idx > 0 && (
                            <select
                              aria-label={`Transition into ${scene.label}`}
                              value={scene.transition ?? 'default'}
                              onChange={(e) =>
                                handleUpdateSceneTransition(
                                  idx,
                                  e.target.value as VideoTransitionId | 'default'
                                )
                              }
                              className="px-2 py-1 rounded-md border border-slate-700 bg-[#0B0F17] text-[11px] font-sans text-slate-200 focus:outline-none focus:border-teal-400/70 cursor-pointer"
                            >
                              <option value="default">
                                Transition: Default ({SCENE_TRANSITIONS.find((t) => t.id === transitionId)?.label})
                              </option>
                              {SCENE_TRANSITIONS.map((tr) => (
                                <option key={tr.id} value={tr.id}>
                                  Transition: {tr.label}
                                </option>
                              ))}
                            </select>
                          )}
                          <span>{(st.durationFrames / FPS).toFixed(1)}s</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {hasAudio ? (
                              <span className="inline-flex items-center gap-1 text-teal-300">
                                <Check className="w-3.5 h-3.5" />
                                WAV Ready
                              </span>
                            ) : (
                              <span>Est. timing</span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handlePreviewSegment(idx)}
                            disabled={isGeneratingAudio || isExporting}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-colors disabled:opacity-50 cursor-pointer ${
                              isSegmentPreviewing
                                ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                                : 'border-slate-700 text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {isSegmentPreviewing ? (
                              <Square className="w-3 h-3 fill-current" />
                            ) : (
                              <Play className="w-3 h-3 text-teal-400" />
                            )}
                            {isSegmentPreviewing ? 'Stop' : 'Preview'}
                          </button>
                          <button
                            type="button"
                            onClick={() => synthesizeScenes([idx], undefined, hasAudio)}
                            disabled={isGeneratingAudio}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            {hasAudio ? 'Re-voice' : 'Voice'}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs text-slate-400">
                            Urdu Narration ({scene.narration.trim().split(/\s+/).filter(Boolean).length} words)
                          </label>
                          <textarea
                            rows={3}
                            dir="auto"
                            value={scene.narration}
                            onChange={(e) =>
                              handleUpdateSceneField(idx, 'narration', e.target.value)
                            }
                            className="w-full p-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-teal-400/70"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs text-slate-400 flex items-center justify-between">
                            <span>Urdu Subtitle Chunks (`|` split)</span>
                            <span
                              className={`font-mono tabular-nums ${
                                maxChunkLen > 45 ? 'text-amber-400' : 'text-slate-400'
                              }`}
                            >
                              max {maxChunkLen}/45 chars
                            </span>
                          </label>
                          <textarea
                            rows={3}
                            dir="auto"
                            value={scene.caption}
                            onChange={(e) =>
                              handleUpdateSceneField(idx, 'caption', e.target.value)
                            }
                            className="w-full p-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-teal-400/70"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* TAB: Grounded Facts Sheet */}
          {activeTab === 'facts' && (
            <motion.div
              key="facts-tab"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-teal-400" />
                  <h2 className="text-sm font-semibold text-white">
                    Grounded Repository Facts ({project.facts.length} verified rows)
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  Fetched {project.meta.fetchedDate}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-3 px-5 font-medium">Fact</th>
                      <th className="py-3 px-5 font-medium">Verified Detail</th>
                      <th className="py-3 px-5 font-medium text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {project.facts.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-5 font-semibold text-slate-100 whitespace-nowrap">
                          {row.fact}
                        </td>
                        <td className="py-3 px-5 text-slate-300 leading-relaxed">{row.detail}</td>
                        <td className="py-3 px-5 text-right font-mono text-teal-300 whitespace-nowrap">
                          {row.source}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {/* TAB: Technical Setup & Features */}
          {activeTab === 'setup' && (
            <motion.div
              key="setup-tab"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-5"
            >
              <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-teal-400" />
                    <h2 className="text-sm font-semibold text-white">
                      Self-Hosting Quick Start Commands
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSeekFrame(timeline.scenes[3]?.startFrame ?? 0)}
                    className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:text-teal-200 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Jump to Scene 04
                  </button>
                </div>

                <pre className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto leading-6">
                  {project.setupCommands.map((cmd) => `$ ${cmd}`).join('\n')}
                </pre>
              </div>

              <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-white">
                    Site Embed Snippet & Architecture
                  </h2>
                </div>

                <pre className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-sky-200 overflow-x-auto leading-6">
                  {project.embedSnippet.join('\n')}
                </pre>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {project.techStack.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <span className="text-xs font-mono text-slate-400">{item.layer}</span>
                      <span className="text-xs font-semibold text-slate-100 text-right">
                        {item.tech}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-teal-400" />
                    <h2 className="text-sm font-semibold text-white">
                      Highlighted Features in Scene 05
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSeekFrame(timeline.scenes[4]?.startFrame ?? 0)}
                    className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:text-teal-200 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Jump to Scene 05
                  </button>
                </div>

                <div className="divide-y divide-slate-800">
                  {project.features.map((feat, idx) => (
                    <div key={idx} className="py-3 first:pt-1 last:pb-1 flex flex-col gap-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-teal-400">0{idx + 1}</span>
                        <span className="font-semibold text-white">{feat.title}</span>
                        <span aria-hidden="true" className="text-slate-500">
                          ·
                        </span>
                        <span className="text-slate-400">{feat.tag}</span>
                      </div>
                      <p className="text-xs text-slate-300">{feat.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </section>

        {/* Right Sticky 9:16 Stage */}
        <aside
          className={`${
            activeTab === 'preview' ? 'lg:col-span-7' : 'lg:col-span-5'
          } min-w-0 w-full lg:sticky lg:top-6 flex flex-col items-center`}
        >
          <VideoPreviewStage
            project={project}
            timeline={timeline}
            currentFrame={currentFrame}
            isPlaying={isPlaying}
            playingSegmentIndex={playingSegmentIndex}
            isMuted={isMuted}
            isGeneratingAudio={isGeneratingAudio}
            audioProgressLabel={audioProgressLabel}
            isExporting={isExporting}
            exportProgress={exportProgress}
            exportStageLabel={exportStageLabel}
            channelName={channelName}
            themeId={themeId}
            transitionId={transitionId}
            captionStyle={captionStyle}
            hasAllAudio={hasAllAudio}
            mediaVersion={mediaTick}
            onTogglePlay={handleTogglePlay}
            onPreviewSegment={(sceneIdx) => void handlePreviewSegment(sceneIdx)}
            onSeekFrame={handleSeekFrame}
            onReset={handleReset}
            onToggleMute={handleToggleMute}
            onExportVideo={handleExportVideo}
            mediaRef={mediaRef}
          />
        </aside>
      </main>

      <ExportModal
        state={exportModal}
        onCancel={() => {
          exportAbortRef.current?.abort();
          setExportModal({ open: false });
        }}
        onClose={() => setExportModal({ open: false })}
      />
    </div>
  );
}
