import type {
  ActiveEffectEntry,
  DspParams,
  EffectManagementMode,
  EqBands,
  FilterDefinition,
  StudioPreset,
} from '../types/studio';
import { studioAudioEngine } from './audioEngine';
import {
  computeEffectiveDspParams,
  computeEffectiveParamsFromEntries,
  DEFAULT_DSP_PARAMS,
  DEFAULT_EQ,
} from './dspMath';
import { getFilterById } from './filtersCatalog';

export interface EffectEngineAdapter {
  stopAllPlayback: () => void;
  resetDspState: () => void;
  updateLiveParams: (params: DspParams, bypass: boolean, immediate?: boolean) => void;
  playPreviewBuffer: (
    buffer: AudioBuffer,
    offsetSec?: number,
    useDspGraph?: boolean,
    playbackRate?: number,
    onEnded?: () => void
  ) => Promise<boolean>;
}

export interface EffectManagerState {
  mode: EffectManagementMode;
  activeEffectId: string | null;
  activeEffects: ActiveEffectEntry[];
  isPreviewPlaying: boolean;
  previewKind: 'none' | 'filter' | 'sfx';
}

export type PreviewLoader = () => Promise<{ buffer: AudioBuffer; playbackRate: number }>;

export type ParamOverrides = Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> };

export interface SelectEffectOptions {
  strength?: number;
  manual?: DspParams;
  overrides?: ParamOverrides;
  bypass?: boolean;
  stopActivePreview?: boolean;
  autoPlayIfPreviewing?: boolean;
  forcePreview?: boolean;
  previewLoader?: PreviewLoader;
}

/**
 * Central Audio Effect Manager supporting both:
 * - Exclusive Single-Effect Mode (default): guarantees 1 active effect at a time, immediate teardown of previous effect.
 * - Multi-Effect Rack Mode: allows compatible chains while automatically replacing conflicting effects in the same `exclusiveGroup`.
 * Always guards against rapid-click race conditions and duplicate AudioNodes/sources.
 */
export class AudioEffectManager {
  private mode: EffectManagementMode = 'single';
  private activeEffects: ActiveEffectEntry[] = [];
  private customFilters: FilterDefinition[] = [];
  private isPreviewPlaying = false;
  private previewKind: 'none' | 'filter' | 'sfx' = 'none';
  private operationSeq = 0;
  private listeners = new Set<(state: EffectManagerState) => void>();
  private engine: EffectEngineAdapter;

  constructor(engine: EffectEngineAdapter = studioAudioEngine) {
    this.engine = engine;
  }

  private resolveFilter = (id: string): FilterDefinition | undefined => {
    return getFilterById(id) ?? this.customFilters.find((f) => f.id === id);
  };

  setCustomFilters(filters: FilterDefinition[]): void {
    this.customFilters = filters;
  }

  getMode(): EffectManagementMode {
    return this.mode;
  }

  getActiveEffects(): ActiveEffectEntry[] {
    return this.activeEffects.map((e) => ({ ...e }));
  }

  getState(): EffectManagerState {
    return {
      mode: this.mode,
      activeEffectId: this.getActiveEffectId(),
      activeEffects: this.getActiveEffects(),
      isPreviewPlaying: this.isPreviewPlaying,
      previewKind: this.previewKind,
    };
  }

  getActiveEffectId(): string | null {
    if (this.activeEffects.length === 0) return null;
    return this.activeEffects[this.activeEffects.length - 1].id;
  }

  isPreviewActive(): boolean {
    return this.isPreviewPlaying;
  }

  subscribe(listener: (state: EffectManagerState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  setEffectMode(
    nextMode: EffectManagementMode,
    options?: {
      manual?: DspParams;
      overrides?: ParamOverrides;
      bypass?: boolean;
    }
  ): DspParams {
    this.mode = nextMode;
    if (nextMode === 'single' && this.activeEffects.length > 1) {
      const latest = this.activeEffects[this.activeEffects.length - 1];
      this.activeEffects = [{ ...latest, enabled: true }];
      this.engine.resetDspState();
    }
    const nextParams = this.computeCurrentParams(options?.manual, options?.overrides);
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), true);
    this.emit();
    return nextParams;
  }

