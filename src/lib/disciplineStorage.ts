import type { StreakStats } from '../types';
import { getLastNDays, getLocalDateKey, offsetDateKey } from './studyStorage';

export type DisciplineCategory = 'study' | 'focus' | 'health' | 'mindset';
export type DisciplineStatus = 'done' | 'missed' | 'pending';

export interface DisciplineRule {
  id: string;
  labelEn: string;
  labelHi: string;
  category: DisciplineCategory;
  isDefault?: boolean;
  createdAt: string;
}

export interface DisciplineDayEntry {
  date: string; // YYYY-MM-DD
  /** ruleId -> 'done' | 'missed' */
  statuses: Record<string, DisciplineStatus>;
  /** Optional honest reason for any missed rule */
  missReasons: Record<string, string>;
  /** Quick reflection fields */
  biggestWin?: string;
  distractionFix?: string;
  updatedAt: string;
}

export interface PersonalRewardPerk {
  id: string;
  title: string;
  goalType: 'streak' | 'xp' | 'perfectDays';
  goalValue: number;
  claimed: boolean;
  claimedAt?: string;
  createdAt: string;
}

export interface DisciplineState {
  rules: DisciplineRule[];
  logs: Record<string, DisciplineDayEntry>;
  rewards: PersonalRewardPerk[];
}

export interface DisciplineRank {
  level: number;
  titleEn: string;
  titleHi: string;
  minXp: number;
  nextXp: number | null;
}

export interface DisciplinePerk {
  id: string;
  titleEn: string;
  titleHi: string;
  descEn: string;
  descHi: string;
  progress: number;
  target: number;
  unlocked: boolean;
  xpBonus: number;
}

export interface DailyTrendPoint {
  dateKey: string;
  shortLabel: string;
  score: number | null; // null if nothing logged that day
  done: number;
  missed: number;
  total: number;
}

export interface RuleConsistencyItem {
  rule: DisciplineRule;
  doneCount: number;
  missedCount: number;
  loggedCount: number;
  ratePct: number;
}

export interface DisciplineAnalytics {
  todayScore: number;
  todayDone: number;
  todayMissed: number;
  todayPending: number;
  totalRules: number;
  loggedDaysCount: number;
  currentStreak: number;
  bestStreak: number;
  perfectDaysCount: number;
  totalWins: number;
  totalMisses: number;
  reflectionCount: number;
  recent7Avg: number | null;
  prev7Avg: number | null;
  deltaPct: number | null;
  trend: 'improving' | 'steady' | 'declining' | 'new';
  last14Days: DailyTrendPoint[];
  ruleConsistency: RuleConsistencyItem[];
  totalXp: number;
  rank: DisciplineRank;
  rankProgressPct: number;
  perks: DisciplinePerk[];
  unlockedPerksCount: number;
}

const STORAGE_KEY = 'lakshyastudy_discipline_v1';

export const DISCIPLINE_RANKS: DisciplineRank[] = [
  { level: 1, titleEn: 'Starting Spark', titleHi: 'नई शुरुआत', minXp: 0, nextXp: 150 },
  { level: 2, titleEn: 'Steady Builder', titleHi: 'नियमित साधक', minXp: 150, nextXp: 400 },
  { level: 3, titleEn: 'Focused Learner', titleHi: 'एकाग्र छात्र', minXp: 400, nextXp: 750 },
  { level: 4, titleEn: 'Iron Routine', titleHi: 'मज़बूत अनुशासन', minXp: 750, nextXp: 1200 },
  { level: 5, titleEn: 'Consistent Warrior', titleHi: 'अटूट योद्धा', minXp: 1200, nextXp: 1850 },
  { level: 6, titleEn: 'Top-Rank Mindset', titleHi: 'टॉप-रैंक माइंडसेट', minXp: 1850, nextXp: null },
];

