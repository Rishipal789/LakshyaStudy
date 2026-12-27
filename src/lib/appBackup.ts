import type {
  BreakSessionLog,
  DailyStudyRecord,
  DoubtThread,
  FocusSessionLog,
  Language,
  RecurringTemplate,
  StudyNote,
  UserProfile,
} from '../types';
import { getLocalDateKey } from './studyStorage';
import { loadFlashcardDecks, type FlashcardDeckMap } from './flashcardsStorage';
import {
  loadSavedAmbientTrack,
  loadSavedAmbientVolume,
  type AmbientTrackId,
} from './focusAudioEngine';
import {
  loadFocusMusicMode,
  loadSavedYtMusicPresets,
  type FocusMusicMode,
  type YouTubeMusicPreset,
} from './youtube';
import { loadUserProfile } from './userProfile';

const UNLOCKED_BADGES_STORAGE_KEY = 'lakshyastudy_unlocked_badges_v1';
const BREAK_REMINDER_STORAGE_KEY = 'lakshyastudy_break_reminder_v1';

export interface AppBackupPayload {
  app: 'LakshyaStudy';
  schemaVersion: 1;
  exportedAt: string;
  summary: {
    studyDaysCount: number;
    totalTargetsCount: number;
    recurringTemplatesCount: number;
    notesCount: number;
    flashcardDecksCount: number;
    doubtThreadsCount: number;
    focusSessionsCount: number;
    breakSessionsCount: number;
    unlockedBadgesCount: number;
  };
  preferences: {
    userProfile: UserProfile | null;
    language: Language;
    theme: 'light' | 'dark';
    remindersEnabled: boolean;
    breakReminderEnabled: boolean;
    focusMusicMode: FocusMusicMode;
    focusMusicTrack: AmbientTrackId;
    focusMusicVolume: number;
  };
  data: {
    records: Record<string, DailyStudyRecord>;
    templates: RecurringTemplate[];
    notes: StudyNote[];
    flashcardDecks: FlashcardDeckMap;
    doubts: DoubtThread[];
    focusSessions: FocusSessionLog[];
    breakSessions: BreakSessionLog[];
    unlockedBadges: Record<string, string>;
    savedYouTubeMusicPresets: YouTubeMusicPreset[];
  };
}

export interface BuildBackupInput {
  records: Record<string, DailyStudyRecord>;
  templates: RecurringTemplate[];
  notes: StudyNote[];
  doubts: DoubtThread[];
  focusSessions: FocusSessionLog[];
  breakSessions: BreakSessionLog[];
  language: Language;
  theme: 'light' | 'dark';
  remindersEnabled: boolean;
  userProfile?: UserProfile | null;
}

function readUnlockedBadgesMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(UNLOCKED_BADGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function readBreakReminderEnabled(): boolean {
  try {
    return localStorage.getItem(BREAK_REMINDER_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function buildAppBackupPayload(input: BuildBackupInput): AppBackupPayload {
  const flashcardDecks = loadFlashcardDecks();
  const unlockedBadges = readUnlockedBadgesMap();
  const studyDays = Object.values(input.records);
  const totalTargetsCount = studyDays.reduce(
    (sum, day) => sum + (Array.isArray(day?.targets) ? day.targets.length : 0),
    0
  );

  return {
    app: 'LakshyaStudy',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    summary: {
      studyDaysCount: studyDays.filter((d) => (d?.targets?.length || 0) > 0).length,
      totalTargetsCount,
      recurringTemplatesCount: input.templates.length,
      notesCount: input.notes.length,
      flashcardDecksCount: Object.keys(flashcardDecks).length,
      doubtThreadsCount: input.doubts.length,
      focusSessionsCount: input.focusSessions.length,
      breakSessionsCount: input.breakSessions.length,
      unlockedBadgesCount: Object.keys(unlockedBadges).length,
    },
    preferences: {
      userProfile: input.userProfile !== undefined ? input.userProfile : loadUserProfile(),
      language: input.language,
      theme: input.theme,
      remindersEnabled: input.remindersEnabled,
      breakReminderEnabled: readBreakReminderEnabled(),
      focusMusicMode: loadFocusMusicMode(),
      focusMusicTrack: loadSavedAmbientTrack(),
      focusMusicVolume: loadSavedAmbientVolume(),
    },
    data: {
      records: input.records,
      templates: input.templates,
      notes: input.notes,
      flashcardDecks,
      doubts: input.doubts,
      focusSessions: input.focusSessions,
      breakSessions: input.breakSessions,
      unlockedBadges,
      savedYouTubeMusicPresets: loadSavedYtMusicPresets(),
    },
  };
}

export function exportAppStateAsJson(input: BuildBackupInput): {
  filename: string;
  payload: AppBackupPayload;
} {
  const payload = buildAppBackupPayload(input);
  const dateKey = getLocalDateKey();
  const filename = `LakshyaStudy-Backup-${dateKey}.json`;
  const jsonText = JSON.stringify(payload, null, 2);

  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename, payload };
}
