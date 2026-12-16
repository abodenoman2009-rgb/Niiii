import type { SfxCategory, SfxDefinition } from '../types/studio';
import { encodePcmWav } from './dspMath';

export const SFX_CATEGORIES: Array<{ id: SfxCategory; nameAr: string; nameEn: string }> = [
  { id: 'cinematic', nameAr: 'سينمائية', nameEn: 'Cinematic' },
  { id: 'horror', nameAr: 'رعب وتشويق', nameEn: 'Horror & Suspense' },
  { id: 'transitions', nameAr: 'انتقالات', nameEn: 'Transitions' },
  { id: 'laughter', nameAr: 'ضحك', nameEn: 'Laughter' },
  { id: 'applause', nameAr: 'تصفيق', nameEn: 'Applause' },
  { id: 'nature', nameAr: 'طبيعة', nameEn: 'Nature' },
  { id: 'rain_wind', nameAr: 'مطر ورياح', nameEn: 'Rain & Wind' },
  { id: 'notifications', nameAr: 'إشعارات', nameEn: 'Notifications' },
  { id: 'short_video', nameAr: 'مؤثرات الفيديو القصير', nameEn: 'Short Video SFX' },
];

export const SFX_LIBRARY: SfxDefinition[] = [
  // Cinematic
  { id: 'sfx-cin-boom', category: 'cinematic', nameAr: 'انفجار سينمائي عميق', nameEn: 'Cinematic Sub Boom', duration: 2.6, synthType: 'sub_boom' },
  { id: 'sfx-cin-riser', category: 'cinematic', nameAr: 'تصاعد درامي', nameEn: 'Dramatic Tension Riser', duration: 3.0, synthType: 'riser' },
  { id: 'sfx-cin-braam', category: 'cinematic', nameAr: 'نحاسيات سينمائية', nameEn: 'Epic Brass Braam', duration: 2.8, synthType: 'braam' },

  // Horror & Suspense
  { id: 'sfx-hor-drone', category: 'horror', nameAr: 'طنين رعب مظلم', nameEn: 'Dark Eerie Drone', duration: 3.5, synthType: 'horror_drone' },
  { id: 'sfx-hor-heart', category: 'horror', nameAr: 'نبض قلب متسارع', nameEn: 'Suspense Heartbeat', duration: 2.5, synthType: 'heartbeat' },
  { id: 'sfx-hor-sting', category: 'horror', nameAr: 'لسعة تشويق مفاجئة', nameEn: 'Tension Sting', duration: 1.8, synthType: 'horror_sting' },

  // Transitions
  { id: 'sfx-trn-whoosh', category: 'transitions', nameAr: 'هواء انتقال سريع', nameEn: 'Fast Whoosh', duration: 1.1, synthType: 'whoosh' },
  { id: 'sfx-trn-tape', category: 'transitions', nameAr: 'توقف شريط كاسيت', nameEn: 'Tape Stop', duration: 1.0, synthType: 'tape_stop' },
  { id: 'sfx-trn-glitch', category: 'transitions', nameAr: 'انتقال رقمي خاطف', nameEn: 'Digital Glitch Swipe', duration: 0.7, synthType: 'glitch' },

  // Laughter
  { id: 'sfx-lau-chuckle', category: 'laughter', nameAr: 'ضحكة مرحة متقطعة', nameEn: 'Playful Chuckle Burst', duration: 1.8, synthType: 'laugh_chuckle' },
  { id: 'sfx-lau-crowd', category: 'laughter', nameAr: 'ضحك جماعي خفيف', nameEn: 'Light Studio Laugh', duration: 2.2, synthType: 'laugh_crowd' },

  // Applause
  { id: 'sfx-app-clap', category: 'applause', nameAr: 'تصفيق جمهور متوسط', nameEn: 'Audience Applause', duration: 3.2, synthType: 'applause_crowd' },
  { id: 'sfx-app-single', category: 'applause', nameAr: 'تصفيقة حادة', nameEn: 'Crisp Single Clap', duration: 0.8, synthType: 'single_clap' },

  // Nature
  { id: 'sfx-nat-ocean', category: 'nature', nameAr: 'أمواج البحر الهادئة', nameEn: 'Ocean Surf Waves', duration: 4.0, synthType: 'ocean' },
  { id: 'sfx-nat-birds', category: 'nature', nameAr: 'زقزقة عصافير الصباح', nameEn: 'Morning Bird Chirps', duration: 3.0, synthType: 'birds' },

  // Rain & Wind
  { id: 'sfx-rw-rain', category: 'rain_wind', nameAr: 'مطر غزير متواصل', nameEn: 'Steady Rainfall', duration: 4.0, synthType: 'rain' },
  { id: 'sfx-rw-wind', category: 'rain_wind', nameAr: 'عصف رياح باردة', nameEn: 'Howling Wind Gust', duration: 3.5, synthType: 'wind' },

  // Notifications
  { id: 'sfx-not-chime', category: 'notifications', nameAr: 'رنين إشعار بلوري', nameEn: 'Crystal Chime Alert', duration: 1.1, synthType: 'chime' },
  { id: 'sfx-not-pop', category: 'notifications', nameAr: 'فقاعة رسالة لطيفة', nameEn: 'Soft Pop Ping', duration: 0.45, synthType: 'pop' },
  { id: 'sfx-not-success', category: 'notifications', nameAr: 'نغمة نجاح صاعدة', nameEn: 'Success Chord', duration: 1.2, synthType: 'success' },

  // Short Video SFX
  { id: 'sfx-sv-ding', category: 'short_video', nameAr: 'دينغ فكرة لامعة', nameEn: 'Idea Spark Ding', duration: 1.0, synthType: 'ding' },
  { id: 'sfx-sv-shutter', category: 'short_video', nameAr: 'غالق كاميرا', nameEn: 'Camera Shutter Click', duration: 0.45, synthType: 'shutter' },
  { id: 'sfx-sv-vine', category: 'short_video', nameAr: 'ضربة درامية قصيرة', nameEn: 'Dramatic Vine Thud', duration: 1.4, synthType: 'vine_thud' },
];