export const DEFAULT_DISCIPLINE_RULES: DisciplineRule[] = [
  {
    id: 'rule_wake_early',
    labelEn: 'Woke up on time & started first study slot',
    labelHi: 'समय पर उठा और पहला स्टडी स्लॉट शुरू किया',
    category: 'health',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_study_targets',
    labelEn: 'Completed today’s planned study targets',
    labelHi: 'आज के तय सभी स्टडी टारगेट पूरे किए',
    category: 'study',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_no_phone',
    labelEn: 'Zero reels / social media during study hours',
    labelHi: 'पढ़ाई के समय फ़ोन / रील्स से पूरी दूरी रखी',
    category: 'focus',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_revision_errors',
    labelEn: 'Revised notes & updated mistake notebook',
    labelHi: 'नोट्स रिवाइज़ किए और मिस्टेक नोटबुक अपडेट की',
    category: 'study',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_deep_focus',
    labelEn: 'Finished distraction-free focus or class session',
    labelHi: 'बिना भटकाव फोकस या क्लास सेशन पूरा किया',
    category: 'focus',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_workout',
    labelEn: 'Gym / exercise / physical movement',
    labelHi: 'जिम / व्यायाम / शारीरिक गतिविधि पूरी की',
    category: 'health',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_sleep',
    labelEn: 'Protected sleep (7+ hrs) & stayed off screens late',
    labelHi: '7+ घंटे की नींद सुरक्षित रखी, देर रात स्क्रीन नहीं देखी',
    category: 'health',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule_honest_review',
    labelEn: 'Honest end-of-day check-in & planned tomorrow',
    labelHi: 'दिन के अंत में ईमानदार समीक्षा और कल की योजना बनाई',
    category: 'mindset',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

export const DEFAULT_PERSONAL_REWARDS: PersonalRewardPerk[] = [
  {
    id: 'rwd_treat',
    title: 'Favorite snack or coffee treat',
    goalType: 'streak',
    goalValue: 3,
    claimed: false,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rwd_movie',
    title: 'Guilt-free movie or cricket match evening',
    goalType: 'streak',
    goalValue: 7,
    claimed: false,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

export function loadDisciplineState(): DisciplineState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        rules: DEFAULT_DISCIPLINE_RULES,
        logs: {},
        rewards: DEFAULT_PERSONAL_REWARDS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<DisciplineState>;
    return {
      rules:
        Array.isArray(parsed.rules) && parsed.rules.length > 0
          ? parsed.rules
          : DEFAULT_DISCIPLINE_RULES,
      logs: parsed.logs && typeof parsed.logs === 'object' && !Array.isArray(parsed.logs)
        ? parsed.logs
        : {},
      rewards: Array.isArray(parsed.rewards) ? parsed.rewards : DEFAULT_PERSONAL_REWARDS,
    };
  } catch {
    return {
      rules: DEFAULT_DISCIPLINE_RULES,
      logs: {},
      rewards: DEFAULT_PERSONAL_REWARDS,
    };
  }
}

export function saveDisciplineState(state: DisciplineState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function getDayScore(
  entry: DisciplineDayEntry | undefined,
  rules: DisciplineRule[]
): { done: number; missed: number; pending: number; score: number; hasAnyAction: boolean } {
  const total = rules.length;
  if (total === 0) {
    return { done: 0, missed: 0, pending: 0, score: 0, hasAnyAction: false };
  }
  let done = 0;
  let missed = 0;
  for (const rule of rules) {
    const st = entry?.statuses?.[rule.id];
    if (st === 'done') done++;
    else if (st === 'missed') missed++;
  }
  const pending = Math.max(0, total - done - missed);
  const score = Math.round((done / total) * 100);
  return { done, missed, pending, score, hasAnyAction: done > 0 || missed > 0 };
}

function getRankForXp(xp: number): { rank: DisciplineRank; progressPct: number } {
  let current = DISCIPLINE_RANKS[0];
  for (const r of DISCIPLINE_RANKS) {
    if (xp >= r.minXp) current = r;
  }
  if (current.nextXp === null) {
    return { rank: current, progressPct: 100 };
  }
  const span = Math.max(1, current.nextXp - current.minXp);
  const pct = Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / span) * 100)));
  return { rank: current, progressPct: pct };
}

