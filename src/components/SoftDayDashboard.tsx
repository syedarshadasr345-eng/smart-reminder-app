import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Check,
  MoreHorizontal,
  Bell,
  Moon,
  ChevronLeft,
  ChevronRight,
  Sprout,
  Volume2,
  VolumeX,
  Trash2,
  Edit2,
  Sparkles,
  Calendar as CalendarIcon,
  Flame,
  CheckCircle2,
  Sliders,
  CloudRain,
  Wind,
  Trees,
  Coffee,
} from 'lucide-react';
import type { ReminderItem, AppSettings, PriorityLevel, ReminderCategory, TriggerType } from '../types';
import { audioService } from '../services/audioService';

interface SoftDayDashboardProps {
  reminders: ReminderItem[];
  settings: AppSettings;
  onToggleComplete: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onEditItem: (item: ReminderItem) => void;
  onAddReminder: (data: {
    raw_text: string;
    parsed_action: string;
    category: ReminderCategory;
    trigger_type: TriggerType;
    trigger_config: Record<string, any>;
    priority: PriorityLevel;
  }) => Promise<void>;
  onUpdateSettings: (settings: AppSettings) => void;
  onNavigateToTasks: () => void;
}

export const SoftDayDashboard: React.FC<SoftDayDashboardProps> = ({
  reminders,
  settings,
  onToggleComplete,
  onDeleteItem,
  onEditItem,
  onAddReminder,
  onUpdateSettings,
  onNavigateToTasks,
}) => {
  // ----------------------------------------------------
  // 1. Calendar State & Real Date Association
  // ----------------------------------------------------
  const today = useMemo(() => new Date(), []);
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [selectedDay, setSelectedDay] = useState<number>(today.getDate());
  const [isDateFilterActive, setIsDateFilterActive] = useState<boolean>(false);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const currentYear = currentCalendarDate.getFullYear();
  const currentMonthIndex = currentCalendarDate.getMonth();
  const currentMonthName = monthNames[currentMonthIndex];

  // Days in month calculation (Mon - Sun alignment)
  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonthIndex, 1);
    const lastDay = new Date(currentYear, currentMonthIndex + 1, 0);
    const totalDays = lastDay.getDate();

    let startingDayOfWeek = firstDay.getDay() - 1;
    if (startingDayOfWeek === -1) startingDayOfWeek = 6;

    const days: (number | null)[] = [];
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      days.push(d);
    }
    return days;
  }, [currentYear, currentMonthIndex]);

  // Map reminders to days in the current month for visual indicator dots
  const dayHasTasksMap = useMemo(() => {
    const map: Record<number, { pending: number; completed: number }> = {};
    reminders.forEach((r) => {
      // Check scheduled_at or created_at
      const dateStr = r.trigger_config.scheduled_at || r.created_at;
      if (dateStr) {
        const d = new Date(dateStr);
        if (d.getFullYear() === currentYear && d.getMonth() === currentMonthIndex) {
          const dayNum = d.getDate();
          if (!map[dayNum]) map[dayNum] = { pending: 0, completed: 0 };
          if (r.status === 'completed') map[dayNum].completed++;
          else map[dayNum].pending++;
        }
      }
    });
    // Add default mindful habits to today's date
    if (today.getFullYear() === currentYear && today.getMonth() === currentMonthIndex) {
      const todayNum = today.getDate();
      if (!map[todayNum]) map[todayNum] = { pending: 0, completed: 0 };
      map[todayNum].pending += 3;
    }
    return map;
  }, [reminders, currentYear, currentMonthIndex, today]);

  const handlePrevMonth = () => {
    audioService.triggerHaptic('light');
    setCurrentCalendarDate(new Date(currentYear, currentMonthIndex - 1, 1));
  };

  const handleNextMonth = () => {
    audioService.triggerHaptic('light');
    setCurrentCalendarDate(new Date(currentYear, currentMonthIndex + 1, 1));
  };

  const handleJumpToToday = () => {
    audioService.triggerHaptic('light');
    setCurrentCalendarDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
    setSelectedDay(today.getDate());
    setIsDateFilterActive(false);
  };

  const handleSelectDay = (day: number) => {
    audioService.triggerHaptic('light');
    if (selectedDay === day && isDateFilterActive) {
      setIsDateFilterActive(false);
    } else {
      setSelectedDay(day);
      setIsDateFilterActive(true);
    }
  };

  // ----------------------------------------------------
  // 2. Focus Timer State & Logic (25:00 countdown)
  // ----------------------------------------------------
  const [timerDuration, setTimerDuration] = useState<number>(25 * 60);
  const [timeLeft, setTimeLeft] = useState<number>(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [timerMode, setTimerMode] = useState<'focus' | 'short_break' | 'long_break'>('focus');
  const [completedSessionsToday, setCompletedSessionsToday] = useState<number>(2);
  const [showCelebration, setShowCelebration] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isTimerRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current!);
            setIsTimerRunning(false);
            audioService.playFocusChime();
            audioService.triggerHaptic('success');
            setCompletedSessionsToday((c) => c + 1);
            setShowCelebration('Focus session completed! Great mindful work! 🌱');
            setTimeout(() => setShowCelebration(null), 5000);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning]);

  const toggleTimer = () => {
    audioService.unlockAudio();
    audioService.triggerHaptic('medium');
    if (timeLeft === 0) {
      setTimeLeft(timerDuration);
    }
    setIsTimerRunning(!isTimerRunning);
  };

  const resetTimer = () => {
    audioService.triggerHaptic('light');
    setIsTimerRunning(false);
    setTimeLeft(timerDuration);
  };

  const adjustTimer = (deltaSeconds: number) => {
    audioService.triggerHaptic('light');
    setTimeLeft((prev) => {
      const next = Math.max(60, prev + deltaSeconds);
      if (!isTimerRunning) {
        setTimerDuration(next);
      }
      return next;
    });
  };

  const switchTimerMode = (mode: 'focus' | 'short_break' | 'long_break') => {
    audioService.triggerHaptic('light');
    setIsTimerRunning(false);
    setTimerMode(mode);
    const secs = mode === 'focus' ? 25 * 60 : mode === 'short_break' ? 5 * 60 : 15 * 60;
    setTimerDuration(secs);
    setTimeLeft(secs);
  };

  // Format timer into MM:SS
  const formattedMinutes = Math.floor(timeLeft / 60).toString().padStart(2, '0');
  const formattedSeconds = (timeLeft % 60).toString().padStart(2, '0');

  // Circular progress stroke calculation
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const progressRatio = timerDuration > 0 ? (timerDuration - timeLeft) / timerDuration : 0;
  const strokeDashoffset = circumference * (1 - progressRatio);

  // ----------------------------------------------------
  // 3. Today Tasks & Mindful Habits
  // ----------------------------------------------------
  const [mindfulHabits, setMindfulHabits] = useState([
    { id: 'hab-1', text: 'Plan my day mindfully', completed: true },
    { id: 'hab-2', text: 'Complete 1 focus session', completed: true },
    { id: 'hab-3', text: 'Read 10 pages & take notes', completed: false },
    { id: 'hab-4', text: 'Movement & hydration break', completed: false },
    { id: 'hab-5', text: 'Be present & clear desk', completed: false },
  ]);

  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [activeItemMenuId, setActiveItemMenuId] = useState<string | null>(null);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddText, setQuickAddText] = useState('');
  const [quickAddType, setQuickAddType] = useState<'task' | 'habit'>('task');
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);

  // Toggle built-in mindful habit
  const toggleMindfulHabit = (id: string) => {
    audioService.playCompleteChime();
    audioService.triggerHaptic('light');
    setMindfulHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...h, completed: !h.completed } : h))
    );
  };

  // Handle Quick Add task or habit
  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickAddText.trim();
    if (!trimmed) {
      setQuickAddError('Please enter a task or habit before adding.');
      return;
    }
    setQuickAddError(null);

    try {
      audioService.playCompleteChime();
      audioService.triggerHaptic('success');

      if (quickAddType === 'habit') {
        setMindfulHabits((prev) => [
          ...prev,
          { id: `hab-${Date.now()}`, text: trimmed, completed: false },
        ]);
      } else {
        const now = new Date();
        const isTodaySelected =
          currentYear === now.getFullYear() &&
          currentMonthIndex === now.getMonth() &&
          selectedDay === now.getDate();

        const scheduledDate = isTodaySelected
          ? new Date(now.getTime() + 60 * 60 * 1000)
          : new Date(currentYear, currentMonthIndex, selectedDay, 9, 0, 0, 0);

        if (scheduledDate.getTime() < now.getTime()) {
          setQuickAddError('Cannot schedule a task for a past date. Select today or a future date.');
          return;
        }

        await onAddReminder({
          raw_text: trimmed,
          parsed_action: trimmed,
          category: 'task',
          trigger_type: 'time',
          trigger_config: {
            time_label: isDateFilterActive
              ? `${currentMonthName} ${selectedDay}`
              : 'Today',
            scheduled_at: scheduledDate.toISOString(),
          },
          priority: 'normal',
        });
      }

      setQuickAddText('');
      setIsQuickAddOpen(false);
    } catch {
      setQuickAddError('Could not save task. Please try again.');
    }
  };

  // ----------------------------------------------------
  // 4. Daily Progress Calculations
  // ----------------------------------------------------
  const totalTasks = useMemo(() => {
    return mindfulHabits.length + reminders.length;
  }, [mindfulHabits.length, reminders.length]);

  const completedTasks = useMemo(() => {
    const habitCompleted = mindfulHabits.filter((h) => h.completed).length;
    const reminderCompleted = reminders.filter((r) => r.status === 'completed').length;
    return habitCompleted + reminderCompleted;
  }, [mindfulHabits, reminders]);

  const progressRatioDisplay = `${completedTasks} / ${Math.max(totalTasks, 5)}`;
  const progressPercent = Math.min(100, Math.round((completedTasks / Math.max(totalTasks, 5)) * 100));

  // ----------------------------------------------------
  // 5. Ambience & Soundscape Selector
  // ----------------------------------------------------
  const [isAmbienceOn, setIsAmbienceOn] = useState(false);
  const [soundscape, setSoundscape] = useState<'rain' | 'brown' | 'forest' | 'cafe'>('rain');
  const ambienceVolume = 0.06;
  const [showSoundscapePicker, setShowSoundscapePicker] = useState(false);
  const isNotificationsOn = settings.sound_enabled;
  const isDeepFocusOn = settings.quiet_hours_enabled;

  const toggleAmbience = () => {
    audioService.unlockAudio();
    audioService.triggerHaptic('medium');
    if (!isAmbienceOn) {
      audioService.startAmbience(soundscape, ambienceVolume);
      setIsAmbienceOn(true);
    } else {
      audioService.stopAmbience();
      setIsAmbienceOn(false);
    }
  };

  const handleSelectSoundscape = (type: 'rain' | 'brown' | 'forest' | 'cafe') => {
    setSoundscape(type);
    audioService.triggerHaptic('light');
    if (isAmbienceOn) {
      audioService.startAmbience(type, ambienceVolume);
    }
  };

  const toggleNotifications = () => {
    audioService.triggerHaptic('light');
    onUpdateSettings({ ...settings, sound_enabled: !isNotificationsOn });
  };

  const toggleDeepFocus = () => {
    audioService.triggerHaptic('medium');
    onUpdateSettings({ ...settings, quiet_hours_enabled: !isDeepFocusOn });
  };

  // Filter items for the task list
  const filteredMindfulHabits = useMemo(() => {
    if (taskFilter === 'active') return mindfulHabits.filter((h) => !h.completed);
    if (taskFilter === 'completed') return mindfulHabits.filter((h) => h.completed);
    return mindfulHabits;
  }, [mindfulHabits, taskFilter]);

  const filteredReminders = useMemo(() => {
    let list = reminders;
    if (isDateFilterActive) {
      list = reminders.filter((r) => {
        const dStr = r.trigger_config.scheduled_at || r.created_at;
        if (!dStr) return true;
        const d = new Date(dStr);
        return d.getDate() === selectedDay && d.getMonth() === currentMonthIndex;
      });
    }
    if (taskFilter === 'active') return list.filter((r) => r.status !== 'completed');
    if (taskFilter === 'completed') return list.filter((r) => r.status === 'completed');
    return list;
  }, [reminders, isDateFilterActive, selectedDay, currentMonthIndex, taskFilter]);

  return (
    <div className="soft-day-dashboard-container">
      {/* Decorative Botanical Foliage Accents */}
      <div className="soft-leaf-accent-left" aria-hidden="true" />
      <div className="soft-vase-accent-right" aria-hidden="true" />

      {/* Brand Aesthetic Title Header */}
      <header className="soft-day-header-section">
        <h1 className="soft-day-main-title">
          <span>SOFT</span> <span className="soft-slash">/</span> <span className="soft-day-accent">DAY</span>
        </h1>
        <p className="soft-day-tagline">A LITTLE ROOM TO FOCUS</p>
      </header>

      {/* Celebration Notification Toast */}
      {showCelebration && (
        <div className="dashboard-celebration-toast animate-slide-down">
          <Sparkles size={16} color="#E27D60" />
          <span>{showCelebration}</span>
        </div>
      )}

      {/* 2-Column Responsive Aesthetic Grid */}
      <div className="soft-day-grid">
        {/* ================================================= */}
        {/* TOP LEFT: Interactive Calendar Card */}
        {/* ================================================= */}
        <section className="soft-card calendar-card" id="soft-card-calendar">
          <div className="calendar-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 className="calendar-month-year">
                {currentMonthName} {currentYear}
              </h2>
              <button
                type="button"
                className="calendar-today-btn"
                onClick={handleJumpToToday}
                title="Jump to today's date"
              >
                Today
              </button>
            </div>
            <div className="calendar-nav-buttons">
              <button
                type="button"
                className="calendar-nav-arrow"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                title="Previous Month"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="calendar-nav-arrow"
                onClick={handleNextMonth}
                aria-label="Next month"
                title="Next Month"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Days of week labels */}
          <div className="calendar-weekdays-row">
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
            <span>Sun</span>
          </div>

          {/* Days grid with interactive indicators */}
          <div className="calendar-dates-grid">
            {calendarDays.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="calendar-empty-cell" />;
              }
              const isSelected = day === selectedDay;
              const isTodayCell =
                day === today.getDate() &&
                currentMonthIndex === today.getMonth() &&
                currentYear === today.getFullYear();
              const taskInfo = dayHasTasksMap[day];
              const hasTasks = taskInfo && (taskInfo.pending > 0 || taskInfo.completed > 0);

              return (
                <button
                  type="button"
                  key={`day-${day}`}
                  className={`calendar-date-cell ${isSelected ? 'selected' : ''} ${isTodayCell ? 'is-today' : ''}`}
                  onClick={() => handleSelectDay(day)}
                  aria-label={`Select ${currentMonthName} ${day}`}
                >
                  <span className="calendar-date-number">{day}</span>
                  {hasTasks && (
                    <span
                      className={`calendar-task-dot ${taskInfo?.pending > 0 ? 'pending' : 'completed'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Date Summary & Filter Indicator */}
          {isDateFilterActive && (
            <div className="calendar-active-filter-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarIcon size={13} color="var(--accent-terracotta)" />
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {currentMonthName} {selectedDay}
                </span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  ({filteredReminders.length} item{filteredReminders.length !== 1 ? 's' : ''})
                </span>
              </div>
              <button
                type="button"
                className="calendar-clear-filter-btn"
                onClick={() => setIsDateFilterActive(false)}
              >
                Show All
              </button>
            </div>
          )}
        </section>

        {/* ================================================= */}
        {/* TOP RIGHT: Focus Timer Card */}
        {/* ================================================= */}
        <section className="soft-card focus-timer-card" id="soft-card-timer">
          {/* Sprout Icon with pulse and mode indicator */}
          <div
            className={`timer-sprout-icon-wrap ${isTimerRunning ? 'anim-pulse' : ''}`}
            onClick={() => switchTimerMode(timerMode === 'focus' ? 'short_break' : 'focus')}
            title="Click to toggle Focus / Break mode"
          >
            <Sprout size={28} className="timer-sprout-leaf" />
          </div>

          {/* Mode Switcher Pills */}
          <div className="timer-mode-pills-row">
            <button
              type="button"
              className={`timer-mode-pill ${timerMode === 'focus' ? 'active' : ''}`}
              onClick={() => switchTimerMode('focus')}
            >
              Focus 25m
            </button>
            <button
              type="button"
              className={`timer-mode-pill ${timerMode === 'short_break' ? 'active' : ''}`}
              onClick={() => switchTimerMode('short_break')}
            >
              Break 5m
            </button>
            <button
              type="button"
              className={`timer-mode-pill ${timerMode === 'long_break' ? 'active' : ''}`}
              onClick={() => switchTimerMode('long_break')}
            >
              Rest 15m
            </button>
          </div>

          {/* Circular Countdown Progress SVG */}
          <div className="timer-circular-container">
            <svg className="timer-progress-svg" viewBox="0 0 160 160">
              <defs>
                <linearGradient id="timerGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#E27D60" />
                  <stop offset="100%" stopColor="#BD664E" />
                </linearGradient>
              </defs>
              <circle
                className="timer-track"
                cx="80"
                cy="80"
                r={radius}
                strokeWidth="7"
              />
              <circle
                className="timer-arc"
                cx="80"
                cy="80"
                r={radius}
                strokeWidth="7"
                stroke="url(#timerGradient)"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
              />
            </svg>

            {/* Inner numerals and mode label */}
            <div className="timer-center-display">
              <div className="timer-digits">
                {formattedMinutes}:{formattedSeconds}
              </div>
              <div className="timer-mode-label">
                {timerMode === 'focus' ? 'FOCUS' : timerMode === 'short_break' ? 'SHORT BREAK' : 'REST'}
              </div>
            </div>
          </div>

          {/* Quick Time Adjustment Controls (+/- minutes) */}
          <div className="timer-adjust-row">
            <button
              type="button"
              className="timer-adjust-btn"
              onClick={() => adjustTimer(-5 * 60)}
              title="Minus 5 minutes"
            >
              -5m
            </button>
            <button
              type="button"
              className="timer-adjust-btn"
              onClick={() => adjustTimer(-60)}
              title="Minus 1 minute"
            >
              -1m
            </button>
            <button
              type="button"
              className="timer-adjust-btn"
              onClick={() => adjustTimer(60)}
              title="Add 1 minute"
            >
              +1m
            </button>
            <button
              type="button"
              className="timer-adjust-btn"
              onClick={() => adjustTimer(5 * 60)}
              title="Add 5 minutes"
            >
              +5m
            </button>
          </div>

          {/* Main Play / Pause Capsule & Reset Button */}
          <div className="timer-controls-row">
            <button
              type="button"
              className={`timer-start-capsule-btn ${isTimerRunning ? 'running' : ''}`}
              onClick={toggleTimer}
            >
              {isTimerRunning ? (
                <>
                  <Pause size={15} fill="currentColor" />
                  <span>PAUSE</span>
                </>
              ) : (
                <>
                  <Play size={15} fill="currentColor" />
                  <span>START</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="timer-reset-icon-btn"
              onClick={resetTimer}
              title="Reset Timer"
              aria-label="Reset Timer"
            >
              <RotateCcw size={14} />
            </button>
          </div>

          {completedSessionsToday > 0 && (
            <div className="timer-sessions-badge">
              <Flame size={12} color="var(--accent-terracotta)" />
              <span>{completedSessionsToday} focus session{completedSessionsToday > 1 ? 's' : ''} completed today</span>
            </div>
          )}
        </section>

        {/* ================================================= */}
        {/* BOTTOM LEFT: Today Tasks & Reminders Card */}
        {/* ================================================= */}
        <section className="soft-card today-tasks-card" id="soft-card-today">
          <div className="today-card-header">
            <div>
              <h2 className="today-title">Today</h2>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {isDateFilterActive ? `${currentMonthName} ${selectedDay}` : 'Focus & Reminders'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div className="task-filter-pills">
                <button
                  type="button"
                  className={`task-filter-pill ${taskFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setTaskFilter('all')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`task-filter-pill ${taskFilter === 'active' ? 'active' : ''}`}
                  onClick={() => setTaskFilter('active')}
                >
                  Active
                </button>
                <button
                  type="button"
                  className={`task-filter-pill ${taskFilter === 'completed' ? 'active' : ''}`}
                  onClick={() => setTaskFilter('completed')}
                >
                  Done
                </button>
              </div>

              <button
                type="button"
                className="today-add-circle-btn"
                onClick={() => {
                  audioService.triggerHaptic('light');
                  setIsQuickAddOpen(!isQuickAddOpen);
                  setTimeout(() => quickInputRef.current?.focus(), 60);
                }}
                title="Add task or habit"
                aria-label="Add task"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          {/* Quick inline task capture form */}
          {isQuickAddOpen && (
            <form onSubmit={handleQuickAddSubmit} className="today-inline-add-form animate-fade-in">
              <div className="inline-add-type-selector">
                <button
                  type="button"
                  className={`type-choice-btn ${quickAddType === 'task' ? 'active' : ''}`}
                  onClick={() => setQuickAddType('task')}
                >
                  Task / Reminder
                </button>
                <button
                  type="button"
                  className={`type-choice-btn ${quickAddType === 'habit' ? 'active' : ''}`}
                  onClick={() => setQuickAddType('habit')}
                >
                  Mindful Habit
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  ref={quickInputRef}
                  type="text"
                  className="today-inline-input"
                  placeholder={
                    quickAddType === 'habit'
                      ? 'e.g. 5 min deep breathing...'
                      : `e.g. Call dentist ${isDateFilterActive ? `on ${currentMonthName} ${selectedDay}` : 'tomorrow'}...`
                  }
                  value={quickAddText}
                  onChange={(e) => {
                    setQuickAddText(e.target.value);
                    if (quickAddError) setQuickAddError(null);
                  }}
                />
                <button type="submit" className="today-inline-submit-btn">
                  Add
                </button>
              </div>
              {quickAddError && (
                <div className="inline-form-error" role="alert">
                  {quickAddError}
                </div>
              )}
            </form>
          )}

          {/* Task List */}
          <div className="today-task-list">
            {/* Mindful Habits */}
            {filteredMindfulHabits.map((habit) => (
              <div key={habit.id} className={`today-task-row ${habit.completed ? 'completed' : ''}`}>
                <button
                  type="button"
                  className={`soft-circle-checkbox ${habit.completed ? 'checked' : ''}`}
                  onClick={() => toggleMindfulHabit(habit.id)}
                  aria-label={`Mark ${habit.text}`}
                >
                  {habit.completed && <Check size={12} strokeWidth={3} />}
                </button>

                <span className="today-task-text" onClick={() => toggleMindfulHabit(habit.id)}>
                  {habit.text}
                </span>

                <button
                  type="button"
                  className="today-task-options-btn"
                  onClick={() => {
                    audioService.triggerHaptic('light');
                    setActiveItemMenuId(activeItemMenuId === habit.id ? null : habit.id);
                  }}
                  aria-label="Options"
                >
                  <MoreHorizontal size={14} />
                </button>

                {activeItemMenuId === habit.id && (
                  <div className="today-item-popover">
                    <button
                      type="button"
                      className="popover-action delete"
                      onClick={() => {
                        setMindfulHabits((prev) => prev.filter((h) => h.id !== habit.id));
                        setActiveItemMenuId(null);
                      }}
                    >
                      <Trash2 size={12} />
                      <span>Remove</span>
                    </button>
                  </div>
                )}
              </div>
            ))}

            {/* User Reminders */}
            {filteredReminders.slice(0, 6).map((reminder) => {
              const isDone = reminder.status === 'completed';
              return (
                <div key={reminder.id} className={`today-task-row ${isDone ? 'completed' : ''}`}>
                  <button
                    type="button"
                    className={`soft-circle-checkbox ${isDone ? 'checked' : ''}`}
                    onClick={() => {
                      audioService.playCompleteChime();
                      audioService.triggerHaptic('light');
                      onToggleComplete(reminder.id);
                    }}
                    aria-label={`Mark ${reminder.parsed_action}`}
                  >
                    {isDone && <Check size={12} strokeWidth={3} />}
                  </button>

                  <div className="today-task-content" onClick={() => onToggleComplete(reminder.id)}>
                    <span className="today-task-text">{reminder.parsed_action}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                      {reminder.trigger_config.place_name && (
                        <span className="today-task-tag">
                          📍 {reminder.trigger_config.place_name}
                        </span>
                      )}
                      {reminder.trigger_config.time_label && (
                        <span className="today-task-tag">
                          ⏰ {reminder.trigger_config.time_label}
                        </span>
                      )}
                      {reminder.priority === 'urgent' && (
                        <span className="today-task-tag urgent">Urgent</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="today-task-options-btn"
                    onClick={() => {
                      audioService.triggerHaptic('light');
                      setActiveItemMenuId(activeItemMenuId === reminder.id ? null : reminder.id);
                    }}
                    aria-label="Options"
                  >
                    <MoreHorizontal size={14} />
                  </button>

                  {activeItemMenuId === reminder.id && (
                    <div className="today-item-popover">
                      <button
                        type="button"
                        className="popover-action"
                        onClick={() => {
                          setActiveItemMenuId(null);
                          onEditItem(reminder);
                        }}
                      >
                        <Edit2 size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="popover-action delete"
                        onClick={() => {
                          setActiveItemMenuId(null);
                          onDeleteItem(reminder.id);
                        }}
                      >
                        <Trash2 size={12} />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredMindfulHabits.length === 0 && filteredReminders.length === 0 && (
              <div className="today-empty-state">
                <CheckCircle2 size={32} color="var(--accent-sage)" />
                <p>No tasks found for this view</p>
                <button
                  type="button"
                  className="today-empty-add-btn"
                  onClick={() => setIsQuickAddOpen(true)}
                >
                  + Add task
                </button>
              </div>
            )}
          </div>

          {/* Quick link to see all tasks */}
          <div className="today-view-all-footer">
            <button type="button" className="today-view-all-btn" onClick={onNavigateToTasks}>
              <span>View all reminders & tasks ({reminders.length})</span>
              <Sparkles size={13} />
            </button>
          </div>
        </section>

        {/* ================================================= */}
        {/* RIGHT COLUMN LOWER: Daily Progress & Ambience */}
        {/* ================================================= */}
        <div className="soft-right-column-stack">
          {/* 1. Daily Progress Card */}
          <section className="soft-card daily-progress-card" id="soft-card-progress">
            <div className="daily-progress-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="daily-progress-title">Daily Progress</span>
                {progressPercent === 100 && (
                  <span className="daily-progress-complete-badge">100% Complete!</span>
                )}
              </div>
              <span className="daily-progress-count">{progressRatioDisplay}</span>
            </div>
            <div className="daily-progress-track">
              <div
                className="daily-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="daily-progress-sub-row">
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {progressPercent >= 100 ? '🎉 All tasks done! Wonderful mindful focus.' : `${Math.round(progressPercent)}% of daily focus targets achieved`}
              </span>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent-terracotta)' }}>
                🌿 Day Streak: 3
              </span>
            </div>
          </section>

          {/* 2. Ambience & Focus Controls Card */}
          <section className="soft-card ambience-controls-card" id="soft-card-ambience">
            {/* Ambience Row */}
            <div className="ambience-toggle-row">
              <div className="ambience-label-group">
                {isAmbienceOn ? (
                  <Volume2 size={16} className="ambience-icon active anim-pulse" />
                ) : (
                  <VolumeX size={16} className="ambience-icon" />
                )}
                <div>
                  <div className="ambience-label-text">
                    Ambience {isAmbienceOn && `(${soundscape})`}
                  </div>
                  {isAmbienceOn && (
                    <div className="ambience-waves-anim">
                      <span className="wave-bar bar-1" />
                      <span className="wave-bar bar-2" />
                      <span className="wave-bar bar-3" />
                      <span className="wave-bar bar-4" />
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="soundscape-picker-trigger-btn"
                  onClick={() => setShowSoundscapePicker(!showSoundscapePicker)}
                  title="Choose Soundscape"
                >
                  <Sliders size={13} />
                </button>

                <button
                  type="button"
                  className={`soft-toggle-switch ${isAmbienceOn ? 'active' : ''}`}
                  onClick={toggleAmbience}
                  aria-label="Toggle Ambience audio"
                >
                  <div className="soft-toggle-thumb" />
                </button>
              </div>
            </div>

            {/* Soundscape Selector (when expanded) */}
            {showSoundscapePicker && (
              <div className="soundscape-picker-drawer animate-fade-in">
                <div className="soundscape-choice-grid">
                  <button
                    type="button"
                    className={`soundscape-btn ${soundscape === 'rain' ? 'active' : ''}`}
                    onClick={() => handleSelectSoundscape('rain')}
                  >
                    <CloudRain size={13} />
                    <span>Rainfall</span>
                  </button>
                  <button
                    type="button"
                    className={`soundscape-btn ${soundscape === 'brown' ? 'active' : ''}`}
                    onClick={() => handleSelectSoundscape('brown')}
                  >
                    <Wind size={13} />
                    <span>Brown Noise</span>
                  </button>
                  <button
                    type="button"
                    className={`soundscape-btn ${soundscape === 'forest' ? 'active' : ''}`}
                    onClick={() => handleSelectSoundscape('forest')}
                  >
                    <Trees size={13} />
                    <span>Forest Wind</span>
                  </button>
                  <button
                    type="button"
                    className={`soundscape-btn ${soundscape === 'cafe' ? 'active' : ''}`}
                    onClick={() => handleSelectSoundscape('cafe')}
                  >
                    <Coffee size={13} />
                    <span>Cafe Lo-Fi</span>
                  </button>
                </div>
              </div>
            )}

            {/* Notifications Row */}
            <div className="ambience-toggle-row">
              <div className="ambience-label-group">
                <Bell size={16} className="ambience-icon" />
                <span className="ambience-label-text">Notifications & Chimes</span>
              </div>
              <button
                type="button"
                className={`soft-toggle-switch ${isNotificationsOn ? 'active' : ''}`}
                onClick={toggleNotifications}
                aria-label="Toggle Notifications"
              >
                <div className="soft-toggle-thumb" />
              </button>
            </div>

            {/* Deep Focus Row */}
            <div className="ambience-toggle-row">
              <div className="ambience-label-group">
                <Moon size={16} className="ambience-icon" />
                <span className="ambience-label-text">Deep Focus Quiet Mode</span>
              </div>
              <button
                type="button"
                className={`soft-toggle-switch ${isDeepFocusOn ? 'active' : ''}`}
                onClick={toggleDeepFocus}
                aria-label="Toggle Deep Focus"
              >
                <div className="soft-toggle-thumb" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
