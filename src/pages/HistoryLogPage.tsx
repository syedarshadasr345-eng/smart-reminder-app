import React from 'react';
import type { CompletionLogEntry } from '../types/reminder';

interface HistoryLogPageProps {
  logEntries: CompletionLogEntry[];
}

export const HistoryLogPage: React.FC<HistoryLogPageProps> = ({ logEntries }) => {
  return (
    <section aria-labelledby="log-heading">
      <div className="calm-card">
        <span className="pill-badge">Did I do it?</span>
        <h2 id="log-heading" className="section-heading">
          {logEntries.length === 0 ? 'No completed actions logged yet.' : `${logEntries.length} logged action(s)`}
        </h2>
        <p className="muted-text">
          This screen records the exact time each reminder was marked done so you never have to guess.
        </p>
      </div>
    </section>
  );
};