export function computeDisciplineAnalytics(
  state: DisciplineState,
  studyStats: StreakStats,
  selectedDate: string = getLocalDateKey()
): DisciplineAnalytics {
  const todayKey = getLocalDateKey();
  const { rules, logs } = state;
  const totalRules = rules.length;

  const selectedEntry = logs[selectedDate];
  const selStats = getDayScore(selectedEntry, rules);

  // Aggregate lifetime stats over all logged days
  let loggedDaysCount = 0;
  let perfectDaysCount = 0;
  let totalWins = 0;
  let totalMisses = 0;
  let reflectionCount = 0;
  let strongDaysCount = 0; // >= 80%
  let phoneFreeWins = 0;

  const qualifiedStreakDates = new Set<string>();

  for (const [dateKey, entry] of Object.entries(logs)) {
    const dayRes = getDayScore(entry, rules);
    if (dayRes.hasAnyAction) {
      loggedDaysCount++;
      totalWins += dayRes.done;
      totalMisses += dayRes.missed;
      if (dayRes.score === 100 && totalRules > 0) perfectDaysCount++;
      if (dayRes.score >= 80) strongDaysCount++;
      if (dayRes.score >= 70) qualifiedStreakDates.add(dateKey);
      if (entry.statuses?.rule_no_phone === 'done') phoneFreeWins++;
    }
    if ((entry.biggestWin || '').trim() || (entry.distractionFix || '').trim()) {
      reflectionCount++;
    }
  }

  // Current streak (consecutive days >= 70% ending today or yesterday)
  let currentStreak = 0;
  let cursor = qualifiedStreakDates.has(todayKey) ? todayKey : offsetDateKey(todayKey, -1);
  while (qualifiedStreakDates.has(cursor)) {
    currentStreak++;
    cursor = offsetDateKey(cursor, -1);
  }

  // Best streak
  const sortedDates = Array.from(qualifiedStreakDates).sort();
  let bestStreak = 0;
  let running = 0;
  for (let i = 0; i < sortedDates.length; i++) {
    if (i === 0) {
      running = 1;
    } else if (offsetDateKey(sortedDates[i - 1], 1) === sortedDates[i]) {
      running++;
    } else {
      running = 1;
    }
    if (running > bestStreak) bestStreak = running;
  }

  // Last 14 days trend chart
  const last14Keys = getLastNDays(14, todayKey);
  const last14Days: DailyTrendPoint[] = last14Keys.map((dk) => {
    const entry = logs[dk];
    const r = getDayScore(entry, rules);
    const [, m, d] = dk.split('-');
    return {
      dateKey: dk,
      shortLabel: `${Number(d)}/${Number(m)}`,
      score: r.hasAnyAction ? r.score : null,
      done: r.done,
      missed: r.missed,
      total: totalRules,
    };
  });

  // Recent 7 days avg vs previous 7 days avg (improvement engine)
  const recent7 = last14Days.slice(7).filter((d) => d.score !== null);
  const prev7 = last14Days.slice(0, 7).filter((d) => d.score !== null);

  const recent7Avg =
    recent7.length > 0
      ? Math.round(recent7.reduce((sum, d) => sum + (d.score || 0), 0) / recent7.length)
      : null;
  const prev7Avg =
    prev7.length > 0
      ? Math.round(prev7.reduce((sum, d) => sum + (d.score || 0), 0) / prev7.length)
      : null;

  let deltaPct: number | null = null;
  let trend: DisciplineAnalytics['trend'] = 'new';

  if (recent7Avg !== null && prev7Avg !== null) {
    deltaPct = recent7Avg - prev7Avg;
    if (deltaPct >= 3) trend = 'improving';
    else if (deltaPct <= -3) trend = 'declining';
    else trend = 'steady';
  } else if (recent7.length >= 2) {
    // Compare first half vs latest logged day to still give honest live feedback
    const latest = recent7[recent7.length - 1].score || 0;
    const earlierAvg =
      recent7
        .slice(0, -1)
        .reduce((sum, d) => sum + (d.score || 0), 0) / Math.max(1, recent7.length - 1);
    deltaPct = Math.round(latest - earlierAvg);
    if (deltaPct >= 3) trend = 'improving';
    else if (deltaPct <= -3) trend = 'declining';
    else trend = 'steady';
  }

  // Per-rule consistency over last 14 days
  const ruleConsistency: RuleConsistencyItem[] = rules
    .map((rule) => {
      let doneCount = 0;
      let missedCount = 0;
      for (const dk of last14Keys) {
        const st = logs[dk]?.statuses?.[rule.id];
        if (st === 'done') doneCount++;
        else if (st === 'missed') missedCount++;
      }
      const loggedCount = doneCount + missedCount;
      const ratePct = loggedCount > 0 ? Math.round((doneCount / loggedCount) * 100) : 0;
      return { rule, doneCount, missedCount, loggedCount, ratePct };
    })
    .sort((a, b) => b.ratePct - a.ratePct || b.doneCount - a.doneCount);

  // Discipline XP: combines real discipline check-offs + honest reflection + synced study effort
  const baseXp =
    totalWins * 15 +
    strongDaysCount * 25 +
    perfectDaysCount * 40 +
    reflectionCount * 10 +
    studyStats.totalCompletedGoals * 5 +
    Math.floor(studyStats.totalStudyMinutes / 60) * 10;

  const studyHoursTotal = Math.floor(studyStats.totalStudyMinutes / 60);

  const perks: DisciplinePerk[] = [
    {
      id: 'perk_first_day',
      titleEn: 'First Step Taken',
      titleHi: 'पहला कदम पूरा',
      descEn: 'Complete at least 1 honest discipline check-in',
      descHi: 'कम से कम 1 दिन का ईमानदार चेक-इन पूरा करें',
      progress: Math.min(1, loggedDaysCount),
      target: 1,
      unlocked: loggedDaysCount >= 1,
      xpBonus: 25,
    },
    {
      id: 'perk_streak_3',
      titleEn: '3-Day Clean Start',
      titleHi: '3-दिन की साफ़ शुरुआत',
      descEn: 'Maintain ≥70% discipline score for 3 straight days',
      descHi: 'लगातार 3 दिन ≥70% अनुशासन स्कोर बनाए रखें',
      progress: Math.min(3, Math.max(currentStreak, bestStreak)),
      target: 3,
      unlocked: Math.max(currentStreak, bestStreak) >= 3,
      xpBonus: 50,
    },
    {
      id: 'perk_perfect_1',
      titleEn: '100% Zero-Excuses Day',
      titleHi: '100% बिना बहाने का दिन',
      descEn: 'Check off every single discipline rule in one day',
      descHi: 'एक ही दिन में हर अनुशासन नियम पूरा करें',
      progress: Math.min(1, perfectDaysCount),
      target: 1,
      unlocked: perfectDaysCount >= 1,
      xpBonus: 60,
    },
    {
      id: 'perk_phone_free_5',
      titleEn: 'Phone-Free Focus',
      titleHi: 'फ़ोन-मुक्त एकाग्रता',
      descEn: 'Avoid reels & distractions during study on 5 days',
      descHi: '5 दिन पढ़ाई के दौरान रील्स और फ़ोन से दूरी रखें',
      progress: Math.min(5, phoneFreeWins),
      target: 5,
      unlocked: phoneFreeWins >= 5,
      xpBonus: 75,
    },
    {
      id: 'perk_honest_7',
      titleEn: 'Self-Awareness Builder',
      titleHi: 'आत्म-विश्लेषण शक्ति',
      descEn: 'Write 7 honest daily reflection check-ins',
      descHi: '7 दिन ईमानदार समीक्षा (Reflection) लिखें',
      progress: Math.min(7, reflectionCount),
      target: 7,
      unlocked: reflectionCount >= 7,
      xpBonus: 75,
    },
    {
      id: 'perk_streak_7',
      titleEn: '7-Day Iron Week',
      titleHi: '7-दिन अटूट सप्ताह',
      descEn: 'Keep ≥70% discipline for a full week',
      descHi: 'पूरे 7 दिन लगातार ≥70% अनुशासन रखें',
      progress: Math.min(7, Math.max(currentStreak, bestStreak)),
      target: 7,
      unlocked: Math.max(currentStreak, bestStreak) >= 7,
      xpBonus: 120,
    },
    {
      id: 'perk_study_10h',
      titleEn: 'Deep Study Synergy',
      titleHi: 'गहरी पढ़ाई तालमेल',
      descEn: 'Log 10+ total hours of study/classes inside the app',
      descHi: 'ऐप में कुल 10+ घंटे पढ़ाई/क्लास पूरी करें',
      progress: Math.min(10, studyHoursTotal),
      target: 10,
      unlocked: studyHoursTotal >= 10,
      xpBonus: 100,
    },
    {
      id: 'perk_streak_14',
      titleEn: '14-Day Momentum Shield',
      titleHi: '14-दिन मोमेंटम शील्ड',
      descEn: 'Stay ≥70% disciplined for 14 consecutive days',
      descHi: 'लगातार 14 दिन ≥70% अनुशासन बनाए रखें',
      progress: Math.min(14, Math.max(currentStreak, bestStreak)),
      target: 14,
      unlocked: Math.max(currentStreak, bestStreak) >= 14,
      xpBonus: 200,
    },
  ];

  const perkBonusXp = perks.reduce((sum, p) => sum + (p.unlocked ? p.xpBonus : 0), 0);
  const totalXp = baseXp + perkBonusXp;
  const { rank, progressPct } = getRankForXp(totalXp);

  return {
    todayScore: selStats.score,
    todayDone: selStats.done,
    todayMissed: selStats.missed,
    todayPending: selStats.pending,
    totalRules,
    loggedDaysCount,
    currentStreak,
    bestStreak,
    perfectDaysCount,
    totalWins,
    totalMisses,
    reflectionCount,
    recent7Avg,
    prev7Avg,
    deltaPct,
    trend,
    last14Days,
    ruleConsistency,
    totalXp,
    rank,
    rankProgressPct: progressPct,
    perks,
    unlockedPerksCount: perks.filter((p) => p.unlocked).length,
  };
}
