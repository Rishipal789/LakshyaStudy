export type AmbientTrackId = 'lofi' | 'rain' | 'forest' | 'white';

const TRACK_STORAGE_KEY = 'lakshyastudy_focus_music_track_v1';
const VOLUME_STORAGE_KEY = 'lakshyastudy_focus_music_vol_v1';

export function loadSavedAmbientTrack(): AmbientTrackId {
  try {
    const val = localStorage.getItem(TRACK_STORAGE_KEY);
    if (val === 'lofi' || val === 'rain' || val === 'forest' || val === 'white') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'lofi';
}

export function saveAmbientTrack(track: AmbientTrackId): void {
  try {
    localStorage.setItem(TRACK_STORAGE_KEY, track);
  } catch {
    // ignore
  }
}

export function loadSavedAmbientVolume(): number {
  try {
    const num = Number(localStorage.getItem(VOLUME_STORAGE_KEY));
    if (Number.isFinite(num) && num >= 0 && num <= 1) {
      return num;
    }
  } catch {
    // ignore
  }
  return 0.55;
}

export function saveAmbientVolume(volume: number): void {
  try {
    localStorage.setItem(VOLUME_STORAGE_KEY, String(Math.max(0, Math.min(1, volume))));
  } catch {
    // ignore
  }
}

/**
 * Self-contained offline-ready Web Audio ambient soundscape generator for Focus Timer.
 * Produces warm Lo-Fi study chords, steady Rainfall, Forest Breeze, and soft White Noise
 * with zero external audio URL dependencies.
 */
export class FocusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeIntervals: number[] = [];
  private stopTimeoutId: number | null = null;
  private currentTrack: AmbientTrackId | null = null;
  private volume = 0.55;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'white' | 'pink' | 'brown'): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * 0.4;
        }
      } else if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 1.4;
        }
      }
    }
    return buffer;
  }

  private clearActiveSources() {
    for (const id of this.activeIntervals) {
      window.clearInterval(id);
    }
    this.activeIntervals = [];

    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
      } catch {
        // already stopped
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
    this.currentTrack = null;
  }

  public start(track: AmbientTrackId, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (this.stopTimeoutId !== null) {
      window.clearTimeout(this.stopTimeoutId);
      this.stopTimeoutId = null;
    }

    this.volume = Math.max(0, Math.min(1, volume));
    this.clearActiveSources();
    this.currentTrack = track;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume * 0.55), now + 0.45);

    if (track === 'white') {
      this.setupWhiteNoise(ctx, this.masterGain);
    } else if (track === 'rain') {
      this.setupRain(ctx, this.masterGain);
    } else if (track === 'forest') {
      this.setupForest(ctx, this.masterGain);
    } else {
      this.setupLofi(ctx, this.masterGain);
    }
  }

  private setupWhiteNoise(ctx: AudioContext, dest: AudioNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 'pink');
    src.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 3400;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 140;

    const gain = ctx.createGain();
    gain.gain.value = 0.62;

    src.connect(lowpass);
    lowpass.connect(highpass);
    highpass.connect(gain);
    gain.connect(dest);
    src.start();

    this.activeNodes.push(src, lowpass, highpass, gain);
  }

  private setupRain(ctx: AudioContext, dest: AudioNode) {
    // Layer 1: Steady rain hiss (filtered pink noise)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.createNoiseBuffer(ctx, 'pink');
    rainSrc.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.65;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.58;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(dest);
    rainSrc.start();

    // Layer 2: Deep distant rain rumble (brown noise with slow swell)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.createNoiseBuffer(ctx, 'brown');
    rumbleSrc.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 380;

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.45;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 110;
    lfo.connect(lfoDepth);
    lfoDepth.connect(rumbleFilter.frequency);
    lfo.start();

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(dest);
    rumbleSrc.start();

    this.activeNodes.push(
      rainSrc,
      rainFilter,
      rainGain,
      rumbleSrc,
      rumbleFilter,
      rumbleGain,
      lfo,
      lfoDepth
    );
  }

  private setupForest(ctx: AudioContext, dest: AudioNode) {
    // Gentle swaying breeze through trees
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.createNoiseBuffer(ctx, 'brown');
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 440;
    windFilter.Q.value = 1.4;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 180;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.52;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(dest);
    windSrc.start();

    this.activeNodes.push(windSrc, windFilter, windLfo, windLfoGain, windGain);

    // Occasional distant soft nature bird-like harmonic flutter
    const chirpNotes = [1567.98, 1760.0, 2093.0, 1975.53];
    const intervalId = window.setInterval(() => {
      if (!this.ctx || this.currentTrack !== 'forest') return;
      if (Math.random() > 0.55) return;
      const t = this.ctx.currentTime;
      const baseFreq = chirpNotes[Math.floor(Math.random() * chirpNotes.length)];

      for (let step = 0; step < 2; step++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const start = t + step * 0.14;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, start);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * (step === 0 ? 1.12 : 0.94), start + 0.11);

        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.032, start + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

        osc.connect(g);
        g.connect(dest);
        osc.start(start);
        osc.stop(start + 0.16);
      }
    }, 2800);

    this.activeIntervals.push(intervalId);
  }

  private setupLofi(ctx: AudioContext, dest: AudioNode) {
    // Subtle warm vinyl warmth bed
    const vinylSrc = ctx.createBufferSource();
    vinylSrc.buffer = this.createNoiseBuffer(ctx, 'pink');
    vinylSrc.loop = true;

    const vinylFilter = ctx.createBiquadFilter();
    vinylFilter.type = 'bandpass';
    vinylFilter.frequency.value = 1800;
    vinylFilter.Q.value = 0.8;

    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0.06;

    vinylSrc.connect(vinylFilter);
    vinylFilter.connect(vinylGain);
    vinylGain.connect(dest);
    vinylSrc.start();

    // Shared warm low-pass filter for mellow electric-piano Rhodes chords
    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.value = 980;
    chordFilter.Q.value = 0.7;
    chordFilter.connect(dest);

    this.activeNodes.push(vinylSrc, vinylFilter, vinylGain, chordFilter);

    // Chill jazzy lo-fi progression: Cmaj9 -> Am9 -> Fmaj9 -> G6/9
    const chords: number[][] = [
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [110.0, 196.0, 246.94, 261.63, 329.63],
      [87.31, 174.61, 220.0, 261.63, 329.63],
      [98.0, 196.0, 220.0, 293.66, 329.63],
    ];

    let step = 0;

    const playChord = () => {
      if (!this.ctx || this.currentTrack !== 'lofi') return;
      const now = this.ctx.currentTime;
      const notes = chords[step % chords.length];
      step += 1;

      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const voiceGain = this.ctx.createGain();
        const onset = now + idx * 0.045; // gentle human strum

        osc.type = idx === 0 ? 'sine' : 'triangle';
        // Subtle lo-fi tape pitch drift
        const detuneCents = (Math.random() - 0.5) * 7;
        osc.frequency.setValueAtTime(freq, onset);
        osc.detune.setValueAtTime(detuneCents, onset);

        const peak = idx === 0 ? 0.14 : 0.075;
        voiceGain.gain.setValueAtTime(0.0001, onset);
        voiceGain.gain.linearRampToValueAtTime(peak, onset + 0.18);
        voiceGain.gain.exponentialRampToValueAtTime(peak * 0.55, onset + 1.9);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, onset + 3.4);

        osc.connect(voiceGain);
        voiceGain.connect(chordFilter);
        osc.start(onset);
        osc.stop(onset + 3.5);
      });
    };

    playChord();
    const intervalId = window.setInterval(playChord, 3400);
    this.activeIntervals.push(intervalId);
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && this.currentTrack) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume * 0.55), now + 0.08);
    }
  }

  public stop(): void {
    if (this.stopTimeoutId !== null) {
      window.clearTimeout(this.stopTimeoutId);
      this.stopTimeoutId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.14);
      this.stopTimeoutId = window.setTimeout(() => {
        this.stopTimeoutId = null;
        this.clearActiveSources();
      }, 160);
    } else {
      this.clearActiveSources();
    }
  }

  public dispose(): void {
    if (this.stopTimeoutId !== null) {
      window.clearTimeout(this.stopTimeoutId);
      this.stopTimeoutId = null;
    }
    this.clearActiveSources();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
