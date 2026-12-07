import type { ReminderItem, Place, AppSettings, SimulatedContext, NotificationBatch } from '../types';

export interface TriggerAlertEvent {
  reminder: ReminderItem;
  reason: string; // e.g. "Triggered by geofence exit: Leaving Home"
  isUrgent: boolean;
  shouldBatch: boolean;
}

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

const MAX_CATCHUP_MS = 24 * 60 * 60 * 1000; // Catch up missed pending reminders up to 24h

/**
 * Formats a Date into the value expected by <input type="datetime-local"> in local time.
 */
export function toLocalDateTimeInputValue(input?: string | Date | null): string {
  if (!input) return '';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Parses a <input type="datetime-local"> string as local time (never UTC).
 */
export function parseLocalDateTimeInputValue(value: string): Date | null {
  if (!value || !value.includes('T')) return null;
  const [datePart, timePart] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  if ([y, m, d, hh, mm].some((v) => Number.isNaN(v))) return null;
  const parsed = new Date(y, m - 1, d, hh, mm, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatScheduledLabel(date: Date, recurrenceRule?: string): string {
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    date.getFullYear() === tomorrow.getFullYear() &&
    date.getMonth() === tomorrow.getMonth() &&
    date.getDate() === tomorrow.getDate();

  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dayStr = isSameDay
    ? 'Today'
    : isTomorrow
    ? 'Tomorrow'
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });

  const repeatSuffix = recurrenceRule
    ? recurrenceRule.includes('DAILY')
      ? ' • Daily'
      : recurrenceRule.includes('WEEKLY')
      ? ' • Weekly'
      : recurrenceRule.includes('MONTHLY')
      ? ' • Monthly'
      : ' • Repeating'
    : '';

  return `${dayStr}, ${timeStr}${repeatSuffix}`;
}

export class TriggerEngine {
  /**
   * Checks if a given time falls within the configured Quiet Hours
   */
  isQuietHours(time: Date, settings: AppSettings): boolean {
    if (!settings.quiet_hours_enabled) return false;

    const [startH, startM] = settings.quiet_hours_start.split(':').map(Number);
    const [endH, endM] = settings.quiet_hours_end.split(':').map(Number);
    if ([startH, startM, endH, endM].some((n) => Number.isNaN(n))) return false;

    const currentMinutes = time.getHours() * 60 + time.getMinutes();
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes > endMinutes) {
      // Crosses midnight (e.g. 22:00 to 07:30)
      return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
    } else {
      return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
    }
  }

  /**
   * Evaluates all pending reminders against current location, movement, and clock
   */
  evaluateTriggers(
    reminders: ReminderItem[],
    context: SimulatedContext,
    places: Place[],
    settings: AppSettings,
    currentTime: Date
  ): TriggerAlertEvent[] {
    const alerts: TriggerAlertEvent[] = [];
    const inQuietHours = this.isQuietHours(currentTime, settings);

    for (const reminder of reminders) {
      if (reminder.status !== 'pending') continue;

      let triggered = false;
      let reason = '';

      // 1. Location Geofence evaluation
      if (reminder.trigger_type === 'location' && reminder.trigger_config.place_id) {
        const targetPlace = places.find((p) => p.id === reminder.trigger_config.place_id);
        const isCurrentPlace = context.currentPlaceId === reminder.trigger_config.place_id;

        if (reminder.trigger_config.geofence_event === 'exit') {
          if (isCurrentPlace && context.currentMovementState === 'departing') {
            triggered = true;
            reason = `Geofence Exit: Leaving ${targetPlace?.name || 'Saved Place'}`;
          }
        } else if (reminder.trigger_config.geofence_event === 'enter') {
          if (isCurrentPlace && (context.currentMovementState === 'arriving' || context.currentMovementState === 'stationary')) {
            triggered = true;
            reason = `Geofence Entry: Arrived at ${targetPlace?.name || 'Saved Place'}`;
          }
        }
      }

      // 2. Time-based trigger evaluation (supports catching up missed alerts up to 24h)
      if (reminder.trigger_type === 'time' && reminder.trigger_config.scheduled_at) {
        const scheduled = new Date(reminder.trigger_config.scheduled_at);
        if (!Number.isNaN(scheduled.getTime())) {
          const diffMs = currentTime.getTime() - scheduled.getTime();
          if (diffMs >= 0 && diffMs < MAX_CATCHUP_MS) {
            triggered = true;
            reason = `Scheduled Time: ${
              reminder.trigger_config.time_label ||
              scheduled.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }`;
          }
        }
      }

      // 3. Calendar event trigger evaluation
      if (reminder.trigger_type === 'calendar' && context.upcomingCalendarEvent) {
        const eventTitle = context.upcomingCalendarEvent.title.toLowerCase();
        const keyword = (reminder.trigger_config.event_keyword || '').toLowerCase();
        if (keyword && eventTitle.includes(keyword)) {
          triggered = true;
          reason = `Calendar Event: Upcoming "${context.upcomingCalendarEvent.title}"`;
        }
      }

      if (triggered) {
        const isUrgent = reminder.priority === 'urgent';
        const shouldBatch = !isUrgent && inQuietHours;

        alerts.push({
          reminder,
          reason,
          isUrgent,
          shouldBatch,
        });
      }
    }

    return alerts;
  }

  /**
   * Computes the next occurrence for a repeating reminder, advancing past `referenceNow`.
   */
  getNextOccurrence(scheduledAtIso: string, recurrenceRule: string, referenceNow: Date = new Date()): Date | null {
    const base = new Date(scheduledAtIso);
    if (Number.isNaN(base.getTime()) || !recurrenceRule) return null;

    const rule = recurrenceRule.toUpperCase();
    const next = new Date(base.getTime());

    const step = () => {
      if (rule.includes('DAILY')) {
        next.setDate(next.getDate() + 1);
      } else if (rule.includes('WEEKLY')) {
        next.setDate(next.getDate() + 7);
      } else if (rule.includes('MONTHLY')) {
        next.setMonth(next.getMonth() + 1);
      } else {
        return false;
      }
      return true;
    };

    if (!step()) return null;
    let safety = 0;
    while (next.getTime() <= referenceNow.getTime() && safety < 500) {
      if (!step()) break;
      safety++;
    }
    return next;
  }

  /**
   * Browser Notification helpers (gracefully handles unsupported or denied permissions)
   */
  getBrowserNotificationPermission(): BrowserNotificationPermission {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  }

  async requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    if (Notification.permission === 'granted' || Notification.permission === 'denied') {
      return Notification.permission;
    }
    try {
      const result = await Notification.requestPermission();
      return result;
    } catch {
      return Notification.permission || 'denied';
    }
  }

  sendBrowserNotification(title: string, body: string, tag?: string): boolean {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return false;
    }
    if (Notification.permission !== 'granted') {
      return false;
    }
    try {
      new Notification(title, {
        body,
        tag,
        icon: '/favicon.svg',
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Clusters items into a Morning Brief batch
   */
  generateMorningBrief(
    reminders: ReminderItem[],
    morningDate: Date
  ): NotificationBatch | null {
    const todayItems = reminders.filter((r) => r.status === 'pending');
    if (todayItems.length === 0) return null;

    return {
      id: `batch-morning-${morningDate.toISOString().slice(0, 10)}`,
      batch_type: 'morning_brief',
      delivery_time: morningDate.toISOString(),
      title: '☀️ Your Morning Departure Brief',
      message: `You have ${todayItems.length} item${todayItems.length > 1 ? 's' : ''} to remember today.`,
      reminder_ids: todayItems.map((r) => r.id),
      status: 'scheduled',
    };
  }
}

export const triggerEngine = new TriggerEngine();
