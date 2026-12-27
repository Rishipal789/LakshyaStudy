import type {
  DailyStudyRecord,
  DoubtThread,
  Language,
  RecurringTemplate,
  StreakStats,
  StudyNote,
  StudyTarget,
  SubjectId,
} from '../types';

const STORAGE_KEYS = {
  RECORDS: 'lakshya_study_records_v1',
  TEMPLATES: 'lakshya_study_templates_v1',
  DOUBTS: 'lakshya_study_doubts_v1',
  NOTES: 'lakshya_study_notes_v1',
  LANG: 'lakshya_study_lang_v1',
  INITIALIZED: 'lakshya_study_clean_v2',
};

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function offsetDateKey(baseDateKey: string, offsetDays: number): string {
  const dt = parseDateKey(baseDateKey);
  dt.setDate(dt.getDate() + offsetDays);
  return getLocalDateKey(dt);
}

export function getLastNDays(n: number, endKey: string = getLocalDateKey()): string[] {
  const result: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    result.push(offsetDateKey(endKey, -i));
  }
  return result;
}

export function formatReadableDate(dateKey: string, lang: Language): string {
  const today = getLocalDateKey();
  const yesterday = offsetDateKey(today, -1);
  const dt = parseDateKey(dateKey);

  const formatted = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);

  if (dateKey === today) {
    return lang === 'hi' ? `आज, ${formatted}` : `Today, ${formatted}`;
  }
  if (dateKey === yesterday) {
    return lang === 'hi' ? `कल, ${formatted}` : `Yesterday, ${formatted}`;
  }
  return formatted;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadInitialStudyState(): {
  records: Record<string, DailyStudyRecord>;
  templates: RecurringTemplate[];
  doubts: DoubtThread[];
  notes: StudyNote[];
  language: Language;
} {
  try {
    const initialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
    const savedLang = (localStorage.getItem(STORAGE_KEYS.LANG) as Language) || 'hi';

    if (!initialized) {
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify({}));
      localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.DOUBTS, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify([]));
      localStorage.removeItem('lakshya_study_init_v1');
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, '1');
      return {
        records: {},
        templates: [],
        doubts: [],
        notes: [],
        language: savedLang === 'en' ? 'en' : 'hi',
      };
    }

    const rawRecords = localStorage.getItem(STORAGE_KEYS.RECORDS);
    const rawTemplates = localStorage.getItem(STORAGE_KEYS.TEMPLATES);
    const rawDoubts = localStorage.getItem(STORAGE_KEYS.DOUBTS);
    const rawNotes = localStorage.getItem(STORAGE_KEYS.NOTES);

    const records: Record<string, DailyStudyRecord> = rawRecords ? JSON.parse(rawRecords) : {};
    const templates: RecurringTemplate[] = rawTemplates ? JSON.parse(rawTemplates) : [];
    const doubts: DoubtThread[] = rawDoubts ? JSON.parse(rawDoubts) : [];
    const notes: StudyNote[] = rawNotes ? JSON.parse(rawNotes) : [];

    // Ensure today has any active recurring templates synced without overwriting existing items
    const todayKey = getLocalDateKey();
    const todayRec = records[todayKey] || { date: todayKey, targets: [] };
    const existingTemplateIds = new Set(
      todayRec.targets.map((t) => t.recurringTemplateId).filter(Boolean)
    );

    const activeTemplates = templates.filter((tpl) => tpl.active);
    let mutated = false;
    for (const tpl of activeTemplates) {
      if (!existingTemplateIds.has(tpl.id)) {
        todayRec.targets.push({
          id: createId('tgt'),
          title: tpl.title,
          subject: tpl.subject,
          timeSlot: tpl.timeSlot,
          scheduledTime: tpl.scheduledTime,
          durationMinutes: tpl.durationMinutes,
          priority: tpl.priority,
          notes: tpl.notes,
          completed: false,
          recurringTemplateId: tpl.id,
          createdAt: new Date().toISOString(),
        });
        mutated = true;
      }
    }

    if (mutated) {
      records[todayKey] = todayRec;
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
    }

    return {
      records,
      templates,
      doubts,
      notes,
      language: savedLang === 'en' ? 'en' : 'hi',
    };
  } catch {
    return {
      records: {},
      templates: [],
      doubts: [],
      notes: [],
      language: 'hi',
    };
  }
}

export function saveNotes(notes: StudyNote[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
  } catch {
    // Ignore storage quota issues
  }
}

export function saveRecords(records: Record<string, DailyStudyRecord>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
  } catch {
    // Ignore storage quota issues silently
  }
}

export function saveTemplates(templates: RecurringTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  } catch {
    // Ignore
  }
}

