import type { DspParams, ExportOptions, MediaAsset, TimelineClip, TimelineTrack } from '../types/studio';
import { studioAudioEngine } from '../audio/audioEngine';
import { encodePcmWav } from '../audio/dspMath';

type FFmpegInstance = import('@ffmpeg/ffmpeg').FFmpeg;

let ffmpegInstance: FFmpegInstance | null = null;
let ffmpegLoadingPromise: Promise<FFmpegInstance> | null = null;

async function getLoadedFfmpeg(onLog?: (msg: string) => void): Promise<FFmpegInstance> {
  if (ffmpegInstance && ffmpegInstance.loaded) return ffmpegInstance;
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise;

  ffmpegLoadingPromise = (async () => {
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
      import('@ffmpeg/ffmpeg'),
      import('@ffmpeg/util'),
    ]);
    const ffmpeg = new FFmpeg();
    if (onLog) {
      ffmpeg.on('log', ({ message }) => onLog(message));
    }

    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    try {
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
    } catch {
      const fallbackBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';
      await ffmpeg.load({
        coreURL: await toBlobURL(`${fallbackBase}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${fallbackBase}/ffmpeg-core.wasm`, 'application/wasm'),
      });
    }

    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

export async function extractWavViaFfmpeg(videoBlob: Blob, filename: string): Promise<Blob> {
  const { fetchFile } = await import('@ffmpeg/util');
  const ffmpeg = await getLoadedFfmpeg();
  const ext = filename.split('.').pop()?.toLowerCase() || 'mp4';
  const inputName = `extract_in.${ext}`;
  const outputName = 'extract_out.wav';

  await ffmpeg.writeFile(inputName, await fetchFile(videoBlob));
  const exitCode = await ffmpeg.exec(['-i', inputName, '-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', outputName]);
  if (exitCode !== 0) {
    throw new Error('فشل استخراج الصوت عبر FFmpeg.');
  }
  const data = await ffmpeg.readFile(outputName);
  const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
  await ffmpeg.deleteFile(inputName).catch(() => {});
  await ffmpeg.deleteFile(outputName).catch(() => {});
  if (bytes.byteLength <= 44) {
    throw new Error('لم يتم العثور على مسار صوتي صالح داخل الفيديو.');
  }
  return new Blob([bytes.slice().buffer], { type: 'audio/wav' });
}

function getResolutionSize(res: ExportOptions['resolution']): string {
  switch (res) {
    case '720p':
      return '1280:720';
    case '1080p':
      return '1920:1080';
    case '2k':
      return '2560:1440';
    case '4k':
      return '3840:2160';
  }
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  byteSize: number;
  verified: boolean;
  engineUsed: 'native-wav' | 'ffmpeg-wasm';
  warning?: string;
}

export async function exportProjectLocally(params: {
  projectName: string;
  options: ExportOptions;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  dspParams: DspParams;
  bypassDsp: boolean;
  onProgress: (percent: number, stageLabel: string) => void;
}): Promise<ExportResult> {
  const { projectName, options, tracks, clips, assets, dspParams, bypassDsp, onProgress } = params;

  onProgress(12, 'جاري معالجة الصوت وتطبيق الفلاتر (DSP)...');
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const bufferMap = new Map<string, AudioBuffer>();

  for (const clip of clips) {
    const asset = assetMap.get(clip.assetId);
    if (!asset) continue;
    if (!bufferMap.has(asset.id)) {
      try {
        const buf = await studioAudioEngine.decodeBlob(asset.id, asset.blob);
        bufferMap.set(asset.id, buf);
      } catch {
        // silent video clip
      }
    }
  }

  const mixedAudioBuffer = await studioAudioEngine.renderOfflineMix(
    tracks,
    clips,
    (id) => bufferMap.get(id),
    dspParams,
    bypassDsp,
    {
      sampleRate: options.sampleRate,
      masterVolume: options.masterVolume,
      preventClipping: options.preventClipping,
    }
  );

  const ch0 = mixedAudioBuffer.getChannelData(0);
  const ch1 = mixedAudioBuffer.numberOfChannels > 1 ? mixedAudioBuffer.getChannelData(1) : ch0;
  const wavBytes = encodePcmWav([ch0, ch1], mixedAudioBuffer.sampleRate);

  const safeTitle = (projectName || 'audio-studio-pro').replace(/[^\w\u0600-\u06FF-]+/g, '_');

  // 1. Direct verified PCM WAV export (works 100% offline with zero external WASM fetch)
  if (options.format === 'wav') {
    onProgress(100, 'تم التحقق من سلامة ملف WAV بنجاح');
    const wavBlob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
    if (wavBlob.size <= 44) {
      throw new Error('ملف WAV الناتج فارغ. تأكد من وجود مقاطع صوتية غير مكتومة.');
    }
    return {
      blob: wavBlob,
      filename: `${safeTitle}.wav`,
      byteSize: wavBlob.size,
      verified: true,
      engineUsed: 'native-wav',
    };
  }

  // 2. FFmpeg.wasm local transcoding for MP3, AAC, MP4, WEBM
  onProgress(30, 'جاري تحميل محرك FFmpeg.wasm عند الحاجة...');
  const ffmpeg = await getLoadedFfmpeg();
  const { fetchFile } = await import('@ffmpeg/util');

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.min(96, Math.max(35, Math.round(35 + progress * 60)));
    onProgress(pct, 'جاري الترميز المحلي عبر FFmpeg.wasm...');
  };
  ffmpeg.on('progress', progressHandler);

  try {
    await ffmpeg.writeFile('mix.wav', wavBytes);

    if (options.audioOnly || options.format === 'mp3' || options.format === 'aac') {
      const ext = options.format === 'aac' ? 'm4a' : 'mp3';
      const outFile = `output.${ext}`;
      const args =
        options.format === 'aac'
          ? ['-i', 'mix.wav', '-ar', String(options.sampleRate), '-c:a', 'aac', '-b:a', `${options.audioBitrateKbps}k`, outFile]
          : ['-i', 'mix.wav', '-ar', String(options.sampleRate), '-c:a', 'libmp3lame', '-b:a', `${options.audioBitrateKbps}k`, outFile];

      const code = await ffmpeg.exec(args);
      if (code !== 0) throw new Error(`فشل ترميز الصوت (${options.format.toUpperCase()}) في FFmpeg.`);

      const outData = await ffmpeg.readFile(outFile);
      const outBytes = outData instanceof Uint8Array ? outData : new TextEncoder().encode(String(outData));
      await ffmpeg.deleteFile(outFile).catch(() => {});
      if (outBytes.byteLength < 128) {
        throw new Error('الملف المصدّر غير مكتمل أو فارغ.');
      }

      const mimeType = options.format === 'aac' ? 'audio/mp4' : 'audio/mpeg';
      onProgress(100, 'تم التحقق من نجاح التصدير');
      return {
        blob: new Blob([outBytes.slice().buffer], { type: mimeType }),
        filename: `${safeTitle}.${ext}`,
        byteSize: outBytes.byteLength,
        verified: true,
        engineUsed: 'ffmpeg-wasm',
      };
    }

    // Video export (MP4 or WEBM) with Audio Replacement / High-Quality Video Preservation
    const videoClip = clips.find((c) => {
      const tr = tracks.find((t) => t.id === c.trackId);
      return tr?.type === 'video' && !c.muted;
    });
    const videoAsset = videoClip ? assetMap.get(videoClip.assetId) : assets.find((a) => a.kind === 'video');

    const outExt = options.format === 'webm' ? 'webm' : 'mp4';
    const outFile = `video_out.${outExt}`;
    const scaleStr = getResolutionSize(options.resolution);

    if (videoAsset) {
      const inExt = videoAsset.name.split('.').pop()?.toLowerCase() || 'mp4';
      const inVideo = `source_vid.${inExt}`;
      await ffmpeg.writeFile(inVideo, await fetchFile(videoAsset.blob));

      const canCopyStream =
        options.preserveVideoQuality &&
        ((outExt === 'mp4' && (inExt === 'mp4' || inExt === 'mov' || inExt === 'm4v')) ||
          (outExt === 'webm' && inExt === 'webm'));

      let videoArgs: string[];
      if (canCopyStream) {
        videoArgs =
          outExt === 'webm'
            ? [
                '-i', inVideo,
                '-i', 'mix.wav',
                '-map', '0:v:0',
                '-map', '1:a:0',
                '-c:v', 'copy',
                '-ar', String(options.sampleRate),
                '-c:a', 'libvorbis',
                '-shortest',
                outFile,
              ]
            : [
                '-i', inVideo,
                '-i', 'mix.wav',
                '-map', '0:v:0',
                '-map', '1:a:0',
                '-c:v', 'copy',
                '-ar', String(options.sampleRate),
                '-c:a', 'aac',
                '-b:a', `${options.audioBitrateKbps}k`,
                '-shortest',
                outFile,
              ];
      } else {
        const qualityFlags =
          outExt === 'webm'
            ? ['-c:v', 'libvpx', '-crf', options.preserveVideoQuality ? '18' : '24', '-b:v', options.preserveVideoQuality ? '4000k' : '1800k']
            : ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', options.preserveVideoQuality ? '18' : '22', '-pix_fmt', 'yuv420p'];

        const audioFlags =
          outExt === 'webm'
            ? ['-ar', String(options.sampleRate), '-c:a', 'libvorbis']
            : ['-ar', String(options.sampleRate), '-c:a', 'aac', '-b:a', `${options.audioBitrateKbps}k`];

        const filterFlags = options.preserveVideoQuality
          ? []
          : ['-vf', `scale=${scaleStr}:force_original_aspect_ratio=decrease,pad=${scaleStr}:(ow-iw)/2:(oh-ih)/2`, '-r', String(options.fps)];

        videoArgs = [
          '-i', inVideo,
          '-i', 'mix.wav',
          '-map', '0:v:0',
          '-map', '1:a:0',
          ...filterFlags,
          ...qualityFlags,
          ...audioFlags,
          '-shortest',
          outFile,
        ];
      }

      const code = await ffmpeg.exec(videoArgs);
      await ffmpeg.deleteFile(inVideo).catch(() => {});
      if (code !== 0) {
        throw new Error(`فشل تصدير الفيديو (${outExt.toUpperCase()}). قد تكون الدقة أو الذاكرة أعلى من قدرة المتصفح.`);
      }
    } else {
      const args =
        outExt === 'webm'
          ? [
              '-f', 'lavfi',
              '-i', `color=c=0x0B0E14:s=${scaleStr.replace(':', 'x')}:r=${options.fps}`,
              '-i', 'mix.wav',
              '-c:v', 'libvpx',
              '-ar', String(options.sampleRate),
              '-c:a', 'libvorbis',
              '-shortest',
              outFile,
            ]
          : [
              '-f', 'lavfi',
              '-i', `color=c=0x0B0E14:s=${scaleStr.replace(':', 'x')}:r=${options.fps}`,
              '-i', 'mix.wav',
              '-c:v', 'libx264',
              '-preset', 'ultrafast',
              '-pix_fmt', 'yuv420p',
              '-ar', String(options.sampleRate),
              '-c:a', 'aac',
              '-b:a', `${options.audioBitrateKbps}k`,
              '-shortest',
              outFile,
            ];

      const code = await ffmpeg.exec(args);
      if (code !== 0) {
        throw new Error('فشل إنشاء الفيديو عبر FFmpeg.');
      }
    }

    const outData = await ffmpeg.readFile(outFile);
    const outBytes = outData instanceof Uint8Array ? outData : new TextEncoder().encode(String(outData));
    await ffmpeg.deleteFile(outFile).catch(() => {});

    if (outBytes.byteLength < 256) {
      throw new Error('ملف الفيديو المصدّر غير صالح أو فارغ.');
    }

    onProgress(100, 'تم التحقق من نجاح التصدير');
    return {
      blob: new Blob([outBytes.slice().buffer], { type: outExt === 'webm' ? 'video/webm' : 'video/mp4' }),
      filename: `${safeTitle}.${outExt}`,
      byteSize: outBytes.byteLength,
      verified: true,
      engineUsed: 'ffmpeg-wasm',
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile('mix.wav').catch(() => {});
  }
}
