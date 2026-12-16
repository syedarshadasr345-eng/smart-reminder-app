import type {
  AppSettings,
  CompletionLogEntry,
  NewReminderInput,
  Reminder,
  ReminderCategory,
  ReminderStatus,
  RepeatRule,
  StorageExportPayload,
  TextSize,
} from '../types/reminder';

export const MAX_TITLE_LENGTH = 160;
export const MAX_WHY_NOTE_LENGTH = 240;
export const MAX_LOG_ENTRIES = 500;
export const MAX_FIRED_KEYS = 300;

const STORAGE_KEYS = {
  REMINDERS: 'kr_reminders_v1',
  LOG: 'kr_completion_log_v1',
  SETTINGS: 'kr_settings_v1',
  FIRED_KEYS: 'kr_fired_keys_v1',
  ONBOARDING: 'kr_onboarding_done_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  defaultSnoozeMinutes: 10,
  soundEnabled: true,
  voiceEnabled: true,
  textSize: 'normal',
  darkMode: false,
};

const VALID_REPEATS: readonly RepeatRule[] = ['none', 'daily', 'weekly'];
const VALID_CATEGORIES: readonly ReminderCategory[] = ['medicine', 'meal', 'keys', 'other'];
const VALID_STATUSES: readonly ReminderStatus[] = ['pending', 'snoozed', 'done'];
const VALID_TEXT_SIZES: readonly TextSize[] = ['normal', 'large', 'xlarge'];

function sanitizeText(value: unknown, maxLength: number): string {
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

  const title = sanitizeText(obj.title, MAX_TITLE_LENGTH);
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

function normalizeLogEntry(raw: unknown): CompletionLogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const title = sanitizeText(obj.title, MAX_TITLE_LENGTH);
  if (!title || !isValidIsoDate(obj.completedAt)) return null;

  const category: ReminderCategory = VALID_CATEGORIES.includes(obj.category as ReminderCategory)
    ? (obj.category as ReminderCategory)
    : 'other';
  const action: 'done' | 'not_done' = obj.action === 'not_done' ? 'not_done' : 'done';
  const whyNote = sanitizeText(obj.whyNote, MAX_WHY_NOTE_LENGTH);

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 80) : generateId('log'),
    reminderId: typeof obj.reminderId === 'string' && obj.reminderId.trim() ? obj.reminderId.slice(0, 80) : 'unknown',
    title,
    category,
    whyNote: whyNote || undefined,
    completedAt: new Date(obj.completedAt).toISOString(),
    action,
  };
}

function normalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;

  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const snoozeNum = Number(obj.defaultSnoozeMinutes);

  return {
    quietHoursEnabled: Boolean(obj.quietHoursEnabled),
    quietStart:
      typeof obj.quietStart === 'string' && timePattern.test(obj.quietStart)
        ? obj.quietStart
        : DEFAULT_SETTINGS.quietStart,
    quietEnd:
      typeof obj.quietEnd === 'string' && timePattern.test(obj.quietEnd)
        ? obj.quietEnd
        : DEFAULT_SETTINGS.quietEnd,
    defaultSnoozeMinutes:
      Number.isFinite(snoozeNum) && snoozeNum >= 1 && snoozeNum <= 120
        ? Math.round(snoozeNum)
        : DEFAULT_SETTINGS.defaultSnoozeMinutes,
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    voiceEnabled: typeof obj.voiceEnabled === 'boolean' ? obj.voiceEnabled : DEFAULT_SETTINGS.voiceEnabled,
    textSize: VALID_TEXT_SIZES.includes(obj.textSize as TextSize)
      ? (obj.textSize as TextSize)
      : DEFAULT_SETTINGS.textSize,
    darkMode: Boolean(obj.darkMode),
  };
}

export interface ReminderStorage {
  getAll(): Reminder[];
  add(input: NewReminderInput): Reminder;
  update(id: string, patch: Partial<Omit<Reminder, 'id' | 'createdAt'>>): Reminder | null;
  remove(id: string): boolean;
  addLog(entry: Omit<CompletionLogEntry, 'id' | 'completedAt'> & { completedAt?: string }): CompletionLogEntry;
  getLog(): CompletionLogEntry[];
  clearAll(): void;
  exportAll(): StorageExportPayload;
  getSettings(): AppSettings;
  saveSettings(settings: AppSettings): AppSettings;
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
      const title = sanitizeText(input.title, MAX_TITLE_LENGTH);
      if (!title) {
        throw new Error('Please enter what you want to be reminded about.');
      }
      if (!isValidIsoDate(input.dueAt)) {
        throw new Error('Please choose a valid date and time.');
      }

      const whyNote = sanitizeText(input.whyNote, MAX_WHY_NOTE_LENGTH);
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
        patch.title !== undefined ? sanitizeText(patch.title, MAX_TITLE_LENGTH) : current.title;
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
          ? sanitizeText(patch.whyNote, MAX_WHY_NOTE_LENGTH) || undefined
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
      const title = sanitizeText(entry.title, MAX_TITLE_LENGTH);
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
        whyNote: sanitizeText(entry.whyNote, MAX_WHY_NOTE_LENGTH) || undefined,
        completedAt,
        action: entry.action === 'not_done' ? 'not_done' : 'done',
      };

      const existing = this.getLog();
      saveLog([item, ...existing]);
      return item;
    },

    getLog(): CompletionLogEntry[] {
      return readJsonArray(STORAGE_KEYS.LOG, normalizeLogEntry, 'history log');
    },

    clearAll(): void {
      removeRaw(STORAGE_KEYS.REMINDERS);
      removeRaw(STORAGE_KEYS.LOG);
      removeRaw(STORAGE_KEYS.FIRED_KEYS);
    },

    exportAll(): StorageExportPayload {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        reminders: this.getAll(),
        log: this.getLog(),
        settings: this.getSettings(),
      };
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