export function saveDoubts(doubts: DoubtThread[]): void {
  try {
    // Keep latest 25 doubt threads so localStorage stays lean
    const trimmed = doubts.slice(0, 25);
    localStorage.setItem(STORAGE_KEYS.DOUBTS, JSON.stringify(trimmed));
  } catch {
    // If images made storage full, strip image thumbnails from older threads and retry
    try {
      const stripped = doubts.slice(0, 15).map((thread, index) => ({
        ...thread,
        messages: thread.messages.map((msg) => ({
          ...msg,
          imageDataUrl: index < 3 ? msg.imageDataUrl : undefined,
        })),
      }));
      localStorage.setItem(STORAGE_KEYS.DOUBTS, JSON.stringify(stripped));
    } catch {
      // Ignore
    }
  }
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LANG, lang);
  } catch {
    // Ignore
  }
}

export const CLASS_SESSION_PREFIX = '[Class] ';

export function isClassSessionLog(session: { title?: string } | null | undefined): boolean {
  return Boolean(session?.title && session.title.startsWith(CLASS_SESSION_PREFIX));
}

export function stripClassSessionPrefix(title: string): string {
  return title.startsWith(CLASS_SESSION_PREFIX)
    ? title.slice(CLASS_SESSION_PREFIX.length).trim()
    : title;
}

export function calculateStreakStats(
  records: Record<string, DailyStudyRecord>,
  focusSessions: Array<{ date: string; title: string; durationMinutes: number }> = []
): StreakStats {
  const todayKey = getLocalDateKey();
  const activeDatesSet = new Set<string>();

  let totalCompletedGoals = 0;
  let totalPlannedGoals = 0;
  let totalStudyMinutes = 0;
  let totalClassMinutes = 0;
  let todayClassMinutes = 0;

  for (const [dateKey, rec] of Object.entries(records)) {
    const targets = rec?.targets || [];
    let completedOnDay = 0;
    for (const t of targets) {
      totalPlannedGoals += 1;
      if (t.completed) {
        completedOnDay += 1;
        totalCompletedGoals += 1;
        totalStudyMinutes += t.durationMinutes || 0;
      }
    }
    if (completedOnDay > 0) {
      activeDatesSet.add(dateKey);
    }
  }

  for (const session of focusSessions) {
    if (!isClassSessionLog(session)) continue;
    const mins = Math.max(0, Math.round(session.durationMinutes || 0));
    if (mins <= 0) continue;
    totalClassMinutes += mins;
    totalStudyMinutes += mins;
    if (session.date) {
      activeDatesSet.add(session.date);
    }
    if (session.date === todayKey) {
      todayClassMinutes += mins;
    }
  }

  // Current streak: count backwards from today; if today has 0 completed so far, check from yesterday
  let currentStreak = 0;
  let cursor = activeDatesSet.has(todayKey) ? todayKey : offsetDateKey(todayKey, -1);
  while (activeDatesSet.has(cursor)) {
    currentStreak += 1;
    cursor = offsetDateKey(cursor, -1);
  }

  // Longest streak across all sorted active dates
  const sortedActiveDates = Array.from(activeDatesSet).sort();
  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < sortedActiveDates.length; i++) {
    if (i === 0) {
      running = 1;
    } else {
      const expectedNext = offsetDateKey(sortedActiveDates[i - 1], 1);
      if (sortedActiveDates[i] === expectedNext) {
        running += 1;
      } else {
        running = 1;
      }
    }
    if (running > longestStreak) {
      longestStreak = running;
    }
  }

  const todayTargets: StudyTarget[] = records[todayKey]?.targets || [];
  const todayCompleted = todayTargets.filter((t) => t.completed).length;
  const todayTotal = todayTargets.length;
  const todayTargetMinutes = todayTargets
    .filter((t) => t.completed)
    .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);
  const todayStudiedMinutes = todayTargetMinutes + todayClassMinutes;
  const todayPlannedMinutes = todayTargets.reduce((sum, t) => sum + (t.durationMinutes || 0), 0);

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    totalCompletedGoals,
    totalPlannedGoals,
    totalStudyMinutes,
    totalClassMinutes,
    activeDaysCount: activeDatesSet.size,
    todayCompleted,
    todayTotal,
    todayStudiedMinutes,
    todayClassMinutes,
    todayPlannedMinutes,
  };
}

export function getSubjectCompletionBreakdown(
  records: Record<string, DailyStudyRecord>
): Array<{ subject: SubjectId; completed: number; total: number }> {
  const counts: Record<SubjectId, { completed: number; total: number }> = {
    math: { completed: 0, total: 0 },
    english: { completed: 0, total: 0 },
    science: { completed: 0, total: 0 },
    hindi: { completed: 0, total: 0 },
    gk: { completed: 0, total: 0 },
    other: { completed: 0, total: 0 },
  };

  for (const rec of Object.values(records)) {
    for (const t of rec?.targets || []) {
      const key: SubjectId = counts[t.subject] ? t.subject : 'other';
      counts[key].total += 1;
      if (t.completed) {
        counts[key].completed += 1;
      }
    }
  }

  return (Object.keys(counts) as SubjectId[])
    .map((subject) => ({
      subject,
      completed: counts[subject].completed,
      total: counts[subject].total,
    }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.completed - a.completed || b.total - a.total);
}
