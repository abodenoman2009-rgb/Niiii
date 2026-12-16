import { encodePcmWav } from './dspMath';

/**
 * Generates a realistic harmonic vocal-like spoken phrase + studio accompaniment WAV sample
 * completely offline so users can immediately test all 32 DSP filters, A/B comparison, and export.
 */
export async function generateDemoVoiceSampleBlob(): Promise<Blob> {
  const sampleRate = 44100;
  const duration = 6.0;
  const frames = Math.floor(sampleRate * duration);
  const ctx = new OfflineAudioContext(2, frames, sampleRate);

  // Spoken-cadence formant phrases across 6 seconds
  const syllables = [
    { start: 0.2, len: 0.45, f0: 145, f1: 680, f2: 1250 },
    { start: 0.72, len: 0.35, f0: 162, f1: 520, f2: 1850 },
    { start: 1.15, len: 0.55, f0: 138, f1: 740, f2: 1180 },
    { start: 1.95, len: 0.4, f0: 155, f1: 480, f2: 1950 },
    { start: 2.45, len: 0.6, f0: 170, f1: 660, f2: 1400 },
    { start: 3.3, len: 0.45, f0: 148, f1: 700, f2: 1320 },
    { start: 3.85, len: 0.55, f0: 132, f1: 540, f2: 1720 },
    { start: 4.55, len: 0.75, f0: 150, f1: 620, f2: 1480 },
  ];

  for (const syl of syllables) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(syl.f0, syl.start);
    osc.frequency.linearRampToValueAtTime(syl.f0 * 0.91, syl.start + syl.len);

    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.value = syl.f1;
    formant1.Q.value = 3.2;

    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.value = syl.f2;
    formant2.Q.value = 4.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, syl.start);
    gain.gain.linearRampToValueAtTime(0.55, syl.start + 0.05);
    gain.gain.setValueAtTime(0.5, syl.start + syl.len - 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, syl.start + syl.len);

    osc.connect(formant1);
    osc.connect(formant2);
    formant1.connect(gain);
    formant2.connect(gain);
    gain.connect(ctx.destination);

    osc.start(syl.start);
    osc.stop(syl.start + syl.len + 0.02);
  }

  // Subtle room noise floor so Noise Reduction filter has real audible effect to clean!
  const noiseBuf = ctx.createBuffer(2, frames, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = noiseBuf.getChannelData(ch);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.015;
    }
  }
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = noiseBuf;
  noiseSrc.connect(ctx.destination);
  noiseSrc.start(0);

  const rendered = await ctx.startRendering();
  const wav = encodePcmWav([rendered.getChannelData(0), rendered.getChannelData(1)], sampleRate);
  return new Blob([wav.slice().buffer], { type: 'audio/wav' });
}

/**
 * Generates an ambient backing music loop WAV blob offline.
 */
export async function generateDemoMusicBlob(): Promise<Blob> {
  const sampleRate = 44100;
  const duration = 6.0;
  const frames = Math.floor(sampleRate * duration);
  const ctx = new OfflineAudioContext(2, frames, sampleRate);

  const chords = [
    [220, 261.63, 329.63],
    [174.61, 220, 261.63],
    [196, 246.94, 293.66],
    [164.81, 196, 246.94],
  ];

  chords.forEach((chord, idx) => {
    const start = idx * 1.5;
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.25);
      g.gain.linearRampToValueAtTime(0.001, start + 1.48);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.5);
    });
  });

  const rendered = await ctx.startRendering();
  const wav = encodePcmWav([rendered.getChannelData(0), rendered.getChannelData(1)], sampleRate);
  return new Blob([wav.slice().buffer], { type: 'audio/wav' });
}

/**
 * Generates a short animated WebM video clip with synchronized audio locally via Canvas + MediaRecorder
 * if supported by the browser, for instant video editing / audio extraction testing.
 */
export async function generateDemoVideoBlob(): Promise<Blob | null> {
  if (typeof MediaRecorder === 'undefined') return null;
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
    ? 'video/webm;codecs=vp8,opus'
    : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : '';
  if (!mime) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const c2d = canvas.getContext('2d');
  if (!c2d) return null;

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 220;
  gain.gain.value = 0.18;
  osc.connect(gain);
  gain.connect(dest);
  osc.start();

  const videoStream = canvas.captureStream(24);
  const combined = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  return new Promise((resolve) => {
    const chunks: BlobPart[] = [];
    const rec = new MediaRecorder(combined, { mimeType: mime });
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      osc.stop();
      audioCtx.close().catch(() => {});
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };

    let frame = 0;
    const totalFrames = 30; // ~1.25 seconds for snappy local preview
    const renderFrame = () => {
      c2d.fillStyle = '#08090C';
      c2d.fillRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < 16; i++) {
        const x = 60 + i * 34;
        const h = 44 + Math.abs(Math.sin(frame * 0.28 + i * 0.5)) * 145;
        c2d.fillStyle = i % 4 === 0 ? '#FFFFFF' : '#1AE1EE';
        c2d.fillRect(x, 175 - h / 2, 18, h);
      }
      c2d.fillStyle = '#F8FAFC';
      c2d.font = 'bold 20px sans-serif';
      c2d.fillText('Audio Studio Pro — Sample Clip', 165, 315);
    };

    const draw = () => {
      renderFrame();
      osc.frequency.setValueAtTime(190 + (frame % 12) * 18, audioCtx.currentTime);
      frame++;
      if (frame < totalFrames) {
        setTimeout(draw, 40);
      } else {
        rec.stop();
      }
    };

    renderFrame();
    rec.start();
    draw();
  });
}
