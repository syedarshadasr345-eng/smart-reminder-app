import type { AppSettings, Reminder, RepeatRule } from '../types/reminder';

export interface SchedulerEvaluation {
  liveDue: Reminder[];
  missedCatchUp: Reminder[];
  newlyFiredKeys: string[];
}

export function getOccurrenceKey(reminder: Pick<Reminder, 'id' | 'dueAt'>): string {
  return `${reminder.id}::${reminder.dueAt}`;
}

function parseMinutesFromHHMM(hhmm: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

/**
 * Checks whether `now` falls inside configured quiet hours (supports crossing midnight).
 */
export function isWithinQuietHours(now: Date, settings: AppSettings): boolean {
  if (!settings.quietHoursEnabled) return false;
  const startMins = parseMinutesFromHHMM(settings.quietStart);
  const endMins = parseMinutesFromHHMM(settings.quietEnd);
  if (startMins === null || endMins === null || startMins === endMins) {
    return false;
  }

  const currentMins = now.getHours() * 60 + now.getMinutes();
  if (startMins > endMins) {
    // Crosses midnight, e.g. 22:00 -> 07:00
    return currentMins >= startMins || currentMins < endMins;
  }
  return currentMins >= startMins && currentMins < endMins;
}

/**
 * Determines if sound/vibration/speech is allowed for a reminder at `now`.
 * Medicine reminders are allowed to sound during quiet hours when soundEnabled is true.
 */
export function shouldAllowAlertSound(
  reminder: Pick<Reminder, 'category'>,
  now: Date,
  settings: AppSettings
): boolean {
  if (!settings.soundEnabled) return false;
  if (isWithinQuietHours(now, settings)) {
    return reminder.category === 'medicine';
  }
  return true;
}

/**
 * Evaluates which reminders are due right now vs missed while the app was closed.
 * Never mutates inputs; caller persists `newlyFiredKeys`.
 */
export function evaluateDueReminders(params: {
  reminders: Reminder[];
  firedKeys: readonly string[];
  now: Date;
  appOpenedAt: Date;
}): SchedulerEvaluation {
  const { reminders, firedKeys, now, appOpenedAt } = params;
  const firedSet = new Set(firedKeys);
  const nowMs = now.getTime();
  const openedMs = appOpenedAt.getTime();

  const liveDue: Reminder[] = [];
  const missedCatchUp: Reminder[] = [];
  const newlyFiredKeys: string[] = [];

  const sorted = reminders
    .filter((r) => r.status !== 'done')
    .slice()
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

  for (const reminder of sorted) {
    const dueMs = new Date(reminder.dueAt).getTime();
    if (Number.isNaN(dueMs) || dueMs > nowMs) continue;

    const key = getOccurrenceKey(reminder);
    if (firedSet.has(key)) continue;

    firedSet.add(key);
    newlyFiredKeys.push(key);

    // Due before the app opened (with 1s tolerance) -> missed while away
    if (dueMs < openedMs - 1000) {
      missedCatchUp.push(reminder);
    } else {
      liveDue.push(reminder);
    }
  }

  return { liveDue, missedCatchUp, newlyFiredKeys };
}

/**
 * Computes the next occurrence ISO timestamp for a repeating reminder,
 * preserving local wall-clock time of day across DST and month-end rollovers.
 */
export function computeNextOccurrence(
  dueAtIso: string,
  repeat: RepeatRule,
  now: Date
): string | null {
  if (repeat === 'none') return null;

  const base = new Date(dueAtIso);
  if (Number.isNaN(base.getTime())) return null;

  const stepDays = repeat === 'daily' ? 1 : 7;
  const hh = base.getHours();
  const mm = base.getMinutes();
  const ss = base.getSeconds();

  let offsetDays = stepDays;
  let candidate = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + offsetDays,
    hh,
    mm,
    ss,
    0
  );

  // If overdue by more than one period, advance until strictly in the future relative to `now`
  let guard = 0;
  while (candidate.getTime() <= now.getTime() && guard < 1000) {
    offsetDays += stepDays;
    candidate = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + offsetDays,
      hh,
      mm,
      ss,
      0
    );
    guard++;
  }

  return candidate.toISOString();
}

/**
 * Computes the new `dueAt` ISO timestamp when snoozing from `now`.
 */
export function computeSnoozeDueAt(now: Date, snoozeMinutes: number): string {
  const safeMinutes =
    Number.isFinite(snoozeMinutes) && snoozeMinutes >= 1 ? snoozeMinutes : 10;
  return new Date(now.getTime() + safeMinutes * 60000).toISOString();
}
