import { AmbientSoundType } from '../types/focus';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeFilter: BiquadFilterNode | null = null;
  private activeGain: GainNode | null = null;
  private currentType: AmbientSoundType = 'none';

  private resumeListenerAttached = false;

  private attachGestureResume(ctx: AudioContext): void {
    if (this.resumeListenerAttached || typeof window === 'undefined') return;
    this.resumeListenerAttached = true;
    const unlock = () => {
      this.resumeListenerAttached = false;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { capture: true, once: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, once: true, passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const userActivation = (
        navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }
      ).userActivation;
      if (userActivation && !userActivation.hasBeenActive) {
        return null;
      }
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      const userActivation = (
        navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }
      ).userActivation;
      if (!userActivation || userActivation.hasBeenActive) {
        void this.ctx.resume().catch(() => {});
      } else {
        this.attachGestureResume(this.ctx);
      }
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
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.09;
        } else {
          const dropEnvelope = 0.75 + 0.25 * Math.sin((i / sampleRate) * 0.9 + ch);
          lastOut = (lastOut + 0.06 * white) / 1.06;
          output[i] = (white * 0.18 + lastOut * 1.4) * 0.35 * dropEnvelope;
        }
      }
    }
    return buffer;
  }

  private fadeAndReleaseNodes(
    source: AudioBufferSourceNode | null,
    filter: BiquadFilterNode | null,
    gain: GainNode | null
  ): void {
    const ctx = this.ctx;
    if (!source || !gain || !ctx) return;

    if (ctx.state !== 'running') {
      try {
        source.stop();
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already-stopped node errors
      }
      return;
    }

    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      source.onended = () => {
        try {
          source.disconnect();
          filter?.disconnect();
          gain.disconnect();
        } catch {
          // Ignore teardown errors
        }
      };
      source.stop(now + 0.24);
    } catch {
      try {
        source.stop();
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already-stopped node errors
      }
    }
  }

  private idleSuspendTimer: number | null = null;

  private clearIdleSuspend(): void {
    if (this.idleSuspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.idleSuspendTimer);
      this.idleSuspendTimer = null;
    }
  }

  private scheduleIdleSuspend(): void {
    if (typeof window === 'undefined') return;
    this.clearIdleSuspend();
    this.idleSuspendTimer = window.setTimeout(() => {
      this.idleSuspendTimer = null;
      if (
        this.ctx &&
        this.ctx.state === 'running' &&
        !this.activeSource
      ) {
        void this.ctx.suspend().catch(() => {});
      }
    }, 350);
  }

  startAmbient(type: AmbientSoundType, volume: number): void {
    if (type === 'none') {
      this.stopAmbient();
      return;
    }

    this.clearIdleSuspend();
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.currentType === type && this.activeGain) {
      this.activeGain.gain.setTargetAtTime(
        Math.max(0.0001, Math.min(1, volume) * 0.35),
        ctx.currentTime,
        0.15
      );
      return;
    }

    // Crossfade out previous ambient source smoothly without pops
    if (this.activeSource) {
      this.fadeAndReleaseNodes(
        this.activeSource,
        this.activeFilter,
        this.activeGain
      );
      this.activeSource = null;
      this.activeFilter = null;
      this.activeGain = null;
      this.currentType = 'none';
    }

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
      ctx.currentTime + 0.55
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
      Math.max(0.0001, Math.min(1, volume) * 0.35),
      this.ctx.currentTime,
      0.1
    );
  }

  stopAmbient(): void {
    if (this.activeSource) {
      this.fadeAndReleaseNodes(
        this.activeSource,
        this.activeFilter,
        this.activeGain
      );
      this.scheduleIdleSuspend();
    }
    this.activeSource = null;
    this.activeFilter = null;
    this.activeGain = null;
    this.currentType = 'none';
  }

  playCompletionChime(volume: number): void {
    this.clearIdleSuspend();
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

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };

      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 1.9);
    });
  }
}

export const soundEngine = new SoundEngine();
