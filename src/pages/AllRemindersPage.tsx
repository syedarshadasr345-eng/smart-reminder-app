import React, { useMemo, useState } from 'react';
import { ReminderCard } from '../components/ReminderCard';
import type { Reminder, ReminderCategory } from '../types/reminder';

interface AllRemindersPageProps {
  reminders: Reminder[];
  now: Date;
  onEdit: (reminder: Reminder) => void;
  onRequestDelete: (reminder: Reminder) => void;
  onOpenAdd: () => void;
}

const FILTERS: Array<{ id: 'all' | ReminderCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'medicine', label: 'Medicine' },
  { id: 'meal', label: 'Meals' },
  { id: 'keys', label: 'Keys' },
  { id: 'other', label: 'Other' },
];

export const AllRemindersPage: React.FC<AllRemindersPageProps> = ({
  reminders,
  now,
  onEdit,
  onRequestDelete,
  onOpenAdd,
}) => {
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReminderCategory>('all');

  const pendingSorted = useMemo(() => {
    return reminders
      .filter((r) => r.status !== 'done')
      .slice()
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [reminders]);

  const filtered = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return pendingSorted.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!query) return true;
      const inTitle = item.title.toLowerCase().includes(query);
      const inNote = item.whyNote?.toLowerCase().includes(query) ?? false;
      return inTitle || inNote;
    });
  }, [pendingSorted, searchText, categoryFilter]);

  return (
    <section aria-labelledby="all-heading" className="page-stack">
      <div className="page-top-row">
        <div>
          <h2 id="all-heading" className="section-heading">
            All reminders
          </h2>
          <p className="muted-text">
            {pendingSorted.length === 0
              ? 'No pending reminders'
              : `${pendingSorted.length} pending reminder${pendingSorted.length === 1 ? '' : 's'}`}
          </p>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={onOpenAdd}
          aria-label="Add a new reminder"
        >
          + Add
        </button>
      </div>

      {pendingSorted.length > 0 && (
        <div className="calm-card controls-card">
          <div className="search-wrap">
            <label htmlFor="all-search-input" className="sr-only">
              Search reminders
            </label>
            <input
              id="all-search-input"
              type="search"
              inputMode="search"
              autoComplete="off"
              className="text-input search-input"
              placeholder="Search reminders or notes..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

          <div className="filter-pills-row" role="group" aria-label="Filter by category">
            {FILTERS.map((f) => {
              const active = categoryFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`filter-pill${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(f.id)}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {pendingSorted.length === 0 ? (
        <div className="calm-card empty-card">
          <p className="empty-title">No reminders yet. Tap + to add one.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="calm-card empty-card">
          <p className="empty-title">Nothing matches your search.</p>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setSearchText('');
              setCategoryFilter('all');
            }}
          >
            Clear search and filters
          </button>
        </div>
      ) : (
        <div className="reminder-list-stack">
          {filtered.map((item) => (
            <ReminderCard
              key={item.id}
              reminder={item}
              now={now}
              onEdit={onEdit}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </div>
      )}
    </section>
  );
};
