import type { DailyStudyRecord, Language, StreakStats } from '../types';

export type BadgeId =
  | 'first_task'
  | 'perfect_day'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30'
  | 'tasks_25'
  | 'tasks_100'
  | 'study_10h';

export type BadgeIconName =
  | 'check'
  | 'sparkles'
  | 'flame'
  | 'award'
  | 'crown'
  | 'target'
  | 'trophy'
  | 'clock';

export type BadgeTheme = 'emerald' | 'amber' | 'orange' | 'violet' | 'blue' | 'indigo' | 'rose' | 'teal';

export interface BadgeDefinition {
  id: BadgeId;
  icon: BadgeIconName;
  theme: BadgeTheme;
  target: number;
  titleHi: string;
  titleEn: string;
  descHi: string;
  descEn: string;
  unitHi: string;
  unitEn: string;
}

export interface EvaluatedBadge extends BadgeDefinition {
  current: number;
  progressPct: number;
  unlocked: boolean;
  unlockedAt?: string;
}

const UNLOCKED_BADGES_STORAGE_KEY = 'lakshyastudy_unlocked_badges_v1';

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first_task',
    icon: 'check',
    theme: 'emerald',
    target: 1,
    titleHi: 'पहला कदम',
    titleEn: 'First Step',
    descHi: 'अपना पहला स्टडी टारगेट पूरा करें',
    descEn: 'Complete your very first study target',
    unitHi: 'टारगेट',
    unitEn: 'task',
  },
  {
    id: 'perfect_day',
    icon: 'sparkles',
    theme: 'teal',
    target: 1,
    titleHi: 'परफेक्ट डे',
    titleEn: 'Perfect Day',
    descHi: 'किसी एक दिन के 100% टारगेट पूरे करें',
    descEn: 'Finish 100% of your targets in a single day',
    unitHi: 'दिन',
    unitEn: 'day',
  },
  {
    id: 'streak_3',
    icon: 'flame',
    theme: 'amber',
    target: 3,
    titleHi: '3-दिन स्ट्रीक',
    titleEn: '3-Day Streak',
    descHi: 'लगातार 3 दिनों तक रोज़ पढ़ाई करें',
    descEn: 'Maintain a 3-day consecutive study streak',
    unitHi: 'दिन',
    unitEn: 'days',
  },
  {
    id: 'streak_7',
    icon: 'award',
    theme: 'orange',
    target: 7,
    titleHi: '7-दिन स्ट्रीक',
    titleEn: '7-Day Streak',
    descHi: 'पूरे 1 हफ्ते की लगातार स्टडी स्ट्रीक बनाएं',
    descEn: 'Maintain a 7-day consecutive study streak',
    unitHi: 'दिन',
    unitEn: 'days',
  },
  {
    id: 'tasks_25',
    icon: 'target',
    theme: 'blue',
    target: 25,
    titleHi: '25 टारगेट पूरे',
    titleEn: '25 Tasks Completed',
    descHi: 'कुल 25 स्टडी टारगेट सफलतापूर्वक पूरे करें',
    descEn: 'Complete 25 study targets overall',
    unitHi: 'टारगेट',
    unitEn: 'tasks',
  },
  {
    id: 'study_10h',
    icon: 'clock',
    theme: 'indigo',
    target: 600,
    titleHi: '10 घंटे गहन पढ़ाई',
    titleEn: '10 Hours Studied',
    descHi: 'कुल 600 मिनट (10 घंटे) की पढ़ाई पूरी करें',
    descEn: 'Log 600 minutes (10 hours) of completed study',
    unitHi: 'मिनट',
    unitEn: 'min',
  },
  {
    id: 'tasks_100',
    icon: 'trophy',
    theme: 'violet',
    target: 100,
    titleHi: '100 टारगेट चैंपियन',
    titleEn: '100 Tasks Completed',
    descHi: 'कुल 100 स्टडी टारगेट पूरे करने का मील का पत्थर',
    descEn: 'Reach the milestone of 100 completed study tasks',
    unitHi: 'टारगेट',
    unitEn: 'tasks',
  },
  {
    id: 'streak_30',
    icon: 'crown',
    theme: 'rose',
    target: 30,
    titleHi: '30-दिन मास्टर स्ट्रीक',
    titleEn: '30-Day Streak',
    descHi: 'लगातार 30 दिनों तक अटूट स्टडी स्ट्रीक रखें',
    descEn: 'Maintain an unbroken 30-day study streak',
    unitHi: 'दिन',
    unitEn: 'days',
  },
];

