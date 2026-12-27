import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookOpenCheck,
  Clock,
  Database,
  Eye,
  Filter,
  History,
  Layers,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import type { Language, UserProfile } from '../types';
import {
  buildMockQuestionsFromBank,
  getChaptersBySubject,
  MOCK_EXAM_PRESETS,
  MOCK_EXAMS,
  MOCK_SUBJECT_META,
  MOCK_YEARS,
  OFFICIAL_EXAM_PATTERNS,
  SSC_MOCK_QUESTION_BANK,
  type MockAiSolution,
  type MockAttempt,
  type MockDifficulty,
  type MockExamId,
  type MockExamPreset,
  type MockQuestion,
  type MockSubjectId,
  type MockYear,
  type VaultAssembleResponse,
  type VaultShiftSummary,
  type VaultStats,
} from '../data/sscMockBank';
import {
  analyzeMockAttempt,
  attachAiSolutionToAttempt,
  deleteMockAttempt,
  formatClockMMSS,
  loadBookmarkedQuestionIds,
  loadMockAttempts,
  loadSeenQuestionIds,
  markQuestionsSeen,
  resetSeenQuestionIds,
  saveOrUpdateAttempt,
  toggleBookmarkedQuestionId,
} from '../lib/mockStorage';
import { MockExamRoom, type ActiveExamSession } from './MockExamRoom';
import { MockAnalysisView } from './MockAnalysisView';
import { QuestionVaultPanel } from './QuestionVaultPanel';

type PlatformTab = 'builder' | 'vault' | 'history' | 'exam' | 'analysis';
type BuilderMode = 'full' | 'sectional' | 'chapter';

interface MockPlatformViewProps {
  lang: Language;
  userProfile?: UserProfile | null;
  onExamActiveChange?: (active: boolean) => void;
}

const ALL_SUBJECTS: MockSubjectId[] = ['reasoning', 'gk', 'maths', 'english'];
const ALL_EXAMS: MockExamId[] = ['CGL', 'CHSL', 'MTS', 'CPO'];

