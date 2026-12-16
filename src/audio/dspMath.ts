import type { ActiveEffectEntry, DspParams, EqBands, FilterDefinition } from '../types/studio';

export const DEFAULT_EQ: EqBands = {
  hz60: 0,
  hz250: 0,
  hz1k: 0,
  hz4k: 0,
  hz12k: 0,
};

export const DEFAULT_DSP_PARAMS: DspParams = {
  volume: 1,
  bass: 0,
  mid: 0,
  treble: 0,
  pitch: 0,
  speed: 1,
  echoMix: 0,
  echoDelay: 0.28,
  echoFeedback: 0.35,
  reverbMix: 0,
  reverbDecay: 1.4,
  noiseReduction: 0,
  voiceClarity: 0,
  compressorAmount: 0,
  limiterEnabled: false,
  chorusMix: 0,
  chorusRate: 1.4,
  flangerMix: 0,
  flangerRate: 0.45,
  phaserMix: 0,
  phaserRate: 0.7,
  distortion: 0,
  ringModFreq: 0,
  ringModMix: 0,
  vibratoRate: 0,
  vibratoDepth: 0,
  tremoloRate: 0,
  tremoloDepth: 0,
  stereoWidth: 1,
  exciter: 0,
  deEsser: 0,
  gateThreshold: 0,
  autoLeveling: 0,
  highpassHz: 20,
  lowpassHz: 20000,
  eq: { ...DEFAULT_EQ },
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function dbToGain(db: number): number {
  return Math.pow(10, clamp(db, -48, 24) / 20);
}

export function semitonesToRate(semitones: number): number {
  return Math.pow(2, clamp(semitones, -12, 12) / 12);
}

/**
 * Combines selected filter presets (weighted by intensity 0..1.5) with manual live overrides.
 */
export function computeEffectiveDspParams(
  activeFilters: FilterDefinition[],
  intensities: Record<string, number>,
  manual: DspParams,
  overrides?: Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> },
  disabledIds?: Set<string>
): DspParams {
  const result: DspParams = {
    ...DEFAULT_DSP_PARAMS,
    ...manual,
    eq: { ...DEFAULT_EQ, ...manual.eq },
  };

  for (const filter of activeFilters) {
    if (disabledIds?.has(filter.id)) continue;
    const rawScale = intensities[filter.id] ?? 1;
    if (rawScale <= 0) continue;
    const scale = clamp(rawScale, 0, 1.5);
    const p = filter.params;

    if (p.volume !== undefined) result.volume = clamp(result.volume + (p.volume - 1) * scale, 0.05, 2);
    if (p.pitch !== undefined) result.pitch = clamp(result.pitch + p.pitch * scale, -12, 12);
    if (p.speed !== undefined) result.speed = clamp(1 + (p.speed - 1) * scale, 0.5, 2.0);
    if (p.bass !== undefined) result.bass = clamp(result.bass + p.bass * scale, -12, 12);
    if (p.mid !== undefined) result.mid = clamp(result.mid + p.mid * scale, -12, 12);
    if (p.treble !== undefined) result.treble = clamp(result.treble + p.treble * scale, -12, 12);
    if (p.voiceClarity !== undefined) result.voiceClarity = clamp(result.voiceClarity + p.voiceClarity * scale, 0, 12);
    if (p.echoMix !== undefined) result.echoMix = clamp(Math.max(result.echoMix, p.echoMix * scale), 0, 1);
    if (p.echoDelay !== undefined) result.echoDelay = clamp(p.echoDelay, 0.04, 0.95);
    if (p.echoFeedback !== undefined) result.echoFeedback = clamp(Math.max(result.echoFeedback, p.echoFeedback * Math.min(1.2, scale)), 0, 0.78);
    if (p.reverbMix !== undefined) result.reverbMix = clamp(Math.max(result.reverbMix, p.reverbMix * scale), 0, 1);
    if (p.reverbDecay !== undefined) result.reverbDecay = clamp(p.reverbDecay, 0.3, 3.8);
    if (p.noiseReduction !== undefined) result.noiseReduction = clamp(Math.max(result.noiseReduction, p.noiseReduction * scale), 0, 1);
    if (p.compressorAmount !== undefined) result.compressorAmount = clamp(Math.max(result.compressorAmount, p.compressorAmount * scale), 0, 1);
    if (p.limiterEnabled) result.limiterEnabled = true;
    if (p.chorusMix !== undefined) result.chorusMix = clamp(Math.max(result.chorusMix, p.chorusMix * scale), 0, 1);
    if (p.chorusRate !== undefined) result.chorusRate = clamp(p.chorusRate, 0.2, 6);
    if (p.flangerMix !== undefined) result.flangerMix = clamp(Math.max(result.flangerMix, p.flangerMix * scale), 0, 1);
    if (p.flangerRate !== undefined) result.flangerRate = clamp(p.flangerRate, 0.1, 4);
    if (p.phaserMix !== undefined) result.phaserMix = clamp(Math.max(result.phaserMix, p.phaserMix * scale), 0, 1);
    if (p.phaserRate !== undefined) result.phaserRate = clamp(p.phaserRate, 0.1, 5);
    if (p.distortion !== undefined) result.distortion = clamp(Math.max(result.distortion, p.distortion * scale), 0, 1);
    if (p.ringModFreq !== undefined && p.ringModFreq > 0) result.ringModFreq = p.ringModFreq;
    if (p.ringModMix !== undefined) result.ringModMix = clamp(Math.max(result.ringModMix, p.ringModMix * scale), 0, 1);
    if (p.vibratoRate !== undefined && p.vibratoRate > 0) result.vibratoRate = p.vibratoRate;
    if (p.vibratoDepth !== undefined) result.vibratoDepth = clamp(Math.max(result.vibratoDepth, p.vibratoDepth * scale), 0, 1);
    if (p.tremoloRate !== undefined && p.tremoloRate > 0) result.tremoloRate = p.tremoloRate;
    if (p.tremoloDepth !== undefined) result.tremoloDepth = clamp(Math.max(result.tremoloDepth, p.tremoloDepth * scale), 0, 1);
    if (p.stereoWidth !== undefined) result.stereoWidth = clamp(1 + (p.stereoWidth - 1) * scale, 0, 2);
    if (p.exciter !== undefined) result.exciter = clamp(Math.max(result.exciter, p.exciter * scale), 0, 1);
    if (p.deEsser !== undefined) result.deEsser = clamp(Math.max(result.deEsser, p.deEsser * scale), 0, 1);
    if (p.gateThreshold !== undefined) result.gateThreshold = clamp(Math.max(result.gateThreshold, p.gateThreshold * scale), 0, 1);
    if (p.autoLeveling !== undefined) result.autoLeveling = clamp(Math.max(result.autoLeveling, p.autoLeveling * scale), 0, 1);
    if (p.highpassHz !== undefined) result.highpassHz = Math.max(result.highpassHz, 20 + (p.highpassHz - 20) * Math.min(1, scale));
    if (p.lowpassHz !== undefined) result.lowpassHz = Math.min(result.lowpassHz, 20000 - (20000 - p.lowpassHz) * Math.min(1, scale));

    if (p.eq) {
      result.eq.hz60 = clamp(result.eq.hz60 + (p.eq.hz60 ?? 0) * scale, -12, 12);
      result.eq.hz250 = clamp(result.eq.hz250 + (p.eq.hz250 ?? 0) * scale, -12, 12);
      result.eq.hz1k = clamp(result.eq.hz1k + (p.eq.hz1k ?? 0) * scale, -12, 12);
      result.eq.hz4k = clamp(result.eq.hz4k + (p.eq.hz4k ?? 0) * scale, -12, 12);
      result.eq.hz12k = clamp(result.eq.hz12k + (p.eq.hz12k ?? 0) * scale, -12, 12);
    }
  }

  if (overrides) {
    const { eq: eqOverrides, ...scalarOverrides } = overrides;
    Object.assign(result, scalarOverrides);
    if (eqOverrides) {
      result.eq = { ...result.eq, ...eqOverrides };
    }
  }

  return result;
}

