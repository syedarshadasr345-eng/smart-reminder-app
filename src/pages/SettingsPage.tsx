import React, { useState } from 'react';
import {
  getNotificationState,
  requestNotificationPermission,
  type BrowserNotificationState,
} from '../nudge/notifications';
import type { AppSettings } from '../types/reminder';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onUnlockAudioTest: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onUnlockAudioTest,
}) => {
  const [notifState, setNotifState] = useState<BrowserNotificationState>(() =>
    getNotificationState()
  );

  const handleEnableNotifications = async () => {
    const nextState = await requestNotificationPermission();
    setNotifState(nextState);
  };

  const renderNotificationMessage = () => {
    switch (notifState) {
      case 'granted':
        return 'Notifications are enabled. You will get an alert when the tab is in the background.';
      case 'denied':
        return 'Notifications are blocked in your browser. To allow them, click the lock/info icon next to the website address, set Notifications to Allow, and reload.';
      case 'unsupported':
        return 'This browser does not support desktop/background notifications. In-app alerts and chimes will still work.';
      case 'default':
      default:
        return 'Turn on browser notifications if you want alerts when this tab is minimized or in the background.';
    }
  };

  return (
    <section aria-labelledby="settings-heading" className="page-stack">
      <div className="calm-card">
        <span className="pill-badge">Alerts &amp; Notifications</span>
        <h2 id="settings-heading" className="section-heading">
          Browser Notifications
        </h2>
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

      <div className="calm-card">
        <h3 className="section-heading">Sound, Voice &amp; Snooze</h3>

        <div className="setting-row-item">
          <div>
            <strong>Alert chime &amp; vibration</strong>
            <p className="muted-text">Play a soft bell when a reminder is due</p>
          </div>
          <button
            type="button"
            className={`toggle-pill${settings.soundEnabled ? ' is-on' : ''}`}
            aria-pressed={settings.soundEnabled}
            onClick={() =>
              onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })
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
              onUpdateSettings({ ...settings, voiceEnabled: !settings.voiceEnabled })
            }
          >
            {settings.voiceEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="setting-row-item">
          <div>
            <strong>Default snooze length</strong>
            <p className="muted-text">How long Snooze pauses a reminder</p>
          </div>
          <select
            aria-label="Default snooze length in minutes"
            className="text-input compact-select"
            value={settings.defaultSnoozeMinutes}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                defaultSnoozeMinutes: parseInt(e.target.value, 10) || 10,
              })
            }
          >
            <option value={5}>5 min</option>
            <option value={10}>10 min</option>
            <option value={15}>15 min</option>
            <option value={30}>30 min</option>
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
              onUpdateSettings({
                ...settings,
                quietHoursEnabled: !settings.quietHoursEnabled,
              })
            }
          >
            {settings.quietHoursEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {settings.quietHoursEnabled && (
          <div className="picker-grid">
            <div className="picker-field">
              <label htmlFor="quiet-start" className="field-label">
                Quiet starts
              </label>
              <input
                id="quiet-start"
                type="time"
                className="text-input"
                value={settings.quietStart}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, quietStart: e.target.value })
                }
              />
            </div>
            <div className="picker-field">
              <label htmlFor="quiet-end" className="field-label">
                Quiet ends
              </label>
              <input
                id="quiet-end"
                type="time"
                className="text-input"
                value={settings.quietEnd}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, quietEnd: e.target.value })
                }
              />
            </div>
          </div>
        )}
      </div>

      <div className="calm-card">
        <h3 className="section-heading">Comfort &amp; Display</h3>
        <div className="settings-btn-row">
          <button
            type="button"
            className="secondary-btn"
            onClick={() =>
              onUpdateSettings({ ...settings, darkMode: !settings.darkMode })
            }
          >
            {settings.darkMode ? 'Switch to Light Cream' : 'Switch to Dark Mode'}
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              const order = ['normal', 'large', 'xlarge'] as const;
              const nextSize = order[(order.indexOf(settings.textSize) + 1) % order.length];
              onUpdateSettings({ ...settings, textSize: nextSize });
            }}
          >
            Text size: {settings.textSize === 'xlarge' ? 'Extra large' : settings.textSize}
          </button>
        </div>
      </div>

      <div className="calm-card">
        <p className="muted-text">
          A reminder aid, not medical advice or a medical device.
        </p>
      </div>
    </section>
  );
};
