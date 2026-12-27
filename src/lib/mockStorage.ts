import {
  MOCK_SUBJECT_META,
  type MockAiSolution,
  type MockAttempt,
  type MockQuestion,
  type MockSubjectId,
} from '../data/sscMockTypes';

const ATTEMPTS_KEY = 'lakshyastudy_mock_attempts_v1';
const BOOKMARKS_KEY = 'lakshyastudy_mock_bookmarks_v1';
const SEEN_KEY = 'lakshyastudy_seen_mock_qids_v1';

export function loadSeenQuestionIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markQuestionsSeen(questionIds: string[]): string[] {
  const existing = new Set(loadSeenQuestionIds());
  for (const id of questionIds) {
    if (typeof id === 'string' && id) existing.add(id);
  }
  const arr = Array.from(existing).slice(-12000);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(arr));
  } catch {
    // ignore quota errors
  }
  return arr;
}

export function resetSeenQuestionIds(): void {
  try {
    localStorage.removeItem(SEEN_KEY);
  } catch {
    // ignore
  }
}

export function loadMockAttempts(): MockAttempt[] {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMockAttempts(attempts: MockAttempt[]): void {
  try {
    // Keep up to 40 most recent attempts so storage stays crisp
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(attempts.slice(0, 40)));
  } catch {
    // ignore quota errors
  }
}

export function saveOrUpdateAttempt(attempt: MockAttempt): MockAttempt[] {
  const current = loadMockAttempts();
  const idx = current.findIndex((a) => a.id === attempt.id);
  const next =
    idx >= 0
      ? current.map((a, i) => (i === idx ? attempt : a))
      : [attempt, ...current];
  saveMockAttempts(next);
  return next;
}

export function deleteMockAttempt(attemptId: string): MockAttempt[] {
  const next = loadMockAttempts().filter((a) => a.id !== attemptId);
  saveMockAttempts(next);
  return next;
}

export function attachAiSolutionToAttempt(
  attemptId: string,
  questionId: string,
  solution: MockAiSolution
): MockAttempt[] {
  const current = loadMockAttempts();
  const next = current.map((a) => {
    if (a.id !== attemptId) return a;
    return {
      ...a,
      aiSolutions: {
        ...(a.aiSolutions || {}),
        [questionId]: solution,
      },
    };
  });
  saveMockAttempts(next);
  return next;
}

