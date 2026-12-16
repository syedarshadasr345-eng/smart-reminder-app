import React, { useEffect, useRef } from 'react';
import type { Reminder } from '../types/reminder';

interface MedicineConfirmDialogProps {
  reminder: Reminder | null;
  cameraActive?: boolean;
  gestureConfirmProgress?: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const MedicineConfirmDialog: React.FC<MedicineConfirmDialogProps> = ({
  reminder,
  cameraActive = false,
  gestureConfirmProgress = 0,
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!reminder) return;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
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

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [reminder, onCancel]);

  if (!reminder) return null;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        ref={dialogRef}
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="med-confirm-title"
        aria-describedby="med-confirm-msg"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="pill-badge">Medicine check</span>
        <h2 id="med-confirm-title" className="section-heading">
          Really done?
        </h2>
        <p id="med-confirm-msg" className="muted-text">
          Please confirm you actually took &ldquo;{reminder.title}&rdquo;.
        </p>
        {reminder.whyNote && (
          <p className="reminder-why-note">Note: {reminder.whyNote}</p>
        )}
        {cameraActive && (
          <div className="gentle-notice-box" role="status" aria-live="polite">
            {gestureConfirmProgress > 0 ? (
              <span>Keep holding thumbs up to confirm...</span>
            ) : (
              <span>Camera on: hold thumbs up again to confirm, or tap a button.</span>
            )}
          </div>
        )}
        <div className="confirm-dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="secondary-btn"
            onClick={onCancel}
          >
            Not yet
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={onConfirm}
          >
            Yes, I did it
          </button>
        </div>
      </div>
    </div>
  );
};
