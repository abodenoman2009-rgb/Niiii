/**
 * Audio Studio Pro - Real-time AudioWorklet DSP Processor
 * Performs granular pitch shifting, adaptive noise gating, ring modulation,
 * vibrato modulation, and overdrive saturation directly on the audio thread.
 */
class StudioDspProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'pitchSemitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'noiseReduction', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'ringModFreq', defaultValue: 0, minValue: 0, maxValue: 1200, automationRate: 'k-rate' },
      { name: 'ringModMix', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'drive', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'vibratoRate', defaultValue: 0, minValue: 0, maxValue: 20, automationRate: 'k-rate' },
      { name: 'vibratoDepth', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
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
    this.noiseFloor = [0.002, 0.002];
    this.env = [0, 0];
    this.gateGain = [1, 1];

    this.port.onmessage = (event) => {
      if (event.data && event.data.type === 'reset') {
        this.buffers[0].fill(0);
        this.buffers[1].fill(0);
        this.writeIndex = 0;
        this.phaseA = 0;
        this.phaseB = 0.5;
        this.ringPhase = 0;
        this.vibratoPhase = 0;
        this.noiseFloor = [0.002, 0.002];
        this.env = [0, 0];
        this.gateGain = [1, 1];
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
    const ringModFreq = parameters.ringModFreq[0];
    const ringModMix = parameters.ringModMix[0];
    const drive = parameters.drive[0];
    const vibratoRate = parameters.vibratoRate[0];
    const vibratoDepth = parameters.vibratoDepth[0];

    const numChannels = Math.min(input.length, output.length, 2);
    const frameCount = output[0].length;
    const pitchRatio = Math.pow(2, pitchSemitones / 12);
    const phaseStep = (1 - pitchRatio) / this.grainSamples;
    const needPitch = Math.abs(pitchSemitones) > 0.05 || vibratoDepth > 0.01;

    for (let i = 0; i < frameCount; i++) {
      // Advance LFO phases once per sample frame
      let vibratoOffset = 0;
      if (vibratoRate > 0 && vibratoDepth > 0) {
        this.vibratoPhase += (2 * Math.PI * vibratoRate) / sampleRate;
        if (this.vibratoPhase > 2 * Math.PI) this.vibratoPhase -= 2 * Math.PI;
        vibratoOffset = Math.sin(this.vibratoPhase) * vibratoDepth * 22;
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

          // Hann crossfade window so grain transitions stay smooth
          const winA = 0.5 * (1 - Math.cos(2 * Math.PI * this.phaseA));
          const winB = 0.5 * (1 - Math.cos(2 * Math.PI * this.phaseB));
          const norm = winA + winB || 1;
          sample = (sA * winA + sB * winB) / norm;
        }

        // 2. Adaptive noise floor gate / expander
        if (noiseReduction > 0.01) {
          const absVal = Math.abs(sample);
          const fastAlpha = absVal > this.env[ch] ? 0.12 : 0.004;
          this.env[ch] += fastAlpha * (absVal - this.env[ch]);

          // Slowly track quiet background floor
          if (this.env[ch] < this.noiseFloor[ch]) {
            this.noiseFloor[ch] += 0.02 * (this.env[ch] - this.noiseFloor[ch]);
          } else {
            this.noiseFloor[ch] += 0.00015 * (this.env[ch] - this.noiseFloor[ch]);
          }

          const threshold = Math.max(0.004, this.noiseFloor[ch] * (1.8 + noiseReduction * 4.5));
          const targetGate =
            this.env[ch] >= threshold
              ? 1
              : Math.max(1 - noiseReduction * 0.92, Math.pow(this.env[ch] / threshold, 2.2));
          this.gateGain[ch] += 0.04 * (targetGate - this.gateGain[ch]);
          sample *= this.gateGain[ch];
        }

        // 3. Ring modulation (Robot / Alien)
        if (ringModFreq > 0 && ringModMix > 0) {
          const modulated = sample * ringCarrier * 1.35;
          sample = sample * (1 - ringModMix) + modulated * ringModMix;
        }

        // 4. Soft-clip overdrive / saturation
        if (drive > 0.01) {
          const k = 1 + drive * 18;
          const driven = Math.tanh(sample * k) / Math.tanh(k);
          sample = sample * (1 - drive * 0.75) + driven * (drive * 0.75);
        }

        output[ch][i] = Math.max(-0.99, Math.min(0.99, sample));
      }

      // Copy mono to stereo output if input has 1 channel and output has 2
      if (numChannels === 1 && output.length > 1) {
        output[1][i] = output[0][i];
      }

      this.writeIndex = (this.writeIndex + 1) % this.bufSize;
    }

    return true;
  }
}

registerProcessor('studio-dsp-processor', StudioDspProcessor);
