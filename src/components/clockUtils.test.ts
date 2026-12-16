import { describe, expect, it } from 'vitest';
import {
  calculateNextReminderArc,
  describeSvgArc,
  formatClockParts12h,
  formatOrientationDateLine,
  formatSpokenTime,
  getHandAngles,
  getPartOfDay,
} from './clockUtils';

function localDate(year: number, monthIndex: number, day: number, hour: number, minute: number): Date {
  return new Date(year, monthIndex, day, hour, minute, 0, 0);
}

describe('clockUtils', () => {
  it('handles part-of-day boundaries cleanly', () => {
    expect(getPartOfDay(localDate(2026, 11, 16, 4, 59))).toBe('Night');
    expect(getPartOfDay(localDate(2026, 11, 16, 5, 0))).toBe('Morning');
    expect(getPartOfDay(localDate(2026, 11, 16, 11, 59))).toBe('Morning');
    expect(getPartOfDay(localDate(2026, 11, 16, 12, 0))).toBe('Afternoon');
    expect(getPartOfDay(localDate(2026, 11, 16, 16, 59))).toBe('Afternoon');
    expect(getPartOfDay(localDate(2026, 11, 16, 17, 0))).toBe('Evening');
    expect(getPartOfDay(localDate(2026, 11, 16, 20, 59))).toBe('Evening');
    expect(getPartOfDay(localDate(2026, 11, 16, 21, 0))).toBe('Night');
  });

  it('formats 12-hour time accurately for midnight, noon, and afternoon', () => {
    expect(formatClockParts12h(localDate(2026, 11, 16, 0, 5)).fullText).toBe('12:05 AM');
    expect(formatClockParts12h(localDate(2026, 11, 16, 12, 0)).fullText).toBe('12:00 PM');
    expect(formatClockParts12h(localDate(2026, 11, 16, 13, 5)).fullText).toBe('1:05 PM');
    expect(formatClockParts12h(localDate(2026, 11, 16, 23, 59)).fullText).toBe('11:59 PM');
  });

  it('formats date line as Weekday, D Month', () => {
    const wed = localDate(2026, 11, 16, 9, 30); // Dec 16, 2026 is Wednesday
    expect(formatOrientationDateLine(wed)).toBe('Wednesday, 16 December');
  });

  it('formats calm spoken time strings', () => {
    expect(formatSpokenTime(localDate(2026, 11, 16, 9, 0))).toBe(
      "It is 9 o'clock A M, morning, Wednesday, 16 December."
    );
    expect(formatSpokenTime(localDate(2026, 11, 16, 14, 5))).toBe(
      'It is 2 oh 5 P M, afternoon, Wednesday, 16 December.'
    );
  });

  it('computes hour and minute hand angles', () => {
    expect(getHandAngles(localDate(2026, 11, 16, 3, 0))).toEqual({
      hourDeg: 90,
      minuteDeg: 0,
    });
    expect(getHandAngles(localDate(2026, 11, 16, 6, 30))).toEqual({
      hourDeg: 195,
      minuteDeg: 180,
    });
  });

  it('calculates next reminder arc within 12 hours and hides otherwise', () => {
    const now = localDate(2026, 11, 16, 9, 0);
    const inThreeHours = new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString();
    const arc = calculateNextReminderArc(inThreeHours, now);
    expect(arc.show).toBe(true);
    expect(arc.startDeg).toBe(270);
    expect(arc.sweepDeg).toBeCloseTo(90, 1);
    expect(arc.minutesLeft).toBe(180);
    expect(arc.ariaText).toContain('3 hours');

    const moreThan12h = new Date(now.getTime() + 13 * 60 * 60 * 1000).toISOString();
    expect(calculateNextReminderArc(moreThan12h, now).show).toBe(false);

    const overdue = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
    expect(calculateNextReminderArc(overdue, now).show).toBe(false);
    expect(calculateNextReminderArc(null, now).show).toBe(false);

    const path = describeSvgArc(50, 50, 42, arc.startDeg, arc.sweepDeg);
    expect(path.startsWith('M ')).toBe(true);
  });
});
