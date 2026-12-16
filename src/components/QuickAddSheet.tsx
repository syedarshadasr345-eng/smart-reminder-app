import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  combineLocalDateAndTime,
  formatDueSummary,
  parseReminderText,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../parser/timeParser';
import { MAX_TITLE_LENGTH, MAX_WHY_NOTE_LENGTH } from '../storage/reminderStorage';
import type {
  NewReminderInput,
  Reminder,
  ReminderCategory,
  RepeatRule,
} from '../types/reminder';

interface QuickAddSheetProps {
  isOpen: boolean;
  editingReminder: Reminder | null;
  existingReminders: Reminder[];
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSave: (input: NewReminderInput, editingId?: string) => boolean;
}

const QUICK_CHIPS: Array<{ label: string; text: string }> = [
  { label: 'Tablet', text: 'Take tablet ' },
  { label: 'Meal', text: 'Eat meal ' },
  { label: 'Water', text: 'Drink water ' },
  { label: 'Keys', text: 'Check keys ' },
];

const CATEGORY_NAMES: Record<ReminderCategory, string> = {
  medicine: 'medicine',
  meal: 'meal',
  keys: 'keys',
  other: 'other',
};

export const QuickAddSheet: React.FC<QuickAddSheetProps> = ({
  isOpen,
  editingReminder,
  existingReminders,
  returnFocusRef,
  onClose,
  onSave,
}) => {
  if (!isOpen) return null;

  return (
    <QuickAddForm
      key={editingReminder ? editingReminder.id : 'new'}
      editingReminder={editingReminder}
      existingReminders={existingReminders}
      returnFocusRef={returnFocusRef}
      onClose={onClose}
      onSave={onSave}
    />
  );
};

interface QuickAddFormProps {
  editingReminder: Reminder | null;
  existingReminders: Reminder[];
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSave: (input: NewReminderInput, editingId?: string) => boolean;
}

