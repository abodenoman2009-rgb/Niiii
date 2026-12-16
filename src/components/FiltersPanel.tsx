import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  Bookmark,
  Bot,
  Building2,
  Castle,
  CircleDot,
  Clock,
  Disc,
  Droplets,
  Feather,
  Film,
  Flame,
  Focus,
  Gauge,
  Gem,
  Heart,
  Home,
  Laugh,
  Layers,
  Maximize2,
  Megaphone,
  Mic,
  Moon,
  Music,
  Orbit,
  Phone,
  Play,
  Power,
  Radio,
  RadioTower,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Smile,
  Sparkle,
  Sparkles,
  Speaker,
  Square,
  Sun,
  Target,
  Trash2,
  User,
  UserCheck,
  Volume2,
  VolumeX,
  Wand2,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FILTERS_CATALOG, STUDIO_PRESETS } from '../audio/filtersCatalog';
import { t } from '../i18n/translations';
import type {
  ActiveEffectEntry,
  CustomFilterPreset,
  DspParams,
  EffectManagementMode,
  FilterCategory,
  FilterDefinition,
  Language,
  StudioPreset,
} from '../types/studio';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  Bot,
  Building2,
  Castle,
  CircleDot,
  Clock,
  Disc,
  Droplets,
  Feather,
  Film,
  Flame,
  Focus,
  Gauge,
  Gem,
  Heart,
  Home,
  Laugh,
  Layers,
  Maximize2,
  Megaphone,
  Mic,
  Moon,
  Music,
  Orbit,
  Phone,
  Radio,
  RadioTower,
  Shield,
  ShieldCheck,
  Sliders,
  Smile,
  Sparkle,
  Sparkles,
  Speaker,
  Sun,
  Target,
  User,
  UserCheck,
  Volume2,
  VolumeX,
  Wand2,
  Waves,
  Wind,
  Zap,
};

type DspSliderKey = keyof Omit<DspParams, 'eq' | 'limiterEnabled'>;

const PARAM_LABELS: Record<
  DspSliderKey,
  { ar: string; en: string; min: number; max: number; step: number; unit: string }
