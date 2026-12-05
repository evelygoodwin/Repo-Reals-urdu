import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import {
  ensureTopicDir,
  execFileAsync,
  sanitizeFileId,
  sanitizeTopicName,
} from '@/lib/out-storage';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const topicName = sanitizeTopicName(String(formData.get('topicName') ?? ''));
    const uploadId = sanitizeFileId(String(formData.get('uploadId') ?? 'default'));
    const fileType = String(formData.get('fileType') ?? 'video'); // 'video' | 'audio'
    const videoExt = String(formData.get('videoExt') ?? 'webm') === 'ivf' ? 'ivf' : 'webm';
    const finalize = String(formData.get('finalize') ?? '') === '1';
    const chunkIndex = Math.max(0, Number(formData.get('chunkIndex') ?? 0));
    const totalChunks = Math.max(1, Number(formData.get('totalChunks') ?? 1));
    const file = formData.get('video') ?? formData.get('chunk');

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: 'Missing upload payload.' }, { status: 400 });
    }

    const topicDir = await ensureTopicDir(topicName);
    const tmpDir = path.join(topicDir, `.upload_${uploadId}`);
    await fs.mkdir(tmpDir, { recursive: true });

    const prefix = fileType === 'audio' ? 'audio_chunk' : 'video_chunk';
    const chunkBuf = Buffer.from(await file.arrayBuffer());
    const chunkPath = path.join(tmpDir, `${prefix}_${String(chunkIndex).padStart(4, '0')}`);
    await fs.writeFile(chunkPath, chunkBuf);

    if (chunkIndex < totalChunks - 1) {
      return NextResponse.json({ ok: true, fileType, chunkIndex, partial: true });
    }

    const parts: Buffer[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const part = await fs.readFile(path.join(tmpDir, `${prefix}_${String(i).padStart(4, '0')}`));
      parts.push(part);
    }

    if (fileType === 'audio') {
      await fs.writeFile(path.join(tmpDir, 'merged.wav'), Buffer.concat(parts));
    } else {
      await fs.writeFile(path.join(tmpDir, `merged.${videoExt}`), Buffer.concat(parts));
    }

    if (!finalize) {
      return NextResponse.json({ ok: true, fileType, assembled: true });
    }

    const ivfPath = path.join(tmpDir, 'merged.ivf');
    const webmPath = path.join(tmpDir, 'merged.webm');
    const wavPath = path.join(tmpDir, 'merged.wav');

    const hasIvf = await fs.stat(ivfPath).then((s) => s.size > 0).catch(() => false);
    const hasWav = await fs.stat(wavPath).then((s) => s.size > 44).catch(() => false);
    const videoInputPath = hasIvf ? ivfPath : webmPath;

    const mp4Path = path.join(topicDir, 'video.mp4');
    const ffmpegArgs: string[] = ['-y'];
    if (hasIvf) {
      ffmpegArgs.push('-r', '30');
    }
    ffmpegArgs.push('-i', videoInputPath);
    if (hasWav) {
      ffmpegArgs.push('-i', wavPath);
    }
    ffmpegArgs.push(
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '15',
      '-profile:v',
      'high',
      '-level:v',
      '4.2',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      '-movflags',
      '+faststart',
      mp4Path
    );

    await execFileAsync('ffmpeg', ffmpegArgs);

    const stat = await fs.stat(mp4Path);
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);

    return NextResponse.json({
      ok: true,
      relativePath: `out/repo-research/${topicName}/video.mp4`,
      downloadUrl: `/api/out/file?topic=${encodeURIComponent(topicName)}&name=video.mp4`,
      sizeBytes: stat.size,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to transcode video.mp4';
    console.error('[api/out/save-video] error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