  computeParamsForExclusiveEffect(
    effectId: string | null,
    strength = 1,
    manual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } },
    overrides?: ParamOverrides
  ): DspParams {
    const filter: FilterDefinition | undefined = effectId ? this.resolveFilter(effectId) : undefined;
    const filters = filter ? [filter] : [];
    const intensities = filter ? { [filter.id]: strength } : {};
    return computeEffectiveDspParams(filters, intensities, manual, overrides);
  }

  computeCurrentParams(
    manual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } },
    overrides?: ParamOverrides
  ): DspParams {
    return computeEffectiveParamsFromEntries(
      this.activeEffects,
      this.resolveFilter,
      manual,
      overrides
    );
  }

  /**
   * Smart selection respecting current mode:
   * - In `'single'` mode: behaves identically to `selectExclusiveEffect`.
   * - In `'multi'` mode: adds effect to rack, automatically replacing any existing effect in the same `exclusiveGroup`.
   */
  async selectEffect(effectId: string | null, options?: SelectEffectOptions): Promise<DspParams> {
    if (this.mode === 'single' || effectId === null) {
      return this.selectExclusiveEffect(effectId, options);
    }

    const filter = this.resolveFilter(effectId);
    const group = filter?.exclusiveGroup ?? `custom-${effectId}`;
    const existingIdx = this.activeEffects.findIndex((e) => e.id === effectId);
    const conflictIdx = this.activeEffects.findIndex((e) => e.exclusiveGroup === group);
    const wasPreviewing = this.isPreviewPlaying && this.previewKind === 'filter';
    const mySeq = ++this.operationSeq;

    const strength = options?.strength ?? (existingIdx >= 0 ? this.activeEffects[existingIdx].strength : 1);
    const nextEntry: ActiveEffectEntry = {
      id: effectId,
      enabled: true,
      strength,
      exclusiveGroup: group,
    };

    const isSameSingleSelection = existingIdx >= 0 && this.activeEffects[existingIdx].enabled;

    if (existingIdx >= 0) {
      this.activeEffects[existingIdx] = nextEntry;
    } else if (conflictIdx >= 0) {
      // Auto-replace conflicting effect in the same exclusive group
      this.activeEffects[conflictIdx] = nextEntry;
    } else {
      this.activeEffects.push(nextEntry);
    }

    const shouldRestartPreview =
      Boolean(options?.previewLoader) &&
      (Boolean(options?.forcePreview) ||
        (!isSameSingleSelection && wasPreviewing && options?.autoPlayIfPreviewing !== false));

    if (!isSameSingleSelection || options?.forcePreview || options?.stopActivePreview) {
      this.engine.stopAllPlayback();
      this.engine.resetDspState();
      if (!shouldRestartPreview) {
        this.isPreviewPlaying = false;
        this.previewKind = 'none';
      }
    }

    const nextParams = this.computeCurrentParams(options?.manual, options?.overrides);
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), true);
    this.emit();

    if (shouldRestartPreview && options?.previewLoader) {
      await this.runPreviewInternal(mySeq, options.previewLoader, true, 'filter');
    }

    return nextParams;
  }

  /**
   * Exclusively selects a single filter/effect, cancelling any previous effect,
   * stopping any running preview (if switching), flushing DSP buffers, and
   * optionally restarting preview with only the new effect.
   */
  async selectExclusiveEffect(
    effectId: string | null,
    options?: SelectEffectOptions
  ): Promise<DspParams> {
    const wasPreviewing = this.isPreviewPlaying && this.previewKind === 'filter';
    const currentId = this.getActiveEffectId();
    const isSwitching = effectId !== currentId || this.activeEffects.length > 1;
    const mySeq = ++this.operationSeq;

    const shouldRestartPreview =
      Boolean(options?.previewLoader) &&
      (Boolean(options?.forcePreview) || (isSwitching && wasPreviewing && options?.autoPlayIfPreviewing !== false));

    if (isSwitching || options?.forcePreview || options?.stopActivePreview) {
      // 1. Stop previous audio preview immediately
      this.engine.stopAllPlayback();
      // 2. Release & flush delay/reverb tails and AudioWorklet buffers
      this.engine.resetDspState();
      if (!shouldRestartPreview) {
        this.isPreviewPlaying = false;
        this.previewKind = 'none';
      }
    }

    // 3. Replace active effects exclusively
    if (effectId) {
      const filter = this.resolveFilter(effectId);
      this.activeEffects = [
        {
          id: effectId,
          enabled: true,
          strength: options?.strength ?? 1,
          exclusiveGroup: filter?.exclusiveGroup ?? `custom-${effectId}`,
        },
      ];
    } else {
      this.activeEffects = [];
    }

    // 4. Compute & immediately apply ONLY the new effect's DSP parameters
    const nextParams = this.computeParamsForExclusiveEffect(
      effectId,
      options?.strength ?? 1,
      options?.manual,
      options?.overrides
    );
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), true);
    this.emit();

    // 5. Start preview ONLY with the new effect if requested or switching mid-preview
    if (shouldRestartPreview && options?.previewLoader) {
      await this.runPreviewInternal(mySeq, options.previewLoader, effectId !== null && !options.bypass, 'filter');
    }

    return nextParams;
  }

  toggleEffectEnabled(
    effectId: string,
    options?: {
      manual?: DspParams;
      overrides?: ParamOverrides;
      bypass?: boolean;
    }
  ): DspParams {
    const idx = this.activeEffects.findIndex((e) => e.id === effectId);
    if (idx >= 0) {
      this.activeEffects[idx] = {
        ...this.activeEffects[idx],
        enabled: !this.activeEffects[idx].enabled,
      };
      this.engine.resetDspState();
    }
    const nextParams = this.computeCurrentParams(options?.manual, options?.overrides);
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), true);
    this.emit();
    return nextParams;
  }

  setEffectStrength(
    effectId: string,
    strength: number,
    options?: {
      manual?: DspParams;
      overrides?: ParamOverrides;
      bypass?: boolean;
    }
  ): DspParams {
    const idx = this.activeEffects.findIndex((e) => e.id === effectId);
    if (idx >= 0) {
      this.activeEffects[idx] = {
        ...this.activeEffects[idx],
        strength: Math.max(0, Math.min(1.5, strength)),
      };
    }
    const nextParams = this.computeCurrentParams(options?.manual, options?.overrides);
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), false);
    this.emit();
    return nextParams;
  }

  removeEffect(
    effectId: string,
    options?: {
      manual?: DspParams;
      overrides?: ParamOverrides;
      bypass?: boolean;
    }
  ): DspParams {
    this.activeEffects = this.activeEffects.filter((e) => e.id !== effectId);
    this.engine.resetDspState();
    const nextParams = this.computeCurrentParams(options?.manual, options?.overrides);
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), true);
    this.emit();
    return nextParams;
  }

  async applyPreset(
    preset: StudioPreset,
    options?: {
      manual?: DspParams;
      bypass?: boolean;
      forcePreview?: boolean;
      autoPlayIfPreviewing?: boolean;
      previewLoader?: PreviewLoader;
    }
  ): Promise<DspParams> {
    const wasPreviewing = this.isPreviewPlaying && this.previewKind === 'filter';
    const mySeq = ++this.operationSeq;

    const shouldRestartPreview =
      Boolean(options?.previewLoader) &&
      (Boolean(options?.forcePreview) || (wasPreviewing && options?.autoPlayIfPreviewing !== false));

    this.engine.stopAllPlayback();
    this.engine.resetDspState();
    if (!shouldRestartPreview) {
      this.isPreviewPlaying = false;
      this.previewKind = 'none';
    }

    if (preset.filterIds.length > 1) {
      this.mode = 'multi';
    }

    this.activeEffects = preset.filterIds.map((id) => {
      const f = this.resolveFilter(id);
      return {
        id,
        enabled: true,
        strength: 1,
        exclusiveGroup: f?.exclusiveGroup ?? `preset-${id}`,
      };
    });

    const manual = options?.manual ?? { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
    const { eq: presetEq, ...presetScalars } = preset.params;
    const overrides: ParamOverrides = {
      ...presetScalars,
      ...(presetEq ? { eq: presetEq } : {}),
    };

    const nextParams = this.computeCurrentParams(manual, overrides);
    this.engine.updateLiveParams(nextParams, Boolean(options?.bypass), true);
    this.emit();

    if (shouldRestartPreview && options?.previewLoader) {
      await this.runPreviewInternal(mySeq, options.previewLoader, !options.bypass, 'filter');
    }

    return nextParams;
  }

  /**
   * Starts preview playback for the currently selected effect(s) (or dry if empty).
   */
  async startFilterPreview(previewLoader: PreviewLoader, bypass = false): Promise<boolean> {
    const mySeq = ++this.operationSeq;
    this.engine.stopAllPlayback();
    this.engine.resetDspState();
    return this.runPreviewInternal(mySeq, previewLoader, !bypass, 'filter');
  }

  /**
   * Plays a standalone SFX preview exclusively, cancelling any running filter/SFX preview.
   */
  async startSfxPreview(previewLoader: PreviewLoader): Promise<boolean> {
    const mySeq = ++this.operationSeq;
    this.engine.stopAllPlayback();
    this.engine.resetDspState();
    return this.runPreviewInternal(mySeq, previewLoader, false, 'sfx');
  }

  private async runPreviewInternal(
    mySeq: number,
    previewLoader: PreviewLoader,
    useDspGraph: boolean,
    kind: 'filter' | 'sfx'
  ): Promise<boolean> {
    this.isPreviewPlaying = true;
    this.previewKind = kind;
    this.emit();

    try {
      const { buffer, playbackRate } = await previewLoader();
      // Abort if user clicked another filter or stopped preview during async decode
      if (mySeq !== this.operationSeq) {
        return false;
      }

      const started = await this.engine.playPreviewBuffer(
        buffer,
        0,
        useDspGraph,
        playbackRate,
        () => {
          if (mySeq === this.operationSeq) {
            this.isPreviewPlaying = false;
            this.previewKind = 'none';
            this.emit();
          }
        }
      );

      if (!started && mySeq === this.operationSeq) {
        this.isPreviewPlaying = false;
        this.previewKind = 'none';
        this.emit();
      }
      return started;
    } catch (err) {
      if (mySeq === this.operationSeq) {
        this.isPreviewPlaying = false;
        this.previewKind = 'none';
        this.emit();
      }
      throw err;
    }
  }

  /**
   * Stops any active preview playback immediately and flushes DSP tails.
   */
  stopPreview(): void {
    this.operationSeq++;
    this.engine.stopAllPlayback();
    this.engine.resetDspState();
    this.isPreviewPlaying = false;
    this.previewKind = 'none';
    this.emit();
  }

  /**
   * Resets to "Original" (dry natural audio): clears active effects, flushes DSP state,
   * restores neutral parameters, and either stops preview or switches live preview to dry audio.
   */
  async resetToOriginal(options?: {
    keepPreviewPlayingDry?: boolean;
    previewLoader?: PreviewLoader;
  }): Promise<DspParams> {
    const wasPreviewing = this.isPreviewPlaying && this.previewKind === 'filter';
    const mySeq = ++this.operationSeq;

    this.engine.stopAllPlayback();
    this.engine.resetDspState();

    this.activeEffects = [];
    const dryParams: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
    this.engine.updateLiveParams(dryParams, false, true);

    if (wasPreviewing && options?.keepPreviewPlayingDry && options?.previewLoader) {
      this.emit();
      await this.runPreviewInternal(mySeq, options.previewLoader, false, 'filter');
    } else {
      this.isPreviewPlaying = false;
      this.previewKind = 'none';
      this.emit();
    }

    return dryParams;
  }

  /**
   * Syncs external state (e.g. loading a saved project) without side-effecting preview.
   */
  syncExternalEffect(effectId: string | null) {
    this.operationSeq++;
    if (effectId) {
      const f = this.resolveFilter(effectId);
      this.activeEffects = [
        {
          id: effectId,
          enabled: true,
          strength: 1,
          exclusiveGroup: f?.exclusiveGroup ?? `custom-${effectId}`,
        },
      ];
    } else {
      this.activeEffects = [];
    }
    this.isPreviewPlaying = false;
    this.previewKind = 'none';
    this.emit();
  }

  syncExternalEffects(effectIds: string[], intensities?: Record<string, number>) {
    this.operationSeq++;
    if (effectIds.length > 1) {
      this.mode = 'multi';
    }
    this.activeEffects = effectIds.map((id) => {
      const f = this.resolveFilter(id);
      return {
        id,
        enabled: true,
        strength: intensities?.[id] ?? 1,
        exclusiveGroup: f?.exclusiveGroup ?? `custom-${id}`,
      };
    });
    this.isPreviewPlaying = false;
    this.previewKind = 'none';
    this.emit();
  }
}

export const audioEffectManager = new AudioEffectManager();
