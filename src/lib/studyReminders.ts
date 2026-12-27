import type { Language, StudyTarget, TimeSlot } from '../types';

const REMINDER_ENABLED_KEY = 'lakshya_study_reminders_enabled_v1';
const REMINDED_LOG_KEY = 'lakshya_study_reminded_log_v1';

export type BrowserNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export const DEFAULT_SLOT_TIMES: Record<TimeSlot, string> = {
  morning: '07:00',
  afternoon: '14:00',
  evening: '18:00',
  night: '21:00',
};

export function getEffectiveScheduledTime(target: Pick<StudyTarget, 'timeSlot' | 'scheduledTime'>): string {
  if (target.scheduledTime && /^\d{2}:\d{2}$/.test(target.scheduledTime)) {
    return target.scheduledTime;
  }
  return DEFAULT_SLOT_TIMES[target.timeSlot] || '09:00';
}

export function formatScheduledTime(hhmm: string, lang: Language): string {
  const [hStr, mStr] = hhmm.split(':');
  const hour24 = Number(hStr);
  const minute = Number(mStr);
  if (Number.isNaN(hour24) || Number.isNaN(minute)) return hhmm;
  const period = hour24 >= 12 ? (lang === 'hi' ? 'PM' : 'PM') : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function isTimeDueNow(hhmm: string, now: Date = new Date()): boolean {
  const [hStr, mStr] = hhmm.split(':');
  const schedMinutes = Number(hStr) * 60 + Number(mStr);
  if (Number.isNaN(schedMinutes)) return false;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes >= schedMinutes;
}

export function getNotificationPermissionState(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission || 'denied';
  }
}

export function loadRemindersEnabled(): boolean {
  try {
    const raw = localStorage.getItem(REMINDER_ENABLED_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveRemindersEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(REMINDER_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function getRemindedKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(REMINDED_LOG_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

export function hasBeenReminded(dateKey: string, targetId: string, scheduledTime: string): boolean {
  const key = `${dateKey}:${targetId}:${scheduledTime}`;
  return getRemindedKeys().has(key);
}

export function markTargetReminded(dateKey: string, targetId: string, scheduledTime: string): void {
  try {
    const set = getRemindedKeys();
    set.add(`${dateKey}:${targetId}:${scheduledTime}`);
    // Keep only recent 150 reminder keys
    const arr = Array.from(set).slice(-150);
    localStorage.setItem(REMINDED_LOG_KEY, JSON.stringify(arr));
  } catch {
    // Ignore
  }
}

export function playReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.06, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.28);
    });
  } catch {
    // Ignore audio errors
  }
}

export function fireBrowserNotification(title: string, body: string, tag: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      tag,
    });
    return true;
  } catch {
    return false;
  }
}
