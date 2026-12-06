import {
  CaptionStyleSettings,
  RepoFact,
  RepoVideoProject,
  SceneScript,
} from './video-types';

export const DEFAULT_CAPTION_STYLE: CaptionStyleSettings = {
  fontSize: 35,
  color: '#F8FAFC',
  fontWeight: 700,
  showFactOverlays: true,
};

export interface FactOverlayEntry {
  kicker: string;
  text: string;
  source: string;
}

/**
 * Splits a single string into balanced `|`-separated overlay chunks without breaking words.
 */
export function splitTextToBalancedChunks(text: string, maxChunkChars = 42): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxChunkChars) return cleaned;

  const words = cleaned.split(' ');
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChunkChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks.join(' | ');
}

function formatOverlayLine(fact: RepoFact, maxChars = 62): string {
  const raw = `${fact.fact}: ${fact.detail}`.replace(/\s+/g, ' ').trim();
  if (raw.length <= maxChars) return raw;
  const trimmedDetail = fact.detail.replace(/\s+/g, ' ').trim();
  if (trimmedDetail.length <= maxChars) return trimmedDetail;
  return `${trimmedDetail.slice(0, maxChars - 1).trimEnd()}…`;
}

function matchFactForScene(facts: RepoFact[], sceneIndex: number): RepoFact | null {
  if (!facts || facts.length === 0) return null;

  const keywordSets: string[][] = [
    ['repository', 'repo', 'owner', 'stars', 'purpose', 'hook'],
    ['problem', 'pain', 'manual', 'workflow', 'speed', 'latency'],
    ['stack', 'language', 'framework', 'license', 'stars', 'architecture'],
    ['install', 'setup', 'command', 'docker', 'embed', 'port', 'api'],
    ['feature', 'capability', 'support', 'export', 'sync', 'preview'],
    ['license', 'demo', 'homepage', 'source', 'github', 'open'],
  ];

  const targets = keywordSets[sceneIndex] ?? [];
  const matched = facts.find((f) => {
    const hay = `${f.fact} ${f.detail} ${f.source}`.toLowerCase();
    return targets.some((kw) => hay.includes(kw));
  });

  return matched ?? facts[sceneIndex % facts.length];
}

/**
 * Automatically formats grounded repository facts into concise on-screen overlay callouts
 * tailored to each scene in the video timeline.
 */
export function formatFactOverlayForScene(
  project: RepoVideoProject,
  sceneIndex: number
): FactOverlayEntry | null {
  const fact = matchFactForScene(project.facts, sceneIndex);
  if (!fact) return null;

  return {
    kicker: `FACT · ${fact.fact.toUpperCase()}`,
    text: formatOverlayLine(fact, 58),
    source: fact.source,
  };
}

/**
 * Auto-captioning engine: converts grounded repository facts into formatted,
 * `|`-delimited on-screen caption chunks across all 6 scenes while keeping chunk length readable.
 */
export function formatFactsIntoSceneCaptions(
  project: RepoVideoProject
): SceneScript[] {
  const facts = project.facts;
  if (!facts || facts.length === 0) {
    return project.scenes;
  }

  return project.scenes.map((scene, idx) => {
    const primary = matchFactForScene(facts, idx) ?? facts[idx % facts.length];
    const secondary = facts[(idx + 1) % facts.length];

    const parts: string[] = [];
    if (primary) {
      parts.push(splitTextToBalancedChunks(`${primary.fact}: ${primary.detail}`, 42));
    }
    if (secondary && secondary !== primary) {
      parts.push(splitTextToBalancedChunks(`${secondary.fact}: ${secondary.detail}`, 42));
    }

    const formattedCaption = parts.filter(Boolean).join(' | ');
    return {
      ...scene,
      caption: formattedCaption || scene.caption,
      captionTimings: undefined,
    };
  });
}
