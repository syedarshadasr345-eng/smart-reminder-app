export type RepeatRule = 'none' | 'daily' | 'weekly';

export type ReminderCategory = 'medicine' | 'meal' | 'keys' | 'other';

export type ReminderStatus = 'pending' | 'snoozed' | 'done';

export type TextSize = 'normal' | 'large' | 'xlarge';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ReduceMotionMode = 'system' | 'on' | 'off';

export type ClockStyle = 'digital' | 'analog' | 'both';

export type ChecklistKind = 'leaving' | 'home';

export type GestureHoldSeconds = 1 | 1.5 | 2;

export type AppTab = 'today' | 'all' | 'log' | 'settings';

export interface ChecklistItem {
  id: string;
  text: string;
}

export interface ChecklistsConfig {
  leaving: ChecklistItem[];
  home: ChecklistItem[];
  includeTodayMedicinesInLeaving: boolean;
}

export interface Reminder {
  id: string;
  title: string;
  dueAt: string; // ISO 8601 timestamp
  repeat: RepeatRule;
  category: ReminderCategory;
  whyNote?: string;
  status: ReminderStatus;
  snoozedUntil?: string;
  createdAt: string;
  updatedAt: string;
  lastDoneAt?: string;
}

export interface NewReminderInput {
  title: string;
  dueAt: string;
  repeat?: RepeatRule;
  category?: ReminderCategory;
  whyNote?: string;
  status?: ReminderStatus;
}

export interface CompletionLogEntry {
  id: string;
  reminderId: string;
  title: string;
  category: ReminderCategory;
  whyNote?: string;
  completedAt: string; // ISO 8601 timestamp
  action: 'done' | 'not_done';
  source?: 'button' | 'gesture';
}

export interface AppSettings {
  quietHoursEnabled: boolean;
  quietStart: string; // HH:mm
  quietEnd: string;   // HH:mm
  defaultSnoozeMinutes: number;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  textSize: TextSize;
  themeMode: ThemeMode;
  reduceMotionMode: ReduceMotionMode;
  clockStyle: ClockStyle;
  cameraGesturesEnabled: boolean;
  gestureHoldSeconds: GestureHoldSeconds;
}

export interface StorageExportPayload {
  version: number;
  exportedAt: string;
  reminders: Reminder[];
  log: CompletionLogEntry[];
  settings: AppSettings;
  checklists?: ChecklistsConfig;
}
