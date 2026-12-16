import type { DspParams, TimelineClip, TimelineTrack } from '../types/studio';
import {
  clamp,
  createDistortionCurve,
  DEFAULT_DSP_PARAMS,
  generateImpulseResponseSamples,
} from './dspMath';

interface DspGraph {
  ctx: BaseAudioContext;
  input: GainNode;
  output: GainNode;
  workletNode: AudioWorkletNode | null;
  highpass: BiquadFilterNode;
  lowpass: BiquadFilterNode;
  bassShelf: BiquadFilterNode;
  midPeak: BiquadFilterNode;
  trebleShelf: BiquadFilterNode;
  clarityPeak: BiquadFilterNode;
  eq60: BiquadFilterNode;
  eq250: BiquadFilterNode;
  eq1k: BiquadFilterNode;
  eq4k: BiquadFilterNode;
  eq12k: BiquadFilterNode;
  waveShaper: WaveShaperNode;
  compressor: DynamicsCompressorNode;
  limiter: DynamicsCompressorNode;
  dryGain: GainNode;
  echoDelayNode: DelayNode;
  echoFeedbackGain: GainNode;
  echoWetGain: GainNode;
  chorusDelay: DelayNode;
  chorusLfo: OscillatorNode;
  chorusLfoGain: GainNode;
  chorusWetGain: GainNode;
  flangerDelay: DelayNode;
  flangerFeedbackGain: GainNode;
  flangerLfo: OscillatorNode;
  flangerLfoGain: GainNode;
  flangerWetGain: GainNode;
  phaserStages: BiquadFilterNode[];
  phaserLfo: OscillatorNode;
  phaserLfoGain: GainNode;
  phaserWetGain: GainNode;
  convolver: ConvolverNode;
  reverbWetGain: GainNode;
  masterGain: GainNode;
  bypassDryGain: GainNode;
  processedWetGain: GainNode;
  lastDecay: number;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private initPromise: Promise<AudioContext> | null = null;
  private workletReady = false;
  private liveGraph: DspGraph | null = null;
  private analyser: AnalyserNode | null = null;
  private activeSources: Array<{
    id: number;
    stop: () => void;
    disconnect: () => void;
    setPlaybackRate?: (rate: number) => void;
  }> = [];
  private nextSourceId = 1;
  private playbackGeneration = 0;
  private decodedBufferCache = new Map<string, AudioBuffer>();
  private currentParams: DspParams = { ...DEFAULT_DSP_PARAMS };
  private isBypassed = false;

  async ensureContext(): Promise<AudioContext> {
    if (this.ctx && this.liveGraph) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return this.ctx;
    }

    if (this.initPromise) {
      const ctx = await this.initPromise;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      return ctx;
    }

