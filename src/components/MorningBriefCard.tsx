import React, { useState } from 'react';
import { Sun, CheckCircle2, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { ReminderItem } from '../types';

interface MorningBriefCardProps {
  userName?: string;
  reminders: ReminderItem[];
  onCompleteItem: (id: string) => void;
  onDismissBrief?: () => void;
}

export const MorningBriefCard: React.FC<MorningBriefCardProps> = ({
  userName = 'Syed Arshad',
  reminders,
  onCompleteItem,
  onDismissBrief,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good Morning,' : hour < 17 ? 'Good Afternoon,' : 'Good Evening,';

  const pendingItems = reminders.filter((r) => r.status === 'pending');

  return (
    <div className="hero-greeting-card" id="hero-greeting-banner">
      {/* Background illustration */}
      <div className="hero-banner-image" />
      <div className="hero-overlay-gradient" />

      {/* Main Hero Header Content */}
      <div className="hero-content">
        <div className="hero-top-row">
          <div className="hero-greeting-col">
            <div className="hero-greeting-title">
              <Sun size={20} className="hero-sun-icon" />
              <span>{greeting}</span>
            </div>
            <h2 className="hero-user-name">{userName} 👋</h2>
            <p className="hero-quote-text">
              Stay consistent. Your future self will thank you!
            </p>
          </div>

          <div className="hero-badge-col">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div className="hero-status-pill">
                <span>You're doing great! 💚</span>
              </div>
              {onDismissBrief && (
                <button
                  type="button"
                  className="hero-expand-toggle"
                  onClick={onDismissBrief}
                  title="Hide greeting card"
                  aria-label="Dismiss briefing"
                  style={{ padding: '4px 6px' }}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            {pendingItems.length > 0 && (
              <button
                type="button"
                className="hero-expand-toggle"
                onClick={() => setIsExpanded(!isExpanded)}
                title="View batched morning reminders"
              >
                <span>{pendingItems.length} task{pendingItems.length > 1 ? 's' : ''}</span>
                {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            )}
          </div>
        </div>

        {/* Expandable Batched Morning Digest Items */}
        {isExpanded && pendingItems.length > 0 && (
          <div className="hero-batched-list">
            <div className="hero-batched-header">
              <span>Today's Focus Items:</span>
            </div>
            <div className="hero-items-scroller">
              {pendingItems.slice(0, 4).map((item) => (
                <div key={item.id} className="hero-brief-item">
                  <button
                    type="button"
                    className="hero-item-check-btn"
                    onClick={() => onCompleteItem(item.id)}
                    title="Mark done"
                  >
                    <CheckCircle2 size={14} />
                  </button>
                  <span className="hero-item-label">{item.parsed_action}</span>
                  {item.trigger_config?.time_label && (
                    <span className="hero-item-time">
                      {item.trigger_config.time_label}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

