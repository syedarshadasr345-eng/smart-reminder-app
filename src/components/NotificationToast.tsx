import React, { useEffect, useState } from 'react';
import { Bell, X, Check, Clock } from 'lucide-react';
import type { TriggerAlertEvent } from '../services/triggerEngine';

interface NotificationToastProps {
  alert: TriggerAlertEvent | null;
  onDismiss: () => void;
  onComplete: (reminderId: string) => void;
  onSnooze?: (reminderId: string, minutes: number) => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  alert,
  onDismiss,
  onComplete,
  onSnooze,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (!alert || isHovered) return;

    const timer = setTimeout(() => {
      onDismiss();
    }, 15000);

    return () => clearTimeout(timer);
  }, [alert, isHovered, onDismiss]);

  if (!alert) return null;

  const canAction = alert.reminder.id !== 'mock-none';

  return (
    <div
      className="system-alert-toast"
      role="status"
      aria-live="polite"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="toast-top-row">
        <div className="toast-icon">
          <Bell size={18} />
        </div>

        <div className="toast-content">
          <div className="toast-app-name">
            Smart Reminder {alert.isUrgent ? '• URGENT ALERT' : '• REMINDER ALERT'}
          </div>
          <div className="toast-title">{alert.reminder.parsed_action}</div>
          <div className="toast-reason">{alert.reason}</div>
        </div>

        <div className="toast-header-actions">
          {canAction && (
            <button
              type="button"
              className="toast-done-btn"
              onClick={() => {
                onComplete(alert.reminder.id);
                onDismiss();
              }}
              title="Mark done"
              aria-label="Mark reminder as done"
            >
              <Check size={15} />
              <span>Done</span>
            </button>
          )}

          <button
            type="button"
            className="toast-close-btn"
            onClick={onDismiss}
            title="Dismiss alert"
            aria-label="Dismiss alert"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {canAction && onSnooze && (
        <div className="toast-snooze-row">
          <span className="toast-snooze-label">
            <Clock size={12} /> Snooze:
          </span>
          {[5, 10, 30].map((mins) => (
            <button
              key={mins}
              type="button"
              className="toast-snooze-btn"
              onClick={() => onSnooze(alert.reminder.id, mins)}
              aria-label={`Snooze for ${mins} minutes`}
            >
              +{mins}m
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