> = {
  volume: { ar: 'مستوى الصوت', en: 'Output Volume', min: 0, max: 2, step: 0.05, unit: '%' },
  bass: { ar: 'الترددات المنخفضة (Bass)', en: 'Low (Bass)', min: -12, max: 12, step: 0.5, unit: 'dB' },
  mid: { ar: 'الترددات المتوسطة (Mid)', en: 'Mid', min: -12, max: 12, step: 0.5, unit: 'dB' },
  treble: { ar: 'الترددات العالية (Treble)', en: 'High (Treble)', min: -12, max: 12, step: 0.5, unit: 'dB' },
  pitch: { ar: 'الطبقة الصوتية (Pitch)', en: 'Pitch Shift', min: -12, max: 12, step: 0.5, unit: 'st' },
  speed: { ar: 'السرعة / الزمن', en: 'Speed / Tempo', min: 0.5, max: 2.0, step: 0.05, unit: 'x' },
  voiceClarity: { ar: 'وضوح الصوت', en: 'Vocal Clarity', min: 0, max: 12, step: 0.5, unit: 'dB' },
  noiseReduction: { ar: 'تقليل الضوضاء', en: 'Noise Reduction', min: 0, max: 1, step: 0.05, unit: '%' },
  gateThreshold: { ar: 'عتبة البوابة (Gate)', en: 'Noise Gate', min: 0, max: 1, step: 0.05, unit: '%' },
  deEsser: { ar: 'مخفف الصفير (De-Esser)', en: 'De-Esser', min: 0, max: 1, step: 0.05, unit: '%' },
  autoLeveling: { ar: 'التوازن التلقائي', en: 'Auto Leveling', min: 0, max: 1, step: 0.05, unit: '%' },
  compressorAmount: { ar: 'الضغط الديناميكي', en: 'Compressor', min: 0, max: 1, step: 0.05, unit: '%' },
  exciter: { ar: 'المعزز (Exciter)', en: 'Exciter', min: 0, max: 1, step: 0.05, unit: '%' },
  stereoWidth: { ar: 'اتساع الستيريو', en: 'Stereo Width', min: 0, max: 2, step: 0.05, unit: '%' },
  reverbMix: { ar: 'درجة الريفيرب', en: 'Reverb Mix', min: 0, max: 1, step: 0.05, unit: '%' },
  reverbDecay: { ar: 'امتداد الريفيرب', en: 'Reverb Decay', min: 0.3, max: 3.8, step: 0.1, unit: 's' },
  echoMix: { ar: 'درجة الصدى (Echo)', en: 'Echo Mix', min: 0, max: 1, step: 0.05, unit: '%' },
  echoDelay: { ar: 'زمن التأخير (Delay Time)', en: 'Delay Time', min: 0.04, max: 0.95, step: 0.02, unit: 's' },
  echoFeedback: { ar: 'تكرار الصدى', en: 'Echo Feedback', min: 0, max: 0.78, step: 0.04, unit: '%' },
  chorusMix: { ar: 'نسبة الكورس', en: 'Chorus Mix', min: 0, max: 1, step: 0.05, unit: '%' },
  chorusRate: { ar: 'سرعة الكورس', en: 'Chorus Speed', min: 0.2, max: 6, step: 0.1, unit: 'Hz' },
  flangerMix: { ar: 'عمق الفلانجر', en: 'Flanger Depth', min: 0, max: 1, step: 0.05, unit: '%' },
  flangerRate: { ar: 'سرعة الفلانجر', en: 'Flanger Speed', min: 0.1, max: 4, step: 0.1, unit: 'Hz' },
  phaserMix: { ar: 'عمق الفيزر', en: 'Phaser Depth', min: 0, max: 1, step: 0.05, unit: '%' },
  phaserRate: { ar: 'سرعة الفيزر', en: 'Phaser Speed', min: 0.1, max: 5, step: 0.1, unit: 'Hz' },
  distortion: { ar: 'التشويه / الأوفر درايف', en: 'Drive / Saturation', min: 0, max: 1, step: 0.05, unit: '%' },
  ringModFreq: { ar: 'تردد التضمين', en: 'Mod Frequency', min: 20, max: 800, step: 5, unit: 'Hz' },
  ringModMix: { ar: 'عمق التضمين', en: 'Mod Depth', min: 0, max: 1, step: 0.05, unit: '%' },
  vibratoRate: { ar: 'سرعة الاهتزاز', en: 'Vibrato Speed', min: 0, max: 15, step: 0.5, unit: 'Hz' },
  vibratoDepth: { ar: 'عمق الاهتزاز', en: 'Vibrato Depth', min: 0, max: 1, step: 0.05, unit: '%' },
  tremoloRate: { ar: 'سرعة التريمولو', en: 'Tremolo Speed', min: 0, max: 16, step: 0.5, unit: 'Hz' },
  tremoloDepth: { ar: 'عمق التريمولو', en: 'Tremolo Depth', min: 0, max: 1, step: 0.05, unit: '%' },
  highpassHz: { ar: 'قص التردد المنخفض', en: 'Highpass Cutoff', min: 20, max: 1200, step: 10, unit: 'Hz' },
  lowpassHz: { ar: 'قص التردد العالي', en: 'Lowpass Cutoff', min: 400, max: 20000, step: 100, unit: 'Hz' },
};

const CORE_EFFECT_SLIDER_KEYS: DspSliderKey[] = [
  'volume',
  'bass',
  'mid',
  'treble',
  'speed',
  'reverbMix',
  'echoMix',
  'echoDelay',
];

interface FiltersPanelProps {
  lang: Language;
  presetCategory?: 'all' | 'voice-change';
  searchOpen?: boolean;
  onSearchOpenChange?: (open: boolean) => void;
  effectMode: EffectManagementMode;
  onChangeEffectMode: (mode: EffectManagementMode) => void;
  activeEffects: ActiveEffectEntry[];
  activeStudioPresetId: string | null;
  effectiveParams: DspParams;
  bypassDsp: boolean;
  isPreviewPlaying?: boolean;
  savedPresets: CustomFilterPreset[];
  onSelectFilter: (filterId: string) => void;
  onToggleEffectEnabled: (filterId: string) => void;
  onRemoveEffect: (filterId: string) => void;
  onChangeEffectStrength: (filterId: string, value: number) => void;
  onResetFocusedEffect: (filterId: string) => void;
  onChangeManualParam: (key: DspSliderKey, value: number) => void;
  onPreviewFilter: (filterId: string) => void;
  onStopPreview?: () => void;
  onToggleBypass: () => void;
  onClearAllFilters: () => void;
  onApplyStudioPreset: (preset: StudioPreset) => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: CustomFilterPreset) => void;
  onDeletePreset: (presetId: string) => void;
}

