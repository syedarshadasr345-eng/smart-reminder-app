import React, { useState } from 'react';
import {
  X,
  User,
  LogOut,
  Copy,
  Check,
  ShieldCheck,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { UserProfile, ReminderItem, Place, UserSummaryPattern } from '../types';
import { audioService } from '../services/audioService';

interface UserAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  reminders: ReminderItem[];
  places: Place[];
  patterns: UserSummaryPattern[];
  onLogout: () => void;
  onSwitchUser: () => void;
}

export const UserAccountModal: React.FC<UserAccountModalProps> = ({
  isOpen,
  onClose,
  user,
  reminders,
  places,
  patterns,
  onLogout,
  onSwitchUser,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !user) return null;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopied(true);
      audioService.triggerHaptic('light');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked or unavailable
    }
  };

  const pendingCount = reminders.filter((r) => r.status !== 'completed').length;
  const completedCount = reminders.filter((r) => r.status === 'completed').length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #06b6d4, #8b5cf6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <User size={18} color="#fff" />
            </div>
            <div>
              <h3 className="modal-title">User Account & ID</h3>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Partitioned workspace & cloud identity
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* User Card */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            padding: '16px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            marginBottom: '16px',
          }}
        >
          <img
            src={user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.name}`}
            alt={user.name}
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '2px solid rgba(6, 182, 212, 0.5)',
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#f8fafc' }}>
              {user.name}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              {user.email}
            </div>

            {/* User ID Pill */}
            <div
              onClick={handleCopyId}
              title="Click to copy your unique User ID"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '3px 10px',
                background: 'rgba(6, 182, 212, 0.12)',
                border: '1px solid rgba(6, 182, 212, 0.3)',
                borderRadius: '12px',
                color: '#38bdf8',
                fontSize: '11px',
                fontFamily: 'monospace',
                cursor: 'pointer',
              }}
            >
              <ShieldCheck size={12} color="#38bdf8" />
              <span>{user.id}</span>
              {copied ? <Check size={11} color="#10b981" /> : <Copy size={11} />}
            </div>
          </div>
        </div>

        {/* Account Data Partition Stats */}
        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
            Partitioned Data for ID: {user.id}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
            <div
              style={{
                padding: '10px 4px',
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#06b6d4' }}>
                {pendingCount}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Pending</div>
            </div>

            <div
              style={{
                padding: '10px 4px',
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#10b981' }}>
                {completedCount}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Done</div>
            </div>

            <div
              style={{
                padding: '10px 4px',
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#38bdf8' }}>
                {places.length}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Places</div>
            </div>

            <div
              style={{
                padding: '10px 4px',
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#c084fc' }}>
                {patterns.length}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Habits</div>
            </div>
          </div>
        </div>

        {/* Security / Privacy notice */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '10px 12px',
            background: 'rgba(168, 85, 247, 0.08)',
            border: '1px solid rgba(168, 85, 247, 0.2)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '11px',
            color: '#cbd5e1',
            lineHeight: 1.4,
            marginBottom: '18px',
          }}
        >
          <Sparkles size={14} color="#c084fc" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>
            Every reminder is indexed with your unique <code>user_id</code>. When you log in on another device or switch users, only your personal reminders are delivered.
          </span>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="context-pill"
            style={{ flex: 1, justifyContent: 'center', padding: '10px' }}
            onClick={() => {
              onClose();
              onSwitchUser();
            }}
          >
            <RefreshCw size={14} />
            <span>Switch User</span>
          </button>

          <button
            type="button"
            className="context-pill"
            style={{
              flex: 1,
              justifyContent: 'center',
              padding: '10px',
              color: '#fda4af',
              borderColor: 'rgba(244, 63, 94, 0.3)',
            }}
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={14} />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