export function loadUnlockedBadgeMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(UNLOCKED_BADGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveUnlockedBadgeMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(UNLOCKED_BADGES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function countPerfectDays(records: Record<string, DailyStudyRecord>): number {
  let count = 0;
  for (const rec of Object.values(records)) {
    const targets = rec?.targets || [];
    if (targets.length > 0 && targets.every((t) => t.completed)) {
      count += 1;
    }
  }
  return count;
}

function getMetricForBadge(
  id: BadgeId,
  records: Record<string, DailyStudyRecord>,
  stats: StreakStats
): number {
  const bestStreak = Math.max(stats.currentStreak, stats.longestStreak);
  switch (id) {
    case 'first_task':
    case 'tasks_25':
    case 'tasks_100':
      return stats.totalCompletedGoals;
    case 'perfect_day':
      return countPerfectDays(records);
    case 'streak_3':
    case 'streak_7':
    case 'streak_30':
      return bestStreak;
    case 'study_10h':
      return stats.totalStudyMinutes;
  }
}

/**
 * Evaluates all milestone badges and persists any newly unlocked badges to localStorage.
 * Returns both the full evaluated list and any badges newly unlocked during this sync.
 */
export function evaluateAndSyncBadges(
  records: Record<string, DailyStudyRecord>,
  stats: StreakStats
): { badges: EvaluatedBadge[]; newlyUnlocked: EvaluatedBadge[] } {
  const stored = loadUnlockedBadgeMap();
  const nowIso = new Date().toISOString();
  let mutated = false;
  const newlyUnlocked: EvaluatedBadge[] = [];

  const badges: EvaluatedBadge[] = BADGE_DEFINITIONS.map((def) => {
    const rawCurrent = getMetricForBadge(def.id, records, stats);
    const previouslyUnlockedAt = stored[def.id];
    const metNow = rawCurrent >= def.target;
    const unlocked = Boolean(previouslyUnlockedAt) || metNow;

    let unlockedAt = previouslyUnlockedAt;
    if (metNow && !previouslyUnlockedAt) {
      unlockedAt = nowIso;
      stored[def.id] = nowIso;
      mutated = true;
    }

    const clampedCurrent = unlocked ? Math.max(rawCurrent, def.target) : Math.min(rawCurrent, def.target);
    const progressPct = unlocked
      ? 100
      : Math.min(99, Math.round((clampedCurrent / def.target) * 100));

    const evaluated: EvaluatedBadge = {
      ...def,
      current: clampedCurrent,
      progressPct,
      unlocked,
      unlockedAt,
    };

    if (metNow && !previouslyUnlockedAt) {
      newlyUnlocked.push(evaluated);
    }

    return evaluated;
  });

  if (mutated) {
    saveUnlockedBadgeMap(stored);
  }

  return { badges, newlyUnlocked };
}

export function formatBadgeUnlockedDate(iso: string | undefined, lang: Language): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function getBadgeThemeClasses(theme: BadgeTheme): {
  iconBg: string;
  cardBorder: string;
  cardBg: string;
  accentText: string;
  barBg: string;
} {
  switch (theme) {
    case 'emerald':
      return {
        iconBg: 'bg-emerald-600 text-white',
        cardBorder: 'border-emerald-200/90',
        cardBg: 'from-emerald-50/80 to-white',
        accentText: 'text-emerald-800',
        barBg: 'bg-emerald-600',
      };
    case 'teal':
      return {
        iconBg: 'bg-teal-600 text-white',
        cardBorder: 'border-emerald-200/90',
        cardBg: 'from-emerald-50/75 to-white',
        accentText: 'text-emerald-800',
        barBg: 'bg-teal-600',
      };
    case 'amber':
      return {
        iconBg: 'bg-amber-500 text-white',
        cardBorder: 'border-amber-200/90',
        cardBg: 'from-amber-50/85 to-white',
        accentText: 'text-amber-800',
        barBg: 'bg-amber-500',
      };
    case 'orange':
      return {
        iconBg: 'bg-orange-500 text-white',
        cardBorder: 'border-amber-200/90',
        cardBg: 'from-amber-50/85 to-white',
        accentText: 'text-amber-900',
        barBg: 'bg-orange-500',
      };
    case 'blue':
      return {
        iconBg: 'bg-blue-600 text-white',
        cardBorder: 'border-blue-200/90',
        cardBg: 'from-blue-50/80 to-white',
        accentText: 'text-blue-800',
        barBg: 'bg-blue-600',
      };
    case 'indigo':
      return {
        iconBg: 'bg-indigo-600 text-white',
        cardBorder: 'border-indigo-200/90',
        cardBg: 'from-indigo-50/80 to-white',
        accentText: 'text-indigo-800',
        barBg: 'bg-indigo-600',
      };
    case 'violet':
      return {
        iconBg: 'bg-violet-600 text-white',
        cardBorder: 'border-violet-200/90',
        cardBg: 'from-violet-50/80 to-white',
        accentText: 'text-violet-800',
        barBg: 'bg-violet-600',
      };
    case 'rose':
      return {
        iconBg: 'bg-rose-600 text-white',
        cardBorder: 'border-rose-200/90',
        cardBg: 'from-rose-50/80 to-white',
        accentText: 'text-rose-800',
        barBg: 'bg-rose-600',
      };
  }
}
