import {
  Copy,
  Film,
  Layers,
  Merge,
  Music,
  Pause,
  Play,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { formatTimecode } from '../audio/dspMath';
import { t } from '../i18n/translations';
import type { Language, TimelineClip, TimelineTrack } from '../types/studio';

interface TimelineEditorProps {
  lang: Language;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  selectedClipId: string | null;
  playheadSec: number;
  totalDurationSec: number;
  isPlaying: boolean;
  hasVideoAsset: boolean;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (timeSec: number) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onSplitAtPlayhead: () => void;
  onDuplicateClip: () => void;
  onMergeClip: () => void;
  onDeleteClip: () => void;
  onTrimClip: (edge: 'start' | 'end', deltaSec: number) => void;
  onUpdateClipProps: (clipId: string, patch: Partial<TimelineClip>) => void;
  onMoveClip: (clipId: string, newStartTime: number) => void;
  onUpdateTrack: (trackId: string, patch: Partial<TimelineTrack>) => void;
  onAddTrack: (type: 'music' | 'sfx') => void;
  onExtractVideoAudio: () => void;
  onDetachVideoAudio: () => void;
}

export function TimelineEditor({
  lang,
  tracks,
  clips,
  selectedClipId,
  playheadSec,
  totalDurationSec,
  isPlaying,
  hasVideoAsset,
  onSelectClip,
  onSeek,
  onTogglePlay,
  onStop,
  onSplitAtPlayhead,
  onDuplicateClip,
  onMergeClip,
  onDeleteClip,
  onTrimClip,
  onUpdateClipProps,
  onMoveClip,
  onUpdateTrack,
  onAddTrack,
  onExtractVideoAudio,
  onDetachVideoAudio,
}: TimelineEditorProps) {
  const copy = t(lang);
  const [pxPerSec, setPxPerSec] = useState(64);
  const dragStateRef = useRef<{
    clipId: string;
    startX: number;
    origStart: number;
  } | null>(null);

  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? null;
  const timelineLength = Math.max(12, Math.ceil(totalDurationSec + 4));
  const timelineWidthPx = timelineLength * pxPerSec;

  const handleRulerPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    onSeek(Number((x / pxPerSec).toFixed(2)));
  };

  return (
    <section
      aria-label={lang === 'ar' ? 'محرر المسارات الزمني' : 'Multi-track Timeline'}
      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141519] overflow-hidden"
    >
      {/* Timeline Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#22242A] px-2.5 sm:px-3 py-2 sm:py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] px-3 py-1.5 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? copy.pause : copy.play}</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            aria-label={copy.stop}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5" />
            <span>{copy.stop}</span>
          </button>

          <div dir="ltr" className="px-2 py-1 rounded-md bg-slate-100 dark:bg-[#0B0E14] border border-slate-300 dark:border-[#263042] text-xs tabular-nums text-amber-700 dark:text-amber-300 font-medium">
            {formatTimecode(playheadSec)} / {formatTimecode(totalDurationSec)}
          </div>

          <div className="h-5 w-px bg-slate-300 dark:bg-[#263042] mx-1 hidden sm:block" />

          <button
            type="button"
            disabled={!selectedClip}
            onClick={onSplitAtPlayhead}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-600 dark:text-sky-400" />
            <span>{copy.split}</span>
          </button>

          <button
            type="button"
            disabled={!selectedClip}
            onClick={onDuplicateClip}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copy.duplicate}</span>
          </button>

          <button
            type="button"
            disabled={!selectedClip}
            onClick={onMergeClip}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Merge className="w-3.5 h-3.5" />
            <span>{copy.merge}</span>
          </button>

          <button
            type="button"
            disabled={!selectedClip}
            onClick={onDeleteClip}
            aria-label={copy.deleteClip}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasVideoAsset && (
            <>
              <button
                type="button"
                onClick={onExtractVideoAudio}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-50 dark:bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-700 dark:text-sky-300 hover:bg-cyan-100 dark:hover:bg-sky-500/20 whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{copy.extractAudio}</span>
              </button>
              <button
                type="button"
                onClick={onDetachVideoAudio}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 whitespace-nowrap shrink-0"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{copy.detachAudio}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onAddTrack('music')}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Music className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{copy.addMusicTrack}</span>
          </button>

          <button
            type="button"
            onClick={() => onAddTrack('sfx')}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2130] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{copy.addSfxTrack}</span>
          </button>

          <div className="flex items-center gap-1.5 ps-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'تكبير' : 'Zoom'}</span>
            <input
              type="range"
              min={32}
              max={140}
              step={4}
              value={pxPerSec}
              aria-label="Timeline zoom"
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="studio-slider w-20"
            />
          </div>
        </div>
      </div>

      {/* Selected Clip Inspector Strip (Trim, Fade In/Out, Clip Volume) */}
      {selectedClip && (
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 border-b border-slate-200 dark:border-[#263042] bg-slate-100/80 dark:bg-[#0F141D] px-2.5 sm:px-3 py-2 text-xs">
          <span className="font-semibold text-cyan-700 dark:text-sky-300 truncate max-w-[160px] sm:max-w-[180px]">{selectedClip.name}</span>

          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400">{lang === 'ar' ? 'قص البداية:' : 'Trim In:'}</span>
            <button
              type="button"
              onClick={() => onTrimClip('start', -0.25)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              -0.25s
            </button>
            <button
              type="button"
              onClick={() => onTrimClip('start', 0.25)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              +0.25s
            </button>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400">{lang === 'ar' ? 'قص النهاية:' : 'Trim Out:'}</span>
            <button
              type="button"
              onClick={() => onTrimClip('end', -0.25)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              -0.25s
            </button>
            <button
              type="button"
              onClick={() => onTrimClip('end', 0.25)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              +0.25s
            </button>
          </div>

          <label className="flex items-center gap-2">
            <span className="text-slate-600 dark:text-slate-400">{copy.fadeIn}</span>
            <input
              type="range"
              min={0}
              max={2.5}
              step={0.1}
              value={selectedClip.fadeIn}
              onChange={(e) => onUpdateClipProps(selectedClip.id, { fadeIn: Number(e.target.value) })}
              className="studio-slider w-20"
            />
            <span className="tabular-nums text-slate-800 dark:text-slate-200 w-9">{selectedClip.fadeIn.toFixed(1)}s</span>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-slate-600 dark:text-slate-400">{copy.fadeOut}</span>
            <input
              type="range"
              min={0}
              max={2.5}
              step={0.1}
              value={selectedClip.fadeOut}
              onChange={(e) => onUpdateClipProps(selectedClip.id, { fadeOut: Number(e.target.value) })}
              className="studio-slider w-20"
            />
            <span className="tabular-nums text-slate-800 dark:text-slate-200 w-9">{selectedClip.fadeOut.toFixed(1)}s</span>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-slate-600 dark:text-slate-400">{lang === 'ar' ? 'صوت المقطع' : 'Clip Vol'}</span>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={selectedClip.volume}
              onChange={(e) => onUpdateClipProps(selectedClip.id, { volume: Number(e.target.value) })}
              className="studio-slider w-20"
            />
            <span className="tabular-nums text-slate-800 dark:text-slate-200 w-10">
              {Math.round(selectedClip.volume * 100)}%
            </span>
          </label>
        </div>
      )}

      {/* Multi-Track Lanes */}
      <div className="flex overflow-x-auto" dir="ltr">
        {/* Sticky Track Headers */}
        <div className="w-28 sm:w-52 shrink-0 border-r border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#111620] z-10">
          <div className="h-8 border-b border-slate-200 dark:border-[#263042] px-2 sm:px-3 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{lang === 'ar' ? 'المسارات' : 'Tracks'}</span>
            <span className="tabular-nums">{tracks.length}</span>
          </div>
          {tracks.map((track) => (
            <div
              key={track.id}
              className="h-20 border-b border-slate-200 dark:border-[#263042] px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {track.type === 'video' ? (
                    <Film className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                  ) : track.type === 'music' ? (
                    <Music className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : track.type === 'sfx' ? (
                    <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-sky-400 shrink-0" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-cyan-600 dark:text-sky-400 shrink-0" />
                  )}
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {lang === 'ar' ? track.nameAr : track.nameEn}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateTrack(track.id, { muted: !track.muted })}
                    aria-label={`Mute ${track.nameEn}`}
                    aria-pressed={track.muted}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      track.muted ? 'bg-red-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {track.muted ? <VolumeX className="w-3 h-3" /> : 'M'}
                  </button>
                  {track.type !== 'video' && (
                    <button
                      type="button"
                      onClick={() => onUpdateTrack(track.id, { solo: !track.solo })}
                      aria-label={`Solo ${track.nameEn}`}
                      aria-pressed={track.solo}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        track.solo ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      S
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={track.volume}
                  aria-label={`${track.nameEn} volume`}
                  onChange={(e) => onUpdateTrack(track.id, { volume: Number(e.target.value) })}
                  className="studio-slider flex-1"
                />
                <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400 w-8 text-right">
                  {Math.round(track.volume * 100)}%
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Scrollable Time Ruler + Clips Canvas */}
        <div className="flex-1 overflow-x-auto relative bg-slate-100 dark:bg-[#0B0E14]">
          <div style={{ width: `${timelineWidthPx}px` }} className="relative select-none">
            <div
              onPointerDown={handleRulerPointer}
              className="h-8 border-b border-slate-200 dark:border-[#263042] bg-slate-200/70 dark:bg-[#131822] relative cursor-pointer"
              title="Click to seek"
            >
              {Array.from({ length: timelineLength + 1 }).map((_, sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-slate-300 dark:border-[#263042] pl-1 flex items-center"
                >
                  <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">{sec}s</span>
                </div>
              ))}
            </div>

            {tracks.map((track) => {
              const trackClips = clips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  data-testid={`timeline-track-${track.id}`}
                  className="h-20 border-b border-slate-200 dark:border-[#263042] relative bg-slate-100 dark:bg-[#0B0E14]"
                >
                  {trackClips.map((clip) => {
                    const leftPx = Math.max(0, (clip.startTime + (track.syncOffset || 0)) * pxPerSec);
                    const widthPx = Math.max(28, clip.duration * pxPerSec);
                    const isSelected = clip.id === selectedClipId;
                    const peaks = clip.waveformPeaks ?? [];

                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Clip ${clip.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectClip(clip.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectClip(clip.id);
                          }
                        }}
                        onPointerDown={(e) => {
                          onSelectClip(clip.id);
                          dragStateRef.current = {
                            clipId: clip.id,
                            startX: e.clientX,
                            origStart: clip.startTime,
                          };
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          if (!dragStateRef.current || dragStateRef.current.clipId !== clip.id) return;
                          const dx = e.clientX - dragStateRef.current.startX;
                          const nextStart = Math.max(0, dragStateRef.current.origStart + dx / pxPerSec);
                          onMoveClip(clip.id, nextStart);
                        }}
                        onPointerUp={() => {
                          dragStateRef.current = null;
                        }}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx}px`,
                        }}
                        className={`touch-none absolute top-2 bottom-2 rounded-lg border px-2 py-1 overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
                          isSelected
                            ? 'border-amber-500 bg-cyan-100 dark:bg-sky-950/70 ring-1 ring-amber-400/70'
                            : 'border-cyan-500/50 bg-white dark:bg-[#1A2436] hover:border-cyan-600 dark:hover:border-sky-400'
                        } ${track.muted || clip.muted ? 'opacity-45' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-900 dark:text-slate-100 leading-tight">
                          <span className="truncate">{clip.name}</span>
                          <span className="text-[10px] tabular-nums text-cyan-700 dark:text-sky-300 shrink-0">
                            {clip.duration.toFixed(1)}s
                          </span>
                        </div>

                        <div className="mt-1.5 h-8 flex items-center gap-[2px] opacity-85 pointer-events-none">
                          {(peaks.length > 0 ? peaks.slice(0, 48) : [0.3, 0.6, 0.4, 0.7, 0.5]).map((amp, i) => (
                            <span
                              key={i}
                              style={{ height: `${Math.max(15, Math.round(amp * 100))}%` }}
                              className="flex-1 rounded-full bg-cyan-600/75 dark:bg-sky-400/75 min-w-[2px]"
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            <div
              style={{ left: `${playheadSec * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-0.5 bg-cyan-600 dark:bg-[#1AE1EE] pointer-events-none z-20"
            >
              <div className="w-3 h-3 -ml-[5px] bg-cyan-600 dark:bg-[#1AE1EE] rotate-45 rounded-xs" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
