import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEffectManager, type EffectEngineAdapter } from './audioEffectManager';
import { DEFAULT_DSP_PARAMS, DEFAULT_EQ } from './dspMath';
import { FILTERS_CATALOG, STUDIO_PRESETS } from './filtersCatalog';
import type { DspParams } from '../types/studio';

function createMockEngine() {
  const calls: string[] = [];
  let activeSourceCount = 0;
  let lastParams: DspParams = { ...DEFAULT_DSP_PARAMS, eq: { ...DEFAULT_EQ } };
  let lastUseDsp = true;
  let lastBypass = false;
  let currentOnEnded: (() => void) | undefined;

  const adapter: EffectEngineAdapter = {
    stopAllPlayback: () => {
      calls.push('stopAllPlayback');
      activeSourceCount = 0;
      currentOnEnded = undefined;
    },
    resetDspState: () => {
      calls.push('resetDspState');
    },
    updateLiveParams: (params, bypass, immediate) => {
      calls.push(`updateLiveParams:immediate=${Boolean(immediate)}:pitch=${params.pitch}`);
      lastParams = params;
      lastBypass = bypass;
    },
    playPreviewBuffer: async (_buffer, _offset, useDspGraph = true, _rate = 1, onEnded) => {
      activeSourceCount++;
      lastUseDsp = useDspGraph;
      currentOnEnded = onEnded;
      calls.push(`playPreviewBuffer:useDsp=${useDspGraph}:activeSources=${activeSourceCount}`);
      return true;
    },
  };

  return {
    adapter,
    calls,
    getActiveSourceCount: () => activeSourceCount,
    getLastParams: () => lastParams,
    getLastUseDsp: () => lastUseDsp,
    getLastBypass: () => lastBypass,
    triggerNaturalEnd: () => {
      activeSourceCount = 0;
      currentOnEnded?.();
    },
  };
}

const dummyBuffer = {} as AudioBuffer;

