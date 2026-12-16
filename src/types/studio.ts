export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';

export type FilterCategory =
  | 'enhancement'
  | 'voice-change'
  | 'studio'
  | 'tone'
  | 'effects';

export type EffectManagementMode = 'single' | 'multi';

export interface EqBands {
  hz60: number;   // -12 to +12 dB
  hz250: number;  // -12 to +12 dB
  hz1k: number;   // -12 to +12 dB
  hz4k: number;   // -12 to +12 dB
  hz12k: number;  // -12 to +12 dB
}

export interface DspParams {
  volume: number;           // 0 to 2 (1 = 100%)
  bass: number;             // -12 to +12 dB
  mid: number;              // -12 to +12 dB
  treble: number;           // -12 to +12 dB
  pitch: number;            // -12 to +12 semitones
  speed: number;            // 0.5 to 2.0
  echoMix: number;          // 0 to 1
  echoDelay: number;        // 0.04 to 0.95 s
  echoFeedback: number;     // 0 to 0.78
  reverbMix: number;        // 0 to 1
  reverbDecay: number;      // 0.3 to 3.8 s
  noiseReduction: number;   // 0 to 1
  voiceClarity: number;     // 0 to 12 dB
  compressorAmount: number; // 0 to 1
  limiterEnabled: boolean;
  chorusMix: number;        // 0 to 1
  chorusRate: number;       // 0.2 to 6 Hz
  flangerMix: number;       // 0 to 1
  flangerRate: number;      // 0.1 to 4 Hz
  phaserMix: number;        // 0 to 1
  phaserRate: number;       // 0.1 to 5 Hz
  distortion: number;       // 0 to 1
  ringModFreq: number;      // 0 to 1000 Hz
  ringModMix: number;       // 0 to 1
  vibratoRate: number;      // 0 to 15 Hz
  vibratoDepth: number;     // 0 to 1
  tremoloRate: number;      // 0 to 16 Hz
  tremoloDepth: number;     // 0 to 1
  stereoWidth: number;      // 0 to 2 (1 = neutral)
  exciter: number;          // 0 to 1
  deEsser: number;          // 0 to 1
  gateThreshold: number;    // 0 to 1
  autoLeveling: number;     // 0 to 1
  highpassHz: number;       // 20 to 1200 Hz
  lowpassHz: number;        // 350 to 20000 Hz
  eq: EqBands;
}

export interface FilterDefinition {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  category: FilterCategory;
  exclusiveGroup: string;
  iconName: string;
  params: Partial<DspParams>;
  adjustableKeys: Array<keyof Omit<DspParams, 'eq' | 'limiterEnabled'>>;
}

export interface StudioPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  filterIds: string[];
  params: Partial<DspParams>;
}

export interface ActiveEffectEntry {
  id: string;
  enabled: boolean;
  strength: number; // 0 to 1.5 (UI 0%..100% or up to 150%)
  exclusiveGroup: string;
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
  startTime: number;
  offset: number;
  duration: number;
  sourceDuration: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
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
  syncOffset: number;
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
  sampleRate: 44100 | 48000 | 96000;
  resolution: VideoResolution;
  fps: 24 | 30 | 60;
  audioOnly: boolean;
  masterVolume: number;
  preventClipping: boolean;
  preserveVideoQuality: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}
