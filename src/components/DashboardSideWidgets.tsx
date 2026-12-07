import React, { useMemo } from 'react';
import {
  Calendar,
  CloudSun,
  MapPin,
  TrendingUp,
  CheckCircle,
  Plus,
  CalendarCheck,
  Bell,
  Eye,
} from 'lucide-react';
import type { ReminderItem } from '../types';
import { audioService } from '../services/audioService';

interface DashboardSideWidgetsProps {
  currentTime: Date;
  reminders: ReminderItem[];
  onQuickAddReminder: () => void;
  onQuickAddHabit: () => void;
  onQuickAddNotification: () => void;
  onQuickViewCalendar: () => void;
}

export const DashboardSideWidgets: React.FC<DashboardSideWidgetsProps> = ({
  currentTime,
  reminders,
  onQuickAddReminder,
  onQuickAddHabit,
  onQuickAddNotification,
  onQuickViewCalendar,
}) => {
  // Format live real-world time cleanly in 12-hour format (e.g. "10:13", ":10", "PM")
  const timeParts = useMemo(() => {
    const rawHours = currentTime.getHours();
    const meridiem = rawHours >= 12 ? 'PM' : 'AM';
    const hour12 = rawHours % 12 || 12;
    const mins = currentTime.getMinutes().toString().padStart(2, '0');
    const secs = currentTime.getSeconds().toString().padStart(2, '0');
    let tzAbbr = '';
    try {
      const tzParts = new Intl.DateTimeFormat('en-IN', { timeZoneName: 'short' }).formatToParts(currentTime);
      tzAbbr = tzParts.find((p) => p.type === 'timeZoneName')?.value || '';
    } catch {
      tzAbbr = '';
    }
    return {
      hm: `${hour12}:${mins}`,
      secs,
      meridiem,
      tzAbbr,
    };
  }, [currentTime]);

  // Format live real-world date: e.g. "Mon, 7 Dec 2026"
  const formattedDate = useMemo(() => {
    return currentTime.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [currentTime]);

  // Dynamic reminder completion stats
  const stats = useMemo(() => {
    const total = reminders.length;
    if (total === 0) {
      return { total: 0, completed: 0, percentage: 0 };
    }
    const completed = reminders.filter((r) => r.status === 'completed').length;
    const percentage = Math.round((completed / total) * 100);
    return { total, completed, percentage };
  }, [reminders]);

  // Detect city from browser timezone or fallback to Chennai, TN
  const detectedLocation = useMemo(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz.includes('Kolkata') || tz.includes('India') || tz.includes('Calcutta')) return 'India (IST)';
      const city = tz.split('/')[1]?.replace(/_/g, ' ');
      return city ? `${city}` : 'India (IST)';
    } catch {
      return 'India (IST)';
    }
  }, []);

  return (
    <aside className="dashboard-side-widgets" aria-label="Dashboard Widgets">
      {/* 1. Exact Live Real-World Clock & Date Widget */}
      <div className="widget-card clock-widget" id="widget-live-clock">
        <div className="clock-widget-bg-glow" />
        <div className="clock-time-display">
          <span className="clock-digits">{timeParts.hm}</span>
          <span className="clock-seconds">:{timeParts.secs}</span>
          <span className="clock-meridiem">{timeParts.meridiem}</span>
          {timeParts.tzAbbr && <span className="clock-tz-pill">{timeParts.tzAbbr}</span>}
        </div>
        <div className="clock-date-row">
          <Calendar size={14} className="widget-icon-emerald" />
          <span className="clock-date-text">{formattedDate}</span>
          <span className="live-clock-pill">LIVE</span>
        </div>
      </div>

      {/* 2. Weather Widget */}
      <div className="widget-card weather-widget" id="widget-weather">
        <div className="weather-top-row">
          <div className="weather-icon-temp">
            <div className="weather-sun-cloud">
              <CloudSun size={34} color="#D97706" />
            </div>
            <div className="weather-temp">
              <span>28</span>
              <span className="temp-unit">°C</span>
            </div>
          </div>
          <div className="weather-details">
            <span className="weather-condition">Partly Cloudy</span>
            <div className="weather-location">
              <MapPin size={12} color="#7A937B" />
              <span>{detectedLocation}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Reminder Stats Progress Widget */}
      <div className="widget-card stats-widget" id="widget-stats">
        <div className="widget-header-row">
          <div className="widget-title">
            <TrendingUp size={16} color="#BD664E" />
            <span>Reminder Stats</span>
          </div>
          <span className="stats-count-pill">
            {stats.completed}/{stats.total}
          </span>
        </div>

        <div className="stats-circle-container">
          <svg className="stats-progress-ring" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              className="progress-ring-track"
              cx="50"
              cy="50"
              r="40"
              strokeWidth="8"
            />
            <circle
              className="progress-ring-fill"
              cx="50"
              cy="50"
              r="40"
              strokeWidth="8"
              strokeDasharray={251.2}
              strokeDashoffset={251.2 - (251.2 * stats.percentage) / 100}
            />
          </svg>
          <div className="stats-center-text">
            <span className="stats-percentage-num">{stats.percentage}%</span>
          </div>
        </div>

        <div className="stats-status-text">
          <div className="stats-on-track">
            <span>{stats.percentage >= 50 ? 'On Track' : stats.total === 0 ? 'Ready' : 'In Progress'}</span>
            <CheckCircle size={14} color="#7A937B" />
          </div>
          <p className="stats-subtext">
            {stats.total === 0 ? 'Add your first reminder!' : `${stats.completed} of ${stats.total} completed`}
          </p>
        </div>

        <div className="stats-bottom-wave" />
      </div>

      {/* 4. Quick Actions Widget */}
      <div className="widget-card quick-actions-widget" id="widget-quick-actions">
        <div className="widget-header-row">
          <div className="widget-title">
            <span className="quick-actions-lightning">⚡</span>
            <span>Quick Actions</span>
          </div>
        </div>

        <div className="quick-actions-grid">
          <button
            type="button"
            className="quick-action-btn action-add-reminder"
            onClick={() => {
              audioService.triggerHaptic('light');
              onQuickAddReminder();
            }}
            aria-label="Add a new reminder"
            title="Add a new reminder"
          >
            <div className="action-icon-circle green">
              <Plus size={16} />
            </div>
            <span className="action-label">Add Reminder</span>
          </button>

          <button
            type="button"
            className="quick-action-btn action-add-habit"
            onClick={() => {
              audioService.triggerHaptic('light');
              onQuickAddHabit();
            }}
            aria-label="View and add habits"
            title="Discover and configure habits"
          >
            <div className="action-icon-circle cyan">
              <CalendarCheck size={16} />
            </div>
            <span className="action-label">Add Habit</span>
          </button>

          <button
            type="button"
            className="quick-action-btn action-add-notification"
            onClick={() => {
              audioService.triggerHaptic('medium');
              onQuickAddNotification();
            }}
            aria-label="Test alert notification"
            title="Trigger an alert test notification"
          >
            <div className="action-icon-circle amber">
              <Bell size={16} />
            </div>
            <span className="action-label">Test Alert</span>
          </button>

          <button
            type="button"
            className="quick-action-btn action-view-calendar"
            onClick={() => {
              audioService.triggerHaptic('light');
              onQuickViewCalendar();
            }}
            aria-label="View calendar"
            title="Open soft day calendar"
          >
            <div className="action-icon-circle purple">
              <Eye size={16} />
            </div>
            <span className="action-label">View Calendar</span>
          </button>
        </div>
      </div>

      {/* 5. Inspirational Quote Card */}
      <div className="widget-card quote-widget" id="widget-quote">
        <div className="quote-mark">“</div>
        <p className="quote-text">
          A little reminder today saves a lot of stress tomorrow.
        </p>
        <span className="quote-leaf">🌱</span>
      </div>
    </aside>
  );
};
