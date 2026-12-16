type AudioContextConstructor = typeof AudioContext;

let sharedCtx: AudioContext | null = null;
let unlockedFlag = false;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

function getOrCreateContext(): AudioContext | null {
  try {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new Ctor();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function isAudioUnlocked(): boolean {
  if (!sharedCtx) return unlockedFlag;
  return sharedCtx.state === 'running' || unlockedFlag;
}

/**
 * Must be called inside a user gesture (click / tap / keydown).
 * Returns true if audio is ready to play, false if still blocked.
 */
export async function unlockAudio(): Promise<boolean> {
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (ctx.state === 'running') {
      // Play an inaudible 1ms warm-up buffer to ensure iOS Safari unlocks playback
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {
        // Ignore warm-up error if context already running
      }
      unlockedFlag = true;
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Plays a soft two-tone bell chime synthesized via Web Audio API.
 * Returns false if audio playback is blocked by browser autoplay policy.
 */
export async function playGentleChime(): Promise<boolean> {
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state !== 'running') {
      return false;
    }

    unlockedFlag = true;
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, startOffset: 0, duration: 0.45 }, // C5
      { freq: 659.25, startOffset: 0.16, duration: 0.6 }, // E5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.startOffset);

      gain.gain.setValueAtTime(0.001, now + note.startOffset);
      gain.gain.linearRampToValueAtTime(0.11, now + note.startOffset + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + note.startOffset + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };

      osc.start(now + note.startOffset);
      osc.stop(now + note.startOffset + note.duration + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}

export function triggerGentleVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 80, 120]);
    }
  } catch {
    // Ignore unsupported or blocked vibration
  }
}

export function triggerShortHaptic(enabled: boolean): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(25);
    }
  } catch {
    // Ignore unsupported or blocked vibration
  }
}

export function speakReminder(title: string): boolean {
  try {
    if (
      typeof window === 'undefined' ||
      typeof window.speechSynthesis === 'undefined' ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return false;
    }

    const synth = window.speechSynthesis;
    const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
    const suitableVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0] || null;

    if (voices.length > 0 && !suitableVoice) {
      return false;
    }

    synth.cancel();
    const cleanTitle = title.trim();
    if (!cleanTitle) return false;

    const utterance = new SpeechSynthesisUtterance(`Time to ${cleanTitle}`);
    utterance.rate = 0.94;
    utterance.pitch = 1.0;
    utterance.volume = 0.9;
    if (suitableVoice) {
      utterance.voice = suitableVoice;
    }

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeech(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined') {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}
