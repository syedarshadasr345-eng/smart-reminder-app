import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GESTURE_FPS_INTERVAL_MS,
  createLocalGestureDetector,
  type LocalGestureDetector,
} from '../gestures/gestureDetector';
import {
  GestureHoldTracker,
  type GestureAction,
  type RecognizedGestureName,
} from '../gestures/holdTracker';
import type { GestureHoldSeconds } from '../types/reminder';

interface GestureCameraBarProps {
  enabled: boolean;
  holdSeconds: GestureHoldSeconds;
  hasActiveAlert: boolean;
  isMedicineConfirmOpen: boolean;
  onTriggerAction: (action: GestureAction) => void;
  onStatusSync?: (status: {
    cameraActive: boolean;
    activeGesture: RecognizedGestureName | null;
    progress: number;
  }) => void;
}

type CameraPhase = 'idle' | 'consent' | 'starting' | 'active' | 'error';

const NO_HAND_LIGHT_HINT_MS = 20000;
const IDLE_NO_ALERT_OFF_MS = 120000;

function mapCameraErrorMessage(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Camera needs a secure connection (HTTPS or localhost). The big buttons always work.';
  }
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message)
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission is turned off. You can allow it in browser settings, or keep using the big buttons.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. You can always use the big buttons instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'Another app is using your camera right now. Close it and try again, or use the big buttons.';
  }
  if (msg.toLowerCase().includes('model') || msg.toLowerCase().includes('wasm')) {
    return 'Could not start the on-device hand sign reader. You can still use all buttons normally.';
  }
  return 'Could not turn on the camera on this device. The big buttons always work.';
}

function describeHoldStatus(
  gesture: RecognizedGestureName | null,
  isMedicineConfirmOpen: boolean
): string {
  if (!gesture) return 'Show a hand sign to respond.';
  if (gesture === 'Thumb_Up') {
    return isMedicineConfirmOpen
      ? 'Thumbs up: Confirm Done. Keep holding...'
      : 'Thumbs up: Done. Keep holding...';
  }
  if (gesture === 'Open_Palm') {
    return 'Open palm: Snooze. Keep holding...';
  }
  return 'Thumbs down: Not done. Keep holding...';
}

