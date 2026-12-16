import React, { useEffect, useRef, useState } from 'react';
import {
  getNotificationState,
  requestNotificationPermission,
  type BrowserNotificationState,
} from '../nudge/notifications';

interface OnboardingModalProps {
  isOpen: boolean;
  onFinishWithSound: () => void;
  onFinishWithoutSound: () => void;
  onSkip: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onFinishWithSound,
  onFinishWithoutSound,
  onSkip,
}) => {
  const [step, setStep] = useState(0);
  const [notifState, setNotifState] = useState<BrowserNotificationState>(() =>
    getNotificationState()
  );

  const modalRef = useRef<HTMLDivElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep(0);
    setNotifState(getNotificationState());
    nextBtnRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onSkip]);

  if (!isOpen) return null;

  const handleEnableNotif = async () => {
    const res = await requestNotificationPermission();
    setNotifState(res);
  };

  return (
    <div className="modal-backdrop">
      <div
        ref={modalRef}
        className="onboarding-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <div className="sheet-header">
          <span className="pill-badge">Step {step + 1} of 3</span>
          <button
            type="button"
            className="secondary-btn"
            onClick={onSkip}
            aria-label="Skip introduction"
          >
            Skip
          </button>
        </div>

        {step === 0 && (
          <div className="onboarding-body">
            <h2 id="onboarding-title" className="section-heading">
              Welcome to KindReminder
            </h2>
            <p className="muted-text">
              A calm helper for daily medicines, meals, and things you do not want to forget. Everything stays private on your device.
            </p>
            <p className="onboarding-note">
              Reminders ring while the app is open or in the background. Closed-app alerts come in a later version.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="onboarding-body">
            <h2 id="onboarding-title" className="section-heading">
              Add a reminder in 5 seconds
            </h2>
            <p className="muted-text">
              Tap <strong>+</strong> and type in plain words—no complicated forms needed.
            </p>
            <div className="onboarding-example-card" aria-hidden="true">
              <div className="example-typed">&ldquo;take tablet tomorrow 8pm&rdquo;</div>
              <div className="example-preview">
                Tomorrow, 8:00 PM · Category: medicine
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="onboarding-body">
            <h2 id="onboarding-title" className="section-heading">
              Turn on gentle alerts
            </h2>
            <p className="muted-text">
              Notifications are optional. Tapping <strong>Get started</strong> below also unlocks your browser&apos;s sound and plays a soft test chime.
            </p>

            <div className="settings-btn-row">
              <button
                type="button"
                className="secondary-btn"
                onClick={handleEnableNotif}
                disabled={notifState === 'granted' || notifState === 'unsupported'}
              >
                {notifState === 'granted'
                  ? 'Notifications enabled'
                  : notifState === 'denied'
                  ? 'Notifications blocked in browser'
                  : notifState === 'unsupported'
                  ? 'Notifications unavailable'
                  : 'Enable notifications (optional)'}
              </button>
            </div>
          </div>
        )}

        <div className="onboarding-footer">
          {step > 0 ? (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setStep((s) => s - 1)}
            >
              Back
            </button>
          ) : (
            <span />
          )}

          {step < 2 ? (
            <button
              ref={nextBtnRef}
              type="button"
              className="primary-btn"
              onClick={() => setStep((s) => s + 1)}
            >
              Next
            </button>
          ) : (
            <div className="settings-btn-row">
              <button
                type="button"
                className="secondary-btn"
                onClick={onFinishWithoutSound}
              >
                No sound please
              </button>
              <button
                ref={nextBtnRef}
                type="button"
                className="primary-btn"
                onClick={onFinishWithSound}
              >
                Get started
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
