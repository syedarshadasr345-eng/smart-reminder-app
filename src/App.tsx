import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmDialog } from './components/ConfirmDialog';
import { QuickAddSheet } from './components/QuickAddSheet';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import { formatDueSummary } from './parser/timeParser';
import { AllRemindersPage } from './pages/AllRemindersPage';
import { HistoryLogPage } from './pages/HistoryLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { reminderStorage } from './storage/reminderStorage';
import type {
  AppSettings,
  AppTab,
  CompletionLogEntry,
  NewReminderInput,
  Reminder,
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
  const [logEntries] = useState<CompletionLogEntry[]>(() => reminderStorage.getLog());
  const [settings, setSettings] = useState<AppSettings>(() => reminderStorage.getSettings());
  const [storageWarning, setStorageWarning] = useState<string | null>(() =>
    reminderStorage.consumeWarning()
  );
  const [now, setNow] = useState<Date>(() => new Date());

  // Quick Add / Edit Sheet state
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Reminder | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fabButtonRef = useRef<HTMLButtonElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

  // Sync theme & text size attributes on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.darkMode ? 'dark' : 'light');
    document.documentElement.setAttribute('data-text-size', settings.textSize);
  }, [settings.darkMode, settings.textSize]);

  // Keep header clock updated cleanly
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const checkStorageWarning = () => {
    const warning = reminderStorage.consumeWarning();
    if (warning) setStorageWarning(warning);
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
        const updated = reminderStorage.update(editingId, input);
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

  const handleUpdateSettings = (next: AppSettings) => {
    const saved = reminderStorage.saveSettings(next);
    setSettings(saved);
    checkStorageWarning();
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

          <div className="header-clock" aria-label={`Current local time ${formatLocalClock(now)}`}>
            {formatLocalClock(now)}
          </div>
        </div>
      </header>

      <main className="app-main">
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

        {activeTab === 'today' && (
          <TodayPage
            reminders={reminders}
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
        {activeTab === 'log' && <HistoryLogPage logEntries={logEntries} />}
        {activeTab === 'settings' && (
          <SettingsPage settings={settings} onUpdateSettings={handleUpdateSettings} />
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

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}

export default App;
