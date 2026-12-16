import type {
  AppSettings,
  ChecklistItem,
  ChecklistsConfig,
  ClockStyle,
  CompletionLogEntry,
  NewReminderInput,
  ReduceMotionMode,
  Reminder,
  ReminderCategory,
  ReminderStatus,
  RepeatRule,
  StorageExportPayload,
  TextSize,
  ThemeMode,
} from '../types/reminder';

export const MAX_TITLE_LENGTH = 160;
export const MAX_WHY_NOTE_LENGTH = 240;
export const MAX_LOG_ENTRIES = 500;
export const MAX_FIRED_KEYS = 300;
export const MAX_IMPORT_BYTES = 2_000_000;
export const MAX_IMPORT_REMINDERS = 2000;
export const MAX_IMPORT_LOG = 5000;
export const MAX_CHECKLIST_ITEMS = 12;
export const MAX_CHECKLIST_ITEM_LENGTH = 60;

const STORAGE_KEYS = {
  REMINDERS: 'kr_reminders_v1',
  LOG: 'kr_completion_log_v1',
  SETTINGS: 'kr_settings_v1',
  FIRED_KEYS: 'kr_fired_keys_v1',
  ONBOARDING: 'kr_onboarding_done_v1',
  CHECKLISTS: 'kr_checklists_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  defaultSnoozeMinutes: 10,
  soundEnabled: true,
  voiceEnabled: true,
  vibrationEnabled: true,
  textSize: 'normal',
  themeMode: 'light',
  reduceMotionMode: 'system',
  clockStyle: 'both',
  cameraGesturesEnabled: true,
  gestureHoldSeconds: 1,
};

export const DEFAULT_LEAVING_ITEMS: readonly string[] = [
  'Keys',
  'Wallet',
  'Phone',
  'Medicines',
  'Glasses',
];

export const DEFAULT_HOME_ITEMS: readonly string[] = [
  'Lock the door',
  'Put keys in their place',
  'Charge phone',
  'Take evening tablets if due',
];

export function createDefaultChecklists(): ChecklistsConfig {
  return {
    leaving: DEFAULT_LEAVING_ITEMS.map((text, idx) => ({
      id: `chk_leave_${idx + 1}`,
      text,
    })),
    home: DEFAULT_HOME_ITEMS.map((text, idx) => ({
      id: `chk_home_${idx + 1}`,
      text,
    })),
    includeTodayMedicinesInLeaving: true,
  };
}

const VALID_REPEATS: readonly RepeatRule[] = ['none', 'daily', 'weekly'];
const VALID_CATEGORIES: readonly ReminderCategory[] = ['medicine', 'meal', 'keys', 'other'];
const VALID_STATUSES: readonly ReminderStatus[] = ['pending', 'snoozed', 'done'];
const VALID_TEXT_SIZES: readonly TextSize[] = ['normal', 'large', 'xlarge'];
const VALID_THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];
const VALID_REDUCE_MOTION: readonly ReduceMotionMode[] = ['system', 'on', 'off'];
const VALID_CLOCK_STYLES: readonly ClockStyle[] = ['digital', 'analog', 'both'];
const ALLOWED_SNOOZE_VALUES = new Set([5, 10, 15, 30]);
const ALLOWED_HOLD_SECONDS = new Set([1, 1.5, 2]);

export function sanitizePlainText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    out += code < 32 || code === 127 ? ' ' : value[i];
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeReminder(raw: unknown): Reminder | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const title = sanitizePlainText(obj.title, MAX_TITLE_LENGTH);
  if (!title || !isValidIsoDate(obj.dueAt)) return null;

  const repeat: RepeatRule = VALID_REPEATS.includes(obj.repeat as RepeatRule)
    ? (obj.repeat as RepeatRule)
    : 'none';
  const category: ReminderCategory = VALID_CATEGORIES.includes(obj.category as ReminderCategory)
    ? (obj.category as ReminderCategory)
    : 'other';
  const status: ReminderStatus = VALID_STATUSES.includes(obj.status as ReminderStatus)
    ? (obj.status as ReminderStatus)
    : 'pending';

  const whyNote = sanitizeText(obj.whyNote, MAX_WHY_NOTE_LENGTH);
  const nowIso = new Date().toISOString();

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 80) : generateId('rem'),
    title,
    dueAt: new Date(obj.dueAt).toISOString(),
    repeat,
    category,
    whyNote: whyNote || undefined,
    status,
    snoozedUntil: isValidIsoDate(obj.snoozedUntil) ? new Date(obj.snoozedUntil).toISOString() : undefined,
    createdAt: isValidIsoDate(obj.createdAt) ? new Date(obj.createdAt).toISOString() : nowIso,
    updatedAt: isValidIsoDate(obj.updatedAt) ? new Date(obj.updatedAt).toISOString() : nowIso,
    lastDoneAt: isValidIsoDate(obj.lastDoneAt) ? new Date(obj.lastDoneAt).toISOString() : undefined,
  };
}

