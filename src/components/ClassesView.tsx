import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pause,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Video,
  Youtube,
} from 'lucide-react';
import type { FocusSessionLog, Language, SubjectId } from '../types';
import { getSubjectLabel, SUBJECTS, UI_TEXT } from '../i18n';
import {
  CLASS_SESSION_PREFIX,
  createId,
  formatReadableDate,
  getLocalDateKey,
  isClassSessionLog,
  stripClassSessionPrefix,
} from '../lib/studyStorage';
import {
  formatMinutesCompact,
  formatSessionTimestamp,
} from '../lib/focusBreakStorage';
import { getSubjectColor } from '../lib/subjectColors';
import {
  loadSavedStudyClasses,
  normalizeClassUrl,
  resolveStudyClassMedia,
  saveSavedStudyClasses,
  STUDY_PLATFORM_PRESETS,
  type ResolvedClassMedia,
  type SavedStudyClass,
} from '../lib/studyClasses';

interface ClassesViewProps {
  lang: Language;
  focusSessions: FocusSessionLog[];
  onLogClassWatchTime: (session: {
    title: string;
    subject: SubjectId;
    durationMinutes: number;
  }) => void;
  onDeleteClassLog: (id: string) => void;
  onOpenYoutubeNotesWithUrl?: (url: string) => void;
}

function formatHHMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ClassesView({
  lang,
  focusSessions,
  onLogClassWatchTime,
  onDeleteClassLog,
  onOpenYoutubeNotesWithUrl,
}: ClassesViewProps) {
  const t = UI_TEXT[lang];
  const todayKey = getLocalDateKey();

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [subjectInput, setSubjectInput] = useState<SubjectId>('math');
  const [urlError, setUrlError] = useState<string | null>(null);

  // Active playing / tracked class
  const [activeMedia, setActiveMedia] = useState<ResolvedClassMedia | null>(null);
  const [activeTitle, setActiveTitle] = useState('');
  const [activeSubject, setActiveSubject] = useState<SubjectId>('math');

  // Wall-clock accurate watch timer (stays accurate even when watching PW / Unacademy in another browser tab)
  const [tracking, setTracking] = useState(false);
  const [accumulatedSec, setAccumulatedSec] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [displaySec, setDisplaySec] = useState(0);

  // Manual quick log for offline/mobile-app classes
  const [manualMinutes, setManualMinutes] = useState('45');
  const [savedToast, setSavedToast] = useState<{ title: string; minutes: number } | null>(null);

  // Saved class library
  const [savedClasses, setSavedClasses] = useState<SavedStudyClass[]>(loadSavedStudyClasses);
  const playerSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveSavedStudyClasses(savedClasses);
  }, [savedClasses]);

  // Wall-clock tick while tracking is active
  useEffect(() => {
    if (!tracking || startedAtMs === null) {
      setDisplaySec(accumulatedSec);
      return;
    }
    const updateClock = () => {
      const elapsed = accumulatedSec + Math.floor((Date.now() - startedAtMs) / 1000);
      setDisplaySec(elapsed);
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, [tracking, startedAtMs, accumulatedSec]);

  useEffect(() => {
    if (!savedToast) return;
    const timer = window.setTimeout(() => setSavedToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [savedToast]);

  const classLogs = useMemo(
    () => focusSessions.filter((s) => isClassSessionLog(s)),
    [focusSessions]
  );

  const todayClassLogs = useMemo(
    () => classLogs.filter((s) => s.date === todayKey),
    [classLogs, todayKey]
  );

  const todayClassMins = useMemo(
    () => todayClassLogs.reduce((sum, s) => sum + s.durationMinutes, 0),
    [todayClassLogs]
  );

  const totalClassMins = useMemo(
    () => classLogs.reduce((sum, s) => sum + s.durationMinutes, 0),
    [classLogs]
  );

  const getCurrentElapsedSeconds = () => {
    if (tracking && startedAtMs !== null) {
      return accumulatedSec + Math.floor((Date.now() - startedAtMs) / 1000);
    }
    return accumulatedSec;
  };

  const commitElapsedWatchTimeIfAny = (explicitMinutes?: number) => {
    const mins =
      typeof explicitMinutes === 'number'
        ? Math.max(1, Math.min(480, Math.round(explicitMinutes)))
        : Math.floor(getCurrentElapsedSeconds() / 60);

    if (mins < 1) return false;

    const cleanTitle =
      activeTitle.trim() ||
      titleInput.trim() ||
      (activeMedia
        ? `${activeMedia.platformLabel} ${lang === 'hi' ? 'क्लास' : 'Class'}`
        : lang === 'hi'
          ? 'ऑनलाइन स्टडी क्लास'
          : 'Online Study Class');

    const fullTitle = cleanTitle.startsWith(CLASS_SESSION_PREFIX)
      ? cleanTitle
      : `${CLASS_SESSION_PREFIX}${cleanTitle}`;

    onLogClassWatchTime({
      title: fullTitle,
      subject: activeSubject,
      durationMinutes: mins,
    });

    setSavedToast({ title: stripClassSessionPrefix(fullTitle), minutes: mins });
    setTracking(false);
    setAccumulatedSec(0);
    setStartedAtMs(null);
    setDisplaySec(0);
    return true;
  };

  const launchClass = (rawUrl: string, customTitle?: string, customSubject?: SubjectId) => {
    setUrlError(null);
    const resolved = resolveStudyClassMedia(rawUrl);
    if (!resolved) {
      setUrlError(
        lang === 'hi'
          ? 'कृपया सही YouTube या स्टडी प्लेटफॉर्म लिंक डालें (जैसे https://youtube.com/watch?v=...)।'
          : 'Please enter a valid YouTube or study platform link (e.g. https://youtube.com/watch?v=...).'
      );
      return;
    }

    // Auto-save previous class session if >= 1 minute watched before switching
    if (getCurrentElapsedSeconds() >= 60) {
      commitElapsedWatchTimeIfAny();
    }

    const nextTitle =
      (customTitle || '').trim() ||
      `${resolved.platformLabel} ${lang === 'hi' ? 'लेक्चर' : 'Lecture'}`;
    const nextSubject = customSubject || subjectInput;

    setActiveMedia(resolved);
    setActiveTitle(nextTitle);
    setActiveSubject(nextSubject);
    setAccumulatedSec(0);
    setStartedAtMs(Date.now());
    setTracking(true);
    setDisplaySec(0);

    playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLoadFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    launchClass(urlInput, titleInput, subjectInput);
  };

  const handleSaveBookmark = () => {
    setUrlError(null);
    const resolved = resolveStudyClassMedia(urlInput);
    if (!resolved) {
      setUrlError(
        lang === 'hi'
          ? 'बुकमार्क सेव करने के लिए पहले सही लिंक डालें।'
          : 'Enter a valid class link first to save a bookmark.'
      );
      return;
    }
    const normalized = normalizeClassUrl(urlInput);
    const bookmarkTitle =
      titleInput.trim() ||
      `${resolved.platformLabel} — ${getSubjectLabel(subjectInput, lang, true)}`;

    const newItem: SavedStudyClass = {
      id: createId('cls'),
      title: bookmarkTitle.slice(0, 100),
      url: normalized,
      platform: resolved.platform,
      subject: subjectInput,
      createdAt: new Date().toISOString(),
    };
    setSavedClasses((prev) => [newItem, ...prev.filter((c) => c.url !== normalized)]);
  };

  const handleDeleteBookmark = (id: string) => {
    setSavedClasses((prev) => prev.filter((item) => item.id !== id));
  };

  const handleToggleTracking = () => {
    if (tracking) {
      const elapsed = getCurrentElapsedSeconds();
      setAccumulatedSec(elapsed);
      setStartedAtMs(null);
      setTracking(false);
    } else {
      setStartedAtMs(Date.now());
      setTracking(true);
    }
  };

  const handleResetTimer = () => {
    setTracking(false);
    setAccumulatedSec(0);
    setStartedAtMs(null);
    setDisplaySec(0);
  };

  const handleManualLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(manualMinutes);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const cleanTitle =
      titleInput.trim() ||
      activeTitle.trim() ||
      `${getSubjectLabel(subjectInput, lang, true)} ${lang === 'hi' ? 'क्लास' : 'Class'}`;
    onLogClassWatchTime({
      title: `${CLASS_SESSION_PREFIX}${cleanTitle}`,
      subject: subjectInput,
      durationMinutes: Math.max(1, Math.min(480, Math.round(parsed))),
    });
    setSavedToast({
      title: cleanTitle,
      minutes: Math.max(1, Math.min(480, Math.round(parsed))),
    });
  };

  const elapsedMinutes = Math.floor(displaySec / 60);

  return (
    <div className="space-y-6">
      {/* Header & Compact KPI Strip */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            <PlayCircle className="h-5 w-5 text-rose-600" />
            <span>{t.classesPageTitle}</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t.classesPageSub}</p>
        </div>
      </div>

      {/* Saved Watch Time Confirmation Toast */}
      {savedToast && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50/50 to-white px-5 py-3.5 text-xs text-emerald-950 shadow-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <p className="truncate font-medium">
              <strong>{t.classesSavedTimeToast}</strong> · {savedToast.title} (
              <span className="font-mono-num font-semibold">
                +{savedToast.minutes} {t.summaryMinUnit}
              </span>
              )
            </p>
          </div>
        </div>
      )}

      {/* 3-Column Watch Time Summary Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="bg-gradient-to-b from-rose-50/60 to-white p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-800">{t.classesTodayWatchLabel}</span>
            <Clock className="h-4 w-4 text-rose-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-semibold text-slate-900">
            {formatMinutesCompact(todayClassMins, lang)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="font-mono-num font-semibold text-rose-700">
              {todayClassLogs.length}
            </span>{' '}
            {t.classesSessionsLabel}
          </p>
        </div>

        <div className="bg-gradient-to-b from-blue-50/60 to-white p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-800">{t.classesTotalWatchLabel}</span>
            <Video className="h-4 w-4 text-blue-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-semibold text-slate-900">
            {formatMinutesCompact(totalClassMins, lang)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="font-mono-num font-semibold text-blue-700">{classLogs.length}</span>{' '}
            {t.classesSessionsLabel}
          </p>
        </div>

        <div className="bg-gradient-to-b from-emerald-50/60 to-white p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">
              {tracking ? t.classesTrackingLive : t.classesTrackingPaused}
            </span>
            <PlayCircle
              className={`h-4 w-4 ${tracking ? 'text-emerald-600' : 'text-slate-400'}`}
            />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-semibold text-slate-900">
            {formatHHMMSS(displaySec)}
          </div>
          <p className="mt-1 truncate text-xs text-slate-500">
            {activeTitle || (lang === 'hi' ? 'नीचे कोई क्लास शुरू करें' : 'Start a class below')}
          </p>
        </div>
      </section>

      {/* Main 2-Zone Classroom Layout: Left Player + Watch Controls | Right Launcher + Platforms */}
      <div ref={playerSectionRef} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Zone (8 cols): Class Player + Live Watch Tracker Bar */}
        <div className="space-y-5 xl:col-span-8">
          {/* URL Launcher Form */}
          <form
            onSubmit={handleLoadFormSubmit}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label
                  htmlFor="class-url-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  {t.classesUrlLabel}
                </label>
                <input
                  id="class-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder={t.classesUrlPlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/15"
                />
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="class-title-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  {t.classesTitleLabel}
                </label>
                <input
                  id="class-title-input"
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder={t.classesTitlePlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/15"
                />
              </div>
            </div>

            {urlError && (
              <p role="alert" className="mt-2.5 text-xs font-medium text-rose-700">
                {urlError}
              </p>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <select
                aria-label={t.subjectLabel}
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value as SubjectId)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-rose-600 focus:outline-none sm:text-sm"
              >
                {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                  <option key={key} value={key}>
                    {getSubjectLabel(key, lang, true)}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveBookmark}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Bookmark className="h-3.5 w-3.5 text-indigo-600" />
                  {t.classesSaveBookmarkBtn}
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap sm:text-sm"
                >
                  <Play className="h-4 w-4" />
                  {t.classesPlayBtn}
                </button>
              </div>
            </div>
          </form>

          {/* Active Video Player Stage + Live Watch Timer Controls */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {/* 16:9 Stage */}
            <div className="relative aspect-video w-full bg-slate-950">
              {activeMedia?.canEmbed && activeMedia.embedUrl ? (
                <iframe
                  key={activeMedia.embedUrl}
                  src={activeMedia.embedUrl}
                  title={activeTitle || 'Study Class Video Player'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : activeMedia ? (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-center text-white">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-rose-300">
                    <Video className="h-7 w-7" />
                  </div>
                  <p className="mt-4 text-xs font-medium text-indigo-200">
                    {activeMedia.platformLabel} · {getSubjectLabel(activeSubject, lang, true)}
                  </p>
                  <h3 className="mt-1 max-w-lg text-lg font-bold tracking-tight text-white">
                    {activeTitle}
                  </h3>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-300">
                    {t.classesExternalModeHint}
                  </p>
                  <a
                    href={activeMedia.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (!tracking) {
                        setStartedAtMs(Date.now());
                        setTracking(true);
                      }
                    }}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 whitespace-nowrap"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {t.classesExternalOpenBtn}
                  </a>
                </div>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-6 text-center text-white">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-600/20 text-rose-400">
                    <Youtube className="h-7 w-7" />
                  </div>
                  <h3 className="mt-3.5 text-base font-semibold text-white sm:text-lg">
                    {lang === 'hi'
                      ? 'डिस्ट्रैक्शन-फ्री स्टडी क्लासरूम'
                      : 'Distraction-Free Study Classroom'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
                    {lang === 'hi'
                      ? 'ऊपर किसी भी YouTube लेक्चर, प्लेलिस्ट या PW / Unacademy / NPTEL का लिंक पेस्ट करें। आपका क्लास वॉच टाइम सीधे कुल पढ़ाई के समय में जुड़ जाएगा।'
                      : 'Paste any YouTube lecture, playlist, or PW / Unacademy / NPTEL class link above. Your watch time automatically counts toward your total study time.'}
                  </p>
                </div>
              )}
            </div>

            {/* Live Watch Time Tracker Control Bar */}
            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/75 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-num text-xl font-bold text-slate-900">
                    {formatHHMMSS(displaySec)}
                  </span>
                  <span className="text-xs text-slate-500">·</span>
                  <span
                    className={`text-xs font-semibold ${
                      tracking ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {tracking ? t.classesTrackingLive : t.classesTrackingPaused}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {elapsedMinutes >= 1
                    ? lang === 'hi'
                      ? `${elapsedMinutes} मिनट स्टडी टाइम में जोड़ने के लिए तैयार हैं`
                      : `${elapsedMinutes} min ready to add to your total study time`
                    : t.classesMinOneMinuteHint}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleTracking}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    tracking
                      ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {tracking ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      {t.classesPauseTrackingBtn}
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      {t.classesStartTrackingBtn}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={elapsedMinutes < 1}
                  onClick={() => commitElapsedWatchTimeIfAny()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-45 whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  {t.classesSaveTimeBtn}
                  {elapsedMinutes >= 1 ? ` (+${elapsedMinutes}m)` : ''}
                </button>

                {displaySec > 0 && (
                  <button
                    type="button"
                    onClick={handleResetTimer}
                    aria-label={t.classesResetTimerBtn}
                    title={t.classesResetTimerBtn}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}

                {activeMedia?.youtubeVideoId && onOpenYoutubeNotesWithUrl && (
                  <button
                    type="button"
                    onClick={() => onOpenYoutubeNotesWithUrl(activeMedia.externalUrl)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 transition-colors hover:bg-violet-100 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t.classesMakeAiNotesBtn}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Quick Manual Class Time Logger (for mobile app classes like PW App / Offline coaching) */}
          <form
            onSubmit={handleManualLogSubmit}
            className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                {lang === 'hi'
                  ? 'मोबाइल ऐप (PW/Unacademy) या ऑफलाइन क्लास का समय सीधे जोड़ें'
                  : 'Log watched mobile-app or recorded class time directly'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {lang === 'hi'
                  ? 'यह तुरंत आज के और कुल स्टडी टाइम में जुड़ जाएगा'
                  : 'Adds immediately to today’s and lifetime total study time'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min={1}
                max={480}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                aria-label={t.durationLabel}
                className="font-mono-num w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <span className="text-xs text-slate-500">{t.summaryMinUnit}</span>
              <button
                type="submit"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.classesSaveTimeBtn}
              </button>
            </div>
          </form>
        </div>

        {/* Right Zone (4 cols): Study Platforms + Saved Library + Class Watch History */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Quick Study Platforms */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {t.classesQuickPlatformsTitle}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 p-4">
              {STUDY_PLATFORM_PRESETS.map((plat) => (
                <button
                  key={plat.id}
                  type="button"
                  onClick={() => {
                    setUrlInput(plat.homeUrl);
                    setTitleInput(`${plat.name} ${lang === 'hi' ? 'क्लास' : 'Class'}`);
                    if (plat.id !== 'youtube') {
                      launchClass(
                        plat.homeUrl,
                        `${plat.name} ${lang === 'hi' ? 'क्लास' : 'Class'}`,
                        subjectInput
                      );
                    }
                  }}
                  className="flex flex-col items-start rounded-lg border border-slate-200 bg-white p-3 text-left transition-colors hover:border-rose-300 hover:bg-rose-50/40"
                >
                  <span className="text-xs font-semibold text-slate-900">{plat.name}</span>
                  <span className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500">
                    {lang === 'hi' ? plat.hintHi : plat.hintEn}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Saved Classes Library */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {t.classesSavedLibraryTitle}
              </h3>
              <span className="font-mono-num text-xs font-medium text-slate-500">
                {savedClasses.length}
              </span>
            </div>

            {savedClasses.length === 0 ? (
              <p className="p-5 text-xs leading-relaxed text-slate-500">{t.classesNoSavedYet}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {savedClasses.map((item) => {
                  const subjColor = getSubjectColor(item.subject);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50/70"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setUrlInput(item.url);
                          setTitleInput(item.title);
                          setSubjectInput(item.subject);
                          launchClass(item.url, item.title, item.subject);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-semibold text-slate-900 hover:text-rose-700">
                          {item.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className={`font-medium ${subjColor.text}`}>
                            {getSubjectLabel(item.subject, lang, true)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.platform.toUpperCase()}</span>
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBookmark(item.id)}
                        aria-label={t.deleteBtn}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Class Watch History (Synced with Study Total Time) */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {t.classesRecentHistoryTitle}
              </h3>
              <span className="font-mono-num text-xs font-semibold text-emerald-700">
                {formatMinutesCompact(totalClassMins, lang)}
              </span>
            </div>

            {classLogs.length === 0 ? (
              <p className="p-5 text-xs leading-relaxed text-slate-500">{t.classesNoHistoryYet}</p>
            ) : (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {classLogs.slice(0, 20).map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-2 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {stripClassSessionPrefix(log.title)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span>{formatReadableDate(log.date, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatSessionTimestamp(log.completedAt, lang)}</span>
                        {log.subject && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{getSubjectLabel(log.subject, lang, true)}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-xs font-semibold text-emerald-700">
                        +{log.durationMinutes}m
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteClassLog(log.id)}
                        aria-label={t.deleteBtn}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
