import type { TimelineClip, TimelineTrack } from '../types/studio';

export function createDefaultTracks(): TimelineTrack[] {
  return [
    {
      id: 'track-video',
      type: 'video',
      nameAr: 'مسار الفيديو الرئيسي',
      nameEn: 'Main Video',
      volume: 1,
      muted: false,
      solo: false,
      locked: false,
      syncOffset: 0,
    },
    {
      id: 'track-video-audio',
      type: 'video-audio',
      nameAr: 'صوت الفيديو / التعليق',
      nameEn: 'Video Audio / Voice',
      volume: 1,
      muted: false,
      solo: false,
      locked: false,
      syncOffset: 0,
    },
    {
      id: 'track-music-1',
      type: 'music',
      nameAr: 'مسار الموسيقى',
      nameEn: 'Music Track',
      volume: 0.7,
      muted: false,
      solo: false,
      locked: false,
      syncOffset: 0,
    },
    {
      id: 'track-sfx-1',
      type: 'sfx',
      nameAr: 'مسار المؤثرات الصوتية',
      nameEn: 'SFX Track',
      volume: 0.9,
      muted: false,
      solo: false,
      locked: false,
      syncOffset: 0,
    },
  ];
}

export function getTimelineDuration(clips: TimelineClip[], tracks: TimelineTrack[]): number {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  let maxEnd = 0;
  for (const clip of clips) {
    const track = trackMap.get(clip.trackId);
    const offset = track?.syncOffset ?? 0;
    maxEnd = Math.max(maxEnd, clip.startTime + offset + clip.duration);
  }
  return Math.max(0, maxEnd);
}

export function splitClipAtTime(
  clips: TimelineClip[],
  clipId: string,
  splitTimeSec: number
): TimelineClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const relTime = splitTimeSec - target.startTime;
  if (relTime <= 0.15 || relTime >= target.duration - 0.15) {
    return clips;
  }

  const ratio = relTime / target.duration;
  const peaks = target.waveformPeaks ?? [];
  const splitPeakIdx = Math.floor(peaks.length * ratio);

  const leftClip: TimelineClip = {
    ...target,
    duration: Number(relTime.toFixed(3)),
    fadeOut: Math.min(target.fadeOut, relTime * 0.4),
    waveformPeaks: peaks.length > 0 ? peaks.slice(0, Math.max(1, splitPeakIdx)) : undefined,
  };

  const rightDuration = Number((target.duration - relTime).toFixed(3));
  const rightClip: TimelineClip = {
    ...target,
    id: `${target.id}-part-${Date.now().toString(36)}`,
    name: `${target.name} (2)`,
    startTime: Number(splitTimeSec.toFixed(3)),
    offset: Number((target.offset + relTime).toFixed(3)),
    duration: rightDuration,
    fadeIn: Math.min(target.fadeIn, rightDuration * 0.4),
    waveformPeaks: peaks.length > 0 ? peaks.slice(Math.max(1, splitPeakIdx)) : undefined,
  };

  return clips.flatMap((c) => (c.id === clipId ? [leftClip, rightClip] : [c]));
}

export function trimClip(
  clips: TimelineClip[],
  clipId: string,
  edge: 'start' | 'end',
  deltaSec: number
): TimelineClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    if (edge === 'start') {
      const minDelta = -Math.min(clip.startTime, clip.offset);
      const maxDelta = clip.duration - 0.25;
      const safeDelta = Math.max(minDelta, Math.min(maxDelta, deltaSec));
      return {
        ...clip,
        startTime: Number((clip.startTime + safeDelta).toFixed(3)),
        offset: Number((clip.offset + safeDelta).toFixed(3)),
        duration: Number((clip.duration - safeDelta).toFixed(3)),
      };
    } else {
      const maxDuration = Math.max(0.25, clip.sourceDuration - clip.offset);
      const nextDuration = Math.max(0.25, Math.min(maxDuration, clip.duration + deltaSec));
      return {
        ...clip,
        duration: Number(nextDuration.toFixed(3)),
      };
    }
  });
}

export function moveClip(
  clips: TimelineClip[],
  clipId: string,
  newStartTime: number,
  targetTrackId?: string
): TimelineClip[] {
  const safeStart = Math.max(0, Number(newStartTime.toFixed(3)));
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    return {
      ...clip,
      startTime: safeStart,
      trackId: targetTrackId ?? clip.trackId,
    };
  });
}

export function duplicateClip(clips: TimelineClip[], clipId: string): TimelineClip[] {
  const source = clips.find((c) => c.id === clipId);
  if (!source) return clips;
  const clone: TimelineClip = {
    ...source,
    id: `${source.id}-dup-${Date.now().toString(36)}`,
    name: `${source.name} (نسخة)`,
    startTime: Number((source.startTime + source.duration + 0.05).toFixed(3)),
  };
  return [...clips, clone];
}

/**
 * Merges a selected clip with the next clip on the same track (if sharing the same source asset
 * or contiguous timeline placement).
 */
export function mergeWithNextClipOnTrack(clips: TimelineClip[], clipId: string): TimelineClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const sameTrack = clips
    .filter((c) => c.trackId === target.trackId && c.id !== target.id && c.startTime >= target.startTime)
    .sort((a, b) => a.startTime - b.startTime);

  const nextClip = sameTrack[0];
  if (!nextClip) return clips;

  const mergedDuration = Number(
    Math.max(
      target.duration + nextClip.duration,
      nextClip.startTime + nextClip.duration - target.startTime
    ).toFixed(3)
  );

  const mergedPeaks =
    target.waveformPeaks && nextClip.waveformPeaks
      ? [...target.waveformPeaks, ...nextClip.waveformPeaks]
      : target.waveformPeaks;

  const merged: TimelineClip = {
    ...target,
    duration: Math.min(target.sourceDuration - target.offset, mergedDuration) || mergedDuration,
    fadeOut: nextClip.fadeOut,
    waveformPeaks: mergedPeaks,
  };

  return clips
    .filter((c) => c.id !== nextClip.id)
    .map((c) => (c.id === target.id ? merged : c));
}
