import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpenCheck,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Compass,
  Heart,
  Laptop,
  ListChecks,
  Search,
  Sparkles,
  Sun,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type { DailyStudyRecord, Language, StudyTarget } from '../types';
import {
  buildPlanTaskId,
  buildTargetsForPlanDay,
  DAILY_EXECUTION_STEPS,
  DAILY_QUESTION_TARGETS,
  FIXED_DAILY_TIMETABLE,
  isPlanTaskTitleMatch,
  loadPlan120Progress,
  MOCK_ANALYSIS_CHECKLIST,
  PERSONAL_ADVICE_RISHI,
  PLAN_120_SUMMARY,
  PLAN_MONTHS,
  savePlan120Progress,
  SSC_CGL_120_DAYS,
  SUCCESS_TARGETS_120,
  WEEKLY_TESTING_STRATEGY,
  type Plan120ProgressMap,
  type PlanDayItem,
  type PlanMonthId,
  type PlanSectionKey,
} from '../data/sscCgl120Plan';
import { getLocalDateKey } from '../lib/studyStorage';

type InnerTab = 'roadmap' | 'timetable' | 'strategy';
type DayFilter = 'all' | 'study' | 'tests' | 'rest' | 'completed';

interface SscPlan120ViewProps {
  lang: Language;
  records: Record<string, DailyStudyRecord>;
  onBulkAddPlanTargets: (
    batch: Record<string, StudyTarget[]>,
    label?: string
  ) => { addedTasks: number; affectedDays: number };
  onJumpToDateInRoutine: (dateKey: string) => void;
}

