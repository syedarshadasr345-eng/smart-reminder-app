import { MAX_TITLE_LENGTH } from '../storage/reminderStorage';
import type { ReminderCategory, RepeatRule } from '../types/reminder';

export interface AmbiguousTimeOption {
  label: string;
  date: Date;
  available: boolean;
}

export interface ParsedReminderResult {
  title: string;
  dueAt: Date | null;
  repeat: RepeatRule;
  suggestedCategory: ReminderCategory;
  ambiguousOptions: AmbiguousTimeOption[];
  problems: string[];
  hasPastTime: boolean;
  tomorrowSuggestion: Date | null;
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function sanitizePlainText(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    out += code < 32 || code === 127 ? ' ' : input[i];
  }
  return out.replace(/\s+/g, ' ').trim();
}

function detectCategory(lower: string): ReminderCategory {
  if (/\b(tablet|tablets|pill|pills|medicine|medicines|med|meds|tab|tabs|insulin|drops)\b/i.test(lower)) {
    return 'medicine';
  }
  if (/\b(breakfast|lunch|dinner|eat|meal|meals|snack|supper)\b/i.test(lower)) {
    return 'meal';
  }
  if (/\b(key|keys|wallet|phone|glasses|spectacles)\b/i.test(lower)) {
    return 'keys';
  }
  return 'other';
}

function cloneLocalDay(base: Date, addDays = 0): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + addDays, 0, 0, 0, 0);
}

function setLocalTime(dayBase: Date, hours: number, minutes: number): Date {
  return new Date(
    dayBase.getFullYear(),
    dayBase.getMonth(),
    dayBase.getDate(),
    hours,
    minutes,
    0,
    0
  );
}

function getTargetWeekdayDate(now: Date, targetDay: number, forceNextWeek: boolean): Date {
  const currentDay = now.getDay();
  let diff = (targetDay - currentDay + 7) % 7;
  if (forceNextWeek) {
    diff = diff === 0 ? 7 : diff + 7;
  } else if (diff === 0) {
    diff = 0;
  }
  return cloneLocalDay(now, diff);
}

function formatClock12(date: Date): string {
  const hours24 = date.getHours();
  const mins = String(date.getMinutes()).padStart(2, '0');
  const meridiem = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${mins} ${meridiem}`;
}

export function formatDueSummary(date: Date, now: Date = new Date()): string {
  const todayStart = cloneLocalDay(now, 0).getTime();
  const targetStart = cloneLocalDay(date, 0).getTime();
  const dayDiff = Math.round((targetStart - todayStart) / 86400000);

  let dayLabel: string;
  if (dayDiff === 0) dayLabel = 'Today';
  else if (dayDiff === 1) dayLabel = 'Tomorrow';
  else if (dayDiff === -1) dayLabel = 'Yesterday';
  else {
    dayLabel = date.toLocaleDateString([], {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }

  return `${dayLabel}, ${formatClock12(date)}`;
}

export function formatCountdownText(dueAt: Date, now: Date = new Date()): string {
  const diffMs = dueAt.getTime() - now.getTime();
  const absMins = Math.round(Math.abs(diffMs) / 60000);

  if (diffMs < 0) {
    if (absMins < 1) return 'Due just now';
    if (absMins < 60) return `${absMins} minute${absMins === 1 ? '' : 's'} ago`;
    const hrs = Math.floor(absMins / 60);
    const rem = absMins % 60;
    if (hrs < 24) {
      return rem > 0 ? `${hrs}h ${rem}m ago` : `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
    }
    const days = Math.floor(hrs / 24);
    return `${days} day${days === 1 ? '' : 's'} ago`;
  }

  if (absMins < 1) return 'in less than a minute';
  if (absMins < 60) return `in ${absMins} minute${absMins === 1 ? '' : 's'}`;
  const hrs = Math.floor(absMins / 60);
  const rem = absMins % 60;
  if (hrs < 24) {
    return rem > 0 ? `in ${hrs}h ${rem}m` : `in ${hrs} hour${hrs === 1 ? '' : 's'}`;
  }
  const days = Math.floor(hrs / 24);
  return `in ${days} day${days === 1 ? '' : 's'}`;
}

export function toLocalDateInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toLocalTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function combineLocalDateAndTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if ([y, m, d, hh, mm].some((n) => !Number.isFinite(n))) return null;
  const result = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (
    Number.isNaN(result.getTime()) ||
    result.getFullYear() !== y ||
    result.getMonth() !== m - 1 ||
    result.getDate() !== d
  ) {
    return null;
  }
  return result;
}

function stripMatchedPhrase(source: string, pattern: RegExp): string {
  return source.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
}

