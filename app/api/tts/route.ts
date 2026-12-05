import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { ttsAi } from '@/lib/gemini';
import { ensureTopicDir, getTopicDir, sanitizeFileId } from '@/lib/out-storage';
import { alignSingleWavCaptions } from '@/lib/audio-align';
import { CaptionTiming } from '@/lib/video-types';

const execFileAsync = promisify(execFile);

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

function splitChunks(caption: string, fallback: string): string[] {
  const src = (caption || fallback).trim();
  const chunks = src.split('|').map((c) => c.trim()).filter(Boolean);
  return chunks.length > 0 ? chunks : [src];
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota');
}

function clampPitchSemitones(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-6, Math.min(6, Math.round(n * 2) / 2));
}

async function applyPitchShift(
  rawWavPath: string,
  outWavPath: string,
  pitchSemitones: number
): Promise<void> {
  if (Math.abs(pitchSemitones) < 0.05) {
    await fs.copyFile(rawWavPath, outWavPath);
    return;
  }
  const factor = Math.pow(2, pitchSemitones / 12).toFixed(5);
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      rawWavPath,
      '-af',
      `rubberband=pitch=${factor}:formant=preserved:pitchq=quality`,
      '-c:a',
      'pcm_s16le',
      outWavPath,
    ],
    { timeout: 30000 }
  );
}

async function readPitchMeta(audioDir: string): Promise<number> {
  try {
    const raw = await fs.readFile(path.join(audioDir, 'pitch.json'), 'utf8');
    const parsed = JSON.parse(raw) as { pitchSemitones?: number };
    return typeof parsed.pitchSemitones === 'number' ? clampPitchSemitones(parsed.pitchSemitones) : 0;
  } catch {
    return 0;
  }
}

async function writePitchMeta(audioDir: string, pitchSemitones: number): Promise<void> {
  await fs.writeFile(
    path.join(audioDir, 'pitch.json'),
    JSON.stringify({ pitchSemitones }, null, 2),
    'utf8'
  );
}

