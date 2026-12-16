import React from 'react';
import { formatDueSummary } from '../parser/timeParser';
import type { Reminder, ReminderCategory } from '../types/reminder';

const CATEGORY_LABELS: Record<ReminderCategory, string> = {
  medicine: 'Medicine',
  meal: 'Meal',
  keys: 'Keys & items',
  other: 'Other',
};

interface ReminderCardProps {
  reminder: Reminder;
  now: Date;
  onEdit?: (reminder: Reminder) => void;
  onRequestDelete?: (reminder: Reminder) => void;
}

export const ReminderCard: React.FC<ReminderCardProps> = ({
  reminder,
  now,
  onEdit,
  onRequestDelete,
}) => {
  const dueDate = new Date(reminder.dueAt);
  const dueText = formatDueSummary(dueDate, now);
  const repeatText =
    reminder.repeat === 'daily'
      ? 'Repeats daily'
      : reminder.repeat === 'weekly'
      ? 'Repeats weekly'
      : null;

  return (
    <article className="calm-card reminder-item-card">
      <div className="reminder-item-top">
        <div className="reminder-item-badges">
          <span className={`category-chip cat-${reminder.category}`}>
            {CATEGORY_LABELS[reminder.category]}
          </span>
          {repeatText && <span className="repeat-chip">{repeatText}</span>}
        </div>
        <span className="reminder-due-time">{dueText}</span>
      </div>

      <h3 className="reminder-item-title">{reminder.title}</h3>

      {reminder.whyNote && (
        <p className="reminder-why-note">Why: {reminder.whyNote}</p>
      )}

      {(onEdit || onRequestDelete) && (
        <div className="reminder-item-actions">
          {onEdit && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onEdit(reminder)}
              aria-label={`Edit ${reminder.title}`}
            >
              Edit
            </button>
          )}
          {onRequestDelete && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onRequestDelete(reminder)}
              aria-label={`Delete ${reminder.title}`}
            >
              Delete
            </button>
          )}
        </div>
      )}
    </article>
  );
};