export function computeEffectiveParamsFromEntries(
  entries: ActiveEffectEntry[],
  resolveFilter: (id: string) => FilterDefinition | undefined,
  manual: DspParams,
  overrides?: Partial<Omit<DspParams, 'eq'>> & { eq?: Partial<EqBands> }
): DspParams {
  const filters: FilterDefinition[] = [];
  const intensities: Record<string, number> = {};
  const disabled = new Set<string>();

  for (const entry of entries) {
    const f = resolveFilter(entry.id);
    if (!f) continue;
    filters.push(f);
    intensities[entry.id] = entry.strength;
    if (!entry.enabled) disabled.add(entry.id);
  }

  return computeEffectiveDspParams(filters, intensities, manual, overrides, disabled);
}

/**
 * Generates a deterministic stereo room/hall impulse response buffer samples
 * without external network requests.
 */
export function generateImpulseResponseSamples(
  sampleRate: number,
  durationSeconds: number,
  decayPower: number,
  lowpassFactor = 0.35
): [Float32Array, Float32Array] {
  const length = Math.max(256, Math.floor(sampleRate * clamp(durationSeconds, 0.2, 4.5)));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  let prevL = 0;
  let prevR = 0;
  let seed = 133742;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < length; i++) {
    const t = i / length;
    const envelope = Math.pow(1 - t, clamp(decayPower, 1.2, 5));
    const rawL = nextRand() * envelope;
    const rawR = nextRand() * envelope;
    prevL = prevL + lowpassFactor * (rawL - prevL);
    prevR = prevR + lowpassFactor * (rawR - prevR);
    left[i] = prevL;
    right[i] = prevR;
  }

  const er1 = Math.min(length - 1, Math.floor(sampleRate * 0.014));
  const er2 = Math.min(length - 1, Math.floor(sampleRate * 0.029));
  left[er1] += 0.45;
  right[er2] += 0.42;

  return [left, right];
}

/**
 * Creates a soft/hard waveshaper transfer curve for WaveShaperNode.
 */
export function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = clamp(amount, 0, 1) * 120;
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  if (k < 0.01) {
    for (let i = 0; i < samples; i++) {
      curve[i] = (i * 2) / samples - 1;
    }
    return curve;
  }
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/**
 * Encodes multi-channel Float32 PCM arrays into a standard 16-bit RIFF WAV byte buffer.
 */
export function encodePcmWav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = clamp(channels[ch]?.[i] ?? channels[0]?.[i] ?? 0, -1, 1);
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * Computes normalized downsampled waveform peaks for UI rendering.
 */
export function computeWaveformPeaks(channelData: Float32Array, targetBins = 160): number[] {
  if (channelData.length === 0 || targetBins <= 0) return [];
  const step = Math.max(1, Math.floor(channelData.length / targetBins));
  const peaks: number[] = [];
  for (let i = 0; i < targetBins; i++) {
    const start = i * step;
    const end = Math.min(channelData.length, start + step);
    let maxAmp = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(channelData[j]);
      if (a > maxAmp) maxAmp = a;
    }
    peaks.push(Number(clamp(maxAmp, 0.03, 1).toFixed(3)));
  }
  return peaks;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}