export function SscPlan120View({
  lang,
  records,
  onBulkAddPlanTargets,
  onJumpToDateInRoutine,
}: SscPlan120ViewProps) {
  const isHi = lang === 'hi';

  const [innerTab, setInnerTab] = useState<InnerTab>('roadmap');
  const [selectedMonth, setSelectedMonth] = useState<PlanMonthId | 'all'>('jan');
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [includeEvening, setIncludeEvening] = useState(false);
  const [progressMap, setProgressMap] = useState<Plan120ProgressMap>(loadPlan120Progress);
  const [syncToast, setSyncToast] = useState<{
    message: string;
    targetDate: string;
    addedTasks: number;
  } | null>(null);

  useEffect(() => {
    savePlan120Progress(progressMap);
  }, [progressMap]);

  useEffect(() => {
    if (!syncToast) return;
    const t = window.setTimeout(() => setSyncToast(null), 6500);
    return () => window.clearTimeout(t);
  }, [syncToast]);

  // Compute synced & completed status across all 120 days from BOTH local check-offs and Daily Routine records
  const dayStatsMap = useMemo(() => {
    const studySections: PlanSectionKey[] = ['maths', 'english', 'gk', 'reasoning', 'revision'];
    const map = new Map<
      number,
      {
        syncedCount: number;
        totalExpected: number;
        isSynced: boolean;
        completedSections: Record<PlanSectionKey, boolean>;
        allCompleted: boolean;
      }
    >();

    for (const day of SSC_CGL_120_DAYS) {
      if (day.isRest) {
        map.set(day.day, {
          syncedCount: 0,
          totalExpected: 0,
          isSynced: false,
          completedSections: {
            maths: false,
            english: false,
            gk: false,
            reasoning: false,
            revision: false,
            evening: false,
          },
          allCompleted: false,
        });
        continue;
      }

      const recTargets = records[day.dateKey]?.targets || [];
      let syncedCount = 0;
      const completedSections: Record<PlanSectionKey, boolean> = {
        maths: false,
        english: false,
        gk: false,
        reasoning: false,
        revision: false,
        evening: false,
      };

      for (const sec of studySections) {
        const detId = buildPlanTaskId(day.day, sec);
        const match = recTargets.find(
          (t) =>
            t.id === detId ||
            (isPlanTaskTitleMatch(t.title, day.day) &&
              t.title.toLowerCase().includes(sec === 'maths' ? 'maths' : sec))
        );
        if (match) syncedCount++;
        const localDone = Boolean(progressMap[`${day.day}_${sec}`]);
        completedSections[sec] = localDone || Boolean(match?.completed);
      }

      const allCompleted = studySections.every((sec) => completedSections[sec]);
      map.set(day.day, {
        syncedCount,
        totalExpected: studySections.length,
        isSynced: syncedCount >= 4,
        completedSections,
        allCompleted,
      });
    }

    return map;
  }, [records, progressMap]);

  const globalStats = useMemo(() => {
    let syncedDays = 0;
    let completedDays = 0;
    let completedTasks = 0;
    let nextUnfinishedDay: PlanDayItem | null = null;
    const studySections: PlanSectionKey[] = ['maths', 'english', 'gk', 'reasoning', 'revision'];

    for (const day of SSC_CGL_120_DAYS) {
      if (day.isRest) continue;
      const st = dayStatsMap.get(day.day);
      if (!st) continue;
      if (st.isSynced) syncedDays++;
      if (st.allCompleted) completedDays++;
      else if (!nextUnfinishedDay) nextUnfinishedDay = day;
      for (const sec of studySections) {
        if (st.completedSections[sec]) completedTasks++;
      }
    }

    const totalTasks = PLAN_120_SUMMARY.studyDays * studySections.length;
    return { syncedDays, completedDays, completedTasks, totalTasks, nextUnfinishedDay };
  }, [dayStatsMap]);

  const handleToggleSectionDone = (dayNum: number, sec: PlanSectionKey) => {
    const key = `${dayNum}_${sec}`;
    setProgressMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleWholeDayDone = (day: PlanDayItem) => {
    if (day.isRest) return;
    const st = dayStatsMap.get(day.day);
    const nextVal = !st?.allCompleted;
    const studySections: PlanSectionKey[] = ['maths', 'english', 'gk', 'reasoning', 'revision'];
    setProgressMap((prev) => {
      const copy = { ...prev };
      for (const sec of studySections) {
        copy[`${day.day}_${sec}`] = nextVal;
      }
      return copy;
    });
  };

  // ONE-CLICK: Push ALL 103 study days (section-wise) directly into Daily Routine
  const handleSyncFullPlan = () => {
    const nowIso = new Date().toISOString();
    const batch: Record<string, StudyTarget[]> = {};
    for (const day of SSC_CGL_120_DAYS) {
      if (day.isRest) continue;
      batch[day.dateKey] = buildTargetsForPlanDay(day, { includeEvening, createdAt: nowIso });
    }
    const result = onBulkAddPlanTargets(batch, 'full');
    setSyncToast({
      addedTasks: result.addedTasks,
      targetDate: '2027-01-01',
      message:
        result.addedTasks > 0
          ? isHi
            ? `पूरे 120-दिन प्लान के ${result.addedTasks} सेक्शन-वाइज़ टारगेट (${result.affectedDays} दिन) Daily Routine में जुड़ गए हैं।`
            : `Added ${result.addedTasks} section-wise tasks across ${result.affectedDays} study days into your Daily Routine.`
          : isHi
            ? 'पूरे 120-दिन के सभी टारगेट पहले से ही Daily Routine में मौजूद हैं।'
            : 'All 120-day plan tasks are already synced to your Daily Routine.',
    });
  };

  // ONE-CLICK: Push a single month (section-wise) into Daily Routine
  const handleSyncMonth = (monthId: PlanMonthId) => {
    const nowIso = new Date().toISOString();
    const monthMeta = PLAN_MONTHS.find((m) => m.id === monthId);
    const monthDays = SSC_CGL_120_DAYS.filter((d) => d.monthId === monthId && !d.isRest);
    const batch: Record<string, StudyTarget[]> = {};
    for (const day of monthDays) {
      batch[day.dateKey] = buildTargetsForPlanDay(day, { includeEvening, createdAt: nowIso });
    }
    const result = onBulkAddPlanTargets(batch, monthId);
    const firstDate = monthDays[0]?.dateKey || '2027-01-01';
    setSyncToast({
      addedTasks: result.addedTasks,
      targetDate: firstDate,
      message:
        result.addedTasks > 0
          ? isHi
            ? `${monthMeta?.titleHi || monthId} के ${result.addedTasks} टारगेट (${result.affectedDays} दिन) Daily Routine में जुड़ गए हैं।`
            : `Added ${result.addedTasks} section-wise tasks for ${monthMeta?.titleEn || monthId} (${result.affectedDays} days).`
          : isHi
            ? `${monthMeta?.titleHi || monthId} के सभी टारगेट पहले से जुड़े हुए हैं।`
            : `All tasks for ${monthMeta?.titleEn || monthId} are already in your Daily Routine.`,
    });
  };

  // Push any single day's 5 section-wise tasks into EITHER its calendar date OR today's Routine
  const handleSyncSingleDay = (day: PlanDayItem, toToday: boolean) => {
    if (day.isRest) return;
    const targetDate = toToday ? getLocalDateKey() : day.dateKey;
    const tasks = buildTargetsForPlanDay(day, { includeEvening });
    const result = onBulkAddPlanTargets({ [targetDate]: tasks }, `day_${day.day}`);
    setSyncToast({
      addedTasks: result.addedTasks,
      targetDate,
      message:
        result.addedTasks > 0
          ? isHi
            ? `Day ${day.day} के ${result.addedTasks} सेक्शन-वाइज़ टारगेट ${toToday ? 'आज के' : day.displayDate} Daily Routine में जुड़ गए।`
            : `Added ${result.addedTasks} tasks from Day ${day.day} (${day.displayDate}) into ${toToday ? "today's" : day.displayDate} Routine.`
          : isHi
            ? `Day ${day.day} के सभी टारगेट पहले से मौजूद हैं।`
            : `Day ${day.day} tasks are already present in that day's Routine.`,
    });
  };

  const activeMonthMeta = useMemo(
    () => (selectedMonth === 'all' ? null : PLAN_MONTHS.find((m) => m.id === selectedMonth) || null),
    [selectedMonth]
  );

  const filteredDays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SSC_CGL_120_DAYS.filter((day) => {
      if (selectedMonth !== 'all' && day.monthId !== selectedMonth) return false;
      const st = dayStatsMap.get(day.day);
      if (dayFilter === 'study' && day.isRest) return false;
      if (dayFilter === 'rest' && !day.isRest) return false;
      if (dayFilter === 'tests' && !day.isMockOrTestDay) return false;
      if (dayFilter === 'completed' && !st?.allCompleted) return false;
      if (q) {
        const hay = `${day.day} ${day.displayDate} ${day.maths || ''} ${day.english || ''} ${day.gk || ''} ${day.reasoning || ''} ${day.isRest ? 'rest sunday' : ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [selectedMonth, dayFilter, searchQuery, dayStatsMap]);

  const monthSyncCounts = useMemo(() => {
    const out: Record<PlanMonthId, { synced: number; total: number }> = {
      jan: { synced: 0, total: 0 },
      feb: { synced: 0, total: 0 },
      mar: { synced: 0, total: 0 },
      apr: { synced: 0, total: 0 },
    };
    for (const day of SSC_CGL_120_DAYS) {
      if (day.isRest) continue;
      out[day.monthId].total++;
      if (dayStatsMap.get(day.day)?.isSynced) out[day.monthId].synced++;
    }
    return out;
  }, [dayStatsMap]);

  const progressPct =
    globalStats.totalTasks > 0
      ? Math.round((globalStats.completedTasks / globalStats.totalTasks) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Hero Header & One-Click Master Sync */}
      <section className="overflow-hidden rounded-xl border border-indigo-200/80 bg-white shadow-xs">
        <div className="bg-gradient-to-r from-indigo-50/90 via-blue-50/55 to-white px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-700">
                <span>{isHi ? '1 जनवरी – 30 अप्रैल 2027' : 'Jan 1 – Apr 30, 2027'}</span>
                <span aria-hidden="true">·</span>
                <span>{isHi ? PLAN_120_SUMMARY.primaryTargetHi : PLAN_120_SUMMARY.primaryTargetEn}</span>
              </div>
              <h2 className="mt-1 flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                <Target className="h-5 w-5 shrink-0 text-indigo-700" />
                <span>
                  {isHi
                    ? '120-दिन SSC CGL Tier II मास्टर स्टडी प्लान'
                    : '120-Day SSC CGL Tier II Master Plan'}
                </span>
              </h2>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                {isHi
                  ? `${PLAN_120_SUMMARY.secondaryTargetHi} · एक क्लिक में सभी 103 दिनों के सेक्शन-वाइज़ टारगेट अपने Daily Routine में जोड़ें`
                  : `${PLAN_120_SUMMARY.secondaryTargetEn} · Push all 103 study days section-wise into your Daily Routine in one click`}
              </p>
            </div>

            {/* Primary One-Click Sync Controls */}
            <div className="flex flex-col gap-2 shrink-0 sm:items-end">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleSyncFullPlan}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-800 sm:w-auto sm:text-sm whitespace-nowrap"
              >
                <CalendarPlus className="h-4 w-4 shrink-0" />
                <span>
                  {isHi
                    ? 'सभी 103 दिन Routine में जोड़ें'
                    : 'Add All 103 Days to Daily Routine'}
                </span>
              </motion.button>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={includeEvening}
                    onChange={(e) => setIncludeEvening(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                  />
                  <span>{isHi ? 'शाम का जिम + क्लास भी शामिल करें' : 'Include Evening Gym + Classes'}</span>
                </label>

                {globalStats.nextUnfinishedDay && (
                  <button
                    type="button"
                    onClick={() => handleSyncSingleDay(globalStats.nextUnfinishedDay!, true)}
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    <span>
                      {isHi
                        ? `Day ${globalStats.nextUnfinishedDay.day} आज जोड़ें`
                        : `Add Day ${globalStats.nextUnfinishedDay.day} to Today`}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Compact Metrics Strip */}
          <div className="mt-5 grid grid-cols-2 divide-x divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-white/80 sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'कुल दिन / पढ़ाई' : 'Calendar / Study Days'}
              </p>
              <p className="mt-0.5 font-mono-num text-lg font-bold text-slate-900">
                120 <span className="text-xs font-medium text-slate-500">/ 103</span>
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'रविवार विश्राम' : 'Sundays Rest'}
              </p>
              <p className="mt-0.5 font-mono-num text-lg font-bold text-amber-700">
                17 <span className="text-xs font-medium text-slate-500">{isHi ? 'दिन' : 'days'}</span>
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'Routine में सिंक' : 'Synced to Routine'}
              </p>
              <p className="mt-0.5 font-mono-num text-lg font-bold text-indigo-700">
                {globalStats.syncedDays}
                <span className="text-xs font-medium text-slate-500"> / 103</span>
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'कुल प्रगति' : 'Overall Progress'}
              </p>
              <p className="mt-0.5 font-mono-num text-lg font-bold text-emerald-700">
                {progressPct}%{' '}
                <span className="text-xs font-medium text-slate-500">
                  ({globalStats.completedDays}d)
                </span>
              </p>
            </div>
          </div>

          {/* Slim Overall Progress Bar */}
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, progressPct)}%` }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600"
            />
          </div>
        </div>

        {/* Inner Workspace Switch Tabs */}
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-t border-slate-100 bg-slate-50/70 px-4 py-2 sm:px-6">
          {(
            [
              {
                id: 'roadmap',
                icon: Calendar,
                label: isHi ? '120-दिन रोडमैप' : '120-Day Roadmap',
              },
              {
                id: 'timetable',
                icon: Clock,
                label: isHi ? 'फिक्स टाइमटेबल व टारगेट' : 'Timetable & Targets',
              },
              {
                id: 'strategy',
                icon: Compass,
                label: isHi ? 'रणनीति, टेस्ट व सलाह' : 'Strategy & Advice',
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = innerTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInnerTab(tab.id)}
                className={`relative z-10 inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  active ? 'text-indigo-800' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="plan120InnerTabPill"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                    className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-white shadow-xs"
                  />
                )}
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-indigo-700' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Inline Sync Confirmation Toast */}
      <AnimatePresence>
        {syncToast && (
          <motion.div
            key="plan120-sync-toast"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="status"
            className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50/50 to-white px-5 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <p className="text-xs font-medium text-emerald-950 sm:text-sm">{syncToast.message}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
              <button
                type="button"
                onClick={() => onJumpToDateInRoutine(syncToast.targetDate)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
              >
                <span>{isHi ? 'Routine में देखें' : 'Open Routine'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSyncToast(null)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Tab Panels */}
      <AnimatePresence mode="wait">
        {/* ==================== TAB 1: 120-DAY ROADMAP ==================== */}
        {innerTab === 'roadmap' && (
          <motion.div
            key="plan120-tab-roadmap"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5"
          >
            {/* Month Switcher + Filters + Search */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                {/* Month Buttons */}
                <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setSelectedMonth('all')}
                    className={`min-h-[36px] shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                      selectedMonth === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isHi ? 'सभी 4 महीने' : 'All 120 Days'}
                  </button>
                  {PLAN_MONTHS.map((m) => {
                    const mc = monthSyncCounts[m.id];
                    const shortName =
                      m.id === 'jan'
                        ? isHi ? 'जनवरी' : 'Jan'
                        : m.id === 'feb'
                          ? isHi ? 'फ़रवरी' : 'Feb'
                          : m.id === 'mar'
                            ? isHi ? 'मार्च' : 'Mar'
                            : isHi ? 'अप्रैल' : 'Apr';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMonth(m.id)}
                        className={`min-h-[36px] shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                          selectedMonth === m.id
                            ? 'bg-white text-indigo-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {shortName}{' '}
                        <span className="font-mono-num text-[10px] text-slate-400">
                          {mc.synced}/{mc.total}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Search Box */}
                <div className="relative w-full lg:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isHi
                        ? 'चैप्टर, टेस्ट या तारीख खोजें...'
                        : 'Search chapter, mock, or date...'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {/* Status Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: isHi ? 'सभी दिन' : 'All' },
                      { id: 'study', label: isHi ? 'पढ़ाई के दिन (103)' : 'Study Days' },
                      { id: 'tests', label: isHi ? 'टेस्ट / मॉक' : 'Tests & Mocks' },
                      { id: 'rest', label: isHi ? 'रविवार रेस्ट (17)' : 'Rest Sundays' },
                      { id: 'completed', label: isHi ? 'पूरे हुए' : 'Completed' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDayFilter(f.id)}
                      className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        dayFilter === f.id
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 font-mono-num">
                  {filteredDays.length} {isHi ? 'दिन दिखाए जा रहे हैं' : 'days shown'}
                </p>
              </div>
            </div>

            {/* Active Month Goal & One-Click Month Sync Card */}
            {activeMonthMeta && (
              <section className="rounded-xl border border-blue-200/80 bg-gradient-to-r from-blue-50/75 via-indigo-50/35 to-white p-5 shadow-xs">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                      {isHi ? activeMonthMeta.titleHi : activeMonthMeta.titleEn}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-blue-800 sm:text-sm">
                      {isHi ? 'लक्ष्य:' : 'Goal:'}{' '}
                      {isHi ? activeMonthMeta.goalHi : activeMonthMeta.goalEn}
                    </p>
                    {(activeMonthMeta.focusEn || activeMonthMeta.noteEn) && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {isHi
                          ? activeMonthMeta.focusHi || activeMonthMeta.noteHi
                          : activeMonthMeta.focusEn || activeMonthMeta.noteEn}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSyncMonth(activeMonthMeta.id)}
                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>
                      {isHi ? 'यह महीना Routine में जोड़ें' : 'Sync Month to Routine'}
                    </span>
                  </button>
                </div>

                {/* Month Milestones */}
                <div className="mt-4 border-t border-blue-100 pt-3">
                  <p className="text-xs font-semibold text-slate-700">
                    {isHi ? activeMonthMeta.milestoneTitleHi : activeMonthMeta.milestoneTitleEn}
                  </p>
                  <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {(isHi ? activeMonthMeta.milestonesHi : activeMonthMeta.milestonesEn).map(
                      (ms, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{ms}</span>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              </section>
            )}

            {/* Day Cards List */}
            {filteredDays.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {isHi
                    ? 'इस फ़िल्टर या खोज के अनुसार कोई दिन नहीं मिला।'
                    : 'No days match your current search or filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredDays.map((day) => {
                  if (day.isRest) {
                    return (
                      <div
                        key={day.day}
                        className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-50/75 via-orange-50/35 to-white px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-xs font-bold text-amber-800">
                            D{day.day}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                              <Sun className="h-4 w-4 shrink-0 text-amber-600" />
                              <span>{day.displayDate} · {isHi ? 'रविवार — पूर्ण विश्राम (REST)' : 'Sunday — Complete Rest Day'}</span>
                            </p>
                            <p className="text-xs text-amber-800/80">
                              {isHi
                                ? 'नींद पूरी करें, दिमाग को रीसेट करें और अगले सप्ताह के लिए तैयार हों।'
                                : 'Protect your sleep, recover mentally, and reset for the week ahead.'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const st = dayStatsMap.get(day.day)!;
                  const subjectsList: Array<{
                    key: PlanSectionKey;
                    label: string;
                    topic: string;
                    time: string;
                    colorClass: string;
                    textClass: string;
                  }> = [
                    {
                      key: 'maths',
                      label: isHi ? 'गणित' : 'Maths',
                      topic: day.maths || '',
                      time: '5:00 AM',
                      colorClass: 'border-blue-200 bg-blue-50/55',
                      textClass: 'text-blue-800',
                    },
                    {
                      key: 'english',
                      label: isHi ? 'अंग्रेज़ी' : 'English',
                      topic: day.english || '',
                      time: '7:30 AM',
                      colorClass: 'border-violet-200 bg-violet-50/55',
                      textClass: 'text-violet-800',
                    },
                    {
                      key: 'gk',
                      label: 'GK/GS',
                      topic: day.gk || '',
                      time: '9:00 AM',
                      colorClass: 'border-rose-200 bg-rose-50/55',
                      textClass: 'text-rose-800',
                    },
                    {
                      key: 'reasoning',
                      label: isHi ? 'रीज़निंग' : 'Reasoning',
                      topic: day.reasoning || '',
                      time: '10:30 AM',
                      colorClass: 'border-teal-200 bg-teal-50/55',
                      textClass: 'text-teal-800',
                    },
                  ];

                  return (
                    <article
                      key={day.day}
                      className={`rounded-xl border bg-white p-4 shadow-2xs transition-colors ${
                        st.allCompleted
                          ? 'border-emerald-200/90 bg-emerald-50/20'
                          : day.isMockOrTestDay
                            ? 'border-indigo-200'
                            : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        {/* Left: Day Meta */}
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleWholeDayDone(day)}
                            title={isHi ? 'पूरा दिन पूरा मार्क करें' : 'Mark entire day complete'}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono-num text-xs font-bold transition-colors ${
                              st.allCompleted
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500 hover:text-emerald-700'
                            }`}
                          >
                            {st.allCompleted ? <Check className="h-4 w-4" /> : `D${day.day}`}
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <h4 className="text-sm font-bold text-slate-900">
                                Day {day.day} · {day.displayDate}
                              </h4>
                              {day.isMockOrTestDay && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                                  <Trophy className="h-3 w-3" />
                                  {isHi ? 'टेस्ट / मॉक' : 'Test / Mock'}
                                </span>
                              )}
                              {day.isCompletedMathsChapter && (
                                <span className="text-xs font-medium text-emerald-700">
                                  · {isHi ? 'रिवीज़न + PYQs' : 'Rev + PYQs'}
                                </span>
                              )}
                              {day.isComputerSlot && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                  · <Laptop className="h-3 w-3" />
                                  {isHi ? 'कंप्यूटर/टाइपिंग' : 'Computer/Typing'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {st.isSynced
                                ? isHi
                                  ? `Routine में सिंक (${st.syncedCount}/${st.totalExpected})`
                                  : `Synced to Routine (${st.syncedCount}/${st.totalExpected})`
                                : isHi
                                  ? '5:00 AM – 12:00 PM · 6 घंटे अधिकतम'
                                  : '5:00 AM – 12:00 PM · 6h max'}
                            </p>
                          </div>
                        </div>

                        {/* Right: Smart Single-Day Routine Actions */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0 pl-12 sm:pl-0">
                          <button
                            type="button"
                            onClick={() => handleSyncSingleDay(day, true)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/75 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>{isHi ? 'आज जोड़ें' : 'Add to Today'}</span>
                          </button>

                          {st.isSynced ? (
                            <button
                              type="button"
                              onClick={() => onJumpToDateInRoutine(day.dateKey)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <CalendarCheck className="h-3.5 w-3.5" />
                              <span>{day.displayDate}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSyncSingleDay(day, false)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <span>{isHi ? `${day.displayDate} सिंक` : `Sync ${day.displayDate}`}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 4 Section-Wise Interactive Subject Checkboxes */}
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {subjectsList.map((sec) => {
                          const checked = st.completedSections[sec.key];
                          return (
                            <button
                              key={sec.key}
                              type="button"
                              onClick={() => handleToggleSectionDone(day.day, sec.key)}
                              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                                checked
                                  ? 'border-emerald-200 bg-emerald-50/60'
                                  : `${sec.colorClass} hover:opacity-90`
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  checked
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {checked && <Check className="h-3 w-3" />}
                              </span>
                              <div className="min-w-0">
                                <p className="text-[10px] font-semibold text-slate-500">
                                  <span className={checked ? 'text-emerald-700' : sec.textClass}>
                                    {sec.label}
                                  </span>{' '}
                                  · <span className="font-mono-num">{sec.time}</span>
                                </p>
                                <p
                                  className={`mt-0.5 text-xs font-medium leading-snug ${
                                    checked
                                      ? 'text-slate-500 line-through'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {sec.topic}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* ==================== TAB 2: TIMETABLE & TARGETS ==================== */}
        {innerTab === 'timetable' && (
          <motion.div
            key="plan120-tab-timetable"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            {/* Fixed Daily Timetable */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-blue-50/75 via-indigo-50/30 to-white px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
                    <Clock className="h-4 w-4 text-blue-700" />
                    <span>{isHi ? 'फिक्स दैनिक टाइमटेबल' : 'Fixed Daily Timetable'}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {isHi ? 'कुल पढ़ाई: अधिकतम 6 घंटे (ब्रेक सहित अनुशासित रूटीन)' : 'Total study: 6 hours maximum with planned rest breaks'}
                  </p>
                </div>
                {globalStats.nextUnfinishedDay && (
                  <button
                    type="button"
                    onClick={() => handleSyncSingleDay(globalStats.nextUnfinishedDay!, true)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    {isHi ? 'आज के Routine में जोड़ें' : 'Push to Today'}
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {FIXED_DAILY_TIMETABLE.map((slot) => (
                  <div
                    key={slot.id}
                    className={`flex items-center justify-between gap-4 px-5 py-3.5 ${
                      slot.isBreak ? 'bg-slate-50/75' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="font-mono-num w-32 shrink-0 text-xs font-semibold text-slate-700 sm:w-36">
                        {slot.timeRange}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          {slot.isBreak && <Coffee className="h-3.5 w-3.5 text-amber-600" />}
                          <span>{isHi ? slot.subjectLabelHi : slot.subjectLabel}</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {isHi ? slot.workHi : slot.work}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num shrink-0 text-xs font-medium text-slate-500">
                      {slot.isOptionalPersonal ? (isHi ? 'व्यक्तिगत' : 'Personal') : `${slot.durationMinutes} min`}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Right Column: Question Targets + Already Completed Chapters */}
            <div className="space-y-6 lg:col-span-5">
              {/* Daily Question Targets */}
              <section className="overflow-hidden rounded-xl border border-indigo-200/80 bg-white shadow-xs">
                <div className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50/75 to-white px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <ListChecks className="h-4 w-4 text-indigo-700" />
                    <span>
                      {isHi ? 'दैनिक प्रश्न लक्ष्य (शुरुआती)' : 'Daily Question Targets (Initial)'}
                    </span>
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 p-2">
                  {DAILY_QUESTION_TARGETS.map((item) => (
                    <div key={item.subject} className="flex items-center justify-between px-3 py-3">
                      <span className="text-sm font-medium text-slate-800">
                        {isHi ? item.subjectHi : item.subject}
                      </span>
                      <span className="font-mono-num text-sm font-bold text-indigo-700">
                        {isHi ? item.targetHi : item.target}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                  {isHi
                    ? 'जैसे-जैसे आपकी सटीकता (Accuracy) बढ़े, दैनिक प्रश्नों की संख्या धीरे-धीरे बढ़ाएं।'
                    : 'Increase the targets gradually as your accuracy improves.'}
                </p>
              </section>

              {/* Already Completed Maths Chapters */}
              <section className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 to-white px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <BookOpenCheck className="h-4 w-4 text-emerald-700" />
                    <span>
                      {isHi ? 'पहले से पूरे गणित के अध्याय' : 'Already Completed Maths Chapters'}
                    </span>
                  </h3>
                </div>
                <div className="p-5">
                  <ul className="space-y-2.5">
                    {PLAN_120_SUMMARY.completedMathsChapters.map((ch) => (
                      <li key={ch} className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{ch}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                    {isHi ? PLAN_120_SUMMARY.completedMathsNoteHi : PLAN_120_SUMMARY.completedMathsNoteEn}
                  </p>
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {/* ==================== TAB 3: STRATEGY & ADVICE ==================== */}
        {innerTab === 'strategy' && (
          <motion.div
            key="plan120-tab-strategy"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {/* 5-Step Daily Execution System */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50/75 to-white px-5 py-3.5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
                  <Sparkles className="h-4 w-4 text-blue-700" />
                  <span>
                    {isHi ? 'हर दिन की पढ़ाई कैसे करें (5-स्टेप सिस्टम)' : 'How to Execute Each Day (5-Step System)'}
                  </span>
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
                {DAILY_EXECUTION_STEPS.map((s) => (
                  <div
                    key={s.step}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4"
                  >
                    <span className="font-mono-num text-xs font-bold text-blue-700">
                      0{s.step}.
                    </span>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">
                      {isHi ? s.titleHi : s.titleEn}
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {isHi ? s.descHi : s.descEn}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Weekly Testing Strategy + 120-Day Success Targets */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="overflow-hidden rounded-xl border border-violet-200/80 bg-white shadow-xs lg:col-span-6">
                <div className="border-b border-violet-100 bg-gradient-to-r from-violet-50/75 to-white px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Trophy className="h-4 w-4 text-violet-700" />
                    <span>{isHi ? 'साप्ताहिक टेस्टिंग रणनीति' : 'Weekly Testing Strategy'}</span>
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {WEEKLY_TESTING_STRATEGY.map((row) => (
                    <div key={row.period} className="flex flex-col gap-0.5 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-sm font-semibold text-violet-800">
                        {isHi ? row.periodHi : row.period}
                      </span>
                      <span className="text-xs text-slate-700 sm:text-sm">
                        {isHi ? row.testsHi : row.tests}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-violet-100 bg-violet-50/40 px-5 py-4">
                  <p className="text-xs font-semibold text-slate-800">
                    {isHi ? 'हर मॉक टेस्ट में यह ज़रूर नोट करें:' : 'Record for every mock test:'}
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {MOCK_ANALYSIS_CHECKLIST.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-xs text-slate-700">
                        <Check className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                        <span>{isHi ? item.hi : item.en}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-xs lg:col-span-6">
                <div className="border-b border-emerald-100 bg-gradient-to-r from-emerald-50/75 to-white px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Target className="h-4 w-4 text-emerald-700" />
                    <span>{isHi ? '120-दिन सफलता लक्ष्य' : 'Your 120-Day Success Targets'}</span>
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {SUCCESS_TARGETS_120.map((row) => (
                    <div key={row.area} className="flex items-center justify-between gap-4 px-5 py-2.5">
                      <span className="text-xs font-semibold text-slate-900 sm:text-sm">
                        {isHi ? row.areaHi : row.area}
                      </span>
                      <span className="text-right text-xs text-slate-600 sm:text-sm">
                        {isHi ? row.targetHi : row.target}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
                  {isHi
                    ? 'ये तैयारी के लक्ष्य हैं। 2027 में यदि SSC परीक्षा योजना बदलता है तो आधिकारिक नोटिफिकेशन मान्य होगा।'
                    : 'These are preparation goals. Official 2027 SSC syllabus and instructions take precedence if the scheme changes.'}
                </p>
              </section>
            </div>

            {/* Warm Personal Advice Note to Rishi */}
            <section className="overflow-hidden rounded-xl border border-rose-200/80 bg-gradient-to-r from-rose-50/75 via-amber-50/40 to-white p-5 shadow-xs sm:p-6">
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                  <Heart className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-2.5">
                  <h3 className="text-base font-bold text-slate-900">
                    {isHi ? PERSONAL_ADVICE_RISHI.titleHi : PERSONAL_ADVICE_RISHI.titleEn}
                  </h3>
                  {(isHi ? PERSONAL_ADVICE_RISHI.paragraphsHi : PERSONAL_ADVICE_RISHI.paragraphsEn).map(
                    (para, idx) => (
                      <p key={idx} className="text-sm leading-relaxed text-slate-700">
                        {para}
                      </p>
                    )
                  )}
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
