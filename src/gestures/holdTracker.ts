import type { GestureHoldSeconds } from '../types/reminder';

export const MIN_GESTURE_CONFIDENCE = 0.7;
export const FLICKER_TOLERANCE_MS = 300;
export const TRIGGER_COOLDOWN_MS = 3000;

export type RecognizedGestureName = 'Thumb_Up' | 'Open_Palm' | 'Thumb_Down';
export type GestureAction = 'done' | 'snooze' | 'not_done';

export const GESTURE_TO_ACTION: Record<RecognizedGestureName, GestureAction> = {
  Thumb_Up: 'done',
  Open_Palm: 'snooze',
  Thumb_Down: 'not_done',
};

export function mapGestureToAction(
  categoryName: string | null | undefined,
  score: number
): { gesture: RecognizedGestureName; action: GestureAction } | null {
  if (!categoryName || score < MIN_GESTURE_CONFIDENCE) return null;
  if (categoryName === 'Thumb_Up' || categoryName === 'Open_Palm' || categoryName === 'Thumb_Down') {
    return { gesture: categoryName, action: GESTURE_TO_ACTION[categoryName] };
  }
  return null;
}

export interface HoldTrackerFrame {
  categoryName: string | null;
  score: number;
  nowMs: number;
  hasActiveAlert: boolean;
}

export interface HoldTrackerStatus {
  activeGesture: RecognizedGestureName | null;
  activeAction: GestureAction | null;
  progress: number; // 0 to 1
  isHolding: boolean;
  cooldownRemainingMs: number;
  triggeredAction: GestureAction | null;
}

export class GestureHoldTracker {
  private holdDurationMs: number;
  private currentGesture: RecognizedGestureName | null = null;
  private holdStartMs: number | null = null;
  private lastMatchingSeenMs: number | null = null;
  private cooldownUntilMs = 0;

  constructor(holdSeconds: GestureHoldSeconds = 1) {
    this.holdDurationMs = holdSeconds * 1000;
  }

  setHoldSeconds(holdSeconds: GestureHoldSeconds): void {
    this.holdDurationMs = holdSeconds * 1000;
  }

  reset(): void {
    this.currentGesture = null;
    this.holdStartMs = null;
    this.lastMatchingSeenMs = null;
  }

  clearAll(): void {
    this.reset();
    this.cooldownUntilMs = 0;
  }

  update(frame: HoldTrackerFrame): HoldTrackerStatus {
    const { categoryName, score, nowMs, hasActiveAlert } = frame;

    if (!hasActiveAlert) {
      this.reset();
      return {
        activeGesture: null,
        activeAction: null,
        progress: 0,
        isHolding: false,
        cooldownRemainingMs: Math.max(0, this.cooldownUntilMs - nowMs),
        triggeredAction: null,
      };
    }

    if (nowMs < this.cooldownUntilMs) {
      this.reset();
      return {
        activeGesture: null,
        activeAction: null,
        progress: 0,
        isHolding: false,
        cooldownRemainingMs: this.cooldownUntilMs - nowMs,
        triggeredAction: null,
      };
    }

    const mapped = mapGestureToAction(categoryName, score);

    if (!mapped) {
      if (
        this.currentGesture !== null &&
        this.lastMatchingSeenMs !== null &&
        nowMs - this.lastMatchingSeenMs <= FLICKER_TOLERANCE_MS &&
        this.holdStartMs !== null
      ) {
        const heldMs = Math.max(0, this.lastMatchingSeenMs - this.holdStartMs);
        return {
          activeGesture: this.currentGesture,
          activeAction: GESTURE_TO_ACTION[this.currentGesture],
          progress: Math.min(0.99, heldMs / this.holdDurationMs),
          isHolding: true,
          cooldownRemainingMs: 0,
          triggeredAction: null,
        };
      }

      this.reset();
      return {
        activeGesture: null,
        activeAction: null,
        progress: 0,
        isHolding: false,
        cooldownRemainingMs: 0,
        triggeredAction: null,
      };
    }

    if (this.currentGesture !== mapped.gesture || this.holdStartMs === null) {
      this.currentGesture = mapped.gesture;
      this.holdStartMs = nowMs;
      this.lastMatchingSeenMs = nowMs;
      return {
        activeGesture: mapped.gesture,
        activeAction: mapped.action,
        progress: 0,
        isHolding: true,
        cooldownRemainingMs: 0,
        triggeredAction: null,
      };
    }

    // Same gesture continuing; ensure flicker gap wasn't exceeded
    if (
      this.lastMatchingSeenMs !== null &&
      nowMs - this.lastMatchingSeenMs > FLICKER_TOLERANCE_MS
    ) {
      this.holdStartMs = nowMs;
    }

    this.lastMatchingSeenMs = nowMs;
    const elapsedMs = Math.max(0, nowMs - this.holdStartMs);
    const progress = Math.min(1, elapsedMs / this.holdDurationMs);

    if (elapsedMs >= this.holdDurationMs) {
      const triggered = mapped.action;
      this.cooldownUntilMs = nowMs + TRIGGER_COOLDOWN_MS;
      this.reset();
      return {
        activeGesture: mapped.gesture,
        activeAction: triggered,
        progress: 1,
        isHolding: false,
        cooldownRemainingMs: TRIGGER_COOLDOWN_MS,
        triggeredAction: triggered,
      };
    }

    return {
      activeGesture: mapped.gesture,
      activeAction: mapped.action,
      progress,
      isHolding: true,
      cooldownRemainingMs: 0,
      triggeredAction: null,
    };
  }
}
