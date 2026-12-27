import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  Lightbulb,
  Loader2,
  MinusCircle,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import type { Language } from '../types';
import {
  MOCK_SUBJECT_META,
  type MockAiSolution,
  type MockAttempt,
  type MockSubjectId,
} from '../data/sscMockTypes';
import {
  analyzeMockAttempt,
  formatClockMMSS,
  type MistakeBucket,
} from '../lib/mockStorage';

type ReviewFilter = 'all' | 'wrong' | 'skipped' | 'correct' | 'slow' | 'marked' | 'bookmarked';

interface MockAnalysisViewProps {
  lang: Language;
  attempt: MockAttempt;
  bookmarkedIds: string[];
  onToggleBookmark: (questionId: string) => void;
  onSaveAiSolution: (attemptId: string, questionId: string, sol: MockAiSolution) => void;
  onBackToBuilder: () => void;
  onPracticeWeakChapters: (chapters: string[], subjects: MockSubjectId[]) => void;
  onRetakeMock: (attempt: MockAttempt) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const MockAnalysisView: React.FC<MockAnalysisViewProps> = ({
  lang,
  attempt,
  bookmarkedIds,
  onToggleBookmark,
  onSaveAiSolution,
  onBackToBuilder,
  onPracticeWeakChapters,
  onRetakeMock,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | MockSubjectId>('all');
  const [loadingAiIds, setLoadingAiIds] = useState<Record<string, boolean>>({});
  const [aiErrors, setAiErrors] = useState<Record<string, string>>({});

  const analytics = useMemo(() => analyzeMockAttempt(attempt), [attempt]);

  const subjectChartData = useMemo(
    () =>
      analytics.subjectBreakdown.map((s) => ({
        name: lang === 'hi' ? MOCK_SUBJECT_META[s.subject].shortHi : MOCK_SUBJECT_META[s.subject].shortEn,
        accuracy: s.accuracy,
        avgSec: s.avgSeconds,
        idealSec: s.idealSeconds,
        color: MOCK_SUBJECT_META[s.subject].chartColor,
      })),
    [analytics.subjectBreakdown, lang]
  );

  const filteredEvaluations = useMemo(() => {
    const bmSet = new Set(bookmarkedIds);
    return analytics.evaluations.filter((ev) => {
      if (subjectFilter !== 'all' && ev.question.subject !== subjectFilter) return false;
      if (filter === 'wrong') return ev.status === 'wrong';
      if (filter === 'skipped') return ev.status === 'skipped';
      if (filter === 'correct') return ev.status === 'correct';
      if (filter === 'slow') return ev.timeSeconds > ev.idealSeconds;
      if (filter === 'marked') return ev.isMarked;
      if (filter === 'bookmarked') return bmSet.has(ev.question.id);
      return true;
    });
  }, [analytics.evaluations, filter, subjectFilter, bookmarkedIds]);

  const fetchAiExplanation = async (
    qId: string,
    payload: {
      question: string;
      options: string[];
      correctIndex: number;
      selectedIndex: number | null;
      subject: string;
      chapter: string;
      topic: string;
      exam: string;
      year: number;
      timeTakenSeconds: number;
    }
  ) => {
    if (loadingAiIds[qId]) return;
    setLoadingAiIds((prev) => ({ ...prev, [qId]: true }));
    setAiErrors((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });

    try {
      const resp = await fetch('/api/mock/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, language: lang }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Failed to fetch AI solution.');
      }
      const sol: MockAiSolution = {
        solution: String(data.solution || ''),
        shortcutTip: String(data.shortcutTip || ''),
        mistakeDiagnosis: String(data.mistakeDiagnosis || ''),
        conceptSummary: String(data.conceptSummary || ''),
        idealTimeSeconds: Number(data.idealTimeSeconds) || 40,
        generatedAt: new Date().toISOString(),
      };
      onSaveAiSolution(attempt.id, qId, sol);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'AI समाधान लाने में त्रुटि आई।';
      setAiErrors((prev) => ({ ...prev, [qId]: message }));
    } finally {
      setLoadingAiIds((prev) => ({ ...prev, [qId]: false }));
    }
  };

  const bucketBadge = (bucket: MistakeBucket) => {
    switch (bucket) {
      case 'fastCorrect':
        return {
          label: lang === 'hi' ? 'तेज़ व सही' : 'Fast & Correct',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        };
      case 'slowCorrect':
        return {
          label: lang === 'hi' ? 'सही पर धीमा' : 'Slow Correct',
          cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        };
      case 'sillyWrong':
        return {
          label: lang === 'hi' ? 'जल्दबाज़ी की गलती' : 'Silly Mistake',
          cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
        };
      case 'timeSinkWrong':
        return {
          label: lang === 'hi' ? 'समय लगा + गलत' : 'Time-Sink Trap',
          cls: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/70 dark:text-red-300 dark:border-red-800',
        };
      default:
        return {
          label: lang === 'hi' ? 'छोड़ा गया' : 'Skipped',
          cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToBuilder}
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-blue-700 px-2 py-0.5 text-[11px] font-bold text-white">
                {attempt.exam}
              </span>
              <h2 className="truncate text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {attempt.title}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {new Date(attempt.completedAt).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}{' '}
              · +{attempt.positiveMark} / −{attempt.negativeMark}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onRetakeMock(attempt)}
          className="flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3.5 py-2 text-xs font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{lang === 'hi' ? 'फिर से दें' : 'Retake Mock'}</span>
        </button>
      </div>

      {/* KPI Scorecard Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-blue-200 dark:border-blue-800/80 bg-gradient-to-br from-blue-600 to-indigo-700 p-4 text-white shadow-sm col-span-2 lg:col-span-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
            {lang === 'hi' ? 'कुल स्कोर' : 'Final Score'}
          </p>
          <p className="mt-1 font-mono-num text-2xl sm:text-3xl font-extrabold">
            {analytics.score}
            <span className="text-sm font-semibold text-blue-200"> / {analytics.maxScore}</span>
          </p>
          <p className="mt-1 text-xs font-medium text-blue-100">
            {analytics.scorePercent}% · {lang === 'hi' ? 'नेगेटिव के बाद' : 'after negative'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <Target className="h-4 w-4" />
            <span className="text-[11px] font-bold uppercase tracking-wider">
              {lang === 'hi' ? 'सटीकता' : 'Accuracy'}
            </span>
          </div>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {analytics.accuracy}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.attempted}/{analytics.totalQuestions} {lang === 'hi' ? 'हल किए' : 'attempted'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
            <TrendingUp className="h-4 w-4" />
            <span className="text-[11px] font-bold uppercase tracking-wider">
              {lang === 'hi' ? 'अनुमानित पर्सेंटाइल' : 'Est. Percentile'}
            </span>
          </div>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {analytics.estimatedPercentile}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'hi' ? 'स्पीड व सटीकता आधारित' : 'speed & accuracy band'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
            <Clock className="h-4 w-4" />
            <span className="text-[11px] font-bold uppercase tracking-wider">
              {lang === 'hi' ? 'लिया गया समय' : 'Time Taken'}
            </span>
          </div>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {formatClockMMSS(attempt.totalTimeSeconds)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.avgTimePerQuestion}s / {lang === 'hi' ? 'प्रश्न' : 'Q'} ·{' '}
            {formatClockMMSS(attempt.allottedSeconds)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs col-span-2 sm:col-span-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {lang === 'hi' ? 'उत्तर सारांश' : 'Breakdown'}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs font-bold font-mono-num">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> {analytics.correct}
            </span>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
              <XCircle className="h-3.5 w-3.5" /> {analytics.wrong}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <MinusCircle className="h-3.5 w-3.5" /> {analytics.skipped}
            </span>
          </div>
          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="bg-emerald-500"
              style={{ width: `${(analytics.correct / Math.max(1, analytics.totalQuestions)) * 100}%` }}
            />
            <div
              className="bg-rose-500"
              style={{ width: `${(analytics.wrong / Math.max(1, analytics.totalQuestions)) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Time & Mistake Evaluation Cards */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          {lang === 'hi' ? 'गलती और समय प्रबंधन विश्लेषण' : 'Mistake & Time-Taken Diagnosis'}
        </h3>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-2.5">
          {[
            {
              key: 'fastCorrect' as MistakeBucket,
              title: lang === 'hi' ? 'तेज़ व सही' : 'Fast & Correct',
              sub: lang === 'hi' ? 'ताकत (Strength)' : 'Ideal speed',
              cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
              filterTarget: 'correct' as ReviewFilter,
            },
            {
              key: 'slowCorrect' as MistakeBucket,
              title: lang === 'hi' ? 'सही पर धीमा' : 'Slow Correct',
              sub: lang === 'hi' ? 'शॉर्टकट चाहिए' : 'Needs shortcut',
              cls: 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
              filterTarget: 'slow' as ReviewFilter,
            },
            {
              key: 'sillyWrong' as MistakeBucket,
              title: lang === 'hi' ? 'जल्दबाज़ी की गलती' : 'Silly Mistakes',
              sub: lang === 'hi' ? 'जल्दी पढ़कर गलत' : 'Rushed errors',
              cls: 'border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300',
              filterTarget: 'wrong' as ReviewFilter,
            },
            {
              key: 'timeSinkWrong' as MistakeBucket,
              title: lang === 'hi' ? 'समय-खराब ट्रैप' : 'Time-Sink Traps',
              sub: lang === 'hi' ? 'ज़्यादा समय + गलत' : 'Overthought + wrong',
              cls: 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300',
              filterTarget: 'wrong' as ReviewFilter,
            },
            {
              key: 'skipped' as MistakeBucket,
              title: lang === 'hi' ? 'छोड़े गए' : 'Skipped',
              sub: lang === 'hi' ? 'रिवीज़न बाकी' : 'Needs revision',
              cls: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
              filterTarget: 'skipped' as ReviewFilter,
            },
          ].map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setFilter(card.filterTarget);
                document.getElementById('mock-review-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className={`rounded-xl border p-3 text-left transition hover:shadow-xs cursor-pointer ${card.cls}`}
            >
              <p className="font-mono-num text-xl font-extrabold">{analytics.buckets[card.key]}</p>
              <p className="mt-0.5 text-xs font-bold">{card.title}</p>
              <p className="text-[10px] opacity-80">{card.sub}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Charts: Subject Accuracy & Time Taken vs Ideal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'hi' ? 'विषयवार सटीकता (Subject Accuracy %)' : 'Subject-Wise Accuracy (%)'}
          </h3>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => [`${value}%`, lang === 'hi' ? 'सटीकता' : 'Accuracy']}
                  contentStyle={{ borderRadius: 12, fontSize: 12 }}
                />
                <Bar dataKey="accuracy" radius={[8, 8, 0, 0]} maxBarSize={52}>
                  {subjectChartData.map((entry, index) => (
                    <Cell key={`acc-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'hi' ? 'औसत समय बनाम आदर्श समय (सेकंड/प्रश्न)' : 'Avg Time vs Ideal Target (sec/Q)'}
          </h3>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="avgSec"
                  name={lang === 'hi' ? 'आपका औसत (s)' : 'Your Avg (s)'}
                  fill="#2563eb"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="idealSec"
                  name={lang === 'hi' ? 'आदर्श समय (s)' : 'Ideal (s)'}
                  fill="#94a3b8"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Weak Chapters Action Card */}
      {analytics.weakChapters.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                {lang === 'hi' ? 'कमज़ोर चैप्टर्स (जहाँ सुधार की ज़रूरत है)' : 'Weak Chapters to Revise'}
              </h3>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                {lang === 'hi'
                  ? 'इन चैप्टर्स का तुरंत एक कस्टम प्रैक्टिस मॉक बनाएँ।'
                  : 'Launch a focused chapter drill straight from your mistakes.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const chapters = analytics.weakChapters.map((c) => c.chapter);
                const subjects = Array.from(new Set(analytics.weakChapters.map((c) => c.subject)));
                onPracticeWeakChapters(chapters, subjects);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{lang === 'hi' ? 'कमज़ोर चैप्टर्स की प्रैक्टिस करें' : 'Practice Weak Chapters'}</span>
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {analytics.weakChapters.map((ch) => (
              <div
                key={`${ch.subject}-${ch.chapter}`}
                className="flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              >
                <span className="font-bold text-slate-800 dark:text-slate-100">{ch.chapter}</span>
                <span className="rounded bg-rose-100 dark:bg-rose-950/60 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-rose-700 dark:text-rose-300">
                  {ch.accuracy}%
                </span>
                <span className="font-mono-num text-[10px] text-slate-500">{ch.avgSeconds}s/Q</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Question-by-Question Review & AI Solution Panel */}
      <section id="mock-review-section" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {lang === 'hi'
                ? 'प्रत्येक प्रश्न का विश्लेषण और AI समाधान'
                : 'Question-by-Question Review & AI Solutions'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'hi'
                ? 'किसी भी प्रश्न के नीचे "AI समाधान पाएँ" पर क्लिक करके स्टेप-बाय-स्टेप ट्रिक और गलती का कारण देखें।'
                : 'Click "Get AI Solution" on any question for step-by-step shortcuts, time evaluation & mistake diagnosis.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', lang === 'hi' ? 'सभी' : 'All'],
                ['wrong', lang === 'hi' ? 'गलत' : 'Wrong'],
                ['skipped', lang === 'hi' ? 'छोड़े' : 'Skipped'],
                ['correct', lang === 'hi' ? 'सही' : 'Correct'],
                ['slow', lang === 'hi' ? 'धीमे' : 'Slow'],
                ['marked', lang === 'hi' ? 'रिव्यू' : 'Marked'],
                ['bookmarked', lang === 'hi' ? 'बुकमार्क' : 'Saved'],
              ] as Array<[ReviewFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                  filter === key
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {analytics.subjectBreakdown.length > 1 && (
            <div className="w-full flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  subjectFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {lang === 'hi' ? 'सभी विषय' : 'All Subjects'}
              </button>
              {analytics.subjectBreakdown.map((sb) => (
                <button
                  key={sb.subject}
                  type="button"
                  onClick={() => setSubjectFilter(sb.subject)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    subjectFilter === sb.subject
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {lang === 'hi' ? MOCK_SUBJECT_META[sb.subject].shortHi : MOCK_SUBJECT_META[sb.subject].shortEn}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredEvaluations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
            {lang === 'hi'
              ? 'इस फ़िल्टर में कोई प्रश्न नहीं है।'
              : 'No questions match this filter.'}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEvaluations.map((ev) => {
              const q = ev.question;
              const qNumber = attempt.questions.findIndex((item) => item.id === q.id) + 1;
              const qText = lang === 'hi' ? q.questionHi || q.question : q.question;
              const qOpts = lang === 'hi' ? q.optionsHi || q.options : q.options;
              const baseExp = lang === 'hi' ? q.explanationHi || q.explanation : q.explanation;
              const bucketInfo = bucketBadge(ev.bucket);
              const aiSol = attempt.aiSolutions?.[q.id];
              const isAiLoading = Boolean(loadingAiIds[q.id]);
              const aiErr = aiErrors[q.id];
              const isBm = bookmarkedIds.includes(q.id);

              return (
                <article
                  key={q.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs"
                >
                  {/* Top Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        Q.{qNumber}
                      </span>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${bucketInfo.cls}`}>
                        {bucketInfo.label}
                      </span>
                      <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {q.shiftLabel} · {q.chapter}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-lg px-2 py-0.5 font-mono-num text-xs font-bold ${
                          ev.marksDelta > 0
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : ev.marksDelta < 0
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {ev.marksDelta > 0 ? `+${ev.marksDelta}` : ev.marksDelta}
                      </span>
                      <span
                        className={`flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                          ev.timeSeconds > ev.idealSeconds
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <Clock className="h-3 w-3" /> {ev.timeSeconds}s / {ev.idealSeconds}s
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(q.id)}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer ${
                          isBm
                            ? 'border-amber-400 bg-amber-50 text-amber-600 dark:bg-amber-950/60'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isBm ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Question & Options */}
                  <p className="mt-3 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-pre-line">
                    {qText}
                  </p>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {qOpts.map((opt, idx) => {
                      const isCorrect = idx === q.correctIndex;
                      const isUserPick = idx === ev.selectedIndex;
                      let cls =
                        'border-slate-200 bg-slate-50/50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300';
                      if (isCorrect) {
                        cls =
                          'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-200 font-semibold';
                      } else if (isUserPick && !isCorrect) {
                        cls =
                          'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-600 dark:bg-rose-950/40 dark:text-rose-200 font-semibold';
                      }
                      return (
                        <div key={idx} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm ${cls}`}>
                          <span className="font-mono-num font-bold">{OPTION_LETTERS[idx]}.</span>
                          <span className="flex-1">{opt}</span>
                          {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                          {isUserPick && !isCorrect && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                        </div>
                      );
                    })}
                  </div>

                  {/* Built-in Quick Explanation */}
                  {baseExp && (
                    <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'hi' ? 'संक्षिप्त हल: ' : 'Quick Solution: '}
                      </span>
                      {baseExp}
                    </div>
                  )}

                  {/* AI Solution Trigger or Cached Result */}
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    {!aiSol && (
                      <button
                        type="button"
                        disabled={isAiLoading}
                        onClick={() =>
                          fetchAiExplanation(q.id, {
                            question: qText,
                            options: qOpts,
                            correctIndex: q.correctIndex,
                            selectedIndex: ev.selectedIndex,
                            subject: MOCK_SUBJECT_META[q.subject].labelEn,
                            chapter: q.chapter,
                            topic: q.topic,
                            exam: q.exam,
                            year: q.year,
                            timeTakenSeconds: ev.timeSeconds,
                          })
                        }
                        className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60 cursor-pointer"
                      >
                        {isAiLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isAiLoading
                            ? lang === 'hi'
                              ? 'AI समाधान बना रहा है...'
                              : 'Generating AI Solution...'
                            : lang === 'hi'
                            ? 'AI स्टेप-बाय-स्टेप समाधान व ट्रिक पाएँ'
                            : 'Get AI Step-by-Step Solution & Trick'}
                        </span>
                      </button>
                    )}

                    {aiErr && (
                      <div className="mt-2 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{aiErr}</span>
                      </div>
                    )}

                    {aiSol && (
                      <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-gradient-to-br from-violet-50/80 via-white to-indigo-50/60 dark:from-violet-950/40 dark:via-slate-900 dark:to-indigo-950/30 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                            <Sparkles className="h-4 w-4" />
                            <span className="text-xs font-extrabold uppercase tracking-wide">
                              {lang === 'hi' ? 'AI मेंटर समाधान' : 'AI Mentor Solution'}
                            </span>
                          </div>
                          <span className="rounded-md bg-violet-100 dark:bg-violet-900/60 px-2 py-0.5 font-mono-num text-[11px] font-bold text-violet-800 dark:text-violet-200">
                            {lang === 'hi' ? 'आदर्श समय' : 'Ideal Time'}: {aiSol.idealTimeSeconds}s
                          </span>
                        </div>

                        <div className="prose prose-sm dark:prose-invert max-w-none text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                            {aiSol.solution}
                          </ReactMarkdown>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div className="rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 p-2.5 text-xs">
                            <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300 mb-1">
                              <Lightbulb className="h-3.5 w-3.5" />
                              <span>{lang === 'hi' ? 'फास्ट शॉर्टकट ट्रिक' : 'Fast Shortcut Trick'}</span>
                            </div>
                            <p className="text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
                              {aiSol.shortcutTip}
                            </p>
                          </div>

                          <div className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50/80 dark:bg-rose-950/40 p-2.5 text-xs">
                            <div className="flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-300 mb-1">
                              <Clock className="h-3.5 w-3.5" />
                              <span>{lang === 'hi' ? 'गलती और समय विश्लेषण' : 'Mistake & Time Evaluation'}</span>
                            </div>
                            <p className="text-rose-950/90 dark:text-rose-100/90 leading-relaxed">
                              {aiSol.mistakeDiagnosis}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 p-2.5 text-xs text-blue-950 dark:text-blue-200">
                          <span className="font-bold">
                            {lang === 'hi' ? 'मुख्य सूत्र / नियम: ' : 'Core Concept: '}
                          </span>
                          {aiSol.conceptSummary}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
