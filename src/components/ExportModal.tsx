import { CheckCircle2, Download, Film, Music, ShieldCheck, X } from 'lucide-react';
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
    sampleRate: 44100,
    resolution: initialResolution,
    fps: 30,
    audioOnly: true,
    masterVolume: 1,
    preventClipping: true,
    preserveVideoQuality: true,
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
  const hasVideoSource = assets.some((a) => a.kind === 'video');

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-2 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18191D] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-4 sm:px-5 py-3.5 sm:py-4 shrink-0">
          <h2 className="text-sm sm:text-base font-semibold truncate">
            {lang === 'ar' ? 'تصدير محلي احترافي (Web Audio + FFmpeg)' : 'Pro Local Export (Web Audio + FFmpeg)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#282A30] hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Format Picker */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'صيغة التصدير' : 'Output Format'}
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {(['wav', 'mp3', 'aac', 'mp4', 'webm'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handleSelectFormat(fmt)}
                  className={`min-h-[40px] rounded-lg border py-2 text-xs font-semibold uppercase transition-colors ${
                    options.format === fmt
                      ? 'border-cyan-600 dark:border-[#1AE1EE] bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D]'
                      : 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#282A30] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {options.format === 'wav'
                ? lang === 'ar'
                  ? 'صوت WAV نقي غير مضغوط — يعمل 100% دون اتصال بالإنترنت.'
                  : 'Uncompressed PCM WAV — works 100% offline with zero external WASM fetch.'
                : lang === 'ar'
                  ? 'يتم تشفير الصوت أو استبدال صوت الفيديو محلياً بالكامل داخل المتصفح.'
                  : 'Locally encodes audio or replaces video audio stream inside your browser.'}
            </p>
          </div>

          {/* Sample Rate & Bitrate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'معدل العينة (Sample Rate)' : 'Sample Rate'}
              </span>
              <select
                dir="ltr"
                value={options.sampleRate}
                onChange={(e) =>
                  setOptions((p) => ({
                    ...p,
                    sampleRate: Number(e.target.value) as ExportOptions['sampleRate'],
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100"
              >
                <option value={44100}>44,100 Hz (CD Standard)</option>
                <option value={48000}>48,000 Hz (Pro Video)</option>
                <option value={96000}>96,000 Hz (Studio Master)</option>
              </select>
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'جودة الضغط (Bitrate)' : 'Audio Bitrate'}
              </span>
              <select
                dir="ltr"
                disabled={options.format === 'wav'}
                value={options.audioBitrateKbps}
                onChange={(e) =>
                  setOptions((p) => ({
                    ...p,
                    audioBitrateKbps: Number(e.target.value) as ExportOptions['audioBitrateKbps'],
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps (Studio)</option>
              </select>
            </label>
          </div>

          {/* Master Output Volume & Anti-Clipping Limiter */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111216] p-3 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="export-master-vol" className="font-medium text-slate-700 dark:text-slate-200">
                  {lang === 'ar' ? 'مستوى الصوت النهائي عند التصدير' : 'Final Master Output Volume'}
                </label>
                <span dir="ltr" className="tabular-nums font-semibold text-cyan-700 dark:text-[#1AE1EE]">
                  {Math.round(options.masterVolume * 100)}%
                </span>
              </div>
              <input
                id="export-master-vol"
                type="range"
                min={0.2}
                max={2}
                step={0.05}
                value={options.masterVolume}
                onChange={(e) =>
                  setOptions((p) => ({ ...p, masterVolume: Number(e.target.value) }))
                }
                className="studio-slider w-full"
              />
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {lang === 'ar'
                    ? 'حماية من التشبع والتقطيع (Anti-Clipping Limiter)'
                    : 'Anti-Clipping Peak Limiter (-0.3 dBFS)'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={options.preventClipping}
                onChange={(e) =>
                  setOptions((p) => ({ ...p, preventClipping: e.target.checked }))
                }
                className="h-4 w-4 accent-cyan-600 dark:accent-[#1AE1EE]"
              />
            </label>
          </div>

          {/* Export Mode Summary & Video Options */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
            {isVideoFormat ? (
              <>
                <Film className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                <span>
                  {hasVideoSource
                    ? lang === 'ar'
                      ? 'استبدال صوت الفيديو بالصوت المعدّل'
                      : 'Replace Video Audio with Processed DSP Mix'
                    : lang === 'ar'
                      ? 'فيديو + صوت معدل'
                      : 'Video + Processed Audio'}
                </span>
              </>
            ) : (
              <>
                <Music className="w-4 h-4 text-cyan-600 dark:text-sky-400 shrink-0" />
                <span>{lang === 'ar' ? 'تصدير الصوت المعالج فقط' : 'Processed Audio Mix Only'}</span>
              </>
            )}
          </div>

          {isVideoFormat && (
            <div className="space-y-3 pt-1">
              {hasVideoSource && (
                <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111216] p-2.5 cursor-pointer">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {lang === 'ar'
                      ? 'الحفاظ على جودة الفيديو الأصلية (نسخ مباشر للصورة)'
                      : 'Preserve Original Video Quality (Copy Video Stream)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={options.preserveVideoQuality}
                    onChange={(e) =>
                      setOptions((p) => ({ ...p, preserveVideoQuality: e.target.checked }))
                    }
                    className="h-4 w-4 accent-cyan-600 dark:accent-[#1AE1EE]"
                  />
                </label>
              )}

              {(!hasVideoSource || !options.preserveVideoQuality) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'ar' ? 'دقة الفيديو' : 'Video Resolution'}
                    </span>
                    <select
                      value={options.resolution}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, resolution: e.target.value as VideoResolution }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="720p">720p (HD)</option>
                      <option value="1080p">1080p (Full HD)</option>
                      <option value="2k">2K (1440p)</option>
                      <option value="4k">4K (2160p - High RAM)</option>
                    </select>
                  </label>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'ar' ? 'معدل الإطارات' : 'Frame Rate'}
                    </span>
                    <select
                      value={options.fps}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, fps: Number(e.target.value) as ExportOptions['fps'] }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value={24}>24 fps</option>
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}

          {isExporting && (
            <div className="space-y-2 rounded-lg border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0B0E14] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">{stage}</span>
                <span className="tabular-nums font-semibold text-cyan-700 dark:text-sky-400">{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${progress}%` }}
                  className="h-full bg-cyan-600 dark:bg-sky-500 transition-all duration-200"
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-200">
              {error}
            </div>
          )}

          {result && downloadUrl && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 truncate">{result.filename}</div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300/80 tabular-nums">
                    {(result.byteSize / 1024).toFixed(1)} KB · {options.sampleRate} Hz · Verified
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

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111216] px-4 sm:px-5 py-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#282A30] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#32353E]"
          >
            {lang === 'ar' ? 'إغلاق' : 'Close'}
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleStartExport}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] px-4 py-2 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? (lang === 'ar' ? 'جاري التصدير...' : 'Exporting...') : (lang === 'ar' ? 'بدء التصدير' : 'Start Export')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
