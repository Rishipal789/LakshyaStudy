import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BreakSessionLog, FocusSessionLog, Language } from '../types';
import { UI_TEXT } from '../i18n';
import { formatReadableDate, getLastNDays, parseDateKey } from '../lib/studyStorage';
import { formatMinutesCompact } from '../lib/focusBreakStorage';

interface WeeklyFocusBreakChartProps {
  lang: Language;
  todayKey: string;
  focusSessions: FocusSessionLog[];
  breakSessions: BreakSessionLog[];
}

interface DailyFocusBreakPoint {
  dateKey: string;
  label: string;
  fullDate: string;
  focusMinutes: number;
  breakMinutes: number;
  focusCount: number;
  breakCount: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: DailyFocusBreakPoint;
  }>;
  lang: Language;
}

function FocusBreakTooltip({ active, payload, lang }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const t = UI_TEXT[lang];
  const totalMins = point.focusMinutes + point.breakMinutes;
  const focusPct = totalMins > 0 ? Math.round((point.focusMinutes / totalMins) * 100) : 0;

  return (
    <div className="min-w-[190px] rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-md">
      <p className="font-semibold text-slate-900">{point.fullDate}</p>
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-blue-600" />
            {t.weeklyFocusLegend}
          </span>
          <span className="font-mono-num font-semibold text-blue-700">
            {formatMinutesCompact(point.focusMinutes, lang)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-teal-500" />
            {t.weeklyBreakLegend}
          </span>
          <span className="font-mono-num font-semibold text-teal-700">
            {formatMinutesCompact(point.breakMinutes, lang)}
          </span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-1.5 text-[11px] text-slate-500">
        <span className="font-mono-num">
          {point.focusCount} {t.pomodoroSessionsUnit} · {point.breakCount} {t.breakSessionsUnit}
        </span>
        {totalMins > 0 && (
          <span className="font-mono-num font-semibold text-slate-700">{focusPct}%</span>
        )}
      </div>
    </div>
  );
}

export function WeeklyFocusBreakChart({
  lang,
  todayKey,
  focusSessions,
  breakSessions,
}: WeeklyFocusBreakChartProps) {
  const t = UI_TEXT[lang];

  const chartData = useMemo<DailyFocusBreakPoint[]>(() => {
    const dates = getLastNDays(7, todayKey);
    const axisFormatter = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
    });

    const focusByDate = new Map<string, { minutes: number; count: number }>();
    for (const session of focusSessions) {
      const prev = focusByDate.get(session.date) || { minutes: 0, count: 0 };
      prev.minutes += session.durationMinutes;
      prev.count += 1;
      focusByDate.set(session.date, prev);
    }

    const breakByDate = new Map<string, { minutes: number; count: number }>();
    for (const session of breakSessions) {
      const prev = breakByDate.get(session.date) || { minutes: 0, count: 0 };
      prev.minutes += session.durationMinutes;
      prev.count += 1;
      breakByDate.set(session.date, prev);
    }

    return dates.map((dateKey) => {
      const focusAgg = focusByDate.get(dateKey) || { minutes: 0, count: 0 };
      const breakAgg = breakByDate.get(dateKey) || { minutes: 0, count: 0 };
      return {
        dateKey,
        label: axisFormatter.format(parseDateKey(dateKey)),
        fullDate: formatReadableDate(dateKey, lang),
        focusMinutes: focusAgg.minutes,
        breakMinutes: breakAgg.minutes,
        focusCount: focusAgg.count,
        breakCount: breakAgg.count,
      };
    });
  }, [focusSessions, breakSessions, todayKey, lang]);

  const weeklyFocusMins = useMemo(
    () => chartData.reduce((sum, day) => sum + day.focusMinutes, 0),
    [chartData]
  );
  const weeklyBreakMins = useMemo(
    () => chartData.reduce((sum, day) => sum + day.breakMinutes, 0),
    [chartData]
  );
  const hasWeeklyData = weeklyFocusMins > 0 || weeklyBreakMins > 0;

  return (
    <section
      aria-label={t.weeklyFocusBreakTitle}
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Header Row with 7-Day Focus & Break Totals + Inline Legend */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t.weeklyFocusBreakTitle}</h3>
          <p className="mt-0.5 text-xs text-slate-600">{t.weeklyFocusBreakSub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] bg-blue-600"
              aria-hidden="true"
            />
            <span className="text-slate-600">{t.weeklyFocusTotalLabel}:</span>
            <span className="font-mono-num font-semibold text-blue-700">
              {formatMinutesCompact(weeklyFocusMins, lang)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] bg-teal-500"
              aria-hidden="true"
            />
            <span className="text-slate-600">{t.weeklyBreakTotalLabel}:</span>
            <span className="font-mono-num font-semibold text-teal-700">
              {formatMinutesCompact(weeklyBreakMins, lang)}
            </span>
          </div>
        </div>
      </div>

      {/* Recharts Grouped Bar Chart */}
      <div className="p-5">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 12, left: -8, bottom: 4 }}
              barGap={6}
              barCategoryGap="24%"
            >
              <defs>
                <linearGradient id="weeklyFocusBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563EB" />
                  <stop offset="100%" stopColor="#1D4ED8" />
                </linearGradient>
                <linearGradient id="weeklyBreakBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14B8A6" />
                  <stop offset="100%" stopColor="#0D9488" />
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
                tickFormatter={(value: number) => `${value}${lang === 'hi' ? ' मि' : 'm'}`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.14)' }}
                content={<FocusBreakTooltip lang={lang} />}
              />
              <Bar
                dataKey="focusMinutes"
                name={t.weeklyFocusLegend}
                fill="url(#weeklyFocusBarGrad)"
                radius={[6, 6, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="breakMinutes"
                name={t.weeklyBreakLegend}
                fill="url(#weeklyBreakBarGrad)"
                radius={[6, 6, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {!hasWeeklyData && (
          <p className="mt-3 text-center text-xs text-slate-500">{t.weeklyFocusBreakEmptyHint}</p>
        )}
      </div>
    </section>
  );
}
