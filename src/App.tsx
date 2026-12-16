import {
  Check,
  ChevronDown,
  FileAudio,
  Film,
  Moon,
  Pause,
  Play,
  Save,
  Search,
  Sparkles,
  Sun,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEffectManager } from './audio/audioEffectManager';
import { studioAudioEngine } from './audio/audioEngine';
import {
  generateDemoMusicBlob,
  generateDemoVideoBlob,
  generateDemoVoiceSampleBlob,
} from './audio/demoGenerator';
import {
  computeEffectiveParamsFromEntries,
  DEFAULT_DSP_PARAMS,
  DEFAULT_EQ,
  formatTimecode,
} from './audio/dspMath';
import { getFilterById } from './audio/filtersCatalog';
import { synthesizeSfxBlob } from './audio/sfxSynthesizer';
import { ExportModal } from './components/ExportModal';
import { FiltersPanel } from './components/FiltersPanel';
import { LiveControlsPanel } from './components/LiveControlsPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProjectsAndAuthPanel } from './components/ProjectsAndAuthModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SfxLibraryPanel } from './components/SfxLibraryPanel';
import { TimelineEditor } from './components/TimelineEditor';
import { WavesurferPreview } from './components/WavesurferPreview';
import { t } from './i18n/translations';
import {
  deleteFilterPresetLocally,
  deleteLocalProject,
  listFilterPresetsLocally,
  listLocalProjects,
  loadLocalProject,
  saveFilterPresetLocally,
  saveProjectLocally,
} from './services/indexedDb';
import {
  extractAudioFromVideoAsset,
  getLargeFileWarning,
  importMediaBlob,
  isSupportedMediaFile,
} from './services/mediaImporter';
import {
  createDefaultTracks,
  duplicateClip,
  getTimelineDuration,
  mergeWithNextClipOnTrack,
  moveClip,
  splitClipAtTime,
  trimClip,
} from './timeline/timelineLogic';
import type {
  ActiveEffectEntry,
  AuthUser,
  CustomFilterPreset,
  DspParams,
  EffectManagementMode,
  EqBands,
  Language,
  MediaAsset,
  ProjectRecord,
  SfxDefinition,
  StudioPreset,
  ThemeMode,
  TimelineClip,
  TimelineTrack,
  VideoResolution,
} from './types/studio';

type SheetTab =
  | 'voice-filters'
  | 'character-voices'
  | 'sound-console'
  | 'timeline'
  | 'sfx'
  | 'projects';

