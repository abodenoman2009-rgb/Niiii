import type { MediaAsset } from '../types/studio';
import { studioAudioEngine } from '../audio/audioEngine';
import { computeWaveformPeaks, encodePcmWav } from '../audio/dspMath';

const SUPPORTED_EXTENSIONS = ['mp3', 'wav', 'm4a', 'aac', 'mp4', 'mov', 'webm'];

export function isSupportedMediaFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (SUPPORTED_EXTENSIONS.includes(ext)) return true;
  return file.type.startsWith('audio/') || file.type.startsWith('video/');
}

export function isVideoFile(file: File | Blob, filename?: string): boolean {
  if (file.type.startsWith('video/')) return true;
  const ext = filename?.split('.').pop()?.toLowerCase() ?? '';
  return ['mp4', 'mov', 'webm'].includes(ext);
}

export function getLargeFileWarning(fileSize: number): 'ok' | 'mobile-caution' | 'too-large' {
  const mb = fileSize / (1024 * 1024);
  if (mb > 750) return 'too-large';
  if (mb > 120) return 'mobile-caution';
  return 'ok';
}

function computePeaksWithWorker(samples: Float32Array, targetBins = 160): Promise<number[]> {
  return new Promise((resolve) => {
    try {
      const worker = new Worker(new URL('../workers/waveformWorker.ts', import.meta.url), {
        type: 'module',
      });
      const id = Math.random().toString(36).slice(2);
      const copy = new Float32Array(samples);
      const timeout = setTimeout(() => {
        worker.terminate();
        resolve(computeWaveformPeaks(samples, targetBins));
      }, 4000);

      worker.onmessage = (e: MessageEvent<{ id: string; peaks: number[] }>) => {
        if (e.data.id === id) {
          clearTimeout(timeout);
          worker.terminate();
          resolve(e.data.peaks);
        }
      };
      worker.onerror = () => {
        clearTimeout(timeout);
        worker.terminate();
        resolve(computeWaveformPeaks(samples, targetBins));
      };
      worker.postMessage({ id, samples: copy, targetBins }, [copy.buffer]);
    } catch {
      resolve(computeWaveformPeaks(samples, targetBins));
    }
  });
}

function readVideoMetadata(objectUrl: string): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      resolve({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
      });
      video.src = '';
    };
    video.onerror = () => {
      reject(new Error('تعذر قراءة بيانات الفيديو من المتصفح'));
    };
    video.src = objectUrl;
  });
}

export async function importMediaBlob(
  blob: Blob,
  name: string,
  forcedKind?: 'audio' | 'video'
): Promise<MediaAsset> {
  const id = `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const kind: 'audio' | 'video' = forcedKind ?? (isVideoFile(blob, name) ? 'video' : 'audio');
  const objectUrl = URL.createObjectURL(blob);

  let duration = 0;
  let sampleRate = 44100;
  let channels = 2;
  let width: number | undefined;
  let height: number | undefined;
  let waveformPeaks: number[] = [];

  if (kind === 'video') {
    try {
      const meta = await readVideoMetadata(objectUrl);
      duration = meta.duration;
      width = meta.width;
      height = meta.height;
    } catch {
      // will estimate from audio track if available
    }
  }

  try {
    const audioBuf = await studioAudioEngine.decodeBlob(id, blob);
    duration = Math.max(duration, audioBuf.duration);
    sampleRate = audioBuf.sampleRate;
    channels = audioBuf.numberOfChannels;
    waveformPeaks = await computePeaksWithWorker(audioBuf.getChannelData(0), 160);
  } catch {
    // Video might be silent or use an uncommon codec (e.g. MOV HEVC)
    if (duration <= 0) {
      throw new Error('صيغة الملف غير مدعومة لفك الترميز في هذا المتصفح.');
    }
    waveformPeaks = new Array(120).fill(0.08);
  }

  return {
    id,
    name,
    kind,
    mimeType: blob.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'),
    size: blob.size,
    duration,
    sampleRate,
    channels,
    width,
    height,
    blob,
    objectUrl,
    waveformPeaks,
  };
}

/**
 * Extracts a standalone WAV audio asset from a video asset locally in the browser.
 * Uses native AudioContext decode first, and falls back to lazy-loaded FFmpeg.wasm if needed.
 */
export async function extractAudioFromVideoAsset(videoAsset: MediaAsset): Promise<MediaAsset> {
  try {
    const buf = await studioAudioEngine.decodeBlob(videoAsset.id, videoAsset.blob);
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
    const wavBytes = encodePcmWav([ch0, ch1], buf.sampleRate);
    const wavBlob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
    const baseName = videoAsset.name.replace(/\.[^.]+$/, '');
    const audioAsset = await importMediaBlob(wavBlob, `${baseName}_audio.wav`, 'audio');
    return {
      ...audioAsset,
      extractedFromAssetId: videoAsset.id,
    };
  } catch {
    // Fallback to FFmpeg.wasm demuxing for codecs like MOV/AAC not decoded directly
    const { extractWavViaFfmpeg } = await import('./ffmpegExporter');
    const wavBlob = await extractWavViaFfmpeg(videoAsset.blob, videoAsset.name);
    const baseName = videoAsset.name.replace(/\.[^.]+$/, '');
    const audioAsset = await importMediaBlob(wavBlob, `${baseName}_audio.wav`, 'audio');
    return {
      ...audioAsset,
      extractedFromAssetId: videoAsset.id,
    };
  }
}
