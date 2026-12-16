import React, { useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  buildTodayChecklist,
  formatTime12h,
  getQuickCategoryAnswers,
  getTodaySummaryText,
  groupHistoryByDay,
} from './historyUtils';
import type { CompletionLogEntry, Reminder, ReminderCategory } from '../types/reminder';

interface HistoryLogPageProps {
  reminders: Reminder[];
  logEntries: CompletionLogEntry[];
  now: Date;
  onClearHistory: () => void;
}

const QUICK_CATEGORIES: Array<{ id: ReminderCategory | 'all'; label: string }> = [
  { id: 'medicine', label: 'Medicine' },
  { id: 'meal', label: 'Meals' },
  { id: 'keys', label: 'Keys' },
  { id: 'other', label: 'Other' },
];

export const HistoryLogPage: React.FC<HistoryLogPageProps> = ({
  reminders,
  logEntries,
  now,
  onClearHistory,
}) => {
  const [quickCategory, setQuickCategory] = useState<ReminderCategory | 'all'>('medicine');
  const [quickSearch, setQuickSearch] = useState('');
  const [showOlder, setShowOlder] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const todayChecklist = useMemo(
    () => buildTodayChecklist(reminders, logEntries, now),
    [reminders, logEntries, now]
  );

  const summaryText = useMemo(
    () => getTodaySummaryText(todayChecklist),
    [todayChecklist]
  );

  const quickAnswers = useMemo(
    () => getQuickCategoryAnswers(logEntries, quickCategory, quickSearch, now),
    [logEntries, quickCategory, quickSearch, now]
  );

  const groupedHistory = useMemo(
    () => groupHistoryByDay(logEntries, now, showOlder),
    [logEntries, now, showOlder]
  );

  return (
    <section aria-labelledby="log-heading" className="page-stack">
      <div className="page-top-row">
        <div>
          <h2 id="log-heading" className="section-heading">
            Did I do it?
          </h2>
          <p className="muted-text" aria-live="polite">
            {summaryText}
          </p>
        </div>

        {logEntries.length > 0 && (
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setConfirmClearOpen(true)}
          >
            Clear history
          </button>
        )}
      </div>

      {/* Quick Answer Card */}
      <div className="calm-card quick-answer-card">
        <span className="pill-badge">Quick check</span>
        <h3 className="section-heading">Check recent activity</h3>

        <div className="search-wrap">
          <label htmlFor="log-quick-search" className="sr-only">
            Search completed reminders
          </label>
          <input
            id="log-quick-search"
            type="search"
            inputMode="search"
            autoComplete="off"
            className="text-input"
            placeholder="Search (e.g. tablet, dinner, keys)..."
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
          />
        </div>

        <div className="filter-pills-row" role="group" aria-label="Quick category answer">
          {QUICK_CATEGORIES.map((cat) => {
            const active = quickCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`filter-pill${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setQuickCategory(cat.id)}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {quickAnswers.length === 0 ? (
          <p className="muted-text">
            No {quickCategory === 'all' ? '' : `${quickCategory} `}entries logged yet.
          </p>
        ) : (
          <ul className="quick-answer-list">
            {quickAnswers.map((line, index) => (
              <li key={index} className="quick-answer-item">
                {line}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Today Checklist */}
      <div className="calm-card">
        <h3 className="section-heading">Today</h3>
        {todayChecklist.length === 0 ? (
          <p className="muted-text">No reminders scheduled or logged for today yet.</p>
        ) : (
          <ul className="today-status-list">
            {todayChecklist.map((item) => (
              <li key={item.id} className="today-status-row">
                <span className="today-status-title">{item.title}</span>
                <span className={`status-label-pill${item.isDone ? ' is-done' : ''}`}>
                  {item.statusLabel}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* History Grouped by Day */}
      {logEntries.length === 0 ? (
        <div className="calm-card empty-card">
          <p className="empty-title">
            Nothing here yet. Your completed reminders will show up here.
          </p>
        </div>
      ) : (
        <div className="group-section">
          {groupedHistory.groups.map((group) => (
            <div key={group.dayKey} className="calm-card history-day-card">
              <h3 className="group-heading">{group.dayLabel}</h3>
              <ul className="history-entries-list">
                {group.entries.map((entry) => {
                  const completedDate = new Date(entry.completedAt);
                  return (
                    <li key={entry.id} className="history-entry-row">
                      <div className="history-entry-main">
                        <span className="history-entry-time">
                          {formatTime12h(completedDate)}
                        </span>
                        <span className="history-entry-title">{entry.title}</span>
                      </div>
                      <span
                        className={`status-label-pill${
                          entry.action === 'done' ? ' is-done' : ''
                        }`}
                      >
                        {entry.action === 'done' ? 'Done' : 'Not done'}
                        {entry.source === 'gesture' ? ' · by gesture' : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {groupedHistory.hasOlder && !showOlder && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setShowOlder(true)}
            >
              Show older ({groupedHistory.olderCount} more)
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmClearOpen}
        title="Clear history?"
        message="This removes your completion log entries on this device. Your active reminders stay safe."
        confirmLabel="Clear history"
        cancelLabel="Cancel"
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearHistory();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </section>
  );
};