const QuickAddForm: React.FC<QuickAddFormProps> = ({
  editingReminder,
  existingReminders,
  returnFocusRef,
  onClose,
  onSave,
}) => {
  const isEditing = Boolean(editingReminder);

  const initialDue = editingReminder ? new Date(editingReminder.dueAt) : null;
  const [rawText, setRawText] = useState(editingReminder ? editingReminder.title : '');
  const [debouncedText, setDebouncedText] = useState(rawText);
  const [manualDate, setManualDate] = useState(
    initialDue ? toLocalDateInputValue(initialDue) : ''
  );
  const [manualTime, setManualTime] = useState(
    initialDue ? toLocalTimeInputValue(initialDue) : ''
  );
  const [selectedAmbiguousIso, setSelectedAmbiguousIso] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(isEditing);
  const [repeat, setRepeat] = useState<RepeatRule>(editingReminder?.repeat ?? 'none');
  const [category, setCategory] = useState<ReminderCategory>(
    editingReminder?.category ?? 'other'
  );
  const [whyNote, setWhyNote] = useState(editingReminder?.whyNote ?? '');
  const [repeatTouched, setRepeatTouched] = useState(isEditing);
  const [categoryTouched, setCategoryTouched] = useState(isEditing);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [viewportMaxHeight, setViewportMaxHeight] = useState<number | null>(null);

  const sheetRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep bottom sheet & Save button visible when mobile on-screen keyboard opens
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateHeight = () => {
      setViewportMaxHeight(Math.max(280, Math.round(vv.height - 16)));
    };
    updateHeight();
    vv.addEventListener('resize', updateHeight);
    vv.addEventListener('scroll', updateHeight);
    return () => {
      vv.removeEventListener('resize', updateHeight);
      vv.removeEventListener('scroll', updateHeight);
    };
  }, []);

  // Small debounce on live parsing preview while typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedText(rawText);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [rawText]);

  // Autofocus text input on open + return focus to "+" button on close
  useEffect(() => {
    const returnEl = returnFocusRef.current;
    inputRef.current?.focus();

    return () => {
      window.setTimeout(() => {
        returnEl?.focus();
      }, 0);
    };
  }, [returnFocusRef]);

  // Esc closes & Tab stays trapped inside the bottom sheet
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
  }, [onClose]);

  // Parse natural language in Add mode (or when editing text includes time words)
  const parsed = useMemo(() => {
    return parseReminderText(debouncedText, new Date());
  }, [debouncedText]);

  const effectiveRepeat = !repeatTouched && !isEditing ? parsed.repeat : repeat;
  const effectiveCategory =
    !categoryTouched && !isEditing ? parsed.suggestedCategory : category;

  // Determine effective dueAt from manual pickers, ambiguous choice, or parsed date
  const resolvedDueAt = useMemo<Date | null>(() => {
    if (manualDate && manualTime) {
      return combineLocalDateAndTime(manualDate, manualTime);
    }
    if (selectedAmbiguousIso) {
      const d = new Date(selectedAmbiguousIso);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (!isEditing && parsed.dueAt && !parsed.hasPastTime) {
      return parsed.dueAt;
    }
    return null;
  }, [manualDate, manualTime, selectedAmbiguousIso, isEditing, parsed]);

  const nowMs = Date.now();
  const isManualPast =
    Boolean(manualDate && manualTime && resolvedDueAt) &&
    resolvedDueAt!.getTime() <= nowMs;
  const isParsedPast = !manualDate && !manualTime && parsed.hasPastTime;
  const hasPastProblem = isManualPast || isParsedPast;

  const effectiveTitle = useMemo(() => {
    if (isEditing) return rawText.trim().slice(0, MAX_TITLE_LENGTH);
    if (manualDate && manualTime) {
      return (parsed.title || rawText.trim()).slice(0, MAX_TITLE_LENGTH);
    }
    return parsed.title;
  }, [isEditing, rawText, manualDate, manualTime, parsed.title]);

  // Check for duplicate pending reminder (same title + same minute)
  const hasDuplicate = useMemo(() => {
    if (!effectiveTitle || !resolvedDueAt || hasPastProblem) return false;
    const normTitle = effectiveTitle.toLowerCase();
    const targetMinute = Math.floor(resolvedDueAt.getTime() / 60000);
    return existingReminders.some((item) => {
      if (editingReminder && item.id === editingReminder.id) return false;
      if (item.status === 'done') return false;
      const itemMinute = Math.floor(new Date(item.dueAt).getTime() / 60000);
      return item.title.trim().toLowerCase() === normTitle && itemMinute === targetMinute;
    });
  }, [effectiveTitle, resolvedDueAt, hasPastProblem, existingReminders, editingReminder]);

  const canSave =
    effectiveTitle.length > 0 &&
    resolvedDueAt !== null &&
    resolvedDueAt.getTime() > Date.now() &&
    !hasPastProblem;

  // Build plain-words live preview sentence
  const previewSentence = useMemo(() => {
    if (!rawText.trim()) {
      return 'Type a reminder above, like "take tablet tomorrow 8pm".';
    }
    if (hasPastProblem) {
      return 'That time has already passed. Pick a future date and time.';
    }
    if (!resolvedDueAt) {
      if (parsed.ambiguousOptions.length > 0) {
        return `Choose ${parsed.ambiguousOptions[0].label} or ${parsed.ambiguousOptions[1].label}.`;
      }
      return parsed.problems[0] || 'Please pick a date and time below.';
    }

    const parts = [formatDueSummary(resolvedDueAt)];
    if (effectiveRepeat === 'daily') parts.push('Repeats daily');
    else if (effectiveRepeat === 'weekly') parts.push('Repeats weekly');
    parts.push(`Category: ${CATEGORY_NAMES[effectiveCategory]}`);
    return `${parts.join('. ')}.`;
  }, [rawText, hasPastProblem, resolvedDueAt, parsed, effectiveRepeat, effectiveCategory]);

  const handleChipClick = (chipText: string) => {
    setRawText(chipText);
    setDebouncedText(chipText);
    setSelectedAmbiguousIso(null);
    setDuplicateAcknowledged(false);
    setSubmitError(null);
    window.setTimeout(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(chipText.length, chipText.length);
      }
    }, 0);
  };

  const handlePickTomorrow = () => {
    const today = new Date();
    const refTime = parsed.tomorrowSuggestion || resolvedDueAt;
    const base = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + 1,
      refTime ? refTime.getHours() : 9,
      refTime ? refTime.getMinutes() : 0,
      0,
      0
    );
    setManualDate(toLocalDateInputValue(base));
    setManualTime(toLocalTimeInputValue(base));
    setSelectedAmbiguousIso(null);
    setSubmitError(null);
    setDuplicateAcknowledged(false);
  };

  const handleSubmit = (e: React.FormEvent, forceDuplicate = false) => {
    e.preventDefault();
    setSubmitError(null);

    if (!effectiveTitle) {
      setSubmitError('Please type what you want to be reminded about.');
      return;
    }

    // Re-parse synchronously on submit so fast typing + Enter works without waiting for debounce
    const freshParsed = parseReminderText(rawText, new Date());
    const finalDue =
      manualDate && manualTime
        ? combineLocalDateAndTime(manualDate, manualTime)
        : selectedAmbiguousIso
        ? new Date(selectedAmbiguousIso)
        : !isEditing && freshParsed.dueAt && !freshParsed.hasPastTime
        ? freshParsed.dueAt
        : resolvedDueAt;

    if (!finalDue || Number.isNaN(finalDue.getTime())) {
      setSubmitError('Please choose a valid date and time.');
      return;
    }

    if (finalDue.getTime() <= Date.now()) {
      setSubmitError('That time has already passed. Please choose a future date and time.');
      return;
    }

    if (hasDuplicate && !forceDuplicate && !duplicateAcknowledged) {
      setSubmitError(null);
      return;
    }

    const ok = onSave(
      {
        title: effectiveTitle,
        dueAt: finalDue.toISOString(),
        repeat: effectiveRepeat,
        category: effectiveCategory,
        whyNote: whyNote.trim().slice(0, MAX_WHY_NOTE_LENGTH) || undefined,
      },
      editingReminder?.id
    );

    if (ok) {
      onClose();
    }
  };

  const showManualPickers =
    isEditing ||
    Boolean(manualDate) ||
    Boolean(manualTime) ||
    (rawText.trim().length > 0 &&
      resolvedDueAt === null &&
      parsed.ambiguousOptions.length === 0) ||
    hasPastProblem;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="bottom-sheet"
        style={viewportMaxHeight ? { maxHeight: `${viewportMaxHeight}px` } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-header">
          <h2 id="quick-add-title" className="section-heading">
            {isEditing ? 'Edit reminder' : 'Add a reminder'}
          </h2>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close reminder form"
          >
            ✕
          </button>
        </div>

        {!isEditing && (
          <div className="quick-chips-row" aria-label="Quick reminder starters">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                className="quick-chip-btn"
                onClick={() => handleChipClick(chip.text)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={(e) => handleSubmit(e, false)} className="sheet-form" noValidate>
          <label htmlFor="quick-add-input" className="field-label">
            What do you need to remember?
          </label>
          <input
            ref={inputRef}
            id="quick-add-input"
            type="text"
            inputMode="text"
            autoComplete="off"
            className="text-input-lg"
            maxLength={MAX_TITLE_LENGTH}
            placeholder="e.g. take tablet tomorrow 8pm"
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setSelectedAmbiguousIso(null);
              setDuplicateAcknowledged(false);
              setSubmitError(null);
            }}
          />

          {/* Live Preview */}
          <div className="live-preview-box" aria-live="polite">
            {previewSentence}
          </div>

          {/* Ambiguous AM / PM Choice */}
          {!isEditing &&
            !manualDate &&
            !manualTime &&
            parsed.ambiguousOptions.length === 2 && (
              <div className="ambiguous-row" role="group" aria-label="Choose morning or evening">
                {parsed.ambiguousOptions.map((opt) => {
                  const iso = opt.date.toISOString();
                  const isChosen = selectedAmbiguousIso === iso;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={!opt.available}
                      className={`ambiguous-choice-btn${isChosen ? ' is-chosen' : ''}`}
                      onClick={() => {
                        setSelectedAmbiguousIso(iso);
                        setDuplicateAcknowledged(false);
                        setSubmitError(null);
                      }}
                    >
                      <span>{opt.label}</span>
                      {!opt.available && (
                        <span className="ambiguous-sub">Already passed</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

          {/* Past time helper */}
          {hasPastProblem && (
            <div className="gentle-notice-box" role="status">
              <span>That time has already passed. Pick tomorrow instead?</span>
              <button
                type="button"
                className="secondary-btn"
                onClick={handlePickTomorrow}
              >
                Pick tomorrow
              </button>
            </div>
          )}

          {/* Manual date & time pickers (shown when needed or editing) */}
          {showManualPickers && (
            <div className="picker-grid">
              <div className="picker-field">
                <label htmlFor="manual-date-input" className="field-label">
                  Date
                </label>
                <input
                  id="manual-date-input"
                  type="date"
                  className="text-input"
                  value={
                    manualDate ||
                    (resolvedDueAt ? toLocalDateInputValue(resolvedDueAt) : '')
                  }
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setManualDate(nextDate);
                    if (!manualTime) {
                      setManualTime(
                        resolvedDueAt ? toLocalTimeInputValue(resolvedDueAt) : '09:00'
                      );
                    }
                    setDuplicateAcknowledged(false);
                    setSubmitError(null);
                  }}
                />
              </div>

              <div className="picker-field">
                <label htmlFor="manual-time-input" className="field-label">
                  Time
                </label>
                <input
                  id="manual-time-input"
                  type="time"
                  className="text-input"
                  value={
                    manualTime ||
                    (resolvedDueAt ? toLocalTimeInputValue(resolvedDueAt) : '')
                  }
                  onChange={(e) => {
                    const nextTime = e.target.value;
                    setManualTime(nextTime);
                    if (!manualDate) {
                      setManualDate(
                        resolvedDueAt
                          ? toLocalDateInputValue(resolvedDueAt)
                          : toLocalDateInputValue(new Date())
                      );
                    }
                    setDuplicateAcknowledged(false);
                    setSubmitError(null);
                  }}
                />
              </div>
            </div>
          )}

          {/* Folded More Options */}
          <div>
            <button
              type="button"
              className="more-options-toggle"
              aria-expanded={showMore}
              onClick={() => setShowMore((prev) => !prev)}
            >
              {showMore ? '▾ Hide more options' : '▸ More options (repeat, category, why note)'}
            </button>

            {showMore && (
              <div className="more-options-panel">
                <div className="picker-grid">
                  <div className="picker-field">
                    <label htmlFor="repeat-select" className="field-label">
                      Repeat
                    </label>
                    <select
                      id="repeat-select"
                      className="text-input"
                      value={effectiveRepeat}
                      onChange={(e) => {
                        setRepeatTouched(true);
                        setRepeat(e.target.value as RepeatRule);
                      }}
                    >
                      <option value="none">Does not repeat</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>

                  <div className="picker-field">
                    <label htmlFor="category-select" className="field-label">
                      Category
                    </label>
                    <select
                      id="category-select"
                      className="text-input"
                      value={effectiveCategory}
                      onChange={(e) => {
                        setCategoryTouched(true);
                        setCategory(e.target.value as ReminderCategory);
                      }}
                    >
                      <option value="medicine">Medicine</option>
                      <option value="meal">Meal</option>
                      <option value="keys">Keys &amp; items</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="picker-field">
                  <label htmlFor="why-note-input" className="field-label">
                    Why note (optional)
                  </label>
                  <input
                    id="why-note-input"
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    className="text-input"
                    maxLength={MAX_WHY_NOTE_LENGTH}
                    placeholder="e.g. Take after breakfast"
                    value={whyNote}
                    onChange={(e) => setWhyNote(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Duplicate Check */}
          {hasDuplicate && !duplicateAcknowledged && (
            <div className="gentle-notice-box" role="status">
              <span>You already have this reminder. Add it anyway?</span>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setDuplicateAcknowledged(true)}
              >
                Add it anyway
              </button>
            </div>
          )}

          {/* Friendly inline error */}
          {submitError && (
            <div className="gentle-notice-box" role="alert">
              <span>{submitError}</span>
            </div>
          )}

          <div className="sheet-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="primary-btn"
              disabled={!canSave || (hasDuplicate && !duplicateAcknowledged)}
            >
              {isEditing ? 'Save changes' : 'Save reminder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