function sanitizeText(value: unknown, maxLength: number): string {
  return sanitizePlainText(value, maxLength);
}

function normalizeLogEntry(raw: unknown): CompletionLogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const title = sanitizePlainText(obj.title, MAX_TITLE_LENGTH);
  if (!title || !isValidIsoDate(obj.completedAt)) return null;

  const category: ReminderCategory = VALID_CATEGORIES.includes(obj.category as ReminderCategory)
    ? (obj.category as ReminderCategory)
    : 'other';
  const action: 'done' | 'not_done' = obj.action === 'not_done' ? 'not_done' : 'done';
  const whyNote = sanitizePlainText(obj.whyNote, MAX_WHY_NOTE_LENGTH);
  const source: 'button' | 'gesture' | undefined =
    obj.source === 'gesture' ? 'gesture' : obj.source === 'button' ? 'button' : undefined;

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 80) : generateId('log'),
    reminderId: typeof obj.reminderId === 'string' && obj.reminderId.trim() ? obj.reminderId.slice(0, 80) : 'unknown',
    title,
    category,
    whyNote: whyNote || undefined,
    completedAt: new Date(obj.completedAt).toISOString(),
    action,
    source,
  };
}

function normalizeChecklistArray(raw: unknown, fallbackDefaults: readonly string[], prefix: string): ChecklistItem[] {
  if (!Array.isArray(raw)) {
    return fallbackDefaults.map((text, idx) => ({ id: `${prefix}_${idx + 1}`, text }));
  }

  const seen = new Set<string>();
  const items: ChecklistItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const text = sanitizePlainText(rec.text, MAX_CHECKLIST_ITEM_LENGTH);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.slice(0, 60) : generateId(prefix),
      text,
    });
    if (items.length >= MAX_CHECKLIST_ITEMS) break;
  }
  return items;
}

export function normalizeChecklists(raw: unknown): ChecklistsConfig {
  if (!raw || typeof raw !== 'object') {
    return createDefaultChecklists();
  }
  const obj = raw as Record<string, unknown>;
  return {
    leaving: normalizeChecklistArray(obj.leaving, DEFAULT_LEAVING_ITEMS, 'chk_leave'),
    home: normalizeChecklistArray(obj.home, DEFAULT_HOME_ITEMS, 'chk_home'),
    includeTodayMedicinesInLeaving:
      typeof obj.includeTodayMedicinesInLeaving === 'boolean'
        ? obj.includeTodayMedicinesInLeaving
        : true,
  };
}