export const MockPlatformView: React.FC<MockPlatformViewProps> = ({
  lang,
  onExamActiveChange,
}) => {
  const [tab, setTab] = useState<PlatformTab>('builder');
  const [builderMode, setBuilderMode] = useState<BuilderMode>('full');
  const [attempts, setAttempts] = useState<MockAttempt[]>(() => loadMockAttempts());
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => loadBookmarkedQuestionIds());
  const [seenIds, setSeenIds] = useState<string[]>(() => loadSeenQuestionIds());
  const [vaultStats, setVaultStats] = useState<VaultStats | null>(null);
  const [assembling, setAssembling] = useState(false);

  // Builder filters
  const [selectedExams, setSelectedExams] = useState<MockExamId[]>(['CGL', 'CHSL', 'MTS', 'CPO']);
  const [selectedYears, setSelectedYears] = useState<MockYear[]>([2023, 2024, 2025, 2026]);
  const [selectedSubjects, setSelectedSubjects] = useState<MockSubjectId[]>(ALL_SUBJECTS);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState<number>(25);
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [negativeMarkingOn, setNegativeMarkingOn] = useState<boolean>(true);
  const [sectionLockOn, setSectionLockOn] = useState<boolean>(true);
  const [includeFigures, setIncludeFigures] = useState<boolean>(false);
  const [examMarkingRef, setExamMarkingRef] = useState<MockExamId>('CGL');

  // AI Fresh Mock options
  const [aiCount, setAiCount] = useState<number>(8);
  const [aiDifficulty, setAiDifficulty] = useState<MockDifficulty | 'mixed'>('mixed');
  const [aiYearStyle, setAiYearStyle] = useState<MockYear>(2025);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [builderNotice, setBuilderNotice] = useState<string | null>(null);

  // Active exam & analysis states
  const [activeSession, setActiveSession] = useState<ActiveExamSession | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Notify App.tsx when live mock exam starts/ends for true full-screen isolation
  useEffect(() => {
    const isLiveExam = tab === 'exam' && Boolean(activeSession);
    onExamActiveChange?.(isLiveExam);
    return () => {
      onExamActiveChange?.(false);
    };
  }, [activeSession, onExamActiveChange, tab]);

  // Fetch live persistent Question Vault stats
  useEffect(() => {
    let cancelled = false;
    fetch('/api/mock/vault/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: VaultStats | null) => {
        if (!cancelled && data) setVaultStats(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const chaptersBySubject = useMemo(
    () => vaultStats?.chaptersBySubject ?? getChaptersBySubject(),
    [vaultStats]
  );

  const activePattern = OFFICIAL_EXAM_PATTERNS[examMarkingRef];

  const exactTargetCount = useMemo(() => {
    if (builderMode === 'full') return activePattern.fullTotalQuestions;
    if (builderMode === 'sectional') {
      return selectedSubjects.reduce(
        (sum, s) => sum + (activePattern.sectionQuestionCount[s] || 25),
        0
      );
    }
    return questionCount;
  }, [activePattern, builderMode, questionCount, selectedSubjects]);

  const matchedPoolCount = useMemo(() => {
    if (vaultStats) {
      return selectedSubjects.reduce(
        (sum, s) =>
          sum + (includeFigures ? vaultStats.bySubject[s] || 0 : vaultStats.textOnlyBySubject[s] || 0),
        0
      );
    }
    const examSet = new Set(selectedExams);
    const yearSet = new Set(selectedYears);
    const subjectSet = new Set(selectedSubjects);
    const chapterSet = new Set(selectedChapters);
    return SSC_MOCK_QUESTION_BANK.filter((q) => {
      if (examSet.size > 0 && !examSet.has(q.exam)) return false;
      if (yearSet.size > 0 && !yearSet.has(q.year)) return false;
      if (subjectSet.size > 0 && !subjectSet.has(q.subject)) return false;
      if (chapterSet.size > 0 && !chapterSet.has(q.chapter)) return false;
      return true;
    }).length;
  }, [includeFigures, selectedChapters, selectedExams, selectedSubjects, selectedYears, vaultStats]);

  const activeAttempt = useMemo(
    () => attempts.find((a) => a.id === activeAttemptId) || null,
    [attempts, activeAttemptId]
  );

  const bookmarkedQuestions = useMemo(() => {
    const idSet = new Set(bookmarkedIds);
    const seen = new Set<string>();
    const result: MockQuestion[] = [];
    for (const q of SSC_MOCK_QUESTION_BANK) {
      if (idSet.has(q.id) && !seen.has(q.id)) {
        seen.add(q.id);
        result.push(q);
      }
    }
    for (const att of attempts) {
      for (const q of att.questions) {
        if (idSet.has(q.id) && !seen.has(q.id)) {
          seen.add(q.id);
          result.push(q);
        }
      }
    }
    return result;
  }, [bookmarkedIds, attempts]);

  const toggleItem = <T,>(arr: T[], item: T, minOne = true): T[] => {
    if (arr.includes(item)) {
      if (minOne && arr.length === 1) return arr;
      return arr.filter((x) => x !== item);
    }
    return [...arr, item];
  };

  const handleSelectMode = (mode: BuilderMode) => {
    setBuilderMode(mode);
    setBuilderNotice(null);
    const pat = OFFICIAL_EXAM_PATTERNS[examMarkingRef];
    if (mode === 'full') {
      setSelectedSubjects(pat.sectionOrder);
      setSelectedChapters([]);
      setQuestionCount(pat.fullTotalQuestions);
      setDurationMinutes(pat.fullTotalMinutes);
    } else if (mode === 'sectional') {
      const firstSubj = selectedSubjects[0] || pat.sectionOrder[0];
      setSelectedSubjects([firstSubj]);
      setSelectedChapters([]);
      setQuestionCount(pat.sectionQuestionCount[firstSubj]);
      setDurationMinutes(pat.sectionDurationMinutes[firstSubj]);
    } else {
      setQuestionCount(20);
      setDurationMinutes(15);
    }
  };

  const assembleAndLaunchFromVault = async (opts: {
    exam: MockExamId;
    mode: 'full' | 'sectional' | 'chapter' | 'shift';
    title: string;
    exams?: MockExamId[];
    years?: MockYear[];
    subjects?: MockSubjectId[];
    chapters?: string[];
    shiftId?: string;
    customCount?: number;
    positiveMark: number;
    negativeMark: number;
  }) => {
    setAssembling(true);
    setBuilderNotice(null);
    setAiError(null);
    try {
      const res = await fetch('/api/mock/vault/assemble', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam: opts.exam,
          mode: opts.mode,
          exams: opts.exams,
          years: opts.years,
          subjects: opts.subjects,
          chapters: opts.chapters,
          shiftId: opts.shiftId,
          includeFigures,
          excludeIds: seenIds,
          allowRepeatFallback: true,
          customCount: opts.customCount,
        }),
      });
      if (!res.ok) throw new Error('Vault assembly failed.');
      const data = (await res.json()) as VaultAssembleResponse;
      if (!data.questions || data.questions.length === 0) {
        setBuilderNotice(
          lang === 'hi'
            ? 'इस फ़िल्टर में कोई प्रश्न उपलब्ध नहीं है। Question Vault टैब में PDF अपलोड करें या AI से प्रश्न जोड़ें।'
            : 'No questions matched in Vault. Import your SSC PDF or expand with AI inside the Question Vault tab.'
        );
        return;
      }

      // Track seen questions so next mock skips already-attempted items
      const nextSeen = markQuestionsSeen(data.questions.map((q) => q.id));
      setSeenIds(nextSeen);

      const uniqueSections = new Set(data.questions.map((q) => q.subject)).size;
      const useLock =
        sectionLockOn &&
        (opts.mode === 'full' || opts.mode === 'shift' || opts.mode === 'sectional') &&
        uniqueSections > 1;
      const pat = data.pattern || OFFICIAL_EXAM_PATTERNS[opts.exam];
      const totalSecDur = Array.from(new Set(data.questions.map((q) => q.subject))).reduce(
        (sum, s) => sum + (data.sectionDurationsSeconds?.[s] || pat.defaultSectionLockMinutes * 60),
        0
      );
      const singleSecDur =
        data.questions.length > 0 && uniqueSections === 1
          ? data.sectionDurationsSeconds?.[data.questions[0].subject] ||
            pat.defaultSectionLockMinutes * 60
          : Math.max(5, durationMinutes) * 60;

      setActiveSession({
        id: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `${opts.title} (${data.questions.length}/${data.targetCount}Q)`,
        exam: opts.exam,
        mode: opts.mode,
        positiveMark: opts.positiveMark,
        negativeMark: negativeMarkingOn ? opts.negativeMark : 0,
        allottedSeconds: useLock ? totalSecDur : singleSecDur,
        sectionLockEnabled: useLock,
        sectionDurationSeconds: pat.defaultSectionLockMinutes * 60,
        sectionDurationsMap: data.sectionDurationsSeconds,
        questions: data.questions,
      });
      setTab('exam');
    } catch {
      // Graceful fallback to local curated seed bank if API unreachable
      const fallbackQs = buildMockQuestionsFromBank({
        exams: opts.exams || [opts.exam],
        years: opts.years || MOCK_YEARS,
        subjects: opts.subjects || ALL_SUBJECTS,
        chapters: opts.chapters || [],
        maxCount: opts.customCount || OFFICIAL_EXAM_PATTERNS[opts.exam].fullTotalQuestions,
        balancedBySubject: opts.mode === 'full',
      });
      if (fallbackQs.length === 0) {
        setBuilderNotice('Vault server unavailable. Please retry in a moment.');
        return;
      }
      const pat = OFFICIAL_EXAM_PATTERNS[opts.exam];
      const uniqueSections = new Set(fallbackQs.map((q) => q.subject)).size;
      const useLock = sectionLockOn && uniqueSections > 1;
      setActiveSession({
        id: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `${opts.title} (${fallbackQs.length}Q)`,
        exam: opts.exam,
        mode: opts.mode,
        positiveMark: opts.positiveMark,
        negativeMark: negativeMarkingOn ? opts.negativeMark : 0,
        allottedSeconds: useLock ? uniqueSections * pat.defaultSectionLockMinutes * 60 : durationMinutes * 60,
        sectionLockEnabled: useLock,
        sectionDurationSeconds: pat.defaultSectionLockMinutes * 60,
        questions: fallbackQs,
      });
      setTab('exam');
    } finally {
      setAssembling(false);
    }
  };

  const launchPresetMock = (preset: MockExamPreset) => {
    const pat = OFFICIAL_EXAM_PATTERNS[preset.exam];
    void assembleAndLaunchFromVault({
      exam: preset.exam,
      mode: 'full',
      title: lang === 'hi' ? preset.titleHi : preset.titleEn,
      exams: [preset.exam],
      years: selectedYears.length > 0 ? selectedYears : MOCK_YEARS,
      subjects: pat.sectionOrder,
      positiveMark: pat.positiveMark,
      negativeMark: pat.negativeMark,
    });
  };

  const handleStartShiftPaper = (shift: VaultShiftSummary) => {
    const pat = OFFICIAL_EXAM_PATTERNS[shift.exam];
    void assembleAndLaunchFromVault({
      exam: shift.exam,
      mode: 'shift',
      shiftId: shift.shiftId,
      title: `${shift.exam} · ${shift.label}`,
      positiveMark: pat.positiveMark,
      negativeMark: pat.negativeMark,
    });
  };

  const handleStartCustomMock = () => {
    const pat = OFFICIAL_EXAM_PATTERNS[examMarkingRef];
    const modeLabel =
      builderMode === 'full'
        ? lang === 'hi'
          ? 'फुल एग्जाम पैटर्न मॉक'
          : 'Full Exam Pattern Mock'
        : builderMode === 'sectional'
        ? lang === 'hi'
          ? 'सेक्शनल टेस्ट'
          : 'Sectional Test'
        : lang === 'hi'
        ? 'चैप्टर-वाइज़ मॉक'
        : 'Chapter Test';

    void assembleAndLaunchFromVault({
      exam: examMarkingRef,
      mode: builderMode,
      title: `${pat.label} · ${modeLabel}`,
      exams: selectedExams,
      years: selectedYears,
      subjects: builderMode === 'full' ? pat.sectionOrder : selectedSubjects,
      chapters: selectedChapters,
      customCount: builderMode === 'chapter' ? questionCount : undefined,
      positiveMark: pat.positiveMark,
      negativeMark: pat.negativeMark,
    });
  };

  const handleGenerateAiMock = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    setBuilderNotice(null);
    try {
      const resp = await fetch('/api/mock/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam: examMarkingRef,
          yearStyle: aiYearStyle,
          subjects: selectedSubjects,
          chapters: selectedChapters,
          count: aiCount,
          difficulty: aiDifficulty,
          language: lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Failed to generate AI mock.');
      }
      const generated: MockQuestion[] = Array.isArray(data.questions) ? data.questions : [];
      if (generated.length === 0) {
        throw new Error('AI returned an empty question list.');
      }
      const examMeta = MOCK_EXAMS.find((e) => e.id === examMarkingRef) || MOCK_EXAMS[0];
      const uniqueSections = new Set(generated.map((q) => q.subject)).size;
      const useLock = sectionLockOn && uniqueSections > 1;
      const perSecMinutes = 15;
      const recommendedMins = Math.max(5, Math.ceil(generated.length * 0.85));

      setActiveSession({
        id: `ai-mock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `AI ${examMeta.label} ${aiYearStyle} Mock (${generated.length}Q)`,
        exam: examMeta.id,
        mode: 'ai-fresh',
        positiveMark: examMeta.positiveMark,
        negativeMark: negativeMarkingOn ? examMeta.negativeMark : 0,
        allottedSeconds: useLock ? uniqueSections * perSecMinutes * 60 : recommendedMins * 60,
        sectionLockEnabled: useLock,
        sectionDurationSeconds: perSecMinutes * 60,
        questions: generated,
      });
      setTab('exam');
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'AI मॉक बनाने में समस्या आई।');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitAttempt = (attempt: MockAttempt) => {
    const next = saveOrUpdateAttempt(attempt);
    setAttempts(next);
    setActiveAttemptId(attempt.id);
    setActiveSession(null);
    setTab('analysis');
  };

  const handleSaveAiSolution = (attemptId: string, questionId: string, sol: MockAiSolution) => {
    const next = attachAiSolutionToAttempt(attemptId, questionId, sol);
    setAttempts(next);
  };

  const handleToggleBookmark = (questionId: string) => {
    const next = toggleBookmarkedQuestionId(questionId);
    setBookmarkedIds(next);
  };

  const handleDeleteAttempt = (attemptId: string) => {
    const next = deleteMockAttempt(attemptId);
    setAttempts(next);
    if (activeAttemptId === attemptId) {
      setActiveAttemptId(null);
      setTab('history');
    }
    setDeleteConfirmId(null);
  };

  const handlePracticeWeakChapters = (chapters: string[], subjects: MockSubjectId[]) => {
    setBuilderMode('chapter');
    setSelectedExams(ALL_EXAMS);
    setSelectedYears(MOCK_YEARS);
    setSelectedSubjects(subjects.length > 0 ? subjects : ALL_SUBJECTS);
    setSelectedChapters(chapters);
    setQuestionCount(Math.min(20, Math.max(8, chapters.length * 3)));
    setDurationMinutes(12);
    setTab('builder');
  };

  const handleRetakeMock = (attempt: MockAttempt) => {
    const uniqueSections = new Set(attempt.questions.map((q) => q.subject)).size;
    const useLock = sectionLockOn && (attempt.mode === 'full' || attempt.mode === 'ai-fresh') && uniqueSections > 1;
    const perSecMinutes = 15;
    setActiveSession({
      id: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${attempt.title}`,
      exam: attempt.exam,
      mode: attempt.mode,
      positiveMark: attempt.positiveMark,
      negativeMark: attempt.negativeMark,
      allottedSeconds: useLock ? uniqueSections * perSecMinutes * 60 : attempt.allottedSeconds,
      sectionLockEnabled: useLock,
      sectionDurationSeconds: perSecMinutes * 60,
      questions: attempt.questions,
    });
    setTab('exam');
  };

  // Summary metrics across attempt history
  const overallStats = useMemo(() => {
    if (attempts.length === 0) return { count: 0, avgAcc: 0, bestScorePct: 0 };
    let sumAcc = 0;
    let bestPct = 0;
    for (const a of attempts) {
      const an = analyzeMockAttempt(a);
      sumAcc += an.accuracy;
      if (an.scorePercent > bestPct) bestPct = an.scorePercent;
    }
    return {
      count: attempts.length,
      avgAcc: Math.round(sumAcc / attempts.length),
      bestScorePct: bestPct,
    };
  }, [attempts]);

  if (tab === 'exam' && activeSession) {
    return (
      <MockExamRoom
        lang={lang}
        session={activeSession}
        onSubmitAttempt={handleSubmitAttempt}
        onExitWithoutSaving={() => {
          setActiveSession(null);
          setTab('builder');
        }}
        bookmarkedIds={bookmarkedIds}
        onToggleBookmark={handleToggleBookmark}
      />
    );
  }

  if (tab === 'analysis' && activeAttempt) {
    return (
      <MockAnalysisView
        lang={lang}
        attempt={activeAttempt}
        bookmarkedIds={bookmarkedIds}
        onToggleBookmark={handleToggleBookmark}
        onSaveAiSolution={handleSaveAiSolution}
        onBackToBuilder={() => setTab('builder')}
        onPracticeWeakChapters={handlePracticeWeakChapters}
        onRetakeMock={handleRetakeMock}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Hero Header */}
      <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/70 bg-gradient-to-br from-blue-700 via-indigo-700 to-slate-900 p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold tracking-wide text-blue-100">
              <BookOpenCheck className="h-3.5 w-3.5" />
              <span>SSC CGL · CHSL · MTS · CPO · 2023–2026 PYQ</span>
            </div>
            <h1 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight">
              {lang === 'hi'
                ? 'रियल SSC CBT मॉक टेस्ट प्लेटफ़ॉर्म'
                : 'SSC Real-Exam CBT Mock Platform'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-blue-100/90 leading-relaxed">
              {lang === 'hi'
                ? '2023 से 2026 पैटर्न के PYQ से फुल, सेक्शनल या चैप्टर-वाइज़ टाइमर मॉक दें। तुरंत स्कोरकार्ड, समय प्रबंधन जांच और हर प्रश्न का AI स्टेप-बाय-स्टेप समाधान पाएँ।'
                : 'Practice 2023–2026 CGL, CHSL, MTS & CPO PYQs with full, sectional, or chapter-wise timed CBT mocks, deep time-taken diagnosis & per-question AI solutions.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-3.5 py-2 text-center">
              <p className="font-mono-num text-lg font-extrabold">
                {(vaultStats?.totalUnique ?? SSC_MOCK_QUESTION_BANK.length).toLocaleString()}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                {lang === 'hi' ? 'यूनिक वॉल्ट' : 'Vault PYQs'}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-3.5 py-2 text-center">
              <p className="font-mono-num text-lg font-extrabold">{overallStats.count}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                {lang === 'hi' ? 'मॉक दिए' : 'Attempts'}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-3.5 py-2 text-center">
              <p className="font-mono-num text-lg font-extrabold">{overallStats.avgAcc}%</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                {lang === 'hi' ? 'औसत सटीकता' : 'Accuracy'}
              </p>
            </div>
          </div>
        </div>

        {/* Sub-Navigation Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('builder')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'builder'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{lang === 'hi' ? 'मॉक बनाएँ और शुरू करें' : 'Create & Start Mock'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('vault')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'vault'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>
              {lang === 'hi' ? 'प्रश्न वॉल्ट / PDF' : 'Question Vault'} (
              {(vaultStats?.totalUnique ?? SSC_MOCK_QUESTION_BANK.length).toLocaleString()})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'history'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>
              {lang === 'hi' ? 'हिस्ट्री व एनालिसिस' : 'Attempts & Saved'} ({attempts.length})
            </span>
          </button>
        </div>
      </div>

      {tab === 'builder' && (
        <div className="space-y-5">
          {/* Quick Full-Length Exam Presets (Latest CGL / CHSL / MTS / CPO Style) */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                {lang === 'hi'
                  ? 'त्वरित लेटेस्ट पैटर्न फुल मॉक (One-Click CBT)'
                  : 'Quick Full-Length Exam Presets'}
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'hi' ? 'असली नेगेटिव मार्किंग के साथ' : 'Real negative marking & timer'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              {MOCK_EXAM_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs transition hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[11px] font-extrabold text-blue-700 dark:text-blue-300">
                        {preset.exam}
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        +{preset.positiveMark} / −{preset.negativeMark}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {lang === 'hi' ? preset.titleHi : preset.titleEn}
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'hi' ? preset.subtitleHi : preset.subtitleEn}
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1 rounded bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                      <Lock className="h-2.5 w-2.5" />
                      {lang === 'hi' ? '15 मिनट / सेक्शन लॉक' : '15 min / Section Lock'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => launchPresetMock(preset)}
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-800 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{lang === 'hi' ? 'शुरू करें' : 'Start Mock'}</span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Custom Mock Generator (Full / Sectional / Chapter-Topic Wise) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {lang === 'hi' ? 'कस्टम मॉक बिल्डर (चैप्टर व वर्ष चुनें)' : 'Custom Mock Test Builder'}
                  </h2>
                </div>
                <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono-num text-xs font-bold text-slate-700 dark:text-slate-200">
                  {matchedPoolCount} {lang === 'hi' ? 'प्रश्न उपलब्ध' : 'PYQs matched'}
                </span>
              </div>

              {/* Mode Selector */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['full', lang === 'hi' ? 'फुल मॉक' : 'Full Exam'],
                    ['sectional', lang === 'hi' ? 'सेक्शनल टेस्ट' : 'Sectional'],
                    ['chapter', lang === 'hi' ? 'चैप्टर / टॉपिक' : 'Chapter-Wise'],
                  ] as Array<[BuilderMode, string]>
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMode(m)}
                    className={`rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${
                      builderMode === m
                        ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Exam & Year Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    {lang === 'hi' ? 'परीक्षा चुनें (Exams)' : 'Target Exams'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_EXAMS.map((ex) => {
                      const active = selectedExams.includes(ex);
                      return (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => setSelectedExams((prev) => toggleItem(prev, ex, true))}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-700'
                              : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                          }`}
                        >
                          {ex}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    {lang === 'hi' ? 'PYQ वर्ष (2023–2026)' : 'PYQ Years (2023–2026)'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MOCK_YEARS.map((yr) => {
                      const active = selectedYears.includes(yr);
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setSelectedYears((prev) => toggleItem(prev, yr, true))}
                          className={`rounded-lg border px-3 py-1.5 font-mono-num text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700'
                              : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Subject Selection */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  {lang === 'hi' ? 'विषय चुनें (Subjects)' : 'Select Subjects'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_SUBJECTS.map((subj) => {
                    const meta = MOCK_SUBJECT_META[subj];
                    const active = selectedSubjects.includes(subj);
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => {
                          if (builderMode === 'sectional') {
                            setSelectedSubjects([subj]);
                            setSelectedChapters([]);
                          } else {
                            setSelectedSubjects((prev) => toggleItem(prev, subj, true));
                          }
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? `${meta.accentBorder} ${meta.accentBg} ${meta.accentText}`
                            : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400'
                        }`}
                      >
                        {lang === 'hi' ? meta.shortHi : meta.shortEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Chapter Multi-Select */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'hi'
                      ? `चैप्टर चुनें (${selectedChapters.length === 0 ? 'सभी' : selectedChapters.length})`
                      : `Chapters (${selectedChapters.length === 0 ? 'All selected' : `${selectedChapters.length} chosen`})`}
                  </label>
                  {selectedChapters.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedChapters([])}
                      className="text-[11px] font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {lang === 'hi' ? 'सभी चुनें (Reset)' : 'Clear chapters'}
                    </button>
                  )}
                </div>
                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-3 space-y-3">
                  {selectedSubjects.map((subj) => {
                    const meta = MOCK_SUBJECT_META[subj];
                    const chs = chaptersBySubject[subj] || [];
                    return (
                      <div key={subj}>
                        <p className={`text-[11px] font-extrabold mb-1.5 ${meta.accentText}`}>
                          {lang === 'hi' ? meta.labelHi : meta.labelEn}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {chs.map((c) => {
                            const checked = selectedChapters.includes(c.chapter);
                            return (
                              <button
                                key={`${subj}-${c.chapter}`}
                                type="button"
                                onClick={() =>
                                  setSelectedChapters((prev) =>
                                    prev.includes(c.chapter)
                                      ? prev.filter((x) => x !== c.chapter)
                                      : [...prev, c.chapter]
                                  )
                                }
                                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                  checked
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                }`}
                              >
                                <span>{c.chapter}</span>
                                <span className={`font-mono-num text-[10px] ${checked ? 'text-blue-100' : 'text-slate-400'}`}>
                                  {c.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Count, Timer & Marking Scheme Controls */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'मार्किंग पैटर्न' : 'Marking'}
                  </label>
                  <select
                    value={examMarkingRef}
                    onChange={(e) => setExamMarkingRef(e.target.value as MockExamId)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    {MOCK_EXAMS.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.id} (+{ex.positiveMark}/−{ex.negativeMark})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'प्रश्न संख्या' : 'Questions'}: {questionCount}
                  </label>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    step={1}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full accent-blue-700 mt-2"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'टाइमर (मिनट)' : 'Timer (mins)'}: {durationMinutes}m
                  </label>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    step={1}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full accent-blue-700 mt-2"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setNegativeMarkingOn((v) => !v)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      negativeMarkingOn
                        ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {lang === 'hi' ? 'नेगेटिव मार्क' : 'Neg. Mark'}: {negativeMarkingOn ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* 15-Minute Strict Section Lock Banner Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Lock className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-400" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                      {lang === 'hi'
                        ? 'रियल एग्जाम सेक्शनल लॉक (15 मिनट / सेक्शन)'
                        : 'Real-Exam Section Lock (15 min / Section)'}
                    </p>
                    <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                      {lang === 'hi'
                        ? 'फुल मॉक में एक सेक्शन पूरा या 15 मिनट समाप्त होने पर अगला खुलेगा — पिछले सेक्शन में वापस नहीं जा सकते।'
                        : 'Auto-locks each section after 15 mins or early finish and moves to the next — no going back until submitted.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSectionLockOn((v) => !v)}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    sectionLockOn
                      ? 'border-indigo-700 bg-indigo-700 text-white'
                      : 'border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {sectionLockOn ? 'ON (15m)' : 'OFF'}
                </button>
              </div>

              {/* Non-Repeating Unseen & Diagram Toggle Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200 font-mono-num">
                    {lang === 'hi'
                      ? `देखे गए प्रश्न: ${seenIds.length} (पहले अनदेखे चुनेंगा)`
                      : `Seen: ${seenIds.length} · Non-repeating priority ON`}
                  </span>
                  {seenIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        resetSeenQuestionIds();
                        setSeenIds([]);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {lang === 'hi' ? 'रीसेट' : 'Reset'}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeFigures((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    !includeFigures
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}
                >
                  {includeFigures
                    ? lang === 'hi'
                      ? 'चित्र वाले प्रश्न: शामिल'
                      : 'Figures: Included'
                    : lang === 'hi'
                    ? 'केवल साफ टेक्स्ट प्रश्न (ON)'
                    : 'Text-Only Mode: ON'}
                </button>
              </div>

              {builderNotice && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{builderNotice}</span>
                </div>
              )}

              <button
                type="button"
                disabled={assembling}
                onClick={handleStartCustomMock}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {assembling ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                <span>
                  {assembling
                    ? lang === 'hi'
                      ? 'वॉल्ट से प्रश्न तैयार हो रहे हैं...'
                      : 'Assembling exact-pattern mock...'
                    : builderMode === 'full'
                    ? lang === 'hi'
                      ? `${activePattern.label} असली फुल मॉक शुरू करें (${exactTargetCount} प्रश्न · ${activePattern.defaultSectionLockMinutes}m/सेक्शन)`
                      : `Start Exact ${activePattern.label} Full Mock (${exactTargetCount} Qs · ${activePattern.defaultSectionLockMinutes}m/sec)`
                    : builderMode === 'sectional'
                    ? lang === 'hi'
                      ? `${activePattern.label} सेक्शनल टेस्ट शुरू करें (${exactTargetCount} प्रश्न)`
                      : `Start Exact ${activePattern.label} Sectional (${exactTargetCount} Qs)`
                    : lang === 'hi'
                    ? `चैप्टर मॉक शुरू करें (${exactTargetCount} प्रश्न · ${durationMinutes} मिनट)`
                    : `Start Chapter Mock (${exactTargetCount} Qs · ${durationMinutes}m)`}
                </span>
              </button>
            </div>

            {/* Right: AI Fresh Exam-Pattern Mock Generator Card */}
            <aside className="lg:col-span-4 rounded-2xl border border-violet-200 dark:border-violet-800/70 bg-gradient-to-br from-violet-50 via-white to-indigo-50/70 dark:from-violet-950/40 dark:via-slate-900 dark:to-indigo-950/30 p-5 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-xs">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {lang === 'hi' ? 'AI नया मॉक जनरेटर' : 'AI Fresh Mock Generator'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {lang === 'hi'
                      ? 'बिल्कुल नए 2023–2026 परीक्षा पैटर्न प्रश्न तुरंत बनाएँ और लाइव टेस्ट दें।'
                      : 'Generate unlimited fresh exam-pattern questions for your chosen subjects & chapters.'}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'hi' ? 'पैटर्न वर्ष' : 'Year Pattern'}
                    </label>
                    <select
                      value={aiYearStyle}
                      onChange={(e) => setAiYearStyle(Number(e.target.value) as MockYear)}
                      className="w-full rounded-xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-800 px-3 py-2 font-bold text-slate-800 dark:text-slate-100"
                    >
                      {MOCK_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {examMarkingRef} {y} Pattern
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'hi' ? 'कठिनाई स्तर' : 'Difficulty'}
                    </label>
                    <select
                      value={aiDifficulty}
                      onChange={(e) => setAiDifficulty(e.target.value as MockDifficulty | 'mixed')}
                      className="w-full rounded-xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-800 px-3 py-2 font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="mixed">{lang === 'hi' ? 'मिश्रित (Exam)' : 'Mixed (Exam)'}</option>
                      <option value="easy">{lang === 'hi' ? 'आसान' : 'Easy'}</option>
                      <option value="moderate">{lang === 'hi' ? 'मध्यम' : 'Moderate'}</option>
                      <option value="hard">{lang === 'hi' ? 'कठिन (Tier II)' : 'Hard (Tier II)'}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'AI प्रश्न संख्या' : 'Fresh Questions Count'}:{' '}
                    <span className="font-mono-num">{aiCount}</span>
                  </label>
                  <input
                    type="range"
                    min={4}
                    max={15}
                    step={1}
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                    className="w-full accent-violet-600"
                  />
                </div>

                <div className="rounded-xl bg-white/80 dark:bg-slate-800/60 border border-violet-100 dark:border-violet-800/60 p-3 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5 font-bold text-violet-700 dark:text-violet-300 mb-1">
                    <Layers className="h-3.5 w-3.5" />
                    <span>{lang === 'hi' ? 'चयनित दायरा' : 'Selected Scope'}</span>
                  </div>
                  <p>
                    {selectedSubjects.map((s) => (lang === 'hi' ? MOCK_SUBJECT_META[s].shortHi : MOCK_SUBJECT_META[s].shortEn)).join(', ')}
                    {selectedChapters.length > 0 ? ` · ${selectedChapters.slice(0, 3).join(', ')}${selectedChapters.length > 3 ? ` +${selectedChapters.length - 3}` : ''}` : ''}
                  </p>
                </div>
              </div>

              {aiError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={aiLoading}
                onClick={handleGenerateAiMock}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm transition hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                {aiLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {aiLoading
                    ? lang === 'hi'
                      ? 'AI पेपर बना रहा है...'
                      : 'Generating fresh paper...'
                    : lang === 'hi'
                    ? `नया AI मॉक बनाएँ और दें (${aiCount}Q)`
                    : `Generate & Start AI Mock (${aiCount}Q)`}
                </span>
              </button>
            </aside>
          </div>
        </div>
      )}

      {tab === 'vault' && (
        <QuestionVaultPanel
          lang={lang}
          stats={vaultStats}
          onStatsUpdated={setVaultStats}
          onStartShiftPaper={handleStartShiftPaper}
          includeFigures={includeFigures}
        />
      )}

      {tab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Attempts List */}
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
              {lang === 'hi' ? 'पिछले मॉक टेस्ट और स्कोरकार्ड' : 'Past Mock Attempts'}
            </h2>

            {attempts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
                <Trophy className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                  {lang === 'hi' ? 'अभी तक कोई मॉक टेस्ट नहीं दिया गया' : 'No mock attempts yet'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {lang === 'hi'
                    ? 'अपना पहला मॉक शुरू करें और स्कोर व टाइम एनालिसिस देखें।'
                    : 'Start your first mock to unlock detailed accuracy and time analytics.'}
                </p>
                <button
                  type="button"
                  onClick={() => setTab('builder')}
                  className="mt-4 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  {lang === 'hi' ? 'मॉक शुरू करें' : 'Create Mock'}
                </button>
              </div>
            ) : (
              attempts.map((att) => {
                const an = analyzeMockAttempt(att);
                return (
                  <div
                    key={att.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                            {att.exam}
                          </span>
                          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {att.title}
                          </h3>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {new Date(att.completedAt).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                              dateStyle: 'medium',
                            })}
                          </span>
                          <span className="flex items-center gap-1 font-mono-num">
                            <Clock className="h-3 w-3" /> {formatClockMMSS(att.totalTimeSeconds)}
                          </span>
                          <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                            {an.correct}✓
                          </span>
                          <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                            {an.wrong}✗
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="text-right mr-2">
                          <p className="font-mono-num text-sm font-extrabold text-slate-900 dark:text-slate-100">
                            {an.score}/{an.maxScore}
                          </p>
                          <p className="font-mono-num text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                            {an.accuracy}% acc
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveAttemptId(att.id);
                            setTab('analysis');
                          }}
                          className="flex items-center gap-1 rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{lang === 'hi' ? 'एनालिसिस' : 'Analyze'}</span>
                        </button>

                        {deleteConfirmId === att.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteAttempt(att.id)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              {lang === 'hi' ? 'हटाएँ' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-[11px] font-semibold cursor-pointer"
                            >
                              {lang === 'hi' ? 'नहीं' : 'No'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(att.id)}
                            aria-label="Delete attempt"
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bookmarked Questions */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <Bookmark className="h-4 w-4 text-amber-500 fill-current" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {lang === 'hi' ? 'बुकमार्क प्रश्न' : 'Bookmarked Questions'} ({bookmarkedQuestions.length})
              </h3>
            </div>
            {bookmarkedQuestions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {lang === 'hi'
                  ? 'कठिन प्रश्नों को मॉक या रिव्यू में बुकमार्क करें ताकि वे यहाँ रिवीज़न के लिए दिखें।'
                  : 'Bookmark tough questions during exams or review for quick revision here.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                {bookmarkedQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-blue-700 dark:text-blue-400">
                        {q.shiftLabel} · {q.chapter}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(q.id)}
                        className="text-amber-500 hover:text-slate-400 cursor-pointer"
                      >
                        <Bookmark className="h-3.5 w-3.5 fill-current" />
                      </button>
                    </div>
                    <p className="font-medium text-slate-800 dark:text-slate-100">
                      {lang === 'hi' ? q.questionHi || q.question : q.question}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {lang === 'hi' ? 'सही उत्तर: ' : 'Ans: '}
                      {(lang === 'hi' ? q.optionsHi || q.options : q.options)[q.correctIndex]}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
