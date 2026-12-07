import React from 'react';
import { Leaf, Sun, Moon, Settings, Smartphone, Monitor, Maximize2, Sparkles, User } from 'lucide-react';
import type { UserProfile } from '../types';
import { audioService } from '../services/audioService';

interface HeaderProps {
  user: UserProfile | null;
  currentTime?: Date;
  onOpenAccount: () => void;
  onOpenHabits: () => void;
  onOpenSettings: () => void;
  viewMode: 'frame' | 'mobile' | 'expanded';
  onCycleViewMode: () => void;
  unreadAlertCount: number;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  currentTime,
  onOpenAccount,
  onOpenHabits,
  onOpenSettings,
  viewMode,
  onCycleViewMode,
  unreadAlertCount,
  theme = 'light',
  onToggleTheme,
}) => {
  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'S';

  const formattedHeaderTime = currentTime
    ? currentTime.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
    : null;

  return (
    <header className="app-header">
      <div className="brand-badge">
        <div className="brand-logo-icon" style={{ position: 'relative' }}>
          <Leaf size={18} color="#ffffff" className="leaf-brand-svg" />
          {unreadAlertCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -2,
                right: -2,
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#BD664E',
                border: '2px solid #ffffff',
              }}
            />
          )}
        </div>
        <div className="brand-text-col">
          <h1 className="brand-title">
            SOFT <span className="brand-title-slash">/</span> <span className="brand-title-accent">DAY</span>
          </h1>
          <p className="brand-subtitle">A Little Room To Focus 🌱</p>
        </div>
      </div>

      <div className="header-actions">
        {/* Exact Real-World Time Chip in Header */}
        {formattedHeaderTime && (
          <div className="header-live-time-chip" title="Live Local Time">
            <span className="live-pulse-dot" />
            <span className="header-time-text">{formattedHeaderTime}</span>
          </div>
        )}

        {/* Sun / Moon Theme Toggle Button */}
        <button
          type="button"
          className="icon-btn theme-toggle-btn"
          title={theme === 'dark' ? 'Switch to Light Palette' : 'Switch to Dark Obsidian Palette'}
          aria-label={theme === 'dark' ? 'Switch to Light Palette' : 'Switch to Dark Obsidian Palette'}
          onClick={() => {
            audioService.triggerHaptic('light');
            audioService.playCompleteChime();
            if (onToggleTheme) onToggleTheme();
          }}
        >
          {theme === 'dark' ? (
            <Sun size={17} color="#fbbf24" style={{ filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.5))' }} />
          ) : (
            <Moon size={16} color="#BD664E" />
          )}
        </button>

        {/* Habits quick icon */}
        <button
          type="button"
          className="icon-btn habit-quick-btn"
          title="Habit Profile & Learned Patterns"
          aria-label="Open Habit Profile"
          onClick={() => {
            audioService.triggerHaptic('light');
            onOpenHabits();
          }}
        >
          <Sparkles size={16} color="#7A937B" />
        </button>

        {/* Settings Button */}
        <button
          type="button"
          className="icon-btn settings-header-btn"
          title="App Settings & Quiet Hours"
          aria-label="Open Settings"
          onClick={() => {
            audioService.triggerHaptic('light');
            onOpenSettings();
          }}
        >
          <Settings size={17} />
        </button>

        {/* View mode toggle */}
        <button
          type="button"
          className="icon-btn view-mode-btn"
          title={`View Mode: ${viewMode}. Click to toggle (Phone Frame / Mobile Screen / Expanded)`}
          aria-label={`Switch layout view mode (currently ${viewMode})`}
          onClick={() => {
            audioService.triggerHaptic('medium');
            onCycleViewMode();
          }}
        >
          {viewMode === 'frame' ? (
            <Smartphone size={16} />
          ) : viewMode === 'mobile' ? (
            <Maximize2 size={16} />
          ) : (
            <Monitor size={16} />
          )}
        </button>

        {/* User Avatar Circle with Green Online Presence Dot */}
        {user ? (
          <button
            type="button"
            id="header-user-btn"
            className="user-avatar-circle-btn"
            title={`Logged in as ${user.name}. Click to manage account.`}
            aria-label={`Manage account for ${user.name}`}
            onClick={() => {
              audioService.triggerHaptic('light');
              onOpenAccount();
            }}
          >
            <div className="avatar-circle-ring">
              {user.avatar ? (
                <img src={user.avatar} alt={user.name} className="avatar-img" />
              ) : (
                <span className="avatar-initial">{userInitial}</span>
              )}
              <span className="avatar-online-dot" />
            </div>
          </button>
        ) : (
          <button
            type="button"
            className="icon-btn"
            title="Sign In"
            aria-label="Sign In"
            onClick={onOpenAccount}
          >
            <User size={16} />
          </button>
        )}
      </div>
    </header>
  );
};