const RESOLUTION_OPTIONS: Array<{ value: VideoResolution; label: string }> = [
  { value: '720p', label: '720P' },
  { value: '1080p', label: '1080P' },
  { value: '2k', label: '2K' },
  { value: '4k', label: '4K' },
];

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('asp-theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [activeTab, setActiveTab] = useState<SheetTab>('voice-filters');
  const [selectedResolution, setSelectedResolution] = useState<VideoResolution>('720p');
  const [resolutionMenuOpen, setResolutionMenuOpen] = useState(false);
  const [filterSearchOpen, setFilterSearchOpen] = useState(false);

  const [projectId, setProjectId] = useState<string>(() => `proj-${Date.now().toString(36)}`);
  const [projectName, setProjectName] = useState<string>('مشروع استوديو جديد');

  // Assets & Timeline
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [tracks, setTracks] = useState<TimelineTrack[]>(() => createDefaultTracks());
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  // Dual-Mode DSP Effect Rack State
  const [effectMode, setEffectMode] = useState<EffectManagementMode>('single');
  const [activeEffects, setActiveEffects] = useState<ActiveEffectEntry[]>([]);
  const [activeStudioPresetId, setActiveStudioPresetId] = useState<string | null>(null);
  const [manualParams, setManualParams] = useState<DspParams>(() => ({
    ...DEFAULT_DSP_PARAMS,
    eq: { ...DEFAULT_EQ },
  }));
  const [paramOverrides, setParamOverrides] = useState<
    Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> }
  >({});
  const [bypassDsp, setBypassDsp] = useState(false);

  // Transport State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Persistence & Optional Auth
  const [localProjects, setLocalProjects] = useState<ProjectRecord[]>([]);
  const [savedPresets, setSavedPresets] = useState<CustomFilterPreset[]>([]);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [cloudProjects, setCloudProjects] = useState<
    Array<{ id: string; localId: string; name: string; updatedAt: string; settingsJson: unknown }>
  >([]);

  // Pre-import preview modal state
  const [pendingFilePreview, setPendingFilePreview] = useState<{
    file: File;
    objectUrl: string;
    isVideo: boolean;
    warning: 'ok' | 'mobile-caution' | 'too-large';
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastTickPerfRef = useRef<number>(0);
  const playheadRef = useRef<number>(0);
  const liveSpeedRef = useRef<number>(1);
  const themeRef = useRef<ThemeMode>(theme);

  const copy = t(lang);

  // Sync document direction & language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Sync Light/Dark theme class + meta theme-color
  useEffect(() => {
    themeRef.current = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#090A0D' : '#F8FAFC');
    }
    try {
      localStorage.setItem('asp-theme', theme);
    } catch {
      // ignore storage quota
    }
  }, [theme]);

  // Load saved local projects & favorite presets on boot + subscribe to AudioEffectManager
  useEffect(() => {
    listLocalProjects().then(setLocalProjects).catch(() => {});
    listFilterPresetsLocally().then(setSavedPresets).catch(() => {});
    const unsubscribe = audioEffectManager.subscribe((st) => {
      setEffectMode(st.mode);
      setActiveEffects(st.activeEffects);
      setIsPreviewPlaying(st.isPreviewPlaying && st.previewKind === 'filter');
    });
    return unsubscribe;
  }, []);

  const activeFilterIds = useMemo(
    () => activeEffects.map((e) => e.id),
    [activeEffects]
  );

  const filterIntensities = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of activeEffects) map[e.id] = e.strength;
    return map;
  }, [activeEffects]);

  const effectiveParams = useMemo(
    () =>
      computeEffectiveParamsFromEntries(
        activeEffects,
        getFilterById,
        manualParams,
        paramOverrides
      ),
    [activeEffects, manualParams, paramOverrides]
  );

  // Push live DSP updates immediately while playing
  useEffect(() => {
    liveSpeedRef.current = effectiveParams.speed;
    studioAudioEngine.updateLiveParams(effectiveParams, bypassDsp);
    if (videoPreviewRef.current) {
      videoPreviewRef.current.playbackRate = Math.max(0.5, Math.min(2.0, effectiveParams.speed));
    }
  }, [effectiveParams, bypassDsp]);

  const totalDurationSec = useMemo(
    () => getTimelineDuration(clips, tracks),
    [clips, tracks]
  );

  const activeVideoAsset = useMemo(() => {
    const videoClip = clips.find((c) => {
      const tr = tracks.find((trItem) => trItem.id === c.trackId);
      return tr?.type === 'video';
    });
    if (videoClip) return assets.find((a) => a.id === videoClip.assetId) ?? null;
    return assets.find((a) => a.kind === 'video') ?? null;
  }, [clips, tracks, assets]);

  const primaryWaveformAsset = useMemo(() => {
    const selected = clips.find((c) => c.id === selectedClipId);
    if (selected) {
      const found = assets.find((a) => a.id === selected.assetId);
      if (found) return found;
    }
    return assets[0] ?? null;
  }, [clips, selectedClipId, assets]);

  const showToast = useCallback((msg: string) => {
    setErrorNotice(null);
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3800);
  }, []);

  const drawMeterFrame = useCallback(() => {
    const canvas = meterCanvasRef.current;
    if (!canvas) return;
    const c2d = canvas.getContext('2d');
    if (!c2d) return;

    const isLight = themeRef.current === 'light';
    const { bins, rms } = studioAudioEngine.getMeterLevels();
    const w = canvas.width;
    const h = canvas.height;
    c2d.fillStyle = isLight ? '#f1f5f9' : '#08090C';
    c2d.fillRect(0, 0, w, h);

    const barCount = bins.length;
    const gap = 3;
    const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);

    for (let i = 0; i < barCount; i++) {
      const mag = (bins[i] ?? 0) / 255;
      const barH = Math.max(2, mag * (h - 6));
      c2d.fillStyle = mag > 0.78 ? (isLight ? '#0F172A' : '#FFFFFF') : isLight ? '#0891B2' : '#1AE1EE';
      c2d.fillRect(i * (barW + gap), h - barH, barW, barH);
    }

    c2d.fillStyle = rms > 0.65 ? (isLight ? '#0F172A' : '#FFFFFF') : isLight ? '#0891B2' : '#1AE1EE';
    c2d.fillRect(0, 0, Math.min(w, rms * w * 1.4), 2);
  }, []);

  const stopPlayback = useCallback(() => {
    if (playRafRef.current !== null) {
      cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
    }
    audioEffectManager.stopPreview();
    if (videoPreviewRef.current) {
      videoPreviewRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  const startPlaybackAt = useCallback(
    async (startSec: number) => {
      if (clips.length === 0) return;
      stopPlayback();

      const assetMap = new Map(assets.map((a) => [a.id, a]));
      const bufMap = new Map<string, AudioBuffer>();
      for (const clip of clips) {
        const asset = assetMap.get(clip.assetId);
        if (!asset || bufMap.has(asset.id)) continue;
        try {
          const buf = await studioAudioEngine.decodeBlob(asset.id, asset.blob);
          bufMap.set(asset.id, buf);
        } catch {
          // silent video clip
        }
      }

      const safeStart = startSec >= totalDurationSec - 0.05 ? 0 : Math.max(0, startSec);
      await studioAudioEngine.playTimeline(
        tracks,
        clips,
        (id) => bufMap.get(id),
        safeStart,
        effectiveParams.speed,
        false
      );

      if (videoPreviewRef.current && activeVideoAsset) {
        try {
          videoPreviewRef.current.currentTime = Math.min(
            activeVideoAsset.duration,
            safeStart
          );
          videoPreviewRef.current.playbackRate = effectiveParams.speed;
          videoPreviewRef.current.muted = true;
          await videoPreviewRef.current.play().catch(() => {});
        } catch {
          // ignore autoplay constraints
        }
      }

      lastTickPerfRef.current = performance.now();
      playheadRef.current = safeStart;
      setPlayheadSec(safeStart);
      setIsPlaying(true);

      const tick = () => {
        const nowPerf = performance.now();
        const dt = ((nowPerf - lastTickPerfRef.current) / 1000) * liveSpeedRef.current;
        lastTickPerfRef.current = nowPerf;
        const nextHead = playheadRef.current + dt;
        playheadRef.current = nextHead;
        drawMeterFrame();

        if (nextHead >= Math.max(0.5, totalDurationSec)) {
          stopPlayback();
          playheadRef.current = 0;
          setPlayheadSec(0);
          return;
        }
        setPlayheadSec(nextHead);
        playRafRef.current = requestAnimationFrame(tick);
      };
      playRafRef.current = requestAnimationFrame(tick);
    },
    [
      clips,
      assets,
      tracks,
      totalDurationSec,
      effectiveParams.speed,
      activeVideoAsset,
      stopPlayback,
      drawMeterFrame,
    ]
  );

  const handleTogglePlay = async () => {
    if (isPlaying) {
      stopPlayback();
    } else if (clips.length > 0) {
      startPlaybackAt(playheadSec);
    } else {
      await handleLoadDemoSample();
    }
  };

  const handleSeek = (sec: number) => {
    const clamped = Math.max(0, Math.min(Math.max(1, totalDurationSec), sec));
    setPlayheadSec(clamped);
    if (videoPreviewRef.current && activeVideoAsset) {
      videoPreviewRef.current.currentTime = Math.min(activeVideoAsset.duration, clamped);
    }
    if (isPlaying) {
      startPlaybackAt(clamped);
    }
  };

  const addAssetToTimeline = useCallback(
    (asset: MediaAsset, targetTrackId?: string) => {
      const targetId =
        targetTrackId ??
        (asset.kind === 'video'
          ? 'track-video'
          : tracks.find((tr) => tr.type === 'video-audio')?.id ?? 'track-music-1');

      const newClip: TimelineClip = {
        id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        trackId: targetId,
        assetId: asset.id,
        name: asset.name,
        startTime: 0,
        offset: 0,
        duration: Math.max(0.5, asset.duration),
        sourceDuration: Math.max(0.5, asset.duration),
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        color: asset.kind === 'video' ? '#F59E0B' : '#1AE1EE',
        waveformPeaks: asset.waveformPeaks,
      };

      setAssets((prev) => [...prev, asset]);
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    },
    [tracks]
  );

  const handleFileSelection = async (file: File) => {
    setErrorNotice(null);
    if (!isSupportedMediaFile(file)) {
      setErrorNotice(
        lang === 'ar'
          ? 'الصيغة غير مدعومة. الصيغ المدعومة: MP3, WAV, M4A, AAC, MP4, MOV, WEBM.'
          : 'Unsupported format. Supported: MP3, WAV, M4A, AAC, MP4, MOV, WEBM.'
      );
      return;
    }

    const warning = getLargeFileWarning(file.size);
    if (warning === 'too-large') {
      setErrorNotice(
        lang === 'ar'
          ? 'حجم الملف يتجاوز 750 ميجابايت وقد يتجاوز حدود ذاكرة المتصفح. استخدم ملفاً أصغر أو قسّمه.'
          : 'File exceeds 750 MB browser memory limit. Please split or use a smaller clip.'
      );
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setPendingFilePreview({
      file,
      objectUrl: previewUrl,
      isVideo: file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name),
      warning,
    });
  };

  const confirmImportPendingFile = async () => {
    if (!pendingFilePreview) return;
    setIsBusy(true);
    setErrorNotice(null);
    try {
      const asset = await importMediaBlob(pendingFilePreview.file, pendingFilePreview.file.name);
      addAssetToTimeline(asset);
      if (asset.kind === 'video') {
        const audioTrackClip: TimelineClip = {
          id: `clip-va-${Date.now().toString(36)}`,
          trackId: 'track-video-audio',
          assetId: asset.id,
          name: `${asset.name} (Audio)`,
          startTime: 0,
          offset: 0,
          duration: Math.max(0.5, asset.duration),
          sourceDuration: Math.max(0.5, asset.duration),
          volume: 1,
          fadeIn: 0,
          fadeOut: 0,
          muted: false,
          color: '#1AE1EE',
          waveformPeaks: asset.waveformPeaks,
        };
        setClips((prev) => [...prev, audioTrackClip]);
      }
      showToast(
        lang === 'ar' ? `تم استيراد ${asset.name} بنجاح` : `Imported ${asset.name} locally`
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : String(err));
    } finally {
      URL.revokeObjectURL(pendingFilePreview.objectUrl);
      setPendingFilePreview(null);
      setIsBusy(false);
    }
  };

  const handleLoadDemoSample = async () => {
    setIsBusy(true);
    setErrorNotice(null);
    try {
      stopPlayback();
      const [voiceBlob, musicBlob, videoBlob] = await Promise.all([
        generateDemoVoiceSampleBlob(),
        generateDemoMusicBlob(),
        generateDemoVideoBlob(),
      ]);

      const voiceAsset = await importMediaBlob(voiceBlob, 'Voice_Sample_Studio.wav', 'audio');
      const musicAsset = await importMediaBlob(musicBlob, 'Ambient_Beat_Loop.wav', 'audio');
      const nextAssets: MediaAsset[] = [voiceAsset, musicAsset];
      const nextClips: TimelineClip[] = [
        {
          id: 'demo-voice-clip',
          trackId: 'track-video-audio',
          assetId: voiceAsset.id,
          name: voiceAsset.name,
          startTime: 0,
          offset: 0,
          duration: voiceAsset.duration,
          sourceDuration: voiceAsset.duration,
          volume: 1,
          fadeIn: 0.1,
          fadeOut: 0.2,
          muted: false,
          color: '#1AE1EE',
          waveformPeaks: voiceAsset.waveformPeaks,
        },
        {
          id: 'demo-music-clip',
          trackId: 'track-music-1',
          assetId: musicAsset.id,
          name: musicAsset.name,
          startTime: 0,
          offset: 0,
          duration: musicAsset.duration,
          sourceDuration: musicAsset.duration,
          volume: 0.45,
          fadeIn: 0.4,
          fadeOut: 0.6,
          muted: false,
          color: '#10B981',
          waveformPeaks: musicAsset.waveformPeaks,
        },
      ];

      if (videoBlob) {
        const videoAsset = await importMediaBlob(videoBlob, 'Studio_Visual_Clip.webm', 'video');
        nextAssets.push(videoAsset);
        nextClips.unshift({
          id: 'demo-video-clip',
          trackId: 'track-video',
          assetId: videoAsset.id,
          name: videoAsset.name,
          startTime: 0,
          offset: 0,
          duration: videoAsset.duration,
          sourceDuration: videoAsset.duration,
          volume: 0,
          fadeIn: 0,
          fadeOut: 0,
          muted: false,
          color: '#F59E0B',
          waveformPeaks: videoAsset.waveformPeaks,
        });
      }

      setAssets(nextAssets);
      setTracks(createDefaultTracks());
      setClips(nextClips);
      setSelectedClipId('demo-voice-clip');
      setPlayheadSec(0);
      showToast(
        lang === 'ar'
          ? 'تم تجهيز المشروع التجريبي المتكامل (صوت + موسيقى + فيديو)'
          : 'Loaded multi-track demo project (Voice + Music + Video)'
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleExtractVideoAudio = async (detachSource: boolean) => {
    if (!activeVideoAsset) return;
    setIsBusy(true);
    setErrorNotice(null);
    try {
      const extracted = await extractAudioFromVideoAsset(activeVideoAsset);
      setAssets((prev) => [...prev, extracted]);
      const newClip: TimelineClip = {
        id: `clip-ext-${Date.now().toString(36)}`,
        trackId: 'track-video-audio',
        assetId: extracted.id,
        name: extracted.name,
        startTime: 0,
        offset: 0,
        duration: extracted.duration,
        sourceDuration: extracted.duration,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        color: '#1AE1EE',
        waveformPeaks: extracted.waveformPeaks,
      };

      setClips((prev) => {
        const cleaned = detachSource
          ? prev.filter(
              (c) => !(c.trackId === 'track-video-audio' && c.assetId === activeVideoAsset.id)
            )
          : prev;
        return [...cleaned, newClip];
      });
      if (detachSource) {
        setTracks((prev) =>
          prev.map((tr) => (tr.type === 'video' ? { ...tr, muted: true, volume: 0 } : tr))
        );
      }
      setSelectedClipId(newClip.id);
      showToast(
        detachSource
          ? lang === 'ar'
            ? 'تم فصل صوت الفيديو في مسار مستقل بنجاح'
            : 'Detached video audio into a separate editable track'
          : lang === 'ar'
            ? 'تم استخراج ملف الصوت WAV من الفيديو بنجاح'
            : 'Extracted WAV audio track from video'
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const loadPreviewAudio = useCallback(
    async (playbackRate: number) => {
      let targetAsset = primaryWaveformAsset;
      if (!targetAsset) {
        const blob = await generateDemoVoiceSampleBlob();
        targetAsset = await importMediaBlob(blob, 'Voice_Preview_Sample.wav', 'audio');
        addAssetToTimeline(targetAsset, 'track-video-audio');
      }
      const buffer = await studioAudioEngine.decodeBlob(targetAsset.id, targetAsset.blob);
      return { buffer, playbackRate };
    },
    [primaryWaveformAsset, addAssetToTimeline]
  );

  const handleSelectFilter = useCallback(
    async (filterId: string) => {
      const filter = getFilterById(filterId);
      if (!filter) return;

      setActiveStudioPresetId(null);
      setBypassDsp(false);

      const cleanManual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
      if (effectMode === 'single') {
        setManualParams(cleanManual);
        setParamOverrides({});
      }

      if (isPlaying) {
        const updatedParams = await audioEffectManager.selectEffect(filterId, {
          strength: 1,
          manual: effectMode === 'single' ? cleanManual : manualParams,
          overrides: effectMode === 'single' ? {} : paramOverrides,
          bypass: false,
          autoPlayIfPreviewing: false,
        });
        studioAudioEngine.updateLiveParams(updatedParams, false, true);
        return;
      }

      await audioEffectManager.selectEffect(filterId, {
        strength: 1,
        manual: effectMode === 'single' ? cleanManual : manualParams,
        overrides: effectMode === 'single' ? {} : paramOverrides,
        bypass: false,
        autoPlayIfPreviewing: true,
        previewLoader: () => {
          const computed = audioEffectManager.computeCurrentParams(
            effectMode === 'single' ? cleanManual : manualParams,
            effectMode === 'single' ? {} : paramOverrides
          );
          return loadPreviewAudio(computed.speed);
        },
      });
    },
    [effectMode, isPlaying, manualParams, paramOverrides, loadPreviewAudio]
  );

  const handleChangeEffectMode = useCallback(
    (nextMode: EffectManagementMode) => {
      audioEffectManager.setEffectMode(nextMode, {
        manual: manualParams,
        overrides: paramOverrides,
        bypass: bypassDsp,
      });
      setActiveStudioPresetId(null);
    },
    [manualParams, paramOverrides, bypassDsp]
  );

  const handleToggleEffectEnabled = useCallback(
    (filterId: string) => {
      audioEffectManager.toggleEffectEnabled(filterId, {
        manual: manualParams,
        overrides: paramOverrides,
        bypass: bypassDsp,
      });
    },
    [manualParams, paramOverrides, bypassDsp]
  );

  const handleRemoveEffect = useCallback(
    (filterId: string) => {
      setActiveStudioPresetId(null);
      audioEffectManager.removeEffect(filterId, {
        manual: manualParams,
        overrides: paramOverrides,
        bypass: bypassDsp,
      });
    },
    [manualParams, paramOverrides, bypassDsp]
  );

  const handleChangeEffectStrength = useCallback(
    (filterId: string, strength: number) => {
      audioEffectManager.setEffectStrength(filterId, strength, {
        manual: manualParams,
        overrides: paramOverrides,
        bypass: bypassDsp,
      });
    },
    [manualParams, paramOverrides, bypassDsp]
  );

  const handleResetFocusedEffect = useCallback(
    (filterId: string) => {
      const cleanManual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
      setManualParams(cleanManual);
      setParamOverrides({});
      setActiveStudioPresetId(null);
      audioEffectManager.setEffectStrength(filterId, 1, {
        manual: cleanManual,
        overrides: {},
        bypass: bypassDsp,
      });
      showToast(lang === 'ar' ? 'تمت إعادة ضبط إعدادات المؤثر' : 'Reset effect settings');
    },
    [bypassDsp, lang, showToast]
  );

  const handleApplyStudioPreset = useCallback(
    async (preset: StudioPreset) => {
      const cleanManual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
      const { eq: presetEq, ...presetScalars } = preset.params;
      const overrides: Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> } = {
        ...presetScalars,
        ...(presetEq ? { eq: presetEq } : {}),
      };

      setManualParams(cleanManual);
      setParamOverrides(overrides);
      setActiveStudioPresetId(preset.id);
      setBypassDsp(false);

      const computed = await audioEffectManager.applyPreset(preset, {
        manual: cleanManual,
        bypass: false,
        autoPlayIfPreviewing: !isPlaying,
        previewLoader: !isPlaying
          ? () => loadPreviewAudio(preset.params.speed ?? 1)
          : undefined,
      });

      if (isPlaying) {
        studioAudioEngine.updateLiveParams(computed, false, true);
      }

      showToast(
        lang === 'ar'
          ? `تم تطبيق قالب: ${preset.nameAr}`
          : `Applied studio preset: ${preset.nameEn}`
      );
    },
    [isPlaying, loadPreviewAudio, lang, showToast]
  );

  const handlePreviewFilter = useCallback(
    async (filterId: string) => {
      const filter = getFilterById(filterId);
      if (!filter) return;

      if (isPlaying) {
        if (playRafRef.current !== null) {
          cancelAnimationFrame(playRafRef.current);
          playRafRef.current = null;
        }
        if (videoPreviewRef.current) videoPreviewRef.current.pause();
        setIsPlaying(false);
      }

      setBypassDsp(false);
      const alreadyInRack = activeEffects.some((e) => e.id === filterId);
      const nextManual = alreadyInRack
        ? manualParams
        : { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
      const nextOverrides = alreadyInRack ? paramOverrides : {};

      if (!alreadyInRack) {
        setManualParams(nextManual);
        setParamOverrides({});
      }

      await audioEffectManager.selectEffect(filterId, {
        manual: nextManual,
        overrides: nextOverrides,
        bypass: false,
        forcePreview: true,
        previewLoader: () => {
          const computed = audioEffectManager.computeCurrentParams(nextManual, nextOverrides);
          return loadPreviewAudio(computed.speed);
        },
      });
    },
    [isPlaying, activeEffects, manualParams, paramOverrides, loadPreviewAudio]
  );

  const handleStopPreview = useCallback(() => {
    audioEffectManager.stopPreview();
  }, []);

  const handleResetToOriginal = useCallback(async () => {
    const cleanManual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
    setManualParams(cleanManual);
    setParamOverrides({});
    setActiveStudioPresetId(null);
    setBypassDsp(false);

    if (isPlaying) {
      studioAudioEngine.resetDspState();
      studioAudioEngine.updateLiveParams(cleanManual, false, true);
      audioEffectManager.syncExternalEffect(null);
      return;
    }

    await audioEffectManager.resetToOriginal({
      keepPreviewPlayingDry: true,
      previewLoader: () => loadPreviewAudio(1),
    });
  }, [isPlaying, loadPreviewAudio]);

  const handlePreviewSfx = async (sfx: SfxDefinition) => {
    if (isPlaying) {
      if (playRafRef.current !== null) {
        cancelAnimationFrame(playRafRef.current);
        playRafRef.current = null;
      }
      if (videoPreviewRef.current) videoPreviewRef.current.pause();
      setIsPlaying(false);
    }
    await audioEffectManager.startSfxPreview(async () => {
      const blob = await synthesizeSfxBlob(sfx);
      const buffer = await studioAudioEngine.decodeBlob(sfx.id, blob);
      return { buffer, playbackRate: 1 };
    });
  };

  const handleAddSfxToTimeline = async (sfx: SfxDefinition) => {
    const blob = await synthesizeSfxBlob(sfx);
    const asset = await importMediaBlob(
      blob,
      `${lang === 'ar' ? sfx.nameAr : sfx.nameEn}.wav`,
      'audio'
    );
    let sfxTrackId = tracks.find((tr) => tr.type === 'sfx')?.id;
    if (!sfxTrackId) {
      sfxTrackId = `track-sfx-${Date.now().toString(36)}`;
      setTracks((prev) => [
        ...prev,
        {
          id: sfxTrackId!,
          type: 'sfx',
          nameAr: 'مسار المؤثرات الصوتية',
          nameEn: 'SFX Track',
          volume: 0.9,
          muted: false,
          solo: false,
          locked: false,
          syncOffset: 0,
        },
      ]);
    }
    const clip: TimelineClip = {
      id: `clip-sfx-${Date.now().toString(36)}`,
      trackId: sfxTrackId,
      assetId: asset.id,
      name: lang === 'ar' ? sfx.nameAr : sfx.nameEn,
      startTime: Number(playheadSec.toFixed(2)),
      offset: 0,
      duration: asset.duration,
      sourceDuration: asset.duration,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0.05,
      muted: false,
      color: '#1AE1EE',
      waveformPeaks: asset.waveformPeaks,
    };
    setAssets((prev) => [...prev, asset]);
    setClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    showToast(
      lang === 'ar'
        ? `تمت إضافة "${sfx.nameAr}" إلى مسار المؤثرات`
        : `Added "${sfx.nameEn}" to SFX track`
    );
  };

  const handleSaveLocalProject = async () => {
    const record: ProjectRecord = {
      id: projectId,
      name: projectName,
      updatedAt: Date.now(),
      activeFilterIds,
      filterIntensities,
      manualParams,
      paramOverrides,
      tracks,
      clips,
    };
    await saveProjectLocally(record, assets);
    const updated = await listLocalProjects();
    setLocalProjects(updated);
    showToast(copy.savedToast);
  };

  const handleLoadLocalProject = async (id: string) => {
    stopPlayback();
    const { project, assets: loadedAssets } = await loadLocalProject(id);
    if (!project) return;
    assets.forEach((a) => {
      URL.revokeObjectURL(a.objectUrl);
      studioAudioEngine.evictDecodedAsset(a.id);
    });
    setProjectId(project.id);
    setProjectName(project.name);
    setAssets(loadedAssets);
    setTracks(project.tracks);
    setClips(project.clips);
    setManualParams(project.manualParams);
    setParamOverrides(project.paramOverrides ?? {});
    audioEffectManager.syncExternalEffects(project.activeFilterIds, project.filterIntensities);
    setSelectedClipId(project.clips[0]?.id ?? null);
    setPlayheadSec(0);
    setActiveTab('voice-filters');
    showToast(lang === 'ar' ? `تم فتح المشروع: ${project.name}` : `Loaded project: ${project.name}`);
  };

  const handleDeleteLocalProject = async (id: string) => {
    await deleteLocalProject(id);
    setLocalProjects(await listLocalProjects());
  };

  const handleNewProject = () => {
    stopPlayback();
    assets.forEach((a) => {
      URL.revokeObjectURL(a.objectUrl);
      studioAudioEngine.evictDecodedAsset(a.id);
    });
    setProjectId(`proj-${Date.now().toString(36)}`);
    setProjectName(lang === 'ar' ? 'مشروع استوديو جديد' : 'New Studio Project');
    setAssets([]);
    setTracks(createDefaultTracks());
    setClips([]);
    setManualParams({ ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } });
    setParamOverrides({});
    setActiveStudioPresetId(null);
    setBypassDsp(false);
    audioEffectManager.syncExternalEffects([]);
    setSelectedClipId(null);
    setPlayheadSec(0);
    showToast(lang === 'ar' ? 'تمت تهيئة مشروع جديد' : 'Started a fresh project');
  };

  const fetchCloudProjects = async (token: string) => {
    const res = await fetch('/api/projects', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setCloudProjects(data.projects ?? []);
    }
  };

  const handleSyncToCloud = async () => {
    if (!authToken) return;
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        localId: projectId,
        name: projectName,
        settingsJson: {
          activeFilterIds,
          filterIntensities,
          manualParams,
          paramOverrides,
        },
      }),
    });
    if (res.ok) {
      await fetchCloudProjects(authToken);
      showToast(
        lang === 'ar'
          ? 'تمت مزامنة إعدادات الفلاتر والمشروع مع حسابك بأمان'
          : 'Synced DSP and project settings to your account'
      );
    }
  };

  const currentResLabel =
    RESOLUTION_OPTIONS.find((r) => r.value === selectedResolution)?.label ?? '720P';

  const sheetTabs: Array<{ id: SheetTab; labelAr: string; labelEn: string }> = [
    { id: 'voice-filters', labelAr: 'فلاتر الصوت والاستوديو', labelEn: 'Voice & Studio Filters' },
    { id: 'character-voices', labelAr: 'تغيير الصوت والشخصيات', labelEn: 'Voice Changer' },
    { id: 'sound-console', labelAr: 'لوحة التحكم الاحترافية', labelEn: 'Pro Sound Console' },
    { id: 'timeline', labelAr: 'التايم لاين', labelEn: 'Timeline' },
    { id: 'sfx', labelAr: 'مكتبة المؤثرات', labelEn: 'SFX Library' },
    { id: 'projects', labelAr: 'المشاريع والحساب', labelEn: 'Projects' },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-slate-50 text-slate-900 dark:bg-[#000000] dark:text-slate-100 transition-colors">
      {/* Hidden global media file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.aac,.mp4,.mov,.webm,audio/*,video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileSelection(file);
          e.target.value = '';
        }}
      />

      {/* Top Studio Header Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#090A0D]/95 backdrop-blur border-b border-slate-200 dark:border-white/5 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-5 h-12 sm:h-14">
          {/* Start Edge: Close/Reset, Search, Import, Lang, Theme Toggle */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handleNewProject}
              aria-label={lang === 'ar' ? 'مشروع جديد / مسح' : 'Reset / New Project'}
              title={lang === 'ar' ? 'مشروع جديد / مسح' : 'Reset / New Project'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#282A30] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab !== 'voice-filters' && activeTab !== 'character-voices') {
                  setActiveTab('voice-filters');
                }
                setFilterSearchOpen((prev) => !prev);
              }}
              aria-label={copy.searchFilters}
              title={copy.searchFilters}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                filterSearchOpen
                  ? 'bg-cyan-50 dark:bg-[#282A30] text-cyan-700 dark:text-[#1AE1EE]'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#282A30]'
              }`}
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              aria-label={copy.importMedia}
              title={copy.importMedia}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#282A30] transition-colors"
            >
              <Upload className="w-4 h-4 text-cyan-600 dark:text-[#1AE1EE]" />
              <span className="hidden sm:inline">{copy.importMedia}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="h-9 shrink-0 rounded-lg bg-slate-100 dark:bg-[#282A30] px-2 sm:px-2.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E] whitespace-nowrap border border-slate-200 dark:border-transparent"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? copy.lightMode : copy.darkMode}
              title={theme === 'dark' ? copy.lightMode : copy.darkMode}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-[#282A30] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E] border border-slate-200 dark:border-transparent transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <PWAInstallButton lang={lang} />
          </div>

          {/* Center Wordmark (visible on medium+ screens) */}
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {copy.appName}
            </span>
          </div>

          {/* End Edge: Resolution Dropdown + Cyan Export Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            <div className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={resolutionMenuOpen}
                onClick={() => setResolutionMenuOpen((o) => !o)}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#282A30] hover:bg-slate-200 dark:hover:bg-[#32353E] border border-slate-200 dark:border-transparent px-2.5 sm:px-3 text-xs font-semibold text-slate-800 dark:text-white transition-colors whitespace-nowrap"
              >
                <span dir="ltr">{currentResLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
              </button>

              {resolutionMenuOpen && (
                <div
                  role="listbox"
                  aria-label={lang === 'ar' ? 'دقة التصدير' : 'Export Resolution'}
                  className="absolute end-0 mt-1.5 w-28 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18191D] p-1 shadow-2xl z-40"
                >
                  {RESOLUTION_OPTIONS.map((res) => (
                    <button
                      key={res.value}
                      type="button"
                      role="option"
                      aria-selected={selectedResolution === res.value}
                      onClick={() => {
                        setSelectedResolution(res.value);
                        setResolutionMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                        selectedResolution === res.value
                          ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#282A30]'
                      }`}
                    >
                      <span dir="ltr">{res.label}</span>
                      {selectedResolution === res.value && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              className="h-9 rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] px-3 sm:px-4 text-xs font-bold text-white dark:text-[#05080D] transition-colors whitespace-nowrap"
            >
              {copy.exportBtn}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notices */}
      {(statusNotice || errorNotice) && (
        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-5 pt-2">
          {statusNotice && (
            <div
              role="status"
              className="rounded-xl border border-cyan-500/40 dark:border-[#1AE1EE]/40 bg-white dark:bg-[#18191D] px-4 py-2 text-xs font-medium text-cyan-700 dark:text-[#1AE1EE] shadow-xs"
            >
              {statusNotice}
            </div>
          )}
          {errorNotice && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-50 dark:bg-red-950/60 px-4 py-2 text-xs font-medium text-red-700 dark:text-red-200"
            >
              {errorNotice}
            </div>
          )}
        </div>
      )}

      {/* Main Studio Workspace: Vertical Stack on Mobile, 2-Column Split on Desktop */}
      <main className="flex-1 mx-auto w-full max-w-[1440px] flex flex-col lg:grid lg:grid-cols-12 lg:gap-5 lg:px-5 lg:py-4">
        {/* Preview Monitor + Minimalist Transport Bar */}
        <section className="lg:col-span-5 flex flex-col justify-start gap-2 bg-slate-50 dark:bg-[#000000] px-2.5 pt-2 pb-1 sm:px-4 lg:p-0 lg:sticky lg:top-16 lg:self-start">
          <div className="relative mx-auto w-full sm:max-w-[460px] lg:max-w-full aspect-video max-h-[205px] sm:max-h-none lg:aspect-[4/3] rounded-xl bg-white dark:bg-[#08090C] border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col items-center justify-center shadow-xs dark:shadow-none">
            {activeVideoAsset ? (
              <video
                ref={videoPreviewRef}
                src={activeVideoAsset.objectUrl}
                preload="auto"
                playsInline
                muted
                onLoadedMetadata={(e) => {
                  if (e.currentTarget.currentTime === 0) {
                    e.currentTarget.currentTime = 0.15;
                  }
                }}
                className="w-full h-full object-contain bg-black"
              />
            ) : assets.length === 0 ? (
              <div className="p-3 sm:p-5 text-center space-y-2 sm:space-y-3 max-w-xs">
                <div className="mx-auto flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl bg-slate-100 dark:bg-[#18191D] border border-slate-200 dark:border-white/10 text-cyan-600 dark:text-[#1AE1EE]">
                  <Film className="w-4 h-4 sm:w-6 sm:h-6" />
                </div>
                <h1 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">{copy.noMediaTitle}</h1>
                <p className="hidden sm:block text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{copy.noMediaDesc}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-600 dark:bg-[#1AE1EE] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-bold text-white dark:text-[#05080D]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{copy.importMedia}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleLoadDemoSample}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#282A30] hover:bg-slate-200 dark:hover:bg-[#32353E] px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold text-slate-800 dark:text-white border border-slate-200 dark:border-white/10"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-cyan-600 dark:text-[#1AE1EE]" />
                    <span>{copy.loadDemo}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2 px-4 text-center my-auto">
                <div className="flex h-11 w-11 sm:h-14 sm:w-14 items-center justify-center rounded-xl sm:rounded-2xl bg-slate-100 dark:bg-[#18191D] border border-slate-200 dark:border-white/10 text-cyan-600 dark:text-[#1AE1EE]">
                  <FileAudio className="w-5 h-5 sm:w-7 sm:h-7" />
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[240px] sm:max-w-[280px]">
                  {primaryWaveformAsset?.name}
                </div>
                <div dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {primaryWaveformAsset?.sampleRate ?? 44100} Hz · {primaryWaveformAsset?.channels ?? 2} ch
                </div>
              </div>
            )}

            {/* Live Audio Spectrum Analyzer Bar */}
            {assets.length > 0 && (
              <canvas
                ref={meterCanvasRef}
                width={480}
                height={36}
                aria-label="Audio spectrum analyzer"
                className="w-full h-7 sm:h-9 border-t border-slate-200 dark:border-white/10 mt-auto shrink-0"
              />
            )}
          </div>

          {/* Interactive Wavesurfer Strip */}
          {primaryWaveformAsset && (
            <div className="mx-auto w-full sm:max-w-[460px] lg:max-w-full">
              <WavesurferPreview
                asset={primaryWaveformAsset}
                playheadSec={playheadSec}
                durationSec={totalDurationSec}
                theme={theme}
                onSeek={handleSeek}
              />
            </div>
          )}

          {/* Minimalist Transport Bar */}
          <div className="mx-auto w-full sm:max-w-[460px] lg:max-w-full flex items-center justify-between gap-2 py-1 sm:py-2 px-1">
            <div className="flex items-center gap-1 min-w-0">
              <span dir="ltr" className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                {formatTimecode(playheadSec)} / {formatTimecode(totalDurationSec)}
              </span>
              <button
                type="button"
                onClick={handleSaveLocalProject}
                aria-label={copy.saveLocal}
                title={copy.saveLocal}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#282A30] hover:text-slate-900 dark:hover:text-white"
              >
                <Save className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? copy.pause : copy.play}
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#282A30] transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current" />
              )}
            </button>

            <div className="flex items-center gap-1">
              {assets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBypassDsp((b) => !b)}
                  aria-pressed={bypassDsp}
                  className={`h-9 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                    bypassDsp
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-200 dark:bg-[#282A30] text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-[#32353E]'
                  }`}
                >
                  {bypassDsp ? (lang === 'ar' ? 'أصلي' : 'Dry') : 'DSP'}
                </button>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (assets.length === 0) {
                    handleLoadDemoSample();
                  } else {
                    setActiveTab('sfx');
                  }
                }}
                aria-label={assets.length === 0 ? copy.loadDemo : copy.navSfx}
                title={assets.length === 0 ? copy.loadDemo : copy.navSfx}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#282A30] hover:text-cyan-600 dark:hover:text-[#1AE1EE] transition-colors"
              >
                <Sparkles className="w-5 h-5" />
              </button>
            </div>
          </div>
        </section>

        {/* Docked Pro Studio Sheet */}
        <section className="lg:col-span-7 flex-1 flex flex-col rounded-t-2xl lg:rounded-2xl bg-white dark:bg-[#18191D] border-t lg:border border-slate-200 dark:border-white/10 overflow-hidden pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-sm dark:shadow-none">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 border-b border-slate-200 dark:border-white/10 px-2.5 sm:px-4">
            <div
              role="tablist"
              aria-label="Studio workspace sections"
              className="flex items-center gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar"
            >
              {sheetTabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative min-h-[44px] py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      isSelected ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
                    {isSelected && (
                      <span className="absolute bottom-0 inset-x-1/4 h-[3px] rounded-full bg-cyan-600 dark:bg-[#1AE1EE]" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleSaveLocalProject}
              aria-label={lang === 'ar' ? 'تأكيد وحفظ محلياً' : 'Apply & Save Locally'}
              title={lang === 'ar' ? 'تأكيد وحفظ محلياً' : 'Apply & Save Locally'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-[#282A30] hover:text-cyan-600 dark:hover:text-[#1AE1EE] transition-colors"
            >
              <Check className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 p-2.5 sm:p-4 overflow-y-auto">
            {(activeTab === 'voice-filters' || activeTab === 'character-voices') && (
              <FiltersPanel
                lang={lang}
                presetCategory={activeTab === 'character-voices' ? 'voice-change' : 'all'}
                searchOpen={filterSearchOpen}
                onSearchOpenChange={setFilterSearchOpen}
                effectMode={effectMode}
                onChangeEffectMode={handleChangeEffectMode}
                activeEffects={activeEffects}
                activeStudioPresetId={activeStudioPresetId}
                effectiveParams={effectiveParams}
                bypassDsp={bypassDsp}
                isPreviewPlaying={isPreviewPlaying}
                savedPresets={savedPresets}
                onSelectFilter={handleSelectFilter}
                onToggleEffectEnabled={handleToggleEffectEnabled}
                onRemoveEffect={handleRemoveEffect}
                onChangeEffectStrength={handleChangeEffectStrength}
                onResetFocusedEffect={handleResetFocusedEffect}
                onChangeManualParam={(key, val) =>
                  setParamOverrides((prev) => ({ ...prev, [key]: val }))
                }
                onPreviewFilter={handlePreviewFilter}
                onStopPreview={handleStopPreview}
                onToggleBypass={() => setBypassDsp((b) => !b)}
                onClearAllFilters={handleResetToOriginal}
                onApplyStudioPreset={handleApplyStudioPreset}
                onSavePreset={async (name) => {
                  const preset: CustomFilterPreset = {
                    id: `preset-${Date.now().toString(36)}`,
                    name,
                    activeFilterIds,
                    params: { ...effectiveParams, eq: { ...effectiveParams.eq } },
                    createdAt: Date.now(),
                  };
                  await saveFilterPresetLocally(preset);
                  setSavedPresets(await listFilterPresetsLocally());
                  showToast(lang === 'ar' ? `تم حفظ الفلتر المخصص: ${name}` : `Saved custom filter: ${name}`);
                }}
                onApplyPreset={(preset) => {
                  audioEffectManager.stopPreview();
                  audioEffectManager.syncExternalEffects(preset.activeFilterIds);
                  setManualParams({ ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } });
                  setParamOverrides(preset.params);
                  setActiveStudioPresetId(null);
                  setBypassDsp(false);
                  showToast(lang === 'ar' ? `تم تطبيق: ${preset.name}` : `Applied: ${preset.name}`);
                }}
                onDeletePreset={async (id) => {
                  await deleteFilterPresetLocally(id);
                  setSavedPresets(await listFilterPresetsLocally());
                }}
              />
            )}

            {activeTab === 'sound-console' && (
              <LiveControlsPanel
                lang={lang}
                params={effectiveParams}
                bypassDsp={bypassDsp}
                onChangeParam={(key, val) =>
                  setParamOverrides((prev) => ({
                    ...prev,
                    [key]: val,
                  }))
                }
                onChangeEq={(band: keyof EqBands, db: number) =>
                  setParamOverrides((prev) => ({
                    ...prev,
                    eq: { ...(prev.eq ?? {}), [band]: db },
                  }))
                }
                onToggleBypass={() => setBypassDsp((b) => !b)}
                onResetAll={handleResetToOriginal}
              />
            )}

            {activeTab === 'timeline' && (
              <TimelineEditor
                lang={lang}
                tracks={tracks}
                clips={clips}
                selectedClipId={selectedClipId}
                playheadSec={playheadSec}
                totalDurationSec={totalDurationSec}
                isPlaying={isPlaying}
                hasVideoAsset={!!activeVideoAsset}
                onSelectClip={setSelectedClipId}
                onSeek={handleSeek}
                onTogglePlay={handleTogglePlay}
                onStop={() => {
                  stopPlayback();
                  setPlayheadSec(0);
                }}
                onSplitAtPlayhead={() => {
                  if (!selectedClipId) return;
                  setClips((prev) => splitClipAtTime(prev, selectedClipId, playheadSec));
                }}
                onDuplicateClip={() => {
                  if (!selectedClipId) return;
                  setClips((prev) => duplicateClip(prev, selectedClipId));
                }}
                onMergeClip={() => {
                  if (!selectedClipId) return;
                  setClips((prev) => mergeWithNextClipOnTrack(prev, selectedClipId));
                }}
                onDeleteClip={() => {
                  if (!selectedClipId) return;
                  setClips((prev) => prev.filter((c) => c.id !== selectedClipId));
                  setSelectedClipId(null);
                }}
                onTrimClip={(edge, delta) => {
                  if (!selectedClipId) return;
                  setClips((prev) => trimClip(prev, selectedClipId, edge, delta));
                }}
                onUpdateClipProps={(clipId, patch) => {
                  setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, ...patch } : c)));
                }}
                onMoveClip={(clipId, nextStart) => {
                  setClips((prev) => moveClip(prev, clipId, nextStart));
                }}
                onUpdateTrack={(trackId, patch) => {
                  setTracks((prev) => prev.map((tr) => (tr.id === trackId ? { ...tr, ...patch } : tr)));
                }}
                onAddTrack={(type) => {
                  const count = tracks.filter((tr) => tr.type === type).length + 1;
                  setTracks((prev) => [
                    ...prev,
                    {
                      id: `track-${type}-${Date.now().toString(36)}`,
                      type,
                      nameAr: type === 'music' ? `مسار موسيقى ${count}` : `مسار مؤثرات ${count}`,
                      nameEn: type === 'music' ? `Music Track ${count}` : `SFX Track ${count}`,
                      volume: type === 'music' ? 0.7 : 0.9,
                      muted: false,
                      solo: false,
                      locked: false,
                      syncOffset: 0,
                    },
                  ]);
                }}
                onExtractVideoAudio={() => handleExtractVideoAudio(false)}
                onDetachVideoAudio={() => handleExtractVideoAudio(true)}
              />
            )}

            {activeTab === 'sfx' && (
              <SfxLibraryPanel
                lang={lang}
                onPreviewSfx={handlePreviewSfx}
                onAddSfxToTimeline={handleAddSfxToTimeline}
              />
            )}

            {activeTab === 'projects' && (
              <ProjectsAndAuthPanel
                lang={lang}
                currentProjectName={projectName}
                onChangeProjectName={setProjectName}
                localProjects={localProjects}
                onSaveLocal={handleSaveLocalProject}
                onLoadLocal={handleLoadLocalProject}
                onDeleteLocal={handleDeleteLocalProject}
                onNewProject={handleNewProject}
                authUser={authUser}
                authToken={authToken}
                cloudProjects={cloudProjects}
                onAuthSuccess={(user, token) => {
                  setAuthUser(user);
                  setAuthToken(token);
                  fetchCloudProjects(token);
                }}
                onLogout={() => {
                  setAuthUser(null);
                  setAuthToken(null);
                  setCloudProjects([]);
                }}
                onSyncCurrentToCloud={handleSyncToCloud}
                onApplyCloudSettings={(cp) => {
                  audioEffectManager.stopPreview();
                  const s = cp.settingsJson as {
                    activeFilterIds?: string[];
                    filterIntensities?: Record<string, number>;
                    manualParams?: DspParams;
                    paramOverrides?: Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> };
                  };
                  if (s.manualParams) setManualParams(s.manualParams);
                  setParamOverrides(s.paramOverrides ?? {});
                  setBypassDsp(false);
                  audioEffectManager.syncExternalEffects(
                    s.activeFilterIds ?? [],
                    s.filterIntensities ?? {}
                  );
                  setProjectName(cp.name);
                  setActiveTab('voice-filters');
                  showToast(
                    lang === 'ar'
                      ? `تمت استعادة إعدادات المشروع: ${cp.name}`
                      : `Restored settings from ${cp.name}`
                  );
                }}
              />
            )}
          </div>
        </section>
      </main>

      {/* Pre-Import Preview Modal */}
      {pendingFilePreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'معاينة الملف قبل التحرير' : 'Pre-Import Preview'}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-2 sm:p-4"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18191D] p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'معاينة الملف قبل الاستيراد' : 'Preview File Before Editing'}
            </h2>

            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{pendingFilePreview.file.name}</div>
              <div className="tabular-nums">
                {(pendingFilePreview.file.size / (1024 * 1024)).toFixed(2)} MB
              </div>
            </div>

            {pendingFilePreview.warning === 'mobile-caution' && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                {lang === 'ar'
                  ? 'ملف كبير نسبياً: يُنصح بتحريره على الكمبيوتر أو إغلاق التطبيقات الأخرى على الهاتف لتجنب امتلاء الذاكرة.'
                  : 'Large media file: close background tabs on mobile for smooth local processing.'}
              </div>
            )}

            {pendingFilePreview.isVideo ? (
              <video
                src={pendingFilePreview.objectUrl}
                controls
                className="w-full rounded-lg bg-black max-h-52 sm:max-h-56"
              />
            ) : (
              <audio src={pendingFilePreview.objectUrl} controls className="w-full" />
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(pendingFilePreview.objectUrl);
                  setPendingFilePreview(null);
                }}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-[#282A30] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E]"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={confirmImportPendingFile}
                className="min-h-[42px] rounded-xl bg-cyan-600 dark:bg-[#1AE1EE] px-4 py-2 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6]"
              >
                {isBusy
                  ? lang === 'ar'
                    ? 'جاري التحليل...'
                    : 'Decoding...'
                  : lang === 'ar'
                    ? 'استيراد للاستوديو'
                    : 'Import to Studio'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ExportModal
        lang={lang}
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        projectName={projectName}
        tracks={tracks}
        clips={clips}
        assets={assets}
        dspParams={effectiveParams}
        bypassDsp={bypassDsp}
        initialResolution={selectedResolution}
      />

      <OfflineIndicator lang={lang} />
    </div>
  );
}
