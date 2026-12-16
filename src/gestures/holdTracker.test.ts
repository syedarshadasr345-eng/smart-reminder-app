import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FLICKER_TOLERANCE_MS,
  GestureHoldTracker,
  MIN_GESTURE_CONFIDENCE,
  TRIGGER_COOLDOWN_MS,
  mapGestureToAction,
  type HoldTrackerStatus,
} from './holdTracker';

function stepFrames(
  tracker: GestureHoldTracker,
  durationMs: number,
  categoryName: string | null,
  score = 0.9,
  hasActiveAlert = true,
  frameMs = 100
): HoldTrackerStatus {
  const steps = Math.max(1, Math.round(durationMs / frameMs));
  let lastStatus = tracker.update({ categoryName, score, nowMs: Date.now(), hasActiveAlert });
  for (let i = 0; i < steps; i++) {
    vi.advanceTimersByTime(frameMs);
    lastStatus = tracker.update({ categoryName, score, nowMs: Date.now(), hasActiveAlert });
  }
  return lastStatus;
}

describe('GestureHoldTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('maps only Thumb_Up, Open_Palm, and Thumb_Down above minimum confidence', () => {
    expect(mapGestureToAction('Thumb_Up', MIN_GESTURE_CONFIDENCE)).toEqual({
      gesture: 'Thumb_Up',
      action: 'done',
    });
    expect(mapGestureToAction('Open_Palm', 0.9)).toEqual({
      gesture: 'Open_Palm',
      action: 'snooze',
    });
    expect(mapGestureToAction('Thumb_Down', 0.85)).toEqual({
      gesture: 'Thumb_Down',
      action: 'not_done',
    });
    expect(mapGestureToAction('Victory', 0.99)).toBeNull();
    expect(mapGestureToAction('Thumb_Up', 0.69)).toBeNull();
  });

  it('does nothing and resets when there is no active alert', () => {
    const tracker = new GestureHoldTracker(1);
    const s1 = stepFrames(tracker, 500, 'Thumb_Up', 0.9, true);
    expect(s1.isHolding).toBe(true);

    vi.advanceTimersByTime(100);
    const s2 = tracker.update({
      categoryName: 'Thumb_Up',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: false,
    });
    expect(s2.isHolding).toBe(false);
    expect(s2.progress).toBe(0);
    expect(s2.triggeredAction).toBeNull();
  });

  it('triggers done after holding Thumb_Up continuously for 1 second', () => {
    const tracker = new GestureHoldTracker(1);
    const mid = stepFrames(tracker, 500, 'Thumb_Up', 0.85, true);
    expect(mid.progress).toBeCloseTo(0.5, 2);
    expect(mid.triggeredAction).toBeNull();

    let triggered: HoldTrackerStatus | null = null;
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(100);
      triggered = tracker.update({
        categoryName: 'Thumb_Up',
        score: 0.85,
        nowMs: Date.now(),
        hasActiveAlert: true,
      });
    }
    expect(triggered?.triggeredAction).toBe('done');
    expect(triggered?.cooldownRemainingMs).toBe(TRIGGER_COOLDOWN_MS);
  });

  it('respects 1.5s hold setting', () => {
    const tracker = new GestureHoldTracker(1.5);
    const before = stepFrames(tracker, 1400, 'Open_Palm', 0.9, true);
    expect(before.triggeredAction).toBeNull();

    vi.advanceTimersByTime(100);
    const after = tracker.update({
      categoryName: 'Open_Palm',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(after.triggeredAction).toBe('snooze');
  });

  it('respects 2s hold setting', () => {
    const tracker = new GestureHoldTracker(2);
    const before = stepFrames(tracker, 1900, 'Thumb_Down', 0.9, true);
    expect(before.triggeredAction).toBeNull();

    vi.advanceTimersByTime(100);
    const after = tracker.update({
      categoryName: 'Thumb_Down',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(after.triggeredAction).toBe('not_done');
  });

  it('tolerates brief gesture loss <= 300ms without resetting progress', () => {
    const tracker = new GestureHoldTracker(1);
    stepFrames(tracker, 500, 'Thumb_Up', 0.9, true);

    // 200ms drop (within 300ms flicker tolerance)
    vi.advanceTimersByTime(200);
    const flicker = tracker.update({
      categoryName: null,
      score: 0,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(flicker.isHolding).toBe(true);
    expect(flicker.activeGesture).toBe('Thumb_Up');

    // Resume at +250ms total from last match
    vi.advanceTimersByTime(50);
    const resumed = tracker.update({
      categoryName: 'Thumb_Up',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(resumed.isHolding).toBe(true);
    expect(resumed.progress).toBeCloseTo(0.75, 2);

    // Finish remaining 250ms
    vi.advanceTimersByTime(150);
    tracker.update({ categoryName: 'Thumb_Up', score: 0.9, nowMs: Date.now(), hasActiveAlert: true });
    vi.advanceTimersByTime(100);
    const done = tracker.update({
      categoryName: 'Thumb_Up',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(done.triggeredAction).toBe('done');
  });

  it('resets progress if gesture is lost for more than 300ms', () => {
    const tracker = new GestureHoldTracker(1);
    stepFrames(tracker, 700, 'Thumb_Up', 0.9, true);

    vi.advanceTimersByTime(FLICKER_TOLERANCE_MS + 50);
    const lost = tracker.update({
      categoryName: null,
      score: 0,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(lost.isHolding).toBe(false);
    expect(lost.progress).toBe(0);

    // Holding 500ms after loss is not enough to trigger
    const partial = stepFrames(tracker, 500, 'Thumb_Up', 0.9, true);
    expect(partial.triggeredAction).toBeNull();
  });

  it('resets immediately when switching from one recognized gesture to another', () => {
    const tracker = new GestureHoldTracker(1);
    stepFrames(tracker, 800, 'Thumb_Up', 0.9, true);

    vi.advanceTimersByTime(100);
    const switched = tracker.update({
      categoryName: 'Open_Palm',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(switched.activeGesture).toBe('Open_Palm');
    expect(switched.activeAction).toBe('snooze');
    expect(switched.progress).toBe(0);
    expect(switched.triggeredAction).toBeNull();
  });

  it('ignores low-confidence frames and resets after flicker window', () => {
    const tracker = new GestureHoldTracker(1);
    stepFrames(tracker, 400, 'Thumb_Up', 0.85, true);

    vi.advanceTimersByTime(350);
    const low = tracker.update({
      categoryName: 'Thumb_Up',
      score: 0.4,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(low.isHolding).toBe(false);
  });

  it('enforces 3 second cooldown after a trigger and allows triggering again afterward', () => {
    const tracker = new GestureHoldTracker(1);
    const fired = stepFrames(tracker, 1000, 'Thumb_Up', 0.9, true);
    expect(fired.triggeredAction).toBe('done');

    // During cooldown (2000ms later, 1000ms remaining)
    vi.advanceTimersByTime(2000);
    const blocked = tracker.update({
      categoryName: 'Thumb_Up',
      score: 0.9,
      nowMs: Date.now(),
      hasActiveAlert: true,
    });
    expect(blocked.isHolding).toBe(false);
    expect(blocked.cooldownRemainingMs).toBe(1000);
    expect(blocked.triggeredAction).toBeNull();

    // Cooldown ends at +1000ms
    vi.advanceTimersByTime(1000);
    const nextRun = stepFrames(tracker, 1000, 'Thumb_Up', 0.9, true);
    expect(nextRun.triggeredAction).toBe('done');
  });

  it('supports updating hold duration dynamically via setHoldSeconds', () => {
    const tracker = new GestureHoldTracker(1);
    tracker.setHoldSeconds(2);
    const mid = stepFrames(tracker, 1500, 'Thumb_Up', 0.9, true);
    expect(mid.triggeredAction).toBeNull();

    let final: HoldTrackerStatus | null = null;
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(100);
      final = tracker.update({
        categoryName: 'Thumb_Up',
        score: 0.9,
        nowMs: Date.now(),
        hasActiveAlert: true,
      });
    }
    expect(final?.triggeredAction).toBe('done');
  });

  it('handles interrupted transition where frame gap > 300ms resets hold start', () => {
    const tracker = new GestureHoldTracker(1);
    const t0 = Date.now();
    tracker.update({ categoryName: 'Thumb_Up', score: 0.9, nowMs: t0, hasActiveAlert: true });
    const res = tracker.update({
      categoryName: 'Thumb_Up',
      score: 0.9,
      nowMs: t0 + 600,
      hasActiveAlert: true,
    });
    expect(res.progress).toBe(0);
    expect(res.triggeredAction).toBeNull();
  });
});
