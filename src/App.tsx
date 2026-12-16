import {
  Check,
  ChevronDown,
  FileAudio,
  Film,
  Pause,
  Play,
  Save,
  Search,
  Sparkles,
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
  computeEffectiveDspParams,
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
  AuthUser,
  CustomFilterPreset,
  DspParams,
  EqBands,
  FilterDefinition,
  Language,
  MediaAsset,
  ProjectRecord,
  SfxDefinition,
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

  // DSP State
  const [activeFilterIds, setActiveFilterIds] = useState<string[]>([]);
  const [filterIntensities, setFilterIntensities] = useState<Record<string, number>>({});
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

  const copy = t(lang);

  // Sync document direction & language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Load saved local projects & favorite presets on boot + subscribe to AudioEffectManager
  useEffect(() => {
    listLocalProjects().then(setLocalProjects).catch(() => {});
    listFilterPresetsLocally().then(setSavedPresets).catch(() => {});
    const unsubscribe = audioEffectManager.subscribe((st) => {
      setIsPreviewPlaying(st.isPreviewPlaying && st.previewKind === 'filter');
    });
    return unsubscribe;
  }, []);

  const activeFilters = useMemo(
    () => activeFilterIds.map((id) => getFilterById(id)).filter((f): f is FilterDefinition => !!f),
    [activeFilterIds]
  );

  const effectiveParams = useMemo(
    () => computeEffectiveDspParams(activeFilters, filterIntensities, manualParams, paramOverrides),
    [activeFilters, filterIntensities, manualParams, paramOverrides]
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

    const { bins, rms } = studioAudioEngine.getMeterLevels();
    const w = canvas.width;
    const h = canvas.height;
    c2d.fillStyle = '#08090C';
    c2d.fillRect(0, 0, w, h);

    const barCount = bins.length;
    const gap = 3;
    const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);

    for (let i = 0; i < barCount; i++) {
      const mag = (bins[i] ?? 0) / 255;
      const barH = Math.max(2, mag * (h - 6));
      c2d.fillStyle = mag > 0.78 ? '#FFFFFF' : '#1AE1EE';
      c2d.fillRect(i * (barW + gap), h - barH, barW, barH);
    }

    c2d.fillStyle = rms > 0.65 ? '#FFFFFF' : '#1AE1EE';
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

  const handleSelectExclusiveFilter = useCallback(
    async (filterId: string) => {
      const filter = getFilterById(filterId);
      if (!filter) return;

      const cleanManual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
      setActiveFilterIds([filterId]);
      setFilterIntensities({ [filterId]: 1 });
      setManualParams(cleanManual);
      setParamOverrides({});
      setBypassDsp(false);

      // If timeline playback is running, flush DSP tails and apply ONLY the new filter live
      if (isPlaying) {
        studioAudioEngine.resetDspState();
        const nextParams = audioEffectManager.computeParamsForExclusiveEffect(
          filterId,
          1,
          cleanManual,
          {}
        );
        studioAudioEngine.updateLiveParams(nextParams, false, true);
        audioEffectManager.syncExternalEffect(filterId);
        return;
      }

      // Otherwise let AudioEffectManager switch exclusively and restart preview if preview was active
      const previewParams = audioEffectManager.computeParamsForExclusiveEffect(
        filterId,
        1,
        cleanManual,
        {}
      );
      await audioEffectManager.selectExclusiveEffect(filterId, {
        strength: 1,
        manual: cleanManual,
        overrides: {},
        bypass: false,
        autoPlayIfPreviewing: true,
        previewLoader: () => loadPreviewAudio(previewParams.speed),
      });
    },
    [isPlaying, loadPreviewAudio]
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

      const isSameActive = activeFilterIds[0] === filterId;
      const nextManual = isSameActive
        ? manualParams
        : { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
      const nextOverrides = isSameActive ? paramOverrides : {};
      const nextStrength = isSameActive ? (filterIntensities[filterId] ?? 1) : 1;

      if (!isSameActive) {
        setActiveFilterIds([filterId]);
        setFilterIntensities({ [filterId]: 1 });
        setManualParams(nextManual);
        setParamOverrides({});
      }
      setBypassDsp(false);

      const previewParams = audioEffectManager.computeParamsForExclusiveEffect(
        filterId,
        nextStrength,
        nextManual,
        nextOverrides
      );

      await audioEffectManager.selectExclusiveEffect(filterId, {
        strength: nextStrength,
        manual: nextManual,
        overrides: nextOverrides,
        bypass: false,
        forcePreview: true,
        previewLoader: () => loadPreviewAudio(previewParams.speed),
      });
    },
    [isPlaying, activeFilterIds, manualParams, paramOverrides, filterIntensities, loadPreviewAudio]
  );

  const handleStopPreview = useCallback(() => {
    audioEffectManager.stopPreview();
  }, []);

  const handleResetToOriginal = useCallback(async () => {
    setActiveFilterIds([]);
    setFilterIntensities({});
    setManualParams({ ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } });
    setParamOverrides({});
    setBypassDsp(false);

    if (isPlaying) {
      studioAudioEngine.resetDspState();
      studioAudioEngine.updateLiveParams(
        { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } },
        false,
        true
      );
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
    const singleFilterId = project.activeFilterIds[0] ?? null;
    setActiveFilterIds(singleFilterId ? [singleFilterId] : []);
    setFilterIntensities(
      singleFilterId ? { [singleFilterId]: project.filterIntensities[singleFilterId] ?? 1 } : {}
    );
    setManualParams(project.manualParams);
    setParamOverrides(project.paramOverrides ?? {});
    audioEffectManager.syncExternalEffect(singleFilterId);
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
    setActiveFilterIds([]);
    setFilterIntensities({});
    setManualParams({ ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } });
    setParamOverrides({});
    setBypassDsp(false);
    audioEffectManager.syncExternalEffect(null);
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
    { id: 'voice-filters', labelAr: 'فلاتر الصوت', labelEn: 'Voice Filters' },
    { id: 'character-voices', labelAr: 'صوت الشخصيات المتكلمة', labelEn: 'Character Voices' },
    { id: 'sound-console', labelAr: 'لوحة الصوت', labelEn: 'Sound Console' },
    { id: 'timeline', labelAr: 'التايم لاين', labelEn: 'Timeline' },
    { id: 'sfx', labelAr: 'المؤثرات', labelEn: 'Effects' },
    { id: 'projects', labelAr: 'المشاريع', labelEn: 'Projects' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#000000] text-slate-100">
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

      {/* CapCut-Inspired Compact Top Bar */}
      <header className="sticky top-0 z-30 bg-[#090A0D]/95 backdrop-blur border-b border-white/5">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-2 px-3 sm:px-5 h-14">
          {/* Start Edge (Right in RTL): Close/Reset, Search, Import, Lang */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={handleNewProject}
              aria-label={lang === 'ar' ? 'مشروع جديد / مسح' : 'Reset / New Project'}
              title={lang === 'ar' ? 'مشروع جديد / مسح' : 'Reset / New Project'}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-[#282A30] hover:text-white transition-colors"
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
              className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                filterSearchOpen
                  ? 'bg-[#282A30] text-[#1AE1EE]'
                  : 'text-slate-200 hover:bg-[#282A30] hover:text-white'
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
              className="flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-200 hover:bg-[#282A30] hover:text-white transition-colors"
            >
              <Upload className="w-4 h-4 text-[#1AE1EE]" />
              <span className="hidden sm:inline">{copy.importMedia}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="rounded-lg bg-[#282A30] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-[#32353E] whitespace-nowrap"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>

            <PWAInstallButton lang={lang} />
          </div>

          {/* Center Wordmark (visible on medium+ screens) */}
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold tracking-tight text-white truncate">
              {copy.appName}
            </span>
          </div>

          {/* End Edge (Left in RTL): Resolution Dropdown + Cyan Export Button */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <div className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={resolutionMenuOpen}
                onClick={() => setResolutionMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#282A30] hover:bg-[#32353E] px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <span dir="ltr">{currentResLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300" />
              </button>

              {resolutionMenuOpen && (
                <div
                  role="listbox"
                  aria-label={lang === 'ar' ? 'دقة التصدير' : 'Export Resolution'}
                  className="absolute end-0 mt-1.5 w-28 rounded-xl border border-white/10 bg-[#18191D] p-1 shadow-2xl z-40"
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
                          ? 'bg-[#1AE1EE] text-[#05080D] font-bold'
                          : 'text-slate-200 hover:bg-[#282A30]'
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
              className="rounded-lg bg-[#1AE1EE] hover:bg-[#3CEBF6] px-4 py-2 text-xs font-bold text-[#05080D] transition-colors whitespace-nowrap"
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
              className="rounded-xl border border-[#1AE1EE]/40 bg-[#18191D] px-4 py-2 text-xs text-[#1AE1EE]"
            >
              {statusNotice}
            </div>
          )}
          {errorNotice && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2 text-xs text-red-200"
            >
              {errorNotice}
            </div>
          )}
        </div>
      )}

      {/* Main Studio Workspace: Vertical Stack on Mobile, 2-Column Split on Desktop */}
      <main className="flex-1 mx-auto w-full max-w-[1440px] flex flex-col lg:grid lg:grid-cols-12 lg:gap-5 lg:px-5 lg:py-4">
        {/* Preview Monitor + Minimalist Transport Bar */}
        <section className="lg:col-span-5 flex flex-col justify-start gap-2.5 bg-[#000000] px-3 pt-2 pb-1 lg:p-0 lg:sticky lg:top-16 lg:self-start">
          {/* Center Stage Frame */}
          <div className="relative mx-auto w-full max-w-[330px] sm:max-w-[420px] lg:max-w-full aspect-[4/5] sm:aspect-video lg:aspect-[4/3] rounded-xl bg-[#08090C] border border-white/10 overflow-hidden flex flex-col items-center justify-center">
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
              <div className="p-5 text-center space-y-3 max-w-xs">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#18191D] border border-white/10 text-[#1AE1EE]">
                  <Film className="w-6 h-6" />
                </div>
                <h1 className="text-sm font-bold text-white">{copy.noMediaTitle}</h1>
                <p className="text-[11px] text-slate-400 leading-relaxed">{copy.noMediaDesc}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1AE1EE] hover:bg-[#3CEBF6] px-3.5 py-2 text-xs font-bold text-[#05080D]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{copy.importMedia}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleLoadDemoSample}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#282A30] hover:bg-[#32353E] px-3.5 py-2 text-xs font-semibold text-white border border-white/10"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#1AE1EE]" />
                    <span>{copy.loadDemo}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 px-4 text-center my-auto">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#18191D] border border-white/10 text-[#1AE1EE]">
                  <FileAudio className="w-7 h-7" />
                </div>
                <div className="text-xs font-semibold text-white truncate max-w-[260px]">
                  {primaryWaveformAsset?.name}
                </div>
                <div dir="ltr" className="text-[11px] text-slate-400 tabular-nums">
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
                className="w-full h-9 border-t border-white/10 mt-auto shrink-0"
              />
            )}
          </div>

          {/* Interactive Wavesurfer Strip */}
          {primaryWaveformAsset && (
            <div className="mt-2 mx-auto w-full max-w-[330px] sm:max-w-[420px] lg:max-w-full">
              <WavesurferPreview
                asset={primaryWaveformAsset}
                playheadSec={playheadSec}
                durationSec={totalDurationSec}
                onSeek={handleSeek}
              />
            </div>
          )}

          {/* Minimalist Transport Bar matching Screenshot */}
          <div className="mx-auto w-full max-w-[360px] sm:max-w-[440px] lg:max-w-full flex items-center justify-between gap-2 py-2 px-1">
            {/* Start side: Timecode & Save Local */}
            <div className="flex items-center gap-1.5 min-w-0">
              <span dir="ltr" className="text-[11px] text-slate-300 tabular-nums">
                {formatTimecode(playheadSec)} / {formatTimecode(totalDurationSec)}
              </span>
              <button
                type="button"
                onClick={handleSaveLocalProject}
                aria-label={copy.saveLocal}
                title={copy.saveLocal}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-[#282A30] hover:text-white"
              >
                <Save className="w-4 h-4" />
              </button>
            </div>

            {/* Center: Play / Pause */}
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? copy.pause : copy.play}
              className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-[#282A30] transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current" />
              )}
            </button>

            {/* End side: Quick Demo / Diamond Sparkle + Quick A/B */}
            <div className="flex items-center gap-1.5">
              {assets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBypassDsp((b) => !b)}
                  aria-pressed={bypassDsp}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                    bypassDsp
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-[#282A30] text-slate-200 hover:bg-[#32353E]'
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
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-[#282A30] hover:text-[#1AE1EE] transition-colors"
              >
                <Sparkles className="w-5 h-5" />
              </button>
            </div>
          </div>
        </section>

        {/* Docked CapCut-Style Dark Sheet (#18191D) */}
        <section className="lg:col-span-7 flex-1 flex flex-col rounded-t-2xl lg:rounded-2xl bg-[#18191D] border-t lg:border border-white/10 overflow-hidden">
          {/* Tab Strip + Checkmark Button */}
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 sm:px-4">
            <div
              role="tablist"
              aria-label="Studio workspace sections"
              className="flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar"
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
                    className={`relative py-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      isSelected ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
                    {isSelected && (
                      <span className="absolute bottom-0 inset-x-1/4 h-[3px] rounded-full bg-[#1AE1EE]" />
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white hover:bg-[#282A30] hover:text-[#1AE1EE] transition-colors"
            >
              <Check className="w-5 h-5" />
            </button>
          </div>

          {/* Active Sheet Content */}
          <div className="flex-1 p-3 sm:p-4 overflow-y-auto">
            {(activeTab === 'voice-filters' || activeTab === 'character-voices') && (
              <FiltersPanel
                lang={lang}
                presetCategory={activeTab === 'character-voices' ? 'human' : 'all'}
                searchOpen={filterSearchOpen}
                onSearchOpenChange={setFilterSearchOpen}
                activeFilterIds={activeFilterIds}
                filterIntensities={filterIntensities}
                effectiveParams={effectiveParams}
                bypassDsp={bypassDsp}
                isPreviewPlaying={isPreviewPlaying}
                savedPresets={savedPresets}
                onToggleFilter={handleSelectExclusiveFilter}
                onChangeIntensity={(id, val) =>
                  setFilterIntensities((prev) => ({ ...prev, [id]: val }))
                }
                onChangeManualParam={(key, val) =>
                  setParamOverrides((prev) => ({ ...prev, [key]: val }))
                }
                onPreviewFilter={handlePreviewFilter}
                onStopPreview={handleStopPreview}
                onToggleBypass={() => setBypassDsp((b) => !b)}
                onClearAllFilters={handleResetToOriginal}
                onSavePreset={async (name) => {
                  const preset: CustomFilterPreset = {
                    id: `preset-${Date.now().toString(36)}`,
                    name,
                    activeFilterIds: activeFilterIds.slice(0, 1),
                    params: { ...effectiveParams, eq: { ...effectiveParams.eq } },
                    createdAt: Date.now(),
                  };
                  await saveFilterPresetLocally(preset);
                  setSavedPresets(await listFilterPresetsLocally());
                  showToast(lang === 'ar' ? `تم حفظ المفضلة: ${name}` : `Saved preset: ${name}`);
                }}
                onApplyPreset={(preset) => {
                  audioEffectManager.stopPreview();
                  const singleId = preset.activeFilterIds[0] ?? null;
                  setActiveFilterIds(singleId ? [singleId] : []);
                  setFilterIntensities(singleId ? { [singleId]: 1 } : {});
                  setManualParams({ ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } });
                  setParamOverrides(preset.params);
                  setBypassDsp(false);
                  audioEffectManager.syncExternalEffect(singleId);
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
                  const singleId = s.activeFilterIds?.[0] ?? null;
                  setActiveFilterIds(singleId ? [singleId] : []);
                  setFilterIntensities(
                    singleId ? { [singleId]: s.filterIntensities?.[singleId] ?? 1 } : {}
                  );
                  if (s.manualParams) setManualParams(s.manualParams);
                  setParamOverrides(s.paramOverrides ?? {});
                  setBypassDsp(false);
                  audioEffectManager.syncExternalEffect(singleId);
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#18191D] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">
              {lang === 'ar' ? 'معاينة الملف قبل الاستيراد' : 'Preview File Before Editing'}
            </h2>

            <div className="text-xs text-slate-400 space-y-1">
              <div className="font-medium text-slate-200 truncate">{pendingFilePreview.file.name}</div>
              <div className="tabular-nums">
                {(pendingFilePreview.file.size / (1024 * 1024)).toFixed(2)} MB
              </div>
            </div>

            {pendingFilePreview.warning === 'mobile-caution' && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-xs text-amber-200">
                {lang === 'ar'
                  ? 'ملف كبير نسبياً: يُنصح بتحريره على الكمبيوتر أو إغلاق التطبيقات الأخرى على الهاتف لتجنب امتلاء الذاكرة.'
                  : 'Large media file: close background tabs on mobile for smooth local processing.'}
              </div>
            )}

            {pendingFilePreview.isVideo ? (
              <video
                src={pendingFilePreview.objectUrl}
                controls
                className="w-full rounded-lg bg-black max-h-56"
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
                className="rounded-xl border border-white/10 bg-[#282A30] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#32353E]"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={confirmImportPendingFile}
                className="rounded-xl bg-[#1AE1EE] px-4 py-2 text-xs font-bold text-[#05080D] hover:bg-[#3CEBF6]"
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
