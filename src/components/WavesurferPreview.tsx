import { useEffect, useRef } from 'react';
import WaveSurfer from 'wavesurfer.js';
import type { MediaAsset, ThemeMode } from '../types/studio';

interface WavesurferPreviewProps {
  asset: MediaAsset | null;
  playheadSec: number;
  durationSec: number;
  theme?: ThemeMode;
  onSeek: (timeSec: number) => void;
}

export function WavesurferPreview({
  asset,
  playheadSec,
  theme = 'dark',
  onSeek,
}: WavesurferPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !asset) return;

    const isLight = theme === 'light';
    const ws = WaveSurfer.create({
      container,
      waveColor: isLight ? '#94A3B8' : '#3D414D',
      progressColor: isLight ? '#0891B2' : '#1AE1EE',
      cursorColor: isLight ? '#0F172A' : '#FFFFFF',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 1.5,
      barRadius: 2,
      height: typeof window !== 'undefined' && window.innerWidth < 640 ? 40 : 52,
      normalize: true,
      interact: true,
      url: asset.objectUrl,
    });

    ws.on('interaction', (newTime: number) => {
      onSeekRef.current(newTime);
    });

    wsRef.current = ws;
    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, [asset?.id, asset?.objectUrl, theme]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !asset) return;
    const dur = ws.getDuration() || asset.duration;
    if (dur > 0) {
      const clamped = Math.max(0, Math.min(dur, playheadSec));
      if (Math.abs(ws.getCurrentTime() - clamped) > 0.08) {
        ws.setTime(clamped);
      }
    }
  }, [playheadSec, asset]);

  return (
    <div className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111216] px-2.5 py-1 sm:px-3 sm:py-1.5 shadow-xs dark:shadow-none">
      <div
        ref={containerRef}
        data-testid="wavesurfer-container"
        className="w-full min-h-[40px] sm:min-h-[52px]"
        aria-label="Waveform display"
      />
    </div>
  );
}
