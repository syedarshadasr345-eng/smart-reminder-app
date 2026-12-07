import React, { useState, useMemo } from 'react';
import {
  Check,
  Search,
  X,
  Share2,
  CheckCircle2,
  MoreVertical,
  Home,
  Pill,
  GraduationCap,
  CalendarCheck,
  Flame,
  Clock,
  Sparkles,
  Inbox,
  Trash2,
  Edit3,
} from 'lucide-react';
import type { ReminderItem } from '../types';
import { audioService } from '../services/audioService';

interface RemindersListProps {
  reminders: ReminderItem[];
  currentTime?: Date;
  onToggleComplete: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onEditItem: (item: ReminderItem) => void;
  onClearCompleted?: () => void;
}

type ReminderGroupKey = 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'done';

const GROUP_LABELS: Record<ReminderGroupKey, string> = {
  overdue: 'Overdue',
  today: 'Today',
  tomorrow: 'Tomorrow',
  upcoming: 'Upcoming',
  done: 'Done',
};

function formatCountdown(scheduledAt: string, now: Date): { text: string; isOverdue: boolean } | null {
  const target = new Date(scheduledAt);
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - now.getTime();
  const absSec = Math.round(Math.abs(diffMs) / 1000);
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  const absHr = Math.floor(absMin / 60);
  const absDays = Math.floor(absHr / 24);

  if (diffMs < 0) {
    if (absMin < 1) return { text: 'Due now', isOverdue: true };
    if (absMin < 60) return { text: `Overdue ${absMin}m`, isOverdue: true };
    if (absHr < 24) return { text: `Overdue ${absHr}h`, isOverdue: true };
    return { text: `Overdue ${absDays}d`, isOverdue: true };
  }

  if (absSec < 60) return { text: `in ${Math.max(1, absSec)}s`, isOverdue: false };
  if (absMin < 60) return { text: `in ${absMin} min`, isOverdue: false };
  if (absHr < 24) return { text: `in ${absHr}h ${absMin % 60}m`, isOverdue: false };
  return { text: `in ${absDays}d`, isOverdue: false };
}

