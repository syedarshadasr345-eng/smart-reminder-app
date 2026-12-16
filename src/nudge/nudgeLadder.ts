import type { AppSettings, Reminder } from '../types/reminder';
import { shouldAllowAlertSound } from '../engine/scheduler';
import {
  playGentleChime,
  speakReminder,
  stopSpeech,
  triggerGentleVibration,
} from './sound';

export const DEFAULT_NUDGE_REPEAT_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_NUDGE_REPEATS = 3;

/**
 * Stage 2 hook: caregiver notification will be implemented here.
 * Currently intentionally does nothing in Stage 1.
 */
export function notifyCaregiver(_reminder: Reminder): void {
  void _reminder;
}

export interface NudgeCallbacks {
  playChime?: () => Promise<boolean>;
  vibrate?: () => void;
  speak?: (title: string) => boolean;
  cancelSpeech?: () => void;
  onNotifyCaregiver?: (reminder: Reminder) => void;
  onAudioBlocked?: () => void;
  onFinalNudge?: (reminder: Reminder) => void;
}

export class NudgeLadderController {
  private timerId: number | null = null;
  private activeReminderId: string | null = null;
  private repeatCount = 0;

  start(
    reminder: Reminder,
    settings: AppSettings,
    callbacks: NudgeCallbacks = {},
    repeatIntervalMs = DEFAULT_NUDGE_REPEAT_MS
  ): void {
    this.stop(callbacks.cancelSpeech);

    this.activeReminderId = reminder.id;
    this.repeatCount = 0;

    const playChimeFn = callbacks.playChime ?? playGentleChime;
    const vibrateFn = callbacks.vibrate ?? triggerGentleVibration;
    const speakFn = callbacks.speak ?? speakReminder;
    const caregiverFn = callbacks.onNotifyCaregiver ?? notifyCaregiver;

    const runChimeAndVibrate = () => {
      const allowSound = shouldAllowAlertSound(reminder, new Date(), settings);
      if (!allowSound) return;

      vibrateFn();
      void playChimeFn().then((played) => {
        if (!played && this.activeReminderId === reminder.id) {
          callbacks.onAudioBlocked?.();
        }
      });
    };

    // Step 1: Initial chime + short vibration
    runChimeAndVibrate();

    // Step 2 -> Step 3 -> Step 4 schedule
    const scheduleNext = () => {
      if (this.activeReminderId !== reminder.id) return;

      this.timerId = window.setTimeout(() => {
        if (this.activeReminderId !== reminder.id) return;

        if (this.repeatCount < MAX_NUDGE_REPEATS) {
          this.repeatCount += 1;
          runChimeAndVibrate();
          scheduleNext();
          return;
        }

        // Step 3: Speak aloud after the 3 repeats (if voice is enabled and sound is allowed)
        const allowVoice =
          settings.voiceEnabled && shouldAllowAlertSound(reminder, new Date(), settings);
        if (allowVoice) {
          speakFn(reminder.title);
        }

        // Step 4: Stage 2 caregiver hook + final nudge notification
        caregiverFn(reminder);
        callbacks.onFinalNudge?.(reminder);
        this.timerId = null;
      }, repeatIntervalMs);
    };

    scheduleNext();
  }

  stop(cancelSpeechFn: () => void = stopSpeech): void {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.activeReminderId = null;
    this.repeatCount = 0;
    cancelSpeechFn();
  }

  getActiveReminderId(): string | null {
    return this.activeReminderId;
  }
}
