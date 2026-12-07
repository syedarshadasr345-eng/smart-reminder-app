import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type {
  ReminderItem,
  Place,
  UserSummaryPattern,
  AppSettings,
  SimulatedContext,
  PriorityLevel,
  ReminderCategory,
  TriggerType,
  AppTab,
  UserProfile,
} from './types';
import { storageService } from './services/storageService';
import { apiService } from './services/apiService';
import { triggerEngine, formatScheduledLabel } from './services/triggerEngine';
import type { TriggerAlertEvent } from './services/triggerEngine';
import { habitEngine } from './services/habitEngine';
import { audioService } from './services/audioService';

import { Header } from './components/Header';
import { BackendStatusBar } from './components/BackendStatusBar';
import { LoginPage } from './components/LoginPage';
import { UserAccountModal } from './components/UserAccountModal';
import { ContextSimulator } from './components/ContextSimulator';
import { CaptureBar } from './components/CaptureBar';
import { ProactiveCard } from './components/ProactiveCard';
import { MorningBriefCard } from './components/MorningBriefCard';
import { RemindersList } from './components/RemindersList';
import { HabitProfileModal } from './components/HabitProfileModal';
import { SettingsModal } from './components/SettingsModal';
import { NotificationToast } from './components/NotificationToast';
import { BottomNav } from './components/BottomNav';
import { ContextRadarView } from './components/ContextRadarView';
import { EditReminderModal } from './components/EditReminderModal';
import { SoftDayDashboard } from './components/SoftDayDashboard';
import { DashboardSideWidgets } from './components/DashboardSideWidgets';

