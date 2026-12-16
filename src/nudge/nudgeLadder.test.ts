import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../storage/reminderStorage';
import type { Reminder } from '../types/reminder';
import {
  DEFAULT_NUDGE_REPEAT_MS,
  MAX_NUDGE_REPEATS,
  NudgeLadderController,
} from './nudgeLadder';

function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'rem_nudge_1',
    title: 'Take evening tablet',
    dueAt: new Date(2026, 11, 16, 14, 0, 0, 0).toISOString(),
    repeat: 'none',
    category: 'medicine',
    status: 'pending',
    createdAt: new Date(2026, 11, 16, 8, 0, 0, 0).toISOString(),
    updatedAt: new Date(2026, 11, 16, 8, 0, 0, 0).toISOString(),
    ...overrides,
  };
}

describe('NudgeLadderController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 14, 0, 0, 0));
    if (typeof globalThis.window === 'undefined') {
      (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('plays initial chime, repeats 3 times every 5 minutes, then speaks and triggers caregiver hook', async () => {
    const playChime = vi.fn().mockResolvedValue(true);
    const vibrate = vi.fn();
    const speak = vi.fn().mockReturnValue(true);
    const cancelSpeech = vi.fn();
    const onNotifyCaregiver = vi.fn();
    const onFinalNudge = vi.fn();

    const ladder = new NudgeLadderController();
    const reminder = makeReminder();

    ladder.start(reminder, { ...DEFAULT_SETTINGS, soundEnabled: true, voiceEnabled: true }, {
      playChime,
      vibrate,
      speak,
      cancelSpeech,
      onNotifyCaregiver,
      onFinalNudge,
    });

    // Step 1: Immediate initial chime
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(speak).not.toHaveBeenCalled();

    // Step 2: 3 repeats every 5 minutes
    for (let i = 1; i <= MAX_NUDGE_REPEATS; i++) {
      vi.advanceTimersByTime(DEFAULT_NUDGE_REPEAT_MS);
      expect(playChime).toHaveBeenCalledTimes(1 + i);
      expect(speak).not.toHaveBeenCalled();
    }

    // Step 3 & 4: After 3 repeats, speaks aloud and invokes caregiver hook
    vi.advanceTimersByTime(DEFAULT_NUDGE_REPEAT_MS);
    expect(speak).toHaveBeenCalledWith('Take evening tablet');
    expect(onNotifyCaregiver).toHaveBeenCalledWith(reminder);
    expect(onFinalNudge).toHaveBeenCalledWith(reminder);

    ladder.stop(cancelSpeech);
  });

  it('stops immediately when user responds and cancels timers + speech', () => {
    const playChime = vi.fn().mockResolvedValue(true);
    const vibrate = vi.fn();
    const speak = vi.fn().mockReturnValue(true);
    const cancelSpeech = vi.fn();
    const onFinalNudge = vi.fn();

    const ladder = new NudgeLadderController();
    ladder.start(makeReminder(), DEFAULT_SETTINGS, {
      playChime,
      vibrate,
      speak,
      cancelSpeech,
      onFinalNudge,
    });

    expect(playChime).toHaveBeenCalledTimes(1);
    ladder.stop(cancelSpeech);
    expect(cancelSpeech).toHaveBeenCalled();

    vi.advanceTimersByTime(DEFAULT_NUDGE_REPEAT_MS * 6);
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(speak).not.toHaveBeenCalled();
    expect(onFinalNudge).not.toHaveBeenCalled();
  });

  it('respects voiceEnabled=false and does not speak aloud', () => {
    const playChime = vi.fn().mockResolvedValue(true);
    const speak = vi.fn();
    const onFinalNudge = vi.fn();

    const ladder = new NudgeLadderController();
    ladder.start(
      makeReminder(),
      { ...DEFAULT_SETTINGS, voiceEnabled: false },
      { playChime, vibrate: vi.fn(), speak, cancelSpeech: vi.fn(), onFinalNudge }
    );

    vi.advanceTimersByTime(DEFAULT_NUDGE_REPEAT_MS * 4);
    expect(speak).not.toHaveBeenCalled();
    expect(onFinalNudge).toHaveBeenCalledTimes(1);
  });

  it('triggers onAudioBlocked when chime is blocked by browser autoplay policy', async () => {
    const playChime = vi.fn().mockResolvedValue(false);
    const onAudioBlocked = vi.fn();

    const ladder = new NudgeLadderController();
    ladder.start(makeReminder(), DEFAULT_SETTINGS, {
      playChime,
      vibrate: vi.fn(),
      speak: vi.fn(),
      cancelSpeech: vi.fn(),
      onAudioBlocked,
    });

    await Promise.resolve();
    expect(onAudioBlocked).toHaveBeenCalledTimes(1);
    ladder.stop(vi.fn());
  });
});
