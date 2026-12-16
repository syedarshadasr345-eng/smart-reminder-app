import React from 'react';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'warning';
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      className={`toast-banner${toast.tone === 'warning' ? ' is-warning' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="toast-banner-text">{toast.text}</span>
      <div className="toast-banner-actions">
        {toast.onUndo && (
          <button
            type="button"
            className="toast-undo-btn"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
          >
            {toast.undoLabel || 'Undo'}
          </button>
        )}
        <button
          type="button"
          className="toast-close-btn"
          onClick={onDismiss}
          aria-label="Dismiss message"
        >
          ✕
        </button>
      </div>
    </div>
  );
};
