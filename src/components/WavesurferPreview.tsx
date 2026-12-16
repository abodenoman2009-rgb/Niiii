import { useEffect, useRef } from 'react';
import WaveSurfer from 'wavesurfer.js';
import type { MediaAsset } from '../types/studio';

interface WavesurferPreviewProps {
  asset: MediaAsset | null;
  playheadSec: number;
  durationSec: number;
  onSeek: (timeSec: number) => void;
}

export function WavesurferPreview({
  asset,
  playheadSec,
  onSeek,
}: WavesurferPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !asset) return;

    const ws = WaveSurfer.create({
      container,
      waveColor: '#3D414D',
      progressColor: '#1AE1EE',
      cursorColor: '#FFFFFF',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 1.5,
      barRadius: 2,
      height: 52,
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
  }, [asset?.id, asset?.objectUrl]);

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
    <div className="w-full rounded-xl border border-white/10 bg-[#111216] px-3 py-1.5">
      <div
        ref={containerRef}
        data-testid="wavesurfer-container"
        className="w-full min-h-[52px]"
        aria-label="Waveform display"
      />
    </div>
  );
}
