import { RotateCcw } from 'lucide-react';
import { t } from '../i18n/translations';
import type { DspParams, EqBands, Language } from '../types/studio';

interface LiveControlsPanelProps {
  lang: Language;
  params: DspParams;
  bypassDsp: boolean;
  onChangeParam: (key: keyof Omit<DspParams, 'eq' | 'limiterEnabled'>, value: number) => void;
  onChangeEq: (band: keyof EqBands, db: number) => void;
  onToggleBypass: () => void;
  onResetAll: () => void;
}

export function LiveControlsPanel({
  lang,
  params,
  bypassDsp,
  onChangeParam,
  onChangeEq,
  onToggleBypass,
  onResetAll,
}: LiveControlsPanelProps) {
  const copy = t(lang);

  const controls: Array<{
    key: keyof Omit<DspParams, 'eq' | 'limiterEnabled'>;
    label: string;
    min: number;
    max: number;
    step: number;
    format: (v: number) => string;
  }> = [
    { key: 'volume', label: copy.volume, min: 0, max: 2, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'bass', label: copy.bass, min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
    { key: 'mid', label: copy.mid, min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
    { key: 'treble', label: copy.treble, min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
    { key: 'pitch', label: copy.pitch, min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} st` },
    { key: 'speed', label: copy.speed, min: 0.5, max: 2.0, step: 0.05, format: (v) => `${v.toFixed(2)}x` },
    { key: 'echoMix', label: copy.echo, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'reverbMix', label: copy.reverb, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'noiseReduction', label: copy.noiseReduction, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'voiceClarity', label: copy.voiceClarity, min: 0, max: 12, step: 0.5, format: (v) => `+${v.toFixed(1)} dB` },
    { key: 'compressorAmount', label: copy.compressor, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'stereoWidth', label: copy.stereoWidth, min: 0, max: 2, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'exciter', label: copy.exciter, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'deEsser', label: copy.deEsser, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'autoLeveling', label: copy.autoLeveling, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  ];

  const eqBands: Array<{ key: keyof EqBands; label: string }> = [
    { key: 'hz60', label: '60 Hz' },
    { key: 'hz250', label: '250 Hz' },
    { key: 'hz1k', label: '1 kHz' },
    { key: 'hz4k', label: '4 kHz' },
    { key: 'hz12k', label: '12 kHz' },
  ];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#22242A] p-3 sm:p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          {lang === 'ar' ? 'لوحة التحكم الصوتية المباشرة (DSP)' : 'Live DSP Audio Console'}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleBypass}
            aria-pressed={bypassDsp}
            className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              bypassDsp
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-cyan-600/40 dark:border-[#1AE1EE]/50 bg-cyan-500/10 dark:bg-[#1AE1EE]/15 text-cyan-700 dark:text-[#1AE1EE]'
            }`}
          >
            {bypassDsp ? copy.originalCompare : copy.abToggle}
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#282A30] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{copy.resetAll}</span>
          </button>
        </div>
      </div>

      {/* Main 15 Live Console Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3">
        {controls.map((c) => {
          const val = params[c.key];
          return (
            <div key={c.key} className="space-y-0.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`live-ctrl-${c.key}`} className="text-slate-700 dark:text-slate-300 font-medium">
                  {c.label}
                </label>
                <span dir="ltr" className="tabular-nums font-medium text-cyan-700 dark:text-[#1AE1EE]">
                  {c.format(val)}
                </span>
              </div>
              <input
                id={`live-ctrl-${c.key}`}
                type="range"
                min={c.min}
                max={c.max}
                step={c.step}
                value={val}
                onChange={(e) => onChangeParam(c.key, Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>
          );
        })}
      </div>

      {/* 5-Band Parametric Equalizer */}
      <div className="pt-3 border-t border-slate-200 dark:border-white/10">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{copy.equalizer}</span>
          <span dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">-12 dB .. +12 dB</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 sm:gap-3">
          {eqBands.map((band) => {
            const db = params.eq[band.key];
            return (
              <div
                key={band.key}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-3 py-2 sm:p-2.5 flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-center sm:gap-1.5"
              >
                <span dir="ltr" className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums w-12 sm:w-auto sm:order-3">
                  {band.label}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={db}
                  aria-label={`EQ ${band.label}`}
                  onChange={(e) => onChangeEq(band.key, Number(e.target.value))}
                  className="studio-slider flex-1 sm:w-full sm:order-2"
                />
                <span dir="ltr" className="text-[11px] font-medium text-cyan-700 dark:text-[#1AE1EE] tabular-nums w-12 text-end sm:w-auto sm:text-center sm:order-1">
                  {db > 0 ? `+${db.toFixed(0)}` : db.toFixed(0)} dB
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
