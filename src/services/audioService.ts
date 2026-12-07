class AudioService {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  playAlertChime() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Audio playback fails silently if browser policy blocks autoplay
    }
  }

  playCompleteChime() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5

      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // Audio playback fails silently if browser policy blocks autoplay
    }
  }

  playFocusChime() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      // Soft singing bowl / chime harmonic
      const freqs = [440, 880, 1320];
      const now = ctx.currentTime;

      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const initialVol = 0.08 / (idx + 1);
        gain.gain.setValueAtTime(initialVol, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 1.8);
      });
    } catch {
      // Ignore
    }
  }

  // Synthesized gentle ambient soundscapes for deep focus
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceStopTimer: ReturnType<typeof setTimeout> | null = null;
  private ambiencePlaying = false;
  private currentSoundscape: 'rain' | 'brown' | 'forest' | 'cafe' = 'rain';

  startAmbience(soundscape: 'rain' | 'brown' | 'forest' | 'cafe' = 'rain', volume = 0.06) {
    try {
      this.currentSoundscape = soundscape;
      const ctx = this.getContext();
      if (!ctx) return;

      if (this.ambienceStopTimer) {
        clearTimeout(this.ambienceStopTimer);
        this.ambienceStopTimer = null;
      }

      if (this.ambiencePlaying) {
        this.stopAmbienceImmediate();
      }

      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      // Pink/Brown noise generator
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      // Filter based on selected soundscape
      const filter = ctx.createBiquadFilter();
      if (soundscape === 'brown') {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, ctx.currentTime);
      } else if (soundscape === 'forest') {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(850, ctx.currentTime);
        filter.Q.setValueAtTime(1.2, ctx.currentTime);
      } else if (soundscape === 'cafe') {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(500, ctx.currentTime);
      } else {
        // rain (default)
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(750, ctx.currentTime);
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.01, volume), ctx.currentTime + 1.2);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start();
      this.ambienceSource = noise;
      this.ambienceGain = gain;
      this.ambiencePlaying = true;
    } catch {
      // Audio playback fails silently if browser policy blocks autoplay
    }
  }

  private stopAmbienceImmediate() {
    try {
      this.ambienceSource?.stop();
      this.ambienceSource?.disconnect();
      this.ambienceGain?.disconnect();
    } catch {
      // Ignore if already stopped
    }
    this.ambienceSource = null;
    this.ambienceGain = null;
    this.ambiencePlaying = false;
  }

  setAmbienceVolume(volume: number) {
    try {
      if (this.ambienceGain && this.ctx) {
        const safeVol = Math.max(0.005, Math.min(0.2, volume));
        this.ambienceGain.gain.setValueAtTime(safeVol, this.ctx.currentTime);
      }
    } catch {
      // Ignore
    }
  }

  getCurrentSoundscape() {
    return this.currentSoundscape;
  }

  stopAmbience() {
    try {
      if (!this.ambiencePlaying || !this.ambienceSource || !this.ambienceGain) return;
      const ctx = this.getContext();
      if (ctx) {
        this.ambienceGain.gain.setValueAtTime(this.ambienceGain.gain.value, ctx.currentTime);
        this.ambienceGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        this.ambienceStopTimer = setTimeout(() => {
          this.stopAmbienceImmediate();
          this.ambienceStopTimer = null;
        }, 500);
      } else {
        this.stopAmbienceImmediate();
      }
    } catch {
      this.ambiencePlaying = false;
    }
  }

  isAmbienceActive() {
    return this.ambiencePlaying;
  }

  unlockAudio() {
    try {
      const ctx = this.getContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume();
      }
    } catch {
      // Ignore
    }
  }

  triggerHaptic(type: 'light' | 'medium' | 'success' | 'alert' = 'light') {
    if (typeof window === 'undefined' || !('navigator' in window) || !navigator.vibrate) {
      return;
    }
    try {
      switch (type) {
        case 'light':
          navigator.vibrate(12);
          break;
        case 'medium':
          navigator.vibrate(28);
          break;
        case 'success':
          navigator.vibrate([15, 40, 20]);
          break;
        case 'alert':
          navigator.vibrate([60, 50, 70]);
          break;
      }
    } catch {
      // Haptics unsupported or disabled by OS
    }
  }
}

export const audioService = new AudioService();
