import React, { useMemo, useState } from 'react';
import {
  Clock,
  Coffee,
  Play,
  ShieldCheck,
  Timer,
  Trash2,
} from 'lucide-react';
import type {
  BreakSessionLog,
  FocusSessionLog,
  Language,
  LiveBreakTimerState,
  SubjectId,
} from '../types';
import { getSubjectLabel, SUBJECTS, UI_TEXT } from '../i18n';
import { formatReadableDate, getLocalDateKey } from '../lib/studyStorage';
import {
  formatMinutesCompact,
  formatSessionTimestamp,
} from '../lib/focusBreakStorage';
import { getSubjectColor } from '../lib/subjectColors';
import { BreakTimerPanel } from './BreakTimerPanel';
import { WeeklyFocusBreakChart } from './WeeklyFocusBreakChart';

interface FocusBreakViewProps {
  lang: Language;
  selectedDate: string;
  focusSessions: FocusSessionLog[];
  breakSessions: BreakSessionLog[];
  breakTimer: LiveBreakTimerState;
  onLaunchCustomPomodoro: (config: {
    minutes: number;
    title: string;
    subject?: SubjectId;
  }) => void;
  onDeleteFocusLog: (id: string) => void;
  onSelectBreakDuration: (minutes: number) => void;
  onChangeBreakLabel: (label: string) => void;
  onToggleBreakRun: () => void;
  onResetBreak: () => void;
  onFinishAndLogBreakNow: () => void;
  onLogManualBreak: (minutes: number, label: string) => void;
  onDeleteBreakLog: (id: string) => void;
  onDismissBreakCompletedBanner: () => void;
}

type LogScope = 'today' | 'all';

const FOCUS_QUICK_PRESETS = [15, 25, 45, 50, 60, 90];

