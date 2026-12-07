import React, { useState } from 'react';
import {
  Radio,
  MapPin,
  Home,
  Sliders,
  ChevronDown,
  ChevronUp,
  Clock,
  Calendar,
} from 'lucide-react';
import type { Place, SimulatedContext } from '../types';
import { audioService } from '../services/audioService';

interface ContextSimulatorProps {
  context: SimulatedContext;
  places: Place[];
  onUpdateContext: (updates: Partial<SimulatedContext>) => void;
  onSimulateGeofenceExit: () => void;
  onSimulateGeofenceEntry: () => void;
}

export const ContextSimulator: React.FC<ContextSimulatorProps> = ({
  context,
  places,
  onUpdateContext,
  onSimulateGeofenceExit,
  onSimulateGeofenceEntry,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const currentPlace =
    places?.find((p) => p.id === context.currentPlaceId) || places?.[0];
  const currentPlaceName = currentPlace?.name || 'Home';

  const handleSetCalendarEvent = (title: string | null) => {
    if (!title) {
      onUpdateContext({ upcomingCalendarEvent: null });
    } else {
      onUpdateContext({
        upcomingCalendarEvent: {
          id: `evt-${Date.now()}`,
          title,
          start_time: new Date(Date.now() + 1800000).toISOString(),
        },
      });
    }
  };

  return (
    <div className="theme-context-simulator-card" id="active-context-simulator">
      {/* Top Header Row */}
      <div className="simulator-header-row">
        <div className="simulator-title-group">
          <div className="simulator-radar-icon">
            <Radio size={16} color="#34d399" />
          </div>
          <span className="simulator-heading">Active Context Simulator</span>
        </div>

        {/* Movement State Pill Dropdown button */}
        <button
          type="button"
          className="simulator-state-dropdown-btn"
          onClick={() => setShowAdvanced(!showAdvanced)}
        >
          <span>{context.currentMovementState.toUpperCase()}</span>
          {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* Simulated Location Row */}
      <div className="simulator-location-label-row">
        <span className="location-label-text">Simulated Location:</span>
        <div className="location-active-badge">
          <MapPin size={12} color="#34d399" />
          <span>{currentPlaceName}</span>
        </div>
      </div>

      {/* Scenic Night House Banner Area */}
      <div className="simulator-scenic-banner">
        <div className="simulator-house-backdrop" />
        <div className="simulator-backdrop-overlay" />

        {/* Action Button Controls over banner / inside container */}
        <div className="simulator-actions-row">
          <button
            type="button"
            className="sim-btn sim-btn-leaving"
            onClick={() => {
              audioService.triggerHaptic('medium');
              onSimulateGeofenceExit();
            }}
            title="Simulate departing / leaving current geofence"
          >
            <Home size={15} />
            <span>Leaving {currentPlaceName}</span>
          </button>

          <button
            type="button"
            className="sim-btn sim-btn-arriving"
            onClick={() => {
              audioService.triggerHaptic('medium');
              onSimulateGeofenceEntry();
            }}
            title="Simulate arriving at current geofence"
          >
            <MapPin size={15} />
            <span>Arriving {currentPlaceName}</span>
          </button>

          <button
            type="button"
            className="sim-btn sim-btn-custom"
            onClick={() => {
              audioService.triggerHaptic('light');
              setShowAdvanced(!showAdvanced);
            }}
            title="Configure custom locations and context options"
          >
            <Sliders size={14} />
            <span>Custom Context</span>
          </button>
        </div>
      </div>

      {/* Advanced Drawer: Location Picker, Calendar & Time simulation */}
      {showAdvanced && (
        <div className="simulator-advanced-drawer">
          {/* Quick Place Selection */}
          <div className="drawer-section">
            <div className="drawer-label">
              <MapPin size={11} /> Select Geofence Anchor:
            </div>
            <div className="drawer-pills-row">
              {places.map((place) => (
                <button
                  key={place.id}
                  type="button"
                  className={`drawer-pill ${
                    context.currentPlaceId === place.id ? 'active' : ''
                  }`}
                  onClick={() =>
                    onUpdateContext({
                      currentPlaceId: place.id,
                      currentMovementState: 'stationary',
                    })
                  }
                >
                  <MapPin size={11} />
                  <span>{place.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Time Checkpoints */}
          <div className="drawer-section">
            <div className="drawer-label">
              <Clock size={11} /> Simulated Clock Checkpoint:
            </div>
            <div className="drawer-pills-row">
              <button
                type="button"
                className={`drawer-pill ${context.useRealTime ? 'active' : ''}`}
                onClick={() => onUpdateContext({ useRealTime: true })}
              >
                <span>Live Device Time</span>
              </button>
              <button
                type="button"
                className={`drawer-pill ${
                  !context.useRealTime &&
                  context.simulatedTime.includes('T08:00')
                    ? 'active'
                    : ''
                }`}
                onClick={() =>
                  onUpdateContext({
                    useRealTime: false,
                    simulatedTime: `${new Date()
                      .toISOString()
                      .slice(0, 10)}T08:00:00.000Z`,
                  })
                }
              >
                <span>8:00 AM (Morning Departure)</span>
              </button>
              <button
                type="button"
                className={`drawer-pill ${
                  !context.useRealTime &&
                  context.simulatedTime.includes('T23:00')
                    ? 'active'
                    : ''
                }`}
                onClick={() =>
                  onUpdateContext({
                    useRealTime: false,
                    simulatedTime: `${new Date()
                      .toISOString()
                      .slice(0, 10)}T23:00:00.000Z`,
                  })
                }
              >
                <span>11:00 PM (Quiet Hours)</span>
              </button>
            </div>
          </div>

          {/* Calendar Event Context */}
          <div className="drawer-section">
            <div className="drawer-label">
              <Calendar size={11} /> Calendar Event Context:
            </div>
            <div className="drawer-pills-row">
              <button
                type="button"
                className={`drawer-pill ${
                  context.upcomingCalendarEvent?.title === 'Product Review Sync'
                    ? 'active'
                    : ''
                }`}
                onClick={() => handleSetCalendarEvent('Product Review Sync')}
              >
                <span>Product Review Sync</span>
              </button>
              <button
                type="button"
                className={`drawer-pill ${
                  context.upcomingCalendarEvent?.title === 'Dentist Appointment'
                    ? 'active'
                    : ''
                }`}
                onClick={() => handleSetCalendarEvent('Dentist Appointment')}
              >
                <span>Dentist Appointment</span>
              </button>
              {context.upcomingCalendarEvent && (
                <button
                  type="button"
                  className="drawer-pill clear-pill"
                  onClick={() => handleSetCalendarEvent(null)}
                >
                  <span>Clear Event</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
