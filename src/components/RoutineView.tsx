import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CalendarArrowUp,
  CalendarClock,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Flame,
  Pencil,
  Plus,
  Quote,
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import type {
  BreakSessionLog,
  DailyStudyRecord,
  FocusSessionLog,
  Language,
  LiveBreakTimerState,
  RecurringTemplate,
  StreakStats,
  StudyTarget,
  SubjectId,
  TargetFilter,
  TargetPriority,
  TimeSlot,
} from '../types';
import { getSubjectLabel, getTimeSlotLabel, SUBJECTS, UI_TEXT } from '../i18n';
import { formatReadableDate, getLastNDays, getLocalDateKey, isClassSessionLog, offsetDateKey } from '../lib/studyStorage';
import { getDailyQuoteForDate } from '../lib/dailyQuotes';
import { getSubjectColor } from '../lib/subjectColors';
import {
  formatScheduledTime,
  getEffectiveScheduledTime,
} from '../lib/studyReminders';
import {
  buildAppliedSmartTargets,
  generateSmartSchedule,
  getEffectivePriority,
  getPriorityMeta,
  type ScheduleStartMode,
} from '../lib/smartSchedule';
import { formatClockMMSS, formatMinutesCompact } from '../lib/focusBreakStorage';
import { DailyCompletionCelebration } from './DailyCompletionCelebration';
import { BreakTimerPanel } from './BreakTimerPanel';

interface RoutineViewProps {
  lang: Language;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  records: Record<string, DailyStudyRecord>;
  templates: RecurringTemplate[];
  stats: StreakStats;
  onToggleTarget: (dateKey: string, targetId: string) => void;
  onDeleteTarget: (dateKey: string, targetId: string) => void;
  onMoveTargetsToDate: (fromDateKey: string, toDateKey: string, targetIds: string[]) => void;
  onQuickAddTarget: (
    dateKey: string,
    title: string,
    subject: SubjectId,
    priority?: TargetPriority
  ) => void;
  onApplySmartSchedule: (dateKey: string, updatedTargets: StudyTarget[]) => void;
  onCyclePriority: (dateKey: string, targetId: string) => void;
  onOpenNewModal: () => void;
  onOpenEditModal: (target: StudyTarget) => void;
  onStartTimer: (target: StudyTarget) => void;
  onOpenStandalonePomodoro: () => void;
  onAskAiAboutTarget: (target: StudyTarget) => void;
  onOpenCameraDoubt: () => void;
  onOpenYoutubeNotes: () => void;
  onDeleteTemplate: (templateId: string) => void;
  focusSessions: FocusSessionLog[];
  breakSessions: BreakSessionLog[];
  breakTimer: LiveBreakTimerState;
  onOpenFocusTab: () => void;
  onOpenClassesTab: () => void;
  onSelectBreakDuration: (minutes: number) => void;
  onChangeBreakLabel: (label: string) => void;
  onToggleBreakRun: () => void;
  onResetBreak: () => void;
  onFinishAndLogBreakNow: () => void;
  onLogManualBreak: (minutes: number, label: string) => void;
  onDeleteBreakLog: (id: string) => void;
  onDismissBreakCompletedBanner: () => void;
}

const SLOT_ORDER: TimeSlot[] = ['morning', 'afternoon', 'evening', 'night'];

