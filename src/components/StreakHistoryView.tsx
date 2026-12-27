import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Clock,
  Crown,
  Flame,
  Lock,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyStudyRecord, Language, StreakStats } from '../types';
import { getSubjectLabel, getTimeSlotLabel, UI_TEXT } from '../i18n';
import {
  formatReadableDate,
  getLastNDays,
  getLocalDateKey,
  getSubjectCompletionBreakdown,
  parseDateKey,
} from '../lib/studyStorage';
import { getSubjectColor } from '../lib/subjectColors';
import {
  type BadgeIconName,
  evaluateAndSyncBadges,
  formatBadgeUnlockedDate,
  getBadgeThemeClasses,
} from '../lib/achievementBadges';

function renderBadgeIcon(name: BadgeIconName, className: string) {
  switch (name) {
    case 'check':
      return <CheckCircle2 className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'clock':
      return <Clock className={className} />;
  }
}

interface StreakHistoryViewProps {
  lang: Language;
  records: Record<string, DailyStudyRecord>;
  stats: StreakStats;
  onJumpToDateInRoutine: (dateKey: string) => void;
}

export function StreakHistoryView({
  lang,
  records,
  stats,
  onJumpToDateInRoutine,
}: StreakHistoryViewProps) {
  const t = UI_TEXT[lang];
  const todayKey = getLocalDateKey();
  const [inspectedDate, setInspectedDate] = useState<string>(todayKey);
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const last35Days = useMemo(() => getLastNDays(35, todayKey), [todayKey]);
  const last7DaysChartData = useMemo(() => {
    const dates = getLastNDays(7, todayKey);
    const formatter = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
    });
    return dates.map((dateKey) => {
      const targets = records[dateKey]?.targets || [];
      const completed = targets.filter((item) => item.completed).length;
      const total = targets.length;
      return {
        dateKey,
        label: formatter.format(parseDateKey(dateKey)),
        completed,
        total,
      };
    });
  }, [records, todayKey, lang]);

  const weeklyCompletedTotal = useMemo(
    () => last7DaysChartData.reduce((sum, day) => sum + day.completed, 0),
    [last7DaysChartData]
  );

  const subjectBreakdown = useMemo(() => getSubjectCompletionBreakdown(records), [records]);

  const evaluatedBadges = useMemo(
    () => evaluateAndSyncBadges(records, stats).badges,
    [records, stats]
  );
  const unlockedBadgesCount = useMemo(
    () => evaluatedBadges.filter((b) => b.unlocked).length,
    [evaluatedBadges]
  );
  const visibleBadges = useMemo(() => {
    if (badgeFilter === 'unlocked') return evaluatedBadges.filter((b) => b.unlocked);
    if (badgeFilter === 'locked') return evaluatedBadges.filter((b) => !b.unlocked);
    return evaluatedBadges;
  }, [evaluatedBadges, badgeFilter]);

  const inspectedTargets = records[inspectedDate]?.targets || [];
  const inspectedDone = inspectedTargets.filter((x) => x.completed).length;

  return (
    <div className="space-y-6">
      {/* Lifetime Streak & Goal Metrics */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="bg-gradient-to-b from-amber-50/70 to-white p-5 sm:border-b sm:border-slate-200 lg:border-b-0">
          <div className="flex items-center justify-between">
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
        </div>

        <div className="bg-gradient-to-b from-indigo-50/70 to-white p-5 sm:border-b sm:border-l sm:border-slate-200 lg:border-b-0 lg:border-l-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-800">{t.summaryBestStreak}</span>
            <Trophy className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="font-mono-num mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-slate-900">{stats.longestStreak}</span>
            <span className="font-sans text-sm text-slate-500">{t.summaryDaysUnit}</span>
          </div>
        </div>

        <div className="bg-gradient-to-b from-emerald-50/70 to-white p-5">
          <span className="text-xs font-semibold text-emerald-800">{t.totalGoalsLifetime}</span>
          <div className="font-mono-num mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-slate-900">{stats.totalCompletedGoals}</span>
            <span className="text-sm text-slate-400">/ {stats.totalPlannedGoals}</span>
          </div>
        </div>

        <div className="bg-gradient-to-b from-violet-50/70 to-white p-5 sm:border-l sm:border-slate-200 lg:border-l-0">
          <span className="text-xs font-semibold text-violet-800">{t.activeStudyDays}</span>
          <div className="font-mono-num mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-slate-900">{stats.activeDaysCount}</span>
            <span className="font-sans text-sm text-slate-500">{t.summaryDaysUnit}</span>
          </div>
        </div>
      </section>

      {/* Weekly Progress Section (Recharts BarChart for last 7 days completed targets) */}
      <section className="overflow-hidden rounded-xl border border-indigo-200/70 bg-white shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/75 via-blue-50/40 to-white px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-indigo-950">{t.weeklyProgressTitle}</h2>
            <p className="mt-1 text-xs text-indigo-900/70">{t.weeklyProgressSub}</p>
          </div>
          <div className="text-right">
            <span className="font-mono-num text-lg font-semibold text-indigo-700">
              {weeklyCompletedTotal}
            </span>
            <span className="ml-1.5 text-xs text-slate-600">{t.weeklyCompletedLabel}</span>
          </div>
        </div>

        <div className="p-5">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={last7DaysChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                onClick={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                  if (idx >= 0 && last7DaysChartData[idx]) {
                    setInspectedDate(last7DaysChartData[idx].dateKey);
                  }
                }}
              >
                <defs>
                  <linearGradient id="weeklyProgressBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4F46E5" />
                    <stop offset="100%" stopColor="#2563EB" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#EEF2FF' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#C7D2FE',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                  formatter={(value: unknown, _name: unknown, item: { payload?: { total?: number } }) => {
                    const completedVal = Number(value) || 0;
                    const totalVal = item?.payload?.total ?? completedVal;
                    return [`${completedVal} / ${totalVal}`, t.weeklyCompletedLabel];
                  }}
                />
                <Bar
                  dataKey="completed"
                  name={t.weeklyCompletedLabel}
                  fill="url(#weeklyProgressBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                  style={{ cursor: 'pointer' }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Milestone Achievement Badges Section */}
      <section
        aria-label={t.badgesTitle}
        className="overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-gradient-to-r from-amber-50/85 via-orange-50/35 to-white px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white">
              <Award className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h2 className="text-sm font-semibold text-amber-950">{t.badgesTitle}</h2>
                <span className="font-mono-num text-xs font-semibold text-amber-700">
                  {unlockedBadgesCount}/{evaluatedBadges.length} {t.badgesUnlockedCount}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-amber-900/75">{t.badgesSub}</p>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'unlocked', 'locked'] as const).map((key) => {
              const label =
                key === 'all'
                  ? t.badgesFilterAll
                  : key === 'unlocked'
                    ? t.badgesFilterUnlocked
                    : t.badgesFilterLocked;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBadgeFilter(key)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    badgeFilter === key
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

        <div className="p-5">
          {visibleBadges.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t.badgesNoneInFilter}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleBadges.map((badge) => {
                const theme = getBadgeThemeClasses(badge.theme);
                const title = lang === 'hi' ? badge.titleHi : badge.titleEn;
                const desc = lang === 'hi' ? badge.descHi : badge.descEn;
                const unit = lang === 'hi' ? badge.unitHi : badge.unitEn;
                const unlockedDate = formatBadgeUnlockedDate(badge.unlockedAt, lang);

                return (
                  <article
                    key={badge.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                      badge.unlocked
                        ? `${theme.cardBorder} bg-gradient-to-br ${theme.cardBg}`
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                            badge.unlocked
                              ? theme.iconBg
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {renderBadgeIcon(badge.icon, 'h-5 w-5')}
                        </div>
                        {badge.unlocked ? (
                          <span className={`text-[11px] font-semibold ${theme.accentText}`}>
                            {t.badgeStatusUnlocked}
                            {unlockedDate ? ` · ${unlockedDate}` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                            <Lock className="h-3 w-3" />
                            {t.badgeStatusLocked}
                          </span>
                        )}
                      </div>

                      <h3
                        className={`mt-3 text-sm font-semibold ${
                          badge.unlocked ? 'text-slate-900' : 'text-slate-700'
                        }`}
                      >
                        {title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-baseline justify-between gap-2 text-[11px]">
                        <span
                          className={`font-mono-num font-semibold ${
                            badge.unlocked ? theme.accentText : 'text-slate-600'
                          }`}
                        >
                          {badge.current}/{badge.target} {unit}
                        </span>
                        <span className="font-mono-num text-slate-500">{badge.progressPct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            badge.unlocked ? theme.barBg : 'bg-slate-400'
                          }`}
                          style={{ width: `${badge.progressPct}%` }}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Main Split: 35-Day Interactive Calendar + Selected Day Record */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Calendar Grid */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{t.streakSectionTitle}</h2>
              <p className="mt-1 text-xs text-slate-500">{t.streakSectionSub}</p>
            </div>
            {/* Explicit text legend (never color-only) */}
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs border border-slate-200 bg-slate-50" />
                0%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs border border-emerald-200 bg-emerald-100" />
                1–99%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs bg-emerald-600" />
                100%
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-7 gap-2">
            {last35Days.map((dateKey) => {
              const items = records[dateKey]?.targets || [];
              const done = items.filter((x) => x.completed).length;
              const total = items.length;
              const ratio = total > 0 ? done / total : 0;
              const isSelected = dateKey === inspectedDate;
              const isToday = dateKey === todayKey;
              const dayNum = Number(dateKey.split('-')[2]);

              let cellStyle = 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-300';
              if (ratio === 1 && total > 0) {
                cellStyle = 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700';
              } else if (done > 0) {
                cellStyle = 'bg-emerald-100 text-emerald-900 border-emerald-200 hover:bg-emerald-200/80';
              }

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setInspectedDate(dateKey)}
                  className={`flex flex-col items-center justify-center rounded-lg border py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${cellStyle} ${
                    isSelected ? 'ring-2 ring-blue-700 ring-offset-1' : ''
                  }`}
                >
                  <span className="font-mono-num text-xs font-semibold">{dayNum}</span>
                  <span
                    className={`font-mono-num mt-0.5 text-[10px] ${
                      ratio === 1 && total > 0 ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {total > 0 ? `${done}/${total}` : isToday ? '·' : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Inspector */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {formatReadableDate(inspectedDate, lang)}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {t.selectedDayTargets} ·{' '}
                <span className="font-mono-num font-medium text-slate-700">
                  {inspectedDone}/{inspectedTargets.length}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToDateInRoutine(inspectedDate)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'खोलें' : 'Open'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 p-5">
            {inspectedTargets.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">{t.noActivityThatDay}</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {inspectedTargets.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    {item.completed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium ${
                          item.completed ? 'text-slate-800' : 'text-slate-500'
                        }`}
                      >
                        {item.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{getSubjectLabel(item.subject, lang, true)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getTimeSlotLabel(item.timeSlot, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {item.durationMinutes} {t.summaryMinUnit}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Subject-wise Completion Breakdown */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900">{t.subjectBreakdownTitle}</h3>
        {subjectBreakdown.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">{t.noActivityThatDay}</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjectBreakdown.map((item) => {
              const pct = item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0;
              const color = getSubjectColor(item.subject);
              return (
                <div key={item.subject} className="border-t border-slate-200 pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-sm font-semibold ${color.text}`}>
                      {getSubjectLabel(item.subject, lang)}
                    </span>
                    <span className="font-mono-num text-xs text-slate-500">
                      {item.completed}/{item.total} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${color.bar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
