import { describe, it, expect, beforeEach } from 'vitest';
import {
  createReminderStorage,
  DEFAULT_HOME_ITEMS,
  DEFAULT_LEAVING_ITEMS,
  DEFAULT_SETTINGS,
  MAX_CHECKLIST_ITEMS,
  MAX_CHECKLIST_ITEM_LENGTH,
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

  it('exports expected format including checklists and clears everything on reset', () => {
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
      clockStyle: 'analog',
      gestureHoldSeconds: 1.5,
    });

    const checklists = storage.getChecklists();
    checklists.leaving.push({ id: 'custom_1', text: 'Umbrella' });
    storage.saveChecklists(checklists);

    const exported = storage.exportAll();
    expect(exported.version).toBe(1);
    expect(exported.reminders).toHaveLength(1);
    expect(exported.log).toHaveLength(1);
    expect(exported.settings.clockStyle).toBe('analog');
    expect(exported.settings.gestureHoldSeconds).toBe(1.5);
    expect(exported.checklists?.leaving.some((c) => c.text === 'Umbrella')).toBe(true);

    storage.resetEverything();
    expect(storage.getAll()).toHaveLength(0);
    expect(storage.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(storage.getChecklists().leaving).toHaveLength(DEFAULT_LEAVING_ITEMS.length);
  });

  it('enforces checklist limits, duplicates, and corrupted checklist fallback', () => {
    const defaults = storage.getChecklists();
    expect(defaults.leaving.map((i) => i.text)).toEqual(DEFAULT_LEAVING_ITEMS);
    expect(defaults.home.map((i) => i.text)).toEqual(DEFAULT_HOME_ITEMS);

    // Over 12 items, duplicates, and >60 chars are normalized safely
    const many = Array.from({ length: 15 }, (_, i) => ({
      id: `id_${i}`,
      text: `Item_${i}_${'X'.repeat(MAX_CHECKLIST_ITEM_LENGTH + 10)}`,
    }));
    many.unshift({ id: 'dup', text: many[0].text.toLowerCase() });

    const saved = storage.saveChecklists({
      leaving: many,
      home: defaults.home,
      includeTodayMedicinesInLeaving: false,
    });
    expect(saved.leaving).toHaveLength(MAX_CHECKLIST_ITEMS);
    expect(saved.leaving[0].text.length).toBeLessThanOrEqual(MAX_CHECKLIST_ITEM_LENGTH);
    expect(saved.includeTodayMedicinesInLeaving).toBe(false);

    // Corrupted JSON falls back cleanly
    memory.setItem('kr_checklists_v1', '{broken-json');
    const recovered = storage.getChecklists();
    expect(recovered.leaving).toHaveLength(DEFAULT_LEAVING_ITEMS.length);
    expect(storage.consumeWarning()).toContain('checklists');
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
      clockStyle: 'sundial',
      cameraGesturesEnabled: 'maybe',
      gestureHoldSeconds: 99,
    });

    expect(normalized).toEqual({
      ...DEFAULT_SETTINGS,
      voiceEnabled: false,
    });
  });

  it('validates import JSON strictly (including checklists)', () => {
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
      log: [],
      settings: { themeMode: 'system', textSize: 'large', clockStyle: 'digital' },
      checklists: {
        leaving: [{ id: 'l1', text: 'Keys' }],
        home: [{ id: 'h1', text: 'Lock the door' }],
        includeTodayMedicinesInLeaving: true,
      },
    });

    const okRes = parseAndValidateImport(validExport);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      storage.applyImport(okRes.payload);
      expect(storage.getChecklists().leaving).toHaveLength(1);
      expect(storage.getSettings().clockStyle).toBe('digital');
    }

    // Rejects invalid checklists in import
    const badChecklistImport = JSON.stringify({
      reminders: [],
      log: [],
      checklists: { leaving: 'bad', home: [] },
    });
    expect(parseAndValidateImport(badChecklistImport).ok).toBe(false);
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