async function generateWithModel(
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
  text: string,
  style: string,
  voiceName: string
): Promise<string> {
  const response = await ttsAi.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: { style },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error(`${model} returned an empty audio payload.`);
  }
  return base64Audio;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const caption = typeof body?.caption === 'string' ? body.caption.trim() : '';
    const requestedVoice = typeof body?.voiceName === 'string' ? body.voiceName : 'Kore';
    const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const topicName = typeof body?.topicName === 'string' ? body.topicName.trim() : '';
    const sceneId = typeof body?.sceneId === 'string' ? body.sceneId.trim() : '';
    const force = Boolean(body?.force);
    const pitchOnly = Boolean(body?.pitchOnly);
    const pitchSemitones = clampPitchSemitones(body?.pitchSemitones);
    const style =
      typeof body?.style === 'string' && body.style.trim()
        ? body.style.trim()
        : 'Clear, energetic, articulate Pakistani Urdu software developer narrator speaking natural conversational Urdu with crisp pronunciation of English technical terms';

    // Fast time-preserving re-pitching of cached raw WAV without re-calling Gemini TTS API
    if (pitchOnly) {
      if (!topicName || !sceneId) {
        return NextResponse.json(
          { error: 'topicName and sceneId are required for pitch adjustment.' },
          { status: 400 }
        );
      }
      const topicDir = await ensureTopicDir(topicName);
      const safeId = sanitizeFileId(sceneId);
      const audioDir = path.join(topicDir, 'audio');
      await fs.mkdir(audioDir, { recursive: true });
      const rawPath = path.join(audioDir, `${safeId}_raw.wav`);
      const outPath = path.join(audioDir, `${safeId}.wav`);

      const rawStat = await fs.stat(rawPath).catch(() => null);
      if (!rawStat) {
        const outStat = await fs.stat(outPath).catch(() => null);
        if (!outStat) {
          return NextResponse.json(
            { error: `No cached WAV found for scene ${safeId}.` },
            { status: 404 }
          );
        }
        await fs.copyFile(outPath, rawPath);
      }

      await applyPitchShift(rawPath, outPath, pitchSemitones);
      await writePitchMeta(audioDir, pitchSemitones);
      const shiftedBuf = await fs.readFile(outPath);

      return NextResponse.json({
        audioBase64: shiftedBuf.toString('base64'),
        mimeType: 'audio/wav',
        voiceName,
        pitchSemitones,
        pitchApplied: true,
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured in environment secrets.' },
        { status: 500 }
      );
    }

    if (!text || text.length > 2000) {
      return NextResponse.json(
        { error: 'Invalid narration text. Must be 1 to 2000 characters.' },
        { status: 400 }
      );
    }

    const captionChunks = splitChunks(caption, text);

    // Serve disk-cached WAV if it was generated per-scene (no legacy master_full.wav batch file)
    if (!force && topicName && sceneId) {
      try {
        const safeId = sanitizeFileId(sceneId);
        const audioDir = path.join(getTopicDir(topicName), 'audio');
        const legacyMaster = await fs.stat(path.join(audioDir, 'master_full.wav')).catch(() => null);
        if (!legacyMaster) {
          const cachedPath = path.join(audioDir, `${safeId}.wav`);
          const rawPath = path.join(audioDir, `${safeId}_raw.wav`);
          const cachedStat = await fs.stat(cachedPath).catch(() => null);
          if (cachedStat && cachedStat.size > 44) {
            // Ensure _raw.wav exists for future non-destructive pitch edits
            const rawExists = await fs.stat(rawPath).catch(() => null);
            if (!rawExists) {
              await fs.copyFile(cachedPath, rawPath);
            }
            const cachedPitch = await readPitchMeta(audioDir);
            if (Math.abs(cachedPitch - pitchSemitones) >= 0.05) {
              await applyPitchShift(rawPath, cachedPath, pitchSemitones);
              await writePitchMeta(audioDir, pitchSemitones);
            }

            const cachedBuf = await fs.readFile(cachedPath);
            let captionTimings: CaptionTiming[] | undefined;
            try {
              const raw = await fs.readFile(path.join(audioDir, 'timings.json'), 'utf8');
              const parsed = JSON.parse(raw) as Record<string, CaptionTiming[]>;
              if (Array.isArray(parsed[safeId]) && parsed[safeId].length === captionChunks.length) {
                captionTimings = parsed[safeId];
              }
            } catch {
              // ignore missing timings
            }
            if (!captionTimings) {
              captionTimings = await alignSingleWavCaptions(cachedBuf, cachedPath, text, captionChunks);
            }
            return NextResponse.json({
              audioBase64: cachedBuf.toString('base64'),
              mimeType: 'audio/wav',
              voiceName,
              pitchSemitones,
              captionTimings,
              cached: true,
            });
          }
        }
      } catch {
        // Cache miss — proceed to Gemini TTS
      }
    }

    let base64Audio = '';
    let modelUsed: string = 'gemini-3.8-flash-lite-tts';

    try {
      base64Audio = await generateWithModel('gemini-3.8-flash-lite-tts', text, style, voiceName);
    } catch (primaryErr) {
      if (!isQuotaError(primaryErr)) {
        throw primaryErr;
      }
      // Try secondary TTS model quota before surfacing 429
      try {
        modelUsed = 'gemini-3.8-flash-tts';
        base64Audio = await generateWithModel('gemini-3.8-flash-tts', text, style, voiceName);
      } catch (fallbackErr) {
        if (isQuotaError(fallbackErr)) {
          return NextResponse.json(
            {
              code: 'QUOTA_EXCEEDED',
              error:
                'Gemini TTS Free Tier daily quota reached. Select a billing-enabled API key in Settings > Secrets to increase your quota, or preview the video with SFX.',
            },
            { status: 429 }
          );
        }
        throw fallbackErr;
      }
    }

    const rawWavBuf = Buffer.from(base64Audio, 'base64');
    let finalWavBuf: Buffer = rawWavBuf;
    let captionTimings: CaptionTiming[] | undefined;

    if (topicName && sceneId) {
      const topicDir = await ensureTopicDir(topicName);
      const safeSceneId = sanitizeFileId(sceneId);
      const audioDir = path.join(topicDir, 'audio');
      await fs.mkdir(audioDir, { recursive: true });
      const legacyMaster = await fs.stat(path.join(audioDir, 'master_full.wav')).catch(() => null);
      if (legacyMaster) {
        const oldFiles = await fs.readdir(audioDir).catch(() => []);
        await Promise.all(
          oldFiles
            .filter((f) => f.endsWith('.wav') || f === 'timings.json' || f === 'pitch.json')
            .map((f) => fs.rm(path.join(audioDir, f), { force: true }).catch(() => undefined))
        );
      }
      const rawPath = path.join(audioDir, `${safeSceneId}_raw.wav`);
      const wavPath = path.join(audioDir, `${safeSceneId}.wav`);
      await fs.writeFile(rawPath, rawWavBuf);
      await applyPitchShift(rawPath, wavPath, pitchSemitones);
      await writePitchMeta(audioDir, pitchSemitones);
      finalWavBuf = await fs.readFile(wavPath);

      captionTimings = await alignSingleWavCaptions(finalWavBuf, wavPath, text, captionChunks);
      const timingsPath = path.join(audioDir, 'timings.json');
      let existing: Record<string, CaptionTiming[]> = {};
      try {
        existing = JSON.parse(await fs.readFile(timingsPath, 'utf8'));
      } catch {
        existing = {};
      }
      existing[safeSceneId] = captionTimings;
      await fs.writeFile(timingsPath, JSON.stringify(existing, null, 2), 'utf8');
    } else if (Math.abs(pitchSemitones) >= 0.05) {
      const tmpRaw = path.join(os.tmpdir(), `tts_raw_${Date.now()}.wav`);
      const tmpOut = path.join(os.tmpdir(), `tts_out_${Date.now()}.wav`);
      try {
        await fs.writeFile(tmpRaw, rawWavBuf);
        await applyPitchShift(tmpRaw, tmpOut, pitchSemitones);
        finalWavBuf = await fs.readFile(tmpOut);
      } finally {
        await fs.rm(tmpRaw, { force: true }).catch(() => undefined);
        await fs.rm(tmpOut, { force: true }).catch(() => undefined);
      }
    }

    return NextResponse.json({
      audioBase64: finalWavBuf.toString('base64'),
      mimeType: 'audio/wav',
      voiceName,
      pitchSemitones,
      modelUsed,
      captionTimings,
      cached: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS generation failed';
    console.warn('[api/tts] error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