export const RemindersList: React.FC<RemindersListProps> = ({
  reminders,
  currentTime,
  onToggleComplete,
  onDeleteItem,
  onEditItem,
  onClearCompleted,
}) => {
  const [fallbackNow] = useState(() => new Date());
  const now = currentTime ?? fallbackNow;
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'exit' | 'enter' | 'time' | 'urgent' | 'completed'
  >('all');
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: reminders.filter((r) => r.status !== 'completed').length,
      exit: reminders.filter(
        (r) =>
          r.status !== 'completed' &&
          r.trigger_type === 'location' &&
          r.trigger_config.geofence_event === 'exit'
      ).length,
      enter: reminders.filter(
        (r) =>
          r.status !== 'completed' &&
          r.trigger_type === 'location' &&
          r.trigger_config.geofence_event === 'enter'
      ).length,
      time: reminders.filter((r) => r.status !== 'completed' && r.trigger_type === 'time')
        .length,
      urgent: reminders.filter((r) => r.status !== 'completed' && r.priority === 'urgent')
        .length,
      completed: reminders.filter((r) => r.status === 'completed').length,
    };
  }, [reminders]);

  const filteredReminders = useMemo(() => {
    return reminders.filter((item) => {
      // 1. Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesAction = item.parsed_action.toLowerCase().includes(q);
        const matchesRaw = item.raw_text.toLowerCase().includes(q);
        const matchesPlace =
          item.trigger_config.place_name?.toLowerCase().includes(q) || false;
        if (!matchesAction && !matchesRaw && !matchesPlace) return false;
      }

      // 2. Tab filter
      if (activeFilter === 'completed') return item.status === 'completed';
      if (item.status === 'completed') return false;

      if (activeFilter === 'exit') {
        return (
          item.trigger_type === 'location' &&
          item.trigger_config.geofence_event === 'exit'
        );
      }
      if (activeFilter === 'enter') {
        return (
          item.trigger_type === 'location' &&
          item.trigger_config.geofence_event === 'enter'
        );
      }
      if (activeFilter === 'time') return item.trigger_type === 'time';
      if (activeFilter === 'urgent') return item.priority === 'urgent';

      return true;
    });
  }, [reminders, searchQuery, activeFilter]);

  const nextDueId = useMemo(() => {
    const nowMs = now.getTime();
    let bestId: string | null = null;
    let bestTime = Infinity;
    for (const r of reminders) {
      if (r.status === 'completed' || !r.trigger_config?.scheduled_at) continue;
      const t = new Date(r.trigger_config.scheduled_at).getTime();
      if (!Number.isNaN(t) && t >= nowMs - 60000 && t < bestTime) {
        bestTime = t;
        bestId = r.id;
      }
    }
    return bestId;
  }, [reminders, now]);

  const groupedReminders = useMemo(() => {
    const groups: Record<ReminderGroupKey, ReminderItem[]> = {
      overdue: [],
      today: [],
      tomorrow: [],
      upcoming: [],
      done: [],
    };

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfTomorrow = startOfToday + 86400000;
    const startOfDayAfter = startOfTomorrow + 86400000;

    for (const item of filteredReminders) {
      if (item.status === 'completed') {
        groups.done.push(item);
        continue;
      }

      const schedStr = item.trigger_config?.scheduled_at;
      if (!schedStr) {
        groups.today.push(item);
        continue;
      }
      const schedMs = new Date(schedStr).getTime();
      if (Number.isNaN(schedMs)) {
        groups.today.push(item);
        continue;
      }

      if (schedMs < now.getTime() - 60000) {
        groups.overdue.push(item);
      } else if (schedMs < startOfTomorrow) {
        groups.today.push(item);
      } else if (schedMs < startOfDayAfter) {
        groups.tomorrow.push(item);
      } else {
        groups.upcoming.push(item);
      }
    }

    return groups;
  }, [filteredReminders, now]);

  const handleShareChecklist = async () => {
    audioService.triggerHaptic('light');
    const pendingItems = reminders
      .filter((r) => r.status !== 'completed')
      .map(
        (r, i) =>
          `${i + 1}. ${r.parsed_action} (${r.trigger_config.time_label || r.trigger_type})`
      )
      .join('\n');

    const textToCopy = `📋 Smart Reminder Checklist:\n${
      pendingItems || 'No pending items!'
    }`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedNotification(true);
      setTimeout(() => setCopiedNotification(false), 2500);
    } catch {
      // Clipboard blocked or unavailable
    }
  };

  // Helper to get category icon and color styles
  const getItemVisuals = (item: ReminderItem) => {
    if (item.category === 'habit' || item.trigger_config.geofence_event === 'exit') {
      return {
        icon: <Home size={16} color="#34d399" />,
        bgClass: 'icon-box-habit',
        tagText: 'Habit',
        tagClass: 'tag-habit',
        tagEmoji: '🌱',
      };
    }
    if (
      item.category === 'health' ||
      item.parsed_action.toLowerCase().includes('medicine') ||
      item.parsed_action.toLowerCase().includes('water')
    ) {
      return {
        icon: <Pill size={16} color="#60a5fa" />,
        bgClass: 'icon-box-health',
        tagText: 'Health',
        tagClass: 'tag-health',
        tagEmoji: '💙',
      };
    }
    if (
      item.category === 'study' ||
      item.parsed_action.toLowerCase().includes('dsa') ||
      item.parsed_action.toLowerCase().includes('study')
    ) {
      return {
        icon: <GraduationCap size={16} color="#c084fc" />,
        bgClass: 'icon-box-study',
        tagText: 'Study',
        tagClass: 'tag-study',
        tagEmoji: '🎓',
      };
    }
    if (item.priority === 'urgent') {
      return {
        icon: <Flame size={16} color="#f87171" />,
        bgClass: 'icon-box-urgent',
        tagText: 'Urgent',
        tagClass: 'tag-urgent',
        tagEmoji: '🔥',
      };
    }
    return {
      icon: <CalendarCheck size={16} color="#34d399" />,
      bgClass: 'icon-box-default',
      tagText: item.category || 'Task',
      tagClass: 'tag-default',
      tagEmoji: '📌',
    };
  };

  const getFormattedTimeLabel = (item: ReminderItem) => {
    if (item.trigger_config.time_label) {
      return item.trigger_config.time_label;
    }
    if (item.trigger_type === 'time' && item.trigger_config.specific_time) {
      return `Today, ${item.trigger_config.specific_time}`;
    }
    if (item.trigger_type === 'location') {
      return item.trigger_config.place_name || 'Geofence Exit';
    }
    return 'Today, 8:00 PM';
  };

  return (
    <div className="reminders-section-container">
      {/* Header with Title and Search Input */}
      <div className="reminders-header-bar">
        <div className="reminders-title-group">
          <div className="reminders-badge-icon">
            <CalendarCheck size={18} color="#34d399" />
          </div>
          <h2 className="reminders-main-title">Your Reminders</h2>
          <button
            type="button"
            className="share-checklist-btn"
            onClick={handleShareChecklist}
            title="Copy checklist to clipboard"
          >
            <Share2 size={14} />
            <span>Share</span>
          </button>
        </div>

        {/* Search Bar matching image */}
        <div className="reminders-search-box">
          <Search size={14} className="search-box-icon" />
          <input
            type="text"
            className="search-box-input"
            placeholder="Search reminders..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-box-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {copiedNotification && (
        <div className="copied-toast">
          <CheckCircle2 size={13} />
          <span>Checklist copied to clipboard!</span>
        </div>
      )}

      {/* Filter Chips Pills */}
      <div className="reminders-filter-pills">
        <button
          type="button"
          className={`filter-pill-btn ${activeFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            audioService.triggerHaptic('light');
            setActiveFilter('all');
          }}
        >
          All ({counts.all})
        </button>

        <button
          type="button"
          className={`filter-pill-btn ${activeFilter === 'exit' ? 'active' : ''}`}
          onClick={() => {
            audioService.triggerHaptic('light');
            setActiveFilter('exit');
          }}
        >
          Leaving ({counts.exit})
        </button>

        <button
          type="button"
          className={`filter-pill-btn ${activeFilter === 'enter' ? 'active' : ''}`}
          onClick={() => {
            audioService.triggerHaptic('light');
            setActiveFilter('enter');
          }}
        >
          Arriving ({counts.enter})
        </button>

        <button
          type="button"
          className={`filter-pill-btn ${activeFilter === 'time' ? 'active' : ''}`}
          onClick={() => {
            audioService.triggerHaptic('light');
            setActiveFilter('time');
          }}
        >
          Time ({counts.time})
        </button>

        <button
          type="button"
          className={`filter-pill-btn urgent-pill ${
            activeFilter === 'urgent' ? 'active' : ''
          }`}
          onClick={() => {
            audioService.triggerHaptic('light');
            setActiveFilter('urgent');
          }}
        >
          <Flame size={12} /> Urgent ({counts.urgent})
        </button>

        <button
          type="button"
          className={`filter-pill-btn ${
            activeFilter === 'completed' ? 'active' : ''
          }`}
          onClick={() => {
            audioService.triggerHaptic('light');
            setActiveFilter('completed');
          }}
        >
          Done ({counts.completed})
        </button>
      </div>

      {/* Reminders Cards List (Grouped by Overdue, Today, Tomorrow, Upcoming, Done) */}
      {filteredReminders.length === 0 ? (
        <div className="empty-state">
          <Inbox className="empty-icon" />
          <p>
            {searchQuery
              ? `No reminders matching "${searchQuery}"`
              : activeFilter === 'completed'
              ? 'No completed reminders yet.'
              : 'No reminders found in this category.'}
          </p>
        </div>
      ) : (
        <div className="reminders-grouped-list">
          {(['overdue', 'today', 'tomorrow', 'upcoming', 'done'] as ReminderGroupKey[]).map(
            (groupKey) => {
              const items = groupedReminders[groupKey];
              if (items.length === 0) return null;

              return (
                <div key={groupKey} className={`reminder-group-block group-${groupKey}`}>
                  <div className="reminder-group-header">
                    <span className="reminder-group-title">{GROUP_LABELS[groupKey]}</span>
                    <span className="reminder-group-count">{items.length}</span>
                  </div>

                  <div className="reminders-card-list">
                    {items.map((item) => {
                      const isCompleted = item.status === 'completed';
                      const visuals = getItemVisuals(item);
                      const timeLabel = getFormattedTimeLabel(item);
                      const isNextDue = item.id === nextDueId && !isCompleted;
                      const countdown =
                        !isCompleted && item.trigger_config?.scheduled_at
                          ? formatCountdown(item.trigger_config.scheduled_at, now)
                          : null;

                      return (
                        <div
                          key={item.id}
                          className={`theme-reminder-card ${visuals.tagClass} ${
                            isCompleted ? 'completed' : ''
                          } ${isNextDue ? 'next-due-highlight' : ''} ${
                            countdown?.isOverdue ? 'is-overdue' : ''
                          }`}
                        >
                          {/* Circle Checkbox */}
                          <button
                            type="button"
                            className={`theme-checkbox-circle ${
                              isCompleted ? 'checked' : ''
                            }`}
                            onClick={() => {
                              audioService.triggerHaptic('light');
                              onToggleComplete(item.id);
                            }}
                            title={isCompleted ? 'Mark pending' : 'Mark completed'}
                            aria-label={
                              isCompleted
                                ? `Mark ${item.parsed_action} pending`
                                : `Mark ${item.parsed_action} completed`
                            }
                          >
                            {isCompleted && <Check size={13} strokeWidth={3} />}
                          </button>

                          {/* Category Icon in Rounded Square Box */}
                          <div className={`theme-category-icon-box ${visuals.bgClass}`}>
                            {visuals.icon}
                          </div>

                          {/* Text and Tag Column */}
                          <div
                            className="theme-card-body"
                            onClick={() => onEditItem(item)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onEditItem(item);
                              }
                            }}
                          >
                            <div className="theme-card-title">{item.parsed_action}</div>
                            <div className="theme-card-tag-row">
                              <span className={`theme-category-tag ${visuals.tagClass}`}>
                                <span className="tag-emoji">{visuals.tagEmoji}</span>
                                <span>{visuals.tagText}</span>
                              </span>
                              {isNextDue && (
                                <span className="next-due-badge">Next Up</span>
                              )}
                              {countdown && (
                                <span
                                  className={`countdown-badge ${
                                    countdown.isOverdue ? 'overdue' : ''
                                  }`}
                                >
                                  {countdown.text}
                                </span>
                              )}
                              {item.source === 'ai_suggested' && (
                                <span className="theme-ai-pill">
                                  <Sparkles size={9} /> AI
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Right Side: Time & Three-dots Action Menu */}
                          <div className="theme-card-right">
                            <div className="theme-card-time">
                              <Clock size={11} className="time-clock-icon" />
                              <span>{timeLabel}</span>
                            </div>

                            <div className="theme-menu-wrapper">
                              <button
                                type="button"
                                className="theme-more-btn"
                                onClick={() =>
                                  setActiveMenuId(activeMenuId === item.id ? null : item.id)
                                }
                                title="Options"
                                aria-label={`Options for ${item.parsed_action}`}
                              >
                                <MoreVertical size={16} />
                              </button>

                              {activeMenuId === item.id && (
                                <div className="theme-card-popup-menu">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuId(null);
                                      onEditItem(item);
                                    }}
                                  >
                                    <Edit3 size={13} /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="danger"
                                    onClick={() => {
                                      setActiveMenuId(null);
                                      onDeleteItem(item.id);
                                    }}
                                  >
                                    <Trash2 size={13} /> Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}

      {/* Clear Completed Footer Button */}
      {activeFilter === 'completed' && counts.completed > 0 && onClearCompleted && (
        <div style={{ marginTop: '16px', textAlign: 'center' }}>
          <button
            type="button"
            className="clear-completed-btn"
            onClick={() => {
              audioService.triggerHaptic('medium');
              onClearCompleted();
            }}
          >
            <Trash2 size={13} />
            <span>Clear all completed reminders</span>
          </button>
        </div>
      )}
    </div>
  );
};
