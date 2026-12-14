import { AmbientSoundType } from '../types/focus';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeFilter: BiquadFilterNode | null = null;
  private activeGain: GainNode | null = null;
  private currentType: AmbientSoundType = 'none';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    flavor: 'rain' | 'brown-noise' | 'soft-drift'
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const seconds = 4;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const output = buffer.getChannelData(ch);
      let lastOut = 0;
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;

      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        if (flavor === 'brown-noise') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          output[i] = lastOut * 2.6;
        } else if (flavor === 'soft-drift') {
          // Pink-ish smoothed noise
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.09;
        } else {
          // Gentle rainfall texture: modulated filtered noise
          const dropEnvelope = 0.75 + 0.25 * Math.sin((i / sampleRate) * 0.9 + ch);
          lastOut = (lastOut + 0.06 * white) / 1.06;
          output[i] = (white * 0.18 + lastOut * 1.4) * 0.35 * dropEnvelope;
        }
      }
    }
    return buffer;
  }

  startAmbient(type: AmbientSoundType, volume: number): void {
    if (type === 'none') {
      this.stopAmbient();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.currentType === type && this.activeGain) {
      this.activeGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, volume)) * 0.35,
        ctx.currentTime,
        0.15
      );
      return;
    }

    this.stopAmbient();

    const buffer = this.createNoiseBuffer(ctx, type);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (type === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.55;
    } else if (type === 'brown-noise') {
      filter.type = 'lowpass';
      filter.frequency.value = 380;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 720;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.005, Math.min(1, volume) * 0.35),
      ctx.currentTime + 0.6
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.activeSource = source;
    this.activeFilter = filter;
    this.activeGain = gain;
    this.currentType = type;
  }

  setVolume(volume: number): void {
    if (!this.ctx || !this.activeGain) return;
    this.activeGain.gain.setTargetAtTime(
      Math.max(0, Math.min(1, volume)) * 0.35,
      this.ctx.currentTime,
      0.1
    );
  }

  stopAmbient(): void {
    try {
      if (this.activeSource) {
        this.activeSource.stop();
        this.activeSource.disconnect();
      }
      if (this.activeFilter) {
        this.activeFilter.disconnect();
      }
      if (this.activeGain) {
        this.activeGain.disconnect();
      }
    } catch {
      // Ignore cleanup errors on already-stopped nodes
    }
    this.activeSource = null;
    this.activeFilter = null;
    this.activeGain = null;
    this.currentType = 'none';
  }

  playCompletionChime(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 warm triad
    const masterLevel = Math.max(0.08, Math.min(1, volume) * 0.25);

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(masterLevel, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.8);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 1.9);
    });
  }
}

export const soundEngine = new SoundEngine();
