import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChecklistItem, ChecklistKind, Reminder } from '../types/reminder';
import { formatClockParts12h } from './clockUtils';

interface ChecklistModalProps {
  kind: ChecklistKind | null;
  items: ChecklistItem[];
  todayPendingMedicines: Reminder[];
  includeTodayMedicinesInLeaving: boolean;
  onClose: () => void;
  onLogCompletion: (summaryTitle: string) => void;
}

interface DisplayChecklistRow {
  id: string;
  text: string;
  isMedicineExtra?: boolean;
}

export function ChecklistModal({
  kind,
  items,
  todayPendingMedicines,
  includeTodayMedicinesInLeaving,
  onClose,
  onLogCompletion,
}: ChecklistModalProps) {
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setCheckedIds([]);
  }, [kind]);

  const rows: DisplayChecklistRow[] = useMemo(() => {
    if (!kind) return [];
    const base: DisplayChecklistRow[] = items.map((item) => ({
      id: item.id,
      text: item.text,
    }));
    if (kind === 'leaving' && includeTodayMedicinesInLeaving && todayPendingMedicines.length > 0) {
      const seen = new Set(base.map((row) => row.text.trim().toLowerCase()));
      for (const med of todayPendingMedicines) {
        const key = med.title.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          base.push({
            id: `med-${med.id}`,
            text: `${med.title} (${formatClockParts12h(new Date(med.dueAt)).fullText})`,
            isMedicineExtra: true,
          });
        }
      }
    }
    return base;
  }, [kind, items, includeTodayMedicinesInLeaving, todayPendingMedicines]);

  useEffect(() => {
    if (!kind) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    };
  }, [kind, onClose]);

  if (!kind) return null;

  const totalCount = rows.length;
  const checkedCount = rows.filter((r) => checkedIds.includes(r.id)).length;
  const allReady = totalCount > 0 && checkedCount === totalCount;

  const title = kind === 'leaving' ? "I'm leaving home" : "I'm home";
  const subtitle =
    kind === 'leaving'
      ? 'Tap each item as you check it. You can close anytime.'
      : 'A gentle check-in now that you are back.';

  const toggleRow = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveAndClose = () => {
    const timeStr = formatClockParts12h(new Date()).fullText;
    const actionText = kind === 'leaving' ? 'Left home' : 'Arrived home';
    onLogCompletion(`${actionText} with ${checkedCount} of ${totalCount} items, ${timeStr}`);
    onClose();
  };

  return (
    <div className="sheet-backdrop checklist-backdrop" role="presentation">
      <div
        ref={dialogRef}
        className="checklist-fullscreen"
        role="dialog"
        aria-modal="true"
        aria-labelledby="checklist-modal-title"
      >
        <div className="checklist-header">
          <div>
            <h2 id="checklist-modal-title" className="section-heading">
              {title}
            </h2>
            <p className="muted-text">{subtitle}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="secondary-btn"
            onClick={onClose}
            aria-label="Close checklist without saving"
          >
            Close
          </button>
        </div>

        <div className="checklist-progress-bar-row" aria-live="polite">
          <span className="checklist-progress-label">
            {checkedCount} of {totalCount} ready
          </span>
          {allReady && (
            <span className="pill-badge">
              {kind === 'leaving' ? 'All ready. Safe travels!' : 'All settled. Welcome home!'}
            </span>
          )}
        </div>

        {totalCount === 0 ? (
          <div className="empty-card">
            <p>No checklist items yet. You can add items in Settings &gt; Checklists.</p>
          </div>
        ) : (
          <ul className="checklist-rows-list">
            {rows.map((row) => {
              const checked = checkedIds.includes(row.id);
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    className={`checklist-row-btn ${checked ? 'checked' : ''}`}
                    onClick={() => toggleRow(row.id)}
                    aria-pressed={checked}
                  >
                    <span className="checklist-tick-box" aria-hidden="true">
                      {checked ? '✓' : ''}
                    </span>
                    <span className="checklist-row-text">
                      {row.text}
                      {row.isMedicineExtra && (
                        <span className="checklist-med-tag">Today&apos;s medicine</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="checklist-footer-actions">
          <button type="button" className="secondary-btn" onClick={onClose}>
            Close for now
          </button>
          {totalCount > 0 && (
            <button type="button" className="primary-btn" onClick={handleSaveAndClose}>
              {allReady ? 'Save check-in' : `Save (${checkedCount} of ${totalCount})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
