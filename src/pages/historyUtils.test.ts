import { describe, it, expect } from 'vitest';
import {
  buildTodayChecklist,
  formatQuickAnswerLine,
  getQuickCategoryAnswers,
  getTodaySummaryText,
  groupHistoryByDay,
} from './historyUtils';
import type { CompletionLogEntry, Reminder } from '../types/reminder';

const NOW = new Date(2026, 11, 16, 10, 5, 0, 0); // Dec 16, 2026 10:05 AM

function makeLog(overrides: Partial<CompletionLogEntry> = {}): CompletionLogEntry {
  return {
    id: 'log_1',
    reminderId: 'rem_1',
    title: 'Tablet',
    category: 'medicine',
    completedAt: new Date(2026, 11, 16, 8, 5, 0, 0).toISOString(),
    action: 'done',
    ...overrides,
  };
}

describe('historyUtils', () => {
  it('builds today checklist with Done, Snoozed, Missed, and Coming up statuses', () => {
    const reminders: Reminder[] = [
      {
        id: 'rem_done',
        title: 'Morning tablet',
        dueAt: new Date(2026, 11, 16, 8, 0, 0, 0).toISOString(),
        repeat: 'daily',
        category: 'medicine',
        status: 'pending', // repeated to tomorrow or logged today
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
      {
        id: 'rem_missed',
        title: 'Breakfast',
        dueAt: new Date(2026, 11, 16, 9, 0, 0, 0).toISOString(),
        repeat: 'none',
        category: 'meal',
        status: 'pending',
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
      {
        id: 'rem_snoozed',
        title: 'Keys check',
        dueAt: new Date(2026, 11, 16, 10, 20, 0, 0).toISOString(),
        repeat: 'none',
        category: 'keys',
        status: 'snoozed',
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
      {
        id: 'rem_future',
        title: 'Evening walk',
        dueAt: new Date(2026, 11, 16, 18, 0, 0, 0).toISOString(),
        repeat: 'none',
        category: 'other',
        status: 'pending',
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
    ];

    const logs = [
      makeLog({
        id: 'l1',
        reminderId: 'rem_done',
        title: 'Morning tablet',
        completedAt: new Date(2026, 11, 16, 8, 5, 0, 0).toISOString(),
      }),
    ];

    const checklist = buildTodayChecklist(reminders, logs, NOW);
    expect(checklist).toHaveLength(4);
    expect(checklist[0].statusLabel).toContain('Done at');
    expect(checklist[1].statusLabel).toContain('Missed');
    expect(checklist[2].statusLabel).toContain('Snoozed');
    expect(checklist[3].statusLabel).toContain('Coming up');
  });

  it('produces warm, guilt-free summary text', () => {
    const summary = getTodaySummaryText([
      { id: '1', title: 'A', category: 'medicine', statusLabel: 'Done', isDone: true, sortTimeMs: 1 },
      { id: '2', title: 'B', category: 'meal', statusLabel: 'Done', isDone: true, sortTimeMs: 2 },
      { id: '3', title: 'C', category: 'keys', statusLabel: 'Done', isDone: true, sortTimeMs: 3 },
      { id: '4', title: 'D', category: 'other', statusLabel: 'Coming up', isDone: false, sortTimeMs: 4 },
    ]);
    expect(summary).toBe('3 of 4 done today. Nicely done.');
    expect(summary.toLowerCase()).not.toContain('failed');
  });

  it('formats medicine quick answer line accurately', () => {
    const log = makeLog({
      title: 'Tablet',
      completedAt: new Date(2026, 11, 16, 8, 5, 0, 0).toISOString(),
    });
    const text = formatQuickAnswerLine(log, NOW);
    expect(text).toContain('Tablet, done today at 8:05 AM, 2 hours ago');

    const answers = getQuickCategoryAnswers([log], 'medicine', '', NOW);
    expect(answers).toHaveLength(1);
    expect(answers[0]).toContain('Tablet');
  });

  it('groups history by local day including midnight boundary and hides >30 days until Show older', () => {
    const justBeforeMidnight = new Date(2026, 11, 15, 23, 55, 0, 0).toISOString();
    const justAfterMidnight = new Date(2026, 11, 16, 0, 5, 0, 0).toISOString();
    const oldEntry = new Date(2026, 9, 1, 10, 0, 0, 0).toISOString(); // > 30 days ago

    const logs: CompletionLogEntry[] = [
      makeLog({ id: 'a', title: 'Late check', completedAt: justBeforeMidnight }),
      makeLog({ id: 'b', title: 'Early check', completedAt: justAfterMidnight }),
      makeLog({ id: 'c', title: 'Old check', completedAt: oldEntry }),
    ];

    const recentOnly = groupHistoryByDay(logs, NOW, false);
    expect(recentOnly.groups.map((g) => g.dayLabel)).toEqual(['Today', 'Yesterday']);
    expect(recentOnly.hasOlder).toBe(true);
    expect(recentOnly.olderCount).toBe(1);

    const all = groupHistoryByDay(logs, NOW, true);
    expect(all.groups).toHaveLength(3);
    expect(all.hasOlder).toBe(false);
  });
});
