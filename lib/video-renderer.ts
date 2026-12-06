import {
  CaptionStyleSettings,
  CaptionTiming,
  RepoVideoProject,
  VideoThemeId,
  VideoTransitionId,
} from './video-types';
import {
  FPS,
  INTRO_LEAD_FRAMES,
  OUTRO_HOLD_FRAMES,
  TRANSITION_IN_FRAMES,
  TRANSITION_OUT_FRAMES,
} from './sendcms-preset';
import { filterSfxCues, SfxCue } from './audio-engine';
import {
  DEFAULT_CAPTION_STYLE,
  formatFactOverlayForScene,
} from './caption-engine';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;

interface VideoThemePalette {
  bg: string;
  topGlowInner: string;
  topGlowMid: string;
  topGlowOuter: string;
  bottomGlowInner: string;
  bottomGlowOuter: string;
  gridColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  accent: string;
  secondaryAccent: string;
  heading: string;
  body: string;
  muted: string;
  cardBg: string;
  cardBgAlt: string;
  cardBorder: string;
  cardHighlightBorder: string;
  beforeBg: string;
  beforeBorder: string;
  beforeTitle: string;
  afterBg: string;
  afterBorder: string;
  afterTitle: string;
  terminalBg: string;
  terminalHeaderBg: string;
  terminalBorder: string;
  terminalPrompt: string;
  terminalText: string;
  embedBorder: string;
  embedLabel: string;
  subtitleBg: string;
  subtitleBorder: string;
  subtitleText: string;
  progressTrack: string;
  progressFill: string;
  counterText: string;
  avatarFallback: string;
}