export function FiltersPanel({
  lang,
  presetCategory = 'all',
  searchOpen: controlledSearchOpen,
  onSearchOpenChange,
  effectMode,
  onChangeEffectMode,
  activeEffects,
  activeStudioPresetId,
  effectiveParams,
  bypassDsp,
  isPreviewPlaying = false,
  savedPresets,
  onSelectFilter,
  onToggleEffectEnabled,
  onRemoveEffect,
  onChangeEffectStrength,
  onResetFocusedEffect,
  onChangeManualParam,
  onPreviewFilter,
  onStopPreview,
  onToggleBypass,
  onClearAllFilters,
  onApplyStudioPreset,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
}: FiltersPanelProps) {
  const copy = t(lang);
  const [category, setCategory] = useState<'all' | FilterCategory | 'favorites'>(presetCategory);
  const [localSearchOpen, setLocalSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [presetName, setPresetName] = useState('');
  const [focusedFilterId, setFocusedFilterId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickCustomName, setQuickCustomName] = useState('');

  const isSearchOpen = controlledSearchOpen ?? localSearchOpen;
  const setSearchOpen = (next: boolean) => {
    setLocalSearchOpen(next);
    onSearchOpenChange?.(next);
  };

  useEffect(() => {
    setCategory(presetCategory);
  }, [presetCategory]);

  // Keep focusedFilterId synced with activeEffects
  useEffect(() => {
    if (activeEffects.length === 0) {
      setFocusedFilterId(null);
      setDrawerOpen(false);
      return;
    }
    if (!focusedFilterId || !activeEffects.some((e) => e.id === focusedFilterId)) {
      setFocusedFilterId(activeEffects[activeEffects.length - 1].id);
    }
  }, [activeEffects, focusedFilterId]);

  const filteredList = useMemo(() => {
    if (category === 'favorites') return [];
    const q = search.trim().toLowerCase();
    return FILTERS_CATALOG.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (!q) return true;
      return (
        f.nameAr.toLowerCase().includes(q) ||
        f.nameEn.toLowerCase().includes(q) ||
        f.descriptionAr.toLowerCase().includes(q) ||
        f.descriptionEn.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const activeMap = useMemo(() => {
    const map = new Map<string, ActiveEffectEntry>();
    for (const entry of activeEffects) {
      map.set(entry.id, entry);
    }
    return map;
  }, [activeEffects]);

  const focusedEntry = focusedFilterId ? activeMap.get(focusedFilterId) : activeEffects[0];
  const focusedFilter: FilterDefinition | undefined = focusedEntry
    ? FILTERS_CATALOG.find((f) => f.id === focusedEntry.id)
    : undefined;

  const focusedSliderKeys = useMemo(() => {
    if (!focusedFilter) return [];
    const ordered = new Set<DspSliderKey>([
      ...focusedFilter.adjustableKeys,
      ...CORE_EFFECT_SLIDER_KEYS,
    ]);
    return Array.from(ordered);
  }, [focusedFilter]);

  const handleTileClick = (filter: FilterDefinition) => {
    const existing = activeMap.get(filter.id);
    if (!existing || bypassDsp) {
      onSelectFilter(filter.id);
      setFocusedFilterId(filter.id);
    } else if (focusedFilterId === filter.id) {
      setDrawerOpen((open) => !open);
    } else {
      setFocusedFilterId(filter.id);
      setDrawerOpen(true);
    }
  };

  const isOriginalHighlighted = activeEffects.length === 0 || bypassDsp;

  const categoryCounts = useMemo(
    () => ({
      all: FILTERS_CATALOG.length,
      enhancement: FILTERS_CATALOG.filter((f) => f.category === 'enhancement').length,
      'voice-change': FILTERS_CATALOG.filter((f) => f.category === 'voice-change').length,
      studio: FILTERS_CATALOG.filter((f) => f.category === 'studio').length,
      tone: FILTERS_CATALOG.filter((f) => f.category === 'tone').length,
      effects: FILTERS_CATALOG.filter((f) => f.category === 'effects').length,
    }),
    []
  );

  return (
    <div className="space-y-3">
      {/* Row 1: Single / Multi Mode Switcher + A/B Compare + Category & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          {/* Dual Mode Switcher: Exclusive Single vs Multi-Effect Rack */}
          <div
            role="group"
            aria-label={lang === 'ar' ? 'نظام إدارة المؤثرات' : 'Effect Management Mode'}
            className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#111216] p-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => onChangeEffectMode('single')}
              aria-pressed={effectMode === 'single'}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                effectMode === 'single'
                  ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {copy.singleEffectMode}
            </button>
            <button
              type="button"
              onClick={() => onChangeEffectMode('multi')}
              aria-pressed={effectMode === 'multi'}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                effectMode === 'multi'
                  ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {copy.multiEffectMode}
            </button>
          </div>
        </div>

        {/* Right/End Quick Actions: A/B Compare & Stop All */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleBypass}
            aria-pressed={bypassDsp}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap border ${
              bypassDsp
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#282A30] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E]'
            }`}
          >
            {bypassDsp
              ? lang === 'ar'
                ? 'أصلي A'
                : 'Dry A'
              : lang === 'ar'
                ? 'معدّل B'
                : 'DSP B'}
          </button>

          {activeEffects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearAllFilters();
                setDrawerOpen(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{copy.resetAll}</span>
              <span className="sm:hidden">{lang === 'ar' ? 'إيقاف' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Search Button, Bookmark Favorites, and 5 Studio Categories */}
      <div className="flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar pb-0.5 border-b border-slate-200 dark:border-white/10">
        <button
          type="button"
          aria-label={copy.searchFilters}
          aria-expanded={isSearchOpen}
          onClick={() => setSearchOpen(!isSearchOpen)}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            isSearchOpen || search.trim()
              ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D]'
              : 'bg-slate-100 dark:bg-[#282A30] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E]'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-label={copy.favorites}
          aria-pressed={category === 'favorites'}
          onClick={() => setCategory((prev) => (prev === 'favorites' ? presetCategory : 'favorites'))}
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
            category === 'favorites'
              ? 'bg-cyan-50 dark:bg-[#282A30] text-cyan-700 dark:text-[#1AE1EE] ring-1 ring-cyan-500/50 dark:ring-[#1AE1EE]/60'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#282A30]'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          {savedPresets.length > 0 && (
            <span className="absolute -top-0.5 -end-0.5 h-3.5 min-w-3.5 rounded-full bg-cyan-600 dark:bg-[#1AE1EE] px-1 text-[9px] font-bold text-white dark:text-[#05080D] flex items-center justify-center">
              {savedPresets.length}
            </span>
          )}
        </button>

        <span className="h-4 w-px bg-slate-300 dark:bg-white/15 shrink-0" aria-hidden="true" />

        <div className="flex items-center gap-3 text-xs sm:text-sm font-medium" role="tablist" aria-label="Filter categories">
          {(
            [
              { id: 'all', ar: `الكل (${categoryCounts.all})`, en: `All (${categoryCounts.all})` },
              { id: 'enhancement', ar: `تحسين الصوت (${categoryCounts.enhancement})`, en: `Enhance (${categoryCounts.enhancement})` },
              { id: 'voice-change', ar: `تغيير الصوت (${categoryCounts['voice-change']})`, en: `Voice (${categoryCounts['voice-change']})` },
              { id: 'studio', ar: `الاستوديو (${categoryCounts.studio})`, en: `Studio (${categoryCounts.studio})` },
              { id: 'tone', ar: `الإحساس (${categoryCounts.tone})`, en: `Tone (${categoryCounts.tone})` },
              { id: 'effects', ar: `المؤثرات (${categoryCounts.effects})`, en: `FX (${categoryCounts.effects})` },
            ] as const
          ).map((cat) => {
            const selected = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setCategory(cat.id)}
                className={`py-2 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  selected
                    ? 'border-cyan-600 dark:border-[#1AE1EE] text-slate-900 dark:text-white font-semibold'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {lang === 'ar' ? cat.ar : cat.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Search Input */}
      {isSearchOpen && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={search}
            autoFocus
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchFilters}
            aria-label={copy.searchFilters}
            className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#282A30] py-2 ps-9 pe-9 text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-600 dark:focus:border-[#1AE1EE] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute top-1/2 -translate-y-1/2 end-2.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Row 3: 10 One-Click Pro Studio Presets Strip */}
      {category !== 'favorites' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-[#1AE1EE]" />
              {copy.presetTemplates}
            </span>
            <span className="tabular-nums text-[10px] opacity-75">
              {STUDIO_PRESETS.length} {lang === 'ar' ? 'قوالب' : 'presets'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {STUDIO_PRESETS.map((preset) => {
              const isSelected = activeStudioPresetId === preset.id && !bypassDsp;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={lang === 'ar' ? preset.descriptionAr : preset.descriptionEn}
                  onClick={() => {
                    onApplyStudioPreset(preset);
                    if (preset.filterIds[0]) setFocusedFilterId(preset.filterIds[0]);
                  }}
                  className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap ${
                    isSelected
                      ? 'border-cyan-600 dark:border-[#1AE1EE] bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D]'
                      : 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#22242A] text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 dark:hover:border-[#1AE1EE]/40'
                  }`}
                >
                  {lang === 'ar' ? preset.nameAr : preset.nameEn}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Row 4: Dedicated Active Effects Rack Panel (Always manages & prevents hidden conflicts) */}
      {activeEffects.length > 0 && (
        <div className="rounded-xl bg-cyan-50/70 dark:bg-[#22242A] px-2.5 py-2 border border-cyan-500/35 dark:border-[#1AE1EE]/30 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">
              <span>{copy.activeEffectsTitle}</span>
              <span className="tabular-nums rounded-md bg-cyan-600/15 dark:bg-[#1AE1EE]/15 px-1.5 py-0.5 text-[10px] text-cyan-800 dark:text-[#1AE1EE]">
                {activeEffects.filter((e) => e.enabled).length} / {activeEffects.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (isPreviewPlaying && onStopPreview) {
                    onStopPreview();
                  } else if (focusedFilter) {
                    onPreviewFilter(focusedFilter.id);
                  } else if (activeEffects[0]) {
                    onPreviewFilter(activeEffects[0].id);
                  }
                }}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  isPreviewPlaying
                    ? 'bg-amber-400 text-[#05080D] hover:bg-amber-300'
                    : 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6]'
                }`}
              >
                {isPreviewPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>{copy.stop}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>{copy.preview}</span>
                  </>
                )}
              </button>

              {focusedFilter && (
                <button
                  type="button"
                  onClick={() => setDrawerOpen((o) => !o)}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    drawerOpen
                      ? 'border-cyan-600 dark:border-[#1AE1EE] bg-cyan-600/15 dark:bg-[#1AE1EE]/20 text-cyan-800 dark:text-[#1AE1EE]'
                      : 'border-slate-300 dark:border-white/10 bg-white dark:bg-[#282A30] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{lang === 'ar' ? 'لوحة المؤثر' : 'Controls'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeEffects.map((entry) => {
              const def = FILTERS_CATALOG.find((f) => f.id === entry.id);
              if (!def) return null;
              const isFocused = focusedFilter?.id === entry.id;
              return (
                <div
                  key={entry.id}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-all ${
                    entry.enabled
                      ? isFocused
                        ? 'border-cyan-600 dark:border-[#1AE1EE] bg-white dark:bg-[#282A30] text-slate-900 dark:text-white shadow-xs'
                        : 'border-slate-300 dark:border-white/15 bg-white dark:bg-[#282A30] text-slate-800 dark:text-slate-200'
                      : 'border-slate-200 dark:border-white/5 bg-slate-200/70 dark:bg-[#18191D] text-slate-400 line-through'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={entry.enabled ? `Disable ${def.nameEn}` : `Enable ${def.nameEn}`}
                    aria-pressed={entry.enabled}
                    onClick={() => onToggleEffectEnabled(entry.id)}
                    className={`rounded p-0.5 transition-colors ${
                      entry.enabled
                        ? 'text-cyan-600 dark:text-[#1AE1EE] hover:bg-cyan-500/15'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedFilterId(entry.id);
                      setDrawerOpen(true);
                    }}
                    className="hover:underline"
                  >
                    {lang === 'ar' ? def.nameAr : def.nameEn}
                  </button>
                  <span dir="ltr" className="tabular-nums text-[10px] opacity-70">
                    {Math.round(entry.strength * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${def.nameEn}`}
                    onClick={() => onRemoveEffect(entry.id)}
                    className="rounded p-0.5 opacity-70 hover:opacity-100 hover:text-red-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Row 5: Comprehensive Per-Effect Control Panel Drawer */}
      {drawerOpen && focusedFilter && focusedEntry && (
        <div className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#22242A] p-3.5 space-y-3 shadow-sm dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-white/10">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {lang === 'ar' ? focusedFilter.nameAr : focusedFilter.nameEn}
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ar' ? focusedFilter.nameEn : focusedFilter.nameAr}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                {lang === 'ar' ? focusedFilter.descriptionAr : focusedFilter.descriptionEn}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleEffectEnabled(focusedFilter.id)}
                aria-pressed={focusedEntry.enabled}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  focusedEntry.enabled
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                    : 'bg-slate-200 dark:bg-[#282A30] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>
                  {focusedEntry.enabled
                    ? lang === 'ar'
                      ? 'مفعّل'
                      : 'On'
                    : lang === 'ar'
                      ? 'متوقف'
                      : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onResetFocusedEffect(focusedFilter.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-[#282A30] px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#32353E]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{copy.resetEffect}</span>
              </button>

              <button
                type="button"
                onClick={() => onRemoveEffect(focusedFilter.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <X className="w-3 h-3" />
                <span>{lang === 'ar' ? 'إزالة' : 'Remove'}</span>
              </button>

              <button
                type="button"
                aria-label="Collapse parameters"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#282A30]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Strength (0% - 100%+) + Full Per-Effect DSP Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="focused-filter-intensity" className="text-slate-800 dark:text-slate-200 font-semibold">
                  {lang === 'ar' ? 'قوة التأثير' : 'Effect Strength'}
                </label>
                <span dir="ltr" className="tabular-nums font-semibold text-cyan-700 dark:text-[#1AE1EE]">
                  {Math.round(focusedEntry.strength * 100)}%
                </span>
              </div>
              <input
                id="focused-filter-intensity"
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={focusedEntry.strength}
                onChange={(e) => onChangeEffectStrength(focusedFilter.id, Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>

            {focusedSliderKeys.map((key) => {
              const meta = PARAM_LABELS[key];
              if (!meta) return null;
              const val = effectiveParams[key] as number;
              const displayVal =
                meta.unit === '%'
                  ? `${Math.round(val * 100)}%`
                  : meta.unit === 'x'
                    ? `${val.toFixed(2)}x`
                    : `${val.toFixed(1)} ${meta.unit}`;

              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor={`filter-param-${key}`} className="text-slate-700 dark:text-slate-200 font-medium truncate">
                      {lang === 'ar' ? meta.ar : meta.en}
                    </label>
                    <span dir="ltr" className="tabular-nums font-medium text-cyan-700 dark:text-[#1AE1EE] shrink-0">
                      {displayVal}
                    </span>
                  </div>
                  <input
                    id={`filter-param-${key}`}
                    type="range"
                    min={meta.min}
                    max={meta.max}
                    step={meta.step}
                    value={val}
                    onChange={(e) => onChangeManualParam(key, Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
              );
            })}
          </div>

          {/* Inline Save as Custom Filter Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = quickCustomName.trim();
              if (!trimmed) return;
              onSavePreset(trimmed);
              setQuickCustomName('');
            }}
            className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/10"
          >
            <input
              type="text"
              value={quickCustomName}
              onChange={(e) => setQuickCustomName(e.target.value)}
              placeholder={lang === 'ar' ? 'احفظ الإعداد كفلتر مخصص...' : 'Save settings as custom filter...'}
              className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-3 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-600 dark:focus:border-[#1AE1EE] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!quickCustomName.trim()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] px-3 py-1.5 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] disabled:opacity-40 whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{copy.saveFavorite}</span>
            </button>
          </form>
        </div>
      )}

      {/* Row 6: Main Content — Favorites View OR Complete Filters Grid */}
      {category === 'favorites' ? (
        <div className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!presetName.trim()) return;
              onSavePreset(presetName.trim());
              setPresetName('');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder={
                lang === 'ar' ? 'اسم الفلتر المخصص لحفظ الإعدادات الحالية...' : 'Custom filter name...'
              }
              aria-label={lang === 'ar' ? 'اسم الفلتر المخصص' : 'Custom filter name'}
              className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#282A30] px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-600 dark:focus:border-[#1AE1EE] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!presetName.trim()}
              className="inline-flex min-h-[42px] sm:min-h-0 items-center gap-1.5 rounded-xl bg-cyan-600 dark:bg-[#1AE1EE] px-3.5 py-2 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{copy.saveFavorite}</span>
            </button>
          </form>

          {savedPresets.length === 0 ? (
            <div className="rounded-xl bg-slate-100 dark:bg-[#282A30]/70 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'لا توجد فلاتر مخصصة محفوظة بعد. فعّل مؤثراتك ثم احفظها هنا للرجوع السريع.'
                : 'No custom filters saved yet. Activate filters and save your configuration above.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {savedPresets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#282A30] p-3 border border-slate-200 dark:border-white/10"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{preset.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {preset.activeFilterIds.length} {lang === 'ar' ? 'مؤثرات مدمجة' : 'combined effects'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] px-2.5 py-1.5 text-[11px] font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6]"
                    >
                      {lang === 'ar' ? 'تطبيق' : 'Apply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="rounded-lg bg-slate-100 dark:bg-[#18191D] p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-3 min-[380px]:grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-1.5 sm:gap-2">
          {/* Tile 0: Original / Bypass */}
          <button
            type="button"
            onClick={() => {
              onClearAllFilters();
              setDrawerOpen(false);
            }}
            aria-pressed={isOriginalHighlighted}
            className={`aspect-square rounded-xl bg-slate-100 dark:bg-[#282A30] hover:bg-slate-200 dark:hover:bg-[#32353E] flex flex-col items-center justify-center p-2 transition-all ${
              isOriginalHighlighted
                ? 'border-2 border-cyan-600 dark:border-[#1AE1EE] shadow-[0_0_12px_rgba(8,145,178,0.28)] dark:shadow-[0_0_14px_rgba(26,225,238,0.45)]'
                : 'border border-slate-200 dark:border-white/5'
            }`}
          >
            <span className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'أصلي' : 'Original'}
            </span>
          </button>

          {/* 69 Real DSP Filter & Effect Tiles */}
          {filteredList.map((filter) => {
            const entry = activeMap.get(filter.id);
            const isActive = Boolean(entry && entry.enabled && !bypassDsp);
            const isPausedInRack = Boolean(entry && !entry.enabled);
            const IconComp = ICON_MAP[filter.iconName] ?? Sliders;

            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={isActive}
                title={`${filter.nameAr} — ${filter.nameEn}`}
                onClick={() => handleTileClick(filter)}
                className={`group relative aspect-square rounded-xl bg-slate-100 dark:bg-[#282A30] hover:bg-slate-200 dark:hover:bg-[#32353E] flex flex-col items-center justify-center p-2 transition-all overflow-hidden ${
                  isActive
                    ? 'border-2 border-cyan-600 dark:border-[#1AE1EE] shadow-[0_0_12px_rgba(8,145,178,0.28)] dark:shadow-[0_0_14px_rgba(26,225,238,0.45)]'
                    : isPausedInRack
                      ? 'border border-dashed border-amber-500/60'
                      : 'border border-slate-200 dark:border-white/5'
                }`}
              >
                <div
                  className={`flex flex-col items-center justify-center gap-1 transition-opacity ${
                    isActive ? 'opacity-20' : 'opacity-100'
                  }`}
                >
                  <IconComp
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-cyan-700 dark:text-[#1AE1EE]'
                        : 'text-slate-500 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-[#1AE1EE]'
                    }`}
                  />
                  <span className="text-[11px] sm:text-xs font-medium text-slate-900 dark:text-slate-100 leading-tight text-center line-clamp-2">
                    {lang === 'ar' ? filter.nameAr : filter.nameEn}
                  </span>
                </div>

                {/* Centered cyan SlidersHorizontal icon overlay on active tile */}
                {isActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 pointer-events-none">
                    <SlidersHorizontal className="w-5 h-5 text-cyan-700 dark:text-[#1AE1EE] drop-shadow" />
                    <span className="text-[10px] font-bold text-slate-900 dark:text-white leading-tight line-clamp-1 px-1">
                      {lang === 'ar' ? filter.nameAr : filter.nameEn}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