export function normalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;

  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const snoozeNum = Number(obj.defaultSnoozeMinutes);
  const validSnooze =
    Number.isFinite(snoozeNum) && ALLOWED_SNOOZE_VALUES.has(Math.round(snoozeNum))
      ? Math.round(snoozeNum)
      : Number.isFinite(snoozeNum) && snoozeNum >= 1 && snoozeNum <= 120
      ? Math.round(snoozeNum)
      : DEFAULT_SETTINGS.defaultSnoozeMinutes;

  const holdNum = Number(obj.gestureHoldSeconds);
  const validHold: 1 | 1.5 | 2 = ALLOWED_HOLD_SECONDS.has(holdNum)
    ? (holdNum as 1 | 1.5 | 2)
    : DEFAULT_SETTINGS.gestureHoldSeconds;

  let themeMode: ThemeMode = DEFAULT_SETTINGS.themeMode;
  if (VALID_THEME_MODES.includes(obj.themeMode as ThemeMode)) {
    themeMode = obj.themeMode as ThemeMode;
  } else if (typeof obj.darkMode === 'boolean') {
    themeMode = obj.darkMode ? 'dark' : 'light';
  }

  return {
    quietHoursEnabled:
      typeof obj.quietHoursEnabled === 'boolean'
        ? obj.quietHoursEnabled
        : DEFAULT_SETTINGS.quietHoursEnabled,
    quietStart:
      typeof obj.quietStart === 'string' && timePattern.test(obj.quietStart)
        ? obj.quietStart
        : DEFAULT_SETTINGS.quietStart,
    quietEnd:
      typeof obj.quietEnd === 'string' && timePattern.test(obj.quietEnd)
        ? obj.quietEnd
        : DEFAULT_SETTINGS.quietEnd,
    defaultSnoozeMinutes: validSnooze,
    soundEnabled:
      typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    voiceEnabled:
      typeof obj.voiceEnabled === 'boolean' ? obj.voiceEnabled : DEFAULT_SETTINGS.voiceEnabled,
    vibrationEnabled:
      typeof obj.vibrationEnabled === 'boolean'
        ? obj.vibrationEnabled
        : DEFAULT_SETTINGS.vibrationEnabled,
    textSize: VALID_TEXT_SIZES.includes(obj.textSize as TextSize)
      ? (obj.textSize as TextSize)
      : DEFAULT_SETTINGS.textSize,
    themeMode,
    reduceMotionMode: VALID_REDUCE_MOTION.includes(obj.reduceMotionMode as ReduceMotionMode)
      ? (obj.reduceMotionMode as ReduceMotionMode)
      : DEFAULT_SETTINGS.reduceMotionMode,
    clockStyle: VALID_CLOCK_STYLES.includes(obj.clockStyle as ClockStyle)
      ? (obj.clockStyle as ClockStyle)
      : DEFAULT_SETTINGS.clockStyle,
    cameraGesturesEnabled:
      typeof obj.cameraGesturesEnabled === 'boolean'
        ? obj.cameraGesturesEnabled
        : DEFAULT_SETTINGS.cameraGesturesEnabled,
    gestureHoldSeconds: validHold,
  };
}

export type ImportValidationResult =
  | {
      ok: true;
      preview: { reminderCount: number; logCount: number };
      payload: StorageExportPayload;
    }
  | {
      ok: false;
      error: string;
    };

function validateChecklistArrayStrict(raw: unknown): boolean {
  if (!Array.isArray(raw) || raw.length > MAX_CHECKLIST_ITEMS) return false;
  for (const item of raw) {
    if (!item || typeof item !== 'object') return false;
    const rec = item as Record<string, unknown>;
    if (typeof rec.text !== 'string' || !sanitizePlainText(rec.text, MAX_CHECKLIST_ITEM_LENGTH)) {
      return false;
    }
  }
  return true;
}

export function parseAndValidateImport(jsonText: string): ImportValidationResult {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'The selected file is empty.' };
  }
  if (jsonText.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'That file is too large to import safely.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'That file is not valid JSON. Nothing was changed.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Unexpected file structure. Nothing was changed.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.reminders) || !Array.isArray(obj.log)) {
    return {
      ok: false,
      error: 'Missing reminders or history log list in this file. Nothing was changed.',
    };
  }

  if (obj.reminders.length > MAX_IMPORT_REMINDERS || obj.log.length > MAX_IMPORT_LOG) {
    return {
      ok: false,
      error: 'This backup contains too many entries to import safely.',
    };
  }

  const reminders: Reminder[] = [];
  for (const rawItem of obj.reminders) {
    if (!rawItem || typeof rawItem !== 'object') {
      return { ok: false, error: 'One or more reminders in this file are invalid. Nothing was changed.' };
    }
    const r = rawItem as Record<string, unknown>;
    if (typeof r.title !== 'string' || !r.title.trim() || !isValidIsoDate(r.dueAt)) {
      return { ok: false, error: 'One or more reminders are missing a valid title or date. Nothing was changed.' };
    }
    if (r.repeat !== undefined && !VALID_REPEATS.includes(r.repeat as RepeatRule)) {
      return { ok: false, error: 'Invalid repeat rule found in file. Nothing was changed.' };
    }
    if (r.category !== undefined && !VALID_CATEGORIES.includes(r.category as ReminderCategory)) {
      return { ok: false, error: 'Invalid category found in file. Nothing was changed.' };
    }
    if (r.status !== undefined && !VALID_STATUSES.includes(r.status as ReminderStatus)) {
      return { ok: false, error: 'Invalid status found in file. Nothing was changed.' };
    }
    const normalized = normalizeReminder(rawItem);
    if (!normalized) {
      return { ok: false, error: 'Invalid reminder entry in file. Nothing was changed.' };
    }
    reminders.push(normalized);
  }

  const log: CompletionLogEntry[] = [];
  for (const rawLog of obj.log) {
    if (!rawLog || typeof rawLog !== 'object') {
      return { ok: false, error: 'Invalid history entry in file. Nothing was changed.' };
    }
    const l = rawLog as Record<string, unknown>;
    if (typeof l.title !== 'string' || !l.title.trim() || !isValidIsoDate(l.completedAt)) {
      return { ok: false, error: 'One or more history entries are missing a title or timestamp. Nothing was changed.' };
    }
    if (l.action !== undefined && l.action !== 'done' && l.action !== 'not_done') {
      return { ok: false, error: 'Invalid history action in file. Nothing was changed.' };
    }
    const normalizedLog = normalizeLogEntry(rawLog);
    if (!normalizedLog) {
      return { ok: false, error: 'Invalid history entry in file. Nothing was changed.' };
    }
    log.push(normalizedLog);
  }

  let checklists: ChecklistsConfig | undefined;
  if (obj.checklists !== undefined) {
    if (!obj.checklists || typeof obj.checklists !== 'object' || Array.isArray(obj.checklists)) {
      return { ok: false, error: 'Invalid checklists structure in file. Nothing was changed.' };
    }
    const chk = obj.checklists as Record<string, unknown>;
    if (!validateChecklistArrayStrict(chk.leaving) || !validateChecklistArrayStrict(chk.home)) {
      return { ok: false, error: 'Invalid checklist items in file. Nothing was changed.' };
    }
    checklists = normalizeChecklists(obj.checklists);
  }

  const settings = normalizeSettings(obj.settings);

  return {
    ok: true,
    preview: {
      reminderCount: reminders.length,
      logCount: log.length,
    },
    payload: {
      version: typeof obj.version === 'number' ? obj.version : 1,
      exportedAt: isValidIsoDate(obj.exportedAt) ? obj.exportedAt : new Date().toISOString(),
      reminders,
      log: log.slice(0, MAX_LOG_ENTRIES),
      settings,
      checklists,
    },
  };
}

