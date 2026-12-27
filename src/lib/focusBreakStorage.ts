import type { BreakSessionLog, FocusSessionLog, Language } from '../types';

const FOCUS_SESSIONS_KEY = 'lakshyastudy_focus_sessions_v1';
const BREAK_SESSIONS_KEY = 'lakshyastudy_break_sessions_v1';

export function loadFocusSessions(): FocusSessionLog[] {
  try {
    const raw = localStorage.getItem(FOCUS_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FocusSessionLog[]) : [];
  } catch {
    return [];
  }
}

export function saveFocusSessions(sessions: FocusSessionLog[]): void {
  try {
    localStorage.setItem(FOCUS_SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // ignore quota errors
  }
}

export function loadBreakSessions(): BreakSessionLog[] {
  try {
    const raw = localStorage.getItem(BREAK_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as BreakSessionLog[]) : [];
  } catch {
    return [];
  }
}

export function saveBreakSessions(sessions: BreakSessionLog[]): void {
  try {
    localStorage.setItem(BREAK_SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // ignore quota errors
  }
}

export function formatMinutesCompact(totalMinutes: number, lang: Language): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (lang === 'hi') {
    if (hours === 0) return `${mins} मि`;
    if (mins === 0) return `${hours} घं`;
    return `${hours} घं ${mins} मि`;
  }
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatClockMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatSessionTimestamp(iso: string, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}