export function FocusBreakView({
  lang,
  focusSessions,
  breakSessions,
  breakTimer,
  onLaunchCustomPomodoro,
  onDeleteFocusLog,
  onSelectBreakDuration,
  onChangeBreakLabel,
  onToggleBreakRun,
  onResetBreak,
  onFinishAndLogBreakNow,
  onLogManualBreak,
  onDeleteBreakLog,
  onDismissBreakCompletedBanner,
}: FocusBreakViewProps) {
  const t = UI_TEXT[lang];
  const todayKey = getLocalDateKey();

  const [scope, setScope] = useState<LogScope>('today');
  const [pomodoroMinutes, setPomodoroMinutes] = useState<number>(25);
  const [customMinDraft, setCustomMinDraft] = useState<string>('25');
  const [sessionTitle, setSessionTitle] = useState<string>('');
  const [sessionSubject, setSessionSubject] = useState<SubjectId>('math');

  const todayFocusLogs = useMemo(
    () => focusSessions.filter((s) => s.date === todayKey),
    [focusSessions, todayKey]
  );
  const todayBreakLogs = useMemo(
    () => breakSessions.filter((b) => b.date === todayKey),
    [breakSessions, todayKey]
  );

  const visibleFocusLogs = scope === 'today' ? todayFocusLogs : focusSessions;
  const visibleBreakLogs = scope === 'today' ? todayBreakLogs : breakSessions;

  const todayFocusMins = useMemo(
    () => todayFocusLogs.reduce((sum, s) => sum + s.durationMinutes, 0),
    [todayFocusLogs]
  );
  const todayBreakMins = useMemo(
    () => todayBreakLogs.reduce((sum, b) => sum + b.durationMinutes, 0),
    [todayBreakLogs]
  );
  const allTimeFocusMins = useMemo(
    () => focusSessions.reduce((sum, s) => sum + s.durationMinutes, 0),
    [focusSessions]
  );

  const visibleFocusMins = useMemo(
    () => visibleFocusLogs.reduce((sum, s) => sum + s.durationMinutes, 0),
    [visibleFocusLogs]
  );
  const visibleBreakMins = useMemo(
    () => visibleBreakLogs.reduce((sum, b) => sum + b.durationMinutes, 0),
    [visibleBreakLogs]
  );

  const totalCombinedToday = todayFocusMins + todayBreakMins;
  const focusSharePct =
    totalCombinedToday > 0 ? Math.round((todayFocusMins / totalCombinedToday) * 100) : 0;

  const handleStartCustomPomodoro = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customMinDraft);
    const resolvedMins =
      Number.isFinite(parsed) && parsed >= 1
        ? Math.max(1, Math.min(180, Math.round(parsed)))
        : pomodoroMinutes;
    setPomodoroMinutes(resolvedMins);
    setCustomMinDraft(String(resolvedMins));
    onLaunchCustomPomodoro({
      minutes: resolvedMins,
      title: sessionTitle.trim() || t.standaloneSessionName,
      subject: sessionSubject,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Bar with Today / All-Time Scope Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 sm:text-lg">{t.navFocus}</h2>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">{t.focusBreakPageSub}</p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0">
          <button
            type="button"
            onClick={() => setScope('today')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              scope === 'today'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.scopeTodayBtn}
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              scope === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.scopeAllTimeBtn}
          </button>
        </div>
      </div>

      {/* Top 4-Column Flat KPI Strip */}
      <section
        aria-label={t.navFocus}
        className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        {/* KPI 1: Today's Focus Time */}
        <div className="bg-gradient-to-b from-blue-50/60 to-white p-5 sm:border-b sm:border-slate-200 lg:border-b-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-blue-800">{t.todayFocusTimeLabel}</span>
            <Timer className="h-4 w-4 text-blue-700" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-semibold text-slate-900">
            {formatMinutesCompact(todayFocusMins, lang)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            <span className="font-mono-num font-semibold text-blue-700">
              {todayFocusLogs.length}
            </span>{' '}
            {t.pomodoroSessionsUnit} ·{' '}
            <span className="font-mono-num">
              {todayFocusMins} {t.summaryMinUnit}
            </span>
          </p>
        </div>

        {/* KPI 2: Today's Break Time */}
        <div className="bg-gradient-to-b from-teal-50/60 to-white p-5 sm:border-b sm:border-l sm:border-slate-200 lg:border-b-0 lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-teal-800">{t.todayBreakTimeLabel}</span>
            <Coffee className="h-4 w-4 text-teal-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-semibold text-slate-900">
            {formatMinutesCompact(todayBreakMins, lang)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            <span className="font-mono-num font-semibold text-teal-700">
              {todayBreakLogs.length}
            </span>{' '}
            {t.breakSessionsUnit} ·{' '}
            <span className="font-mono-num">
              {todayBreakMins} {t.summaryMinUnit}
            </span>
          </p>
        </div>

        {/* KPI 3: Focus vs Break Share */}
        <div className="bg-gradient-to-b from-indigo-50/55 to-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-indigo-800">{t.focusBreakRatioLabel}</span>
            <span className="font-mono-num text-xs font-semibold text-indigo-700">
              {focusSharePct}%
            </span>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-teal-100">
            <div
              className="h-full rounded-full bg-blue-700 transition-transform duration-300 origin-left"
              style={{ transform: `scaleX(${focusSharePct / 100})` }}
            />
          </div>
          <p className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-blue-700">
              {t.pomodoroFocusShortLabel}: {todayFocusMins}m
            </span>
            <span className="font-medium text-teal-700">
              {t.routineTabBreak}: {todayBreakMins}m
            </span>
          </p>
        </div>

        {/* KPI 4: All-Time Completed Focus Time */}
        <div className="bg-gradient-to-b from-amber-50/55 to-white p-5 sm:border-l sm:border-slate-200 lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-800">{t.allTimeFocusLabel}</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-semibold text-slate-900">
            {formatMinutesCompact(allTimeFocusMins, lang)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            <span className="font-mono-num font-semibold text-amber-800">
              {focusSessions.length}
            </span>{' '}
            {t.pomodoroSessionsUnit}
          </p>
        </div>
      </section>

      {/* Weekly Focus vs. Break Time Bar Chart (Last 7 Days) */}
      <WeeklyFocusBreakChart
        lang={lang}
        todayKey={todayKey}
        focusSessions={focusSessions}
        breakSessions={breakSessions}
      />

      {/* Dedicated Two-Column Split: Left = Focus Time (Pomodoro), Right = Break Time */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* LEFT COLUMN — FOCUS TIME (POMODORO) */}
        <section aria-label={t.focusTimeColumnTitle} className="space-y-4">
          {/* Custom Pomodoro Launcher */}
          <form
            onSubmit={handleStartCustomPomodoro}
            className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/75 via-indigo-50/35 to-white p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white">
                  <Timer className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t.startCustomPomodoroTitle}
                  </h3>
                  <p className="font-mono-num text-xs text-blue-800">
                    {formatMinutesCompact(visibleFocusMins, lang)} · {visibleFocusLogs.length}{' '}
                    {t.pomodoroSessionsUnit}
                  </p>
                </div>
              </div>
              <ShieldCheck className="h-4 w-4 shrink-0 text-blue-700" />
            </div>

            {/* Duration Presets + Custom Minutes */}
            <div className="flex flex-wrap items-center gap-1.5">
              {FOCUS_QUICK_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setPomodoroMinutes(mins);
                    setCustomMinDraft(String(mins));
                  }}
                  className={`font-mono-num min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    pomodoroMinutes === mins
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {mins} {t.summaryMinUnit}
                </button>
              ))}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={180}
                  aria-label={t.customMinutesLabel}
                  value={customMinDraft}
                  onChange={(e) => {
                    setCustomMinDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= 180) {
                      setPomodoroMinutes(Math.round(n));
                    }
                  }}
                  className="font-mono-num w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-semibold text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                <span className="text-xs text-slate-500">{t.summaryMinUnit}</span>
              </div>
            </div>

            {/* Session Title & Subject */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder={t.pomodoroSessionNamePlaceholder}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
              <select
                aria-label={t.subjectLabel}
                value={sessionSubject}
                onChange={(e) => setSessionSubject(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
              >
                {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                  <option key={key} value={key}>
                    {getSubjectLabel(key, lang, true)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 sm:text-sm whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              {t.startPomodoroNowBtn} ({pomodoroMinutes} {t.summaryMinUnit})
            </button>
          </form>

          {/* Auto-Counted Completed Pomodoro Focus Log Column */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <h4 className="text-xs font-semibold text-slate-800">{t.focusTimeColumnTitle}</h4>
              <span className="font-mono-num text-xs font-semibold text-blue-700">
                {formatMinutesCompact(visibleFocusMins, lang)} ({visibleFocusLogs.length})
              </span>
            </div>

            {visibleFocusLogs.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-medium text-slate-800">{t.focusLogEmptyTitle}</p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  {t.focusLogEmptyDesc}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {visibleFocusLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{log.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        {log.subject && (
                          <>
                            <span
                              className={`font-medium ${getSubjectColor(log.subject).text}`}
                            >
                              {getSubjectLabel(log.subject, lang, true)}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono-num">
                          {formatSessionTimestamp(log.completedAt, lang)}
                        </span>
                        {scope === 'all' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatReadableDate(log.date, lang)}</span>
                          </>
                        )}
                        {log.strictMode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-emerald-700">
                              {t.strictTagShort}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-sm font-semibold text-blue-700">
                        +{log.durationMinutes} {t.summaryMinUnit}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteFocusLog(log.id)}
                        aria-label={t.deleteBtn}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN — BREAK TIME */}
        <section aria-label={t.breakTimeColumnTitle}>
          <BreakTimerPanel
            lang={lang}
            breakTimer={breakTimer}
            breakLogs={visibleBreakLogs}
            showDateOnLogs={scope === 'all'}
            onSelectDuration={onSelectBreakDuration}
            onChangeLabel={onChangeBreakLabel}
            onToggleRun={onToggleBreakRun}
            onReset={onResetBreak}
            onFinishAndLogNow={onFinishAndLogBreakNow}
            onLogManualBreak={onLogManualBreak}
            onDeleteBreakLog={onDeleteBreakLog}
            onDismissCompletedBanner={onDismissBreakCompletedBanner}
          />
        </section>
      </div>
    </div>
  );
}
