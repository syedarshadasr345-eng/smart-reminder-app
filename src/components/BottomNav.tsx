import React from 'react';
import {
  Home,
  ListTodo,
  BarChart3,
  Settings as SettingsIcon,
} from 'lucide-react';
import type { AppTab } from '../types';
import { audioService } from '../services/audioService';

interface BottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  pendingCount: number;
  hasActiveAlert: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  pendingCount,
  hasActiveAlert,
}) => {
  const handleSelectTab = (tab: AppTab) => {
    audioService.unlockAudio();
    audioService.triggerHaptic('light');
    onTabChange(tab);
  };

  const isHomeActive = activeTab === 'home';
  const isTasksActive = activeTab === 'tasks' || activeTab === 'reminders' || activeTab === 'capture';
  const isStatsActive = activeTab === 'stats' || activeTab === 'radar' || activeTab === 'habits';
  const isSettingsActive = activeTab === 'settings';

  return (
    <div className="bottom-nav-dock-container">
      <nav className="soft-floating-dock" aria-label="Navigation Bar">
        {/* 1. HOME */}
        <button
          type="button"
          className={`soft-dock-btn ${isHomeActive ? 'active' : ''}`}
          onClick={() => handleSelectTab('home')}
          aria-label="Home"
        >
          <div className="soft-dock-icon-wrap">
            <Home size={20} />
          </div>
          <span className="soft-dock-label">HOME</span>
        </button>

        {/* 2. TASKS */}
        <button
          type="button"
          className={`soft-dock-btn ${isTasksActive ? 'active' : ''}`}
          onClick={() => handleSelectTab('tasks')}
          aria-label="Tasks"
        >
          <div className="soft-dock-icon-wrap">
            <ListTodo size={20} />
            {pendingCount > 0 && (
              <span className="soft-dock-badge">{pendingCount}</span>
            )}
          </div>
          <span className="soft-dock-label">TASKS</span>
        </button>

        {/* 3. STATS */}
        <button
          type="button"
          className={`soft-dock-btn ${isStatsActive ? 'active' : ''}`}
          onClick={() => handleSelectTab('stats')}
          aria-label="Stats"
        >
          <div className="soft-dock-icon-wrap">
            <BarChart3 size={20} />
            {hasActiveAlert && <span className="soft-dock-alert-dot" />}
          </div>
          <span className="soft-dock-label">STATS</span>
        </button>

        {/* 4. SETTINGS */}
        <button
          type="button"
          className={`soft-dock-btn ${isSettingsActive ? 'active' : ''}`}
          onClick={() => handleSelectTab('settings')}
          aria-label="Settings"
        >
          <div className="soft-dock-icon-wrap">
            <SettingsIcon size={20} />
          </div>
          <span className="soft-dock-label">SETTINGS</span>
        </button>
      </nav>
    </div>
  );
};

