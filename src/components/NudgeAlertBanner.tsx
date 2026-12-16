import React, { useEffect, useRef } from 'react';
import { formatDueSummary } from '../parser/timeParser';
import type { Reminder } from '../types/reminder';

interface NudgeAlertBannerProps {
  activeAlert: Reminder | null;
  queuedCount: number;
  missedAlerts: Reminder[];
  snoozeMinutes: number;
  audioBlocked: boolean;
  onUnlockAudio: () => void;
  onDone: (reminder: Reminder) => void;
  onSnooze: (reminder: Reminder) => void;
  onNotDone: (reminder: Reminder) => void;
  onDismissMissedNotice: () => void;
}

export const NudgeAlertBanner: React.FC<NudgeAlertBannerProps> = ({
  activeAlert,
  queuedCount,
  missedAlerts,
  snoozeMinutes,
  audioBlocked,
  onUnlockAudio,
  onDone,
  onSnooze,
  onNotDone,
  onDismissMissedNotice,
}) => {
  const firstActionBtnRef = useRef<HTMLButtonElement>(null);

  // Move focus to the alert's first button whenever a new live alert arrives
  useEffect(() => {
    if (!activeAlert) return;
    firstActionBtnRef.current?.focus();
  }, [activeAlert]);

  if (!activeAlert && missedAlerts.length === 0 && !audioBlocked) {
    return null;
  }

  const now = new Date();

  return (
    <div className="alert-region" aria-live="assertive" aria-atomic="false">
      {audioBlocked && (
        <div className="sound-unlock-banner" role="status">
          <span>Sound is blocked by your browser until you tap.</span>
          <button
            type="button"
            className="primary-btn"
            onClick={onUnlockAudio}
          >
            Tap here to turn on sound
          </button>
        </div>
      )}

      {activeAlert && (
        <section
          className="nudge-alert-card"
          role="alertdialog"
          aria-labelledby="active-alert-title"
          aria-describedby="active-alert-time"
        >
          <div className="nudge-alert-header">
            <span className="pill-badge">Reminder due now</span>
            {queuedCount > 0 && (
              <span className="waiting-badge">
                +{queuedCount} more waiting
              </span>
            )}
          </div>

          <h2 id="active-alert-title" className="nudge-alert-title">
            {activeAlert.title}
          </h2>

          <p id="active-alert-time" className="muted-text">
            Scheduled for {formatDueSummary(new Date(activeAlert.dueAt), now)}
          </p>

          {activeAlert.whyNote && (
            <p className="hero-why-note">Why: {activeAlert.whyNote}</p>
          )}

          <div className="respond-buttons-grid is-live">
            <button
              ref={firstActionBtnRef}
              type="button"
              className="respond-btn respond-done"
              onClick={() => onDone(activeAlert)}
            >
              Done
            </button>
            <button
              type="button"
              className="respond-btn respond-snooze"
              onClick={() => onSnooze(activeAlert)}
            >
              Snooze {snoozeMinutes} min
            </button>
            <button
              type="button"
              className="respond-btn respond-not-done"
              onClick={() => onNotDone(activeAlert)}
            >
              Not done
            </button>
          </div>
        </section>
      )}

      {missedAlerts.length > 0 && (
        <section
          className="missed-catchup-card"
          aria-labelledby="missed-catchup-heading"
        >
          <div className="nudge-alert-header">
            <div>
              <span className="pill-badge">Catch-up</span>
              <h2 id="missed-catchup-heading" className="section-heading">
                Missed while you were away ({missedAlerts.length})
              </h2>
            </div>
            <button
              type="button"
              className="secondary-btn"
              onClick={onDismissMissedNotice}
            >
              Handle later
            </button>
          </div>

          <div className="missed-list">
            {missedAlerts.map((item) => (
              <div key={item.id} className="missed-item-row">
                <div className="missed-item-info">
                  <strong className="missed-item-title">{item.title}</strong>
                  <span className="muted-text">
                    {formatDueSummary(new Date(item.dueAt), now)}
                  </span>
                  {item.whyNote && (
                    <span className="missed-item-why">Why: {item.whyNote}</span>
                  )}
                </div>
                <div className="missed-item-actions">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => onDone(item)}
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => onSnooze(item)}
                  >
                    Snooze {snoozeMinutes}m
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => onNotDone(item)}
                  >
                    Not done
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
