import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveDspParams,
  computeEffectiveParamsFromEntries,
  computeWaveformPeaks,
  createDistortionCurve,
  DEFAULT_DSP_PARAMS,
  encodePcmWav,
  formatTimecode,
  generateImpulseResponseSamples,
  semitonesToRate,
} from './dspMath';
import { FILTERS_CATALOG, STUDIO_PRESETS, getFilterById } from './filtersCatalog';
import type { ActiveEffectEntry } from '../types/studio';

test('filters catalog includes all 69 pro studio filters across 5 categories plus 10 studio presets', () => {
  assert.equal(FILTERS_CATALOG.length, 69);
  assert.equal(FILTERS_CATALOG.filter((f) => f.category === 'enhancement').length, 10);
  assert.equal(FILTERS_CATALOG.filter((f) => f.category === 'voice-change').length, 18);
  assert.equal(FILTERS_CATALOG.filter((f) => f.category === 'studio').length, 10);
  assert.equal(FILTERS_CATALOG.filter((f) => f.category === 'tone').length, 8);
  assert.equal(FILTERS_CATALOG.filter((f) => f.category === 'effects').length, 23);
  assert.equal(STUDIO_PRESETS.length, 10);
});

test('computeEffectiveDspParams blends multiple active filters with manual sliders', () => {
  const deep = getFilterById('deep-human')!;
  const echo = getFilterById('echo')!;
  const effective = computeEffectiveDspParams(
    [deep, echo],
    { 'deep-human': 1, echo: 0.5 },
    { ...DEFAULT_DSP_PARAMS, pitch: -1, volume: 1.2 }
  );

  assert.ok(effective.pitch < -5);
  assert.equal(effective.volume, 1.2);
  assert.ok(effective.echoMix > 0.2);
  assert.ok(effective.bass > 5);
});

test('computeEffectiveParamsFromEntries respects enabled toggle and new DSP nodes', () => {
  const entries: ActiveEffectEntry[] = [
    { id: 'flanger', enabled: true, strength: 1, exclusiveGroup: 'fx-flanger' },
    { id: 'phaser', enabled: false, strength: 1, exclusiveGroup: 'fx-phaser' },
    { id: 'stereo-width', enabled: true, strength: 1, exclusiveGroup: 'fx-width' },
  ];

  const effective = computeEffectiveParamsFromEntries(entries, getFilterById, DEFAULT_DSP_PARAMS);
  assert.ok(effective.flangerMix > 0.5);
  assert.equal(effective.phaserMix, 0); // disabled entry skipped
  assert.ok(effective.stereoWidth > 1.5);
});

test('generateImpulseResponseSamples produces deterministic stereo IR buffers', () => {
  const [l1, r1] = generateImpulseResponseSamples(44100, 1.5, 2.4);
  const [l2, r2] = generateImpulseResponseSamples(44100, 1.5, 2.4);
  assert.equal(l1.length, Math.floor(44100 * 1.5));
  assert.equal(r1.length, l1.length);
  assert.equal(l1[100], l2[100]);
  assert.notEqual(l1[500], r1[500]);
});

test('encodePcmWav produces valid RIFF WAVE header and PCM byte length', () => {
  const left = new Float32Array([0, 0.5, -0.5, 1]);
  const right = new Float32Array([0, -0.5, 0.5, -1]);
  const wav = encodePcmWav([left, right], 44100);
  const header = String.fromCharCode(...wav.slice(0, 4));
  const waveTag = String.fromCharCode(...wav.slice(8, 12));
  assert.equal(header, 'RIFF');
  assert.equal(waveTag, 'WAVE');
  assert.equal(wav.length, 44 + 4 * 2 * 2);
});

test('semitonesToRate, distortion curve, peaks, and timecode formatting work accurately', () => {
  assert.equal(semitonesToRate(12), 2);
  assert.equal(semitonesToRate(-12), 0.5);
  const curve = createDistortionCurve(0.6);
  assert.equal(curve.length, 1024);
  const peaks = computeWaveformPeaks(new Float32Array([0.1, -0.9, 0.2, 0.4]), 2);
  assert.equal(peaks.length, 2);
  assert.equal(peaks[0], 0.9);
  assert.equal(formatTimecode(65.42), '01:05.42');
});
