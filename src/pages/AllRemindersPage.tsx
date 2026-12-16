import React from 'react';
import type { Reminder } from '../types/reminder';

interface AllRemindersPageProps {
  reminders: Reminder[];
}

export const AllRemindersPage: React.FC<AllRemindersPageProps> = ({ reminders }) => {
  return (
    <section aria-labelledby="all-heading">
      <div className="calm-card">
        <span className="pill-badge">All reminders</span>
        <h2 id="all-heading" className="section-heading">
          {reminders.length === 0 ? 'No reminders saved yet.' : `${reminders.length} saved reminder(s)`}
        </h2>
        <p className="muted-text">
          You will be able to add, edit, and remove reminders here in the next step.
        </p>
      </div>
    </section>
  );
};
