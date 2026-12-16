import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ChecklistModal } from './components/ChecklistModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GestureCameraBar } from './components/GestureCameraBar';
import { MedicineConfirmDialog } from './components/MedicineConfirmDialog';
import { NudgeAlertBanner } from './components/NudgeAlertBanner';
import { OnboardingModal } from './components/OnboardingModal';
import { QuickAddSheet } from './components/QuickAddSheet';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import {
  computeNextOccurrence,
  computeSnoozeDueAt,
  evaluateDueReminders,
} from './engine/scheduler';
import { showBackgroundNotification } from './nudge/notifications';
import { NudgeLadderController } from './nudge/nudgeLadder';
import { playGentleChime, triggerShortHaptic, unlockAudio } from './nudge/sound';
import { formatDueSummary } from './parser/timeParser';
import type { GestureAction, RecognizedGestureName } from './gestures/holdTracker';
import { AllRemindersPage } from './pages/AllRemindersPage';
import { HistoryLogPage } from './pages/HistoryLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { reminderStorage } from './storage/reminderStorage';
import type {
  AppSettings,
  AppTab,
  ChecklistKind,
  ChecklistsConfig,
  CompletionLogEntry,
  NewReminderInput,
  Reminder,
  StorageExportPayload,
} from './types/reminder';

function formatLocalClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [reminders, setReminders] = useState<Reminder[]>(() => reminderStorage.getAll());
  const [logEntries, setLogEntries] = useState<CompletionLogEntry[]>(() =>
    reminderStorage.getLog()
  );
  const [settings, setSettings] = useState<AppSettings>(() => reminderStorage.getSettings());
  const [checklists, setChecklists] = useState<ChecklistsConfig>(() =>
    reminderStorage.getChecklists()
  );
  const [openChecklist, setOpenChecklist] = useState<ChecklistKind | null>(null);
  const [gestureSync, setGestureSync] = useState<{
    cameraActive: boolean;
    activeGesture: RecognizedGestureName | null;
    progress: number;
  }>({ cameraActive: false, activeGesture: null, progress: 0 });
  const [storageWarning, setStorageWarning] = useState<string | null>(() =>
    reminderStorage.consumeWarning()
  );
  const [now, setNow] = useState<Date>(() => new Date());

  // Onboarding, Offline & SW Update state
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => !reminderStorage.hasCompletedOnboarding()
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [waitingRegistration, setWaitingRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const [doneCelebration, setDoneCelebration] = useState(false);

  // Alert Queue, Catch-up, Audio Unlock & Confirm Dialogs
  const [alertQueue, setAlertQueue] = useState<Reminder[]>([]);
  const [missedAlerts, setMissedAlerts] = useState<Reminder[]>([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [pendingMedicineConfirm, setPendingMedicineConfirm] = useState<Reminder | null>(null);

  // Quick Add / Edit / Delete / Toast
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Reminder | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fabButtonRef = useRef<HTMLButtonElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const appOpenedAtRef = useRef<Date>(new Date());
  const ladderRef = useRef<NudgeLadderController>(new NudgeLadderController());
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const remindersRef = useRef(reminders);
  const settingsRef = useRef(settings);
  useEffect(() => {
    remindersRef.current = reminders;
  }, [reminders]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const activeAlert = alertQueue[0] ?? null;
  const queuedCount = alertQueue.length > 1 ? alertQueue.length - 1 : 0;

  const checkStorageWarning = useCallback(() => {
    const warning = reminderStorage.consumeWarning();
    if (warning) setStorageWarning(warning);
  }, []);

  const showToast = useCallback(
    (nextToast: Omit<ToastMessage, 'id'>, durationMs = 5000) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ ...nextToast, id: String(Date.now()) });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  // Apply theme (light / dark / system), text size & reduce motion cleanly
  useEffect(() => {
    const applyAppearance = () => {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const resolvedTheme =
        settings.themeMode === 'system'
          ? prefersDark
            ? 'dark'
            : 'light'
          : settings.themeMode;

      document.documentElement.setAttribute('data-theme', resolvedTheme);
      document.documentElement.setAttribute('data-text-size', settings.textSize);
      document.documentElement.setAttribute('data-reduce-motion', settings.reduceMotionMode);

      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute(
          'content',
          resolvedTheme === 'dark' ? '#181715' : '#FAF6F0'
        );
      }
    };

    applyAppearance();

    if (settings.themeMode === 'system' && window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      mql.addEventListener('change', applyAppearance);
      return () => mql.removeEventListener('change', applyAppearance);
    }
    return undefined;
  }, [settings.themeMode, settings.textSize, settings.reduceMotionMode]);

  // Reset scroll to top on tab switch
  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    try {
      window.scrollTo({ top: 0 });
    } catch {
      // Ignore
    }
  };

  // Online / Offline & Service Worker Update listeners
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleSwUpdate = (e: Event) => {
      const detail = (e as CustomEvent<ServiceWorkerRegistration>).detail;
      if (detail) setWaitingRegistration(detail);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('kr-sw-update', handleSwUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('kr-sw-update', handleSwUpdate);
    };
  }, []);

  // Unlock Web Audio on first user interaction anywhere in the app
  useEffect(() => {
    const handleFirstGesture = () => {
      void unlockAudio().then((ok) => {
        if (ok) setAudioBlocked(false);
      });
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  // Advance repeating reminder when final nudge completes without user response
  const handleFinalNudge = useCallback(
    (reminder: Reminder) => {
      const currentNow = new Date();
      const nextIso = computeNextOccurrence(reminder.dueAt, reminder.repeat, currentNow);
      if (nextIso) {
        reminderStorage.update(reminder.id, {
          dueAt: nextIso,
          status: 'pending',
        });
      } else {
        reminderStorage.update(reminder.id, { status: 'done' });
      }
      checkStorageWarning();
      setReminders(reminderStorage.getAll());
      setAlertQueue((prev) => prev.filter((item) => item.id !== reminder.id));
    },
    [checkStorageWarning]
  );

  // Start or stop nudge ladder whenever the front activeAlert changes
  useEffect(() => {
    const ladder = ladderRef.current;
    if (!activeAlert) {
      ladder.stop();
      return;
    }

    if (ladder.getActiveReminderId() !== activeAlert.id) {
      ladder.start(activeAlert, settingsRef.current, {
        onAudioBlocked: () => setAudioBlocked(true),
        onFinalNudge: handleFinalNudge,
      });
    }
  }, [activeAlert, handleFinalNudge]);

  // Clean up ladder and toast timer on unmount
  useEffect(() => {
    const ladder = ladderRef.current;
    return () => {
      ladder.stop();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Screen Wake Lock while any alert is showing
  const hasVisibleAlerts = activeAlert !== null || missedAlerts.length > 0;
  useEffect(() => {
    const releaseLock = () => {
      try {
        if (wakeLockRef.current) {
          void wakeLockRef.current.release().catch(() => {});
          wakeLockRef.current = null;
        }
      } catch {
        wakeLockRef.current = null;
      }
    };

    const requestLock = async () => {
      try {
        if (
          typeof navigator !== 'undefined' &&
          'wakeLock' in navigator &&
          navigator.wakeLock &&
          typeof navigator.wakeLock.request === 'function'
        ) {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Wake lock unsupported or denied
      }
    };

    if (hasVisibleAlerts) {
      void requestLock();
    } else {
      releaseLock();
    }

    return () => {
      releaseLock();
    };
  }, [hasVisibleAlerts]);

  // Core scheduler tick (compares real clock Date.now against dueAt)
  const runSchedulerCheck = useCallback(() => {
    const currentNow = new Date();
    setNow(currentNow);

    const firedKeys = reminderStorage.getFiredKeys();
    const result = evaluateDueReminders({
      reminders: remindersRef.current,
      firedKeys,
      now: currentNow,
      appOpenedAt: appOpenedAtRef.current,
    });

    if (result.newlyFiredKeys.length > 0) {
      for (const key of result.newlyFiredKeys) {
        reminderStorage.markFired(key);
      }
      checkStorageWarning();
    }

    if (result.missedCatchUp.length > 0) {
      setMissedAlerts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const additions = result.missedCatchUp.filter((m) => !existingIds.has(m.id));
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    }

    if (result.liveDue.length > 0) {
      for (const dueItem of result.liveDue) {
        showBackgroundNotification(dueItem);
      }
      setAlertQueue((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const additions = result.liveDue.filter((d) => !existingIds.has(d.id));
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    }
  }, [checkStorageWarning]);

  // Check immediately on mount, every 1 second, and on visibility/focus/online events
  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      runSchedulerCheck();
    }, 0);
    const intervalId = window.setInterval(runSchedulerCheck, 1000);
    const handleResume = () => runSchedulerCheck();

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [runSchedulerCheck]);

  const removeFromAlertLists = useCallback((reminderId: string) => {
    if (ladderRef.current.getActiveReminderId() === reminderId) {
      ladderRef.current.stop();
    }
    setAlertQueue((prev) => prev.filter((item) => item.id !== reminderId));
    setMissedAlerts((prev) => prev.filter((item) => item.id !== reminderId));
  }, []);

  const commitDoneOrNotDone = useCallback(
    (reminder: Reminder, action: 'done' | 'not_done', source: 'button' | 'gesture' = 'button') => {
      const snapshot: Reminder = { ...reminder };
      const currentNow = new Date();
      removeFromAlertLists(reminder.id);

      try {
        if (action === 'done') {
          triggerShortHaptic(settingsRef.current.vibrationEnabled);
          setDoneCelebration(true);
          window.setTimeout(() => setDoneCelebration(false), 1100);
        }

        reminderStorage.addLog({
          reminderId: reminder.id,
          title: reminder.title,
          category: reminder.category,
          whyNote: reminder.whyNote,
          action,
          source,
          completedAt: currentNow.toISOString(),
        });

        const nextIso = computeNextOccurrence(
          reminder.dueAt,
          reminder.repeat,
          currentNow
        );

        if (nextIso) {
          reminderStorage.update(reminder.id, {
            dueAt: nextIso,
            status: 'pending',
            snoozedUntil: undefined,
            lastDoneAt: action === 'done' ? currentNow.toISOString() : reminder.lastDoneAt,
          });
        } else {
          reminderStorage.update(reminder.id, {
            status: 'done',
            snoozedUntil: undefined,
            lastDoneAt: action === 'done' ? currentNow.toISOString() : reminder.lastDoneAt,
          });
        }

        checkStorageWarning();
        setReminders(reminderStorage.getAll());
        setLogEntries(reminderStorage.getLog());

        const sourceSuffix = source === 'gesture' ? ' (by gesture)' : '';
        const label =
          action === 'done'
            ? nextIso
              ? `Marked done${sourceSuffix}. Next: ${formatDueSummary(new Date(nextIso))}`
              : `Marked done${sourceSuffix}. Well done!`
            : `Marked not done${sourceSuffix}.`;

        showToast(
          {
            text: label,
            undoLabel: 'Undo',
            onUndo: () => {
              try {
                reminderStorage.update(snapshot.id, {
                  title: snapshot.title,
                  dueAt: snapshot.dueAt,
                  repeat: snapshot.repeat,
                  category: snapshot.category,
                  whyNote: snapshot.whyNote,
                  status: snapshot.status,
                  snoozedUntil: snapshot.snoozedUntil,
                  lastDoneAt: snapshot.lastDoneAt,
                });
                checkStorageWarning();
                setReminders(reminderStorage.getAll());
              } catch {
                showToast({
                  text: 'Could not undo that change.',
                  tone: 'warning',
                });
              }
            },
          },
          5000
        );
      } catch {
        showToast({
          text: 'Could not update reminder. Storage may be full.',
          tone: 'warning',
        });
      }
    },
    [checkStorageWarning, removeFromAlertLists, showToast]
  );

  const handleDoneClick = useCallback(
    (reminder: Reminder, source: 'button' | 'gesture' = 'button') => {
      if (reminder.category === 'medicine') {
        setPendingMedicineConfirm(reminder);
        return;
      }
      commitDoneOrNotDone(reminder, 'done', source);
    },
    [commitDoneOrNotDone]
  );

  const handleSnooze = useCallback(
    (reminder: Reminder, source: 'button' | 'gesture' = 'button') => {
      const currentNow = new Date();
      const mins = settingsRef.current.defaultSnoozeMinutes || 10;
      const snoozedDueAt = computeSnoozeDueAt(currentNow, mins);
      removeFromAlertLists(reminder.id);
      triggerShortHaptic(settingsRef.current.vibrationEnabled);

      try {
        reminderStorage.update(reminder.id, {
          dueAt: snoozedDueAt,
          status: 'snoozed',
          snoozedUntil: snoozedDueAt,
        });
        checkStorageWarning();
        setReminders(reminderStorage.getAll());
        showToast({
          text: `Snoozed for ${mins} minutes${source === 'gesture' ? ' (by gesture)' : ''}`,
        });
      } catch {
        showToast({
          text: 'Could not snooze reminder. Storage may be full.',
          tone: 'warning',
        });
      }
    },
    [checkStorageWarning, removeFromAlertLists, showToast]
  );

  const handleNotDone = useCallback(
    (reminder: Reminder, source: 'button' | 'gesture' = 'button') => {
      commitDoneOrNotDone(reminder, 'not_done', source);
    },
    [commitDoneOrNotDone]
  );

  const handleGestureAction = useCallback(
    (action: GestureAction) => {
      if (pendingMedicineConfirm) {
        const item = pendingMedicineConfirm;
        setPendingMedicineConfirm(null);
        if (action === 'done') {
          commitDoneOrNotDone(item, 'done', 'gesture');
        } else if (action === 'snooze') {
          handleSnooze(item, 'gesture');
        } else {
          handleNotDone(item, 'gesture');
        }
        return;
      }

      if (!activeAlert) return;
      if (action === 'done') {
        handleDoneClick(activeAlert, 'gesture');
      } else if (action === 'snooze') {
        handleSnooze(activeAlert, 'gesture');
      } else {
        handleNotDone(activeAlert, 'gesture');
      }
    },
    [
      activeAlert,
      commitDoneOrNotDone,
      handleDoneClick,
      handleNotDone,
      handleSnooze,
      pendingMedicineConfirm,
    ]
  );

  const handleUnlockSound = useCallback(() => {
    void unlockAudio().then((ok) => {
      if (ok) {
        setAudioBlocked(false);
        void playGentleChime();
        showToast({ text: 'Sound is on.' });
      } else {
        showToast({
          text: 'Sound could not be started by this browser.',
          tone: 'warning',
        });
      }
    });
  }, [showToast]);

  // Onboarding handlers
  const completeOnboardingWithSound = () => {
    void unlockAudio().then((ok) => {
      if (ok) {
        setAudioBlocked(false);
        void playGentleChime();
      }
    });
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
      }
    } catch {
      // Ignore speech priming error
    }
    reminderStorage.setCompletedOnboarding(true);
    setShowOnboarding(false);
  };

  const completeOnboardingWithoutSound = () => {
    const saved = reminderStorage.saveSettings({ ...settings, soundEnabled: false });
    setSettings(saved);
    reminderStorage.setCompletedOnboarding(true);
    setShowOnboarding(false);
  };

  const handleSkipOnboarding = () => {
    reminderStorage.setCompletedOnboarding(true);
    setShowOnboarding(false);
  };

  const handleOpenAdd = () => {
    setEditingReminder(null);
    setIsSheetOpen(true);
  };

  const handleOpenEdit = (reminder: Reminder) => {
    setEditingReminder(reminder);
    setIsSheetOpen(true);
  };

  const handleSaveReminder = (input: NewReminderInput, editingId?: string): boolean => {
    try {
      if (editingId) {
        removeFromAlertLists(editingId);
        const updated = reminderStorage.update(editingId, {
          ...input,
          status: 'pending',
          snoozedUntil: undefined,
        });
        checkStorageWarning();
        if (!updated) {
          showToast({ text: 'Could not find that reminder to update.', tone: 'warning' });
          return false;
        }
        setReminders(reminderStorage.getAll());
        showToast({
          text: `Reminder updated for ${formatDueSummary(new Date(updated.dueAt))}`,
        });
        return true;
      }

      const created = reminderStorage.add(input);
      checkStorageWarning();
      setReminders(reminderStorage.getAll());
      showToast({
        text: `Reminder added for ${formatDueSummary(new Date(created.dueAt))}`,
      });
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not save reminder. Storage may be full.';
      showToast({ text: msg, tone: 'warning' });
      return false;
    }
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const deletedItem = pendingDelete;
    setPendingDelete(null);
    removeFromAlertLists(deletedItem.id);

    try {
      const removed = reminderStorage.remove(deletedItem.id);
      checkStorageWarning();
      if (!removed) return;
      setReminders(reminderStorage.getAll());

      showToast(
        {
          text: `Deleted "${deletedItem.title}"`,
          undoLabel: 'Undo',
          onUndo: () => {
            try {
              reminderStorage.add({
                title: deletedItem.title,
                dueAt: deletedItem.dueAt,
                repeat: deletedItem.repeat,
                category: deletedItem.category,
                whyNote: deletedItem.whyNote,
                status: deletedItem.status,
              });
              checkStorageWarning();
              setReminders(reminderStorage.getAll());
            } catch {
              showToast({
                text: 'Could not restore reminder. Storage may be full.',
                tone: 'warning',
              });
            }
          },
        },
        5000
      );
    } catch {
      showToast({ text: 'Could not delete that reminder.', tone: 'warning' });
    }
  };

  const handleUpdateSettings = (next: AppSettings, confirmText?: string) => {
    const saved = reminderStorage.saveSettings(next);
    setSettings(saved);
    checkStorageWarning();
    if (confirmText) {
      showToast({ text: confirmText }, 2500);
    }
  };

  const handleUpdateChecklists = (next: ChecklistsConfig, confirmText?: string) => {
    const saved = reminderStorage.saveChecklists(next);
    setChecklists(saved);
    checkStorageWarning();
    if (confirmText) {
      showToast({ text: confirmText }, 2500);
    }
  };

  const handleResetChecklists = () => {
    const reset = reminderStorage.resetChecklists();
    setChecklists(reset);
    checkStorageWarning();
    showToast({ text: 'Checklists reset to defaults.' }, 2500);
  };

  const handleChecklistCompleteLog = (summaryTitle: string) => {
    const kind = openChecklist ?? 'leaving';
    reminderStorage.addLog({
      reminderId: `checklist-${kind}`,
      title: summaryTitle,
      category: 'other',
      action: 'done',
      completedAt: new Date().toISOString(),
    });
    checkStorageWarning();
    setLogEntries(reminderStorage.getLog());
    triggerShortHaptic(settings.vibrationEnabled);
    showToast({ text: summaryTitle }, 3500);
  };

  const handleClearHistory = () => {
    reminderStorage.clearHistory();
    checkStorageWarning();
    setLogEntries([]);
    showToast({ text: 'History log cleared.' });
  };

  const handleImportConfirmed = (payload: StorageExportPayload) => {
    try {
      reminderStorage.applyImport(payload);
      checkStorageWarning();
      setReminders(reminderStorage.getAll());
      setLogEntries(reminderStorage.getLog());
      setSettings(reminderStorage.getSettings());
      setChecklists(reminderStorage.getChecklists());
      setAlertQueue([]);
      setMissedAlerts([]);
      showToast({
        text: `Imported ${payload.reminders.length} reminder(s) and ${payload.log.length} log entries.`,
      });
    } catch {
      showToast({
        text: 'Could not import data. Storage may be full.',
        tone: 'warning',
      });
    }
  };

  const handleDeleteAllData = async () => {
    ladderRef.current.stop();
    reminderStorage.resetEverything();
    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cache clear failure
    }
    setReminders([]);
    setLogEntries([]);
    setSettings(reminderStorage.getSettings());
    setChecklists(reminderStorage.getChecklists());
    setAlertQueue([]);
    setMissedAlerts([]);
    setActiveTab('today');
    setShowOnboarding(true);
    showToast({ text: 'All local data deleted.' });
  };

  const handleApplySwUpdate = () => {
    try {
      if (waitingRegistration?.waiting) {
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => {
            window.location.reload();
          },
          { once: true }
        );
        waitingRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">KindReminder</h1>
              <p className="brand-subtitle">Gentle, private reminders</p>
            </div>
          </div>

          <div className="header-clock-row">
            {doneCelebration && (
              <span className="done-flash-check" aria-hidden="true">
                ✓ Done
              </span>
            )}
            <div className="header-clock" aria-label={`Current local time ${formatLocalClock(now)}`}>
              {formatLocalClock(now)}
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        {!isOnline && (
          <div className="offline-calm-banner" role="status">
            You are offline. Everything still works.
          </div>
        )}

        {waitingRegistration && (
          <div className="update-ready-banner" role="status">
            <span>New version ready.</span>
            <button
              type="button"
              className="primary-btn"
              onClick={handleApplySwUpdate}
            >
              Tap to refresh
            </button>
          </div>
        )}

        {storageWarning && (
          <div className="warning-banner" role="status">
            <span>{storageWarning}</span>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setStorageWarning(null)}
              aria-label="Dismiss storage notice"
            >
              OK
            </button>
          </div>
        )}

        <NudgeAlertBanner
          activeAlert={activeAlert}
          queuedCount={queuedCount}
          missedAlerts={missedAlerts}
          snoozeMinutes={settings.defaultSnoozeMinutes}
          audioBlocked={audioBlocked}
          onUnlockAudio={handleUnlockSound}
          onDone={handleDoneClick}
          onSnooze={handleSnooze}
          onNotDone={handleNotDone}
          onDismissMissedNotice={() => setMissedAlerts([])}
        />

        {(activeTab === 'today' || activeAlert !== null || pendingMedicineConfirm !== null) && (
          <GestureCameraBar
            enabled={settings.cameraGesturesEnabled}
            holdSeconds={settings.gestureHoldSeconds}
            hasActiveAlert={activeAlert !== null || pendingMedicineConfirm !== null}
            isMedicineConfirmOpen={pendingMedicineConfirm !== null}
            onTriggerAction={handleGestureAction}
            onStatusSync={setGestureSync}
          />
        )}

        {activeTab === 'today' && (
          <TodayPage
            reminders={reminders}
            snoozeMinutes={settings.defaultSnoozeMinutes}
            clockStyle={settings.clockStyle}
            onOpenChecklist={setOpenChecklist}
            onDone={handleDoneClick}
            onSnooze={handleSnooze}
            onNotDone={handleNotDone}
            onEdit={handleOpenEdit}
            onRequestDelete={setPendingDelete}
            onOpenAdd={handleOpenAdd}
          />
        )}
        {activeTab === 'all' && (
          <AllRemindersPage
            reminders={reminders}
            now={now}
            onEdit={handleOpenEdit}
            onRequestDelete={setPendingDelete}
            onOpenAdd={handleOpenAdd}
          />
        )}
        {activeTab === 'log' && (
          <HistoryLogPage
            reminders={reminders}
            logEntries={logEntries}
            now={now}
            onClearHistory={handleClearHistory}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsPage
            settings={settings}
            checklists={checklists}
            onUpdateSettings={handleUpdateSettings}
            onUpdateChecklists={handleUpdateChecklists}
            onResetChecklists={handleResetChecklists}
            onUnlockAudioTest={handleUnlockSound}
            onImportConfirmed={handleImportConfirmed}
            onDeleteAllData={() => void handleDeleteAllData()}
            onReplayOnboarding={() => setShowOnboarding(true)}
            onErrorNotice={(msg) => showToast({ text: msg, tone: 'warning' })}
          />
        )}
      </main>

      {(activeTab === 'today' || activeTab === 'all') && (
        <button
          ref={fabButtonRef}
          type="button"
          className="fab-add-btn"
          onClick={handleOpenAdd}
          aria-label="Add reminder"
          title="Add reminder"
        >
          <span aria-hidden="true">+</span>
        </button>
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <QuickAddSheet
        isOpen={isSheetOpen}
        editingReminder={editingReminder}
        existingReminders={reminders}
        returnFocusRef={fabButtonRef}
        onClose={() => {
          setIsSheetOpen(false);
          setEditingReminder(null);
        }}
        onSave={handleSaveReminder}
      />

      <MedicineConfirmDialog
        reminder={pendingMedicineConfirm}
        cameraActive={gestureSync.cameraActive}
        gestureConfirmProgress={
          gestureSync.activeGesture === 'Thumb_Up' ? gestureSync.progress : 0
        }
        onConfirm={() => {
          if (pendingMedicineConfirm) {
            const item = pendingMedicineConfirm;
            setPendingMedicineConfirm(null);
            commitDoneOrNotDone(item, 'done', 'button');
          }
        }}
        onCancel={() => setPendingMedicineConfirm(null)}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Delete this reminder?"
        message={
          pendingDelete
            ? `"${pendingDelete.title}" will be removed. You can undo for 5 seconds.`
            : ''
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <OnboardingModal
        isOpen={showOnboarding}
        onFinishWithSound={completeOnboardingWithSound}
        onFinishWithoutSound={completeOnboardingWithoutSound}
        onSkip={handleSkipOnboarding}
      />

      <ChecklistModal
        kind={openChecklist}
        items={openChecklist ? checklists[openChecklist] : []}
        todayPendingMedicines={reminders.filter((r) => {
          if (r.status === 'done' || r.category !== 'medicine') return false;
          const d = new Date(r.dueAt);
          const endOfToday = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + 1,
            0,
            0,
            0,
            0
          ).getTime();
          return d.getTime() < endOfToday;
        })}
        includeTodayMedicinesInLeaving={checklists.includeTodayMedicinesInLeaving}
        onClose={() => setOpenChecklist(null)}
        onLogCompletion={handleChecklistCompleteLog}
      />

      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
    </div>
  );
}

export default App;
