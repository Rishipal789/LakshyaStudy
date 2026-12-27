import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Language, StudyTarget, SubjectId, TargetPriority, TimeSlot } from '../types';
import { SUBJECTS, TIME_SLOTS, UI_TEXT } from '../i18n';
import { DEFAULT_SLOT_TIMES, getEffectiveScheduledTime } from '../lib/studyReminders';

interface TargetModalProps {
  isOpen: boolean;
  lang: Language;
  initialTarget?: StudyTarget | null;
  onClose: () => void;
  onSave: (data: {
    title: string;
    subject: SubjectId;
    timeSlot: TimeSlot;
    scheduledTime: string;
    durationMinutes: number;
    priority: TargetPriority;
    notes: string;
    repeatDaily: boolean;
  }) => void;
}

const DURATION_PRESETS = [15, 30, 45, 60, 90];

export function TargetModal({ isOpen, lang, initialTarget, onClose, onSave }: TargetModalProps) {
  const t = UI_TEXT[lang];
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectId>('math');
  const [timeSlot, setTimeSlot] = useState<TimeSlot>('morning');
  const [scheduledTime, setScheduledTime] = useState<string>(DEFAULT_SLOT_TIMES.morning);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [priority, setPriority] = useState<TargetPriority>('medium');
  const [notes, setNotes] = useState('');
  const [repeatDaily, setRepeatDaily] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTarget) {
      setTitle(initialTarget.title);
      setSubject(initialTarget.subject);
      setTimeSlot(initialTarget.timeSlot);
      setScheduledTime(getEffectiveScheduledTime(initialTarget));
      setDurationMinutes(initialTarget.durationMinutes);
      setPriority(initialTarget.priority || 'medium');
      setNotes(initialTarget.notes || '');
      setRepeatDaily(Boolean(initialTarget.recurringTemplateId));
    } else {
      setTitle('');
      setSubject('math');
      setTimeSlot('morning');
      setScheduledTime(DEFAULT_SLOT_TIMES.morning);
      setDurationMinutes(45);
      setPriority('medium');
      setNotes('');
      setRepeatDaily(false);
    }
  }, [isOpen, initialTarget]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;
    onSave({
      title: cleaned,
      subject,
      timeSlot,
      scheduledTime: scheduledTime || DEFAULT_SLOT_TIMES[timeSlot],
      durationMinutes: Math.max(5, Math.min(360, Number(durationMinutes) || 30)),
      priority,
      notes: notes.trim(),
      repeatDaily,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="target-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="target-modal-title" className="text-base font-semibold text-slate-900">
            {initialTarget ? t.editTargetTitle : t.addTargetTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancelBtn}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <label htmlFor="target-title-input" className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.targetTitleLabel}
            </label>
            <input
              id="target-title-input"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.targetTitlePlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="target-subject-select" className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.subjectLabel}
              </label>
              <select
                id="target-subject-select"
                value={subject}
                onChange={(e) => setSubject(e.target.value as SubjectId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                  <option key={key} value={key}>
                    {lang === 'hi' ? SUBJECTS[key].hi : SUBJECTS[key].en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="target-slot-select" className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.timeSlotLabel}
              </label>
              <select
                id="target-slot-select"
                value={timeSlot}
                onChange={(e) => {
                  const nextSlot = e.target.value as TimeSlot;
                  setTimeSlot(nextSlot);
                  setScheduledTime(DEFAULT_SLOT_TIMES[nextSlot]);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {(Object.keys(TIME_SLOTS) as TimeSlot[]).map((key) => (
                  <option key={key} value={key}>
                    {lang === 'hi'
                      ? `${TIME_SLOTS[key].hi} (${TIME_SLOTS[key].windowHi})`
                      : `${TIME_SLOTS[key].en} (${TIME_SLOTS[key].windowEn})`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="target-time-input" className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.scheduledTimeLabel}
              </label>
              <input
                id="target-time-input"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.priorityLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'medium', 'low'] as TargetPriority[]).map((level) => {
                const isSelected = priority === level;
                const label =
                  level === 'high'
                    ? t.priorityHigh
                    : level === 'medium'
                      ? t.priorityMedium
                      : t.priorityLow;
                const activeClasses =
                  level === 'high'
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : level === 'medium'
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-slate-700 bg-slate-700 text-white';
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriority(level)}
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? activeClasses
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="target-duration-input" className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.durationLabel}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {DURATION_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMinutes(mins)}
                  className={`font-mono-num min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    durationMinutes === mins
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {mins} {t.summaryMinUnit}
                </button>
              ))}
              <input
                id="target-duration-input"
                type="number"
                min={5}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="font-mono-num w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="target-notes-input" className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.notesLabel}
            </label>
            <input
              id="target-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.notesPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          {!initialTarget && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <input
                type="checkbox"
                checked={repeatDaily}
                onChange={(e) => setRepeatDaily(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span className="text-sm text-slate-700">{t.repeatDailyLabel}</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {t.saveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
