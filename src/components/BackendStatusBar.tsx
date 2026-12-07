import React, { useState, useEffect } from 'react';
import { RefreshCw, Copy, Check, Server, ShieldCheck } from 'lucide-react';
import type { UserProfile, BackendSyncStatus } from '../types';
import { apiService } from '../services/apiService';

interface BackendStatusBarProps {
  user: UserProfile | null;
  onRefreshData?: () => void;
}

export const BackendStatusBar: React.FC<BackendStatusBarProps> = ({ user, onRefreshData }) => {
  const [status, setStatus] = useState<BackendSyncStatus>({
    state: 'connecting',
    latencyMs: 0,
    lastSyncedAt: null,
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    // Initial health check
    apiService.checkHealth().then(() => {});

    // Listen to status updates
    const unsubscribe = apiService.onSyncStatusChange((newStatus) => {
      setStatus(newStatus);
    });

    // Periodic health check every 15 seconds
    const interval = setInterval(() => {
      apiService.checkHealth().catch(() => {});
    }, 15000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  const handleManualSync = async () => {
    setIsSyncing(true);
    await apiService.checkHealth();
    if (onRefreshData) {
      await onRefreshData();
    }
    setTimeout(() => setIsSyncing(false), 500);
  };

  const handleCopyUserId = async () => {
    if (user?.id) {
      try {
        await navigator.clipboard.writeText(user.id);
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 2000);
      } catch {
        // Clipboard blocked or unavailable
      }
    }
  };

  const isOnline = status.state === 'connected';

  return (
    <div
      className="backend-status-strip"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 14px',
        background: isOnline
          ? 'linear-gradient(90deg, rgba(6, 182, 212, 0.08) 0%, rgba(139, 92, 246, 0.08) 100%)'
          : 'rgba(239, 68, 68, 0.08)',
        borderBottom: `1px solid ${isOnline ? 'rgba(6, 182, 212, 0.15)' : 'rgba(239, 68, 68, 0.2)'}`,
        fontSize: '11px',
        color: 'var(--text-secondary)',
        userSelect: 'none',
      }}
    >
      {/* Left: Backend Connection State */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: isOnline ? '#10b981' : '#f59e0b',
            boxShadow: isOnline ? '0 0 8px #10b981' : '0 0 8px #f59e0b',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Server size={12} color={isOnline ? '#06b6d4' : '#94a3b8'} />
          <span style={{ fontWeight: 600, color: isOnline ? '#e2e8f0' : '#f59e0b' }}>
            {isOnline ? 'Backend API (Port 3001)' : 'Offline Local Fallback'}
          </span>
          {isOnline && (
            <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
              • {status.latencyMs}ms
            </span>
          )}
        </div>
      </div>

      {/* Right: Active User ID & Sync Button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {user && (
          <button
            type="button"
            onClick={handleCopyUserId}
            title={`Your active partition User ID: ${user.id}. Click to copy.`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '12px',
              color: '#38bdf8',
              fontSize: '10px',
              fontFamily: 'monospace',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <ShieldCheck size={11} color="#38bdf8" />
            <span>{user.id}</span>
            {copiedId ? <Check size={10} color="#10b981" /> : <Copy size={10} />}
          </button>
        )}

        <button
          type="button"
          onClick={handleManualSync}
          disabled={isSyncing}
          title="Force sync data with backend server"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            padding: '2px',
          }}
        >
          <RefreshCw
            size={12}
            className={isSyncing ? 'spin-icon' : ''}
            style={{
              animation: isSyncing ? 'spin 0.8s linear infinite' : 'none',
              color: isSyncing ? '#06b6d4' : 'var(--text-muted)',
            }}
          />
        </button>
      </div>
    </div>
  );
};