const VIDEO_THEMES: Record<VideoThemeId, VideoThemePalette> = {
  studio: {
    bg: '#070e19',
    topGlowInner: 'rgba(34, 211, 238, 0.14)',
    topGlowMid: 'rgba(15, 32, 58, 0.25)',
    topGlowOuter: 'rgba(7, 14, 25, 0)',
    bottomGlowInner: 'rgba(84, 240, 202, 0.09)',
    bottomGlowOuter: 'rgba(7, 14, 25, 0)',
    gridColor: 'rgba(148, 163, 184, 0.045)',
    badgeBg: 'rgba(15, 29, 48, 0.92)',
    badgeBorder: 'rgba(84, 240, 202, 0.4)',
    badgeText: '#E2F8F3',
    accent: '#54F0CA',
    secondaryAccent: '#38BDF8',
    heading: '#FFFFFF',
    body: '#CBD5E1',
    muted: '#94A3B8',
    cardBg: 'rgba(13, 27, 46, 0.92)',
    cardBgAlt: 'rgba(15, 36, 56, 0.78)',
    cardBorder: 'rgba(148, 163, 184, 0.24)',
    cardHighlightBorder: 'rgba(84, 240, 202, 0.55)',
    beforeBg: 'rgba(36, 17, 29, 0.85)',
    beforeBorder: 'rgba(248, 113, 113, 0.4)',
    beforeTitle: '#FCA5A5',
    afterBg: 'rgba(11, 37, 42, 0.9)',
    afterBorder: 'rgba(84, 240, 202, 0.55)',
    afterTitle: '#54F0CA',
    terminalBg: '#0B1320',
    terminalHeaderBg: 'rgba(30, 41, 59, 0.8)',
    terminalBorder: 'rgba(84, 240, 202, 0.4)',
    terminalPrompt: '#54F0CA',
    terminalText: '#F8FAFC',
    embedBorder: 'rgba(56, 189, 248, 0.45)',
    embedLabel: '#38BDF8',
    subtitleBg: '#091925',
    subtitleBorder: 'rgba(84, 240, 202, 0.38)',
    subtitleText: '#F8FAFC',
    progressTrack: 'rgba(148, 163, 184, 0.2)',
    progressFill: '#54F0CA',
    counterText: 'rgba(148, 163, 184, 0.85)',
    avatarFallback: '#112238',
  },
  minimalist: {
    bg: '#F8FAFC',
    topGlowInner: 'rgba(15, 118, 110, 0.05)',
    topGlowMid: 'rgba(226, 232, 240, 0.35)',
    topGlowOuter: 'rgba(248, 250, 252, 0)',
    bottomGlowInner: 'rgba(15, 23, 42, 0.04)',
    bottomGlowOuter: 'rgba(248, 250, 252, 0)',
    gridColor: 'rgba(15, 23, 42, 0.045)',
    badgeBg: '#FFFFFF',
    badgeBorder: 'rgba(15, 23, 42, 0.16)',
    badgeText: '#0F172A',
    accent: '#0F766E',
    secondaryAccent: '#0369A1',
    heading: '#0F172A',
    body: '#334155',
    muted: '#64748B',
    cardBg: '#FFFFFF',
    cardBgAlt: '#F1F5F9',
    cardBorder: 'rgba(148, 163, 184, 0.45)',
    cardHighlightBorder: 'rgba(15, 118, 110, 0.55)',
    beforeBg: '#FEF2F2',
    beforeBorder: 'rgba(239, 68, 68, 0.35)',
    beforeTitle: '#B91C1C',
    afterBg: '#F0FDFA',
    afterBorder: 'rgba(13, 148, 136, 0.45)',
    afterTitle: '#0F766E',
    terminalBg: '#0F172A',
    terminalHeaderBg: '#1E293B',
    terminalBorder: 'rgba(15, 23, 42, 0.25)',
    terminalPrompt: '#5EEAD4',
    terminalText: '#F8FAFC',
    embedBorder: 'rgba(3, 105, 161, 0.35)',
    embedLabel: '#0369A1',
    subtitleBg: '#0F172A',
    subtitleBorder: 'rgba(15, 118, 110, 0.6)',
    subtitleText: '#FFFFFF',
    progressTrack: 'rgba(15, 23, 42, 0.12)',
    progressFill: '#0F766E',
    counterText: 'rgba(71, 85, 105, 0.85)',
    avatarFallback: '#E2E8F0',
  },
  cyberpunk: {
    bg: '#080312',
    topGlowInner: 'rgba(236, 72, 153, 0.24)',
    topGlowMid: 'rgba(88, 28, 135, 0.22)',
    topGlowOuter: 'rgba(8, 3, 18, 0)',
    bottomGlowInner: 'rgba(34, 211, 238, 0.2)',
    bottomGlowOuter: 'rgba(8, 3, 18, 0)',
    gridColor: 'rgba(236, 72, 153, 0.085)',
    badgeBg: 'rgba(20, 8, 42, 0.94)',
    badgeBorder: 'rgba(34, 211, 238, 0.65)',
    badgeText: '#67E8F9',
    accent: '#22D3EE',
    secondaryAccent: '#F472B6',
    heading: '#FDF4FF',
    body: '#E2E8F0',
    muted: '#C4B5FD',
    cardBg: 'rgba(18, 9, 38, 0.92)',
    cardBgAlt: 'rgba(30, 11, 54, 0.85)',
    cardBorder: 'rgba(244, 114, 182, 0.38)',
    cardHighlightBorder: 'rgba(34, 211, 238, 0.72)',
    beforeBg: 'rgba(58, 12, 42, 0.88)',
    beforeBorder: 'rgba(244, 63, 94, 0.55)',
    beforeTitle: '#FB7185',
    afterBg: 'rgba(9, 34, 52, 0.92)',
    afterBorder: 'rgba(34, 211, 238, 0.65)',
    afterTitle: '#22D3EE',
    terminalBg: '#0B0418',
    terminalHeaderBg: 'rgba(49, 16, 78, 0.85)',
    terminalBorder: 'rgba(34, 211, 238, 0.55)',
    terminalPrompt: '#F472B6',
    terminalText: '#F8FAFC',
    embedBorder: 'rgba(244, 114, 182, 0.55)',
    embedLabel: '#F472B6',
    subtitleBg: '#120726',
    subtitleBorder: 'rgba(34, 211, 238, 0.65)',
    subtitleText: '#FFFFFF',
    progressTrack: 'rgba(244, 114, 182, 0.2)',
    progressFill: '#22D3EE',
    counterText: 'rgba(196, 181, 253, 0.85)',
    avatarFallback: '#1E103C',
  },
  soft: {
    bg: '#181523',
    topGlowInner: 'rgba(253, 186, 116, 0.16)',
    topGlowMid: 'rgba(167, 139, 250, 0.12)',
    topGlowOuter: 'rgba(24, 21, 35, 0)',
    bottomGlowInner: 'rgba(196, 181, 253, 0.14)',
    bottomGlowOuter: 'rgba(24, 21, 35, 0)',
    gridColor: 'rgba(250, 245, 240, 0.03)',
    badgeBg: 'rgba(37, 32, 54, 0.92)',
    badgeBorder: 'rgba(253, 186, 116, 0.42)',
    badgeText: '#FEF3C7',
    accent: '#FDBA74',
    secondaryAccent: '#C4B5FD',
    heading: '#FAF5F0',
    body: '#E7E0EC',
    muted: '#B8B0C8',
    cardBg: 'rgba(37, 32, 54, 0.88)',
    cardBgAlt: 'rgba(46, 39, 66, 0.8)',
    cardBorder: 'rgba(196, 181, 253, 0.26)',
    cardHighlightBorder: 'rgba(253, 186, 116, 0.55)',
    beforeBg: 'rgba(56, 30, 44, 0.85)',
    beforeBorder: 'rgba(251, 146, 158, 0.4)',
    beforeTitle: '#FDA4AF',
    afterBg: 'rgba(28, 49, 54, 0.88)',
    afterBorder: 'rgba(134, 239, 172, 0.42)',
    afterTitle: '#86EFAC',
    terminalBg: '#14111E',
    terminalHeaderBg: 'rgba(52, 44, 74, 0.8)',
    terminalBorder: 'rgba(196, 181, 253, 0.38)',
    terminalPrompt: '#FDBA74',
    terminalText: '#FAF5F0',
    embedBorder: 'rgba(196, 181, 253, 0.45)',
    embedLabel: '#C4B5FD',
    subtitleBg: '#221C33',
    subtitleBorder: 'rgba(253, 186, 116, 0.48)',
    subtitleText: '#FAF5F0',
    progressTrack: 'rgba(196, 181, 253, 0.18)',
    progressFill: '#FDBA74',
    counterText: 'rgba(184, 176, 200, 0.85)',
    avatarFallback: '#2B243E',
  },
};

