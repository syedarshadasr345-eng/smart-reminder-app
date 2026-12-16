import { describe, it, expect, beforeEach } from 'vitest';
import {
  createReminderStorage,
  DEFAULT_SETTINGS,
  MAX_TITLE_LENGTH,
  MAX_WHY_NOTE_LENGTH,
  normalizeSettings,
  parseAndValidateImport,
  type ReminderStorage,
} from './reminderStorage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('reminderStorage', () => {
  let memory: Storage;
  let storage: ReminderStorage;

  beforeEach(() => {
    memory = createMemoryStorage();
    storage = createReminderStorage(memory);
  });

  it('adds, reads, updates, and removes reminders', () => {
    const due = new Date('2026-12-16T14:30:00.000Z').toISOString();
    const created = storage.add({
      title: 'Take morning tablet',
      dueAt: due,
      repeat: 'daily',
      category: 'medicine',
      whyNote: 'Take after breakfast',
    });

    expect(created.id).toBeTruthy();
    expect(created.status).toBe('pending');
    expect(storage.getAll()).toHaveLength(1);

    const updated = storage.update(created.id, {
      title: 'Take morning & evening tablet',
      status: 'done',
    });
    expect(updated?.title).toBe('Take morning & evening tablet');
    expect(updated?.status).toBe('done');
    expect(storage.getAll()[0].status).toBe('done');

    const removed = storage.remove(created.id);
    expect(removed).toBe(true);
    expect(storage.getAll()).toHaveLength(0);
    expect(storage.remove('missing-id')).toBe(false);
  });

  it('validates and clamps input lengths cleanly', () => {
    const due = new Date('2026-12-16T14:30:00.000Z').toISOString();

    expect(() => storage.add({ title: '   ', dueAt: due })).toThrow();
    expect(() => storage.add({ title: 'Test', dueAt: 'not-a-date' })).toThrow();

    const longTitle = 'A'.repeat(MAX_TITLE_LENGTH + 40);
    const longNote = 'B'.repeat(MAX_WHY_NOTE_LENGTH + 40);

    const saved = storage.add({
      title: longTitle,
      dueAt: due,
      whyNote: longNote,
    });

    expect(saved.title).toHaveLength(MAX_TITLE_LENGTH);
    expect(saved.whyNote).toHaveLength(MAX_WHY_NOTE_LENGTH);
  });

  it('exports expected format and clears data cleanly', () => {
    const due = new Date('2026-12-16T14:30:00.000Z').toISOString();
    const item = storage.add({
      title: 'Lock front door',
      dueAt: due,
      category: 'keys',
    });

    storage.addLog({
      reminderId: item.id,
      title: item.title,
      category: item.category,
      action: 'done',
    });

    storage.saveSettings({
      ...DEFAULT_SETTINGS,
      themeMode: 'dark',
      defaultSnoozeMinutes: 15,
      vibrationEnabled: false,
      reduceMotionMode: 'on',
    });

    const exported = storage.exportAll();
    expect(exported.version).toBe(1);
    expect(typeof exported.exportedAt).toBe('string');
    expect(exported.reminders).toHaveLength(1);
    expect(exported.log).toHaveLength(1);
    expect(exported.settings.themeMode).toBe('dark');
    expect(exported.settings.defaultSnoozeMinutes).toBe(15);
    expect(exported.settings.vibrationEnabled).toBe(false);
    expect(exported.settings.reduceMotionMode).toBe('on');

    storage.clearHistory();
    expect(storage.getLog()).toHaveLength(0);
    expect(storage.getAll()).toHaveLength(1);

    storage.resetEverything();
    expect(storage.getAll()).toHaveLength(0);
    expect(storage.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(storage.hasCompletedOnboarding()).toBe(false);
  });

  it('validates settings and falls back to safe defaults for invalid fields', () => {
    const normalized = normalizeSettings({
      quietHoursEnabled: 'yes',
      quietStart: '99:99',
      quietEnd: '07:00',
      defaultSnoozeMinutes: -5,
      soundEnabled: 'invalid',
      voiceEnabled: false,
      vibrationEnabled: 'nope',
      textSize: 'huge',
      themeMode: 'neon',
      reduceMotionMode: 'always',
    });

    expect(normalized).toEqual({
      ...DEFAULT_SETTINGS,
      voiceEnabled: false,
    });
  });

  it('validates import JSON strictly (valid, corrupt, oversized, wrong types)', () => {
    const validExport = JSON.stringify({
      version: 1,
      exportedAt: '2026-12-16T10:00:00.000Z',
      reminders: [
        {
          id: 'rem_1',
          title: 'Take tablet',
          dueAt: '2026-12-16T14:00:00.000Z',
          repeat: 'daily',
          category: 'medicine',
          status: 'pending',
        },
      ],
      log: [
        {
          id: 'log_1',
          reminderId: 'rem_1',
          title: 'Take tablet',
          category: 'medicine',
          completedAt: '2026-12-15T14:00:00.000Z',
          action: 'done',
        },
      ],
      settings: { themeMode: 'system', textSize: 'large' },
    });

    const okRes = parseAndValidateImport(validExport);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.preview).toEqual({ reminderCount: 1, logCount: 1 });
      storage.applyImport(okRes.payload);
      expect(storage.getAll()).toHaveLength(1);
      expect(storage.getLog()).toHaveLength(1);
      expect(storage.getSettings().themeMode).toBe('system');
      expect(storage.getSettings().textSize).toBe('large');
    }

    expect(parseAndValidateImport('{bad json').ok).toBe(false);
    expect(parseAndValidateImport('[]').ok).toBe(false);
    expect(parseAndValidateImport('{"reminders":"not-array","log":[]}').ok).toBe(false);
    expect(
      parseAndValidateImport(
        JSON.stringify({
          reminders: [{ id: '1', title: 'Bad repeat', dueAt: '2026-12-16T14:00:00.000Z', repeat: 'hourly' }],
          log: [],
        })
      ).ok
    ).toBe(false);
    expect(parseAndValidateImport('x'.repeat(2_000_005)).ok).toBe(false);
  });

  it('recovers gracefully from corrupted localStorage data without crashing', () => {
    memory.setItem('kr_reminders_v1', '{broken-json!!!');
    memory.setItem('kr_completion_log_v1', JSON.stringify({ notAnArray: true }));
    memory.setItem('kr_settings_v1', 'corrupted-settings');

    expect(storage.getAll()).toEqual([]);
    expect(storage.consumeWarning()).toContain('reminders');

    expect(storage.getLog()).toEqual([]);
    expect(storage.consumeWarning()).toContain('history log');

    expect(storage.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(storage.consumeWarning()).toContain('settings');
  });
});