export function loadBookmarkedQuestionIds(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleBookmarkedQuestionId(questionId: string): string[] {
  const current = loadBookmarkedQuestionIds();
  const next = current.includes(questionId)
    ? current.filter((id) => id !== questionId)
    : [questionId, ...current];
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export type MistakeBucket =
  | 'fastCorrect'
  | 'slowCorrect'
  | 'sillyWrong'
  | 'timeSinkWrong'
  | 'skipped';

export interface QuestionEval {
  question: MockQuestion;
  selectedIndex: number | null;
  status: 'correct' | 'wrong' | 'skipped';
  isMarked: boolean;
  timeSeconds: number;
  idealSeconds: number;
  bucket: MistakeBucket;
  marksDelta: number;
}

export interface SubjectBreakdown {
  subject: MockSubjectId;
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  maxScore: number;
  accuracy: number;
  totalSeconds: number;
  avgSeconds: number;
  idealSeconds: number;
}

export interface ChapterWeakness {
  subject: MockSubjectId;
  chapter: string;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracy: number;
  avgSeconds: number;
}

export interface AttemptAnalytics {
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  maxScore: number;
  scorePercent: number;
  accuracy: number;
  avgTimePerQuestion: number;
  estimatedPercentile: number;
  buckets: Record<MistakeBucket, number>;
  subjectBreakdown: SubjectBreakdown[];
  weakChapters: ChapterWeakness[];
  evaluations: QuestionEval[];
}

export function analyzeMockAttempt(attempt: MockAttempt): AttemptAnalytics {
  const markedSet = new Set(attempt.markedIds || []);
  const evaluations: QuestionEval[] = [];

  const buckets: Record<MistakeBucket, number> = {
    fastCorrect: 0,
    slowCorrect: 0,
    sillyWrong: 0,
    timeSinkWrong: 0,
    skipped: 0,
  };

  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  let totalTrackedSeconds = 0;

  const subjectAcc = new Map<
    MockSubjectId,
    {
      total: number;
      correct: number;
      wrong: number;
      skipped: number;
      totalSeconds: number;
    }
  >();

  const chapterAcc = new Map<
    string,
    {
      subject: MockSubjectId;
      chapter: string;
      total: number;
      correct: number;
      wrong: number;
      skipped: number;
      totalSeconds: number;
    }
  >();

  for (const q of attempt.questions) {
    const rawAns = attempt.answers[q.id];
    const selectedIndex =
      typeof rawAns === 'number' && rawAns >= 0 && rawAns <= 3 ? rawAns : null;
    const timeSeconds = Math.max(0, Math.round(attempt.timeSpentSeconds[q.id] || 0));
    const idealSeconds = MOCK_SUBJECT_META[q.subject]?.idealSeconds ?? 40;
    totalTrackedSeconds += timeSeconds;

    let status: 'correct' | 'wrong' | 'skipped' = 'skipped';
    let bucket: MistakeBucket = 'skipped';
    let marksDelta = 0;

    if (selectedIndex === null) {
      skipped++;
      status = 'skipped';
      bucket = 'skipped';
    } else if (selectedIndex === q.correctIndex) {
      correct++;
      status = 'correct';
      marksDelta = attempt.positiveMark;
      if (timeSeconds <= idealSeconds * 1.15) {
        bucket = 'fastCorrect';
      } else {
        bucket = 'slowCorrect';
      }
    } else {
      wrong++;
      status = 'wrong';
      marksDelta = -attempt.negativeMark;
      if (timeSeconds <= Math.max(15, idealSeconds * 0.5)) {
        bucket = 'sillyWrong';
      } else {
        bucket = 'timeSinkWrong';
      }
    }

    buckets[bucket]++;

    evaluations.push({
      question: q,
      selectedIndex,
      status,
      isMarked: markedSet.has(q.id),
      timeSeconds,
      idealSeconds,
      bucket,
      marksDelta,
    });

    const sRec = subjectAcc.get(q.subject) || {
      total: 0,
      correct: 0,
      wrong: 0,
      skipped: 0,
      totalSeconds: 0,
    };
    sRec.total++;
    if (status === 'correct') sRec.correct++;
    else if (status === 'wrong') sRec.wrong++;
    else sRec.skipped++;
    sRec.totalSeconds += timeSeconds;
    subjectAcc.set(q.subject, sRec);

    const chKey = `${q.subject}::${q.chapter}`;
    const cRec = chapterAcc.get(chKey) || {
      subject: q.subject,
      chapter: q.chapter,
      total: 0,
      correct: 0,
      wrong: 0,
      skipped: 0,
      totalSeconds: 0,
    };
    cRec.total++;
    if (status === 'correct') cRec.correct++;
    else if (status === 'wrong') cRec.wrong++;
    else cRec.skipped++;
    cRec.totalSeconds += timeSeconds;
    chapterAcc.set(chKey, cRec);
  }

  const totalQuestions = attempt.questions.length;
  const attempted = correct + wrong;
  const maxScore = round2(totalQuestions * attempt.positiveMark);
  const score = round2(correct * attempt.positiveMark - wrong * attempt.negativeMark);
  const scorePercent = maxScore > 0 ? Math.max(0, Math.round((score / maxScore) * 100)) : 0;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  const effectiveTotalTime = totalTrackedSeconds > 0 ? totalTrackedSeconds : attempt.totalTimeSeconds;
  const avgTimePerQuestion =
    totalQuestions > 0 ? Math.round(effectiveTotalTime / totalQuestions) : 0;

  // Simulated percentile band reflecting SSC score % + speed efficiency
  const speedRatio =
    attempt.allottedSeconds > 0
      ? Math.min(1, attempt.totalTimeSeconds / attempt.allottedSeconds)
      : 1;
  const speedBonus = accuracy >= 60 ? (1 - speedRatio) * 6 : 0;
  const estimatedPercentile = Math.max(
    5,
    Math.min(99.6, Number((Math.max(0, scorePercent) * 0.92 + speedBonus + (accuracy >= 80 ? 8 : 0)).toFixed(1)))
  );

  const subjectOrder: MockSubjectId[] = ['reasoning', 'gk', 'maths', 'english'];
  const subjectBreakdown: SubjectBreakdown[] = subjectOrder
    .filter((s) => subjectAcc.has(s))
    .map((subject) => {
      const r = subjectAcc.get(subject)!;
      const att = r.correct + r.wrong;
      return {
        subject,
        total: r.total,
        attempted: att,
        correct: r.correct,
        wrong: r.wrong,
        skipped: r.skipped,
        score: round2(r.correct * attempt.positiveMark - r.wrong * attempt.negativeMark),
        maxScore: round2(r.total * attempt.positiveMark),
        accuracy: att > 0 ? Math.round((r.correct / att) * 100) : 0,
        totalSeconds: r.totalSeconds,
        avgSeconds: r.total > 0 ? Math.round(r.totalSeconds / r.total) : 0,
        idealSeconds: MOCK_SUBJECT_META[subject].idealSeconds,
      };
    });

  const weakChapters: ChapterWeakness[] = Array.from(chapterAcc.values())
    .map((c) => {
      const att = c.correct + c.wrong;
      const acc = att > 0 ? Math.round((c.correct / att) * 100) : 0;
      return {
        subject: c.subject,
        chapter: c.chapter,
        total: c.total,
        correct: c.correct,
        wrong: c.wrong,
        skipped: c.skipped,
        accuracy: acc,
        avgSeconds: c.total > 0 ? Math.round(c.totalSeconds / c.total) : 0,
      };
    })
    .filter((c) => c.wrong > 0 || c.skipped > 0 || c.accuracy < 75)
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong)
    .slice(0, 8);

  return {
    totalQuestions,
    attempted,
    correct,
    wrong,
    skipped,
    score,
    maxScore,
    scorePercent,
    accuracy,
    avgTimePerQuestion,
    estimatedPercentile,
    buckets,
    subjectBreakdown,
    weakChapters,
    evaluations,
  };
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function formatClockMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
