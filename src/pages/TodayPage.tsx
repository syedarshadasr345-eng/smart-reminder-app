import React from 'react';
import type { Reminder } from '../types/reminder';

interface TodayPageProps {
  reminders: Reminder[];
}

export const TodayPage: React.FC<TodayPageProps> = ({ reminders }) => {
  const pending = reminders.filter((r) => r.status !== 'done');

  return (
    <section aria-labelledby="today-heading">
      <div className="calm-card">
        <span className="pill-badge">Today</span>
        <h2 id="today-heading" className="section-heading">
          {pending.length === 0 ? 'Nothing planned. Enjoy your day.' : `${pending.length} reminder(s) waiting`}
        </h2>
        <p className="muted-text">
          All reminders are stored safely on this device. Next step: quick-add and reminder management.
        </p>
      </div>
    </section>
  );
};
