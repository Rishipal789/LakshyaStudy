import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Globe,
  Grid3X3,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Send,
  Timer,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import {
  MOCK_SUBJECT_META,
  type MockAttempt,
  type MockExamId,
  type MockQuestion,
  type MockSubjectId,
} from '../data/sscMockTypes';
import { formatClockMMSS } from '../lib/mockStorage';

export interface ActiveExamSession {
  id: string;
  title: string;
  exam: MockExamId;
  mode: 'full' | 'sectional' | 'chapter' | 'ai-fresh' | 'shift';
  positiveMark: number;
  negativeMark: number;
  allottedSeconds: number;
  sectionLockEnabled?: boolean;
  sectionDurationSeconds?: number; // Default 900s = 15 min per section
  sectionDurationsMap?: Record<MockSubjectId, number>; // Exact per-section timers (e.g. MTS 22/23m)
  questions: MockQuestion[];
}

interface MockExamRoomProps {
  lang: Language;
  session: ActiveExamSession;
  onSubmitAttempt: (attempt: MockAttempt) => void;
  onExitWithoutSaving: () => void;
  bookmarkedIds: string[];
  onToggleBookmark: (questionId: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const SECTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

interface SectionMeta {
  index: number;
  letter: string;
  subject: MockSubjectId;
  startIdx: number;
  endIdx: number; // inclusive
  questionIndices: number[];
  count: number;
  answered: number;
  marked: number;
  unanswered: number;
}

export const MockExamRoom: React.FC<MockExamRoomProps> = ({
  lang,
  session,
  onSubmitAttempt,
  onExitWithoutSaving,
  bookmarkedIds,
  onToggleBookmark,
}) => {
  // Real-exam live language toggle (independent from global app language)
  const [examLang, setExamLang] = useState<Language>(lang);

  // Build ordered contiguous sections (grouped by subject)
  const rawSections = useMemo(() => {
    const order: MockSubjectId[] = [];
    const grouped = new Map<MockSubjectId, number[]>();
    session.questions.forEach((q, idx) => {
      if (!grouped.has(q.subject)) {
        order.push(q.subject);
        grouped.set(q.subject, []);
      }
      grouped.get(q.subject)!.push(idx);
    });
    return order.map((subject, index) => {
      const idxs = grouped.get(subject)!;
      return {
        index,
        letter: SECTION_LETTERS[index] || String(index + 1),
        subject,
        startIdx: idxs[0],
        endIdx: idxs[idxs.length - 1],
        questionIndices: idxs,
        count: idxs.length,
      };
    });
  }, [session.questions]);

  const isSectionLockActive = Boolean(
    session.sectionLockEnabled && rawSections.length > 1
  );
  const perSectionSeconds = Math.max(60, session.sectionDurationSeconds ?? 900); // 15 min default
  const getSectionDuration = useCallback(
    (subject: MockSubjectId | undefined) => {
      if (!subject) return perSectionSeconds;
      const mapped = session.sectionDurationsMap?.[subject];
      return Math.max(60, typeof mapped === 'number' ? mapped : perSectionSeconds);
    },
    [perSectionSeconds, session.sectionDurationsMap]
  );

  const totalSectionDurationSum = useMemo(
    () => rawSections.reduce((sum, s) => sum + getSectionDuration(s.subject), 0),
    [getSectionDuration, rawSections]
  );

  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  useEffect(() => {
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Browser/iframe may block Fullscreen API; UI remains in full-viewport isolated mode
    }
  }, []);

  const releaseFullscreenSafe = useCallback(() => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [lockedSectionIndices, setLockedSectionIndices] = useState<Set<number>>(() => new Set());
  const [sectionRemainingSeconds, setSectionRemainingSeconds] = useState(
    isSectionLockActive ? getSectionDuration(rawSections[0]?.subject) : session.allottedSeconds
  );
  const [totalRemainingSeconds, setTotalRemainingSeconds] = useState(
    isSectionLockActive ? totalSectionDurationSum : session.allottedSeconds
  );
  const [totalElapsedSeconds, setTotalElapsedSeconds] = useState(0);

  const [currentIndex, setCurrentIndex] = useState(rawSections[0]?.startIdx ?? 0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [markedIds, setMarkedIds] = useState<Set<string>>(() => new Set());
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() => {
    const firstQ = session.questions[rawSections[0]?.startIdx ?? 0];
    return new Set(firstQ ? [firstQ.id] : []);
  });
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const [paused, setPaused] = useState(false);
  const [showPaletteDrawer, setShowPaletteDrawer] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmSectionFinishOpen, setConfirmSectionFinishOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [sectionToast, setSectionToast] = useState<{ text: string; id: number } | null>(null);

  const submittedRef = useRef(false);
  const advancingLockRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const currentQ = session.questions[currentIndex];
  const currentQIdRef = useRef<string>(currentQ?.id || '');
  currentQIdRef.current = currentQ?.id || '';

  const stateRef = useRef({
    answers,
    markedIds,
    visitedIds,
    timeSpent,
    totalElapsedSeconds,
    activeSectionIdx,
    lockedSectionIndices,
  });
  stateRef.current = {
    answers,
    markedIds,
    visitedIds,
    timeSpent,
    totalElapsedSeconds,
    activeSectionIdx,
    lockedSectionIndices,
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showTransitionToast = useCallback((text: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setSectionToast({ text, id: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setSectionToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const finalizeSubmit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    releaseFullscreenSafe();
    const snap = stateRef.current;
    const allotted = isSectionLockActive
      ? totalSectionDurationSum
      : session.allottedSeconds;
    const attempt: MockAttempt = {
      id: session.id,
      title: session.title,
      exam: session.exam,
      mode: session.mode,
      positiveMark: session.positiveMark,
      negativeMark: session.negativeMark,
      allottedSeconds: allotted,
      totalTimeSeconds: Math.max(1, snap.totalElapsedSeconds),
      completedAt: new Date().toISOString(),
      questions: session.questions,
      answers: snap.answers,
      markedIds: Array.from(snap.markedIds),
      visitedIds: Array.from(snap.visitedIds),
      timeSpentSeconds: snap.timeSpent,
      aiSolutions: {},
    };
    onSubmitAttempt(attempt);
  }, [isSectionLockActive, onSubmitAttempt, releaseFullscreenSafe, session, totalSectionDurationSum]);

  const advanceToNextSection = useCallback(
    (autoTimedOut: boolean) => {
      if (advancingLockRef.current || submittedRef.current) return;
      advancingLockRef.current = true;

      const curIdx = stateRef.current.activeSectionIdx;
      const curSec = rawSections[curIdx];
      const nextIdx = curIdx + 1;

      if (nextIdx >= rawSections.length) {
        advancingLockRef.current = false;
        finalizeSubmit();
        return;
      }

      const nextSec = rawSections[nextIdx];
      const nextFirstQ = session.questions[nextSec.startIdx];

      setLockedSectionIndices((prev) => {
        const next = new Set(prev);
        next.add(curIdx);
        return next;
      });
      const nextSecDur = getSectionDuration(nextSec.subject);
      setActiveSectionIdx(nextIdx);
      setCurrentIndex(nextSec.startIdx);
      setSectionRemainingSeconds(nextSecDur);
      setConfirmSectionFinishOpen(false);
      setShowPaletteDrawer(false);

      if (nextFirstQ) {
        setVisitedIds((prev) => {
          if (prev.has(nextFirstQ.id)) return prev;
          const next = new Set(prev);
          next.add(nextFirstQ.id);
          return next;
        });
      }

      const curSubjLabel =
        examLang === 'hi'
          ? MOCK_SUBJECT_META[curSec.subject].shortHi
          : MOCK_SUBJECT_META[curSec.subject].shortEn;
      const nextSubjLabel =
        examLang === 'hi'
          ? MOCK_SUBJECT_META[nextSec.subject].shortHi
          : MOCK_SUBJECT_META[nextSec.subject].shortEn;

      showTransitionToast(
        autoTimedOut
          ? examLang === 'hi'
            ? `समय समाप्त! सेक्शन ${curSec.letter} (${curSubjLabel}) लॉक हुआ — अब सेक्शन ${nextSec.letter} (${nextSubjLabel}) शुरू।`
            : `Time up! Section ${curSec.letter} (${curSubjLabel}) locked — moved to Section ${nextSec.letter} (${nextSubjLabel}).`
          : examLang === 'hi'
          ? `सेक्शन ${curSec.letter} (${curSubjLabel}) लॉक कर दिया गया — अब सेक्शन ${nextSec.letter} (${nextSubjLabel}) शुरू (${Math.round(nextSecDur / 60)}:00)।`
          : `Section ${curSec.letter} (${curSubjLabel}) locked — moved to Section ${nextSec.letter} (${nextSubjLabel}).`
      );

      // Re-open guard after tick commits
      window.setTimeout(() => {
        advancingLockRef.current = false;
      }, 150);
    },
    [examLang, finalizeSubmit, getSectionDuration, rawSections, session.questions, showTransitionToast]
  );

  const advanceRef = useRef(advanceToNextSection);
  advanceRef.current = advanceToNextSection;

  // Master countdown + per-question stopwatch
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      const qId = currentQIdRef.current;
      if (qId) {
        setTimeSpent((prev) => ({
          ...prev,
          [qId]: (prev[qId] || 0) + 1,
        }));
      }
      setTotalElapsedSeconds((prev) => prev + 1);

      if (isSectionLockActive) {
        setSectionRemainingSeconds((prev) => {
          if (prev <= 1) {
            window.setTimeout(() => advanceRef.current(true), 20);
            return 0;
          }
          return prev - 1;
        });
        setTotalRemainingSeconds((prev) => Math.max(0, prev - 1));
      } else {
        setTotalRemainingSeconds((prev) => {
          if (prev <= 1) {
            window.clearInterval(timer);
            window.setTimeout(() => finalizeSubmit(), 30);
            return 0;
          }
          return prev - 1;
        });
        setSectionRemainingSeconds((prev) => Math.max(0, prev - 1));
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [paused, isSectionLockActive, finalizeSubmit]);

  // Enrich sections with live answered/marked counts
  const sections: SectionMeta[] = useMemo(() => {
    return rawSections.map((sec) => {
      let answered = 0;
      let marked = 0;
      for (const qIdx of sec.questionIndices) {
        const q = session.questions[qIdx];
        if (!q) continue;
        if (typeof answers[q.id] === 'number') answered++;
        if (markedIds.has(q.id)) marked++;
      }
      return {
        ...sec,
        answered,
        marked,
        unanswered: sec.count - answered,
      };
    });
  }, [rawSections, session.questions, answers, markedIds]);

  const activeSection = sections[activeSectionIdx] || sections[0];
  const isLastSection = activeSectionIdx >= sections.length - 1;

  // Enforce navigation bounds strictly inside active section when section lock is ON
  const allowedIndices = useMemo(() => {
    if (isSectionLockActive && activeSection) {
      return activeSection.questionIndices;
    }
    return session.questions.map((_, i) => i);
  }, [isSectionLockActive, activeSection, session.questions]);

  const posInSection = allowedIndices.indexOf(currentIndex);
  const isFirstInView = posInSection <= 0;
  const isLastInView = posInSection >= allowedIndices.length - 1;

  const goToIndex = (idx: number) => {
    if (idx < 0 || idx >= session.questions.length) return;
    // Block cross-section jumps strictly when section lock is enabled
    if (isSectionLockActive && activeSection && !activeSection.questionIndices.includes(idx)) {
      return;
    }
    const targetQ = session.questions[idx];
    setCurrentIndex(idx);
    setVisitedIds((prev) => {
      if (prev.has(targetQ.id)) return prev;
      const next = new Set(prev);
      next.add(targetQ.id);
      return next;
    });
  };

  const handleSelectOption = (optionIdx: number) => {
    if (!currentQ || paused) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQ.id]: optionIdx,
    }));
  };

  const handleClearResponse = () => {
    if (!currentQ) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQ.id]: null,
    }));
  };

  // Explicit toggleable "Mark Question" button (like real exam review flag)
  const handleToggleMarkCurrent = () => {
    if (!currentQ || paused) return;
    setMarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(currentQ.id)) next.delete(currentQ.id);
      else next.add(currentQ.id);
      return next;
    });
  };

  const handleMarkAndNext = () => {
    if (!currentQ || paused) return;
    setMarkedIds((prev) => {
      const next = new Set(prev);
      next.add(currentQ.id);
      return next;
    });
    if (!isLastInView) {
      goToIndex(allowedIndices[posInSection + 1]);
    }
  };

  const handleSaveAndNext = () => {
    if (!currentQ || paused) return;
    // If they selected an answer and clicked Save & Next, keep it Answered (clear review flag)
    if (typeof answers[currentQ.id] === 'number' && markedIds.has(currentQ.id)) {
      setMarkedIds((prev) => {
        const next = new Set(prev);
        next.delete(currentQ.id);
        return next;
      });
    }
    if (!isLastInView) {
      goToIndex(allowedIndices[posInSection + 1]);
    } else if (isSectionLockActive && !isLastSection) {
      setConfirmSectionFinishOpen(true);
    } else {
      setConfirmSubmitOpen(true);
    }
  };

  // Palette summary counts for the ACTIVE view (section when locked, all when unlocked)
  const viewCounts = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let notVisited = 0;
    let markedOnly = 0;
    let answeredAndMarked = 0;

    for (const qIdx of allowedIndices) {
      const q = session.questions[qIdx];
      if (!q) continue;
      const isAns = typeof answers[q.id] === 'number';
      const isMark = markedIds.has(q.id);
      const isVis = visitedIds.has(q.id);
      if (isAns && isMark) answeredAndMarked++;
      else if (isMark) markedOnly++;
      else if (isAns) answered++;
      else if (isVis) notAnswered++;
      else notVisited++;
    }
    return { answered, notAnswered, notVisited, markedOnly, answeredAndMarked };
  }, [allowedIndices, session.questions, answers, markedIds, visitedIds]);

  // Global summary counts across entire mock (used in final submit modal)
  const globalCounts = useMemo(() => {
    let answered = 0;
    let marked = 0;
    for (const q of session.questions) {
      if (typeof answers[q.id] === 'number') answered++;
      if (markedIds.has(q.id)) marked++;
    }
    return {
      answered,
      unanswered: session.questions.length - answered,
      marked,
    };
  }, [session.questions, answers, markedIds]);

  const getPaletteChipClass = (q: MockQuestion, isActive: boolean) => {
    const isAns = typeof answers[q.id] === 'number';
    const isMark = markedIds.has(q.id);
    const isVis = visitedIds.has(q.id);

    const ring = isActive
      ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 scale-105'
      : '';

    if (isAns && isMark) {
      return `rounded-full bg-purple-600 text-white border-purple-700 ${ring}`;
    }
    if (isMark) {
      return `rounded-full bg-purple-500 text-white border-purple-600 ${ring}`;
    }
    if (isAns) {
      return `rounded-lg bg-emerald-600 text-white border-emerald-700 ${ring}`;
    }
    if (isVis) {
      return `rounded-lg bg-rose-500 text-white border-rose-600 ${ring}`;
    }
    return `rounded-lg bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 ${ring}`;
  };

  if (!currentQ || !activeSection) return null;

  const activeTimerValue = isSectionLockActive
    ? sectionRemainingSeconds
    : totalRemainingSeconds;
  const isLowTime = activeTimerValue <= 120;
  const isCriticalTime = activeTimerValue <= 30;
  const qText = examLang === 'hi' ? currentQ.questionHi || currentQ.question : currentQ.question;
  const qOptions = examLang === 'hi' ? currentQ.optionsHi || currentQ.options : currentQ.options;
  const currentSpent = timeSpent[currentQ.id] || 0;
  const idealQTime = MOCK_SUBJECT_META[currentQ.subject]?.idealSeconds || 40;
  const isSlowOnCurrent = currentSpent > idealQTime;
  const isCurrentMarked = markedIds.has(currentQ.id);
  const isBookmarked = bookmarkedIds.includes(currentQ.id);
  const nextSection = !isLastSection ? sections[activeSectionIdx + 1] : null;

  const paletteContent = (
    <div className="flex flex-col h-full">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3 mb-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {isSectionLockActive
              ? `${examLang === 'hi' ? 'सेक्शन' : 'Section'} ${activeSection.letter} · ${
                  examLang === 'hi'
                    ? MOCK_SUBJECT_META[activeSection.subject].shortHi
                    : MOCK_SUBJECT_META[activeSection.subject].shortEn
                }`
              : examLang === 'hi'
              ? 'प्रश्न पैलेट (Palette)'
              : 'Question Palette'}
          </h3>
          {isSectionLockActive && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
              <Lock className="h-2.5 w-2.5" />
              {examLang === 'hi' ? 'लॉक्ड मोड' : 'Locked'}
            </span>
          )}
        </div>

        {/* Authentic 5-State TCS-iON Legend */}
        <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px] font-medium">
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-[10px] font-bold text-white">
              {viewCounts.answered}
            </span>
            <span className="truncate">{examLang === 'hi' ? 'उत्तरित' : 'Answered'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-rose-500 text-[10px] font-bold text-white">
              {viewCounts.notAnswered}
            </span>
            <span className="truncate">{examLang === 'hi' ? 'अनुत्तरित' : 'Not Answered'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
              {viewCounts.notVisited}
            </span>
            <span className="truncate">{examLang === 'hi' ? 'नहीं देखा' : 'Not Visited'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-500 text-[10px] font-bold text-white">
              {viewCounts.markedOnly}
            </span>
            <span className="truncate">{examLang === 'hi' ? 'मार्क किया' : 'Marked'}</span>
          </div>
          <div className="col-span-2 flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-600 text-[10px] font-bold text-white">
              {viewCounts.answeredAndMarked}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-400" />
            </span>
            <span>
              {examLang === 'hi'
                ? 'उत्तरित और रिव्यू हेतु मार्क'
                : 'Answered & Marked for Review'}
            </span>
          </div>
        </div>
      </div>

      {/* Palette Chips (strictly active section when locked) */}
      <div className="flex-1 overflow-y-auto pr-1">
        <div className="grid grid-cols-5 gap-2">
          {allowedIndices.map((qIdx, localIdx) => {
            const q = session.questions[qIdx];
            if (!q) return null;
            const isAns = typeof answers[q.id] === 'number';
            const isMark = markedIds.has(q.id);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  goToIndex(qIdx);
                  setShowPaletteDrawer(false);
                }}
                className={`relative flex h-9 w-full items-center justify-center border text-xs font-bold font-mono-num transition cursor-pointer ${getPaletteChipClass(
                  q,
                  qIdx === currentIndex
                )}`}
                title={`Q${localIdx + 1} · ${q.chapter}`}
              >
                {localIdx + 1}
                {isAns && isMark && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Locked sections mini summary inside palette */}
        {isSectionLockActive && sections.length > 1 && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {examLang === 'hi' ? 'अन्य सेक्शन (लॉक्ड)' : 'Other Sections (Locked)'}
            </p>
            {sections.map((sec) => {
              if (sec.index === activeSectionIdx) return null;
              const isDone = lockedSectionIndices.has(sec.index);
              return (
                <div
                  key={sec.index}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-400"
                >
                  <span className="flex items-center gap-1.5 font-semibold truncate">
                    {isDone ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                    ) : (
                      <Lock className="h-3 w-3 text-slate-400 shrink-0" />
                    )}
                    <span>
                      {sec.letter}.{' '}
                      {examLang === 'hi'
                        ? MOCK_SUBJECT_META[sec.subject].shortHi
                        : MOCK_SUBJECT_META[sec.subject].shortEn}
                    </span>
                  </span>
                  <span className="font-mono-num text-[10px]">
                    {isDone
                      ? `${sec.answered}/${sec.count}`
                      : examLang === 'hi'
                      ? 'प्रतीक्षित'
                      : 'Upcoming'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sidebar Bottom Controls */}
      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
        {isSectionLockActive && !isLastSection && nextSection ? (
          <button
            type="button"
            onClick={() => setConfirmSectionFinishOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-800 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>
              {examLang === 'hi'
                ? `सेक्शन ${activeSection.letter} खत्म करें → ${nextSection.letter}`
                : `Finish Section ${activeSection.letter} → ${nextSection.letter}`}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>{examLang === 'hi' ? 'टेस्ट सबमिट करें' : 'Submit Mock'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setConfirmExitOpen(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          {examLang === 'hi' ? 'टेस्ट छोड़ें' : 'Exit Exam'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Section Transition Notice Toast */}
      {sectionToast && (
        <div
          key={sectionToast.id}
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-indigo-300 bg-indigo-600 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-md"
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>{sectionToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSectionToast(null)}
            className="rounded-lg p-1 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Real CBT Exam Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-blue-700 px-2 py-0.5 text-[11px] font-bold text-white">
                {session.exam}
              </span>
              {isSectionLockActive && (
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  <Lock className="h-3 w-3" />
                  {Math.round(perSectionSeconds / 60)}m /{' '}
                  {examLang === 'hi' ? 'सेक्शन लॉक' : 'Section Lock'}
                </span>
              )}
              <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                {session.title}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {examLang === 'hi' ? 'मार्किंग' : 'Marking'}:{' '}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                +{session.positiveMark}
              </span>{' '}
              /{' '}
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                −{session.negativeMark}
              </span>{' '}
              · {session.questions.length} {examLang === 'hi' ? 'प्रश्न' : 'Questions'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Real-Exam Live Language Switcher: Hindi / English */}
            <div
              className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5"
              role="group"
              aria-label="Exam language switcher"
            >
              <Globe className="ml-1.5 mr-1 h-3.5 w-3.5 text-slate-500 hidden sm:block" />
              <button
                type="button"
                onClick={() => setExamLang('hi')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  examLang === 'hi'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                हिन्दी
              </button>
              <button
                type="button"
                onClick={() => setExamLang('en')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  examLang === 'en'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                English
              </button>
            </div>

            {/* Active Section Countdown Timer */}
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono-num text-sm font-extrabold ${
                isCriticalTime
                  ? 'animate-pulse border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : isLowTime
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
              }`}
              title={
                isSectionLockActive
                  ? examLang === 'hi'
                    ? 'इस सेक्शन का शेष समय'
                    : 'Current section time remaining'
                  : examLang === 'hi'
                  ? 'कुल शेष समय'
                  : 'Total time remaining'
              }
            >
              <Clock className="h-4 w-4" />
              <span>{formatClockMMSS(activeTimerValue)}</span>
              {isSectionLockActive && (
                <span className="hidden sm:inline text-[10px] font-semibold opacity-70">
                  Sec {activeSection.letter}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void toggleBrowserFullscreen()}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              title={
                isBrowserFullscreen
                  ? examLang === 'hi'
                    ? 'फुल स्क्रीन बंद करें'
                    : 'Exit Full Screen'
                  : examLang === 'hi'
                  ? 'फुल स्क्रीन मोड'
                  : 'Enter Full Screen'
              }
            >
              {isBrowserFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-blue-600" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {isBrowserFullscreen
                  ? examLang === 'hi'
                    ? 'सामान्य'
                    : 'Exit FS'
                  : examLang === 'hi'
                  ? 'फुल स्क्रीन'
                  : 'Full Screen'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              {paused ? (
                <Play className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {paused
                  ? examLang === 'hi'
                    ? 'जारी रखें'
                    : 'Resume'
                  : examLang === 'hi'
                  ? 'रोकें'
                  : 'Pause'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPaletteDrawer(true)}
              className="flex lg:hidden h-9 items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 text-xs font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              <span>
                {posInSection + 1}/{allowedIndices.length}
              </span>
            </button>
          </div>
        </div>

        {/* Section Tabs Bar — Strict Lock Enforcement */}
        {sections.length > 1 && (
          <div className="mt-3 border-t border-slate-100 dark:border-slate-800 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {sections.map((sec) => {
                const meta = MOCK_SUBJECT_META[sec.subject];
                const isActive = sec.index === activeSectionIdx;
                const isCompletedLocked = lockedSectionIndices.has(sec.index);
                const isFutureLocked = isSectionLockActive && sec.index > activeSectionIdx;
                const isLocked = isSectionLockActive && !isActive;

                return (
                  <button
                    key={sec.subject}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      if (!isSectionLockActive) {
                        setActiveSectionIdx(sec.index);
                        goToIndex(sec.startIdx);
                      }
                    }}
                    title={
                      isCompletedLocked
                        ? examLang === 'hi'
                          ? `सेक्शन ${sec.letter} लॉक हो चुका है — मॉक पूरा होने तक वापस नहीं जा सकते।`
                          : `Section ${sec.letter} is permanently locked until mock submission.`
                        : isFutureLocked
                        ? examLang === 'hi'
                          ? `पहले सेक्शन ${activeSection.letter} पूरा करें।`
                          : `Finish Section ${activeSection.letter} first.`
                        : undefined
                    }
                    className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      isActive
                        ? 'border-blue-700 bg-blue-700 text-white shadow-xs cursor-default'
                        : isCompletedLocked
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800/80 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300/70 cursor-not-allowed opacity-85'
                        : isFutureLocked
                        ? 'border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-500 cursor-not-allowed'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer'
                    }`}
                  >
                    {isCompletedLocked ? (
                      <Lock className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                    ) : isFutureLocked ? (
                      <Lock className="h-3 w-3" />
                    ) : null}
                    <span>
                      Sec {sec.letter}: {examLang === 'hi' ? meta.shortHi : meta.shortEn}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sec.answered}/{sec.count}
                    </span>
                  </button>
                );
              })}

              {isSectionLockActive && (
                <span className="ml-auto hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Lock className="h-3 w-3" />
                  {examLang === 'hi'
                    ? 'सेक्शन लॉक सक्रिय: 15 मिनट पूरे होने या सबमिट करने पर अगला सेक्शन खुलेगा'
                    : 'Section lock ON: finishes auto after 15m or early submit — no going back'}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main CBT Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Question Area */}
        <div className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          {paused ? (
            <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600">
                <Pause className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {examLang === 'hi' ? 'परीक्षा रुकी हुई है (Paused)' : 'Exam Paused'}
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                {examLang === 'hi'
                  ? 'प्रश्न छुपा दिए गए हैं। टाइमर दोबारा शुरू करने के लिए नीचे क्लिक करें।'
                  : 'Questions are hidden while paused. Click below to continue with your timer.'}
              </p>
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>{examLang === 'hi' ? 'परीक्षा जारी रखें' : 'Resume Exam'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Question Top Metadata Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold font-mono-num text-slate-900 dark:text-slate-100">
                    Q.{posInSection + 1}
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {' '}
                      / {allowedIndices.length}
                    </span>
                  </span>
                  <span className="rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    {currentQ.shiftLabel}
                  </span>
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {currentQ.chapter}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Prominent Real-Exam Mark Question Toggle Button */}
                  <button
                    type="button"
                    onClick={handleToggleMarkCurrent}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      isCurrentMarked
                        ? 'border-purple-600 bg-purple-600 text-white shadow-xs'
                        : 'border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950/50 dark:text-purple-300'
                    }`}
                  >
                    <Flag className={`h-3.5 w-3.5 ${isCurrentMarked ? 'fill-current' : ''}`} />
                    <span>
                      {isCurrentMarked
                        ? examLang === 'hi'
                          ? 'मार्क किया गया'
                          : 'Marked'
                        : examLang === 'hi'
                        ? 'मार्क प्रश्न'
                        : 'Mark Question'}
                    </span>
                  </button>

                  <div
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 font-mono-num text-[11px] font-bold ${
                      isSlowOnCurrent
                        ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                    title={
                      examLang === 'hi'
                        ? 'इस प्रश्न पर बिताया समय'
                        : 'Time spent on this question'
                    }
                  >
                    <Timer className="h-3.5 w-3.5" />
                    <span>{currentSpent}s</span>
                    <span className="text-[10px] font-normal opacity-70">/ {idealQTime}s</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(currentQ.id)}
                    title={examLang === 'hi' ? 'बुकमार्क करें' : 'Bookmark question'}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer ${
                      isBookmarked
                        ? 'border-amber-400 bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                        : 'border-slate-200 bg-white text-slate-400 hover:text-amber-500 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Question Body */}
              <div className="p-5 sm:p-7">
                {isCurrentMarked && (
                  <div className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-purple-100 dark:bg-purple-950/60 px-2.5 py-1 text-[11px] font-bold text-purple-800 dark:text-purple-200">
                    <Flag className="h-3 w-3 fill-current" />
                    <span>
                      {typeof answers[currentQ.id] === 'number'
                        ? examLang === 'hi'
                          ? 'उत्तरित और रिव्यू के लिए मार्क (अंक गिने जाएँगे)'
                          : 'Answered & Marked for Review (will be evaluated)'
                        : examLang === 'hi'
                        ? 'रिव्यू के लिए मार्क किया गया'
                        : 'Marked for Review'}
                    </span>
                  </div>
                )}

                <p className="text-base sm:text-lg font-semibold leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-line">
                  {qText}
                </p>

                {/* Options */}
                <div className="mt-6 space-y-3">
                  {qOptions.map((optText, optIdx) => {
                    const selected = answers[currentQ.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => handleSelectOption(optIdx)}
                        className={`flex w-full items-center gap-3.5 rounded-xl border-2 p-3.5 sm:p-4 text-left transition cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50/80 dark:border-blue-500 dark:bg-blue-950/40 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-blue-600 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold transition ${
                            selected
                              ? 'bg-blue-700 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {OPTION_LETTERS[optIdx]}
                        </span>
                        <span className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100">
                          {optText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real-Exam CBT Bottom Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3.5 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleMarkAndNext}
                    className="flex items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100 dark:border-purple-700 dark:bg-purple-950/50 dark:text-purple-200 dark:hover:bg-purple-900/50 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>
                      {examLang === 'hi' ? 'मार्क & अगला' : 'Mark for Review & Next'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearResponse}
                    disabled={
                      answers[currentQ.id] === undefined || answers[currentQ.id] === null
                    }
                    className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>{examLang === 'hi' ? 'उत्तर साफ़ करें' : 'Clear Response'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isFirstInView) goToIndex(allowedIndices[posInSection - 1]);
                    }}
                    disabled={isFirstInView}
                    className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{examLang === 'hi' ? 'पिछला' : 'Prev'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAndNext}
                    className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs cursor-pointer ${
                      isLastInView && isSectionLockActive && !isLastSection
                        ? 'bg-indigo-700 hover:bg-indigo-800'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    <span>
                      {isLastInView
                        ? isSectionLockActive && !isLastSection && nextSection
                          ? examLang === 'hi'
                            ? `सेक्शन ${activeSection.letter} खत्म → ${nextSection.letter}`
                            : `Save & Finish Sec ${activeSection.letter}`
                          : examLang === 'hi'
                          ? 'सबमिट करें'
                          : 'Save & Submit'
                        : examLang === 'hi'
                        ? 'सेव & अगला'
                        : 'Save & Next'}
                    </span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right: Desktop Question Palette Sidebar */}
        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs max-h-[78vh] sticky top-20 overflow-hidden">
          {paletteContent}
        </aside>
      </div>

      {/* Mobile Palette Drawer */}
      {showPaletteDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs lg:hidden">
          <div className="flex h-full w-80 max-w-[90vw] flex-col bg-white dark:bg-slate-900 p-4 shadow-2xl">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setShowPaletteDrawer(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">{paletteContent}</div>
          </div>
        </div>
      )}

      {/* Confirm Lock Section & Jump to Next Section Modal */}
      {confirmSectionFinishOpen && nextSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
              <Lock className="h-5 w-5 shrink-0" />
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {examLang === 'hi'
                  ? `सेक्शन ${activeSection.letter} लॉक करके सेक्शन ${nextSection.letter} पर जाएँ?`
                  : `Lock Section ${activeSection.letter} & Go to Section ${nextSection.letter}?`}
              </h3>
            </div>
            <p className="mt-2 text-xs text-rose-700 dark:text-rose-300 font-semibold rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 p-2.5">
              {examLang === 'hi'
                ? `ध्यान दें: सेक्शन ${activeSection.letter} लॉक करने के बाद आप पूरा मॉक खत्म होने तक इसमें वापस नहीं आ सकते!`
                : `Warning: Once locked, you CANNOT return to Section ${activeSection.letter} until the entire mock is finished.`}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-center">
              <div>
                <p className="font-mono-num text-lg font-extrabold text-emerald-600">
                  {activeSection.answered}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {examLang === 'hi' ? 'उत्तरित' : 'Answered'}
                </p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-extrabold text-rose-500">
                  {activeSection.unanswered}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {examLang === 'hi' ? 'छूटे' : 'Unanswered'}
                </p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-extrabold text-purple-600">
                  {activeSection.marked}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {examLang === 'hi' ? 'मार्क' : 'Marked'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSectionFinishOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {examLang === 'hi' ? 'रुकें, हल करें' : 'Stay in Section'}
              </button>
              <button
                type="button"
                onClick={() => advanceToNextSection(false)}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-700 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-800 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {examLang === 'hi'
                    ? `लॉक करें और ${nextSection.letter} शुरू करें`
                    : `Lock & Start Sec ${nextSection.letter}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Final Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {examLang === 'hi'
                ? 'क्या आप पूरा मॉक टेस्ट सबमिट करना चाहते हैं?'
                : 'Submit Full Mock Test?'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {examLang === 'hi'
                ? 'सबमिट करने के बाद तुरंत स्कोरकार्ड, टाइम एनालिसिस और हर प्रश्न का AI समाधान खुलेगा।'
                : 'After submission, your scorecard, time analysis, and AI explanations will open immediately.'}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-center">
              <div>
                <p className="font-mono-num text-lg font-extrabold text-emerald-600">
                  {globalCounts.answered}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {examLang === 'hi' ? 'उत्तरित' : 'Answered'}
                </p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-extrabold text-rose-500">
                  {globalCounts.unanswered}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {examLang === 'hi' ? 'छूटे हुए' : 'Unanswered'}
                </p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-extrabold text-purple-600">
                  {globalCounts.marked}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {examLang === 'hi' ? 'मार्क' : 'Marked'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {examLang === 'hi' ? 'वापस जाएँ' : 'Keep Solving'}
              </button>
              <button
                type="button"
                onClick={finalizeSubmit}
                className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                {examLang === 'hi' ? 'हाँ, सबमिट करें' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Exit Confirmation Modal */}
      {confirmExitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {examLang === 'hi' ? 'बिना सेव किए बाहर निकलें?' : 'Exit without saving?'}
              </h3>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {examLang === 'hi'
                ? 'आपकी वर्तमान प्रोग्रेस सेव नहीं होगी।'
                : 'Your current answers and timer progress will be discarded.'}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {examLang === 'hi' ? 'रुकें' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={onExitWithoutSaving}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                {examLang === 'hi' ? 'बाहर जाएँ' : 'Exit Test'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
