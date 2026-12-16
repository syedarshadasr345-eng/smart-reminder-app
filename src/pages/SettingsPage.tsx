import React, { useEffect, useRef, useState } from 'react';
import {
  getNotificationState,
  requestNotificationPermission,
  type BrowserNotificationState,
} from '../nudge/notifications';
import {
  parseAndValidateImport,
  reminderStorage,
  type ImportValidationResult,
} from '../storage/reminderStorage';
import type {
  AppSettings,
  ReduceMotionMode,
  StorageExportPayload,
  TextSize,
  ThemeMode,
} from '../types/reminder';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings, confirmText?: string) => void;
  onUnlockAudioTest: () => void;
  onImportConfirmed: (payload: StorageExportPayload) => void;
  onDeleteAllData: () => void;
  onReplayOnboarding: () => void;
  onErrorNotice: (msg: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onUnlockAudioTest,
  onImportConfirmed,
  onDeleteAllData,
  onReplayOnboarding,
  onErrorNotice,
}) => {
  const [notifState, setNotifState] = useState<BrowserNotificationState>(() =>
    getNotificationState()
  );

  // Import preview state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<
    Extract<ImportValidationResult, { ok: true }> | null
  >(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Two-step Delete All confirmation state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const deleteInputRef = useRef<HTMLInputElement>(null);

  // PWA Install Prompt state
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
    );
  });

  const isIosSafari =
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    !isInstalled;

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!deleteDialogOpen) return;
    deleteInputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDeleteDialogOpen(false);
        setDeleteConfirmText('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteDialogOpen]);

  const handleEnableNotifications = async () => {
    const nextState = await requestNotificationPermission();
    setNotifState(nextState);
  };

  const renderNotificationMessage = () => {
    switch (notifState) {
      case 'granted':
        return 'Notifications are enabled. You will get an alert when the tab is in the background.';
      case 'denied':
        return 'Notifications are blocked in your browser. Click the lock icon near the address bar, set Notifications to Allow, and reload.';
      case 'unsupported':
        return 'This browser does not support notifications. In-app alerts and chimes will still work.';
      case 'default':
      default:
        return 'Turn on browser notifications to get alerts when this tab is in the background.';
    }
  };

  const handleExport = () => {
    try {
      const data = reminderStorage.exportAll();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const today = new Date();
      const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(today.getDate()).padStart(2, '0')}`;

      const link = document.createElement('a');
      link.href = url;
      link.download = `kindreminder-backup-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onUpdateSettings(settings, 'Backup file downloaded.');
    } catch {
      onErrorNotice('Could not download the backup file in this browser.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setPendingImport(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const validation = parseAndValidateImport(text);
      if (!validation.ok) {
        setImportError(validation.error);
        return;
      }
      setPendingImport(validation);
    } catch {
      setImportError('Could not read that file. Nothing was changed.');
    }
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setInstallPrompt(null);
    } catch {
      onErrorNotice('Could not open the install prompt.');
    }
  };

  return (
    <section aria-labelledby="settings-heading" className="page-stack">
      <h2 id="settings-heading" className="section-heading">
        Settings
      </h2>

      {/* 1. ALERTS */}
      <div className="calm-card">
        <span className="pill-badge">1. Alerts</span>

        <div className="setting-row-item">
          <div>
            <strong>Alert chime</strong>
            <p className="muted-text">Play a soft bell when a reminder is due</p>
          </div>
          <button
            type="button"
            className={`toggle-pill${settings.soundEnabled ? ' is-on' : ''}`}
            aria-pressed={settings.soundEnabled}
            onClick={() =>
              onUpdateSettings(
                { ...settings, soundEnabled: !settings.soundEnabled },
                'Sound setting saved'
              )
            }
          >
            {settings.soundEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="setting-row-item">
          <div>
            <strong>Speak reminder aloud</strong>
            <p className="muted-text">Reads the reminder after repeated chimes</p>
          </div>
          <button
            type="button"
            className={`toggle-pill${settings.voiceEnabled ? ' is-on' : ''}`}
            aria-pressed={settings.voiceEnabled}
            onClick={() =>
              onUpdateSettings(
                { ...settings, voiceEnabled: !settings.voiceEnabled },
                'Voice setting saved'
              )
            }
          >
            {settings.voiceEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="setting-row-item">
          <div>
            <strong>Vibration</strong>
            <p className="muted-text">Gentle vibration on supported phones</p>
          </div>
          <button
            type="button"
            className={`toggle-pill${settings.vibrationEnabled ? ' is-on' : ''}`}
            aria-pressed={settings.vibrationEnabled}
            onClick={() =>
              onUpdateSettings(
                { ...settings, vibrationEnabled: !settings.vibrationEnabled },
                'Vibration setting saved'
              )
            }
          >
            {settings.vibrationEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="setting-row-item">
          <div>
            <strong>Snooze length</strong>
            <p className="muted-text">How long Snooze pauses a reminder</p>
          </div>
          <select
            aria-label="Default snooze length in minutes"
            className="text-input compact-select"
            value={settings.defaultSnoozeMinutes}
            onChange={(e) =>
              onUpdateSettings(
                {
                  ...settings,
                  defaultSnoozeMinutes: parseInt(e.target.value, 10) || 10,
                },
                'Snooze length saved'
              )
            }
          >
            <option value={5}>5 minutes</option>
            <option value={10}>10 minutes</option>
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
          </select>
        </div>

        <div className="setting-row-item">
          <div>
            <strong>Quiet hours</strong>
            <p className="muted-text">
              Silence non-medicine alerts during rest hours (medicine still rings)
            </p>
          </div>
          <button
            type="button"
            className={`toggle-pill${settings.quietHoursEnabled ? ' is-on' : ''}`}
            aria-pressed={settings.quietHoursEnabled}
            onClick={() =>
              onUpdateSettings(
                { ...settings, quietHoursEnabled: !settings.quietHoursEnabled },
                'Quiet hours updated'
              )
            }
          >
            {settings.quietHoursEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {settings.quietHoursEnabled && (
          <div className="picker-grid">
            <div className="picker-field">
              <label htmlFor="quiet-start" className="field-label">
                From
              </label>
              <input
                id="quiet-start"
                type="time"
                className="text-input"
                value={settings.quietStart}
                onChange={(e) =>
                  onUpdateSettings(
                    { ...settings, quietStart: e.target.value },
                    'Quiet start time saved'
                  )
                }
              />
            </div>
            <div className="picker-field">
              <label htmlFor="quiet-end" className="field-label">
                To
              </label>
              <input
                id="quiet-end"
                type="time"
                className="text-input"
                value={settings.quietEnd}
                onChange={(e) =>
                  onUpdateSettings(
                    { ...settings, quietEnd: e.target.value },
                    'Quiet end time saved'
                  )
                }
              />
            </div>
          </div>
        )}

        <div className="notification-settings-box">
          <p className="muted-text">{renderNotificationMessage()}</p>
          <p className="muted-text">
            Reminders ring while the app is open or in the background. Alerts when the phone is locked or the app is closed come in a later version.
          </p>
          <div className="settings-btn-row">
            <button
              type="button"
              className="primary-btn"
              onClick={handleEnableNotifications}
              disabled={notifState === 'granted' || notifState === 'unsupported'}
            >
              {notifState === 'granted'
                ? 'Notifications enabled'
                : notifState === 'denied'
                ? 'Notifications blocked'
                : notifState === 'unsupported'
                ? 'Notifications unavailable'
                : 'Enable notifications'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={onUnlockAudioTest}
            >
              Test sound chime
            </button>
          </div>
        </div>
      </div>

      {/* 2. APPEARANCE */}
      <div className="calm-card">
        <span className="pill-badge">2. Appearance</span>

        <div className="setting-block">
          <strong className="field-label">Text size</strong>
          <div className="filter-pills-row" role="group" aria-label="Text size">
            {([
              { id: 'normal', label: 'Normal' },
              { id: 'large', label: 'Large' },
              { id: 'xlarge', label: 'Extra large' },
            ] as Array<{ id: TextSize; label: string }>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`filter-pill${settings.textSize === opt.id ? ' is-active' : ''}`}
                aria-pressed={settings.textSize === opt.id}
                onClick={() =>
                  onUpdateSettings({ ...settings, textSize: opt.id }, `Text size: ${opt.label}`)
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="live-preview-box">
            Preview: Take morning tablet with a glass of water at 8:00 AM.
          </p>
        </div>

        <div className="setting-block">
          <strong className="field-label">Theme</strong>
          <div className="filter-pills-row" role="group" aria-label="Theme">
            {([
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
              { id: 'system', label: 'Follow my phone' },
            ] as Array<{ id: ThemeMode; label: string }>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`filter-pill${settings.themeMode === opt.id ? ' is-active' : ''}`}
                aria-pressed={settings.themeMode === opt.id}
                onClick={() =>
                  onUpdateSettings({ ...settings, themeMode: opt.id }, `Theme: ${opt.label}`)
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-block">
          <strong className="field-label">Reduce motion</strong>
          <div className="filter-pills-row" role="group" aria-label="Reduce motion">
            {([
              { id: 'system', label: 'Follow my phone' },
              { id: 'on', label: 'On' },
              { id: 'off', label: 'Off' },
            ] as Array<{ id: ReduceMotionMode; label: string }>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`filter-pill${
                  settings.reduceMotionMode === opt.id ? ' is-active' : ''
                }`}
                aria-pressed={settings.reduceMotionMode === opt.id}
                onClick={() =>
                  onUpdateSettings(
                    { ...settings, reduceMotionMode: opt.id },
                    `Reduce motion: ${opt.label}`
                  )
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. YOUR DATA */}
      <div className="calm-card">
        <span className="pill-badge">3. Your data</span>

        <div className="settings-btn-row">
          <button type="button" className="secondary-btn" onClick={handleExport}>
            Export my data
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            Import data
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Choose backup JSON file to import"
            onChange={handleImportFile}
          />

          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteDialogOpen(true);
            }}
          >
            Delete all my data
          </button>
        </div>

        {importError && (
          <div className="gentle-notice-box" role="alert">
            <span>{importError}</span>
          </div>
        )}

        {pendingImport && (
          <div className="gentle-notice-box" role="status">
            <span>
              Ready to restore {pendingImport.preview.reminderCount} reminder(s) and{' '}
              {pendingImport.preview.logCount} log entries. Replace current data?
            </span>
            <div className="settings-btn-row">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setPendingImport(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  onImportConfirmed(pendingImport.payload);
                  setPendingImport(null);
                }}
              >
                Confirm import
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. ABOUT */}
      <div className="calm-card">
        <span className="pill-badge">4. About</span>
        <p className="muted-text">
          <strong>KindReminder v1.0.0</strong> (Stage 1)
        </p>
        <p className="muted-text">
          A reminder aid, not medical advice or a medical device.
        </p>
        <p className="muted-text">
          Your reminders stay on this device. The camera never records or uploads anything.
        </p>

        <div className="settings-btn-row">
          <button
            type="button"
            className="secondary-btn"
            onClick={onReplayOnboarding}
          >
            Replay introduction
          </button>

          {!isInstalled && installPrompt && (
            <button
              type="button"
              className="primary-btn"
              onClick={handleInstallClick}
            >
              Install app
            </button>
          )}
        </div>

        {!isInstalled && isIosSafari && (
          <p className="muted-text">
            Install on iPhone: Tap Share, then Add to Home Screen.
          </p>
        )}
      </div>

      {/* Two-Step Delete All Confirmation Dialog */}
      {deleteDialogOpen && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setDeleteDialogOpen(false);
            setDeleteConfirmText('');
          }}
        >
          <div
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-all-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-all-title" className="section-heading">
              Delete all my data?
            </h3>
            <p className="muted-text">
              This removes all reminders, history logs, settings, and offline cache on this device. Type <strong>DELETE</strong> below to confirm.
            </p>
            <label htmlFor="delete-confirm-input" className="sr-only">
              Type DELETE to confirm
            </label>
            <input
              ref={deleteInputRef}
              id="delete-confirm-input"
              type="text"
              autoComplete="off"
              className="text-input"
              placeholder="Type DELETE"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setDeleteDialogOpen(false);
                  setDeleteConfirmText('');
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-btn"
                disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={() => {
                  setDeleteDialogOpen(false);
                  setDeleteConfirmText('');
                  onDeleteAllData();
                }}
              >
                Delete everything
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
