import type { CompletionLogEntry, Reminder, ReminderCategory } from '../types/reminder';

export interface TodayChecklistItem {
  id: string;
  title: string;
  category: ReminderCategory;
  statusLabel: string;
  isDone: boolean;
  sortTimeMs: number;
}

export interface HistoryDayGroup {
  dayKey: string;
  dayLabel: string;
  entries: CompletionLogEntry[];
}

export interface GroupedHistoryResult {
  groups: HistoryDayGroup[];
  hasOlder: boolean;
  olderCount: number;
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTime12h(date: Date): string {
  const hours24 = date.getHours();
  const mins = String(date.getMinutes()).padStart(2, '0');
  const meridiem = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${mins} ${meridiem}`;
}

export function formatRelativePast(past: Date, now: Date): string {
  const diffMs = Math.max(0, now.getTime() - past.getTime());
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function formatDayHeading(date: Date, now: Date): string {
  const todayKey = toLocalDayKey(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = toLocalDayKey(yesterday);
  const key = toLocalDayKey(date);

  if (key === todayKey) return 'Today';
  if (key === yesterdayKey) return 'Yesterday';
  return date.toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Builds today's status checklist combining reminders due today and actions logged today.
 */
export function buildTodayChecklist(
  reminders: Reminder[],
  logEntries: CompletionLogEntry[],
  now: Date
): TodayChecklistItem[] {
  const todayKey = toLocalDayKey(now);
  const items: TodayChecklistItem[] = [];
  const seenReminderIds = new Set<string>();

  // 1. Logs recorded today (done or not_done)
  const todayLogs = logEntries
    .filter((entry) => {
      const d = new Date(entry.completedAt);
      return !Number.isNaN(d.getTime()) && toLocalDayKey(d) === todayKey;
    })
    .slice()
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

  for (const log of todayLogs) {
    if (seenReminderIds.has(log.reminderId)) continue;
    seenReminderIds.add(log.reminderId);
    const doneDate = new Date(log.completedAt);
    items.push({
      id: `log-${log.id}`,
      title: log.title,
      category: log.category,
      statusLabel: log.action === 'done' ? `Done at ${formatTime12h(doneDate)}` : 'Not done',
      isDone: log.action === 'done',
      sortTimeMs: doneDate.getTime(),
    });
  }

  // 2. Active reminders scheduled for today that aren't already represented by today's log
  for (const r of reminders) {
    if (seenReminderIds.has(r.id)) continue;
    const due = new Date(r.dueAt);
    if (Number.isNaN(due.getTime())) continue;
    if (toLocalDayKey(due) !== todayKey) continue;

    let statusLabel = 'Coming up';
    let isDone = false;

    if (r.status === 'done') {
      isDone = true;
      const doneAt = r.lastDoneAt ? new Date(r.lastDoneAt) : due;
      statusLabel = `Done at ${formatTime12h(doneAt)}`;
    } else if (r.status === 'snoozed') {
      statusLabel = `Snoozed until ${formatTime12h(due)}`;
    } else if (due.getTime() < now.getTime()) {
      statusLabel = `Missed (${formatTime12h(due)})`;
    } else {
      statusLabel = `Coming up at ${formatTime12h(due)}`;
    }

    items.push({
      id: `rem-${r.id}`,
      title: r.title,
      category: r.category,
      statusLabel,
      isDone,
      sortTimeMs: due.getTime(),
    });
  }

  return items.sort((a, b) => a.sortTimeMs - b.sortTimeMs);
}

/**
 * Generates a warm, guilt-free summary for today's checklist.
 */
export function getTodaySummaryText(checklist: TodayChecklistItem[]): string {
  const total = checklist.length;
  if (total === 0) {
    return 'Nothing recorded for today yet.';
  }
  const doneCount = checklist.filter((item) => item.isDone).length;
  if (doneCount === total) {
    return `${doneCount} of ${total} done today. Nicely done.`;
  }
  if (doneCount === 0) {
    return `${total} reminder${total === 1 ? '' : 's'} on today's list. Take your time.`;
  }
  return `${doneCount} of ${total} done today. Nicely done.`;
}

/**
 * Formats quick answer lines such as:
 * "Tablet, done today at 8:05 AM, 2 hours ago"
 */
export function formatQuickAnswerLine(entry: CompletionLogEntry, now: Date): string {
  const completed = new Date(entry.completedAt);
  const dayHeading = formatDayHeading(completed, now).toLowerCase();
  const timeText = formatTime12h(completed);
  const relText = formatRelativePast(completed, now);
  const actionWord = entry.action === 'done' ? 'done' : 'marked not done';
  const dayPrefix =
    dayHeading === 'today' || dayHeading === 'yesterday' ? dayHeading : `on ${formatDayHeading(completed, now)}`;
  return `${entry.title}, ${actionWord} ${dayPrefix} at ${timeText}, ${relText}`;
}

export function getQuickCategoryAnswers(
  logEntries: CompletionLogEntry[],
  category: ReminderCategory | 'all',
  query: string,
  now: Date
): string[] {
  const cleanQuery = query.trim().toLowerCase();
  const matches = logEntries
    .filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!cleanQuery) return true;
      return (
        entry.title.toLowerCase().includes(cleanQuery) ||
        (entry.whyNote?.toLowerCase().includes(cleanQuery) ?? false)
      );
    })
    .slice()
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    .slice(0, 5);

  return matches.map((entry) => formatQuickAnswerLine(entry, now));
}

/**
 * Groups completion log entries by local day (Today, Yesterday, then formatted dates).
 * By default returns the most recent 30 days and flags whether older entries exist.
 */
export function groupHistoryByDay(
  logEntries: CompletionLogEntry[],
  now: Date,
  includeOlder = false
): GroupedHistoryResult {
  const cutoffMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 30,
    0,
    0,
    0,
    0
  ).getTime();

  const sorted = logEntries
    .slice()
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

  let olderCount = 0;
  const map = new Map<string, HistoryDayGroup>();

  for (const entry of sorted) {
    const d = new Date(entry.completedAt);
    if (Number.isNaN(d.getTime())) continue;

    if (!includeOlder && d.getTime() < cutoffMs) {
      olderCount++;
      continue;
    }

    const key = toLocalDayKey(d);
    const existing = map.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      map.set(key, {
        dayKey: key,
        dayLabel: formatDayHeading(d, now),
        entries: [entry],
      });
    }
  }

  return {
    groups: Array.from(map.values()),
    hasOlder: olderCount > 0,
    olderCount,
  };
}
