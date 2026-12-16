/**
 * Audio Studio Pro - Real-time AudioWorklet DSP Processor
 * Performs granular pitch shifting, adaptive noise gating, explicit gate threshold,
 * de-esser, auto-leveling, harmonic exciter, tremolo, ring modulation,
 * vibrato modulation, overdrive saturation, and M/S stereo width on the audio thread.
 */
class StudioDspProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'pitchSemitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'noiseReduction', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gateThreshold', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'deEsser', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'autoLeveling', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'exciter', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'ringModFreq', defaultValue: 0, minValue: 0, maxValue: 1200, automationRate: 'k-rate' },
      { name: 'ringModMix', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'drive', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'vibratoRate', defaultValue: 0, minValue: 0, maxValue: 20, automationRate: 'k-rate' },
      { name: 'vibratoDepth', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'tremoloRate', defaultValue: 0, minValue: 0, maxValue: 20, automationRate: 'k-rate' },
      { name: 'tremoloDepth', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'stereoWidth', defaultValue: 1, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
      { name: 'bypass', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.bufSize = 8192;
    this.buffers = [new Float32Array(this.bufSize), new Float32Array(this.bufSize)];
    this.writeIndex = 0;
    this.phaseA = 0;
    this.phaseB = 0.5;
    this.grainSamples = 2048;
    this.ringPhase = 0;
    this.vibratoPhase = 0;
    this.tremoloPhase = 0;
    this.noiseFloor = [0.002, 0.002];
    this.env = [0, 0];
    this.gateGain = [1, 1];
    this.lpState = [0, 0];
    this.sibilanceEnv = [0, 0];
    this.deEssGain = [1, 1];
    this.levelRms = [0.08, 0.08];
    this.autoGain = [1, 1];

    this.port.onmessage = (event) => {
      if (event.data && event.data.type === 'reset') {
        this.buffers[0].fill(0);
        this.buffers[1].fill(0);
        this.writeIndex = 0;
        this.phaseA = 0;
        this.phaseB = 0.5;
        this.ringPhase = 0;
        this.vibratoPhase = 0;
        this.tremoloPhase = 0;
        this.noiseFloor = [0.002, 0.002];
        this.env = [0, 0];
        this.gateGain = [1, 1];
        this.lpState = [0, 0];
        this.sibilanceEnv = [0, 0];
        this.deEssGain = [1, 1];
        this.levelRms = [0.08, 0.08];
        this.autoGain = [1, 1];
      }
    };
  }

  readLinear(buf, idx) {
    const size = this.bufSize;
    const wrapped = ((idx % size) + size) % size;
    const i0 = Math.floor(wrapped);
    const i1 = (i0 + 1) % size;
    const frac = wrapped - i0;
    return buf[i0] * (1 - frac) + buf[i1] * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output || output.length === 0) {
      return true;
    }

    const bypass = parameters.bypass[0] >= 0.5;
    const pitchSemitones = parameters.pitchSemitones[0];
    const noiseReduction = parameters.noiseReduction[0];
    const gateThreshold = parameters.gateThreshold[0];
    const deEsser = parameters.deEsser[0];
    const autoLeveling = parameters.autoLeveling[0];
    const exciter = parameters.exciter[0];
    const ringModFreq = parameters.ringModFreq[0];
    const ringModMix = parameters.ringModMix[0];
    const drive = parameters.drive[0];
    const vibratoRate = parameters.vibratoRate[0];
    const vibratoDepth = parameters.vibratoDepth[0];
    const tremoloRate = parameters.tremoloRate[0];
    const tremoloDepth = parameters.tremoloDepth[0];
    const stereoWidth = parameters.stereoWidth[0];

    const numChannels = Math.min(input.length, output.length, 2);
    const frameCount = output[0].length;
    const pitchRatio = Math.pow(2, pitchSemitones / 12);
    const phaseStep = (1 - pitchRatio) / this.grainSamples;
    const needPitch = Math.abs(pitchSemitones) > 0.05 || vibratoDepth > 0.01;
    const lpAlpha = 0.42; // splits ~3.5kHz-5kHz highs for de-esser & exciter

    for (let i = 0; i < frameCount; i++) {
      let vibratoOffset = 0;
      if (vibratoRate > 0 && vibratoDepth > 0) {
        this.vibratoPhase += (2 * Math.PI * vibratoRate) / sampleRate;
        if (this.vibratoPhase > 2 * Math.PI) this.vibratoPhase -= 2 * Math.PI;
        vibratoOffset = Math.sin(this.vibratoPhase) * vibratoDepth * 22;
      }

      let tremoloGain = 1;
      if (tremoloRate > 0 && tremoloDepth > 0) {
        this.tremoloPhase += (2 * Math.PI * tremoloRate) / sampleRate;
        if (this.tremoloPhase > 2 * Math.PI) this.tremoloPhase -= 2 * Math.PI;
        const lfo = 0.5 * (1 + Math.sin(this.tremoloPhase));
        tremoloGain = 1 - tremoloDepth * 0.85 * (1 - lfo);
      }

      let ringCarrier = 1;
      if (ringModFreq > 0 && ringModMix > 0) {
        this.ringPhase += (2 * Math.PI * ringModFreq) / sampleRate;
        if (this.ringPhase > 2 * Math.PI) this.ringPhase -= 2 * Math.PI;
        ringCarrier = Math.sin(this.ringPhase);
      }

      if (needPitch) {
        this.phaseA += phaseStep;
        if (this.phaseA >= 1) this.phaseA -= 1;
        if (this.phaseA < 0) this.phaseA += 1;

        this.phaseB = this.phaseA + 0.5;
        if (this.phaseB >= 1) this.phaseB -= 1;
      }

      for (let ch = 0; ch < numChannels; ch++) {
        const dry = input[ch][i] || 0;
        const buf = this.buffers[ch];
        buf[this.writeIndex] = dry;

        if (bypass) {
          output[ch][i] = dry;
          continue;
        }

        let sample = dry;

        // 1. Dual-head granular pitch shifter + vibrato
        if (needPitch) {
          const delayA = this.phaseA * this.grainSamples + 64 + vibratoOffset;
          const delayB = this.phaseB * this.grainSamples + 64 + vibratoOffset;

          const sA = this.readLinear(buf, this.writeIndex - delayA);
          const sB = this.readLinear(buf, this.writeIndex - delayB);

          const winA = 0.5 * (1 - Math.cos(2 * Math.PI * this.phaseA));
          const winB = 0.5 * (1 - Math.cos(2 * Math.PI * this.phaseB));
          const norm = winA + winB || 1;
          sample = (sA * winA + sB * winB) / norm;
        }

        // 2. Adaptive noise reduction + explicit noise gate
        const combinedNoiseGate = Math.max(noiseReduction, gateThreshold);
        if (combinedNoiseGate > 0.01) {
          const absVal = Math.abs(sample);
          const fastAlpha = absVal > this.env[ch] ? 0.14 : 0.004;
          this.env[ch] += fastAlpha * (absVal - this.env[ch]);

          if (this.env[ch] < this.noiseFloor[ch]) {
            this.noiseFloor[ch] += 0.02 * (this.env[ch] - this.noiseFloor[ch]);
          } else {
            this.noiseFloor[ch] += 0.00015 * (this.env[ch] - this.noiseFloor[ch]);
          }

          const adaptiveThresh = this.noiseFloor[ch] * (1.8 + noiseReduction * 4.5);
          const explicitThresh = gateThreshold > 0.01 ? 0.005 + gateThreshold * 0.08 : 0;
          const threshold = Math.max(0.004, adaptiveThresh, explicitThresh);

          const attenuationFloor = gateThreshold > 0.01 ? 0.03 : 1 - noiseReduction * 0.92;
          const targetGate =
            this.env[ch] >= threshold
              ? 1
              : Math.max(attenuationFloor, Math.pow(this.env[ch] / threshold, 2.4));
          this.gateGain[ch] += 0.045 * (targetGate - this.gateGain[ch]);
          sample *= this.gateGain[ch];
        }

        // 3. High-band split for De-Esser & Harmonic Exciter
        this.lpState[ch] += lpAlpha * (sample - this.lpState[ch]);
        const highBand = sample - this.lpState[ch];

        // 3a. Dynamic De-Esser (suppresses sibilant 'S' peaks)
        if (deEsser > 0.01) {
          const sibAbs = Math.abs(highBand);
          this.sibilanceEnv[ch] += (sibAbs > this.sibilanceEnv[ch] ? 0.2 : 0.015) * (sibAbs - this.sibilanceEnv[ch]);
          const sibThreshold = 0.085 - deEsser * 0.05;
          const targetDeEss =
            this.sibilanceEnv[ch] > sibThreshold
              ? Math.max(0.25, 1 - deEsser * 0.72 * ((this.sibilanceEnv[ch] - sibThreshold) / (this.sibilanceEnv[ch] + 0.001)))
              : 1;
          this.deEssGain[ch] += 0.08 * (targetDeEss - this.deEssGain[ch]);
          sample = this.lpState[ch] + highBand * this.deEssGain[ch];
        }

        // 3b. Harmonic High-Frequency Exciter
        if (exciter > 0.01) {
          const harmonic = Math.tanh(highBand * (2.5 + exciter * 8)) - highBand * 0.4;
          sample += harmonic * exciter * 0.48;
        }

        // 4. Auto Leveling (smooth RMS target leveling)
        if (autoLeveling > 0.01) {
          const absSample = Math.abs(sample);
          this.levelRms[ch] += (absSample > this.levelRms[ch] ? 0.0025 : 0.0004) * (absSample - this.levelRms[ch]);
          const targetRms = 0.16;
          const rawDesired = this.levelRms[ch] > 0.012 ? Math.min(2.2, Math.max(0.55, targetRms / this.levelRms[ch])) : 1;
          const blendedDesired = 1 + (rawDesired - 1) * autoLeveling;
          this.autoGain[ch] += 0.003 * (blendedDesired - this.autoGain[ch]);
          sample *= this.autoGain[ch];
        }

        // 5. Ring modulation (Robot / Alien)
        if (ringModFreq > 0 && ringModMix > 0) {
          const modulated = sample * ringCarrier * 1.35;
          sample = sample * (1 - ringModMix) + modulated * ringModMix;
        }

        // 6. Tremolo amplitude modulation
        if (tremoloRate > 0 && tremoloDepth > 0) {
          sample *= tremoloGain;
        }

        // 7. Soft-clip overdrive / saturation
        if (drive > 0.01) {
          const k = 1 + drive * 18;
          const driven = Math.tanh(sample * k) / Math.tanh(k);
          sample = sample * (1 - drive * 0.75) + driven * (drive * 0.75);
        }

        output[ch][i] = Math.max(-0.99, Math.min(0.99, sample));
      }

      if (numChannels === 1 && output.length > 1) {
        output[1][i] = output[0][i];
      }

      // 8. M/S Stereo Width processing across L/R output channels
      if (!bypass && output.length >= 2 && Math.abs(stereoWidth - 1) > 0.01) {
        const l = output[0][i];
        const r = output[1][i];
        const mid = (l + r) * 0.5;
        const side = (l - r) * 0.5 * stereoWidth;
        output[0][i] = Math.max(-0.99, Math.min(0.99, mid + side));
        output[1][i] = Math.max(-0.99, Math.min(0.99, mid - side));
      }

      this.writeIndex = (this.writeIndex + 1) % this.bufSize;
    }

    return true;
  }
}

registerProcessor('studio-dsp-processor', StudioDspProcessor);