export interface ReminderStorage {
  getAll(): Reminder[];
  add(input: NewReminderInput): Reminder;
  update(id: string, patch: Partial<Omit<Reminder, 'id' | 'createdAt'>>): Reminder | null;
  remove(id: string): boolean;
  addLog(entry: Omit<CompletionLogEntry, 'id' | 'completedAt'> & { completedAt?: string }): CompletionLogEntry;
  getLog(): CompletionLogEntry[];
  clearHistory(): void;
  clearAll(): void;
  resetEverything(): void;
  exportAll(): StorageExportPayload;
  applyImport(payload: StorageExportPayload): void;
  getSettings(): AppSettings;
  saveSettings(settings: AppSettings): AppSettings;
  getChecklists(): ChecklistsConfig;
  saveChecklists(config: ChecklistsConfig): ChecklistsConfig;
  resetChecklists(): ChecklistsConfig;
  getFiredKeys(): string[];
  markFired(key: string): void;
  clearFired(): void;
  hasCompletedOnboarding(): boolean;
  setCompletedOnboarding(done: boolean): void;
  consumeWarning(): string | null;
}

export function createReminderStorage(storageArea?: Storage): ReminderStorage {
  const memoryFallback = new Map<string, string>();
  let lastWarning: string | null = null;

  const getStore = (): Storage | null => {
    if (storageArea) return storageArea;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
    return null;
  };

  const readRaw = (key: string): string | null => {
    const store = getStore();
    if (!store) return memoryFallback.get(key) ?? null;
    try {
      return store.getItem(key);
    } catch {
      lastWarning = 'Browser storage could not be read. Using temporary memory for this session.';
      return memoryFallback.get(key) ?? null;
    }
  };

  const writeRaw = (key: string, value: string): void => {
    memoryFallback.set(key, value);
    const store = getStore();
    if (!store) return;
    try {
      store.setItem(key, value);
    } catch {
      lastWarning = 'Browser storage is full or blocked. Changes may not survive a page refresh.';
    }
  };

  const removeRaw = (key: string): void => {
    memoryFallback.delete(key);
    const store = getStore();
    if (!store) return;
    try {
      store.removeItem(key);
    } catch {
      lastWarning = 'Could not clear browser storage completely.';
    }
  };

  const readJsonArray = <T>(key: string, normalizer: (item: unknown) => T | null, label: string): T[] => {
    const raw = readRaw(key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        lastWarning = `Saved ${label} data looked damaged and was safely reset.`;
        return [];
      }
      const valid: T[] = [];
      let skipped = 0;
      for (const item of parsed) {
        const normalized = normalizer(item);
        if (normalized) valid.push(normalized);
        else skipped++;
      }
      if (skipped > 0) {
        lastWarning = `Skipped ${skipped} damaged ${label} item(s) while loading.`;
      }
      return valid;
    } catch {
      lastWarning = `Saved ${label} data was unreadable and has been safely ignored.`;
      return [];
    }
  };

  const saveReminders = (items: Reminder[]): void => {
    writeRaw(STORAGE_KEYS.REMINDERS, JSON.stringify(items));
  };

  const saveLog = (entries: CompletionLogEntry[]): void => {
    writeRaw(STORAGE_KEYS.LOG, JSON.stringify(entries.slice(0, MAX_LOG_ENTRIES)));
  };

  return {
    getAll(): Reminder[] {
      return readJsonArray(STORAGE_KEYS.REMINDERS, normalizeReminder, 'reminders');
    },

    add(input: NewReminderInput): Reminder {
      const title = sanitizePlainText(input.title, MAX_TITLE_LENGTH);
      if (!title) {
        throw new Error('Please enter what you want to be reminded about.');
      }
      if (!isValidIsoDate(input.dueAt)) {
        throw new Error('Please choose a valid date and time.');
      }

      const whyNote = sanitizePlainText(input.whyNote, MAX_WHY_NOTE_LENGTH);
      const nowIso = new Date().toISOString();
      const repeat: RepeatRule = VALID_REPEATS.includes(input.repeat as RepeatRule)
        ? (input.repeat as RepeatRule)
        : 'none';
      const category: ReminderCategory = VALID_CATEGORIES.includes(input.category as ReminderCategory)
        ? (input.category as ReminderCategory)
        : 'other';
      const status: ReminderStatus = VALID_STATUSES.includes(input.status as ReminderStatus)
        ? (input.status as ReminderStatus)
        : 'pending';

      const newReminder: Reminder = {
        id: generateId('rem'),
        title,
        dueAt: new Date(input.dueAt).toISOString(),
        repeat,
        category,
        whyNote: whyNote || undefined,
        status,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const existing = this.getAll();
      saveReminders([newReminder, ...existing]);
      return newReminder;
    },

    update(id: string, patch: Partial<Omit<Reminder, 'id' | 'createdAt'>>): Reminder | null {
      const list = this.getAll();
      const idx = list.findIndex((r) => r.id === id);
      if (idx === -1) return null;

      const current = list[idx];
      const nextTitle =
        patch.title !== undefined ? sanitizePlainText(patch.title, MAX_TITLE_LENGTH) : current.title;
      if (!nextTitle) {
        throw new Error('Reminder text cannot be empty.');
      }

      const nextDueAt =
        patch.dueAt !== undefined
          ? isValidIsoDate(patch.dueAt)
            ? new Date(patch.dueAt).toISOString()
            : (() => {
                throw new Error('Please choose a valid date and time.');
              })()
          : current.dueAt;

      const nextWhy =
        patch.whyNote !== undefined
          ? sanitizePlainText(patch.whyNote, MAX_WHY_NOTE_LENGTH) || undefined
          : current.whyNote;

      const updated: Reminder = {
        ...current,
        ...patch,
        id: current.id,
        createdAt: current.createdAt,
        title: nextTitle,
        dueAt: nextDueAt,
        whyNote: nextWhy,
        repeat:
          patch.repeat && VALID_REPEATS.includes(patch.repeat) ? patch.repeat : current.repeat,
        category:
          patch.category && VALID_CATEGORIES.includes(patch.category)
            ? patch.category
            : current.category,
        status:
          patch.status && VALID_STATUSES.includes(patch.status) ? patch.status : current.status,
        updatedAt: new Date().toISOString(),
      };

      list[idx] = updated;
      saveReminders(list);
      return updated;
    },

    remove(id: string): boolean {
      const list = this.getAll();
      const filtered = list.filter((r) => r.id !== id);
      if (filtered.length === list.length) return false;
      saveReminders(filtered);
      return true;
    },

    addLog(entry: Omit<CompletionLogEntry, 'id' | 'completedAt'> & { completedAt?: string }): CompletionLogEntry {
      const title = sanitizePlainText(entry.title, MAX_TITLE_LENGTH);
      if (!title) {
        throw new Error('Log entry requires a reminder title.');
      }
      const completedAt = isValidIsoDate(entry.completedAt)
        ? new Date(entry.completedAt).toISOString()
        : new Date().toISOString();

      const item: CompletionLogEntry = {
        id: generateId('log'),
        reminderId: entry.reminderId,
        title,
        category: VALID_CATEGORIES.includes(entry.category) ? entry.category : 'other',
        whyNote: sanitizePlainText(entry.whyNote, MAX_WHY_NOTE_LENGTH) || undefined,
        completedAt,
        action: entry.action === 'not_done' ? 'not_done' : 'done',
        source: entry.source,
      };

      const existing = this.getLog();
      saveLog([item, ...existing]);
      return item;
    },

    getLog(): CompletionLogEntry[] {
      return readJsonArray(STORAGE_KEYS.LOG, normalizeLogEntry, 'history log');
    },

    clearHistory(): void {
      removeRaw(STORAGE_KEYS.LOG);
    },

    clearAll(): void {
      removeRaw(STORAGE_KEYS.REMINDERS);
      removeRaw(STORAGE_KEYS.LOG);
      removeRaw(STORAGE_KEYS.FIRED_KEYS);
    },

    resetEverything(): void {
      removeRaw(STORAGE_KEYS.REMINDERS);
      removeRaw(STORAGE_KEYS.LOG);
      removeRaw(STORAGE_KEYS.FIRED_KEYS);
      removeRaw(STORAGE_KEYS.SETTINGS);
      removeRaw(STORAGE_KEYS.ONBOARDING);
      removeRaw(STORAGE_KEYS.CHECKLISTS);
    },

    exportAll(): StorageExportPayload {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        reminders: this.getAll(),
        log: this.getLog(),
        settings: this.getSettings(),
        checklists: this.getChecklists(),
      };
    },

    applyImport(payload: StorageExportPayload): void {
      saveReminders(payload.reminders);
      saveLog(payload.log);
      this.saveSettings(payload.settings);
      if (payload.checklists) {
        this.saveChecklists(payload.checklists);
      }
      removeRaw(STORAGE_KEYS.FIRED_KEYS);
    },

    getSettings(): AppSettings {
      const raw = readRaw(STORAGE_KEYS.SETTINGS);
      if (!raw) return { ...DEFAULT_SETTINGS };
      try {
        return normalizeSettings(JSON.parse(raw));
      } catch {
        lastWarning = 'Saved settings looked damaged; defaults were restored.';
        return { ...DEFAULT_SETTINGS };
      }
    },

    saveSettings(settings: AppSettings): AppSettings {
      const normalized = normalizeSettings(settings);
      writeRaw(STORAGE_KEYS.SETTINGS, JSON.stringify(normalized));
      return normalized;
    },

    getChecklists(): ChecklistsConfig {
      const raw = readRaw(STORAGE_KEYS.CHECKLISTS);
      if (!raw) return createDefaultChecklists();
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          lastWarning = 'Saved checklists looked damaged; defaults were restored.';
          return createDefaultChecklists();
        }
        return normalizeChecklists(parsed);
      } catch {
        lastWarning = 'Saved checklists were unreadable; defaults were restored.';
        return createDefaultChecklists();
      }
    },

    saveChecklists(config: ChecklistsConfig): ChecklistsConfig {
      const normalized = normalizeChecklists(config);
      writeRaw(STORAGE_KEYS.CHECKLISTS, JSON.stringify(normalized));
      return normalized;
    },

    resetChecklists(): ChecklistsConfig {
      const defaults = createDefaultChecklists();
      writeRaw(STORAGE_KEYS.CHECKLISTS, JSON.stringify(defaults));
      return defaults;
    },

    getFiredKeys(): string[] {
      const raw = readRaw(STORAGE_KEYS.FIRED_KEYS);
      if (!raw) return [];
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((item): item is string => typeof item === 'string');
      } catch {
        return [];
      }
    },

    markFired(key: string): void {
      if (!key) return;
      const keys = this.getFiredKeys();
      if (keys.includes(key)) return;
      const next = [...keys, key].slice(-MAX_FIRED_KEYS);
      writeRaw(STORAGE_KEYS.FIRED_KEYS, JSON.stringify(next));
    },

    clearFired(): void {
      removeRaw(STORAGE_KEYS.FIRED_KEYS);
    },

    hasCompletedOnboarding(): boolean {
      return readRaw(STORAGE_KEYS.ONBOARDING) === 'true';
    },

    setCompletedOnboarding(done: boolean): void {
      writeRaw(STORAGE_KEYS.ONBOARDING, done ? 'true' : 'false');
    },

    consumeWarning(): string | null {
      const w = lastWarning;
      lastWarning = null;
      return w;
    },
  };
}

export const reminderStorage = createReminderStorage();
