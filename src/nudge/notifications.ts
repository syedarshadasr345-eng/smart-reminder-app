import type { Reminder } from '../types/reminder';

export type BrowserNotificationState = 'unsupported' | 'default' | 'granted' | 'denied';

export function getNotificationState(): BrowserNotificationState {
  try {
    if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
      return 'unsupported';
    }
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission(): Promise<BrowserNotificationState> {
  try {
    if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
      return 'unsupported';
    }
    if (
      window.Notification.permission === 'granted' ||
      window.Notification.permission === 'denied'
    ) {
      return window.Notification.permission;
    }
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return getNotificationState();
  }
}

/**
 * Shows a browser Notification when the tab is hidden and permission is granted.
 * Privacy guard: never puts medicine names on the lock screen.
 */
export function showBackgroundNotification(reminder: Reminder): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
      return false;
    }
    if (typeof document !== 'undefined' && document.visibilityState !== 'hidden') {
      return false;
    }
    if (window.Notification.permission !== 'granted') {
      return false;
    }

    const body =
      reminder.category === 'medicine'
        ? 'Time for a reminder'
        : reminder.title;

    new window.Notification('KindReminder', {
      body,
      tag: `${reminder.id}::${reminder.dueAt}`,
    });
    return true;
  } catch {
    return false;
  }
}
