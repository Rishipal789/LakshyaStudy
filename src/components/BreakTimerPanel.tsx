import React, { useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { BreakSessionLog, Language, LiveBreakTimerState } from '../types';
import { UI_TEXT } from '../i18n';
import {
  formatClockMMSS,
  formatMinutesCompact,
  formatSessionTimestamp,
} from '../lib/focusBreakStorage';
import { formatReadableDate } from '../lib/studyStorage';

interface BreakTimerPanelProps {
  lang: Language;
  breakTimer: LiveBreakTimerState;
  breakLogs: BreakSessionLog[];
  showDateOnLogs?: boolean;
  onSelectDuration: (minutes: number) => void;
  onChangeLabel: (label: string) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onFinishAndLogNow: () => void;
  onLogManualBreak: (minutes: number, label: string) => void;
  onDeleteBreakLog: (id: string) => void;
  onDismissCompletedBanner: () => void;
}

const BREAK_PRESETS = [5, 10, 15, 20, 30];

export function BreakTimerPanel({
  lang,
  breakTimer,
  breakLogs,
  showDateOnLogs = false,
  onSelectDuration,
  onChangeLabel,
  onToggleRun,
  onReset,
  onFinishAndLogNow,
  onLogManualBreak,
  onDeleteBreakLog,
  onDismissCompletedBanner,
}: BreakTimerPanelProps) {
  const t = UI_TEXT[lang];
  const [customMinInput, setCustomMinInput] = useState<string>(
    String(breakTimer.plannedMinutes)
  );

  const totalBreakMins = breakLogs.reduce((sum, item) => sum + item.durationMinutes, 0);
  const totalSeconds = Math.max(60, breakTimer.plannedMinutes * 60);
  const elapsedSeconds = Math.max(0, totalSeconds - breakTimer.secondsLeft);
  const progressPct = Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100));
  const hasElapsed = elapsedSeconds > 0;

  const quickActivities = [
    t.breakPresetTea,
    t.breakPresetWalk,
    t.breakPresetEyes,
    t.breakPresetMeal,
  ];

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (breakTimer.running) return;
    const parsed = Number(customMinInput);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.max(1, Math.min(120, Math.round(parsed)));
    setCustomMinInput(String(clamped));
    onSelectDuration(clamped);
  };

  const handleManualLog = () => {
    const parsed = Number(customMinInput);
    const mins =
      Number.isFinite(parsed) && parsed >= 1
        ? Math.max(1, Math.min(120, Math.round(parsed)))
        : breakTimer.plannedMinutes;
    onLogManualBreak(mins, breakTimer.label.trim() || t.breakPresetTea);
  };

  return (
    <div className="space-y-4">
      {/* Break Completion Confirmation */}
      {breakTimer.completedJustNow && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
            <span>{t.breakDoneBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissCompletedBanner}
            className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap"
          >
            {t.breakReminderDismissBtn}
          </button>
        </div>
      )}

      {/* Live Break Timer Console */}
      <div className="rounded-xl border border-teal-200/80 bg-gradient-to-br from-teal-50/75 via-cyan-50/30 to-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
              <Coffee className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t.breakTimerTitle}</h3>
              <p className="font-mono-num text-xs text-teal-800">
                {formatMinutesCompact(totalBreakMins, lang)} · {breakLogs.length}{' '}
                {t.breakSessionsUnit}
              </p>
            </div>
          </div>

          <div className="font-mono-num text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {formatClockMMSS(breakTimer.secondsLeft)}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-teal-100">
          <div
            className="h-full rounded-full bg-teal-600 transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>

        {/* Duration Presets + Custom Minutes (disabled while running) */}
        {!breakTimer.running && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {BREAK_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setCustomMinInput(String(mins));
                    onSelectDuration(mins);
                  }}
                  className={`font-mono-num min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    breakTimer.plannedMinutes === mins
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {mins} {t.summaryMinUnit}
                </button>
              ))}

              <form onSubmit={handleApplyCustom} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={120}
                  aria-label={t.customMinutesLabel}
                  value={customMinInput}
                  onChange={(e) => setCustomMinInput(e.target.value)}
                  className="font-mono-num w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-semibold text-slate-900 focus:border-teal-700 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {t.customMinutesApplyBtn}
                </button>
              </form>
            </div>

            {/* Quick Break Activity Label */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {quickActivities.map((activity) => (
                  <button
                    key={activity}
                    type="button"
                    onClick={() => onChangeLabel(activity)}
                    className={`min-h-[30px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      breakTimer.label === activity
                        ? 'border-teal-600 bg-teal-100/80 text-teal-950'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {activity}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={breakTimer.label}
                onChange={(e) => onChangeLabel(e.target.value)}
                placeholder={t.breakLabelPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Controls Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            {breakTimer.running ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                {t.breakPauseBtn}
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                {hasElapsed ? t.breakResumeBtn : t.breakStartBtn}
              </>
            )}
          </button>

          {hasElapsed && (
            <button
              type="button"
              onClick={onFinishAndLogNow}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.breakFinishLogBtn}
            </button>
          )}

          {hasElapsed && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.timerReset}
            </button>
          )}

          {!breakTimer.running && !hasElapsed && (
            <button
              type="button"
              onClick={handleManualLog}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-3.5 py-2 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.breakManualLogBtn} ({breakTimer.plannedMinutes} {t.summaryMinUnit})
            </button>
          )}
        </div>
      </div>

      {/* Logged Break Time List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <h4 className="text-xs font-semibold text-slate-800">{t.breakTimeColumnTitle}</h4>
          <span className="font-mono-num text-xs font-semibold text-teal-700">
            {formatMinutesCompact(totalBreakMins, lang)} ({breakLogs.length})
          </span>
        </div>

        {breakLogs.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-sm font-medium text-slate-800">{t.breakLogEmptyTitle}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              {t.breakLogEmptyDesc}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {breakLogs.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{log.label}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-mono-num">
                      {formatSessionTimestamp(log.completedAt, lang)}
                    </span>
                    {showDateOnLogs && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatReadableDate(log.date, lang)}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num text-sm font-semibold text-teal-700">
                    +{log.durationMinutes} {t.summaryMinUnit}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteBreakLog(log.id)}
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
    </div>
  );
}
