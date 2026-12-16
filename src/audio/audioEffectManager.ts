import type { DspParams, EqBands, FilterDefinition } from '../types/studio';
import { studioAudioEngine } from './audioEngine';
import { computeEffectiveDspParams, DEFAULT_DSP_PARAMS, DEFAULT_EQ } from './dspMath';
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
  activeEffectId: string | null;
  isPreviewPlaying: boolean;
  previewKind: 'none' | 'filter' | 'sfx';
}

export type PreviewLoader = () => Promise<{ buffer: AudioBuffer; playbackRate: number }>;

export type ParamOverrides = Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> };

/**
 * Central Audio Effect Manager enforcing exclusive single-effect selection,
 * immediate teardown of previous effects, race-free async cancellation on rapid clicks,
 * and clean Audio Graph state resets.
 */
export class AudioEffectManager {
  private activeEffectId: string | null = null;
  private isPreviewPlaying = false;
  private previewKind: 'none' | 'filter' | 'sfx' = 'none';
  private operationSeq = 0;
  private listeners = new Set<(state: EffectManagerState) => void>();
  private engine: EffectEngineAdapter;

  constructor(engine: EffectEngineAdapter = studioAudioEngine) {
    this.engine = engine;
  }

  getState(): EffectManagerState {
    return {
      activeEffectId: this.activeEffectId,
      isPreviewPlaying: this.isPreviewPlaying,
      previewKind: this.previewKind,
    };
  }

  getActiveEffectId(): string | null {
    return this.activeEffectId;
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

  computeParamsForExclusiveEffect(
    effectId: string | null,
    strength = 1,
    manual: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } },
    overrides?: ParamOverrides
  ): DspParams {
    const filter: FilterDefinition | undefined = effectId ? getFilterById(effectId) : undefined;
    const filters = filter ? [filter] : [];
    const intensities = filter ? { [filter.id]: strength } : {};
    return computeEffectiveDspParams(filters, intensities, manual, overrides);
  }

  /**
   * Exclusively selects a single filter/effect, cancelling any previous effect,
   * stopping any running preview (if switching), flushing DSP buffers, and
   * optionally restarting preview with only the new effect.
   */
  async selectExclusiveEffect(
    effectId: string | null,
    options?: {
      strength?: number;
      manual?: DspParams;
      overrides?: ParamOverrides;
      bypass?: boolean;
      stopActivePreview?: boolean;
      autoPlayIfPreviewing?: boolean;
      forcePreview?: boolean;
      previewLoader?: PreviewLoader;
    }
  ): Promise<DspParams> {
    const wasPreviewing = this.isPreviewPlaying && this.previewKind === 'filter';
    const isSwitching = effectId !== this.activeEffectId;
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

    // 3. Replace active effect exclusively (never accumulate multiple effects)
    this.activeEffectId = effectId;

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
      await this.runPreviewInternal(mySeq, options.previewLoader, true, 'filter');
    }

    return nextParams;
  }

  /**
   * Starts preview playback for the currently selected exclusive effect (or dry if null).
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
   * Resets to "Original" (dry natural audio): clears active effect, flushes DSP state,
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

    this.activeEffectId = null;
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
    this.activeEffectId = effectId;
    this.isPreviewPlaying = false;
    this.previewKind = 'none';
    this.emit();
  }
}

export const audioEffectManager = new AudioEffectManager();
