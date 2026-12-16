import React from 'react';
import type { AppSettings } from '../types/reminder';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onUpdateSettings }) => {
  return (
    <section aria-labelledby="settings-heading" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="calm-card">
        <span className="pill-badge">Settings</span>
        <h2 id="settings-heading" className="section-heading">
          Comfort &amp; Display
        </h2>
        <p className="muted-text">
          Reminders ring while the app is open. Closed-app alerts come in a later version.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px' }}>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => onUpdateSettings({ ...settings, darkMode: !settings.darkMode })}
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
