export type Language = 'ar' | 'en';

export type FilterCategory = 'human' | 'studio' | 'effects';

export interface EqBands {
  hz60: number;   // -12 to +12 dB
  hz250: number;  // -12 to +12 dB
  hz1k: number;   // -12 to +12 dB
  hz4k: number;   // -12 to +12 dB
  hz12k: number;  // -12 to +12 dB
}

export interface DspParams {
  volume: number;         // 0 to 2 (1 = 100%)
  bass: number;           // -12 to +12 dB
  treble: number;         // -12 to +12 dB
  pitch: number;          // -12 to +12 semitones
  speed: number;          // 0.5 to 2.0
  echoMix: number;        // 0 to 1
  echoDelay: number;      // 0.05 to 0.85 s
  echoFeedback: number;   // 0 to 0.75
  reverbMix: number;      // 0 to 1
  reverbDecay: number;    // 0.3 to 3.8 s
  noiseReduction: number; // 0 to 1
  voiceClarity: number;   // 0 to 12 dB
  compressorAmount: number; // 0 to 1
  limiterEnabled: boolean;
  chorusMix: number;      // 0 to 1
  chorusRate: number;     // 0.2 to 6 Hz
  distortion: number;     // 0 to 1
  ringModFreq: number;    // 0 to 1000 Hz
  ringModMix: number;     // 0 to 1
  vibratoRate: number;    // 0 to 15 Hz
  vibratoDepth: number;   // 0 to 1
  highpassHz: number;     // 20 to 1000 Hz
  lowpassHz: number;      // 400 to 20000 Hz
  eq: EqBands;
}

export interface FilterDefinition {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  category: FilterCategory;
  iconName: string;
  params: Partial<DspParams>;
  adjustableKeys: Array<keyof Omit<DspParams, 'eq' | 'limiterEnabled'>>;
}

export interface CustomFilterPreset {
  id: string;
  name: string;
  activeFilterIds: string[];
  params: DspParams;
  createdAt: number;
}

export type TrackType = 'video' | 'video-audio' | 'music' | 'sfx';

export interface TimelineClip {
  id: string;
  trackId: string;
  assetId: string;
  name: string;
  startTime: number;   // position on timeline (seconds)
  offset: number;      // trim start inside source asset (seconds)
  duration: number;    // active playback duration on timeline (seconds)
  sourceDuration: number;
  volume: number;      // 0 to 1.5
  fadeIn: number;      // seconds
  fadeOut: number;     // seconds
  muted: boolean;
  color: string;
  waveformPeaks?: number[];
}

export interface TimelineTrack {
  id: string;
  type: TrackType;
  nameAr: string;
  nameEn: string;
  volume: number;
  muted: boolean;
  solo: boolean;
  locked: boolean;
  syncOffset: number; // seconds
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'audio' | 'video';
  mimeType: string;
  size: number;
  duration: number;
  sampleRate?: number;
  channels?: number;
  width?: number;
  height?: number;
  blob: Blob;
  objectUrl: string;
  waveformPeaks: number[];
  extractedFromAssetId?: string;
}

export type SfxCategory =
  | 'cinematic'
  | 'horror'
  | 'transitions'
  | 'laughter'
  | 'applause'
  | 'nature'
  | 'rain_wind'
  | 'notifications'
  | 'short_video';

export interface SfxDefinition {
  id: string;
  category: SfxCategory;
  nameAr: string;
  nameEn: string;
  duration: number;
  synthType: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  activeFilterIds: string[];
  filterIntensities: Record<string, number>;
  manualParams: DspParams;
  paramOverrides?: Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> };
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  syncToCloud?: boolean;
}

export type ExportFormat = 'mp3' | 'wav' | 'aac' | 'mp4' | 'webm';
export type VideoResolution = '720p' | '1080p' | '2k' | '4k';

export interface ExportOptions {
  format: ExportFormat;
  audioBitrateKbps: 128 | 192 | 256 | 320;
  resolution: VideoResolution;
  fps: 24 | 30 | 60;
  audioOnly: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}
