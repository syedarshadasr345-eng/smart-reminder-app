import { describe, it, expect, beforeEach } from 'vitest';
import {
  createReminderStorage,
  DEFAULT_SETTINGS,
  MAX_TITLE_LENGTH,
  MAX_WHY_NOTE_LENGTH,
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

  it('records completion log entries, exports all data, and clears reminder data', () => {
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

    storage.saveSettings({ ...DEFAULT_SETTINGS, darkMode: true, defaultSnoozeMinutes: 15 });

    const exported = storage.exportAll();
    expect(exported.version).toBe(1);
    expect(exported.reminders).toHaveLength(1);
    expect(exported.log).toHaveLength(1);
    expect(exported.settings.darkMode).toBe(true);
    expect(exported.settings.defaultSnoozeMinutes).toBe(15);

    storage.clearAll();
    expect(storage.getAll()).toHaveLength(0);
    expect(storage.getLog()).toHaveLength(0);
    // Settings stay intact across clearAll unless user changes them
    expect(storage.getSettings().darkMode).toBe(true);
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

    // Partially corrupted array keeps valid items and skips damaged ones
    memory.setItem(
      'kr_reminders_v1',
      JSON.stringify([
        { id: 'bad-1', title: '' },
        { id: 'good-1', title: 'Drink water', dueAt: '2026-12-16T10:00:00.000Z' },
      ])
    );

    const loaded = storage.getAll();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].title).toBe('Drink water');
    expect(storage.consumeWarning()).toContain('Skipped 1 damaged');
  });
});
