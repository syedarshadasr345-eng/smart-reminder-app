import React, { useState } from 'react';
import {
  X,
  RotateCcw,
  MapPin,
  Plus,
  Trash2,
  Download,
  Upload,
  Vibrate,
  Volume2,
  CheckCircle2,
  Bell,
  AlertCircle,
} from 'lucide-react';
import type { AppSettings, Place } from '../types';
import { audioService } from '../services/audioService';
import { storageService } from '../services/storageService';
import { triggerEngine } from '../services/triggerEngine';
import type { BrowserNotificationPermission } from '../services/triggerEngine';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  settings: AppSettings;
  places: Place[];
  onUpdateSettings: (newSettings: AppSettings) => void;
  onResetData: () => void;
  onAddPlace?: (place: Place) => void;
  onDeletePlace?: (placeId: string) => void;
  onDataImported?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  userId,
  settings,
  places,
  onUpdateSettings,
  onResetData,
  onAddPlace,
  onDeletePlace,
  onDataImported,
}) => {
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [newPlaceName, setNewPlaceName] = useState('');
  const [newPlaceRadius, setNewPlaceRadius] = useState('100');
  const [newPlaceType, setNewPlaceType] = useState<Place['type']>('custom');
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState('');
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationPermission>(() =>
    triggerEngine.getBrowserNotificationPermission()
  );

  if (!isOpen) return null;

  const handleRequestNotifications = async () => {
    audioService.triggerHaptic('light');
    const res = await triggerEngine.requestBrowserNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      triggerEngine.sendBrowserNotification(
        'Smart Reminder Alerts Enabled',
        'You will now receive browser notifications for scheduled reminders.'
      );
      setCopiedNotification('Browser notifications enabled!');
      setTimeout(() => setCopiedNotification(''), 3000);
    }
  };

  const handleCreatePlace = (e: React.FormEvent) => {
    e.preventDefault();
    setPlaceError(null);
    if (!newPlaceName.trim()) {
      setPlaceError('Please enter a name for the saved place.');
      return;
    }
    const radius = parseInt(newPlaceRadius, 10);
    if (Number.isNaN(radius) || radius < 50 || radius > 1000) {
      setPlaceError('Radius must be between 50 and 1000 meters.');
      return;
    }
    if (!onAddPlace) return;

    audioService.triggerHaptic('success');
    const newPlace: Place = {
      id: `place-custom-${Date.now()}`,
      name: newPlaceName.trim(),
      type: newPlaceType,
      latitude: 37.7749 + (Math.random() - 0.5) * 0.05,
      longitude: -122.4194 + (Math.random() - 0.5) * 0.05,
      radius_meters: radius,
      icon: 'map-pin',
    };

    onAddPlace(newPlace);
    setNewPlaceName('');
    setShowAddPlace(false);
  };

  const handleExportData = async () => {
    audioService.triggerHaptic('light');
    setSettingsError(null);
    try {
      const backupJson = storageService.exportBackup(userId);
      await navigator.clipboard.writeText(backupJson);
      setCopiedNotification('Backup JSON copied to clipboard!');
      setTimeout(() => setCopiedNotification(''), 3000);
    } catch {
      setSettingsError('Could not copy to clipboard. Check browser clipboard permissions.');
    }
  };

  const handleImportData = () => {
    setSettingsError(null);
    if (!importText.trim()) {
      setSettingsError('Please paste your backup JSON before restoring.');
      return;
    }
    const success = storageService.importBackup(importText.trim(), userId);
    if (success) {
      audioService.triggerHaptic('success');
      setCopiedNotification('Backup restored successfully!');
      setShowImportBox(false);
      setImportText('');
      if (onDataImported) onDataImported();
      setTimeout(() => setCopiedNotification(''), 3000);
    } else {
      audioService.triggerHaptic('alert');
      setSettingsError('Invalid backup JSON format. Please check and try again.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Settings & Preferences</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {copiedNotification && (
          <div className="copied-toast" style={{ marginBottom: '12px' }}>
            <CheckCircle2 size={13} />
            <span>{copiedNotification}</span>
          </div>
        )}

        {settingsError && (
          <div className="inline-form-error" role="alert" style={{ marginBottom: '12px' }}>
            <AlertCircle size={14} />
            <span>{settingsError}</span>
          </div>
        )}

        {/* Browser Push Notification Permission */}
        <div className="setting-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bell size={16} color="#10b981" />
            <div>
              <div className="setting-label">Browser Notifications</div>
              <div className="setting-desc">
                {notifPermission === 'granted'
                  ? 'Allowed — alerts will appear even when tab is minimized'
                  : notifPermission === 'denied'
                  ? 'Blocked in browser settings (in-app toast & chimes still work)'
                  : notifPermission === 'unsupported'
                  ? 'Not supported in this browser (in-app toast & chimes active)'
                  : 'Allow desktop/mobile notifications for scheduled alerts'}
              </div>
            </div>
          </div>
          {notifPermission === 'default' ? (
            <button
              type="button"
              className="context-pill"
              style={{ fontSize: '11px', color: '#34d399', borderColor: 'rgba(16,185,129,0.4)' }}
              onClick={handleRequestNotifications}
            >
              Enable
            </button>
          ) : (
            <span style={{ fontSize: '11px', fontWeight: 600, color: notifPermission === 'granted' ? '#34d399' : '#f59e0b' }}>
              {notifPermission === 'granted' ? 'Enabled' : notifPermission === 'denied' ? 'Blocked' : 'In-App'}
            </span>
          )}
        </div>

        {/* Quiet Hours */}
        <div className="setting-row">
          <div>
            <div className="setting-label">Quiet Hours (Batch Non-Urgent)</div>
            <div className="setting-desc">Suppress non-urgent alerts during rest time</div>
          </div>
          <input
            type="checkbox"
            checked={settings.quiet_hours_enabled}
            onChange={(e) => {
              audioService.triggerHaptic('light');
              onUpdateSettings({ ...settings, quiet_hours_enabled: e.target.checked });
            }}
          />
        </div>

        {settings.quiet_hours_enabled && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', padding: '4px 0 12px' }}>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Quiet Start:
              </div>
              <input
                type="time"
                className="setting-input"
                style={{ width: '100%' }}
                value={settings.quiet_hours_start}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, quiet_hours_start: e.target.value })
                }
              />
            </div>

            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Quiet End:
              </div>
              <input
                type="time"
                className="setting-input"
                style={{ width: '100%' }}
                value={settings.quiet_hours_end}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, quiet_hours_end: e.target.value })
                }
              />
            </div>
          </div>
        )}

        {/* Morning Briefing Time */}
        <div className="setting-row">
          <div>
            <div className="setting-label">Morning Departure Brief</div>
            <div className="setting-desc">Time when batched digest is delivered</div>
          </div>
          <input
            type="time"
            className="setting-input"
            value={settings.morning_brief_time}
            onChange={(e) =>
              onUpdateSettings({ ...settings, morning_brief_time: e.target.value })
            }
          />
        </div>

        {/* Tactile Audio Chimes */}
        <div className="setting-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Volume2 size={16} color="#818cf8" />
            <div>
              <div className="setting-label">Tactile Audio Chimes</div>
              <div className="setting-desc">Synthesized tones for completions and alerts</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.sound_enabled}
            onChange={(e) => {
              audioService.triggerHaptic('light');
              onUpdateSettings({ ...settings, sound_enabled: e.target.checked });
            }}
          />
        </div>

        {/* Haptic Feedback */}
        <div className="setting-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Vibrate size={16} color="#c084fc" />
            <div>
              <div className="setting-label">Haptic Vibration Feedback</div>
              <div className="setting-desc">Subtle tactile pulses on tap, swipe, and alert</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.haptic_enabled !== false}
            onChange={(e) => {
              audioService.triggerHaptic('light');
              onUpdateSettings({ ...settings, haptic_enabled: e.target.checked });
            }}
          />
        </div>

        {/* Geofence Places Manager */}
        <div style={{ marginTop: '16px', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Registered Geofence Anchors ({places.length})
            </div>
            {onAddPlace && (
              <button
                type="button"
                className="context-pill"
                style={{ fontSize: '11px', background: 'rgba(16,185,129,0.15)', color: '#34d399', borderColor: 'rgba(16,185,129,0.4)' }}
                onClick={() => setShowAddPlace(!showAddPlace)}
              >
                <Plus size={12} />
                <span>{showAddPlace ? 'Cancel' : 'Add Place'}</span>
              </button>
            )}
          </div>

          {/* Add New Place Form */}
          {showAddPlace && (
            <form onSubmit={handleCreatePlace} noValidate style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {placeError && (
                  <div className="inline-form-error" role="alert">
                    <AlertCircle size={13} />
                    <span>{placeError}</span>
                  </div>
                )}
                <input
                  type="text"
                  className="setting-input"
                  placeholder="Place Name (e.g. Grandma's House, Library)"
                  value={newPlaceName}
                  onChange={(e) => {
                    setNewPlaceName(e.target.value);
                    if (placeError) setPlaceError(null);
                  }}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <select
                    className="setting-input"
                    value={newPlaceType}
                    onChange={(e) => setNewPlaceType(e.target.value as Place['type'])}
                  >
                    <option value="custom">Custom Place</option>
                    <option value="home">Home</option>
                    <option value="office">Office</option>
                    <option value="gym">Gym</option>
                    <option value="market">Market</option>
                  </select>
                  <input
                    type="number"
                    className="setting-input"
                    placeholder="Radius (m)"
                    value={newPlaceRadius}
                    onChange={(e) => setNewPlaceRadius(e.target.value)}
                    min={50}
                    max={1000}
                  />
                </div>
                <button
                  type="submit"
                  className="submit-capture-btn"
                  style={{ width: '100%', height: '36px' }}
                >
                  Save Geofence
                </button>
              </div>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {places.map((place) => (
              <div
                key={place.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  background: 'rgba(255, 255, 255, 0.03)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin size={13} color="#34d399" />
                  <span style={{ fontWeight: 500 }}>{place.name}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                    ({place.type})
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                    {place.radius_meters}m radius
                  </span>
                  {onDeletePlace && places.length > 2 && (
                    <button
                      type="button"
                      className="icon-btn-subtle"
                      onClick={() => onDeletePlace(place.id)}
                      title="Delete place"
                    >
                      <Trash2 size={13} color="#f43f5e" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Data Backup & Restore */}
        <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Data Backup & Restore
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              className="context-pill"
              style={{ justifyContent: 'center', padding: '8px' }}
              onClick={handleExportData}
            >
              <Download size={13} />
              <span>Copy Backup</span>
            </button>

            <button
              type="button"
              className="context-pill"
              style={{ justifyContent: 'center', padding: '8px' }}
              onClick={() => setShowImportBox(!showImportBox)}
            >
              <Upload size={13} />
              <span>{showImportBox ? 'Close' : 'Import'}</span>
            </button>
          </div>

          {showImportBox && (
            <div style={{ marginTop: '8px' }}>
              <textarea
                className="setting-input"
                style={{ width: '100%', height: '80px', fontSize: '11px', fontFamily: 'monospace' }}
                placeholder="Paste backup JSON here..."
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
              <button
                type="button"
                className="submit-capture-btn"
                style={{ width: '100%', height: '34px', marginTop: '6px' }}
                onClick={handleImportData}
              >
                Restore from Backup
              </button>
            </div>
          )}
        </div>

        {/* Reset Demo Data */}
        <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
          <button
            type="button"
            className="context-pill"
            style={{ width: '100%', justifyContent: 'center', padding: '10px', color: '#fda4af', borderColor: 'rgba(244, 63, 94, 0.3)' }}
            onClick={() => {
              if (confirm('Reset demo data to initial defaults?')) {
                onResetData();
                onClose();
              }
            }}
          >
            <RotateCcw size={13} />
            <span>Reset to Initial Demo State</span>
          </button>
        </div>
      </div>
    </div>
  );
};
