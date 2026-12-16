import React, { useEffect, useMemo, useState } from 'react';
import { OrientationClock } from '../components/OrientationClock';
import { ReminderCard } from '../components/ReminderCard';
import { formatCountdownText, formatDueSummary } from '../parser/timeParser';
import type {
  ChecklistKind,
  ClockStyle,
  Reminder,
  ReminderCategory,
} from '../types/reminder';

interface TodayPageProps {
  reminders: Reminder[];
  snoozeMinutes: number;
  clockStyle: ClockStyle;
  onOpenChecklist: (kind: ChecklistKind) => void;
  onDone: (reminder: Reminder) => void;
  onSnooze: (reminder: Reminder) => void;
  onNotDone: (reminder: Reminder) => void;
  onEdit: (reminder: Reminder) => void;
  onRequestDelete: (reminder: Reminder) => void;
  onOpenAdd: () => void;
}

const CATEGORY_LABELS: Record<ReminderCategory, string> = {
  medicine: 'Medicine',
  meal: 'Meal',
  keys: 'Keys & items',
  other: 'Other',
};

function startOfLocalDay(date: Date, addDays = 0): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + addDays,
    0,
    0,
    0,
    0
  ).getTime();
}

export const TodayPage: React.FC<TodayPageProps> = ({
  reminders,
  snoozeMinutes,
  clockStyle,
  onOpenChecklist,
  onDone,
  onSnooze,
  onNotDone,
  onEdit,
  onRequestDelete,
  onOpenAdd,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  // Update countdown every 30 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const pendingSorted = useMemo(() => {
    return reminders
      .filter((r) => r.status !== 'done')
      .slice()
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [reminders]);

  const { nextReminder, overdue, laterToday, tomorrow } = useMemo(() => {
    const todayEnd = startOfLocalDay(now, 1);
    const tomorrowEnd = startOfLocalDay(now, 2);

    const relevant = pendingSorted.filter(
      (r) => new Date(r.dueAt).getTime() < tomorrowEnd
    );

    const next = relevant[0] ?? pendingSorted[0] ?? null;
    const rest = next ? relevant.filter((r) => r.id !== next.id) : [];

    const overdueItems: Reminder[] = [];
    const laterTodayItems: Reminder[] = [];
    const tomorrowItems: Reminder[] = [];

    const nowMs = now.getTime();
    for (const item of rest) {
      const dueMs = new Date(item.dueAt).getTime();
      if (dueMs < nowMs) {
        overdueItems.push(item);
      } else if (dueMs < todayEnd) {
        laterTodayItems.push(item);
      } else if (dueMs < tomorrowEnd) {
        tomorrowItems.push(item);
      }
    }

    return {
      nextReminder: next,
      overdue: overdueItems,
      laterToday: laterTodayItems,
      tomorrow: tomorrowItems,
    };
  }, [pendingSorted, now]);

  const nextDueDate = nextReminder ? new Date(nextReminder.dueAt) : null;
  const hasDoneToday = reminders.some((r) => {
    if (!r.lastDoneAt) return false;
    const d = new Date(r.lastDoneAt);
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  });

  const allDoneMessage =
    now.getHours() >= 17
      ? 'All done for today. Enjoy your evening.'
      : now.getHours() >= 12
      ? 'All caught up for now. Enjoy your afternoon.'
      : 'All done for now. Take your time today.';

  return (
    <section aria-labelledby="today-heading" className="page-stack">
      <div className="page-top-row">
        <div>
          <h2 id="today-heading" className="section-heading">
            Today
          </h2>
          <p className="muted-text">Your next gentle reminder first</p>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={onOpenAdd}
          aria-label="Add a new reminder"
        >
          + Add
        </button>
      </div>

      <OrientationClock
        clockStyle={clockStyle}
        nextDueAtIso={nextReminder ? nextReminder.dueAt : null}
      />

      <div className="checklist-buttons-row" role="group" aria-label="Routine checklists">
        <button
          type="button"
          className="checklist-launch-btn"
          onClick={() => onOpenChecklist('leaving')}
        >
          <span className="checklist-launch-title">I&apos;m leaving home</span>
          <span className="checklist-launch-sub">Check keys, medicines &amp; items</span>
        </button>
        <button
          type="button"
          className="checklist-launch-btn"
          onClick={() => onOpenChecklist('home')}
        >
          <span className="checklist-launch-title">I&apos;m home</span>
          <span className="checklist-launch-sub">Settle in &amp; evening checks</span>
        </button>
      </div>

      {!nextReminder ? (
        <div className="calm-card empty-card">
          <p className="empty-title">
            {hasDoneToday ? allDoneMessage : 'Nothing planned. Enjoy your day.'}
          </p>
          <p className="muted-text">Tap + whenever you want to add a reminder.</p>
        </div>
      ) : (
        <>
          <article className="calm-card hero-next-card" aria-label="Next reminder">
            <div className="reminder-item-top">
              <div className="reminder-item-badges">
                <span className="pill-badge">Next up</span>
                <span className={`category-chip cat-${nextReminder.category}`}>
                  {CATEGORY_LABELS[nextReminder.category]}
                </span>
                {nextReminder.repeat !== 'none' && (
                  <span className="repeat-chip">
                    {nextReminder.repeat === 'daily' ? 'Repeats daily' : 'Repeats weekly'}
                  </span>
                )}
              </div>
              {nextDueDate && (
                <span className="countdown-pill">
                  {formatCountdownText(nextDueDate, now)}
                </span>
              )}
            </div>

            <h3 className="hero-reminder-title">{nextReminder.title}</h3>

            {nextDueDate && (
              <p className="muted-text">{formatDueSummary(nextDueDate, now)}</p>
            )}

            {nextReminder.whyNote && (
              <p className="hero-why-note">Why: {nextReminder.whyNote}</p>
            )}

            <div className="respond-buttons-grid is-live" aria-label="Reminder response actions">
              <button
                type="button"
                className="respond-btn respond-done"
                onClick={() => onDone(nextReminder)}
              >
                Done
              </button>
              <button
                type="button"
                className="respond-btn respond-snooze"
                onClick={() => onSnooze(nextReminder)}
              >
                Snooze {snoozeMinutes}m
              </button>
              <button
                type="button"
                className="respond-btn respond-not-done"
                onClick={() => onNotDone(nextReminder)}
              >
                Not done
              </button>
            </div>
          </article>

          {overdue.length > 0 && (
            <div className="group-section">
              <h3 className="group-heading">Overdue ({overdue.length})</h3>
              <div className="reminder-list-stack">
                {overdue.map((item) => (
                  <ReminderCard
                    key={item.id}
                    reminder={item}
                    now={now}
                    onEdit={onEdit}
                    onRequestDelete={onRequestDelete}
                  />
                ))}
              </div>
            </div>
          )}

          {laterToday.length > 0 && (
            <div className="group-section">
              <h3 className="group-heading">Later today ({laterToday.length})</h3>
              <div className="reminder-list-stack">
                {laterToday.map((item) => (
                  <ReminderCard
                    key={item.id}
                    reminder={item}
                    now={now}
                    onEdit={onEdit}
                    onRequestDelete={onRequestDelete}
                  />
                ))}
              </div>
            </div>
          )}

          {tomorrow.length > 0 && (
            <div className="group-section">
              <h3 className="group-heading">Tomorrow ({tomorrow.length})</h3>
              <div className="reminder-list-stack">
                {tomorrow.map((item) => (
                  <ReminderCard
                    key={item.id}
                    reminder={item}
                    now={now}
                    onEdit={onEdit}
                    onRequestDelete={onRequestDelete}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
