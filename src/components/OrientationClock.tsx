import { useEffect, useState } from 'react';
import type { ClockStyle } from '../types/reminder';
import {
  calculateNextReminderArc,
  describeSvgArc,
  formatClockParts12h,
  formatOrientationDateLine,
  formatSpokenTime,
  getHandAngles,
  getPartOfDay,
} from './clockUtils';

interface OrientationClockProps {
  clockStyle: ClockStyle;
  nextDueAtIso: string | null;
}

export function OrientationClock({ clockStyle, nextDueAtIso }: OrientationClockProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [speechStatus, setSpeechStatus] = useState<string | null>(null);

  useEffect(() => {
    let minuteTimer: number | null = null;
    let alignTimer: number | null = null;

    const scheduleMinuteAligned = () => {
      if (alignTimer !== null) window.clearTimeout(alignTimer);
      if (minuteTimer !== null) window.clearInterval(minuteTimer);

      const current = new Date();
      setNow(current);
      const msIntoMinute = current.getSeconds() * 1000 + current.getMilliseconds();
      const delayToNextMinute = Math.max(250, 60000 - msIntoMinute);

      alignTimer = window.setTimeout(() => {
        setNow(new Date());
        minuteTimer = window.setInterval(() => {
          setNow(new Date());
        }, 60000);
      }, delayToNextMinute);
    };

    scheduleMinuteAligned();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduleMinuteAligned();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (alignTimer !== null) window.clearTimeout(alignTimer);
      if (minuteTimer !== null) window.clearInterval(minuteTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const clockParts = formatClockParts12h(now);
  const dateLine = formatOrientationDateLine(now);
  const partOfDay = getPartOfDay(now);
  const angles = getHandAngles(now);
  const arc = calculateNextReminderArc(nextDueAtIso, now);

  const handleSpeakTime = () => {
    const freshNow = new Date();
    setNow(freshNow);
    const spoken = formatSpokenTime(freshNow);

    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeechStatus('Voice reading is not available on this browser.');
        return;
      }
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
        setSpeechStatus('Voice reading is not available on this browser.');
        return;
      }
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.rate = 0.92;
      utterance.pitch = 1.0;
      synth.speak(utterance);
      setSpeechStatus(`Reading time aloud: ${formatClockParts12h(freshNow).fullText}`);
    } catch {
      setSpeechStatus('Could not read the time aloud on this device.');
    }
  };

  const hourRad = ((angles.hourDeg - 90) * Math.PI) / 180;
  const minRad = ((angles.minuteDeg - 90) * Math.PI) / 180;
  const hourX = 50 + 23 * Math.cos(hourRad);
  const hourY = 50 + 23 * Math.sin(hourRad);
  const minX = 50 + 34 * Math.cos(minRad);
  const minY = 50 + 34 * Math.sin(minRad);

  const showDigital = clockStyle === 'digital' || clockStyle === 'both';
  const showAnalog = clockStyle === 'analog' || clockStyle === 'both';

  return (
    <section className="orientation-clock-card" aria-label="Current time and date">
      <button
        type="button"
        className="orientation-clock-button"
        onClick={handleSpeakTime}
        aria-label={`Current time is ${clockParts.fullText}, ${partOfDay}, ${dateLine}. ${arc.ariaText} Tap to hear the time aloud.`}
      >
        <div className="orientation-clock-layout">
          {showAnalog && (
            <div className="analog-clock-wrap">
              <svg
                className="analog-clock-svg"
                viewBox="0 0 100 100"
                width="96"
                height="96"
                aria-hidden="true"
              >
                <circle className="analog-face" cx="50" cy="50" r="45" />
                {arc.show && (
                  <path
                    className="analog-reminder-arc"
                    d={describeSvgArc(50, 50, 41, arc.startDeg, arc.sweepDeg)}
                  />
                )}
                <line className="analog-tick" x1="50" y1="8" x2="50" y2="14" />
                <line className="analog-tick" x1="92" y1="50" x2="86" y2="50" />
                <line className="analog-tick" x1="50" y1="92" x2="50" y2="86" />
                <line className="analog-tick" x1="8" y1="50" x2="14" y2="50" />
                <line
                  className="analog-hand-hour"
                  x1="50"
                  y1="50"
                  x2={hourX.toFixed(2)}
                  y2={hourY.toFixed(2)}
                />
                <line
                  className="analog-hand-minute"
                  x1="50"
                  y1="50"
                  x2={minX.toFixed(2)}
                  y2={minY.toFixed(2)}
                />
                <circle className="analog-center-dot" cx="50" cy="50" r="3.4" />
              </svg>
              <span className="sr-only">{arc.ariaText}</span>
            </div>
          )}

          <div className="orientation-text-col">
            {showDigital && (
              <div className="orientation-digital-row">
                <span className="orientation-digital-time">{clockParts.timeText}</span>
                <span className="orientation-period-pill">{clockParts.period}</span>
              </div>
            )}
            <p className="orientation-date-line">{dateLine}</p>
            <div className="orientation-meta-row">
              <span className="pill-badge">{partOfDay}</span>
              <span className="orientation-tap-hint">Tap to hear time</span>
            </div>
            {!showAnalog && <span className="sr-only">{arc.ariaText}</span>}
          </div>
        </div>
      </button>

      {speechStatus && (
        <p className="orientation-speech-status" role="status" aria-live="polite">
          {speechStatus}
        </p>
      )}
    </section>
  );
}