test('selecting young-man then adult-man cancels young-man exclusively and restarts only adult-man', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  await manager.selectExclusiveEffect('young-man', {
    forcePreview: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(manager.getActiveEffectId(), 'young-man');
  assert.equal(manager.isPreviewActive(), true);
  assert.equal(mock.getActiveSourceCount(), 1);
  assert.ok(mock.getLastParams().pitch > 0);

  await manager.selectExclusiveEffect('adult-man', {
    autoPlayIfPreviewing: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(manager.getActiveEffectId(), 'adult-man');
  assert.equal(manager.isPreviewActive(), true);
  assert.equal(mock.getActiveSourceCount(), 1);
  assert.ok(mock.getLastParams().pitch < 0);
  assert.ok(mock.calls.includes('stopAllPlayback'));
  assert.ok(mock.calls.includes('resetDspState'));
});

test('selecting woman-voice then deep-human keeps strictly one active effect and clears previous settings', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  await manager.selectExclusiveEffect('woman-voice');
  assert.equal(manager.getActiveEffectId(), 'woman-voice');
  assert.equal(mock.getLastParams().pitch, 4.3);
  assert.equal(mock.getLastParams().highpassHz, 155);

  await manager.selectExclusiveEffect('deep-human');
  assert.equal(manager.getActiveEffectId(), 'deep-human');
  // Woman voice's highpassHz (155) and treble (2.5) must be gone!
  assert.equal(mock.getLastParams().highpassHz, 55);
  assert.equal(mock.getLastParams().treble, 0);
  assert.equal(mock.getLastParams().pitch, -4.8);
});

test('rapid switching across 10 different filters with async decode never overlaps or leaves stale filter active', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  const tenFilters = FILTERS_CATALOG.slice(0, 10).map((f) => f.id);
  const resolvers: Array<() => void> = [];

  // Fire 10 rapid overlapping clicks with staggered async resolutions
  const promises = tenFilters.map((id, idx) =>
    manager.selectExclusiveEffect(id, {
      forcePreview: true,
      previewLoader: () =>
        new Promise((resolve) => {
          resolvers[idx] = () => resolve({ buffer: dummyBuffer, playbackRate: 1 });
        }),
    })
  );

  // Resolve in reverse order (worst-case race condition)
  for (let i = resolvers.length - 1; i >= 0; i--) {
    resolvers[i]?.();
  }
  await Promise.all(promises);

  const lastId = tenFilters[tenFilters.length - 1];
  assert.equal(manager.getActiveEffectId(), lastId);
  assert.equal(mock.getActiveSourceCount(), 1);
  const playCalls = mock.calls.filter((c) => c.startsWith('playPreviewBuffer'));
  assert.equal(playCalls.length, 1);
});

test('repeated clicks on the same filter do not duplicate audio sources', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  await manager.selectExclusiveEffect('robot', {
    forcePreview: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(mock.getActiveSourceCount(), 1);

  // Clicking same filter again without forcePreview preserves single active source
  await manager.selectExclusiveEffect('robot', {
    autoPlayIfPreviewing: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(manager.getActiveEffectId(), 'robot');
  assert.equal(mock.getActiveSourceCount(), 1);
  const playCalls = mock.calls.filter((c) => c.startsWith('playPreviewBuffer'));
  assert.equal(playCalls.length, 1);
});

test('pressing Original during active effect playback clears all effects and restores dry sound', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  await manager.selectExclusiveEffect('echo', {
    forcePreview: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(manager.getActiveEffectId(), 'echo');
  assert.equal(mock.getLastParams().echoMix, 0.45);

  await manager.resetToOriginal({
    keepPreviewPlayingDry: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });

  assert.equal(manager.getActiveEffectId(), null);
  assert.equal(mock.getLastParams().echoMix, 0);
  assert.equal(mock.getLastParams().pitch, 0);
  assert.equal(mock.getLastUseDsp(), false);
  assert.equal(mock.getActiveSourceCount(), 1);
});

test('stopping preview then selecting a new filter updates selection without auto-playing until started', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  await manager.selectExclusiveEffect('reverb', {
    forcePreview: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(manager.isPreviewActive(), true);

  manager.stopPreview();
  assert.equal(manager.isPreviewActive(), false);
  assert.equal(mock.getActiveSourceCount(), 0);

  await manager.selectExclusiveEffect('chorus', {
    autoPlayIfPreviewing: true,
    previewLoader: async () => ({ buffer: dummyBuffer, playbackRate: 1 }),
  });
  assert.equal(manager.getActiveEffectId(), 'chorus');
  assert.equal(manager.isPreviewActive(), false);
  assert.equal(mock.getActiveSourceCount(), 0);

  // Start and stop preview multiple times cleanly
  await manager.startFilterPreview(async () => ({ buffer: dummyBuffer, playbackRate: 1 }));
  assert.equal(manager.isPreviewActive(), true);
  assert.equal(mock.getActiveSourceCount(), 1);
  manager.stopPreview();
  assert.equal(manager.isPreviewActive(), false);
  assert.equal(mock.getActiveSourceCount(), 0);
  await manager.startFilterPreview(async () => ({ buffer: dummyBuffer, playbackRate: 1 }));
  assert.equal(manager.isPreviewActive(), true);
  assert.equal(mock.getActiveSourceCount(), 1);
  mock.triggerNaturalEnd();
  assert.equal(manager.isPreviewActive(), false);
});

test('multi-effect mode stacks compatible chains while auto-replacing conflicting exclusiveGroup entries', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);
  manager.setEffectMode('multi');

  await manager.selectEffect('studio-voice');
  await manager.selectEffect('reverb');
  await manager.selectEffect('woman-voice');

  assert.deepEqual(
    manager.getActiveEffects().map((e) => e.id),
    ['studio-voice', 'reverb', 'woman-voice']
  );

  // Selecting adult-man must auto-replace woman-voice (same voice-character group)
  await manager.selectEffect('adult-man');
  assert.deepEqual(
    manager.getActiveEffects().map((e) => e.id),
    ['studio-voice', 'reverb', 'adult-man']
  );

  // Toggle reverb off, verify reverbMix drops to 0 while others stay active
  manager.toggleEffectEnabled('reverb');
  assert.equal(mock.getLastParams().reverbMix, 0);
  assert.ok(mock.getLastParams().compressorAmount > 0.5);

  // Remove studio-voice and verify it leaves the rack cleanly
  manager.removeEffect('studio-voice');
  assert.deepEqual(
    manager.getActiveEffects().map((e) => e.id),
    ['reverb', 'adult-man']
  );

  // Switching back to single mode collapses to the latest active effect
  manager.setEffectMode('single');
  assert.equal(manager.getActiveEffects().length, 1);
  assert.equal(manager.getActiveEffectId(), 'adult-man');
});

test('applyPreset activates preset effects and applies preset DSP parameters cleanly', async () => {
  const mock = createMockEngine();
  const manager = new AudioEffectManager(mock.adapter);

  const youtube = STUDIO_PRESETS.find((p) => p.id === 'preset-youtube')!;
  const params = await manager.applyPreset(youtube);

  assert.equal(manager.getMode(), 'multi');
  assert.deepEqual(
    manager.getActiveEffects().map((e) => e.id),
    ['studio-voice', 'de-esser']
  );
  assert.ok(params.voiceClarity >= 5.5);
  assert.equal(params.limiterEnabled, true);
});