export function GestureCameraBar({
  enabled,
  holdSeconds,
  hasActiveAlert,
  isMedicineConfirmOpen,
  onTriggerAction,
  onStatusSync,
}: GestureCameraBarProps) {
  const [phase, setPhase] = useState<CameraPhase>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lowLightHintShown, setLowLightHintShown] = useState(false);
  const [holdGesture, setHoldGesture] = useState<RecognizedGestureName | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<LocalGestureDetector | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const trackerRef = useRef<GestureHoldTracker>(new GestureHoldTracker(holdSeconds));
  const cancelStartRef = useRef(false);

  const hasAlertRef = useRef(hasActiveAlert);
  const medicineConfirmRef = useRef(isMedicineConfirmOpen);
  const onTriggerRef = useRef(onTriggerAction);
  const wasAlertOpenWhileActiveRef = useRef(false);
  const lastHandSeenMsRef = useRef<number>(Date.now());
  const noAlertSinceMsRef = useRef<number | null>(null);
  const lowLightNotifiedRef = useRef(false);
  const lastVideoTimestampMsRef = useRef(0);

  useEffect(() => {
    hasAlertRef.current = hasActiveAlert;
  }, [hasActiveAlert]);

  useEffect(() => {
    medicineConfirmRef.current = isMedicineConfirmOpen;
  }, [isMedicineConfirmOpen]);

  useEffect(() => {
    onTriggerRef.current = onTriggerAction;
  }, [onTriggerAction]);

  useEffect(() => {
    onStatusSync?.({
      cameraActive: phase === 'active',
      activeGesture: holdGesture,
      progress: holdProgress,
    });
  }, [phase, holdGesture, holdProgress, onStatusSync]);

  useEffect(() => {
    trackerRef.current.setHoldSeconds(holdSeconds);
  }, [holdSeconds]);

  const stopCameraResources = useCallback((nextPhase: CameraPhase = 'idle', reasonText?: string) => {
    cancelStartRef.current = true;

    if (loopTimerRef.current !== null) {
      window.clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }

    if (streamRef.current) {
      try {
        for (const track of streamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop failure
          }
        }
      } catch {
        // Ignore stream cleanup failure
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // Ignore DOM clear failure
      }
    }

    if (detectorRef.current) {
      detectorRef.current.close();
      detectorRef.current = null;
    }

    trackerRef.current.clearAll();
    wasAlertOpenWhileActiveRef.current = false;
    noAlertSinceMsRef.current = null;
    lowLightNotifiedRef.current = false;
    setHoldGesture(null);
    setHoldProgress(0);
    setCooldownSec(0);
    setLowLightHintShown(false);
    setPhase(nextPhase);
    if (reasonText) {
      setNoticeMessage(reasonText);
    }
  }, []);

  // Stop immediately if gestures disabled in settings
  useEffect(() => {
    if (!enabled && phase !== 'idle') {
      stopCameraResources('idle');
    }
  }, [enabled, phase, stopCameraResources]);

  // Stop when an active alert flow finishes / is closed or answered
  useEffect(() => {
    if (phase !== 'active') {
      wasAlertOpenWhileActiveRef.current = false;
      noAlertSinceMsRef.current = null;
      return;
    }

    if (hasActiveAlert) {
      wasAlertOpenWhileActiveRef.current = true;
      noAlertSinceMsRef.current = null;
    } else {
      if (wasAlertOpenWhileActiveRef.current) {
        stopCameraResources('idle');
        return;
      }
      if (noAlertSinceMsRef.current === null) {
        noAlertSinceMsRef.current = Date.now();
      }
    }
  }, [hasActiveAlert, phase, stopCameraResources]);

  // Stop on tab hidden and unmount
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && phase !== 'idle') {
        stopCameraResources('idle');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopCameraResources('idle');
    };
  }, [phase, stopCameraResources]);

  // Attach active MediaStream to video element once mounted
  useEffect(() => {
    if (phase === 'active' && videoRef.current && streamRef.current) {
      try {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      } catch {
        // Ignore playback attach issue
      }
    }
  }, [phase]);

  const startCameraAndRecognizer = async () => {
    setErrorMessage(null);
    setNoticeMessage(null);

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setErrorMessage(
        'Camera needs a secure connection (HTTPS or localhost). The big buttons always work.'
      );
      setPhase('error');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMessage(
        'Camera hand signs are not supported in this browser. Big buttons always work.'
      );
      setPhase('error');
      return;
    }

    cancelStartRef.current = false;
    setPhase('starting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      if (cancelStartRef.current) {
        for (const t of stream.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
        return;
      }

      streamRef.current = stream;

      let detector: LocalGestureDetector;
      try {
        detector = await createLocalGestureDetector();
      } catch {
        stopCameraResources('error');
        setErrorMessage(
          'Could not start the on-device hand sign reader. You can still use the big buttons.'
        );
        return;
      }

      if (cancelStartRef.current) {
        detector.close();
        stopCameraResources('idle');
        return;
      }

      detectorRef.current = detector;
      lastHandSeenMsRef.current = Date.now();
      noAlertSinceMsRef.current = hasAlertRef.current ? null : Date.now();
      wasAlertOpenWhileActiveRef.current = hasAlertRef.current;
      lowLightNotifiedRef.current = false;
      setLowLightHintShown(false);
      setPhase('active');

      loopTimerRef.current = window.setInterval(() => {
        const videoEl = videoRef.current;
        const activeDetector = detectorRef.current;
        if (!videoEl || !activeDetector) return;

        const nowMs = Date.now();

        // Auto turn off after 2 minutes with no active alert
        if (!hasAlertRef.current) {
          if (noAlertSinceMsRef.current === null) {
            noAlertSinceMsRef.current = nowMs;
          } else if (nowMs - noAlertSinceMsRef.current >= IDLE_NO_ALERT_OFF_MS) {
            stopCameraResources(
              'idle',
              'Camera turned off because no reminder needed a response for 2 minutes.'
            );
            return;
          }
        } else {
          noAlertSinceMsRef.current = null;
        }

        const monotonicTs = Math.max(lastVideoTimestampMsRef.current + 1, Math.round(performance.now()));
        lastVideoTimestampMsRef.current = monotonicTs;

        const detected = activeDetector.recognizeVideoFrame(videoEl, monotonicTs);

        if (detected.handDetected) {
          lastHandSeenMsRef.current = nowMs;
        } else if (
          !lowLightNotifiedRef.current &&
          hasAlertRef.current &&
          nowMs - lastHandSeenMsRef.current >= NO_HAND_LIGHT_HINT_MS
        ) {
          lowLightNotifiedRef.current = true;
          setLowLightHintShown(true);
        }

        const status = trackerRef.current.update({
          categoryName: detected.categoryName,
          score: detected.score,
          nowMs,
          hasActiveAlert: hasAlertRef.current,
        });

        setHoldGesture(status.isHolding ? status.activeGesture : null);
        setHoldProgress(status.progress);
        setCooldownSec(
          status.cooldownRemainingMs > 0 ? Math.ceil(status.cooldownRemainingMs / 1000) : 0
        );

        if (status.triggeredAction) {
          onTriggerRef.current(status.triggeredAction);
        }
      }, GESTURE_FPS_INTERVAL_MS);
    } catch (err) {
      stopCameraResources('error');
      setErrorMessage(mapCameraErrorMessage(err));
    }
  };

  if (!enabled) return null;

  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, holdProgress)));

  return (
    <section className="gesture-camera-bar" aria-label="Hand gesture controls">
      {phase === 'idle' && (
        <div className="gesture-idle-row">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setErrorMessage(null);
              setNoticeMessage(null);
              setPhase('consent');
            }}
          >
            Turn on camera for hand signs
          </button>
          {noticeMessage && (
            <span className="muted-text" role="status" aria-live="polite">
              {noticeMessage}
            </span>
          )}
        </div>
      )}

      {phase === 'consent' && (
        <div className="calm-card gesture-consent-card" role="region" aria-label="Camera privacy check">
          <p className="gesture-consent-text">
            Your camera only watches for hand signs on this device. Nothing is recorded or sent anywhere.
          </p>
          <div className="settings-btn-row">
            <button
              type="button"
              className="primary-btn"
              onClick={() => void startCameraAndRecognizer()}
            >
              Continue
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setPhase('idle')}
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {phase === 'starting' && (
        <div className="calm-card gesture-active-card" role="status" aria-live="polite">
          <div className="gesture-top-bar">
            <strong>Starting camera &amp; hand sign reader...</strong>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => stopCameraResources('idle')}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {phase === 'error' && errorMessage && (
        <div className="calm-card gesture-error-card" role="alert">
          <p>{errorMessage}</p>
          <div className="settings-btn-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => void startCameraAndRecognizer()}
            >
              Try again
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setErrorMessage(null);
                setPhase('idle');
              }}
            >
              Hide
            </button>
          </div>
        </div>
      )}

      {phase === 'active' && (
        <div className="calm-card gesture-active-card">
          <div className="gesture-top-bar">
            <span className="camera-on-badge">
              <span className="camera-dot" aria-hidden="true" />
              Camera on (on-device)
            </span>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => stopCameraResources('idle')}
              aria-label="Turn off camera"
            >
              Turn off
            </button>
          </div>

          <div className="gesture-active-body">
            <div className="gesture-video-frame">
              <video
                ref={videoRef}
                className="gesture-video-mirrored"
                playsInline
                muted
                autoPlay
                aria-label="Mirrored preview of your camera"
              />
            </div>

            <div className="gesture-feedback-col">
              <div className="gesture-ring-status" aria-live="polite">
                <svg
                  className="gesture-hold-ring"
                  width="52"
                  height="52"
                  viewBox="0 0 52 52"
                  aria-hidden="true"
                >
                  <circle className="gesture-ring-bg" cx="26" cy="26" r={radius} />
                  <circle
                    className="gesture-ring-progress"
                    cx="26"
                    cy="26"
                    r={radius}
                    strokeDasharray={circumference.toFixed(2)}
                    strokeDashoffset={dashOffset.toFixed(2)}
                    transform="rotate(-90 26 26)"
                  />
                </svg>
                <div className="gesture-status-text">
                  <strong>
                    {!hasActiveAlert
                      ? 'Waiting for a reminder alert.'
                      : cooldownSec > 0
                      ? `Ready again in ${cooldownSec}s...`
                      : describeHoldStatus(holdGesture, isMedicineConfirmOpen)}
                  </strong>
                  <span className="muted-text">
                    Hold {holdSeconds} second{holdSeconds === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {lowLightHintShown && (
                <p className="gentle-notice-box" role="status">
                  No hand seen yet. A slightly brighter spot may help, or use the big buttons anytime.
                </p>
              )}

              <div className="gesture-mini-guide" aria-label="Hand signs guide">
                <span>👍 Hold: Done</span>
                <span>✋ Hold: Snooze</span>
                <span>👎 Hold: Not done</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
