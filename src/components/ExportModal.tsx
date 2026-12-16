import { CheckCircle2, Download, Film, Music, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { exportProjectLocally, type ExportResult } from '../services/ffmpegExporter';
import type {
  DspParams,
  ExportFormat,
  ExportOptions,
  Language,
  MediaAsset,
  TimelineClip,
  TimelineTrack,
  VideoResolution,
} from '../types/studio';

interface ExportModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  dspParams: DspParams;
  bypassDsp: boolean;
  initialResolution?: VideoResolution;
}

export function ExportModal({
  lang,
  isOpen,
  onClose,
  projectName,
  tracks,
  clips,
  assets,
  dspParams,
  bypassDsp,
  initialResolution = '720p',
}: ExportModalProps) {
  const [options, setOptions] = useState<ExportOptions>({
    format: 'wav',
    audioBitrateKbps: 192,
    resolution: initialResolution,
    fps: 30,
    audioOnly: true,
  });
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  useEffect(() => {
    setOptions((prev) => ({
      ...prev,
      resolution: initialResolution,
    }));
  }, [initialResolution]);

  useEffect(() => {
    return () => {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
    };
  }, [downloadUrl]);

  if (!isOpen) return null;

  const isVideoFormat = options.format === 'mp4' || options.format === 'webm';

  const handleSelectFormat = (fmt: ExportFormat) => {
    setOptions((prev) => ({
      ...prev,
      format: fmt,
      audioOnly: fmt !== 'mp4' && fmt !== 'webm',
    }));
    setResult(null);
    setError(null);
  };

  const handleStartExport = async () => {
    if (clips.length === 0) {
      setError(
        lang === 'ar'
          ? 'لا توجد مقاطع في الخط الزمني لتصديرها.'
          : 'There are no clips on the timeline to export.'
      );
      return;
    }
    setIsExporting(true);
    setError(null);
    setResult(null);
    setProgress(5);
    setStage(lang === 'ar' ? 'تجهيز المسارات...' : 'Preparing timeline mix...');

    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    try {
      const res = await exportProjectLocally({
        projectName,
        options,
        tracks,
        clips,
        assets,
        dspParams,
        bypassDsp,
        onProgress: (pct, lbl) => {
          setProgress(pct);
          setStage(lbl);
        },
      });
      const url = URL.createObjectURL(res.blob);
      setDownloadUrl(url);
      setResult(res);

      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'تصدير المشروع محلياً' : 'Local Export'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#18191D] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="text-base font-semibold">
            {lang === 'ar' ? 'تصدير محلي (Web Audio + FFmpeg.wasm)' : 'Local Export (Web Audio + FFmpeg.wasm)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg p-2 text-slate-400 hover:bg-[#282A30] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Format Picker */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300">
              {lang === 'ar' ? 'صيغة التصدير' : 'Output Format'}
            </span>
            <div className="grid grid-cols-5 gap-2">
              {(['wav', 'mp3', 'aac', 'mp4', 'webm'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handleSelectFormat(fmt)}
                  className={`rounded-lg border py-2 text-xs font-semibold uppercase transition-colors ${
                    options.format === fmt
                      ? 'border-[#1AE1EE] bg-[#1AE1EE] text-[#05080D]'
                      : 'border-white/10 bg-[#282A30] text-slate-200 hover:bg-[#32353E]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              {options.format === 'wav'
                ? lang === 'ar'
                  ? 'صوت WAV نقي غير مضغوط — يعمل 100% دون اتصال بالإنترنت.'
                  : 'Uncompressed PCM WAV — works 100% offline with zero external WASM fetch.'
                : lang === 'ar'
                  ? 'يتم تحميل FFmpeg.wasm عند الحاجة فقط وتشفير الملف محلياً داخل متصفحك.'
                  : 'Lazy-loads FFmpeg.wasm on demand and encodes locally in your browser.'}
            </p>
          </div>

          {/* Bitrate */}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300">
                {lang === 'ar' ? 'جودة الصوت (Bitrate)' : 'Audio Bitrate'}
              </span>
              <select
                dir="ltr"
                value={options.audioBitrateKbps}
                onChange={(e) =>
                  setOptions((p) => ({
                    ...p,
                    audioBitrateKbps: Number(e.target.value) as ExportOptions['audioBitrateKbps'],
                  }))
                }
                className="w-full rounded-lg border border-[#263042] bg-[#0B0E14] px-3 py-2 text-xs text-slate-100"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps (Studio)</option>
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                {lang === 'ar' ? 'نوع التصدير' : 'Mode'}
              </span>
              <div className="flex items-center gap-2 rounded-lg border border-[#263042] bg-[#0B0E14] px-3 py-2 text-xs text-slate-200">
                {isVideoFormat ? (
                  <>
                    <Film className="w-4 h-4 text-amber-400" />
                    <span>{lang === 'ar' ? 'فيديو + صوت معدل' : 'Video + Processed Audio'}</span>
                  </>
                ) : (
                  <>
                    <Music className="w-4 h-4 text-sky-400" />
                    <span>{lang === 'ar' ? 'تصـدير الصوت فقط' : 'Audio Only Mix'}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Video Options */}
          {isVideoFormat && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-slate-300">
                  {lang === 'ar' ? 'دقة الفيديو' : 'Video Resolution'}
                </span>
                <select
                  value={options.resolution}
                  onChange={(e) =>
                    setOptions((p) => ({ ...p, resolution: e.target.value as VideoResolution }))
                  }
                  className="w-full rounded-lg border border-[#263042] bg-[#0B0E14] px-3 py-2 text-xs text-slate-100"
                >
                  <option value="720p">720p (HD)</option>
                  <option value="1080p">1080p (Full HD)</option>
                  <option value="2k">2K (1440p)</option>
                  <option value="4k">4K (2160p - High RAM)</option>
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-slate-300">
                  {lang === 'ar' ? 'معدل الإطارات' : 'Frame Rate'}
                </span>
                <select
                  value={options.fps}
                  onChange={(e) =>
                    setOptions((p) => ({ ...p, fps: Number(e.target.value) as ExportOptions['fps'] }))
                  }
                  className="w-full rounded-lg border border-[#263042] bg-[#0B0E14] px-3 py-2 text-xs text-slate-100"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </label>
            </div>
          )}

          {(options.resolution === '2k' || options.resolution === '4k') && isVideoFormat && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
              {lang === 'ar'
                ? 'ملاحظة: تصدير 2K و4K داخل المتصفح يعتمد على ذاكرة RAM المتاحة في الجهاز.'
                : 'Note: 2K/4K browser transcoding depends on available device RAM.'}
            </p>
          )}

          {isExporting && (
            <div className="space-y-2 rounded-lg border border-[#263042] bg-[#0B0E14] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">{stage}</span>
                <span className="tabular-nums text-sky-400">{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${progress}%` }}
                  className="h-full bg-sky-500 transition-all duration-200"
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {result && downloadUrl && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-200 truncate">{result.filename}</div>
                  <div className="text-[11px] text-emerald-300/80 tabular-nums">
                    {(result.byteSize / 1024).toFixed(1)} KB · Verified
                  </div>
                </div>
              </div>
              <a
                href={downloadUrl}
                download={result.filename}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تنزيل' : 'Download'}</span>
              </a>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#111216] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-[#282A30] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#32353E]"
          >
            {lang === 'ar' ? 'إغلاق' : 'Close'}
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleStartExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1AE1EE] px-4 py-2 text-xs font-bold text-[#05080D] hover:bg-[#3CEBF6] disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? (lang === 'ar' ? 'جاري التصدير...' : 'Exporting...') : (lang === 'ar' ? 'بدء التصدير' : 'Start Export')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
