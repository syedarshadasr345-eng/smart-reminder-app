import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { AllRemindersPage } from './pages/AllRemindersPage';
import { HistoryLogPage } from './pages/HistoryLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { reminderStorage } from './storage/reminderStorage';
import type { AppSettings, AppTab, CompletionLogEntry, Reminder } from './types/reminder';

function formatLocalClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [reminders] = useState<Reminder[]>(() => reminderStorage.getAll());
  const [logEntries] = useState<CompletionLogEntry[]>(() => reminderStorage.getLog());
  const [settings, setSettings] = useState<AppSettings>(() => reminderStorage.getSettings());
  const [storageWarning, setStorageWarning] = useState<string | null>(() =>
    reminderStorage.consumeWarning()
  );
  const [now, setNow] = useState<Date>(() => new Date());

  // Sync theme & text size attributes on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.darkMode ? 'dark' : 'light');
    document.documentElement.setAttribute('data-text-size', settings.textSize);
  }, [settings.darkMode, settings.textSize]);

  // Keep header local clock updated cleanly
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleUpdateSettings = (next: AppSettings) => {
    const saved = reminderStorage.saveSettings(next);
    setSettings(saved);
    const warning = reminderStorage.consumeWarning();
    if (warning) setStorageWarning(warning);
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

        {activeTab === 'today' && <TodayPage reminders={reminders} />}
        {activeTab === 'all' && <AllRemindersPage reminders={reminders} />}
        {activeTab === 'log' && <HistoryLogPage logEntries={logEntries} />}
        {activeTab === 'settings' && (
          <SettingsPage settings={settings} onUpdateSettings={handleUpdateSettings} />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}

export default App;
