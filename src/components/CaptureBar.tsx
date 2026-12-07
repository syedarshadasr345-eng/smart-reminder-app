import React, { useState, useMemo, useRef } from 'react';
import { Mic, Send, MapPin, Clock, AlertCircle, Check, Repeat, Calendar } from 'lucide-react';
import type { Place, PriorityLevel, ReminderCategory, TriggerType } from '../types';
import { parserService } from '../services/parserService';
import type { ParsedReminderResult } from '../services/parserService';
import { audioService } from '../services/audioService';
import {
  triggerEngine,
  parseLocalDateTimeInputValue,
  formatScheduledLabel,
} from '../services/triggerEngine';

interface CaptureBarProps {
  places: Place[];
  onAddReminder: (data: {
    raw_text: string;
    parsed_action: string;
    category: ReminderCategory;
    trigger_type: TriggerType;
    trigger_config: Record<string, any>;
    priority: PriorityLevel;
  }) => Promise<void> | void;
}

export const CaptureBar: React.FC<CaptureBarProps> = ({ places, onAddReminder }) => {
  const [inputText, setInputText] = useState('');
  const [scheduledAtInput, setScheduledAtInput] = useState('');
  const [recurrenceRule, setRecurrenceRule] = useState('');
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Real-time live preview of natural language parsing (computed during render)
  const liveParsed = useMemo<ParsedReminderResult | null>(() => {
    if (!inputText.trim()) return null;
    return parserService.parseLocal(inputText, places);
  }, [inputText, places]);

  // Handle Speech Recognition (Web Speech API)
  const toggleVoiceRecording = () => {
    audioService.unlockAudio();
    audioService.triggerHaptic('medium');
    setFormError(null);

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setFormError('Voice dictation is not supported in this browser. Please type your reminder or use Chrome/Edge.');
      return;
    }

    if (isRecording) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        setIsRecording(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((result: any) => (result as any)[0].transcript)
          .join('');
        setInputText(transcript);
      };

      recognition.onerror = (err: any) => {
        console.error('Speech recognition error:', err);
        setFormError('Microphone dictation failed. Check microphone permissions and try again.');
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Failed to initialize speech recognition:', err);
      setFormError('Unable to start voice dictation in this browser.');
      setIsRecording(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    const trimmed = inputText.trim();
    if (!trimmed) {
      setFormError('Please enter what you need to remember before saving.');
      return;
    }

    const parsed = parserService.parseLocal(trimmed, places);
    let triggerType: TriggerType = parsed.trigger_type;
    const triggerConfig: Record<string, any> = { ...parsed.trigger_config };

    // Validate explicit date/time picker if provided
    if (scheduledAtInput) {
      const parsedDate = parseLocalDateTimeInputValue(scheduledAtInput);
      if (!parsedDate) {
        setFormError('Please enter a valid date and time.');
        return;
      }
      if (parsedDate.getTime() <= Date.now() - 10000) {
        setFormError('Please choose a future date and time (past dates cannot be scheduled).');
        return;
      }
      triggerType = 'time';
      triggerConfig.scheduled_at = parsedDate.toISOString();
      if (recurrenceRule) {
        triggerConfig.recurrence_rule = recurrenceRule;
      }
      triggerConfig.time_label = formatScheduledLabel(parsedDate, triggerConfig.recurrence_rule);
    } else if (recurrenceRule) {
      triggerConfig.recurrence_rule = recurrenceRule;
      if (triggerType !== 'time' || !triggerConfig.scheduled_at) {
        const fallbackNext = new Date(Date.now() + 60000);
        triggerType = 'time';
        triggerConfig.scheduled_at = fallbackNext.toISOString();
        triggerConfig.time_label = formatScheduledLabel(fallbackNext, recurrenceRule);
      }
    } else if (triggerType === 'time' && triggerConfig.scheduled_at) {
      const parsedAt = new Date(triggerConfig.scheduled_at);
      if (!Number.isNaN(parsedAt.getTime()) && parsedAt.getTime() <= Date.now() - 60000) {
        setFormError('The detected time is in the past. Please choose a future time.');
        return;
      }
    }

    try {
      audioService.unlockAudio();
      audioService.triggerHaptic('success');

      if (triggerType === 'time' && triggerEngine.getBrowserNotificationPermission() === 'default') {
        void triggerEngine.requestBrowserNotificationPermission();
      }

      await onAddReminder({
        raw_text: trimmed,
        parsed_action: parsed.parsed_action,
        category: parsed.category,
        trigger_type: triggerType,
        trigger_config: triggerConfig,
        priority: parsed.priority,
      });

      setInputText('');
      setScheduledAtInput('');
      setRecurrenceRule('');
      setShowSchedulePicker(false);
    } catch {
      setFormError('Failed to save reminder. Please try again.');
    }
  };

  const handleApplyExample = (text: string) => {
    audioService.triggerHaptic('light');
    setFormError(null);
    setInputText(text);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="capture-box">
        <form onSubmit={handleSubmit} noValidate>
          <div className="capture-input-row">
            <input
              type="text"
              className="capture-input"
              placeholder="What do you need to remember? (e.g. call mom in 1 minute)"
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                if (formError) setFormError(null);
              }}
            />

            <button
              type="button"
              className={`voice-btn ${showSchedulePicker ? 'active' : ''}`}
              title="Pick exact date, time & repeat"
              onClick={() => {
                audioService.triggerHaptic('light');
                setShowSchedulePicker((prev) => !prev);
              }}
            >
              <Calendar size={16} />
            </button>

            <button
              type="button"
              className={`voice-btn ${isRecording ? 'recording' : ''}`}
              title={isRecording ? 'Listening... click to stop' : 'Tap to speak'}
              onClick={toggleVoiceRecording}
            >
              <Mic size={17} />
            </button>

            <button
              type="submit"
              className="submit-capture-btn"
            >
              <Send size={14} />
              <span>Save</span>
            </button>
          </div>

          {showSchedulePicker && (
            <div className="capture-schedule-row">
              <div className="capture-schedule-field">
                <label htmlFor="capture-datetime">Date &amp; Time</label>
                <input
                  id="capture-datetime"
                  type="datetime-local"
                  className="setting-input"
                  value={scheduledAtInput}
                  onChange={(e) => {
                    setScheduledAtInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                />
              </div>

              <div className="capture-schedule-field">
                <label htmlFor="capture-repeat">
                  <Repeat size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                  Repeat
                </label>
                <select
                  id="capture-repeat"
                  className="setting-input"
                  value={recurrenceRule}
                  onChange={(e) => setRecurrenceRule(e.target.value)}
                >
                  <option value="">Does not repeat</option>
                  <option value="FREQ=DAILY">Every Day</option>
                  <option value="FREQ=WEEKLY">Every Week</option>
                  <option value="FREQ=MONTHLY">Every Month</option>
                </select>
              </div>
            </div>
          )}

          {formError && (
            <div className="inline-form-error" role="alert">
              <AlertCircle size={14} />
              <span>{formError}</span>
            </div>
          )}
        </form>

        {/* Live Parsing Preview */}
        {liveParsed && (
          <div className="parser-preview-bar">
            <div className="parser-tags">
              <span className="parser-badge category">
                <Check size={11} /> {liveParsed.parsed_action}
              </span>

              {liveParsed.trigger_type === 'location' && !scheduledAtInput && (
                <span className="parser-badge location">
                  <MapPin size={11} /> {liveParsed.trigger_config.time_label || 'Location geofence'}
                </span>
              )}

              {(liveParsed.trigger_type === 'time' || scheduledAtInput) && (
                <span className="parser-badge time">
                  <Clock size={11} />{' '}
                  {scheduledAtInput
                    ? scheduledAtInput.replace('T', ' ')
                    : liveParsed.trigger_config.time_label || 'Scheduled time'}
                </span>
              )}

              {(recurrenceRule || liveParsed.trigger_config.recurrence_rule) && (
                <span className="parser-badge time">
                  <Repeat size={11} /> Repeating
                </span>
              )}

              {liveParsed.priority === 'urgent' && (
                <span className="parser-badge urgent">
                  <AlertCircle size={11} /> Urgent
                </span>
              )}
            </div>
            <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
              Auto-detected
            </span>
          </div>
        )}
      </div>

      {/* Quick Example Suggestions */}
      <div className="example-chips-row">
        <button
          type="button"
          className="example-chip"
          onClick={() => handleApplyExample("don't forget my badge tomorrow when leaving home")}
        >
          📍 Badge when leaving home
        </button>
        <button
          type="button"
          className="example-chip"
          onClick={() => handleApplyExample('take stretch break in 1 minute')}
        >
          ⏰ Alert in 1 minute
        </button>
        <button
          type="button"
          className="example-chip"
          onClick={() => handleApplyExample('urgent: pick up prescription pills at 6pm')}
        >
          🚨 Urgent prescription pills
        </button>
        <button
          type="button"
          className="example-chip"
          onClick={() => handleApplyExample('grab fresh milk when near market')}
        >
          🛒 Milk when near market
        </button>
      </div>
    </div>
  );
};