    this.initPromise = (async () => {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (!this.workletReady && this.ctx.audioWorklet) {
        try {
          await this.ctx.audioWorklet.addModule('/worklets/dsp-processor.js');
          this.workletReady = true;
        } catch (err) {
          console.warn('AudioWorklet fallback active:', err);
        }
      }
      if (!this.liveGraph) {
        this.liveGraph = await this.createDspGraph(this.ctx, true);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0.78;
        this.liveGraph.output.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.applyParamsToGraph(this.liveGraph, this.currentParams, this.isBypassed, true);
      }
      return this.ctx;
    })();

    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private async createDspGraph(ctx: BaseAudioContext, _isRealtime: boolean): Promise<DspGraph> {
    const input = ctx.createGain();
    const output = ctx.createGain();

    const bypassDryGain = ctx.createGain();
    const processedWetGain = ctx.createGain();
    bypassDryGain.gain.value = 0;
    processedWetGain.gain.value = 1;

    input.connect(bypassDryGain);
    bypassDryGain.connect(output);

    let workletNode: AudioWorkletNode | null = null;
    if (typeof AudioWorkletNode !== 'undefined') {
      try {
        workletNode = new AudioWorkletNode(ctx, 'studio-dsp-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
      } catch {
        workletNode = null;
      }
    }

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 20;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 20000;

    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = 115;

    const midPeak = ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = 1050;
    midPeak.Q.value = 0.85;

    const trebleShelf = ctx.createBiquadFilter();
    trebleShelf.type = 'highshelf';
    trebleShelf.frequency.value = 5200;

    const clarityPeak = ctx.createBiquadFilter();
    clarityPeak.type = 'peaking';
    clarityPeak.frequency.value = 3100;
    clarityPeak.Q.value = 1.25;

    const makeEq = (freq: number) => {
      const node = ctx.createBiquadFilter();
      node.type = 'peaking';
      node.frequency.value = freq;
      node.Q.value = 1.1;
      return node;
    };

    const eq60 = makeEq(60);
    const eq250 = makeEq(250);
    const eq1k = makeEq(1000);
    const eq4k = makeEq(4000);
    const eq12k = makeEq(12000);

    const waveShaper = ctx.createWaveShaper();
    waveShaper.curve = createDistortionCurve(0);
    waveShaper.oversample = '2x';

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.ratio.value = 1;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.18;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.ratio.value = 1;
    limiter.attack.value = 0.0015;
    limiter.release.value = 0.055;

    // Chain series core
    const firstStage: AudioNode = workletNode ?? highpass;
    input.connect(firstStage);
    if (workletNode) {
      workletNode.connect(highpass);
    }

    highpass.connect(lowpass);
    lowpass.connect(bassShelf);
    bassShelf.connect(midPeak);
    midPeak.connect(trebleShelf);
    trebleShelf.connect(clarityPeak);
    clarityPeak.connect(eq60);
    eq60.connect(eq250);
    eq250.connect(eq1k);
    eq1k.connect(eq4k);
    eq4k.connect(eq12k);
    eq12k.connect(waveShaper);
    waveShaper.connect(compressor);

    // Parallel spatial & modulation sends after compressor
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;

    // 1. Echo / Delay send
    const echoDelayNode = ctx.createDelay(1.5);
    echoDelayNode.delayTime.value = 0.28;
    const echoFeedbackGain = ctx.createGain();
    echoFeedbackGain.gain.value = 0.3;
    const echoWetGain = ctx.createGain();
    echoWetGain.gain.value = 0;

    echoDelayNode.connect(echoFeedbackGain);
    echoFeedbackGain.connect(echoDelayNode);
    echoDelayNode.connect(echoWetGain);

    // 2. Chorus send
    const chorusDelay = ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.018;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 1.4;
    const chorusLfoGain = ctx.createGain();
    chorusLfoGain.gain.value = 0.004;
    const chorusWetGain = ctx.createGain();
    chorusWetGain.gain.value = 0;

    chorusLfo.connect(chorusLfoGain);
    chorusLfoGain.connect(chorusDelay.delayTime);
    chorusDelay.connect(chorusWetGain);
    chorusLfo.start(0);

    // 3. Flanger send (short 1-6ms comb delay with feedback)
    const flangerDelay = ctx.createDelay(0.05);
    flangerDelay.delayTime.value = 0.0032;
    const flangerFeedbackGain = ctx.createGain();
    flangerFeedbackGain.gain.value = 0.52;
    const flangerLfo = ctx.createOscillator();
    flangerLfo.type = 'sine';
    flangerLfo.frequency.value = 0.45;
    const flangerLfoGain = ctx.createGain();
    flangerLfoGain.gain.value = 0;
    const flangerWetGain = ctx.createGain();
    flangerWetGain.gain.value = 0;

    flangerLfo.connect(flangerLfoGain);
    flangerLfoGain.connect(flangerDelay.delayTime);
    flangerDelay.connect(flangerFeedbackGain);
    flangerFeedbackGain.connect(flangerDelay);
    flangerDelay.connect(flangerWetGain);
    flangerLfo.start(0);

    // 4. 4-Stage Phaser send
    const phaserStages: BiquadFilterNode[] = [360, 720, 1440, 2880].map((freq) => {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = freq;
      ap.Q.value = 1.2;
      return ap;
    });
    for (let i = 0; i < phaserStages.length - 1; i++) {
      phaserStages[i].connect(phaserStages[i + 1]);
    }
    const phaserLfo = ctx.createOscillator();
    phaserLfo.type = 'sine';
    phaserLfo.frequency.value = 0.7;
    const phaserLfoGain = ctx.createGain();
    phaserLfoGain.gain.value = 0;
    const phaserWetGain = ctx.createGain();
    phaserWetGain.gain.value = 0;

    for (const stage of phaserStages) {
      phaserLfo.connect(phaserLfoGain);
      phaserLfoGain.connect(stage.frequency);
    }
    phaserStages[phaserStages.length - 1].connect(phaserWetGain);
    phaserLfo.start(0);

    // 5. Convolution Reverb send
    const convolver = ctx.createConvolver();
    const reverbWetGain = ctx.createGain();
    reverbWetGain.gain.value = 0;
    const [irL, irR] = generateImpulseResponseSamples(ctx.sampleRate, 1.4, 2.4);
    const irBuf = ctx.createBuffer(2, irL.length, ctx.sampleRate);
    irBuf.copyToChannel(new Float32Array(irL), 0);
    irBuf.copyToChannel(new Float32Array(irR), 1);
    convolver.buffer = irBuf;
    convolver.connect(reverbWetGain);

    compressor.connect(dryGain);
    compressor.connect(echoDelayNode);
    compressor.connect(chorusDelay);
    compressor.connect(flangerDelay);
    compressor.connect(phaserStages[0]);
    compressor.connect(convolver);

    const masterGain = ctx.createGain();
    dryGain.connect(limiter);
    echoWetGain.connect(limiter);
    chorusWetGain.connect(limiter);
    flangerWetGain.connect(limiter);
    phaserWetGain.connect(limiter);
    reverbWetGain.connect(limiter);
    limiter.connect(masterGain);
    masterGain.connect(processedWetGain);
    processedWetGain.connect(output);

    return {
      ctx,
      input,
      output,
      workletNode,
      highpass,
      lowpass,
      bassShelf,
      midPeak,
      trebleShelf,
      clarityPeak,
      eq60,
      eq250,
      eq1k,
      eq4k,
      eq12k,
      waveShaper,
      compressor,
      limiter,
      dryGain,
      echoDelayNode,
      echoFeedbackGain,
      echoWetGain,
      chorusDelay,
      chorusLfo,
      chorusLfoGain,
      chorusWetGain,
      flangerDelay,
      flangerFeedbackGain,
      flangerLfo,
      flangerLfoGain,
      flangerWetGain,
      phaserStages,
      phaserLfo,
      phaserLfoGain,
      phaserWetGain,
      convolver,
      reverbWetGain,
      masterGain,
      bypassDryGain,
      processedWetGain,
      lastDecay: 1.4,
    };
  }

  private applyParamsToGraph(
    graph: DspGraph,
    params: DspParams,
    bypass: boolean,
    immediate = false
  ) {
    const now = graph.ctx.currentTime;
    const setSmooth = (param: AudioParam, val: number) => {
      try {
        if (immediate) {
          param.cancelScheduledValues(now);
          param.setValueAtTime(val, now);
        } else {
          param.setTargetAtTime(val, now, 0.015);
        }
      } catch {
        param.value = val;
      }
    };

    setSmooth(graph.bypassDryGain.gain, bypass ? 1 : 0);
    setSmooth(graph.processedWetGain.gain, bypass ? 0 : 1);

    if (graph.workletNode) {
      const pMap = graph.workletNode.parameters;
      const setWp = (name: string, val: number) => {
        const param = pMap.get(name);
        if (param) setSmooth(param, val);
      };
      setWp('pitchSemitones', params.pitch);
      setWp('noiseReduction', params.noiseReduction);
      setWp('gateThreshold', params.gateThreshold ?? 0);
      setWp('deEsser', params.deEsser ?? 0);
      setWp('autoLeveling', params.autoLeveling ?? 0);
      setWp('exciter', params.exciter ?? 0);
      setWp('ringModFreq', params.ringModFreq);
      setWp('ringModMix', params.ringModMix);
      setWp('drive', params.distortion);
      setWp('vibratoRate', params.vibratoRate);
      setWp('vibratoDepth', params.vibratoDepth);
      setWp('tremoloRate', params.tremoloRate ?? 0);
      setWp('tremoloDepth', params.tremoloDepth ?? 0);
      setWp('stereoWidth', params.stereoWidth ?? 1);
      setWp('bypass', bypass ? 1 : 0);
    }

    setSmooth(graph.highpass.frequency, clamp(params.highpassHz, 20, 1200));
    setSmooth(graph.lowpass.frequency, clamp(params.lowpassHz, 350, 20000));
    setSmooth(graph.bassShelf.gain, clamp(params.bass, -12, 12));
    setSmooth(graph.midPeak.gain, clamp(params.mid ?? 0, -12, 12));
    setSmooth(graph.trebleShelf.gain, clamp(params.treble, -12, 12));
    setSmooth(graph.clarityPeak.gain, clamp(params.voiceClarity, 0, 12));

    setSmooth(graph.eq60.gain, clamp(params.eq.hz60, -12, 12));
    setSmooth(graph.eq250.gain, clamp(params.eq.hz250, -12, 12));
    setSmooth(graph.eq1k.gain, clamp(params.eq.hz1k, -12, 12));
    setSmooth(graph.eq4k.gain, clamp(params.eq.hz4k, -12, 12));
    setSmooth(graph.eq12k.gain, clamp(params.eq.hz12k, -12, 12));

    graph.waveShaper.curve = createDistortionCurve(params.distortion);

    const compAmt = clamp(params.compressorAmount, 0, 1);
    setSmooth(graph.compressor.threshold, -6 - compAmt * 26);
    setSmooth(graph.compressor.ratio, 1 + compAmt * 11);

    if (params.limiterEnabled) {
      setSmooth(graph.limiter.threshold, -1.2);
      setSmooth(graph.limiter.ratio, 20);
    } else {
      setSmooth(graph.limiter.threshold, 0);
      setSmooth(graph.limiter.ratio, 1);
    }

    setSmooth(graph.echoDelayNode.delayTime, clamp(params.echoDelay, 0.04, 1.0));
    setSmooth(graph.echoFeedbackGain.gain, clamp(params.echoFeedback, 0, 0.78));
    setSmooth(graph.echoWetGain.gain, clamp(params.echoMix, 0, 1));

    setSmooth(graph.chorusLfo.frequency, clamp(params.chorusRate, 0.2, 6));
    setSmooth(graph.chorusLfoGain.gain, params.chorusMix > 0.01 ? 0.005 : 0);
    setSmooth(graph.chorusWetGain.gain, clamp(params.chorusMix, 0, 1));

    const flangerMix = clamp(params.flangerMix ?? 0, 0, 1);
    setSmooth(graph.flangerLfo.frequency, clamp(params.flangerRate ?? 0.45, 0.1, 4));
    setSmooth(graph.flangerLfoGain.gain, flangerMix > 0.01 ? 0.0022 : 0);
    setSmooth(graph.flangerFeedbackGain.gain, flangerMix > 0.01 ? 0.52 : 0);
    setSmooth(graph.flangerWetGain.gain, flangerMix * 0.75);

    const phaserMix = clamp(params.phaserMix ?? 0, 0, 1);
    setSmooth(graph.phaserLfo.frequency, clamp(params.phaserRate ?? 0.7, 0.1, 5));
    setSmooth(graph.phaserLfoGain.gain, phaserMix > 0.01 ? 450 : 0);
    setSmooth(graph.phaserWetGain.gain, phaserMix * 0.85);

    if (Math.abs(graph.lastDecay - params.reverbDecay) > 0.15) {
      graph.lastDecay = params.reverbDecay;
      const [irL, irR] = generateImpulseResponseSamples(
        graph.ctx.sampleRate,
        clamp(params.reverbDecay, 0.3, 3.8),
        2.3
      );
      const irBuf = graph.ctx.createBuffer(2, irL.length, graph.ctx.sampleRate);
      irBuf.copyToChannel(new Float32Array(irL), 0);
      irBuf.copyToChannel(new Float32Array(irR), 1);
      graph.convolver.buffer = irBuf;
    }
    setSmooth(graph.reverbWetGain.gain, clamp(params.reverbMix, 0, 1));
    setSmooth(graph.masterGain.gain, clamp(params.volume, 0, 2));
  }

  updateLiveParams(params: DspParams, bypass: boolean, immediate = false) {
    this.currentParams = params;
    this.isBypassed = bypass;
    if (this.liveGraph) {
      this.applyParamsToGraph(this.liveGraph, params, bypass, immediate);
    }
    const safeRate = clamp(params.speed, 0.5, 2.0);
    for (const src of this.activeSources) {
      src.setPlaybackRate?.(safeRate);
    }
  }

  /**
   * Immediately flushes Worklet delay/pitch ring buffers and delay/reverb/flanger/phaser feedback tails
   * so switching effects produces zero audio bleed from the previous effect.
   */
  resetDspState() {
    if (!this.liveGraph) return;
    const g = this.liveGraph;
    const now = g.ctx.currentTime;
    try {
      g.workletNode?.port.postMessage({ type: 'reset' });
    } catch {
      // ignore if worklet not active
    }
    try {
      for (const param of [
        g.echoFeedbackGain.gain,
        g.echoWetGain.gain,
        g.reverbWetGain.gain,
        g.chorusWetGain.gain,
        g.flangerFeedbackGain.gain,
        g.flangerWetGain.gain,
        g.phaserWetGain.gain,
      ]) {
        param.cancelScheduledValues(now);
        param.setValueAtTime(0, now);
      }
    } catch {
      // ignore
    }
  }

  async decodeBlob(assetId: string, blob: Blob): Promise<AudioBuffer> {
    const cached = this.decodedBufferCache.get(assetId);
    if (cached) return cached;
    const ctx = await this.ensureContext();
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    this.decodedBufferCache.set(assetId, audioBuffer);
    return audioBuffer;
  }

  evictDecodedAsset(assetId: string) {
    this.decodedBufferCache.delete(assetId);
  }

  stopAllPlayback() {
    this.playbackGeneration++;
    const sources = this.activeSources;
    this.activeSources = [];
    for (const src of sources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
  }

  hasActiveSources(): boolean {
    return this.activeSources.length > 0;
  }

  /**
   * Plays a single AudioBuffer snippet (e.g. SFX preview or filter preview) through the live DSP graph.
   * Uses a generation token so rapid consecutive calls cancel older pending starts cleanly.
   */
  async playPreviewBuffer(
    buffer: AudioBuffer,
    offsetSec = 0,
    useDspGraph = true,
    playbackRate = 1,
    onEnded?: () => void
  ): Promise<boolean> {
    this.stopAllPlayback();
    const myGen = this.playbackGeneration;
    const ctx = await this.ensureContext();
    if (myGen !== this.playbackGeneration) {
      return false;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = clamp(playbackRate, 0.5, 2.0);

    if (useDspGraph && this.liveGraph) {
      source.connect(this.liveGraph.input);
    } else if (this.analyser) {
      source.connect(this.analyser);
    } else {
      source.connect(ctx.destination);
    }

    const sourceId = this.nextSourceId++;
    const cleanup = () => {
      try {
        source.disconnect();
      } catch {
        // ignore
      }
      const idx = this.activeSources.findIndex((s) => s.id === sourceId);
      if (idx >= 0) {
        this.activeSources.splice(idx, 1);
      }
    };

    source.onended = () => {
      cleanup();
      if (myGen === this.playbackGeneration) {
        onEnded?.();
      }
    };

    this.activeSources.push({
      id: sourceId,
      stop: () => source.stop(),
      disconnect: () => source.disconnect(),
      setPlaybackRate: (rate: number) => {
        try {
          source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.02);
        } catch {
          source.playbackRate.value = rate;
        }
      },
    });

    source.start(0, clamp(offsetSec, 0, Math.max(0, buffer.duration - 0.05)));
    return true;
  }

  /**
   * Schedules multi-track timeline playback starting from `playheadSec`.
   */
  async playTimeline(
    tracks: TimelineTrack[],
    clips: TimelineClip[],
    getBuffer: (assetId: string) => AudioBuffer | undefined,
    playheadSec: number,
    speed: number,
    skipVideoAudioIfHtmlVideoHandlesIt = false
  ): Promise<void> {
    this.stopAllPlayback();
    const myGen = this.playbackGeneration;
    const ctx = await this.ensureContext();
    if (myGen !== this.playbackGeneration) return;

    const anySolo = tracks.some((t) => t.solo);
    const now = ctx.currentTime + 0.03;
    const safeSpeed = clamp(speed, 0.5, 2.0);

    for (const track of tracks) {
      if (track.type === 'video' && skipVideoAudioIfHtmlVideoHandlesIt) continue;
      if (track.muted) continue;
      if (anySolo && !track.solo) continue;

      const trackClips = clips.filter((c) => c.trackId === track.id && !c.muted);
      for (const clip of trackClips) {
        const buffer = getBuffer(clip.assetId);
        if (!buffer) continue;

        const clipStart = clip.startTime + (track.syncOffset || 0);
        const clipEnd = clipStart + clip.duration;
        if (clipEnd <= playheadSec) continue;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = safeSpeed;

        const clipGain = ctx.createGain();
        const baseVol = clamp(track.volume * clip.volume, 0, 2);

        const delayFromNow = Math.max(0, (clipStart - playheadSec) / safeSpeed);
        const startOffsetInClip = Math.max(0, playheadSec - clipStart);
        const bufferOffset = clamp(clip.offset + startOffsetInClip, 0, Math.max(0, buffer.duration - 0.01));
        const remainingClipDur = Math.max(0.01, (clip.duration - startOffsetInClip) / safeSpeed);

        const startAt = now + delayFromNow;
        const fadeInDur = Math.min(clip.fadeIn / safeSpeed, remainingClipDur * 0.45);
        const fadeOutDur = Math.min(clip.fadeOut / safeSpeed, remainingClipDur * 0.45);

        if (fadeInDur > 0.02 && startOffsetInClip < clip.fadeIn) {
          clipGain.gain.setValueAtTime(0.0001, startAt);
          clipGain.gain.linearRampToValueAtTime(baseVol, startAt + fadeInDur);
        } else {
          clipGain.gain.setValueAtTime(baseVol, startAt);
        }

        if (fadeOutDur > 0.02) {
          const fadeOutStart = Math.max(startAt, startAt + remainingClipDur - fadeOutDur);
          clipGain.gain.setValueAtTime(baseVol, fadeOutStart);
          clipGain.gain.linearRampToValueAtTime(0.0001, startAt + remainingClipDur);
        }

        source.connect(clipGain);
        if (this.liveGraph) {
          clipGain.connect(this.liveGraph.input);
        } else {
          clipGain.connect(ctx.destination);
        }

        const sourceId = this.nextSourceId++;
        source.onended = () => {
          try {
            source.disconnect();
            clipGain.disconnect();
          } catch {
            // ignore
          }
          const idx = this.activeSources.findIndex((s) => s.id === sourceId);
          if (idx >= 0) this.activeSources.splice(idx, 1);
        };

        source.start(startAt, bufferOffset, Math.max(0.01, clip.duration - startOffsetInClip));
        this.activeSources.push({
          id: sourceId,
          stop: () => source.stop(),
          disconnect: () => {
            source.disconnect();
            clipGain.disconnect();
          },
          setPlaybackRate: (rate: number) => {
            try {
              source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.02);
            } catch {
              source.playbackRate.value = rate;
            }
          },
        });
      }
    }
  }

  getMeterLevels(): { rms: number; peak: number; bins: Uint8Array } {
    if (!this.analyser) {
      return { rms: 0, peak: 0, bins: new Uint8Array(32) };
    }
    const timeData = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(timeData);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < timeData.length; i += 2) {
      const v = Math.abs(timeData[i]);
      sumSq += v * v;
      if (v > peak) peak = v;
    }
    const rms = Math.sqrt(sumSq / (timeData.length / 2));

    const freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freqData);
    const bins = new Uint8Array(32);
    const step = Math.max(1, Math.floor(freqData.length / 32));
    for (let i = 0; i < 32; i++) {
      bins[i] = freqData[i * step] ?? 0;
    }
    return { rms, peak, bins };
  }

  /**
   * Renders the entire multi-track timeline + active DSP graph offline into a stereo AudioBuffer
   * with selectable sample rate, master output gain, and anti-clipping peak limiter.
   */
  async renderOfflineMix(
    tracks: TimelineTrack[],
    clips: TimelineClip[],
    getBuffer: (assetId: string) => AudioBuffer | undefined,
    params: DspParams,
    bypass: boolean,
    exportConfig?: {
      sampleRate?: 44100 | 48000 | 96000;
      masterVolume?: number;
      preventClipping?: boolean;
    }
  ): Promise<AudioBuffer> {
    const sampleRate = exportConfig?.sampleRate ?? 44100;
    const masterMultiplier = clamp(exportConfig?.masterVolume ?? 1, 0.1, 2);
    const preventClipping = exportConfig?.preventClipping ?? true;
    const effectiveExportParams: DspParams = {
      ...params,
      volume: clamp(params.volume * masterMultiplier, 0, 2),
      limiterEnabled: params.limiterEnabled || preventClipping,
    };

    const speed = clamp(effectiveExportParams.speed, 0.5, 2.0);
    let maxEnd = 0;
    for (const track of tracks) {
      if (track.type === 'video') continue;
      for (const clip of clips) {
        if (clip.trackId === track.id && !clip.muted) {
          maxEnd = Math.max(maxEnd, clip.startTime + (track.syncOffset || 0) + clip.duration);
        }
      }
    }
    const tailSec =
      effectiveExportParams.reverbMix > 0.05 || effectiveExportParams.echoMix > 0.05 ? 1.2 : 0.15;
    const totalSeconds = Math.max(1, maxEnd / speed + tailSec);
    const totalFrames = Math.ceil(totalSeconds * sampleRate);

    const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
    if (offlineCtx.audioWorklet) {
      try {
        await offlineCtx.audioWorklet.addModule('/worklets/dsp-processor.js');
      } catch {
        // fallback if offline worklet isn't supported in a specific browser
      }
    }

    const graph = await this.createDspGraph(offlineCtx, false);
    this.applyParamsToGraph(graph, effectiveExportParams, bypass, true);
    graph.output.connect(offlineCtx.destination);

    const anySolo = tracks.some((t) => t.solo);
    for (const track of tracks) {
      if (track.type === 'video' || track.muted) continue;
      if (anySolo && !track.solo) continue;

      for (const clip of clips.filter((c) => c.trackId === track.id && !c.muted)) {
        const srcBuf = getBuffer(clip.assetId);
        if (!srcBuf) continue;

        const source = offlineCtx.createBufferSource();
        source.buffer = srcBuf;
        source.playbackRate.value = speed;

        const clipGain = offlineCtx.createGain();
        const baseVol = clamp(track.volume * clip.volume, 0, 2);
        const startAt = Math.max(0, (clip.startTime + (track.syncOffset || 0)) / speed);
        const dur = Math.max(0.02, clip.duration / speed);
        const fadeInDur = Math.min(clip.fadeIn / speed, dur * 0.45);
        const fadeOutDur = Math.min(clip.fadeOut / speed, dur * 0.45);

        if (fadeInDur > 0.01) {
          clipGain.gain.setValueAtTime(0.0001, startAt);
          clipGain.gain.linearRampToValueAtTime(baseVol, startAt + fadeInDur);
        } else {
          clipGain.gain.setValueAtTime(baseVol, startAt);
        }
        if (fadeOutDur > 0.01) {
          const foStart = Math.max(startAt, startAt + dur - fadeOutDur);
          clipGain.gain.setValueAtTime(baseVol, foStart);
          clipGain.gain.linearRampToValueAtTime(0.0001, startAt + dur);
        }

        source.connect(clipGain);
        clipGain.connect(graph.input);
        source.start(startAt, clamp(clip.offset, 0, Math.max(0, srcBuf.duration - 0.01)), clip.duration);
      }
    }

    const rendered = await offlineCtx.startRendering();
    if (preventClipping) {
      // Soft brickwall ceiling at -0.3 dBFS (0.966) so exported WAV/MP3 never digitally clips
      const ceiling = 0.966;
      for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
        const data = rendered.getChannelData(ch);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const a = Math.abs(data[i]);
          if (a > peak) peak = a;
        }
        if (peak > ceiling) {
          const scale = ceiling / peak;
          for (let i = 0; i < data.length; i++) {
            data[i] *= scale;
          }
        }
      }
    }
    return rendered;
  }
}

export const studioAudioEngine = new StudioAudioEngine();