const URDU_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

function getUrduFontFamily(): string {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const val = getComputedStyle(document.documentElement)
      .getPropertyValue('--font-urdu')
      .trim();
    if (val) return `${val}, "Noto Naskh Arabic", "Plus Jakarta Sans", sans-serif`;
  }
  return '"Noto Naskh Arabic", "Plus Jakarta Sans", sans-serif';
}

export interface SceneTiming {
  index: number;
  startFrame: number;
  voiceDelayFrames: number;
  voiceStartFrame: number;
  durationFrames: number;
  speechFrames: number;
}

export interface TimelinePlan {
  scenes: SceneTiming[];
  totalFrames: number;
  sfxCues: Array<SfxCue & { gain: number }>;
}

export interface LoadedMedia {
  ownerImg: HTMLImageElement | null;
  cardImg: HTMLImageElement | null;
}

export function computeTimeline(
  project: RepoVideoProject,
  sceneAudioDurationsSec: Record<number, number>
): TimelinePlan {
  const lastIndex = project.scenes.length - 1;
  let cursor = 0;
  const scenes: SceneTiming[] = [];
  const rawCues: SfxCue[] = [];

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const audioSec = sceneAudioDurationsSec[i] ?? scene.defaultDurationSec;
    const speechFrames = Math.max(60, Math.ceil(audioSec * FPS));
    const voiceDelayFrames = i === 0 ? INTRO_LEAD_FRAMES : TRANSITION_IN_FRAMES;
    const durationFrames =
      voiceDelayFrames +
      speechFrames +
      TRANSITION_OUT_FRAMES +
      (i === lastIndex ? OUTRO_HOLD_FRAMES : 0);

    const start = cursor;
    const voiceStartFrame = start + voiceDelayFrames;
    scenes.push({
      index: i,
      startFrame: start,
      voiceDelayFrames,
      voiceStartFrame,
      durationFrames,
      speechFrames,
    });

    if (i > 0) {
      rawCues.push({
        frame: start,
        sound: 'mallet',
      });
    }

    for (const [share, sound] of scene.reveals) {
      rawCues.push({
        frame: voiceStartFrame + Math.round(speechFrames * share),
        sound,
      });
    }

    cursor += durationFrames;
  }

  return {
    scenes,
    totalFrames: cursor,
    sfxCues: filterSfxCues(rawCues, FPS),
  };
}

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const c = clamp(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInCubic(t: number): number {
  const c = clamp(t);
  return c * c * c;
}

function easeInOutCubic(t: number): number {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function interpolate(
  frame: number,
  inputRange: [number, number],
  outputRange: [number, number]
): number {
  const [inMin, inMax] = inputRange;
  const [outMin, outMax] = outputRange;
  const t = clamp((frame - inMin) / Math.max(0.0001, inMax - inMin));
  return outMin + t * (outMax - outMin);
}

/** Smooth spring-like curve matching Remotion spring({ damping: 14, stiffness: 120 }) */
function spring(frame: number, delay = 0, duration = 16): number {
  const t = clamp((frame - delay) / duration);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 1.15);
}

function speechWeight(chunk: string): number {
  return chunk.length + 5 * (chunk.match(/\d/g)?.length ?? 0);
}

export function getActiveCaptionChunk(
  caption: string,
  localFrame: number,
  speechFrames: number,
  captionTimings?: CaptionTiming[]
): string {
  const chunks = caption.split('|').map((c) => c.trim()).filter(Boolean);
  if (chunks.length === 0) return '';

  if (captionTimings && captionTimings.length === chunks.length) {
    const localSec = localFrame / FPS;
    for (let i = 0; i < chunks.length; i++) {
      const nextStart = i + 1 < chunks.length ? captionTimings[i + 1].startSec : Infinity;
      if (localSec < nextStart) {
        return chunks[i];
      }
    }
    return chunks[chunks.length - 1];
  }

  const total = chunks.reduce((sum, c) => sum + speechWeight(c), 0);
  const position = (localFrame / Math.max(1, speechFrames)) * total;
  let elapsed = 0;
  for (const chunk of chunks) {
    elapsed += speechWeight(chunk);
    if (position < elapsed) return chunk;
  }
  return chunks[chunks.length - 1];
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 6
): number {
  const lines = wrapTextLines(ctx, text, maxWidth).slice(0, maxLines);
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  return y + lines.length * lineHeight;
}

function drawSceneLayer(
  ctx: CanvasRenderingContext2D,
  project: RepoVideoProject,
  sceneTiming: SceneTiming,
  localFrame: number,
  theme: VideoThemePalette,
  media: LoadedMedia,
  sceneAlpha: number,
  tx: number,
  scale: number,
  captionStyle: CaptionStyleSettings
): void {
  if (sceneAlpha <= 0.005) return;
  const scene = project.scenes[sceneTiming.index];

  ctx.save();
  // Clip scene transition stage below the top badge and above the bottom progress bar
  if (tx !== 0 || Math.abs(scale - 1) > 0.001) {
    ctx.beginPath();
    ctx.rect(0, 200, VIDEO_WIDTH, VIDEO_HEIGHT - 400);
    ctx.clip();
    ctx.translate(VIDEO_WIDTH / 2 + tx, VIDEO_HEIGHT / 2);
    ctx.scale(scale, scale);
    ctx.translate(-VIDEO_WIDTH / 2, -VIDEO_HEIGHT / 2);
  }
  ctx.globalAlpha = sceneAlpha;

  const contentLeft = 88;
  const contentWidth = VIDEO_WIDTH - 176; // 904px
  const contentTop = 276;

  // Scene Label (top-left of content area)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = theme.accent;
  ctx.fillText(scene.label.toUpperCase(), contentLeft, contentTop);

  const revealFrame = (itemIdx: number): number => {
    const entry = scene.reveals[itemIdx];
    if (!entry) return sceneTiming.voiceDelayFrames;
    return sceneTiming.voiceDelayFrames + Math.round(sceneTiming.speechFrames * entry[0]);
  };

  // 4. Scene-Specific Content
  if (sceneTiming.index === 0) {
    // SCENE 1: HOOK (complete at frame 0!)
    let y = contentTop + 68;

    // Owner avatar + repo identity row
    const avatarSize = 112;
    if (media.ownerImg && media.ownerImg.complete && media.ownerImg.naturalWidth > 0) {
      ctx.save();
      roundRectPath(ctx, contentLeft, y, avatarSize, avatarSize, 24);
      ctx.clip();
      ctx.drawImage(media.ownerImg, contentLeft, y, avatarSize, avatarSize);
      ctx.restore();
      roundRectPath(ctx, contentLeft, y, avatarSize, avatarSize, 24);
      ctx.strokeStyle = theme.cardHighlightBorder;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      roundRectPath(ctx, contentLeft, y, avatarSize, avatarSize, 24);
      ctx.fillStyle = theme.avatarFallback;
      ctx.fill();
    }

    ctx.fillStyle = theme.muted;
    ctx.font = '600 30px "JetBrains Mono", monospace';
    ctx.fillText(project.meta.owner, contentLeft + avatarSize + 28, y + 18);
    ctx.fillStyle = theme.heading;
    ctx.font = '700 32px "DM Sans", sans-serif';
    ctx.fillText(
      `${project.meta.language || 'Open Source'} · ${project.meta.license || 'Repo'}`,
      contentLeft + avatarSize + 28,
      y + 62
    );

    y += avatarSize + 52;

    // Giant Repo Name (single line auto-fit <= 904px)
    const repoTitle = project.meta.fullName;
    let titleSize = 76;
    ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
    while (ctx.measureText(repoTitle).width > contentWidth && titleSize > 42) {
      titleSize -= 2;
      ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
    }
    ctx.fillStyle = theme.heading;
    ctx.fillText(repoTitle, contentLeft, y);
    y += titleSize + 44;

    // Hook Question Card
    roundRectPath(ctx, contentLeft, y, contentWidth, 380, 28);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardHighlightBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('THE BOTTLENECK', contentLeft + 40, y + 38);

    ctx.fillStyle = theme.heading;
    ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
    drawWrappedText(ctx, project.hookQuestion, contentLeft + 40, y + 96, contentWidth - 80, 64, 4);

    y += 420;

    // Quick value banner
    roundRectPath(ctx, contentLeft, y, contentWidth, 230, 24);
    ctx.fillStyle = theme.cardBgAlt;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = theme.body;
    ctx.font = '500 34px "DM Sans", sans-serif';
    drawWrappedText(
      ctx,
      project.meta.description,
      contentLeft + 38,
      y + 36,
      contentWidth - 76,
      48,
      3
    );
  } else if (sceneTiming.index === 1) {
    // SCENE 2: PAIN (Before / After comparison cards)
    let y = contentTop + 58;
    ctx.fillStyle = theme.heading;
    ctx.font = '800 62px "Plus Jakarta Sans", sans-serif';
    y = drawWrappedText(ctx, scene.title, contentLeft, y, contentWidth, 74, 2) + 42;

    // Card 1: Before
    const p1 = spring(localFrame, revealFrame(0));
    ctx.save();
    ctx.globalAlpha = sceneAlpha * p1;
    ctx.translate(0, (1 - p1) * 32);

    roundRectPath(ctx, contentLeft, y, contentWidth, 390, 28);
    ctx.fillStyle = theme.beforeBg;
    ctx.fill();
    ctx.strokeStyle = theme.beforeBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.beforeTitle;
    ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`✕  ${project.painBefore.title}`, contentLeft + 38, y + 36);

    ctx.fillStyle = theme.body;
    ctx.font = '500 36px "DM Sans", sans-serif';
    project.painBefore.points.slice(0, 3).forEach((pt, idx) => {
      ctx.fillText(`•  ${pt}`, contentLeft + 38, y + 114 + idx * 82);
    });
    ctx.restore();

    y += 426;

    // Card 2: After
    const p2 = spring(localFrame, revealFrame(1));
    ctx.save();
    ctx.globalAlpha = sceneAlpha * p2;
    ctx.translate(0, (1 - p2) * 32);

    roundRectPath(ctx, contentLeft, y, contentWidth, 390, 28);
    ctx.fillStyle = theme.afterBg;
    ctx.fill();
    ctx.strokeStyle = theme.afterBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.afterTitle;
    ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`✓  ${project.painAfter.title}`, contentLeft + 38, y + 36);

    ctx.fillStyle = theme.heading;
    ctx.font = '600 36px "DM Sans", sans-serif';
    project.painAfter.points.slice(0, 3).forEach((pt, idx) => {
      ctx.fillText(`•  ${pt}`, contentLeft + 38, y + 114 + idx * 82);
    });
    ctx.restore();
  } else if (sceneTiming.index === 2) {
    // SCENE 3: INTRO + REPO CARD + STACK
    let y = contentTop + 56;
    ctx.fillStyle = theme.heading;
    ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
    y = drawWrappedText(ctx, project.meta.fullName, contentLeft, y, contentWidth, 70, 1) + 18;

    // Stars + Language + License row
    ctx.fillStyle = theme.muted;
    ctx.font = '600 30px "JetBrains Mono", monospace';
    const metaRow = `★ ${project.meta.stars} stars (${project.meta.fetchedDate}) · ${project.meta.language || 'TS'} · ${project.meta.license || 'MIT'}`;
    ctx.fillText(metaRow, contentLeft, y);
    y += 58;

    // Repo OG Card frame with subtle zoom/scroll
    const pCard = spring(localFrame, revealFrame(0));
    const cardH = 472;
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pCard;
    roundRectPath(ctx, contentLeft, y, contentWidth, cardH, 24);
    ctx.clip();

    if (media.cardImg && media.cardImg.complete && media.cardImg.naturalWidth > 0) {
      const scale = 1 + interpolate(localFrame, [0, sceneTiming.durationFrames], [0, 0.05]);
      const drawW = contentWidth * scale;
      const drawH = (media.cardImg.naturalHeight / media.cardImg.naturalWidth) * drawW;
      const dx = contentLeft - (drawW - contentWidth) / 2;
      const dy = y - (drawH - cardH) / 2;
      ctx.drawImage(media.cardImg, dx, dy, drawW, drawH);
    } else {
      ctx.fillStyle = theme.cardBg;
      ctx.fillRect(contentLeft, y, contentWidth, cardH);
      ctx.fillStyle = theme.heading;
      ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(project.meta.fullName, contentLeft + 40, y + 60);
    }
    ctx.restore();

    roundRectPath(ctx, contentLeft, y, contentWidth, cardH, 24);
    ctx.strokeStyle = theme.cardHighlightBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    y += cardH + 34;

    // Tech stack 2x2 grid
    const pStack = spring(localFrame, revealFrame(1));
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pStack;
    ctx.translate(0, (1 - pStack) * 24);
    const cellW = (contentWidth - 24) / 2;
    const cellH = 162;

    project.techStack.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = contentLeft + col * (cellW + 24);
      const cy = y + row * (cellH + 20);

      roundRectPath(ctx, cx, cy, cellW, cellH, 20);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = theme.accent;
      ctx.font = '700 24px "JetBrains Mono", monospace';
      ctx.fillText(item.layer.toUpperCase(), cx + 26, cy + 28);

      ctx.fillStyle = theme.heading;
      ctx.font = '700 32px "DM Sans", sans-serif';
      drawWrappedText(ctx, item.tech, cx + 26, cy + 72, cellW - 52, 38, 2);
    });
    ctx.restore();
  } else if (sceneTiming.index === 3) {
    // SCENE 4: TECHNICAL SETUP & EMBED
    let y = contentTop + 56;
    ctx.fillStyle = theme.heading;
    ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
    y = drawWrappedText(ctx, scene.title, contentLeft, y, contentWidth, 70, 2) + 34;

    // Terminal box (monospace >= 38px, <= 36 chars per line)
    const pTerm = spring(localFrame, revealFrame(0));
    const termH = 490;
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pTerm;
    ctx.translate(0, (1 - pTerm) * 26);

    roundRectPath(ctx, contentLeft, y, contentWidth, termH, 24);
    ctx.fillStyle = theme.terminalBg;
    ctx.fill();
    ctx.strokeStyle = theme.terminalBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Terminal header bar
    ctx.fillStyle = theme.terminalHeaderBg;
    roundRectPath(ctx, contentLeft, y, contentWidth, 62, 24);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillText('QUICK START · SELF-HOST', contentLeft + 30, y + 20);

    // Commands
    project.setupCommands.slice(0, 5).forEach((cmd, idx) => {
      const cmdProgress = spring(localFrame, revealFrame(0) + idx * 8, 12);
      ctx.save();
      ctx.globalAlpha = sceneAlpha * pTerm * cmdProgress;
      ctx.fillStyle = theme.terminalPrompt;
      ctx.font = '700 38px "JetBrains Mono", monospace';
      ctx.fillText('$', contentLeft + 34, y + 98 + idx * 72);
      ctx.fillStyle = theme.terminalText;
      ctx.fillText(cmd.slice(0, 34), contentLeft + 74, y + 98 + idx * 72);
      ctx.restore();
    });
    ctx.restore();

    y += termH + 34;

    // HTML Embed Snippet box
    const pEmbed = spring(localFrame, revealFrame(2));
    const embedH = 380;
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pEmbed;
    ctx.translate(0, (1 - pEmbed) * 26);

    roundRectPath(ctx, contentLeft, y, contentWidth, embedH, 24);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.embedBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.embedLabel;
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText('EMBED ON ANY WEBSITE', contentLeft + 34, y + 30);

    ctx.fillStyle = theme.body;
    ctx.font = '500 28px "JetBrains Mono", monospace';
    project.embedSnippet.slice(0, 4).forEach((line, idx) => {
      ctx.fillText(line, contentLeft + 34, y + 96 + idx * 62);
    });
    ctx.restore();
  } else if (sceneTiming.index === 4) {
    // SCENE 5: KEY FEATURES (3 cards)
    let y = contentTop + 56;
    ctx.fillStyle = theme.heading;
    ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
    y = drawWrappedText(ctx, scene.title, contentLeft, y, contentWidth, 70, 2) + 38;

    project.features.slice(0, 3).forEach((feat, idx) => {
      const pFeat = spring(localFrame, revealFrame(idx + 1));
      const cardH = 278;
      ctx.save();
      ctx.globalAlpha = sceneAlpha * pFeat;
      ctx.translate(0, (1 - pFeat) * 28);

      roundRectPath(ctx, contentLeft, y, contentWidth, cardH, 24);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = idx === 1 ? theme.cardHighlightBorder : theme.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = theme.accent;
      ctx.font = '700 26px "JetBrains Mono", monospace';
      ctx.fillText(`0${idx + 1} · ${feat.tag.toUpperCase()}`, contentLeft + 36, y + 32);

      ctx.fillStyle = theme.heading;
      ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(feat.title, contentLeft + 36, y + 80);

      ctx.fillStyle = theme.body;
      ctx.font = '500 32px "DM Sans", sans-serif';
      drawWrappedText(ctx, feat.detail, contentLeft + 36, y + 144, contentWidth - 72, 44, 2);

      ctx.restore();
      y += cardH + 28;
    });
  } else {
    // SCENE 6: OUTRO & CTA
    let y = contentTop + 72;

    if (media.ownerImg && media.ownerImg.complete && media.ownerImg.naturalWidth > 0) {
      const sz = 148;
      const ax = (VIDEO_WIDTH - sz) / 2;
      ctx.save();
      roundRectPath(ctx, ax, y, sz, sz, 36);
      ctx.clip();
      ctx.drawImage(media.ownerImg, ax, y, sz, sz);
      ctx.restore();
      roundRectPath(ctx, ax, y, sz, sz, 36);
      ctx.strokeStyle = theme.cardHighlightBorder;
      ctx.lineWidth = 3;
      ctx.stroke();
      y += sz + 44;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.heading;
    ctx.font = '800 66px "Plus Jakarta Sans", sans-serif';
    y = drawWrappedText(ctx, scene.title, VIDEO_WIDTH / 2, y, contentWidth, 78, 2) + 46;

    const pCta = spring(localFrame, revealFrame(1));
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pCta;
    ctx.translate(0, (1 - pCta) * 24);

    // GitHub URL Box (single line, auto-fit)
    roundRectPath(ctx, contentLeft, y, contentWidth, 220, 28);
    ctx.fillStyle = theme.afterBg;
    ctx.fill();
    ctx.strokeStyle = theme.afterBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('STAR ON GITHUB', VIDEO_WIDTH / 2, y + 40);

    const ghUrl = `github.com/${project.meta.fullName}`;
    let urlSize = 44;
    ctx.font = `700 ${urlSize}px "JetBrains Mono", monospace`;
    while (ctx.measureText(ghUrl).width > contentWidth - 64 && urlSize > 26) {
      urlSize -= 2;
      ctx.font = `700 ${urlSize}px "JetBrains Mono", monospace`;
    }
    ctx.fillStyle = theme.heading;
    ctx.fillText(ghUrl, VIDEO_WIDTH / 2, y + 104);
    ctx.restore();

    y += 260;

    // Live demo / license info (auto-fit & wrap cleanly within contentWidth)
    const pSub = spring(localFrame, revealFrame(2));
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pSub;
    const rawSubtext = (project.ctaSubtext || '').replace(/^https?:\/\//, '').trim();
    const demoLine =
      rawSubtext.includes(' ') && rawSubtext.length > 42
        ? rawSubtext
        : `Live Demo: ${rawSubtext}`;
    ctx.fillStyle = theme.body;
    let demoFontSize = 34;
    ctx.font = `600 ${demoFontSize}px "DM Sans", sans-serif`;
    while (ctx.measureText(demoLine).width > contentWidth - 40 && demoFontSize > 26) {
      demoFontSize -= 2;
      ctx.font = `600 ${demoFontSize}px "DM Sans", sans-serif`;
    }
    const demoBottomY = drawWrappedText(
      ctx,
      demoLine,
      VIDEO_WIDTH / 2,
      y,
      contentWidth - 40,
      demoFontSize + 12,
      2
    );

    const licenseLine = `${project.meta.license ? `${project.meta.license} Open Source` : 'Verify license before use'} · ${project.meta.language || 'Web'}`;
    ctx.fillStyle = theme.muted;
    let licFontSize = 28;
    ctx.font = `500 ${licFontSize}px "JetBrains Mono", monospace`;
    while (ctx.measureText(licenseLine).width > contentWidth - 40 && licFontSize > 22) {
      licFontSize -= 2;
      ctx.font = `500 ${licFontSize}px "JetBrains Mono", monospace`;
    }
    ctx.fillText(licenseLine, VIDEO_WIDTH / 2, demoBottomY + 14);
    ctx.restore();
  }

  // 5. SubtitleBox (synced strictly to voiceLocalFrame so captions start when voice starts and clear before transition out)
  // 4.5 Auto-Formatted Grounded Fact Overlay (auto-captioning engine)
  const factOverlay = captionStyle.showFactOverlays
    ? formatFactOverlayForScene(project, sceneTiming.index)
    : null;
  if (factOverlay) {
    const pFact =
      sceneTiming.index === 0
        ? 1
        : spring(localFrame, Math.min(sceneTiming.voiceDelayFrames + 4, 14), 14);
    ctx.save();
    ctx.globalAlpha = sceneAlpha * pFact;
    const boxX = 88;
    const boxW = VIDEO_WIDTH - 176;
    const boxY = 1418;
    const boxH = 74;

    roundRectPath(ctx, boxX, boxY, boxW, boxH, 16);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardHighlightBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = theme.accent;
    ctx.fillText(factOverlay.kicker, boxX + 24, boxY + 22, boxW - 48);

    const overlayFontSize = clamp(Math.round(captionStyle.fontSize * 0.7), 22, 30);
    ctx.font = `${captionStyle.fontWeight} ${overlayFontSize}px "DM Sans", sans-serif`;
    ctx.fillStyle =
      captionStyle.color && theme.bg !== '#F8FAFC'
        ? captionStyle.color
        : theme.heading;
    ctx.fillText(factOverlay.text, boxX + 24, boxY + 50, boxW - 48);
    ctx.restore();
  }

  // 5. SubtitleBox (synced strictly to voiceLocalFrame with persistent user font size/color/weight)
  const voiceLocalFrame = localFrame - sceneTiming.voiceDelayFrames;
  const activeChunk =
    voiceLocalFrame >= 0 && voiceLocalFrame <= sceneTiming.speechFrames + 2
      ? getActiveCaptionChunk(
          scene.caption,
          Math.min(voiceLocalFrame, sceneTiming.speechFrames),
          sceneTiming.speechFrames,
          scene.captionTimings
        )
      : '';
  if (activeChunk) {
    ctx.save();
    const isUrdu = URDU_SCRIPT_RE.test(activeChunk);
    const subFontFamily = isUrdu
      ? getUrduFontFamily()
      : '"Plus Jakarta Sans", sans-serif';
    const subWeight = String(captionStyle.fontWeight || 700);
    let subFontSize = clamp(
      isUrdu ? captionStyle.fontSize : captionStyle.fontSize + 1,
      24,
      46
    );
    ctx.font = `${subWeight} ${subFontSize}px ${subFontFamily}`;
    while (ctx.measureText(activeChunk).width > VIDEO_WIDTH - 160 && subFontSize > 22) {
      subFontSize -= 1;
      ctx.font = `${subWeight} ${subFontSize}px ${subFontFamily}`;
    }
    const textW = ctx.measureText(activeChunk).width;
    const pillW = Math.min(VIDEO_WIDTH - 96, textW + 76);
    const pillH = Math.max(isUrdu ? 92 : 84, Math.round(subFontSize * 2.45));
    const pillX = (VIDEO_WIDTH - pillW) / 2;
    const pillY = captionStyle.showFactOverlays ? 1510 : 1516;

    roundRectPath(ctx, pillX, pillY, pillW, pillH, 60);
    ctx.fillStyle = theme.subtitleBg;
    ctx.fill();
    ctx.strokeStyle = theme.subtitleBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.direction = isUrdu ? 'rtl' : 'ltr';
    ctx.fillStyle = captionStyle.color || theme.subtitleText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      activeChunk,
      VIDEO_WIDTH / 2,
      pillY + pillH / 2 + (isUrdu ? 2 : 1),
      pillW - 48
    );
    ctx.restore();
  }

  // 6. Scene counter "01 / 06" at bottom: 215 (y = 1920 - 215 - 24 = 1681), right: 90
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillStyle = theme.counterText;
  ctx.fillText(
    `0${sceneTiming.index + 1} / 0${project.scenes.length}`,
    VIDEO_WIDTH - 90,
    VIDEO_HEIGHT - 215
  );

  ctx.restore(); // end SceneShell transform & alpha
}