export function App() {
  // Authentication & Current User State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => apiService.getStoredUser());
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  // Theme state ('light' | 'dark')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('soft_day_theme') as 'light' | 'dark';
      if (saved) return saved;
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
      try {
        localStorage.setItem('soft_day_theme', theme);
      } catch {
        // Ignore storage error
      }
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  // Live real-world time ticker for header & widgets
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Core App Data States (Scoped by user)
  const [reminders, setReminders] = useState<ReminderItem[]>(() => storageService.getReminders(currentUser?.id));
  const [places, setPlaces] = useState<Place[]>(() => storageService.getPlaces(currentUser?.id));
  const [patterns, setPatterns] = useState<UserSummaryPattern[]>(() => storageService.getPatterns(currentUser?.id));
  const [settings, setSettings] = useState<AppSettings>(() => storageService.getSettings(currentUser?.id));
  const [context, setContext] = useState<SimulatedContext>(() => storageService.getContext());

  // UI Navigation & View States
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [viewMode, setViewMode] = useState<'frame' | 'mobile' | 'expanded'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('soft_day_view_mode') as 'frame' | 'mobile' | 'expanded';
      if (saved) return saved;
      return window.innerWidth >= 1024 ? 'expanded' : 'frame';
    }
    return 'frame';
  });
  const [activeAlert, setActiveAlert] = useState<TriggerAlertEvent | null>(null);
  const [isHabitsOpen, setIsHabitsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<ReminderItem | null>(null);
  const [showMorningBrief, setShowMorningBrief] = useState(true);
  const [clipboardFeedback, setClipboardFeedback] = useState<string | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<{
    message: string;
    undoLabel?: string;
    onUndo?: () => void;
  } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedOccurrencesRef = useRef<Set<string>>(
    new Set(storageService.getFiredOccurrences(currentUser?.id))
  );

  const showToast = useCallback(
    (message: string, onUndo?: () => void, undoLabel = 'Undo') => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      setFeedbackToast({ message, onUndo, undoLabel });
      feedbackTimerRef.current = setTimeout(() => {
        setFeedbackToast(null);
      }, 6000);
    },
    []
  );

  // Close open modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editingReminder) setEditingReminder(null);
      else if (isSettingsOpen) setIsSettingsOpen(false);
      else if (isHabitsOpen) setIsHabitsOpen(false);
      else if (isAccountOpen) setIsAccountOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingReminder, isSettingsOpen, isHabitsOpen, isAccountOpen]);

  // Safe ref to latest state for visibilitychange & interval trigger checks
  const triggerStateRef = useRef({
    reminders,
    context,
    places,
    settings,
    userId: currentUser?.id,
  });
  useEffect(() => {
    triggerStateRef.current = { reminders, context, places, settings, userId: currentUser?.id };
  }, [reminders, context, places, settings, currentUser?.id]);

  // Load user data from Backend API (with local fallback)
  const loadUserData = useCallback(async (userId: string) => {
    setIsLoadingData(true);
    firedOccurrencesRef.current = new Set(storageService.getFiredOccurrences(userId));
    try {
      const [userReminders, userPlaces, userPatterns, userSettings] = await Promise.all([
        apiService.getReminders(),
        apiService.getPlaces(),
        apiService.getPatterns(),
        apiService.getSettings(),
      ]);

      setReminders(userReminders);
      setPlaces(userPlaces);
      setPatterns(userPatterns);
      setSettings(userSettings);

      if (userPlaces && userPlaces.length > 0) {
        setContext((prev) => {
          const exists = userPlaces.some((p) => p.id === prev.currentPlaceId);
          return exists ? prev : { ...prev, currentPlaceId: userPlaces[0].id };
        });
      }
    } catch {
      // Offline fallback
      const fallbackReminders = storageService.getReminders(userId);
      const fallbackPlaces = storageService.getPlaces(userId);
      const fallbackPatterns = storageService.getPatterns(userId);
      const fallbackSettings = storageService.getSettings(userId);

      setReminders(fallbackReminders);
      setPlaces(fallbackPlaces);
      setPatterns(fallbackPatterns);
      setSettings(fallbackSettings);

      if (fallbackPlaces && fallbackPlaces.length > 0) {
        setContext((prev) => {
          const exists = fallbackPlaces.some((p) => p.id === prev.currentPlaceId);
          return exists ? prev : { ...prev, currentPlaceId: fallbackPlaces[0].id };
        });
      }
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  // Sync state whenever currentUser changes
  useEffect(() => {
    let isCancelled = false;
    const fetchUser = async () => {
      if (currentUser?.id && !isCancelled) {
        await loadUserData(currentUser.id);
      }
    };
    fetchUser();
    return () => {
      isCancelled = true;
    };
  }, [currentUser?.id, loadUserData]);

  // Handle successful login
  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    loadUserData(user.id);
    setActiveTab('reminders');
  };

  // Automatic time-based reminder evaluator (runs on clock tick and when tab regains focus)
  const checkScheduledReminders = useCallback(() => {
    const {
      reminders: curReminders,
      context: curContext,
      places: curPlaces,
      settings: curSettings,
      userId: curUserId,
    } = triggerStateRef.current;

    if (!curReminders || curReminders.length === 0) return;

    const now = new Date();
    const timeReminders = curReminders.filter(
      (r) => r.status === 'pending' && r.trigger_type === 'time' && Boolean(r.trigger_config?.scheduled_at)
    );
    if (timeReminders.length === 0) return;

    const alerts = triggerEngine.evaluateTriggers(
      timeReminders,
      curContext,
      curPlaces,
      curSettings,
      now
    );

    for (const alert of alerts) {
      const scheduledKey = `${alert.reminder.id}::${alert.reminder.trigger_config.scheduled_at || ''}`;
      if (firedOccurrencesRef.current.has(scheduledKey)) continue;
      firedOccurrencesRef.current.add(scheduledKey);
      storageService.saveFiredOccurrences(
        Array.from(firedOccurrencesRef.current),
        curUserId
      );

      // Show in-app toast alert
      setActiveAlert(alert);

      // Play sound & send browser notification (unless non-urgent during quiet hours)
      if (!alert.shouldBatch) {
        if (curSettings.sound_enabled) {
          audioService.playAlertChime();
        }
        triggerEngine.sendBrowserNotification(
          alert.isUrgent ? '🚨 Urgent Reminder' : '⏰ Smart Reminder',
          `${alert.reminder.parsed_action} (${alert.reason})`,
          scheduledKey
        );
      }

      // Persist delivered or reschedule if repeating
      const rule = alert.reminder.trigger_config.recurrence_rule;
      const scheduledAt = alert.reminder.trigger_config.scheduled_at;
      let updatedReminder: ReminderItem;

      if (rule && scheduledAt) {
        const nextDate = triggerEngine.getNextOccurrence(scheduledAt, rule, now);
        if (nextDate) {
          updatedReminder = {
            ...alert.reminder,
            status: 'pending',
            delivered_at: now.toISOString(),
            updated_at: now.toISOString(),
            trigger_config: {
              ...alert.reminder.trigger_config,
              scheduled_at: nextDate.toISOString(),
              time_label: formatScheduledLabel(nextDate, rule),
            },
          };
        } else {
          updatedReminder = {
            ...alert.reminder,
            status: 'delivered',
            delivered_at: now.toISOString(),
            updated_at: now.toISOString(),
          };
        }
      } else {
        updatedReminder = {
          ...alert.reminder,
          status: 'delivered',
          delivered_at: now.toISOString(),
          updated_at: now.toISOString(),
        };
      }

      setReminders((prev) =>
        prev.map((r) => (r.id === updatedReminder.id ? updatedReminder : r))
      );
      void apiService.updateReminder(updatedReminder);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    checkScheduledReminders();
  }, [currentTime, currentUser, checkScheduledReminders]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setCurrentTime(new Date());
        checkScheduledReminders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [checkScheduledReminders]);

  // Handle Logout
  const handleLogout = () => {
    apiService.logout();
    firedOccurrencesRef.current.clear();
    setCurrentUser(null);
    setReminders([]);
    setPlaces([]);
    setPatterns([]);
  };

  // Handle Switch User
  const handleSwitchUser = () => {
    handleLogout();
  };

  // Proactive suggestion candidate
  const activeSuggestions = useMemo(() => {
    return habitEngine.getActiveSuggestions(patterns, reminders);
  }, [patterns, reminders]);

  const topSuggestion = activeSuggestions[0] || null;

  const pendingCount = useMemo(() => {
    return reminders.filter((r) => r.status !== 'completed').length;
  }, [reminders]);

  // Add a reminder from low-friction capture bar
  const handleAddReminder = async (data: {
    raw_text: string;
    parsed_action: string;
    category: ReminderCategory;
    trigger_type: TriggerType;
    trigger_config: Record<string, any>;
    priority: PriorityLevel;
  }) => {
    const newItemData: Partial<ReminderItem> = {
      id: `rem-${Date.now()}`,
      user_id: currentUser?.id || 'usr_syed_arshad',
      raw_text: data.raw_text,
      parsed_action: data.parsed_action,
      category: data.category,
      trigger_type: data.trigger_type,
      trigger_config: data.trigger_config,
      priority: data.priority,
      status: 'pending',
      source: 'user_manual',
    };

    // Optimistically update UI
    const createdItem = await apiService.createReminder(newItemData);
    setReminders((prev) => [createdItem, ...prev]);

    if (settings.sound_enabled) {
      audioService.playCompleteChime();
    }
    showToast(`Saved "${createdItem.parsed_action}"`);
  };

  // Toggle completion status (with Undo)
  const handleToggleComplete = async (id: string) => {
    const target = reminders.find((r) => r.id === id);
    if (!target) return;

    const willBeComplete = target.status !== 'completed';
    const updated: ReminderItem = {
      ...target,
      status: willBeComplete ? 'completed' : 'pending',
      completed_at: willBeComplete ? new Date().toISOString() : undefined,
      updated_at: new Date().toISOString(),
    };

    setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));

    if (willBeComplete && settings.sound_enabled) {
      audioService.playCompleteChime();
    }

    await apiService.updateReminder(updated);

    if (willBeComplete) {
      showToast(`Completed "${target.parsed_action}"`, () => {
        const reverted: ReminderItem = {
          ...target,
          status: 'pending',
          completed_at: undefined,
          updated_at: new Date().toISOString(),
        };
        setReminders((prev) => prev.map((r) => (r.id === id ? reverted : r)));
        void apiService.updateReminder(reverted);
      });
    }
  };

  // Snooze an active alert by N minutes
  const handleSnoozeAlert = async (id: string, minutes: number) => {
    const target = reminders.find((r) => r.id === id);
    setActiveAlert(null);
    if (!target) return;

    const snoozedDate = new Date(Date.now() + minutes * 60000);
    const updated: ReminderItem = {
      ...target,
      trigger_type: 'time',
      status: 'pending',
      updated_at: new Date().toISOString(),
      trigger_config: {
        ...target.trigger_config,
        scheduled_at: snoozedDate.toISOString(),
        time_label: formatScheduledLabel(snoozedDate, target.trigger_config.recurrence_rule),
      },
    };

    setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
    await apiService.updateReminder(updated);
    showToast(`Snoozed "${target.parsed_action}" for ${minutes} min`);
  };

  // Delete reminder (with Undo)
  const handleDeleteItem = async (id: string) => {
    const target = reminders.find((r) => r.id === id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
    if (activeAlert?.reminder.id === id) {
      setActiveAlert(null);
    }
    if (editingReminder?.id === id) {
      setEditingReminder(null);
    }
    await apiService.deleteReminder(id);

    if (target) {
      showToast(`Deleted "${target.parsed_action}"`, () => {
        void apiService.createReminder(target).then((restored) => {
          setReminders((prev) => [restored, ...prev]);
        });
      });
    }
  };

  // Save edited reminder
  const handleSaveEditedReminder = async (updated: ReminderItem) => {
    setReminders((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    await apiService.updateReminder(updated);
    showToast(`Updated "${updated.parsed_action}"`);
  };

  // Clear all completed reminders
  const handleClearCompleted = async () => {
    setReminders((prev) => prev.filter((r) => r.status !== 'completed'));
    await apiService.clearCompleted();
  };

  // Accept proactive suggestion
  const handleAcceptSuggestion = async (pattern: UserSummaryPattern) => {
    const { newReminder, allPatterns } = habitEngine.handleAcceptSuggestion(
      pattern,
      patterns
    );
    const itemWithUser = { ...newReminder, user_id: currentUser?.id || 'usr_syed_arshad' };
    setPatterns(allPatterns);
    setReminders((prev) => [itemWithUser, ...prev]);

    await Promise.all([
      apiService.createReminder(itemWithUser),
      apiService.savePattern(pattern),
    ]);

    if (settings.sound_enabled) {
      audioService.playCompleteChime();
    }
  };

  // Dismiss proactive suggestion
  const handleDismissSuggestion = async (pattern: UserSummaryPattern) => {
    const { allPatterns } = habitEngine.handleDismissSuggestion(pattern, patterns);
    setPatterns(allPatterns);
    await apiService.savePattern(pattern);
  };

  // Simulate leaving current geofence
  const handleSimulateGeofenceExit = () => {
    const updatedCtx: SimulatedContext = {
      ...context,
      currentMovementState: 'departing',
    };
    setContext(updatedCtx);

    const alerts = triggerEngine.evaluateTriggers(
      reminders,
      updatedCtx,
      places,
      settings,
      new Date()
    );

    if (alerts.length > 0) {
      const topAlert = alerts[0];
      setActiveAlert(topAlert);
      if (settings.sound_enabled) {
        audioService.playAlertChime();
      }
    } else {
      const currentPlace = places.find((p) => p.id === context.currentPlaceId);
      setActiveAlert({
        reminder: {
          id: 'mock-none',
          user_id: currentUser?.id || 'usr_syed_arshad',
          raw_text: '',
          parsed_action: `Left ${currentPlace?.name || 'Home'}. All clear!`,
          category: 'task',
          trigger_type: 'location',
          trigger_config: {},
          priority: 'low',
          status: 'pending',
          source: 'user_manual',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        reason: `Geofence Exit: Departed from ${currentPlace?.name || 'Home'}. No pending exit items.`,
        isUrgent: false,
        shouldBatch: false,
      });
    }
  };

  // Simulate arriving at current geofence
  const handleSimulateGeofenceEntry = () => {
    const updatedCtx: SimulatedContext = {
      ...context,
      currentMovementState: 'arriving',
    };
    setContext(updatedCtx);

    const alerts = triggerEngine.evaluateTriggers(
      reminders,
      updatedCtx,
      places,
      settings,
      new Date()
    );

    if (alerts.length > 0) {
      const topAlert = alerts[0];
      setActiveAlert(topAlert);
      if (settings.sound_enabled) {
        audioService.playAlertChime();
      }
    }
  };

  // Run Habit Analysis
  const handleTriggerAnalysis = async () => {
    audioService.triggerHaptic('medium');
    const backendPatterns = await apiService.triggerAnalysis();
    if (backendPatterns && backendPatterns.length > 0) {
      setPatterns(backendPatterns);
    } else {
      const analyzed = habitEngine.analyzeHabitPatterns(reminders, patterns);
      setPatterns(analyzed);
    }
  };

  // Add custom geofenced place
  const handleAddPlace = async (newPlace: Place) => {
    const saved = await apiService.addPlace(newPlace);
    setPlaces((prev) => [...prev, saved]);
  };

  // Delete geofenced place
  const handleDeletePlace = async (placeId: string) => {
    setPlaces((prev) => prev.filter((p) => p.id !== placeId));
    await apiService.deletePlace(placeId);
  };

  // Refresh all state from backup import
  const handleDataImported = () => {
    if (currentUser?.id) {
      loadUserData(currentUser.id);
    }
  };

  // Reset demo data
  const handleResetData = async () => {
    firedOccurrencesRef.current.clear();
    await apiService.resetDemoData();
    if (currentUser?.id) {
      await loadUserData(currentUser.id);
    }
  };

  // Cycle viewMode: frame -> mobile -> expanded -> frame
  const handleCycleViewMode = () => {
    setViewMode((prev) => {
      const next = prev === 'frame' ? 'mobile' : prev === 'mobile' ? 'expanded' : 'frame';
      try {
        localStorage.setItem('soft_day_view_mode', next);
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  // IF NOT AUTHENTICATED: Show the state-of-the-art Login / Register Page
  if (!currentUser) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className={`app-viewport-wrapper mode-${viewMode}`}>
      <div className={`expanded-layout-wrapper ${viewMode === 'expanded' ? 'is-expanded' : ''}`}>
        <div className={`device-frame view-${viewMode}`}>
          {/* Dynamic Island / Status Bar (shown in frame mode) */}
          {viewMode === 'frame' && (
            <div className="phone-island-bar">
              <span>9:41</span>
              <div className={`dynamic-island ${activeAlert ? 'alerting' : ''}`}>
                <span className="island-camera-lens" />
                {activeAlert && (
                  <span style={{ fontSize: '11px', color: '#c084fc', fontWeight: 600 }}>
                    Alert Active
                  </span>
                )}
              </div>
              <span>5G • 100%</span>
            </div>
          )}

          {/* Live Backend Connection Status & Partition User ID Bar */}
          <BackendStatusBar
            user={currentUser}
            onRefreshData={() => loadUserData(currentUser.id)}
          />

          {/* System Alert Toast (Simulated / Scheduled Push Notification) */}
          <NotificationToast
            alert={activeAlert}
            onDismiss={() => setActiveAlert(null)}
            onComplete={handleToggleComplete}
            onSnooze={handleSnoozeAlert}
          />

          {/* Success / Undo Action Toast */}
          {feedbackToast && (
            <div className="feedback-undo-toast" role="status" aria-live="polite">
              <span>{feedbackToast.message}</span>
              {feedbackToast.onUndo && (
                <button
                  type="button"
                  className="feedback-undo-btn"
                  onClick={() => {
                    feedbackToast.onUndo?.();
                    setFeedbackToast(null);
                  }}
                >
                  {feedbackToast.undoLabel || 'Undo'}
                </button>
              )}
            </div>
          )}

          {/* Sticky Header with User Profile & View Toggles */}
          <Header
            user={currentUser}
            currentTime={currentTime}
            onOpenAccount={() => setIsAccountOpen(true)}
            onOpenHabits={() => setIsHabitsOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            viewMode={viewMode}
            onCycleViewMode={handleCycleViewMode}
            unreadAlertCount={activeAlert ? 1 : 0}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />

        {/* Scrollable Content Container */}
        <main className="app-scroll-content">
          {isLoadingData && (
            <div className="loading-sync-banner" role="status">
              Syncing your reminders...
            </div>
          )}
          {/* TAB 0: SOFT / DAY HOME DASHBOARD */}
          {activeTab === 'home' && (
            <SoftDayDashboard
              reminders={reminders}
              settings={settings}
              onToggleComplete={handleToggleComplete}
              onDeleteItem={handleDeleteItem}
              onEditItem={(item) => setEditingReminder(item)}
              onAddReminder={handleAddReminder}
              onUpdateSettings={(updated) => {
                setSettings(updated);
                apiService.saveSettings(updated);
              }}
              onNavigateToTasks={() => setActiveTab('tasks')}
            />
          )}

          {/* TAB 1: TASKS & REMINDERS VIEW */}
          {(activeTab === 'tasks' || activeTab === 'reminders' || activeTab === 'capture') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Low-Friction Quick Capture Bar */}
              <CaptureBar places={places} onAddReminder={handleAddReminder} />

              {/* Proactive Habit Suggestion Card (if candidate available) */}
              {topSuggestion && (
                <ProactiveCard
                  pattern={topSuggestion}
                  onAccept={handleAcceptSuggestion}
                  onDismiss={handleDismissSuggestion}
                />
              )}

              {/* Morning Departure Briefing Card */}
              {showMorningBrief && (
                <MorningBriefCard
                  userName={currentUser.name}
                  reminders={reminders}
                  onCompleteItem={handleToggleComplete}
                  onDismissBrief={() => setShowMorningBrief(false)}
                />
              )}

              {/* Reminders List with Search, Filter Chips, Edit */}
              <RemindersList
                reminders={reminders}
                currentTime={currentTime}
                onToggleComplete={handleToggleComplete}
                onDeleteItem={handleDeleteItem}
                onEditItem={(item) => setEditingReminder(item)}
                onClearCompleted={handleClearCompleted}
              />
            </div>
          )}

          {/* TAB 2: STATS, HABIT AI & CONTEXT RADAR VIEW */}
          {(activeTab === 'stats' || activeTab === 'radar' || activeTab === 'habits') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <ContextRadarView
                context={context}
                places={places}
                settings={settings}
                reminders={reminders}
                onUpdateContext={(updates) => setContext((prev) => ({ ...prev, ...updates }))}
                onSimulateGeofenceExit={handleSimulateGeofenceExit}
                onSimulateGeofenceEntry={handleSimulateGeofenceEntry}
              />

              <div className="section-header" style={{ marginTop: '10px', marginBottom: '4px' }}>
                <div>
                  <h2 className="section-title">Personal Habit Insights</h2>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Proactive routine learning patterns for {currentUser?.name || 'User'}
                  </p>
                </div>
                <button
                  type="button"
                  className="context-pill"
                  style={{ fontSize: '11px' }}
                  onClick={handleTriggerAnalysis}
                >
                  <span>Re-analyze</span>
                </button>
              </div>

              {/* Discovered Patterns */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {patterns.map((pattern) => {
                  const confidencePercent = Math.round(pattern.confidence * 100);
                  return (
                    <div key={pattern.id} className={`habit-pattern-card ${pattern.status}`}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {pattern.pattern_title}
                        </h4>
                        <span style={{ fontSize: '11px', color: 'var(--accent-terracotta)', fontWeight: 600 }}>
                          {confidencePercent}% confidence
                        </span>
                      </div>

                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px', lineHeight: 1.4 }}>
                        {pattern.description}
                      </p>

                      <div style={{ fontSize: '11px', background: 'rgba(189, 102, 78, 0.08)', padding: '6px 8px', borderRadius: '6px', color: 'var(--text-primary)', marginBottom: '8px' }}>
                        💡 <strong>Proposed Action:</strong> {pattern.proposed_action}
                      </div>

                      <div className="confidence-meter-track">
                        <div
                          className="confidence-meter-fill"
                          style={{ width: `${confidencePercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: SETTINGS & PLACES VIEW */}
          {activeTab === 'settings' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="section-header" style={{ marginBottom: '4px' }}>
                <div>
                  <h2 className="section-title">Settings & Geofences</h2>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Quiet hours, delivery digest, audio chimes & saved places for {currentUser.name}
                  </p>
                </div>
              </div>

              {/* Embedded Settings Form */}
              <div className="settings-embedded-container">
                {/* Quiet Hours */}
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Quiet Hours (Batch Non-Urgent)</div>
                    <div className="setting-desc">Suppress non-urgent alerts during rest time</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.quiet_hours_enabled}
                    onChange={(e) => {
                      audioService.triggerHaptic('light');
                      const updated = { ...settings, quiet_hours_enabled: e.target.checked };
                      setSettings(updated);
                      apiService.saveSettings(updated);
                    }}
                  />
                </div>

                {settings.quiet_hours_enabled && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', padding: '4px 0 12px' }}>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Quiet Start:</div>
                      <input
                        type="time"
                        className="setting-input"
                        style={{ width: '100%' }}
                        value={settings.quiet_hours_start}
                        onChange={(e) => {
                          const updated = { ...settings, quiet_hours_start: e.target.value };
                          setSettings(updated);
                          apiService.saveSettings(updated);
                        }}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Quiet End:</div>
                      <input
                        type="time"
                        className="setting-input"
                        style={{ width: '100%' }}
                        value={settings.quiet_hours_end}
                        onChange={(e) => {
                          const updated = { ...settings, quiet_hours_end: e.target.value };
                          setSettings(updated);
                          apiService.saveSettings(updated);
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Morning Brief Time */}
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Morning Departure Brief</div>
                    <div className="setting-desc">Daily digest delivery time</div>
                  </div>
                  <input
                    type="time"
                    className="setting-input"
                    value={settings.morning_brief_time}
                    onChange={(e) => {
                      const updated = { ...settings, morning_brief_time: e.target.value };
                      setSettings(updated);
                      apiService.saveSettings(updated);
                    }}
                  />
                </div>

                {/* Sound Chimes */}
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Synthesized Audio Chimes</div>
                    <div className="setting-desc">Tones for completions and alerts</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.sound_enabled}
                    onChange={(e) => {
                      audioService.triggerHaptic('light');
                      const updated = { ...settings, sound_enabled: e.target.checked };
                      setSettings(updated);
                      apiService.saveSettings(updated);
                    }}
                  />
                </div>

                {/* Haptic Feedback */}
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Haptic Vibration</div>
                    <div className="setting-desc">Tactile response on mobile devices</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.haptic_enabled !== false}
                    onChange={(e) => {
                      audioService.triggerHaptic('light');
                      const updated = { ...settings, haptic_enabled: e.target.checked };
                      setSettings(updated);
                      apiService.saveSettings(updated);
                    }}
                  />
                </div>
              </div>

              {/* Geofenced Places List */}
              <div style={{ marginTop: '6px' }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Saved Geofence Anchors ({places.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {places.map((place) => (
                    <div
                      key={place.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        background: 'rgba(255, 255, 255, 0.03)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '12px',
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 600, color: '#f8fafc' }}>{place.name}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '11px', marginLeft: '6px' }}>
                          ({place.type})
                        </span>
                      </div>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
                        {place.radius_meters}m boundary
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Data Export / Reset */}
              {clipboardFeedback && (
                <div className="copied-toast" style={{ marginTop: '6px' }}>
                  <span>{clipboardFeedback}</span>
                </div>
              )}
              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="context-pill"
                  style={{ flex: 1, justifyContent: 'center', padding: '10px' }}
                  onClick={async () => {
                    audioService.triggerHaptic('light');
                    try {
                      const json = storageService.exportBackup(currentUser.id);
                      await navigator.clipboard.writeText(json);
                      setClipboardFeedback('Data backup JSON copied to clipboard!');
                    } catch {
                      setClipboardFeedback('Clipboard access blocked. Use Settings → Backup to copy manually.');
                    }
                    setTimeout(() => setClipboardFeedback(null), 3500);
                  }}
                >
                  Export Backup
                </button>
                <button
                  type="button"
                  className="context-pill"
                  style={{ flex: 1, justifyContent: 'center', padding: '10px', color: '#fda4af', borderColor: 'rgba(244, 63, 94, 0.3)' }}
                  onClick={() => {
                    if (confirm('Reset demo data to initial defaults?')) {
                      void handleResetData();
                    }
                  }}
                >
                  Reset Demo
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Quick Context Bar (available across tabs) */}
          <div style={{ marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
            <ContextSimulator
              context={context}
              places={places}
              onUpdateContext={(updates) => setContext((prev) => ({ ...prev, ...updates }))}
              onSimulateGeofenceExit={handleSimulateGeofenceExit}
              onSimulateGeofenceEntry={handleSimulateGeofenceEntry}
            />
          </div>
        </main>

        {/* Fixed Mobile Bottom Navigation Tab Bar */}
        <BottomNav
          activeTab={activeTab}
          onTabChange={setActiveTab}
          pendingCount={pendingCount}
          hasActiveAlert={activeAlert !== null}
        />
      </div>

      {/* Desktop Dashboard Side Widgets (Rendered when expanded) */}
      {viewMode === 'expanded' && (
        <div className="desktop-side-panel">
          <DashboardSideWidgets
            currentTime={currentTime}
            reminders={reminders}
            onQuickAddReminder={() => setActiveTab('tasks')}
            onQuickAddHabit={() => setIsHabitsOpen(true)}
            onQuickAddNotification={handleSimulateGeofenceExit}
            onQuickViewCalendar={() => setActiveTab('home')}
          />
        </div>
      )}
    </div>

      {/* User Account / Identity Modal */}
      <UserAccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        user={currentUser}
        reminders={reminders}
        places={places}
        patterns={patterns}
        onLogout={handleLogout}
        onSwitchUser={handleSwitchUser}
      />

      {/* Edit Reminder Modal */}
      <EditReminderModal
        reminder={editingReminder}
        places={places}
        isOpen={editingReminder !== null}
        onClose={() => setEditingReminder(null)}
        onSave={handleSaveEditedReminder}
        onDelete={handleDeleteItem}
      />

      {/* Habit Profile Modal (opened via Header) */}
      <HabitProfileModal
        isOpen={isHabitsOpen}
        onClose={() => setIsHabitsOpen(false)}
        patterns={patterns}
        onTriggerAnalysis={handleTriggerAnalysis}
      />

      {/* Settings Modal (opened via Header) */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        userId={currentUser.id}
        settings={settings}
        places={places}
        onUpdateSettings={(updated) => {
          setSettings(updated);
          apiService.saveSettings(updated);
        }}
        onResetData={handleResetData}
        onAddPlace={handleAddPlace}
        onDeletePlace={handleDeletePlace}
        onDataImported={handleDataImported}
      />
    </div>
  );
}

export default App;
