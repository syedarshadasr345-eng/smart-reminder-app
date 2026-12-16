export type PartOfDay = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export interface ClockParts12h {
  timeText: string; // e.g. "9:05"
  period: 'AM' | 'PM';
  fullText: string; // e.g. "9:05 AM"
  hours24: number;
  minutes: number;
}

export interface HandAngles {
  hourDeg: number; // 0-360 clockwise from 12 o'clock
  minuteDeg: number; // 0-360 clockwise from 12 o'clock
}

export interface ReminderArc {
  show: boolean;
  startDeg: number;
  sweepDeg: number;
  minutesLeft: number;
  ariaText: string;
}

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function getPartOfDay(date: Date): PartOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 21) return 'Evening';
  return 'Night';
}

export function formatClockParts12h(date: Date): ClockParts12h {
  const hours24 = date.getHours();
  const minutes = date.getMinutes();
  const period: 'AM' | 'PM' = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  const paddedMin = String(minutes).padStart(2, '0');
  const timeText = `${hours12}:${paddedMin}`;
  return {
    timeText,
    period,
    fullText: `${timeText} ${period}`,
    hours24,
    minutes,
  };
}

export function formatOrientationDateLine(date: Date): string {
  const weekday = WEEKDAYS[date.getDay()];
  const dayNum = date.getDate();
  const month = MONTHS[date.getMonth()];
  return `${weekday}, ${dayNum} ${month}`;
}

export function formatSpokenTime(date: Date): string {
  const { hours24, minutes, period } = formatClockParts12h(date);
  const hours12 = hours24 % 12 || 12;
  const partOfDay = getPartOfDay(date).toLowerCase();
  const periodSpoken = period === 'AM' ? 'A M' : 'P M';
  let spokenClock: string;
  if (minutes === 0) {
    spokenClock = `${hours12} o'clock ${periodSpoken}`;
  } else if (minutes < 10) {
    spokenClock = `${hours12} oh ${minutes} ${periodSpoken}`;
  } else {
    spokenClock = `${hours12} ${minutes} ${periodSpoken}`;
  }
  return `It is ${spokenClock}, ${partOfDay}, ${formatOrientationDateLine(date)}.`;
}

export function getHandAngles(date: Date): HandAngles {
  const hours12 = date.getHours() % 12;
  const minutes = date.getMinutes();
  const minuteDeg = minutes * 6;
  const hourDeg = hours12 * 30 + minutes * 0.5;
  return { hourDeg, minuteDeg };
}

export function calculateNextReminderArc(
  nextDueAtIso: string | null | undefined,
  now: Date
): ReminderArc {
  if (!nextDueAtIso) {
    return {
      show: false,
      startDeg: 0,
      sweepDeg: 0,
      minutesLeft: 0,
      ariaText: 'No upcoming reminder scheduled in the next 12 hours.',
    };
  }
  const dueMs = new Date(nextDueAtIso).getTime();
  if (Number.isNaN(dueMs)) {
    return {
      show: false,
      startDeg: 0,
      sweepDeg: 0,
      minutesLeft: 0,
      ariaText: 'No upcoming reminder scheduled in the next 12 hours.',
    };
  }

  const diffMs = dueMs - now.getTime();
  if (diffMs <= 0) {
    return {
      show: false,
      startDeg: 0,
      sweepDeg: 0,
      minutesLeft: 0,
      ariaText: 'Your next reminder is due now.',
    };
  }

  const twelveHoursMs = 12 * 60 * 60 * 1000;
  if (diffMs > twelveHoursMs) {
    return {
      show: false,
      startDeg: 0,
      sweepDeg: 0,
      minutesLeft: 0,
      ariaText: 'Next reminder is more than 12 hours away.',
    };
  }

  const minutesLeft = Math.max(1, Math.round(diffMs / 60000));
  const { hourDeg } = getHandAngles(now);
  const sweepDeg = Math.min(359.5, Math.max(3, (diffMs / twelveHoursMs) * 360));

  const hours = Math.floor(minutesLeft / 60);
  const remMins = minutesLeft % 60;
  let durationLabel = '';
  if (hours > 0 && remMins > 0) {
    durationLabel = `${hours} hour${hours === 1 ? '' : 's'} and ${remMins} minute${remMins === 1 ? '' : 's'}`;
  } else if (hours > 0) {
    durationLabel = `${hours} hour${hours === 1 ? '' : 's'}`;
  } else {
    durationLabel = `${remMins} minute${remMins === 1 ? '' : 's'}`;
  }

  return {
    show: true,
    startDeg: hourDeg,
    sweepDeg,
    minutesLeft,
    ariaText: `Next reminder in ${durationLabel}.`,
  };
}

export function describeSvgArc(
  cx: number,
  cy: number,
  radius: number,
  startDegClockwiseFromTop: number,
  sweepDeg: number
): string {
  const clampedSweep = Math.min(359.5, Math.max(0.5, sweepDeg));
  const startRad = ((startDegClockwiseFromTop - 90) * Math.PI) / 180;
  const endRad = ((startDegClockwiseFromTop + clampedSweep - 90) * Math.PI) / 180;

  const x1 = cx + radius * Math.cos(startRad);
  const y1 = cy + radius * Math.sin(startRad);
  const x2 = cx + radius * Math.cos(endRad);
  const y2 = cy + radius * Math.sin(endRad);
  const largeArcFlag = clampedSweep > 180 ? 1 : 0;

  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