export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  project: RepoVideoProject,
  timeline: TimelinePlan,
  globalFrame: number,
  channelName: string,
  media: LoadedMedia,
  themeId: VideoThemeId = 'studio',
  defaultTransition: VideoTransitionId = 'fade',
  captionStyle: CaptionStyleSettings = DEFAULT_CAPTION_STYLE
): void {
  const theme = VIDEO_THEMES[themeId] ?? VIDEO_THEMES.studio;
  const safeFrame = clamp(globalFrame, 0, Math.max(0, timeline.totalFrames - 1));

  // Find active scene
  let sceneTiming = timeline.scenes[0];
  for (const s of timeline.scenes) {
    if (safeFrame >= s.startFrame && safeFrame < s.startFrame + s.durationFrames) {
      sceneTiming = s;
      break;
    }
    if (safeFrame >= s.startFrame) {
      sceneTiming = s;
    }
  }

  const localFrame = safeFrame - sceneTiming.startFrame;

  // 1. Background + theme radial depth
  ctx.save();
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

  const topGlow = ctx.createRadialGradient(540, 220, 40, 540, 220, 820);
  topGlow.addColorStop(0, theme.topGlowInner);
  topGlow.addColorStop(0.55, theme.topGlowMid);
  topGlow.addColorStop(1, theme.topGlowOuter);
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

  const bottomGlow = ctx.createRadialGradient(540, 1620, 40, 540, 1620, 720);
  bottomGlow.addColorStop(0, theme.bottomGlowInner);
  bottomGlow.addColorStop(1, theme.bottomGlowOuter);
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

  // Subtle architectural grid lines
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 1;
  for (let gx = 88; gx <= VIDEO_WIDTH - 88; gx += 150) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, VIDEO_HEIGHT);
    ctx.stroke();
  }

  // 2. BrandHeader at top: 128 (outside Scene transition)
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  const badgeLabel = `⚡ ${channelName.toUpperCase()}`;
  const badgeTextW = ctx.measureText(badgeLabel).width;
  const badgeW = badgeTextW + 52;
  const badgeH = 58;
  const badgeX = (VIDEO_WIDTH - badgeW) / 2;
  const badgeY = 128;

  roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 999);
  ctx.fillStyle = theme.badgeBg;
  ctx.fill();
  ctx.strokeStyle = theme.badgeBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = theme.badgeText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeLabel, VIDEO_WIDTH / 2, badgeY + badgeH / 2 + 1);

  // 3. Compute scene-to-scene transition transform & alpha (preserves voice-scene sync boundaries)
  const isFirstScene = sceneTiming.index === 0;
  const isLastScene = sceneTiming.index === project.scenes.length - 1;
  const inTransition: VideoTransitionId =
    project.scenes[sceneTiming.index]?.transition ?? defaultTransition;
  const outTransition: VideoTransitionId =
    project.scenes[sceneTiming.index + 1]?.transition ?? defaultTransition;

  const inFrames = Math.max(8, sceneTiming.voiceDelayFrames);
  const tIn = isFirstScene ? 1 : clamp(localFrame / inFrames);
  const outStart = Math.max(0, sceneTiming.durationFrames - TRANSITION_OUT_FRAMES);
  const outEnd = Math.max(outStart + 1, sceneTiming.durationFrames - 1);
  const tOut = isLastScene ? 0 : clamp((localFrame - outStart) / (outEnd - outStart));

  let inAlpha = 1;
  let inTx = 0;
  let inScale = 1;

  if (!isFirstScene && tIn < 1) {
    if (inTransition === 'slide') {
      const e = easeOutCubic(tIn);
      inAlpha = e;
      inTx = (1 - e) * 440;
    } else if (inTransition === 'zoom') {
      const e = easeOutCubic(tIn);
      inAlpha = e;
      inScale = 0.84 + e * 0.16;
    } else if (inTransition === 'dissolve') {
      const e = easeInOutCubic(tIn);
      const prevTiming = timeline.scenes[sceneTiming.index - 1];
      if (prevTiming) {
        drawSceneLayer(
          ctx,
          project,
          prevTiming,
          prevTiming.durationFrames - 1,
          theme,
          media,
          clamp(1 - e),
          0,
          1 + e * 0.03,
          captionStyle
        );
      }
      inAlpha = e;
      inScale = 0.97 + e * 0.03;
    } else {
      // 'fade'
      inAlpha = easeOutCubic(tIn);
    }
  }

  let outAlpha = 1;
  let outTx = 0;
  let outScale = 1;

  if (!isLastScene && tOut > 0) {
    if (outTransition === 'slide') {
      const e = easeInCubic(tOut);
      outAlpha = 1 - e * 0.9;
      outTx = -e * 440;
    } else if (outTransition === 'zoom') {
      const e = easeInCubic(tOut);
      outAlpha = 1 - e;
      outScale = 1 + e * 0.14;
    } else if (outTransition === 'dissolve') {
      // Keep scene at full opacity until next scene cross-dissolves over it
      outAlpha = 1;
    } else {
      // 'fade'
      outAlpha = 1 - easeInCubic(tOut);
    }
  }

  const sceneAlpha = clamp(Math.min(inAlpha, outAlpha));
  const sceneTx = inTx + outTx;
  const sceneScale = inScale * outScale;

  drawSceneLayer(
    ctx,
    project,
    sceneTiming,
    localFrame,
    theme,
    media,
    sceneAlpha,
    sceneTx,
    sceneScale,
    captionStyle
  );

  // 7. Global Progress Bar at bottom: 190 (y = 1730)
  const progY = VIDEO_HEIGHT - 190;
  const progX = 88;
  const progW = VIDEO_WIDTH - 176;
  roundRectPath(ctx, progX, progY, progW, 8, 999);
  ctx.fillStyle = theme.progressTrack;
  ctx.fill();

  const ratio = clamp(safeFrame / Math.max(1, timeline.totalFrames - 1));
  roundRectPath(ctx, progX, progY, Math.max(8, progW * ratio), 8, 999);
  ctx.fillStyle = theme.progressFill;
  ctx.fill();

  ctx.restore();
}