const sfxBlobCache = new Map<string, Blob>();

/**
 * Generates royalty-free procedural stereo WAV audio blobs using OfflineAudioContext.
 */
export async function synthesizeSfxBlob(sfx: SfxDefinition): Promise<Blob> {
  const cached = sfxBlobCache.get(sfx.id);
  if (cached) return cached;

  const sampleRate = 44100;
  const frames = Math.ceil(sfx.duration * sampleRate);
  const ctx = new OfflineAudioContext(2, frames, sampleRate);

  const createNoiseBuffer = (dur: number) => {
    const len = Math.floor(dur * sampleRate);
    const buf = ctx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.5;
      }
    }
    return buf;
  };

  const t0 = 0;
  const dur = sfx.duration;

  switch (sfx.synthType) {
    case 'sub_boom':
    case 'vine_thud': {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(sfx.synthType === 'vine_thud' ? 160 : 125, t0);
      osc.frequency.exponentialRampToValueAtTime(32, t0 + dur * 0.8);
      g.gain.setValueAtTime(0.95, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur);

      const nSrc = ctx.createBufferSource();
      nSrc.buffer = createNoiseBuffer(0.35);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 450;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.55, t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      nSrc.connect(lpf);
      lpf.connect(ng);
      ng.connect(ctx.destination);
      nSrc.start(t0);
      break;
    }

    case 'riser': {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(90, t0);
      osc.frequency.exponentialRampToValueAtTime(1100, t0 + dur);
      osc2.frequency.setValueAtTime(135, t0);
      osc2.frequency.exponentialRampToValueAtTime(1650, t0 + dur);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(280, t0);
      lpf.frequency.exponentialRampToValueAtTime(6500, t0 + dur);
      g.gain.setValueAtTime(0.02, t0);
      g.gain.exponentialRampToValueAtTime(0.75, t0 + dur * 0.92);
      g.gain.linearRampToValueAtTime(0.001, t0 + dur);
      osc.connect(lpf);
      osc2.connect(lpf);
      lpf.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc2.start(t0);
      osc.stop(t0 + dur);
      osc2.stop(t0 + dur);
      break;
    }

    case 'braam': {
      [55, 55.4, 82.5, 110].forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t0);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(1600, t0);
        lpf.frequency.exponentialRampToValueAtTime(260, t0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.01, t0);
        g.gain.linearRampToValueAtTime(0.25, t0 + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(lpf);
        lpf.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);
      });
      break;
    }

    case 'horror_drone': {
      [62, 65.5, 93].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 1 ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(f, t0);
        osc.frequency.linearRampToValueAtTime(f * 0.96, t0 + dur);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = 340;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.01, t0);
        g.gain.linearRampToValueAtTime(0.32, t0 + 0.7);
        g.gain.linearRampToValueAtTime(0.001, t0 + dur);
        osc.connect(lpf);
        lpf.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);
      });
      break;
    }

    case 'heartbeat': {
      [0.05, 0.28, 0.85, 1.08, 1.65, 1.88].forEach((beatT, idx) => {
        if (beatT >= dur) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx % 2 === 0 ? 78 : 64, beatT);
        osc.frequency.exponentialRampToValueAtTime(34, beatT + 0.16);
        g.gain.setValueAtTime(0.85, beatT);
        g.gain.exponentialRampToValueAtTime(0.001, beatT + 0.2);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(beatT);
        osc.stop(beatT + 0.21);
      });
      break;
    }

    case 'horror_sting': {
      [440, 466.16, 880, 932].forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t0);
        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.value = 1200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(bpf);
        bpf.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);
      });
      break;
    }

    case 'whoosh':
    case 'wind': {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = createNoiseBuffer(dur);
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.Q.value = sfx.synthType === 'wind' ? 4.5 : 1.6;
      bpf.frequency.setValueAtTime(180, t0);
      bpf.frequency.exponentialRampToValueAtTime(sfx.synthType === 'wind' ? 900 : 2200, t0 + dur * 0.45);
      bpf.frequency.exponentialRampToValueAtTime(200, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, t0);
      g.gain.linearRampToValueAtTime(0.85, t0 + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      nSrc.connect(bpf);
      bpf.connect(g);
      g.connect(ctx.destination);
      nSrc.start(t0);
      break;
    }

    case 'tape_stop': {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t0);
      osc.frequency.exponentialRampToValueAtTime(45, t0 + dur * 0.9);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 1800;
      g.gain.setValueAtTime(0.55, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur);
      break;
    }

    case 'glitch': {
      for (let i = 0; i < 8; i++) {
        const start = i * (dur / 8);
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(180 + ((i * 317) % 1400), start);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.32, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + dur / 9);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur / 8);
      }
      break;
    }

    case 'laugh_chuckle':
    case 'laugh_crowd': {
      const bursts = sfx.synthType === 'laugh_crowd' ? 9 : 6;
      for (let i = 0; i < bursts; i++) {
        const bt = 0.06 + i * 0.2;
        if (bt + 0.16 > dur) break;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        const baseF = sfx.synthType === 'laugh_crowd' ? 240 - i * 8 : 310 - i * 14;
        osc.frequency.setValueAtTime(baseF, bt);
        osc.frequency.exponentialRampToValueAtTime(baseF * 0.78, bt + 0.14);
        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.value = 950;
        formant.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.01, bt);
        g.gain.linearRampToValueAtTime(0.42, bt + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, bt + 0.15);
        osc.connect(formant);
        formant.connect(g);
        g.connect(ctx.destination);
        osc.start(bt);
        osc.stop(bt + 0.16);
      }
      break;
    }

    case 'applause_crowd': {
      for (let i = 0; i < 42; i++) {
        const ct = (i / 42) * (dur - 0.35) + Math.random() * 0.08;
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = createNoiseBuffer(0.09);
        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.value = 900 + Math.random() * 1400;
        bpf.Q.value = 1.4;
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 1.6 - 0.8;
        const envScale = Math.sin((ct / dur) * Math.PI);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.35 * Math.max(0.25, envScale), ct);
        g.gain.exponentialRampToValueAtTime(0.001, ct + 0.085);
        nSrc.connect(bpf);
        bpf.connect(g);
        g.connect(pan);
        pan.connect(ctx.destination);
        nSrc.start(ct);
      }
      break;
    }

    case 'single_clap': {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = createNoiseBuffer(0.18);
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.85, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.17);
      nSrc.connect(bpf);
      bpf.connect(g);
      g.connect(ctx.destination);
      nSrc.start(t0);
      break;
    }

    case 'ocean':
    case 'rain': {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = createNoiseBuffer(dur);
      const lpf = ctx.createBiquadFilter();
      lpf.type = sfx.synthType === 'ocean' ? 'lowpass' : 'bandpass';
      lpf.frequency.value = sfx.synthType === 'ocean' ? 680 : 2400;
      const g = ctx.createGain();
      if (sfx.synthType === 'ocean') {
        g.gain.setValueAtTime(0.12, t0);
        g.gain.linearRampToValueAtTime(0.68, t0 + dur * 0.45);
        g.gain.linearRampToValueAtTime(0.08, t0 + dur);
      } else {
        g.gain.setValueAtTime(0.05, t0);
        g.gain.linearRampToValueAtTime(0.42, t0 + 0.4);
        g.gain.linearRampToValueAtTime(0.42, t0 + dur - 0.4);
        g.gain.linearRampToValueAtTime(0.01, t0 + dur);
      }
      nSrc.connect(lpf);
      lpf.connect(g);
      g.connect(ctx.destination);
      nSrc.start(t0);
      break;
    }

    case 'birds': {
      [0.15, 0.55, 1.15, 1.65, 2.2].forEach((bt, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f = 2200 + idx * 240;
        osc.frequency.setValueAtTime(f, bt);
        osc.frequency.exponentialRampToValueAtTime(f * 1.45, bt + 0.08);
        osc.frequency.exponentialRampToValueAtTime(f * 0.9, bt + 0.18);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, bt);
        g.gain.linearRampToValueAtTime(0.32, bt + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, bt + 0.22);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(bt);
        osc.stop(bt + 0.23);
      });
      break;
    }

    case 'chime':
    case 'ding': {
      [880, 1318.5, 1760].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0 + idx * 0.04);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.4 / (idx + 1), t0 + idx * 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0 + idx * 0.04);
        osc.stop(t0 + dur);
      });
      break;
    }

    case 'pop': {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, t0);
      osc.frequency.exponentialRampToValueAtTime(980, t0 + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.65, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.15);
      break;
    }

    case 'success': {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const start = idx * 0.08;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28, start);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(start);
        osc.stop(t0 + dur);
      });
      break;
    }

    case 'shutter': {
      [0, 0.09].forEach((st) => {
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = createNoiseBuffer(0.05);
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.value = 1800;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.75, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.045);
        nSrc.connect(hpf);
        hpf.connect(g);
        g.connect(ctx.destination);
        nSrc.start(st);
      });
      break;
    }
  }

  const rendered = await ctx.startRendering();
  const wavBytes = encodePcmWav(
    [rendered.getChannelData(0), rendered.getChannelData(1)],
    sampleRate
  );
  const blob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
  sfxBlobCache.set(sfx.id, blob);
  return blob;
}
