import { describe, it, expect } from 'vitest';
import {
  computeNextOccurrence,
  computeSnoozeDueAt,
  evaluateDueReminders,
  getOccurrenceKey,
  isWithinQuietHours,
  shouldAllowAlertSound,
} from './scheduler';
import { DEFAULT_SETTINGS } from '../storage/reminderStorage';
import type { AppSettings, Reminder } from '../types/reminder';

function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'rem_1',
    title: 'Take morning tablet',
    dueAt: new Date(2026, 11, 16, 10, 0, 0, 0).toISOString(),
    repeat: 'none',
    category: 'medicine',
    status: 'pending',
    createdAt: new Date(2026, 11, 16, 8, 0, 0, 0).toISOString(),
    updatedAt: new Date(2026, 11, 16, 8, 0, 0, 0).toISOString(),
    ...overrides,
  };
}

describe('scheduler', () => {
  it('1. does not fire before dueAt', () => {
    const opened = new Date(2026, 11, 16, 9, 55, 0, 0);
    const now = new Date(2026, 11, 16, 9, 59, 59, 0);
    const r = makeReminder();

    const res = evaluateDueReminders({
      reminders: [r],
      firedKeys: [],
      now,
      appOpenedAt: opened,
    });

    expect(res.liveDue).toHaveLength(0);
    expect(res.missedCatchUp).toHaveLength(0);
    expect(res.newlyFiredKeys).toHaveLength(0);
  });

  it('2. fires exactly at dueAt as liveDue', () => {
    const opened = new Date(2026, 11, 16, 9, 55, 0, 0);
    const now = new Date(2026, 11, 16, 10, 0, 0, 0);
    const r = makeReminder();

    const res = evaluateDueReminders({
      reminders: [r],
      firedKeys: [],
      now,
      appOpenedAt: opened,
    });

    expect(res.liveDue).toHaveLength(1);
    expect(res.liveDue[0].id).toBe('rem_1');
    expect(res.newlyFiredKeys).toEqual([getOccurrenceKey(r)]);
  });

  it('3. never fires the same occurrence twice (persisted firedKeys)', () => {
    const opened = new Date(2026, 11, 16, 9, 55, 0, 0);
    const now = new Date(2026, 11, 16, 10, 1, 0, 0);
    const r = makeReminder();

    const first = evaluateDueReminders({
      reminders: [r],
      firedKeys: [],
      now,
      appOpenedAt: opened,
    });
    expect(first.liveDue).toHaveLength(1);

    const second = evaluateDueReminders({
      reminders: [r],
      firedKeys: first.newlyFiredKeys,
      now: new Date(2026, 11, 16, 10, 2, 0, 0),
      appOpenedAt: opened,
    });
    expect(second.liveDue).toHaveLength(0);
    expect(second.missedCatchUp).toHaveLength(0);
  });

  it('4. does not re-fire after simulated page reload', () => {
    const r = makeReminder();
    const savedFiredKeys = [getOccurrenceKey(r)];
    const reopenedAt = new Date(2026, 11, 16, 10, 5, 0, 0);

    const res = evaluateDueReminders({
      reminders: [r],
      firedKeys: savedFiredKeys,
      now: reopenedAt,
      appOpenedAt: reopenedAt,
    });

    expect(res.liveDue).toHaveLength(0);
    expect(res.missedCatchUp).toHaveLength(0);
  });

  it('5. completed reminders never fire', () => {
    const opened = new Date(2026, 11, 16, 9, 0, 0, 0);
    const now = new Date(2026, 11, 16, 11, 0, 0, 0);
    const doneItem = makeReminder({ status: 'done' });

    const res = evaluateDueReminders({
      reminders: [doneItem],
      firedKeys: [],
      now,
      appOpenedAt: opened,
    });

    expect(res.liveDue).toHaveLength(0);
    expect(res.missedCatchUp).toHaveLength(0);
  });

  it('6. groups reminders due before app opened into missedCatchUp', () => {
    const opened = new Date(2026, 11, 16, 12, 0, 0, 0);
    const r1 = makeReminder({
      id: 'rem_m1',
      dueAt: new Date(2026, 11, 16, 9, 0, 0, 0).toISOString(),
    });
    const r2 = makeReminder({
      id: 'rem_m2',
      dueAt: new Date(2026, 11, 16, 11, 30, 0, 0).toISOString(),
    });
    const r3 = makeReminder({
      id: 'rem_live',
      dueAt: new Date(2026, 11, 16, 12, 0, 0, 0).toISOString(),
    });

    const res = evaluateDueReminders({
      reminders: [r2, r3, r1],
      firedKeys: [],
      now: opened,
      appOpenedAt: opened,
    });

    expect(res.missedCatchUp.map((r) => r.id)).toEqual(['rem_m1', 'rem_m2']);
    expect(res.liveDue.map((r) => r.id)).toEqual(['rem_live']);
    expect(res.newlyFiredKeys).toHaveLength(3);
  });

  it('7. sorts multiple due reminders chronologically', () => {
    const opened = new Date(2026, 11, 16, 9, 55, 0, 0);
    const now = new Date(2026, 11, 16, 10, 15, 0, 0);
    const later = makeReminder({
      id: 'rem_b',
      dueAt: new Date(2026, 11, 16, 10, 10, 0, 0).toISOString(),
    });
    const earlier = makeReminder({
      id: 'rem_a',
      dueAt: new Date(2026, 11, 16, 10, 0, 0, 0).toISOString(),
    });

    const res = evaluateDueReminders({
      reminders: [later, earlier],
      firedKeys: [],
      now,
      appOpenedAt: opened,
    });

    expect(res.liveDue.map((r) => r.id)).toEqual(['rem_a', 'rem_b']);
  });

  it('8. snoozed reminder gets new future dueAt and fires again', () => {
    const opened = new Date(2026, 11, 16, 9, 55, 0, 0);
    const original = makeReminder();
    const snoozeNow = new Date(2026, 11, 16, 10, 0, 0, 0);
    const newDueAt = computeSnoozeDueAt(snoozeNow, 10);

    const snoozed: Reminder = {
      ...original,
      status: 'snoozed',
      dueAt: newDueAt,
    };

    const firedKeys = [getOccurrenceKey(original)];

    // At 10:05 it should not fire yet
    const mid = evaluateDueReminders({
      reminders: [snoozed],
      firedKeys,
      now: new Date(2026, 11, 16, 10, 5, 0, 0),
      appOpenedAt: opened,
    });
    expect(mid.liveDue).toHaveLength(0);

    // At 10:10 it fires again cleanly
    const dueAgain = evaluateDueReminders({
      reminders: [snoozed],
      firedKeys,
      now: new Date(2026, 11, 16, 10, 10, 0, 0),
      appOpenedAt: opened,
    });
    expect(dueAgain.liveDue).toHaveLength(1);
    expect(dueAgain.liveDue[0].id).toBe('rem_1');
  });

  it('9. computeSnoozeDueAt defaults to 10 minutes for invalid inputs', () => {
    const now = new Date(2026, 11, 16, 10, 0, 0, 0);
    const fallback = new Date(computeSnoozeDueAt(now, 0));
    expect(fallback.getMinutes()).toBe(10);

    const fifteen = new Date(computeSnoozeDueAt(now, 15));
    expect(fifteen.getMinutes()).toBe(15);
  });

  it('10. computeNextOccurrence returns null for non-repeating reminders', () => {
    const due = new Date(2026, 11, 16, 10, 0, 0, 0).toISOString();
    expect(computeNextOccurrence(due, 'none', new Date(2026, 11, 16, 10, 1, 0, 0))).toBeNull();
  });

  it('11. daily repeat advances by +1 local day keeping local time', () => {
    const due = new Date(2026, 11, 16, 8, 30, 0, 0).toISOString();
    const now = new Date(2026, 11, 16, 8, 31, 0, 0);
    const nextIso = computeNextOccurrence(due, 'daily', now);
    expect(nextIso).not.toBeNull();

    const next = new Date(nextIso!);
    expect(next.getDate()).toBe(17);
    expect(next.getHours()).toBe(8);
    expect(next.getMinutes()).toBe(30);
  });

  it('12. daily repeat skips past days when overdue by multiple days', () => {
    const due = new Date(2026, 11, 10, 9, 0, 0, 0).toISOString();
    const now = new Date(2026, 11, 16, 10, 0, 0, 0);
    const nextIso = computeNextOccurrence(due, 'daily', now);
    const next = new Date(nextIso!);
    expect(next.getDate()).toBe(17);
    expect(next.getHours()).toBe(9);
  });

  it('13. weekly repeat advances by +7 days', () => {
    const due = new Date(2026, 11, 16, 19, 15, 0, 0).toISOString();
    const now = new Date(2026, 11, 16, 19, 20, 0, 0);
    const next = new Date(computeNextOccurrence(due, 'weekly', now)!);
    expect(next.getDate()).toBe(23);
    expect(next.getHours()).toBe(19);
    expect(next.getMinutes()).toBe(15);
  });

  it('14. daily & weekly repeat handle month-end and leap-year rollovers', () => {
    const jan31 = new Date(2026, 0, 31, 9, 0, 0, 0).toISOString();
    const feb1 = new Date(computeNextOccurrence(jan31, 'daily', new Date(2026, 0, 31, 9, 1, 0, 0))!);
    expect(feb1.getMonth()).toBe(1);
    expect(feb1.getDate()).toBe(1);

    const feb25 = new Date(2026, 1, 25, 9, 0, 0, 0).toISOString();
    const mar4 = new Date(computeNextOccurrence(feb25, 'weekly', new Date(2026, 1, 25, 9, 5, 0, 0))!);
    expect(mar4.getMonth()).toBe(2);
    expect(mar4.getDate()).toBe(4);
  });

  it('15. daily repeat preserves local wall-clock hour across year-end and DST-style calendar dates', () => {
    const mar7 = new Date(2026, 2, 7, 8, 0, 0, 0).toISOString();
    const mar8 = new Date(computeNextOccurrence(mar7, 'daily', new Date(2026, 2, 7, 8, 5, 0, 0))!);
    expect(mar8.getMonth()).toBe(2);
    expect(mar8.getDate()).toBe(8);
    expect(mar8.getHours()).toBe(8);
    expect(mar8.getMinutes()).toBe(0);

    const dec31 = new Date(2026, 11, 31, 21, 45, 0, 0).toISOString();
    const jan1 = new Date(computeNextOccurrence(dec31, 'daily', new Date(2026, 11, 31, 21, 50, 0, 0))!);
    expect(jan1.getFullYear()).toBe(2027);
    expect(jan1.getMonth()).toBe(0);
    expect(jan1.getDate()).toBe(1);
    expect(jan1.getHours()).toBe(21);
    expect(jan1.getMinutes()).toBe(45);
  });

  it('16. quiet hours disabled returns false', () => {
    const settings: AppSettings = { ...DEFAULT_SETTINGS, quietHoursEnabled: false };
    expect(isWithinQuietHours(new Date(2026, 11, 16, 23, 30, 0, 0), settings)).toBe(false);
  });

  it('17. quiet hours crossing midnight (22:00 to 07:00) detects night correctly', () => {
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      quietHoursEnabled: true,
      quietStart: '22:00',
      quietEnd: '07:00',
    };

    expect(isWithinQuietHours(new Date(2026, 11, 16, 21, 59, 0, 0), settings)).toBe(false);
    expect(isWithinQuietHours(new Date(2026, 11, 16, 22, 0, 0, 0), settings)).toBe(true);
    expect(isWithinQuietHours(new Date(2026, 11, 17, 2, 30, 0, 0), settings)).toBe(true);
    expect(isWithinQuietHours(new Date(2026, 11, 17, 6, 59, 0, 0), settings)).toBe(true);
    expect(isWithinQuietHours(new Date(2026, 11, 17, 7, 0, 0, 0), settings)).toBe(false);
  });

  it('18. quiet hours within same day (13:00 to 15:00) detects afternoon rest', () => {
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      quietHoursEnabled: true,
      quietStart: '13:00',
      quietEnd: '15:00',
    };

    expect(isWithinQuietHours(new Date(2026, 11, 16, 13, 30, 0, 0), settings)).toBe(true);
    expect(isWithinQuietHours(new Date(2026, 11, 16, 15, 0, 0, 0), settings)).toBe(false);
  });

  it('19. quiet hours silence non-medicine reminders but allow medicine reminders', () => {
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      quietHoursEnabled: true,
      quietStart: '22:00',
      quietEnd: '07:00',
      soundEnabled: true,
    };
    const night = new Date(2026, 11, 16, 23, 0, 0, 0);

    expect(shouldAllowAlertSound({ category: 'other' }, night, settings)).toBe(false);
    expect(shouldAllowAlertSound({ category: 'meal' }, night, settings)).toBe(false);
    expect(shouldAllowAlertSound({ category: 'medicine' }, night, settings)).toBe(true);
  });

  it('20. soundEnabled=false silences even medicine reminders', () => {
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      quietHoursEnabled: false,
      soundEnabled: false,
    };

    expect(
      shouldAllowAlertSound({ category: 'medicine' }, new Date(2026, 11, 16, 10, 0, 0, 0), settings)
    ).toBe(false);
  });

  it('21. handles malformed dueAt gracefully without crashing', () => {
    const broken = makeReminder({ dueAt: 'invalid-date' });
    const now = new Date(2026, 11, 16, 10, 0, 0, 0);

    const res = evaluateDueReminders({
      reminders: [broken],
      firedKeys: [],
      now,
      appOpenedAt: now,
    });

    expect(res.liveDue).toHaveLength(0);
    expect(res.missedCatchUp).toHaveLength(0);
  });
});