function finalizeTitle(rawStripped: string, fallbackRaw: string): string {
  let cleaned = rawStripped
    .replace(/\b(at|on|in|for|by|around|about|every)\s*$/i, '')
    .replace(/^(remind me to|remember to|don't forget to|dont forget to|please)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    cleaned = fallbackRaw;
  }
  if (!cleaned) return '';
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return capitalized.slice(0, MAX_TITLE_LENGTH);
}

export function parseReminderText(text: string, now: Date = new Date()): ParsedReminderResult {
  try {
    const safeRaw = sanitizePlainText(typeof text === 'string' ? text : '');
    if (!safeRaw) {
      return {
        title: '',
        dueAt: null,
        repeat: 'none',
        suggestedCategory: 'other',
        ambiguousOptions: [],
        problems: ['Please type what you want to remember.'],
        hasPastTime: false,
        tomorrowSuggestion: null,
      };
    }

    const lower = safeRaw.toLowerCase();
    const suggestedCategory = detectCategory(lower);
    let workingTitle = safeRaw;

    // 1. Repeat Detection
    let repeat: RepeatRule = 'none';
    let impliedMorning = false;
    let impliedWeekdayFromRepeat: number | null = null;

    if (/\bevery\s+morning\b/i.test(workingTitle)) {
      repeat = 'daily';
      impliedMorning = true;
      workingTitle = stripMatchedPhrase(workingTitle, /\bevery\s+morning\b/gi);
    } else if (/\b(every\s+day|daily)\b/i.test(workingTitle)) {
      repeat = 'daily';
      workingTitle = stripMatchedPhrase(workingTitle, /\b(every\s+day|daily)\b/gi);
    } else if (/\b(every\s+week|weekly)\b/i.test(workingTitle)) {
      repeat = 'weekly';
      workingTitle = stripMatchedPhrase(workingTitle, /\b(every\s+week|weekly)\b/gi);
    } else {
      const everyWeekday = workingTitle.match(
        /\bevery\s+(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/i
      );
      if (everyWeekday) {
        repeat = 'weekly';
        impliedWeekdayFromRepeat = WEEKDAYS[everyWeekday[1].toLowerCase()] ?? null;
        workingTitle = stripMatchedPhrase(
          workingTitle,
          /\bevery\s+(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/gi
        );
      }
    }

    // 2. Relative Time ("in 1 hour 30 minutes", "in an hour", "in 30 minutes", "in 2 hours")
    const relComboMatch = workingTitle.match(
      /\bin\s+(\d+|an?)\s+(?:hours?|hrs?)\s*(?:and\s+)?(\d+)\s*(?:minutes?|mins?)\b/i
    );
    if (relComboMatch) {
      const hrs = relComboMatch[1].toLowerCase().startsWith('a') ? 1 : parseInt(relComboMatch[1], 10);
      const mins = parseInt(relComboMatch[2], 10);
      const dueAt = new Date(now.getTime() + (hrs * 60 + mins) * 60000);
      workingTitle = stripMatchedPhrase(
        workingTitle,
        /\bin\s+(?:\d+|an?)\s+(?:hours?|hrs?)\s*(?:and\s+)?\d+\s*(?:minutes?|mins?)\b/gi
      );
      return {
        title: finalizeTitle(workingTitle, safeRaw),
        dueAt,
        repeat,
        suggestedCategory,
        ambiguousOptions: [],
        problems: [],
        hasPastTime: false,
        tomorrowSuggestion: null,
      };
    }

    const relSingleMatch = workingTitle.match(
      /\bin\s+(\d+|an?)\s+(hours?|hrs?|minutes?|mins?)\b/i
    );
    if (relSingleMatch) {
      const amount = relSingleMatch[1].toLowerCase().startsWith('a')
        ? 1
        : parseInt(relSingleMatch[1], 10);
      const unit = relSingleMatch[2].toLowerCase();
      const offsetMs = unit.startsWith('h') ? amount * 3600000 : amount * 60000;
      const dueAt = new Date(now.getTime() + offsetMs);
      workingTitle = stripMatchedPhrase(
        workingTitle,
        /\bin\s+(?:\d+|an?)\s+(?:hours?|hrs?|minutes?|mins?)\b/gi
      );
      return {
        title: finalizeTitle(workingTitle, safeRaw),
        dueAt,
        repeat,
        suggestedCategory,
        ambiguousOptions: [],
        problems: [],
        hasPastTime: false,
        tomorrowSuggestion: null,
      };
    }

    // 3. Day Extraction
    let dayBase: Date | null = null;
    let explicitToday = false;
    let defaultHourFromDay: number | null = impliedMorning ? 9 : null;

    if (/\bday\s+after\s+tomorrow\b/i.test(workingTitle)) {
      dayBase = cloneLocalDay(now, 2);
      workingTitle = stripMatchedPhrase(workingTitle, /\bday\s+after\s+tomorrow\b/gi);
    } else if (/\btomorrow\b/i.test(workingTitle)) {
      dayBase = cloneLocalDay(now, 1);
      workingTitle = stripMatchedPhrase(workingTitle, /\btomorrow\b/gi);
    } else if (/\btonight\b/i.test(workingTitle)) {
      dayBase = cloneLocalDay(now, 0);
      explicitToday = true;
      if (defaultHourFromDay === null) defaultHourFromDay = 21;
      workingTitle = stripMatchedPhrase(workingTitle, /\btonight\b/gi);
    } else if (/\btoday\b/i.test(workingTitle)) {
      dayBase = cloneLocalDay(now, 0);
      explicitToday = true;
      workingTitle = stripMatchedPhrase(workingTitle, /\btoday\b/gi);
    } else if (/\bnext\s+week\b/i.test(workingTitle)) {
      dayBase = cloneLocalDay(now, 7);
      workingTitle = stripMatchedPhrase(workingTitle, /\bnext\s+week\b/gi);
    } else if (impliedWeekdayFromRepeat !== null) {
      dayBase = getTargetWeekdayDate(now, impliedWeekdayFromRepeat, false);
    } else {
      const weekdayMatch = workingTitle.match(
        /\b(?:(next|this)\s+)?(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/i
      );
      if (weekdayMatch) {
        const modifier = weekdayMatch[1]?.toLowerCase();
        const targetDay = WEEKDAYS[weekdayMatch[2].toLowerCase()];
        if (targetDay !== undefined) {
          dayBase = getTargetWeekdayDate(now, targetDay, modifier === 'next');
          workingTitle = stripMatchedPhrase(
            workingTitle,
            /\b(?:(?:next|this)\s+)?(?:sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/gi
          );
        }
      }
    }

    // 4. Time Extraction
    let hours: number | null = null;
    let minutes = 0;
    let isAmbiguous = false;
    let ambiguousHour12 = 0;
    let ambiguousMinute = 0;

    // 4a. Noon / Midnight
    if (/\bnoon\b/i.test(workingTitle)) {
      hours = 12;
      minutes = 0;
      workingTitle = stripMatchedPhrase(workingTitle, /\bnoon\b/gi);
    } else if (/\bmidnight\b/i.test(workingTitle)) {
      hours = 0;
      minutes = 0;
      workingTitle = stripMatchedPhrase(workingTitle, /\bmidnight\b/gi);
    }

    // 4b. Explicit 12h with AM/PM: "8pm", "8 pm", "8:30pm", "8:30 pm"
    if (hours === null) {
      const ampmMatch = workingTitle.match(/\b(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i);
      if (ampmMatch) {
        const h12 = parseInt(ampmMatch[1], 10);
        const m = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
        const mer = ampmMatch[3].toLowerCase();
        if (h12 >= 1 && h12 <= 12) {
          let h24 = h12;
          if (mer === 'pm' && h24 < 12) h24 += 12;
          if (mer === 'am' && h24 === 12) h24 = 0;
          hours = h24;
          minutes = m;
          workingTitle = stripMatchedPhrase(
            workingTitle,
            /\b(?:at\s+)?\d{1,2}(?::[0-5]\d)?\s*(?:am|pm)\b/gi
          );
        }
      }
    }

    // 4c. Explicit 24-hour clock "20:30" or "09:15" (hour >= 13 or leading zero or :mm with >=13)
    if (hours === null) {
      const h24Match = workingTitle.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i);
      if (h24Match) {
        const rawHourStr = h24Match[1];
        const parsedH = parseInt(rawHourStr, 10);
        const parsedM = parseInt(h24Match[2], 10);
        if (parsedH === 0 || parsedH >= 13 || rawHourStr.length === 2) {
          hours = parsedH;
          minutes = parsedM;
        } else {
          isAmbiguous = true;
          ambiguousHour12 = parsedH;
          ambiguousMinute = parsedM;
        }
        workingTitle = stripMatchedPhrase(
          workingTitle,
          /\b(?:at\s+)?(?:[01]?\d|2[0-3]):[0-5]\d\b/gi
        );
      }
    }

    // 4d. Ambiguous bare hour after "at" / "by" / "around": "at 8", "around 7"
    if (hours === null && !isAmbiguous) {
      const bareAtMatch = workingTitle.match(/\b(?:at|by|around)\s+(\d{1,2})\b/i);
      if (bareAtMatch) {
        const h = parseInt(bareAtMatch[1], 10);
        if (h >= 1 && h <= 12) {
          isAmbiguous = true;
          ambiguousHour12 = h;
          ambiguousMinute = 0;
          workingTitle = stripMatchedPhrase(workingTitle, /\b(?:at|by|around)\s+\d{1,2}\b/gi);
        } else if (h >= 13 && h <= 23) {
          hours = h;
          minutes = 0;
          workingTitle = stripMatchedPhrase(workingTitle, /\b(?:at|by|around)\s+\d{1,2}\b/gi);
        }
      }
    }

    // 4e. Named time words: morning (9:00), afternoon (14:00), evening (18:00), night (21:00)
    if (hours === null && !isAmbiguous) {
      const namedPeriods: Array<{ regex: RegExp; hour: number }> = [
        { regex: /\b(?:in\s+the\s+)?morning\b/i, hour: 9 },
        { regex: /\b(?:in\s+the\s+)?afternoon\b/i, hour: 14 },
        { regex: /\b(?:in\s+the\s+)?evening\b/i, hour: 18 },
        { regex: /\b(?:at\s+)?night\b/i, hour: 21 },
      ];
      for (const period of namedPeriods) {
        if (period.regex.test(workingTitle)) {
          hours = period.hour;
          minutes = 0;
          workingTitle = stripMatchedPhrase(workingTitle, period.regex);
          break;
        }
      }
    }

    // 5. Combine Day + Time
    const resolvedDay = dayBase ?? cloneLocalDay(now, 0);
    const title = finalizeTitle(workingTitle, safeRaw);

    if (isAmbiguous) {
      const amHour = ambiguousHour12 === 12 ? 0 : ambiguousHour12;
      const pmHour = ambiguousHour12 === 12 ? 12 : ambiguousHour12 + 12;
      const amDate = setLocalTime(resolvedDay, amHour, ambiguousMinute);
      const pmDate = setLocalTime(resolvedDay, pmHour, ambiguousMinute);

      const options: AmbiguousTimeOption[] = [
        {
          label: formatClock12(amDate),
          date: amDate,
          available: amDate.getTime() > now.getTime(),
        },
        {
          label: formatClock12(pmDate),
          date: pmDate,
          available: pmDate.getTime() > now.getTime(),
        },
      ];

      return {
        title,
        dueAt: null,
        repeat,
        suggestedCategory,
        ambiguousOptions: options,
        problems: ['Please choose AM or PM.'],
        hasPastTime: false,
        tomorrowSuggestion: null,
      };
    }

    if (hours === null && defaultHourFromDay !== null) {
      hours = defaultHourFromDay;
      minutes = 0;
    }

    // Day only (e.g. "tomorrow", "next friday") with no time -> default 9:00 AM?
    // Wait: if day was given without a time, only set if explicit day word? Better:
    // If no time AND no day was found -> dueAt: null with friendly message.
    // If day was found (e.g. "tomorrow") without time -> ask user to pick time (or if explicit "today" with no time -> ask).
    if (hours === null) {
      return {
        title,
        dueAt: null,
        repeat,
        suggestedCategory,
        ambiguousOptions: [],
        problems: [
          dayBase
            ? 'Day detected, please pick a time below.'
            : 'No time found. Please choose a date and time below.',
        ],
        hasPastTime: false,
        tomorrowSuggestion: null,
      };
    }

    const candidate = setLocalTime(resolvedDay, hours, minutes);
    const isTodayResolved =
      resolvedDay.getTime() === cloneLocalDay(now, 0).getTime() || explicitToday;

    if (isTodayResolved && candidate.getTime() <= now.getTime()) {
      const tomorrowCandidate = setLocalTime(cloneLocalDay(now, 1), hours, minutes);
      return {
        title,
        dueAt: candidate,
        repeat,
        suggestedCategory,
        ambiguousOptions: [],
        problems: ['That time has already passed. Pick tomorrow instead?'],
        hasPastTime: true,
        tomorrowSuggestion: tomorrowCandidate,
      };
    }

    return {
      title,
      dueAt: candidate,
      repeat,
      suggestedCategory,
      ambiguousOptions: [],
      problems: [],
      hasPastTime: false,
      tomorrowSuggestion: null,
    };
  } catch {
    return {
      title: '',
      dueAt: null,
      repeat: 'none',
      suggestedCategory: 'other',
      ambiguousOptions: [],
      problems: ['Could not read that time. Please pick a date and time manually.'],
      hasPastTime: false,
      tomorrowSuggestion: null,
    };
  }
}
