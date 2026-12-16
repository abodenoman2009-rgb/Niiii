/**
 * Dedicated Web Worker for heavy waveform peak extraction and RMS chunking
 * so large audio/video buffers never freeze the UI thread.
 */
self.onmessage = (event: MessageEvent<{ id: string; samples: Float32Array; targetBins: number }>) => {
  const { id, samples, targetBins } = event.data;
  const len = samples.length;
  const bins = Math.max(32, targetBins || 180);
  const step = Math.max(1, Math.floor(len / bins));
  const peaks: number[] = [];

  for (let i = 0; i < bins; i++) {
    const start = i * step;
    const end = Math.min(len, start + step);
    let maxVal = 0;
    for (let j = start; j < end; j++) {
      const v = Math.abs(samples[j]);
      if (v > maxVal) maxVal = v;
    }
    peaks.push(Number(Math.max(0.03, Math.min(1, maxVal)).toFixed(3)));
  }

  self.postMessage({ id, peaks });
};