export function RoutineView({
  lang,
  selectedDate,
  onSelectDate,
  records,
  templates,
  stats,
  onToggleTarget,
  onDeleteTarget,
  onMoveTargetsToDate,
  onQuickAddTarget,
  onApplySmartSchedule,
  onCyclePriority,
  onOpenNewModal,
  onOpenEditModal,
  onStartTimer,
  onOpenStandalonePomodoro,
  onAskAiAboutTarget,
  onOpenCameraDoubt,
  onOpenYoutubeNotes,
  onDeleteTemplate,
  focusSessions,
  breakSessions,
  breakTimer,
  onOpenFocusTab,
  onOpenClassesTab,
  onSelectBreakDuration,
  onChangeBreakLabel,
  onToggleBreakRun,
  onResetBreak,
  onFinishAndLogBreakNow,
  onLogManualBreak,
  onDeleteBreakLog,
  onDismissBreakCompletedBanner,
}: RoutineViewProps) {
  const t = UI_TEXT[lang];
  const todayKey = getLocalDateKey();
  const isToday = selectedDate === todayKey;
  const nextDateKey = offsetDateKey(selectedDate, 1);
  const prevDateKey = offsetDateKey(selectedDate, -1);

  const [routineSubTab, setRoutineSubTab] = useState<'targets' | 'break'>('targets');
  const [filter, setFilter] = useState<TargetFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSubject, setQuickSubject] = useState<SubjectId>('math');
  const [quickPriority, setQuickPriority] = useState<TargetPriority>('medium');
  const [movedBanner, setMovedBanner] = useState<{ count: number; targetDate: string } | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [smartPanelOpen, setSmartPanelOpen] = useState(false);
  const [smartStartMode, setSmartStartMode] = useState<ScheduleStartMode>('now');
  const [smartUndoSnapshot, setSmartUndoSnapshot] = useState<{
    dateKey: string;
    previousTargets: StudyTarget[];
  } | null>(null);

  const dayTargets = records[selectedDate]?.targets || [];
  const pendingCount = useMemo(
    () => dayTargets.filter((item) => !item.completed).length,
    [dayTargets]
  );
  const dayCompletedCount = dayTargets.filter((item) => item.completed).length;
  const dayTotalCount = dayTargets.length;
  const dayCompletionPct = dayTotalCount > 0 ? Math.round((dayCompletedCount / dayTotalCount) * 100) : 0;
  const dayCompletedMins = dayTargets
    .filter((item) => item.completed)
    .reduce((sum, item) => sum + item.durationMinutes, 0);
  const dayPlannedMins = dayTargets.reduce((sum, item) => sum + item.durationMinutes, 0);

  const dayFocusLogs = useMemo(
    () => focusSessions.filter((s) => s.date === selectedDate),
    [focusSessions, selectedDate]
  );
  const dayFocusMins = useMemo(
    () => dayFocusLogs.reduce((sum, s) => sum + s.durationMinutes, 0),
    [dayFocusLogs]
  );
  const dayClassMins = useMemo(
    () =>
      dayFocusLogs
        .filter((s) => isClassSessionLog(s))
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [dayFocusLogs]
  );
  const dayTotalStudiedMins = dayCompletedMins + dayClassMins;
  const dayBreakLogs = useMemo(
    () => breakSessions.filter((b) => b.date === selectedDate),
    [breakSessions, selectedDate]
  );
  const dayBreakMins = useMemo(
    () => dayBreakLogs.reduce((sum, b) => sum + b.durationMinutes, 0),
    [dayBreakLogs]
  );

  const last7Days = useMemo(() => getLastNDays(7, todayKey), [todayKey]);
  const dailyQuote = useMemo(() => getDailyQuoteForDate(todayKey, lang), [todayKey, lang]);

  const smartPlan = useMemo(
    () =>
      generateSmartSchedule(dayTargets, {
        isToday,
        startMode: isToday ? smartStartMode : 'morning',
      }),
    [dayTargets, isToday, smartStartMode]
  );

  // Close undo toast if user switches away from the date where smart schedule was applied
  useEffect(() => {
    if (smartUndoSnapshot && smartUndoSnapshot.dateKey !== selectedDate) {
      setSmartUndoSnapshot(null);
    }
  }, [selectedDate, smartUndoSnapshot]);

  const handleApplySuggestedSchedule = () => {
    if (smartPlan.items.length === 0) return;
    setSmartUndoSnapshot({
      dateKey: selectedDate,
      previousTargets: dayTargets.map((item) => ({ ...item })),
    });
    const updated = buildAppliedSmartTargets(dayTargets, smartPlan);
    onApplySmartSchedule(selectedDate, updated);
    setSmartPanelOpen(false);
  };

  const handleUndoSmartSchedule = () => {
    if (!smartUndoSnapshot || smartUndoSnapshot.dateKey !== selectedDate) return;
    onApplySmartSchedule(selectedDate, smartUndoSnapshot.previousTargets);
    setSmartUndoSnapshot(null);
  };

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dayTargets
      .filter((item) => {
        if (filter === 'pending' && item.completed) return false;
        if (filter === 'completed' && !item.completed) return false;
        if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
        if (q && !item.title.toLowerCase().includes(q) && !(item.notes || '').toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (
          !a.completed &&
          !b.completed &&
          typeof a.smartOrder === 'number' &&
          typeof b.smartOrder === 'number' &&
          a.smartOrder !== b.smartOrder
        ) {
          return a.smartOrder - b.smartOrder;
        }
        const slotDiff = SLOT_ORDER.indexOf(a.timeSlot) - SLOT_ORDER.indexOf(b.timeSlot);
        if (slotDiff !== 0) return slotDiff;
        return getEffectiveScheduledTime(a).localeCompare(getEffectiveScheduledTime(b));
      });
  }, [dayTargets, filter, subjectFilter, searchQuery]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickTitle.trim();
    if (!cleaned) return;
    onQuickAddTarget(selectedDate, cleaned, quickSubject, quickPriority);
    setQuickTitle('');
  };

  const nextDaySuggestions = useMemo(() => {
    const nextTargets = records[nextDateKey]?.targets || [];
    const nextTitles = new Set(nextTargets.map((item) => item.title.trim().toLowerCase()));
    return dayTargets.filter(
      (item) => !item.completed && !nextTitles.has(item.title.trim().toLowerCase())
    );
  }, [dayTargets, records, nextDateKey]);

  const prevDayCarrySuggestions = useMemo(() => {
    const prevTargets = records[prevDateKey]?.targets || [];
    const currentTitles = new Set(dayTargets.map((item) => item.title.trim().toLowerCase()));
    return prevTargets.filter(
      (item) => !item.completed && !currentTitles.has(item.title.trim().toLowerCase())
    );
  }, [records, prevDateKey, dayTargets]);

  const handleMoveToNextDay = (ids: string[]) => {
    if (!ids.length) return;
    onMoveTargetsToDate(selectedDate, nextDateKey, ids);
    setMovedBanner({ count: ids.length, targetDate: nextDateKey });
  };

  const handlePullFromPrevDay = (ids: string[]) => {
    if (!ids.length) return;
    onMoveTargetsToDate(prevDateKey, selectedDate, ids);
  };

  // Daily Goal Summary breakdowns for the selected day
  const daySubjectSummary = useMemo(() => {
    const map = new Map<SubjectId, { completed: number; total: number; minsDone: number; minsTotal: number }>();
    for (const item of dayTargets) {
      const prev = map.get(item.subject) || { completed: 0, total: 0, minsDone: 0, minsTotal: 0 };
      prev.total += 1;
      prev.minsTotal += item.durationMinutes;
      if (item.completed) {
        prev.completed += 1;
        prev.minsDone += item.durationMinutes;
      }
      map.set(item.subject, prev);
    }
    return Array.from(map.entries()).map(([subject, data]) => ({ subject, ...data }));
  }, [dayTargets]);

  const daySlotSummary = useMemo(() => {
    return SLOT_ORDER.map((slot) => {
      const items = dayTargets.filter((item) => item.timeSlot === slot);
      const completed = items.filter((item) => item.completed).length;
      return { slot, completed, total: items.length };
    }).filter((entry) => entry.total > 0);
  }, [dayTargets]);

  const handleCopyDailySummary = async () => {
    const dateLabel = formatReadableDate(selectedDate, lang);
    const lines = [
      `LakshyaStudy — ${t.dailySummaryTitle} (${dateLabel})`,
      `${t.summaryCompleted}: ${dayCompletedCount}/${dayTotalCount} (${dayCompletionPct}%)`,
      `${t.summaryStudyTime}: ${dayCompletedMins}/${dayPlannedMins} ${t.summaryMinUnit}`,
      `${t.summaryStreak}: ${stats.currentStreak} ${t.summaryDaysUnit}`,
      '',
      ...dayTargets.map((item) => {
        const statusMark = item.completed ? '[✓]' : '[ ]';
        const timeStr = formatScheduledTime(getEffectiveScheduledTime(item), lang);
        return `${statusMark} ${item.title} (${getSubjectLabel(item.subject, lang, true)} · ${timeStr} · ${item.durationMinutes}m)`;
      }),
      '',
      'made by RISHI ❤️',
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setSummaryCopied(true);
      window.setTimeout(() => setSummaryCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const todayPct =
    stats.todayTotal > 0 ? Math.round((stats.todayCompleted / stats.todayTotal) * 100) : 0;
  const todayRemaining = Math.max(0, stats.todayTotal - stats.todayCompleted);
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - todayPct / 100);
  const isAllTodayDone = stats.todayTotal > 0 && stats.todayCompleted === stats.todayTotal;

  // Trigger subtle celebration only on transition to all daily targets completed
  const [celebrationVisible, setCelebrationVisible] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const prevTodayAllDoneRef = useRef<boolean>(isAllTodayDone);

  useEffect(() => {
    if (isAllTodayDone && !prevTodayAllDoneRef.current) {
      setCelebrationKey((k) => k + 1);
      setCelebrationVisible(true);
    } else if (!isAllTodayDone) {
      setCelebrationVisible(false);
    }
    prevTodayAllDoneRef.current = isAllTodayDone;
  }, [isAllTodayDone]);

  const handleDismissCelebration = useCallback(() => {
    setCelebrationVisible(false);
  }, []);

  return (
    <div className="space-y-6">
      <DailyCompletionCelebration
        visible={celebrationVisible}
        triggerKey={celebrationKey}
        completedCount={stats.todayCompleted}
        lang={lang}
        onDismiss={handleDismissCelebration}
      />

      {/* Top Row: Daily Motivation Quote (Left) + Daily Progress Circular Widget (Top Right) */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        {/* Daily Motivation Quote — Front and center on launch, refreshes every calendar day */}
        <section
          aria-label={t.dailyQuoteLabel}
          className="relative flex items-start gap-4 overflow-hidden rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-orange-50/40 to-white px-5 py-4 shadow-xs lg:col-span-8"
        >
          {/* Soft breathing warm glow in corner */}
          <span
            aria-hidden="true"
            className="ambient-corner-breathe pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-300/30 blur-2xl dark:bg-amber-500/20"
          />
          {/* Gentle diagonal shimmer sweep drifting continuously */}
          <span
            aria-hidden="true"
            className="card-shimmer-sweep bg-gradient-to-r from-transparent via-amber-200/35 to-transparent dark:via-amber-400/12"
          />

          <div className="motivation-icon-float relative z-10 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 text-white">
            <Quote className="h-4 w-4" />
          </div>
          <div className="relative z-10 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-amber-900/75">
              <span className="font-semibold text-amber-800">{t.dailyQuoteLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formatReadableDate(todayKey, lang)}</span>
            </div>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-900 sm:text-[15px]">
              “{dailyQuote.text}”
            </p>
            <p className="mt-1 text-xs font-medium text-amber-800/80">— {dailyQuote.author}</p>
          </div>
        </section>

        {/* Daily Progress Circular Ring Widget — Top Right of Dashboard */}
        <section
          aria-label={t.dailyGoalMeter}
          onClick={() => {
            if (!isToday) onSelectDate(todayKey);
          }}
          className={`relative flex items-center justify-between gap-4 overflow-hidden rounded-xl border bg-gradient-to-br px-5 py-4 shadow-xs lg:col-span-4 ${
            isAllTodayDone
              ? 'border-emerald-200/90 from-emerald-50/85 via-teal-50/40 to-white'
              : 'border-blue-200/80 from-blue-50/80 via-indigo-50/35 to-white'
          } ${!isToday ? 'cursor-pointer transition-colors hover:border-blue-300' : ''}`}
        >
          {/* Soft continuous shimmer sweep & breathing aura */}
          <span
            aria-hidden="true"
            className={`card-shimmer-sweep ${
              isAllTodayDone
                ? 'bg-gradient-to-r from-transparent via-emerald-200/35 to-transparent dark:via-emerald-400/12'
                : 'bg-gradient-to-r from-transparent via-blue-200/35 to-transparent dark:via-blue-400/12'
            }`}
            style={{ animationDelay: '1.8s' }}
          />
          <span
            aria-hidden="true"
            className={`ambient-corner-breathe pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full blur-2xl ${
              isAllTodayDone
                ? 'bg-emerald-300/30 dark:bg-emerald-500/20'
                : 'bg-blue-300/30 dark:bg-blue-500/20'
            }`}
          />

          <div className="relative z-10 min-w-0 flex-1">
            <span
              className={`text-xs font-semibold ${
                isAllTodayDone ? 'text-emerald-800' : 'text-blue-800'
              }`}
            >
              {t.dailyGoalMeter}
            </span>
            <div className="font-mono-num mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-slate-900">{stats.todayCompleted}</span>
              <span className="text-sm text-slate-400">/ {stats.todayTotal}</span>
              <span className="font-sans text-xs text-slate-600">{t.goalsLabel}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {stats.todayTotal === 0
                ? lang === 'hi'
                  ? 'आज का पहला टारगेट जोड़ें'
                  : 'Add today’s first target'
                : isAllTodayDone
                  ? lang === 'hi'
                    ? 'आज के सभी लक्ष्य पूरे!'
                    : 'All tasks completed!'
                  : lang === 'hi'
                    ? `${todayRemaining} टारगेट बाकी`
                    : `${todayRemaining} remaining today`}
            </p>
          </div>

          <div
            role="progressbar"
            aria-label={t.dailyGoalMeter}
            aria-valuenow={todayPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative z-10 flex h-[84px] w-[84px] shrink-0 items-center justify-center"
          >
            {/* Breathing soft glow halo behind the circular progress meter */}
            <span
              aria-hidden="true"
              className={`progress-halo-breathe pointer-events-none absolute inset-2 rounded-full blur-md ${
                isAllTodayDone
                  ? 'bg-emerald-400/25 dark:bg-emerald-400/20'
                  : 'bg-blue-400/25 dark:bg-blue-400/20'
              }`}
            />

            <svg className="h-full w-full -rotate-90 overflow-visible" viewBox="0 0 84 84" aria-hidden="true">
              <defs>
                <linearGradient id="dailyProgressRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={isAllTodayDone ? '#059669' : '#2563EB'} />
                  <stop offset="100%" stopColor={isAllTodayDone ? '#0D9488' : '#4F46E5'} />
                </linearGradient>
              </defs>
              {/* Outer continuously orbiting dashed halo */}
              <circle
                cx="42"
                cy="42"
                r={ringRadius + 5.5}
                fill="none"
                stroke={isAllTodayDone ? 'rgba(16,185,129,0.42)' : 'rgba(59,130,246,0.38)'}
                strokeWidth="1.4"
                strokeDasharray="6 8"
                strokeLinecap="round"
                className="progress-orbit-spin"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke={isAllTodayDone ? '#D1FAE5' : '#DBEAFE'}
                strokeWidth="7"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke="url(#dailyProgressRingGrad)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out"
              />
            </svg>
            {isAllTodayDone ? (
              <motion.div
                key={`done-ring-${celebrationKey}`}
                initial={{ scale: 0.72, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                className="absolute flex flex-col items-center justify-center"
              >
                <Check className="h-5 w-5 stroke-[3] text-emerald-700 dark:text-emerald-400" />
                <span className="font-mono-num text-[11px] font-bold leading-none text-emerald-800 dark:text-emerald-300">
                  100%
                </span>
              </motion.div>
            ) : (
              <span className="font-mono-num absolute text-base font-bold text-blue-900">
                {todayPct}%
              </span>
            )}
          </div>
        </section>
      </div>

      {/* Top KPI Summary Strip — Flat single-elevation grid separated by hairline borders */}
      <section
        aria-label={t.dailyGoalMeter}
        className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        {/* Metric 1: Selected Day Goals Completed */}
        <div className="bg-gradient-to-b from-blue-50/55 to-white p-5 sm:border-b sm:border-slate-200 lg:border-b-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-blue-800">{t.summaryCompleted}</span>
            <span className="font-mono-num text-xs font-semibold text-blue-700">{dayCompletionPct}%</span>
          </div>
          <div className="font-mono-num mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-slate-900">{dayCompletedCount}</span>
            <span className="text-sm text-slate-400">/ {dayTotalCount}</span>
            <span className="ml-1 font-sans text-xs text-slate-500">{t.summaryGoalDone}</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-blue-100">
            <div
              className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-200"
              style={{ width: `${dayCompletionPct}%` }}
            >
              {dayCompletionPct > 0 && (
                <span
                  aria-hidden="true"
                  className="bar-flow-sheen absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                />
              )}
            </div>
          </div>
        </div>

        {/* Metric 2: Daily Streak */}
        <div className="bg-gradient-to-b from-amber-50/55 to-white p-5 sm:border-b sm:border-l sm:border-slate-200 lg:border-b-0 lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-800">{t.summaryStreak}</span>
            <span className="relative flex h-4 w-4 items-center justify-center">
              {stats.currentStreak > 0 && (
                <span
                  aria-hidden="true"
                  className="flame-halo-active pointer-events-none absolute inset-0 rounded-full bg-amber-400/35 blur-[4px]"
                />
              )}
              <Flame
                className={`relative h-4 w-4 ${
                  stats.currentStreak > 0
                    ? 'flame-pulse-active fill-amber-400/25 text-amber-600'
                    : 'text-amber-400'
                }`}
              />
            </span>
          </div>
          <div className="font-mono-num mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-slate-900">{stats.currentStreak}</span>
            <span className="font-sans text-sm text-slate-500">{t.summaryDaysUnit}</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {stats.todayCompleted > 0 ? (
              <span className="font-medium text-emerald-700">{t.summaryStreakActive}</span>
            ) : (
              <span>{t.summaryKeepGoing}</span>
            )}
          </p>
        </div>

        {/* Metric 3: Study Time + Watched Classes + Pomodoro Focus Time */}
        <div className="bg-gradient-to-b from-teal-50/55 to-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-teal-800">{t.summaryStudyTime}</span>
            <Clock className="h-4 w-4 text-teal-600" />
          </div>
          <div className="font-mono-num mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-slate-900">{dayTotalStudiedMins}</span>
            <span className="text-sm text-slate-400">/ {dayPlannedMins}</span>
            <span className="font-sans text-xs text-slate-500">{t.summaryMinUnit}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <button
              type="button"
              onClick={onOpenClassesTab}
              className="font-medium text-rose-700 hover:underline"
            >
              {t.classesClassShortLabel}:{' '}
              <strong className="font-mono-num">{formatMinutesCompact(dayClassMins, lang)}</strong>
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenFocusTab}
              className="font-medium text-blue-700 hover:underline"
            >
              {t.pomodoroFocusShortLabel}:{' '}
              <strong className="font-mono-num">{formatMinutesCompact(dayFocusMins, lang)}</strong>
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setRoutineSubTab('break')}
              className="font-medium text-teal-700 hover:underline"
            >
              {t.routineTabBreak}:{' '}
              <strong className="font-mono-num">{formatMinutesCompact(dayBreakMins, lang)}</strong>
            </button>
          </div>
        </div>

        {/* Metric 4: Last 7 Days Rhythm */}
        <div className="bg-gradient-to-b from-emerald-50/55 to-white p-5 sm:border-l sm:border-slate-200 lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-800">
              {lang === 'hi' ? 'पिछले 7 दिन' : 'Last 7 Days'}
            </span>
            <span className="font-mono-num text-xs font-medium text-emerald-700">
              {last7Days.filter((d) => (records[d]?.targets || []).some((x) => x.completed)).length}/7
            </span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {last7Days.map((dateKey) => {
              const items = records[dateKey]?.targets || [];
              const done = items.filter((x) => x.completed).length;
              const isSelected = dateKey === selectedDate;
              const dayNum = Number(dateKey.split('-')[2]);
              const isAllDone = items.length > 0 && done === items.length;
              const hasAnyDone = done > 0;

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onSelectDate(dateKey)}
                  title={`${dateKey}: ${done}/${items.length}`}
                  className={`font-mono-num flex h-9 flex-col items-center justify-center rounded-md border text-xs transition-colors ${
                    isSelected
                      ? 'border-blue-700 ring-2 ring-blue-600/20'
                      : 'border-slate-200 hover:border-slate-300'
                  } ${
                    isAllDone
                      ? 'bg-emerald-600 font-semibold text-white border-emerald-600'
                      : hasAnyDone
                        ? 'bg-emerald-100 font-medium text-emerald-900 border-emerald-200'
                        : 'bg-slate-50 text-slate-500'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Two-Column Study Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Primary Column: Routine Sub-Tabs (Daily Targets | Break Time) */}
        <div className="space-y-4 xl:col-span-8">
          {/* Routine Sub-Tab Bar: Daily Targets vs Break Time + Auto-Tracked Focus Time */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setRoutineSubTab('targets')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  routineSubTab === 'targets'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{t.routineTabTargets}</span>
                <span className="font-mono-num text-[11px] opacity-75">({dayTotalCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setRoutineSubTab('break')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  routineSubTab === 'break'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-teal-800'
                }`}
              >
                <Coffee className="h-3.5 w-3.5 shrink-0" />
                <span>{t.routineTabBreak}</span>
                <span className="font-mono-num text-[11px] opacity-90">
                  {breakTimer.running
                    ? formatClockMMSS(breakTimer.secondsLeft)
                    : `(${formatMinutesCompact(dayBreakMins, lang)})`}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <Timer className="h-3.5 w-3.5 text-blue-700" />
                <span>{t.pomodoroFocusShortLabel}:</span>
                <strong className="font-mono-num font-semibold text-blue-700">
                  {formatMinutesCompact(dayFocusMins, lang)}
                </strong>
              </span>
              <button
                type="button"
                onClick={onOpenFocusTab}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
              >
                {t.openFocusBreakTabBtn}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {routineSubTab === 'break' ? (
            <BreakTimerPanel
              lang={lang}
              breakTimer={breakTimer}
              breakLogs={dayBreakLogs}
              onSelectDuration={onSelectBreakDuration}
              onChangeLabel={onChangeBreakLabel}
              onToggleRun={onToggleBreakRun}
              onReset={onResetBreak}
              onFinishAndLogNow={onFinishAndLogBreakNow}
              onLogManualBreak={onLogManualBreak}
              onDeleteBreakLog={onDeleteBreakLog}
              onDismissCompletedBanner={onDismissBreakCompletedBanner}
            />
          ) : (
            <>
          {/* Date Selector & Filters */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectDate(offsetDateKey(selectedDate, -1))}
                  aria-label="Previous day"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="px-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {formatReadableDate(selectedDate, lang)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectDate(offsetDateKey(selectedDate, 1))}
                  aria-label="Next day"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                {!isToday && (
                  <button
                    type="button"
                    onClick={() => onSelectDate(todayKey)}
                    className="ml-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    {t.todayLabel}
                  </button>
                )}
              </div>

              {/* Right Header Controls: Smart Schedule Button + Segmented Status Filter */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSmartPanelOpen((prev) => !prev)}
                  aria-expanded={smartPanelOpen}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    smartPanelOpen
                      ? 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.smartScheduleBtn}</span>
                  {pendingCount > 0 && (
                    <span
                      className={`font-mono-num text-[11px] ${
                        smartPanelOpen ? 'text-indigo-200' : 'text-indigo-600'
                      }`}
                    >
                      ({pendingCount})
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(['all', 'pending', 'completed'] as TargetFilter[]).map((key) => {
                    const label =
                      key === 'all' ? t.filterAll : key === 'pending' ? t.filterPending : t.filterCompleted;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFilter(key)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          filter === key
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Smart Schedule Confirmation & Undo Strip */}
            {smartUndoSnapshot && smartUndoSnapshot.dateKey === selectedDate && !smartPanelOpen && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-200/80 bg-indigo-50/70 px-5 py-3 text-xs text-indigo-950"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock className="h-4 w-4 shrink-0 text-indigo-700" />
                  <span className="font-medium">{t.smartScheduleAppliedToast}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleUndoSmartSchedule}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 transition-colors hover:bg-indigo-100 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.smartScheduleUndoBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSmartUndoSnapshot(null)}
                    aria-label={t.smartScheduleDismissBtn}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-indigo-100 hover:text-slate-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Expandable Smart Schedule Balanced Routine Suggestion Panel */}
            {smartPanelOpen && (
              <section
                aria-label={t.smartScheduleTitle}
                className="border-b border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-blue-50/30 to-white px-5 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 shrink-0 text-indigo-700" />
                      <h3 className="text-sm font-semibold text-slate-900">{t.smartScheduleTitle}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{t.smartScheduleSub}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isToday && smartPlan.items.length > 0 && (
                      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => setSmartStartMode('now')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            smartStartMode === 'now'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {t.smartScheduleStartNow}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSmartStartMode('morning')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            smartStartMode === 'morning'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {t.smartScheduleStartMorning}
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setSmartPanelOpen(false)}
                      aria-label={t.smartScheduleDismissBtn}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {smartPlan.items.length === 0 ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                    <p className="text-xs text-slate-600">{t.smartScheduleEmptyHint}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSmartPanelOpen(false);
                        onOpenNewModal();
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t.primaryNewTarget}
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Unboxed Plan Summary Metadata */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-slate-200/80 py-2.5 text-xs text-slate-600">
                      <span className="font-mono-num font-semibold text-slate-900">
                        {smartPlan.items.length} {t.smartScheduleSessionsUnit}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {smartPlan.totalStudyMinutes} {t.summaryMinUnit} {t.smartScheduleStudyLabel}
                      </span>
                      {smartPlan.totalBreakMinutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {smartPlan.totalBreakMinutes} {t.summaryMinUnit} {t.smartScheduleBreakSummary}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num font-medium text-indigo-800">
                        {t.smartScheduleEndsAt}: {formatScheduledTime(smartPlan.finishTime, lang)}
                      </span>
                    </div>

                    {/* Balanced Timeline Preview */}
                    <ol className="mt-3 divide-y divide-slate-200/70">
                      {smartPlan.items.map((item, idx) => {
                        const priorityMeta = getPriorityMeta(item.effectivePriority, lang);
                        const subjectColor = getSubjectColor(item.target.subject);
                        return (
                          <li key={item.target.id} className="py-2.5 first:pt-1 last:pb-1">
                            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                              <div className="flex items-start gap-3 min-w-0">
                                <span className="font-mono-num mt-0.5 text-xs font-semibold text-indigo-700 shrink-0">
                                  {String(idx + 1).padStart(2, '0')}.
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-slate-900">
                                    {item.target.title}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                    <span className={`font-semibold ${subjectColor.text}`}>
                                      {getSubjectLabel(item.target.subject, lang, true)}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className={priorityMeta.textClass}>{priorityMeta.label}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-num">
                                      {item.target.durationMinutes} {t.summaryMinUnit}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{lang === 'hi' ? item.reasonHi : item.reasonEn}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="font-mono-num pl-7 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 sm:pl-3 sm:text-right">
                                {formatScheduledTime(item.suggestedTime, lang)} –{' '}
                                {formatScheduledTime(item.endTime, lang)}
                                <span className="ml-1.5 font-sans font-normal text-slate-500">
                                  ({getTimeSlotLabel(item.suggestedSlot, lang)})
                                </span>
                              </div>
                            </div>

                            {item.breakAfterMinutes > 0 && (
                              <div className="mt-2 flex items-center gap-1.5 pl-7 text-[11px] font-medium text-teal-700">
                                <Coffee className="h-3 w-3 shrink-0" />
                                <span className="font-mono-num">
                                  +{item.breakAfterMinutes} {t.smartScheduleBreakLabel}
                                </span>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>

                    {/* Apply / Dismiss Actions */}
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
                      <button
                        type="button"
                        onClick={() => setSmartPanelOpen(false)}
                        className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {t.smartScheduleDismissBtn}
                      </button>
                      <button
                        type="button"
                        onClick={handleApplySuggestedSchedule}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t.smartScheduleApplyBtn}
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Search & Subject Filter Row */}
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                aria-label={t.subjectLabel}
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="all">{t.allSubjects}</option>
                {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                  <option key={key} value={key}>
                    {getSubjectLabel(key, lang, true)}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Inline Target Input */}
            <form onSubmit={handleQuickAdd} className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/60 px-5 py-3 sm:flex-row">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={
                  lang === 'hi'
                    ? 'तुरंत नया टारगेट लिखें और Enter दबाएं...'
                    : 'Type a quick target and press Enter...'
                }
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={t.subjectLabel}
                  value={quickSubject}
                  onChange={(e) => setQuickSubject(e.target.value as SubjectId)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                    <option key={key} value={key}>
                      {getSubjectLabel(key, lang, true)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t.priorityLabel}
                  value={quickPriority}
                  onChange={(e) => setQuickPriority(e.target.value as TargetPriority)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="high">{t.priorityHigh}</option>
                  <option value="medium">{t.priorityMedium}</option>
                  <option value="low">{t.priorityLow}</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {lang === 'hi' ? 'जोड़ें' : 'Add'}
                </button>
              </div>
            </form>

            {/* Target Rows */}
            {filteredTargets.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <h3 className="text-sm font-semibold text-slate-900">{t.emptyTargetsTitle}</h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">{t.emptyTargetsDesc}</p>
                <button
                  type="button"
                  onClick={onOpenNewModal}
                  className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  {t.addFirstTarget}
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filteredTargets.map((target) => (
                  <li
                    key={target.id}
                    className={`flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-start sm:justify-between ${
                      target.completed ? 'bg-slate-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={target.completed}
                        aria-label={target.title}
                        onClick={() => onToggleTarget(selectedDate, target.id)}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                          target.completed
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                        }`}
                      >
                        <motion.span
                          initial={false}
                          animate={target.completed ? { scale: [0.6, 1.15, 1] } : { scale: 0.85 }}
                          transition={{ duration: 0.22, ease: 'easeOut' }}
                          className="flex items-center justify-center"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        </motion.span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            target.completed ? 'text-slate-400 line-through' : 'text-slate-900'
                          }`}
                        >
                          {target.title}
                        </p>

                        {/* Unboxed clean metadata separated by typographic middle dot */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span className={`font-semibold ${getSubjectColor(target.subject).text}`}>
                            {getSubjectLabel(target.subject, lang, true)}
                          </span>
                          <span aria-hidden="true">·</span>
                          {(() => {
                            const prioMeta = getPriorityMeta(getEffectivePriority(target), lang);
                            return (
                              <button
                                type="button"
                                onClick={() => onCyclePriority(selectedDate, target.id)}
                                title={t.priorityCycleTooltip}
                                className={`${prioMeta.textClass} hover:underline focus-visible:outline-2 focus-visible:outline-blue-600`}
                              >
                                {prioMeta.label}
                              </button>
                            );
                          })()}
                          <span aria-hidden="true">·</span>
                          <span>{getTimeSlotLabel(target.timeSlot, lang)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-slate-700">
                            {formatScheduledTime(getEffectiveScheduledTime(target), lang)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {target.durationMinutes} {t.summaryMinUnit}
                          </span>
                          {target.recurringTemplateId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-teal-700">{t.recurringTag}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className={target.completed ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                            {target.completed ? t.completedStatus : t.pendingStatus}
                          </span>
                        </div>

                        {target.notes && (
                          <p className="mt-1.5 text-xs text-slate-500">{target.notes}</p>
                        )}
                      </div>
                    </div>

                    {/* Row Action Controls */}
                    <div className="flex items-center gap-1.5 pl-9 sm:pl-0 shrink-0">
                      {!target.completed && (
                        <button
                          type="button"
                          onClick={() => onStartTimer(target)}
                          title={t.startTimerBtn}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          <Clock className="h-3.5 w-3.5 text-slate-500" />
                          {t.startTimerBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAskAiAboutTarget(target)}
                        title={t.askAiBtn}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {t.askAiBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenEditModal(target)}
                        aria-label={t.editBtn}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTarget(selectedDate, target.id)}
                        aria-label={t.deleteBtn}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
            </>
          )}

          {/* Daily Goal Summary Card */}
          <section
            aria-label={t.dailySummaryTitle}
            className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-teal-50/35 to-white px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-emerald-950">{t.dailySummaryTitle}</h3>
                <p className="mt-0.5 text-xs text-emerald-900/75">
                  {t.dailySummarySub} · {formatReadableDate(selectedDate, lang)}
                </p>
              </div>
              {dayTotalCount > 0 && (
                <button
                  type="button"
                  onClick={handleCopyDailySummary}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                >
                  {summaryCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {t.copiedSummaryBtn}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-emerald-700" />
                      {t.copySummaryBtn}
                    </>
                  )}
                </button>
              )}
            </div>

            {dayTotalCount === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">{t.summaryNoGoalsYet}</p>
            ) : (
              <div className="space-y-5 p-5">
                {/* Summary Headline Metrics */}
                <div className="grid grid-cols-1 gap-3 border-b border-slate-200 pb-4 sm:grid-cols-3">
                  <div>
                    <span className="text-xs text-slate-500">{t.summaryCompleted}</span>
                    <div className="font-mono-num mt-1 text-base font-semibold text-slate-900">
                      {dayCompletedCount} / {dayTotalCount}{' '}
                      <span className="text-xs font-medium text-emerald-700">({dayCompletionPct}%)</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">{t.summaryStudyTime}</span>
                    <div className="font-mono-num mt-1 text-base font-semibold text-slate-900">
                      {dayCompletedMins} / {dayPlannedMins}{' '}
                      <span className="font-sans text-xs font-normal text-slate-500">{t.summaryMinUnit}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">{t.summaryByTimeSlot}</span>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-700">
                      {daySlotSummary.map((entry, idx) => (
                        <React.Fragment key={entry.slot}>
                          {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                          <span>
                            {getTimeSlotLabel(entry.slot, lang)}{' '}
                            <strong className="font-mono-num">
                              {entry.completed}/{entry.total}
                            </strong>
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Subject Breakdown for Selected Day */}
                <div>
                  <p className="text-xs font-semibold text-slate-700">{t.summaryBySubject}</p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {daySubjectSummary.map((entry) => {
                      const pct = entry.total > 0 ? Math.round((entry.completed / entry.total) * 100) : 0;
                      const color = getSubjectColor(entry.subject);
                      return (
                        <div key={entry.subject} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className={`font-semibold ${color.text}`}>
                              {getSubjectLabel(entry.subject, lang, true)}
                            </span>
                            <span className="font-mono-num text-slate-500">
                              {entry.completed}/{entry.total} · {entry.minsDone}/{entry.minsTotal}m
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${color.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Inline Confirmation Banner after Moving Goals to Next Day */}
          {movedBanner && movedBanner.targetDate === nextDateKey && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-5 py-3.5 text-sm text-emerald-900">
              <span>
                <strong className="font-mono-num">{movedBanner.count}</strong> {t.goalsLabel} ·{' '}
                {t.movedToNextDayToast} ({formatReadableDate(nextDateKey, lang)})
              </span>
              <button
                type="button"
                onClick={() => {
                  setMovedBanner(null);
                  onSelectDate(nextDateKey);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                {t.viewNextDayBtn}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Auto-Suggested Study Goals for Next Day (based on incomplete targets in current view) */}
          {nextDaySuggestions.length > 0 && (
            <section
              aria-label={t.nextDaySuggestTitle}
              className="overflow-hidden rounded-xl border border-indigo-200/80 bg-white shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/85 via-blue-50/40 to-white px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <CalendarArrowUp className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-indigo-950">
                      {t.nextDaySuggestTitle}
                    </h3>
                    <p className="mt-0.5 text-xs text-indigo-900/70">
                      {t.nextDaySuggestSub} ·{' '}
                      <span className="font-medium text-indigo-800">
                        {formatReadableDate(nextDateKey, lang)}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleMoveToNextDay(nextDaySuggestions.map((item) => item.id))}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0"
                >
                  {t.moveAllToNextDayBtn}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <ul className="divide-y divide-slate-200">
                {nextDaySuggestions.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-indigo-50/30 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">{item.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className={`font-semibold ${getSubjectColor(item.subject).text}`}>
                          {getSubjectLabel(item.subject, lang, true)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getTimeSlotLabel(item.timeSlot, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {item.durationMinutes} {t.summaryMinUnit}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMoveToNextDay([item.id])}
                      className="inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-800 transition-colors hover:bg-indigo-100 sm:self-center whitespace-nowrap shrink-0"
                    >
                      {t.moveToNextDayBtn}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Previous Day Incomplete Carryover Suggestions (handy when viewing Tomorrow or starting next morning) */}
          {prevDayCarrySuggestions.length > 0 && (
            <section
              aria-label={t.prevDayCarryTitle}
              className="overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-gradient-to-r from-amber-50/80 to-white px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-amber-950">{t.prevDayCarryTitle}</h3>
                  <p className="mt-0.5 text-xs text-amber-900/70">
                    {t.prevDayCarrySub} ({formatReadableDate(prevDateKey, lang)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handlePullFromPrevDay(prevDayCarrySuggestions.map((item) => item.id))
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0"
                >
                  {t.moveAllHereBtn}
                </button>
              </div>
              <ul className="divide-y divide-slate-200">
                {prevDayCarrySuggestions.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{item.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className={`font-semibold ${getSubjectColor(item.subject).text}`}>
                          {getSubjectLabel(item.subject, lang, true)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {item.durationMinutes} {t.summaryMinUnit}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePullFromPrevDay([item.id])}
                      className="inline-flex min-h-[34px] items-center gap-1 self-start rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 sm:self-center whitespace-nowrap shrink-0"
                    >
                      {t.moveHereBtn}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right Companion Column: Strict Pomodoro + Instant Photo AI Doubt Launcher + YouTube AI Notes + Daily Repeating Routine */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Strict Pomodoro Focus Lock Entry Card */}
          <div className="rounded-xl border border-indigo-900/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">{t.strictFocusTitle}</h3>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-indigo-100/85">{t.strictFocusRuleHint}</p>
            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
              <span className="text-indigo-200">{t.todayFocusTimeLabel}</span>
              <span className="font-mono-num font-semibold text-emerald-300">
                {formatMinutesCompact(dayFocusMins, lang)} ({dayFocusLogs.length})
              </span>
            </div>
            <div className="mt-3.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={onOpenStandalonePomodoro}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" />
                {t.launchStrictPomodoro}
              </button>
              <button
                type="button"
                onClick={onOpenFocusTab}
                className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-indigo-100 transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                <Timer className="h-3.5 w-3.5" />
                {t.openFocusBreakTabBtn}
              </button>
            </div>
          </div>

          {/* Instant Photo Doubt Solver Entry Card */}
          <div className="rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 p-5 text-white shadow-xs">
            <h3 className="text-sm font-semibold text-white">
              {lang === 'hi' ? 'किसी सवाल में फंस गए?' : 'Stuck on a Question?'}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-blue-50/90">
              {lang === 'hi'
                ? 'मैथ का समीकरण हो या इंग्लिश ग्रामर — सीधे कॉपी या किताब की फोटो खींचें और तुरंत स्टेप-बाय-स्टेप उत्तर पाएं।'
                : 'Snap a photo of any Math equation or English grammar question from your notebook and get an instant step-by-step explanation.'}
            </p>
            <button
              type="button"
              onClick={onOpenCameraDoubt}
              className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-indigo-900 transition-colors hover:bg-blue-50 whitespace-nowrap"
            >
              <Camera className="h-4 w-4 text-indigo-700" />
              {t.primarySnapDoubt}
            </button>
          </div>

          {/* Instant YouTube-to-AI-Notes Entry Card */}
          <div className="rounded-xl border border-rose-200/80 bg-gradient-to-br from-rose-50/85 via-amber-50/35 to-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-rose-950">{t.ytNotesCardTitle}</h3>
              <Youtube className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{t.ytNotesCardDesc}</p>
            <button
              type="button"
              onClick={onOpenYoutubeNotes}
              className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
            >
              <Youtube className="h-4 w-4" />
              {t.ytNotesOpenBtn}
            </button>
          </div>

          {/* Repeating Daily Routine Manager */}
          <div className="overflow-hidden rounded-xl border border-teal-200/70 bg-white shadow-xs">
            <div className="border-b border-teal-100 bg-gradient-to-r from-teal-50/80 to-white px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-teal-950">{t.routinePanelTitle}</h3>
                <Repeat className="h-4 w-4 text-teal-600" />
              </div>
              <p className="mt-1 text-xs text-teal-800/75">{t.routinePanelSub}</p>
            </div>

            {templates.length === 0 ? (
              <div className="p-5 text-xs leading-relaxed text-slate-500">{t.noRecurringYet}</div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {templates.map((tpl) => (
                  <li key={tpl.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{tpl.title}</p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <span className={`font-medium ${getSubjectColor(tpl.subject).text}`}>
                          {getSubjectLabel(tpl.subject, lang, true)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getTimeSlotLabel(tpl.timeSlot, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {tpl.durationMinutes} {t.summaryMinUnit}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      aria-label={t.deleteBtn}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
