import { describe, it, expect } from 'vitest';
import {
  combineLocalDateAndTime,
  formatCountdownText,
  formatDueSummary,
  parseReminderText,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from './timeParser';
import { MAX_TITLE_LENGTH } from '../storage/reminderStorage';

// Fixed deterministic local "now": Wednesday, Dec 16, 2026 at 10:00 AM
const BASE_NOW = new Date(2026, 11, 16, 10, 0, 0, 0);

describe('timeParser', () => {
  it('1. parses "take tablet tomorrow 8pm"', () => {
    const res = parseReminderText('take tablet tomorrow 8pm', BASE_NOW);
    expect(res.title).toBe('Take tablet');
    expect(res.suggestedCategory).toBe('medicine');
    expect(res.repeat).toBe('none');
    expect(res.dueAt?.getFullYear()).toBe(2026);
    expect(res.dueAt?.getMonth()).toBe(11);
    expect(res.dueAt?.getDate()).toBe(17);
    expect(res.dueAt?.getHours()).toBe(20);
    expect(res.dueAt?.getMinutes()).toBe(0);
    expect(res.problems).toEqual([]);
  });

  it('2. parses "today 8:30 pm eat dinner"', () => {
    const res = parseReminderText('today 8:30 pm eat dinner', BASE_NOW);
    expect(res.title).toBe('Eat dinner');
    expect(res.suggestedCategory).toBe('meal');
    expect(res.dueAt?.getDate()).toBe(16);
    expect(res.dueAt?.getHours()).toBe(20);
    expect(res.dueAt?.getMinutes()).toBe(30);
  });

  it('3. parses "tonight" without clock time as 9:00 PM today', () => {
    const res = parseReminderText('put keys by door tonight', BASE_NOW);
    expect(res.title).toBe('Put keys by door');
    expect(res.suggestedCategory).toBe('keys');
    expect(res.dueAt?.getDate()).toBe(16);
    expect(res.dueAt?.getHours()).toBe(21);
  });

  it('4. parses "day after tomorrow noon lunch"', () => {
    const res = parseReminderText('day after tomorrow noon lunch', BASE_NOW);
    expect(res.title).toBe('Lunch');
    expect(res.suggestedCategory).toBe('meal');
    expect(res.dueAt?.getDate()).toBe(18);
    expect(res.dueAt?.getHours()).toBe(12);
    expect(res.dueAt?.getMinutes()).toBe(0);
  });

  it('5. parses weekday name ("friday 4pm")', () => {
    const res = parseReminderText('check glasses friday 4pm', BASE_NOW);
    expect(res.suggestedCategory).toBe('keys');
    expect(res.dueAt?.getDay()).toBe(5); // Friday
    expect(res.dueAt?.getDate()).toBe(18);
    expect(res.dueAt?.getHours()).toBe(16);
  });

  it('6. parses short weekday with "next" ("next mon 9am")', () => {
    const res = parseReminderText('next mon 9am doctor call', BASE_NOW);
    expect(res.dueAt?.getDay()).toBe(1); // Monday
    expect(res.dueAt?.getDate()).toBe(28); // Wed Dec 16 -> Mon Dec 21 is 5 days, "next mon" pushes +7 => Dec 28
    expect(res.dueAt?.getHours()).toBe(9);
  });

  it('7. parses "next week" in the afternoon', () => {
    const res = parseReminderText('water plants next week afternoon', BASE_NOW);
    expect(res.dueAt?.getDate()).toBe(23);
    expect(res.dueAt?.getHours()).toBe(14);
  });

  it('8. parses 24-hour time ("20:30")', () => {
    const res = parseReminderText('take drops 20:30', BASE_NOW);
    expect(res.suggestedCategory).toBe('medicine');
    expect(res.dueAt?.getHours()).toBe(20);
    expect(res.dueAt?.getMinutes()).toBe(30);
  });

  it('9. parses "8 pm" with space', () => {
    const res = parseReminderText('call sister 8 pm', BASE_NOW);
    expect(res.dueAt?.getHours()).toBe(20);
    expect(res.dueAt?.getMinutes()).toBe(0);
  });

  it('10. parses named period "evening" (18:00)', () => {
    const res = parseReminderText('evening walk', BASE_NOW);
    expect(res.title).toBe('Walk');
    expect(res.dueAt?.getHours()).toBe(18);
  });

  it('11. parses named period "night" (21:00)', () => {
    const res = parseReminderText('night insulin', BASE_NOW);
    expect(res.suggestedCategory).toBe('medicine');
    expect(res.dueAt?.getHours()).toBe(21);
  });

  it('12. parses "morning" (9:00) for tomorrow', () => {
    const res = parseReminderText('tomorrow morning breakfast', BASE_NOW);
    expect(res.suggestedCategory).toBe('meal');
    expect(res.dueAt?.getDate()).toBe(17);
    expect(res.dueAt?.getHours()).toBe(9);
  });

  it('13. parses "in 30 minutes"', () => {
    const res = parseReminderText('stretch in 30 minutes', BASE_NOW);
    expect(res.title).toBe('Stretch');
    expect(res.dueAt?.getHours()).toBe(10);
    expect(res.dueAt?.getMinutes()).toBe(30);
  });

  it('14. parses "in 2 hours"', () => {
    const res = parseReminderText('drink water in 2 hours', BASE_NOW);
    expect(res.dueAt?.getHours()).toBe(12);
    expect(res.dueAt?.getMinutes()).toBe(0);
  });

  it('15. parses "in an hour"', () => {
    const res = parseReminderText('check oven in an hour', BASE_NOW);
    expect(res.dueAt?.getHours()).toBe(11);
    expect(res.dueAt?.getMinutes()).toBe(0);
  });

  it('16. parses "in 1 hour 30 minutes"', () => {
    const res = parseReminderText('call bank in 1 hour 30 minutes', BASE_NOW);
    expect(res.dueAt?.getHours()).toBe(11);
    expect(res.dueAt?.getMinutes()).toBe(30);
  });

  it('17. parses "every day 8am tablet" -> daily repeat + medicine', () => {
    const res = parseReminderText('every day 8am tablet', new Date(2026, 11, 16, 7, 0, 0, 0));
    expect(res.title).toBe('Tablet');
    expect(res.repeat).toBe('daily');
    expect(res.suggestedCategory).toBe('medicine');
    expect(res.dueAt?.getHours()).toBe(8);
  });

  it('18. parses "every morning" -> daily repeat at 9:00 AM', () => {
    const res = parseReminderText('every morning take pill', new Date(2026, 11, 16, 7, 0, 0, 0));
    expect(res.repeat).toBe('daily');
    expect(res.suggestedCategory).toBe('medicine');
    expect(res.dueAt?.getHours()).toBe(9);
  });

  it('19. parses "weekly" and "every monday"', () => {
    const weekly = parseReminderText('weekly pill refill tomorrow 10am', BASE_NOW);
    expect(weekly.repeat).toBe('weekly');
    expect(weekly.suggestedCategory).toBe('medicine');

    const everyMon = parseReminderText('every monday 9am wallet check', BASE_NOW);
    expect(everyMon.repeat).toBe('weekly');
    expect(everyMon.suggestedCategory).toBe('keys');
    expect(everyMon.dueAt?.getDay()).toBe(1);
    expect(everyMon.dueAt?.getHours()).toBe(9);
  });

  it('20. handles ambiguous time "call mom at 8" at 10 AM (marks 8 AM unavailable)', () => {
    const res = parseReminderText('call mom at 8', BASE_NOW);
    expect(res.title).toBe('Call mom');
    expect(res.dueAt).toBeNull();
    expect(res.ambiguousOptions).toHaveLength(2);
    expect(res.ambiguousOptions[0].label).toBe('8:00 AM');
    expect(res.ambiguousOptions[0].available).toBe(false);
    expect(res.ambiguousOptions[1].label).toBe('8:00 PM');
    expect(res.ambiguousOptions[1].available).toBe(true);
  });

  it('21. handles ambiguous time "call mom at 8" at 6 AM (both available)', () => {
    const earlyNow = new Date(2026, 11, 16, 6, 0, 0, 0);
    const res = parseReminderText('call mom at 8', earlyNow);
    expect(res.dueAt).toBeNull();
    expect(res.ambiguousOptions).toHaveLength(2);
    expect(res.ambiguousOptions[0].available).toBe(true);
    expect(res.ambiguousOptions[1].available).toBe(true);
  });

  it('22. flags past time today without silently moving to tomorrow', () => {
    const res = parseReminderText('take tab at 8am', BASE_NOW); // BASE_NOW is 10:00 AM
    expect(res.hasPastTime).toBe(true);
    expect(res.dueAt?.getDate()).toBe(16);
    expect(res.tomorrowSuggestion?.getDate()).toBe(17);
    expect(res.tomorrowSuggestion?.getHours()).toBe(8);
    expect(res.problems[0]).toContain('already passed');
  });

  it('23. handles empty text safely without throwing', () => {
    const res = parseReminderText('   ', BASE_NOW);
    expect(res.title).toBe('');
    expect(res.dueAt).toBeNull();
    expect(res.problems.length).toBeGreaterThan(0);
  });

  it('24. handles text with no time', () => {
    const res = parseReminderText('pick up spare keys', BASE_NOW);
    expect(res.title).toBe('Pick up spare keys');
    expect(res.suggestedCategory).toBe('keys');
    expect(res.dueAt).toBeNull();
    expect(res.problems[0]).toContain('No time found');
  });

  it('25. clamps very long text and keeps weird characters as plain text', () => {
    const longInput = `<script>alert("hi")</script> ${'word '.repeat(60)} tomorrow 5pm`;
    const res = parseReminderText(longInput, BASE_NOW);
    expect(res.title.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
    expect(res.title).toContain('<script>');
    expect(res.dueAt?.getDate()).toBe(17);
    expect(res.dueAt?.getHours()).toBe(17);
  });

  it('26. handles midnight rollover across year boundary', () => {
    const nyeLate = new Date(2026, 11, 31, 22, 30, 0, 0);
    const rel = parseReminderText('drink water in 3 hours', nyeLate);
    expect(rel.dueAt?.getFullYear()).toBe(2027);
    expect(rel.dueAt?.getMonth()).toBe(0);
    expect(rel.dueAt?.getDate()).toBe(1);
    expect(rel.dueAt?.getHours()).toBe(1);
    expect(rel.dueAt?.getMinutes()).toBe(30);

    const tomMid = parseReminderText('tomorrow midnight check lock', nyeLate);
    expect(tomMid.dueAt?.getFullYear()).toBe(2027);
    expect(tomMid.dueAt?.getMonth()).toBe(0);
    expect(tomMid.dueAt?.getDate()).toBe(1);
    expect(tomMid.dueAt?.getHours()).toBe(0);
  });

  it('27. handles month-end rollover (Jan 31 + tomorrow, Feb 28 + day after tomorrow)', () => {
    const jan31 = new Date(2026, 0, 31, 12, 0, 0, 0);
    const feb1 = parseReminderText('tomorrow 9am pill', jan31);
    expect(feb1.dueAt?.getMonth()).toBe(1);
    expect(feb1.dueAt?.getDate()).toBe(1);

    const feb28 = new Date(2026, 1, 28, 12, 0, 0, 0);
    const mar2 = parseReminderText('day after tomorrow 10am meal', feb28);
    expect(mar2.dueAt?.getMonth()).toBe(2);
    expect(mar2.dueAt?.getDate()).toBe(2);
  });

  it('28. formats due summary, countdowns, and date/time helpers cleanly', () => {
    const in12m = new Date(BASE_NOW.getTime() + 12 * 60000);
    expect(formatCountdownText(in12m, BASE_NOW)).toBe('in 12 minutes');
    expect(formatDueSummary(in12m, BASE_NOW)).toBe('Today, 10:12 AM');

    const dateStr = toLocalDateInputValue(BASE_NOW);
    const timeStr = toLocalTimeInputValue(BASE_NOW);
    expect(dateStr).toBe('2026-12-16');
    expect(timeStr).toBe('10:00');
    const combined = combineLocalDateAndTime(dateStr, timeStr);
    expect(combined?.getHours()).toBe(10);
  });
});
