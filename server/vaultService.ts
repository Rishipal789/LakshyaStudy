import fs from 'node:fs';
import path from 'node:path';
import { MATHS_AND_ENGLISH_BANK } from '../src/data/sscMockBankMathsEng.ts';
import { GK_AND_REASONING_BANK } from '../src/data/sscMockBankGkReas.ts';
import {
  OFFICIAL_EXAM_PATTERNS,
  type MockDifficulty,
  type MockExamId,
  type MockQuestion,
  type MockSubjectId,
  type MockYear,
  type VaultAssembleResponse,
  type VaultShiftSummary,
  type VaultStats,
} from '../src/data/sscMockTypes.ts';

const VAULT_DIR = path.resolve('data/vault');
const UPLOADED_FILE = path.join(VAULT_DIR, 'uploaded_questions.json');
const AI_EXPANDED_FILE = path.join(VAULT_DIR, 'ai_expanded_vault.json');
const SHIFTS_FILE = path.join(VAULT_DIR, 'shifts.json');
const BUNDLED_CGL26_FILE = path.join(VAULT_DIR, 'ssc_cgl_2026.json');

const VALID_EXAMS = new Set<MockExamId>(['CGL', 'CHSL', 'MTS', 'CPO']);
const VALID_SUBJECTS = new Set<MockSubjectId>(['reasoning', 'gk', 'maths', 'english']);
const VALID_YEARS = new Set<number>([2023, 2024, 2025, 2026]);

interface VaultState {
  initialized: boolean;
  uploadedQuestions: MockQuestion[];
  aiQuestions: MockQuestion[];
  bundledCgl26Questions: MockQuestion[];
  shifts: VaultShiftSummary[];
  allQuestions: MockQuestion[];
  dedupKeys: Set<string>;
  idSet: Set<string>;
}

const state: VaultState = {
  initialized: false,
  uploadedQuestions: [],
  aiQuestions: [],
  bundledCgl26Questions: [],
  shifts: [],
  allQuestions: [],
  dedupKeys: new Set(),
  idSet: new Set(),
};

function normalizeForDedup(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u0900-\u097F]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function makeDedupKey(q: Pick<MockQuestion, 'subject' | 'question' | 'options'>): string {
  const stem = normalizeForDedup(q.question);
  const opts = q.options
    .map((o) => normalizeForDedup(o))
    .sort()
    .join(',');
  return `${q.subject}|${stem}|${opts}`;
}

function isValidQuestion(raw: unknown): raw is MockQuestion {
  if (!raw || typeof raw !== 'object') return false;
  const q = raw as Partial<MockQuestion>;
  if (!q.id || typeof q.id !== 'string') return false;
  if (!q.exam || !VALID_EXAMS.has(q.exam)) return false;
  if (!q.subject || !VALID_SUBJECTS.has(q.subject)) return false;
  if (!q.question || typeof q.question !== 'string' || q.question.trim().length < 4) return false;
  if (!Array.isArray(q.options) || q.options.length !== 4) return false;
  if (q.options.some((o) => typeof o !== 'string' || !o.trim())) return false;
  if (typeof q.correctIndex !== 'number' || !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) {
    return false;
  }
  const lower = q.question.toLowerCase();
  if (lower.includes('generate 10 hard mcq') || lower.includes('with solution and description')) {
    return false;
  }
  return true;
}

function safeReadJsonArray<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn(`[vaultService] Failed to read ${filePath}:`, err);
    return [];
  }
}

function safeWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(VAULT_DIR, { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, filePath);
}

function sanitizeQuestion(q: MockQuestion, defaultSource: string): MockQuestion {
  const yearNum = Number(q.year);
  const safeYear: MockYear = VALID_YEARS.has(yearNum) ? (yearNum as MockYear) : 2026;
  const diff: MockDifficulty =
    q.difficulty === 'easy' || q.difficulty === 'hard' || q.difficulty === 'moderate'
      ? q.difficulty
      : 'moderate';
  const enOpts = q.options.map((o) => String(o).trim()) as [string, string, string, string];
  const hiOpts =
    Array.isArray(q.optionsHi) && q.optionsHi.length === 4
      ? (q.optionsHi.map((o, i) => String(o || enOpts[i]).trim()) as [string, string, string, string])
      : enOpts;
  const qText = String(q.question).trim();
  const qHiText = typeof q.questionHi === 'string' && q.questionHi.trim() ? q.questionHi.trim() : qText;

  return {
    id: String(q.id).trim(),
    exam: q.exam,
    year: safeYear,
    shiftId: q.shiftId ? String(q.shiftId).trim() : undefined,
    shiftLabel: String(q.shiftLabel || `${q.exam} ${safeYear} Vault`).trim(),
    qNumber: typeof q.qNumber === 'number' ? q.qNumber : undefined,
    subject: q.subject,
    chapter: String(q.chapter || 'Mixed Practice').trim().slice(0, 80),
    topic: String(q.topic || q.chapter || 'Mixed Practice').trim().slice(0, 80),
    difficulty: diff,
    question: qText,
    questionHi: qHiText,
    options: enOpts,
    optionsHi: hiOpts,
    correctIndex: q.correctIndex,
    explanation:
      typeof q.explanation === 'string' && q.explanation.trim()
        ? q.explanation.trim()
        : `Official Answer Key: Option (${['A', 'B', 'C', 'D'][q.correctIndex]}). Tap "AI Step-by-Step Solution" for full breakdown.`,
    explanationHi:
      typeof q.explanationHi === 'string' && q.explanationHi.trim()
        ? q.explanationHi.trim()
        : `उत्तर कुंजी: विकल्प (${['A', 'B', 'C', 'D'][q.correctIndex]})। विस्तृत हल के लिए "AI हल देखें" दबाएँ।`,
    isAiGenerated: Boolean(q.isAiGenerated),
    hasFigure: Boolean(q.hasFigure),
    pdfPage: typeof q.pdfPage === 'number' ? q.pdfPage : undefined,
    source: q.source || defaultSource,
  };
}

function rebuildIndexes(): void {
  state.allQuestions = [];
  state.dedupKeys = new Set();
  state.idSet = new Set();

  const register = (items: MockQuestion[], defaultSource: string) => {
    for (const raw of items) {
      if (!isValidQuestion(raw)) continue;
      const q = sanitizeQuestion(raw, defaultSource);
      const key = makeDedupKey(q);
      if (state.idSet.has(q.id) || state.dedupKeys.has(key)) continue;
      state.idSet.add(q.id);
      state.dedupKeys.add(key);
      state.allQuestions.push(q);
    }
  };

  // Prioritize official uploaded/bundled PDF questions first, then curated bank, then AI expanded
  register(state.bundledCgl26Questions, 'ssc-cgl-2026-official-pdf');
  register(state.uploadedQuestions, 'uploaded-pdf-vault');
  register([...MATHS_AND_ENGLISH_BANK, ...GK_AND_REASONING_BANK], 'curated-pyq-seed');
  register(state.aiQuestions, 'ai-expanded-vault');

  // Recompute shifts dynamically from questions carrying shiftId if shifts file is sparse
  const shiftMap = new Map<string, VaultShiftSummary>();
  for (const s of state.shifts) {
    shiftMap.set(s.shiftId, {
      ...s,
      totalQuestions: 0,
      textOnlyCount: 0,
      subjectCounts: { reasoning: 0, gk: 0, maths: 0, english: 0 },
    });
  }

  for (const q of state.allQuestions) {
    if (!q.shiftId) continue;
    let summary = shiftMap.get(q.shiftId);
    if (!summary) {
      const idxMatch = q.shiftId.match(/s(\d+)/i);
      const shiftNumMatch = q.shiftLabel.match(/Shift\s*(\d+)/i);
      summary = {
        shiftId: q.shiftId,
        shiftIndex: idxMatch ? Number(idxMatch[1]) : shiftMap.size + 1,
        shiftDate: q.shiftLabel.split('·')[0]?.trim() || `${q.exam} ${q.year}`,
        shiftNum: shiftNumMatch ? Number(shiftNumMatch[1]) : 1,
        label: q.shiftLabel,
        exam: q.exam,
        year: q.year,
        totalQuestions: 0,
        textOnlyCount: 0,
        subjectCounts: { reasoning: 0, gk: 0, maths: 0, english: 0 },
        source: q.source,
      };
      shiftMap.set(q.shiftId, summary);
    }
    summary.totalQuestions++;
    summary.subjectCounts[q.subject] = (summary.subjectCounts[q.subject] || 0) + 1;
    if (!q.hasFigure) summary.textOnlyCount++;
  }

  state.shifts = Array.from(shiftMap.values())
    .filter((s) => s.totalQuestions > 0)
    .sort((a, b) => a.exam.localeCompare(b.exam) || b.year - a.year || a.shiftIndex - b.shiftIndex);
}

export function ensureVaultLoaded(): void {
  if (state.initialized) return;
  fs.mkdirSync(VAULT_DIR, { recursive: true });
  state.bundledCgl26Questions = safeReadJsonArray<MockQuestion>(BUNDLED_CGL26_FILE);
  state.uploadedQuestions = safeReadJsonArray<MockQuestion>(UPLOADED_FILE);
  state.aiQuestions = safeReadJsonArray<MockQuestion>(AI_EXPANDED_FILE);
  state.shifts = safeReadJsonArray<VaultShiftSummary>(SHIFTS_FILE);
  rebuildIndexes();
  state.initialized = true;
}

export function getVaultStats(): VaultStats {
  ensureVaultLoaded();
  const bySubject: Record<MockSubjectId, number> = { reasoning: 0, gk: 0, maths: 0, english: 0 };
  const textOnlyBySubject: Record<MockSubjectId, number> = { reasoning: 0, gk: 0, maths: 0, english: 0 };
  const byExam: Record<MockExamId, number> = { CGL: 0, CHSL: 0, MTS: 0, CPO: 0 };
  const byYear: Record<string, number> = { '2023': 0, '2024': 0, '2025': 0, '2026': 0 };
  const chapterMaps: Record<MockSubjectId, Map<string, number>> = {
    reasoning: new Map(),
    gk: new Map(),
    maths: new Map(),
    english: new Map(),
  };

  let textOnly = 0;
  let withFigure = 0;
  let curated = 0;
  let uploaded = 0;
  let aiExpanded = 0;

  for (const q of state.allQuestions) {
    bySubject[q.subject] = (bySubject[q.subject] || 0) + 1;
    byExam[q.exam] = (byExam[q.exam] || 0) + 1;
    const yrKey = String(q.year);
    byYear[yrKey] = (byYear[yrKey] || 0) + 1;
    chapterMaps[q.subject].set(q.chapter, (chapterMaps[q.subject].get(q.chapter) || 0) + 1);

    if (q.hasFigure) {
      withFigure++;
    } else {
      textOnly++;
      textOnlyBySubject[q.subject] = (textOnlyBySubject[q.subject] || 0) + 1;
    }

    if (q.source === 'curated-pyq-seed') curated++;
    else if (q.source === 'ai-expanded-vault' || q.isAiGenerated) aiExpanded++;
    else uploaded++;
  }

  const sortChapters = (m: Map<string, number>) =>
    Array.from(m.entries())
      .map(([chapter, count]) => ({ chapter, count }))
      .sort((a, b) => b.count - a.count || a.chapter.localeCompare(b.chapter));

  return {
    totalUnique: state.allQuestions.length,
    textOnly,
    withFigure,
    bySubject,
    textOnlyBySubject,
    byExam,
    byYear,
    bySource: { curated, uploaded, aiExpanded },
    chaptersBySubject: {
      reasoning: sortChapters(chapterMaps.reasoning),
      gk: sortChapters(chapterMaps.gk),
      maths: sortChapters(chapterMaps.maths),
      english: sortChapters(chapterMaps.english),
    },
    shiftsCount: state.shifts.length,
    shifts: state.shifts,
  };
}

export interface BrowseParams {
  exam?: string;
  year?: string;
  subject?: string;
  chapter?: string;
  shiftId?: string;
  search?: string;
  figureMode?: 'all' | 'text-only' | 'figure-only';
  page?: number;
  limit?: number;
}

export function browseVault(params: BrowseParams): {
  items: MockQuestion[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
} {
  ensureVaultLoaded();
  const limit = Math.min(60, Math.max(10, Number(params.limit) || 20));
  const page = Math.max(1, Number(params.page) || 1);
  const search = (params.search || '').trim().toLowerCase();

  const filtered = state.allQuestions.filter((q) => {
    if (params.exam && params.exam !== 'ALL' && q.exam !== params.exam) return false;
    if (params.year && params.year !== 'ALL' && String(q.year) !== params.year) return false;
    if (params.subject && params.subject !== 'ALL' && q.subject !== params.subject) return false;
    if (params.chapter && params.chapter !== 'ALL' && q.chapter !== params.chapter) return false;
    if (params.shiftId && q.shiftId !== params.shiftId) return false;
    if (params.figureMode === 'text-only' && q.hasFigure) return false;
    if (params.figureMode === 'figure-only' && !q.hasFigure) return false;
    if (search) {
      const hay = `${q.question} ${q.questionHi} ${q.chapter} ${q.shiftLabel} ${q.options.join(' ')}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  return {
    items: filtered.slice(start, start + limit),
    total,
    page: safePage,
    limit,
    totalPages,
  };
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface AssembleParams {
  exam: MockExamId;
  mode: 'full' | 'sectional' | 'chapter' | 'shift';
  exams?: MockExamId[];
  years?: MockYear[];
  subjects?: MockSubjectId[];
  chapters?: string[];
  weakChapters?: string[];
  shiftId?: string;
  includeFigures?: boolean;
  excludeIds?: string[];
  allowRepeatFallback?: boolean;
  customCount?: number;
}

export function assembleExactMock(params: AssembleParams): VaultAssembleResponse {
  ensureVaultLoaded();
  const exam: MockExamId = VALID_EXAMS.has(params.exam) ? params.exam : 'CGL';
  const pattern = OFFICIAL_EXAM_PATTERNS[exam];
  const excludeSet = new Set(Array.isArray(params.excludeIds) ? params.excludeIds : []);
  const includeFigures = Boolean(params.includeFigures);
  const allowRepeatFallback = params.allowRepeatFallback !== false;

  // Mode: Exact Official Shift Paper
  if (params.mode === 'shift' && params.shiftId) {
    const shiftQs = state.allQuestions
      .filter((q) => q.shiftId === params.shiftId && (includeFigures || !q.hasFigure))
      .sort((a, b) => {
        const order = pattern.sectionOrder;
        const oa = order.indexOf(a.subject);
        const ob = order.indexOf(b.subject);
        if (oa !== ob) return oa - ob;
        return (a.qNumber || 0) - (b.qNumber || 0);
      });

    const sectionTargets: Record<MockSubjectId, number> = { reasoning: 0, gk: 0, maths: 0, english: 0 };
    const sectionDurationsSeconds: Record<MockSubjectId, number> = {
      reasoning: pattern.sectionDurationMinutes.reasoning * 60,
      gk: pattern.sectionDurationMinutes.gk * 60,
      maths: pattern.sectionDurationMinutes.maths * 60,
      english: pattern.sectionDurationMinutes.english * 60,
    };
    for (const q of shiftQs) {
      sectionTargets[q.subject] = (sectionTargets[q.subject] || 0) + 1;
    }

    const repeatedCount = shiftQs.filter((q) => excludeSet.has(q.id)).length;
    return {
      questions: shiftQs,
      targetCount: pattern.fullTotalQuestions,
      availableInPool: shiftQs.length,
      unseenRemaining: Math.max(0, shiftQs.length - repeatedCount),
      shortfall: Math.max(0, pattern.fullTotalQuestions - shiftQs.length),
      sectionTargets,
      sectionDurationsSeconds,
      repeatedCount,
      pattern,
    };
  }

  // Filter pool
  const examFilter = new Set(
    Array.isArray(params.exams) && params.exams.length > 0 ? params.exams : []
  );
  const yearFilter = new Set(
    Array.isArray(params.years) && params.years.length > 0 ? params.years : []
  );
  const chapterFilter = new Set(
    Array.isArray(params.chapters) && params.chapters.length > 0 ? params.chapters : []
  );
  const weakChapterSet = new Set(
    Array.isArray(params.weakChapters) ? params.weakChapters.map((c) => c.toLowerCase()) : []
  );

  const selectedSubjects: MockSubjectId[] =
    params.mode === 'full'
      ? pattern.sectionOrder
      : Array.isArray(params.subjects) && params.subjects.length > 0
      ? params.subjects.filter((s) => VALID_SUBJECTS.has(s))
      : [pattern.sectionOrder[0]];

  const sectionTargets: Record<MockSubjectId, number> = { reasoning: 0, gk: 0, maths: 0, english: 0 };
  const sectionDurationsSeconds: Record<MockSubjectId, number> = {
    reasoning: pattern.sectionDurationMinutes.reasoning * 60,
    gk: pattern.sectionDurationMinutes.gk * 60,
    maths: pattern.sectionDurationMinutes.maths * 60,
    english: pattern.sectionDurationMinutes.english * 60,
  };

  if (params.mode === 'full') {
    for (const s of pattern.sectionOrder) {
      sectionTargets[s] = pattern.sectionQuestionCount[s];
    }
  } else if (params.mode === 'sectional') {
    // ALWAYS use exact official section count per selected subject!
    for (const s of selectedSubjects) {
      sectionTargets[s] = pattern.sectionQuestionCount[s];
    }
  } else {
    // chapter mode: still respects exact count per subject if no custom count, else distributes cleanly
    const requestedTotal = Math.min(
      100,
      Math.max(5, Number(params.customCount) || pattern.sectionQuestionCount[selectedSubjects[0]] || 25)
    );
    const per = Math.floor(requestedTotal / selectedSubjects.length);
    let rem = requestedTotal % selectedSubjects.length;
    for (const s of selectedSubjects) {
      sectionTargets[s] = per + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
  }

  const targetCount = selectedSubjects.reduce((sum, s) => sum + (sectionTargets[s] || 0), 0);

  const matchesFilter = (q: MockQuestion, strictExam: boolean, strictYear: boolean) => {
    if (!includeFigures && q.hasFigure) return false;
    if (strictExam && examFilter.size > 0 && !examFilter.has(q.exam)) return false;
    if (strictYear && yearFilter.size > 0 && !yearFilter.has(q.year)) return false;
    if (chapterFilter.size > 0 && !chapterFilter.has(q.chapter)) return false;
    return true;
  };

  const selected: MockQuestion[] = [];
  const usedIds = new Set<string>();
  const usedKeys = new Set<string>();
  let totalAvailableInPool = 0;
  let totalUnseenInPool = 0;
  let repeatedCount = 0;

  const pickFromCandidates = (candidates: MockQuestion[], need: number, countAsRepeat: boolean) => {
    if (need <= 0 || candidates.length === 0) return 0;
    // Prioritize weak chapters gently without making entire paper one chapter
    const weakPool = weakChapterSet.size > 0
      ? shuffle(candidates.filter((q) => weakChapterSet.has(q.chapter.toLowerCase())))
      : [];
    const regularPool = shuffle(
      weakChapterSet.size > 0
        ? candidates.filter((q) => !weakChapterSet.has(q.chapter.toLowerCase()))
        : candidates
    );

    const ordered = [...weakPool.slice(0, Math.ceil(need * 0.4)), ...regularPool, ...weakPool.slice(Math.ceil(need * 0.4))];
    let added = 0;
    for (const q of ordered) {
      if (added >= need) break;
      const dk = makeDedupKey(q);
      if (usedIds.has(q.id) || usedKeys.has(dk)) continue;
      usedIds.add(q.id);
      usedKeys.add(dk);
      selected.push(q);
      added++;
      if (countAsRepeat) repeatedCount++;
    }
    return added;
  };

  for (const s of selectedSubjects) {
    const need = sectionTargets[s] || 0;
    if (need <= 0) continue;

    // Step 1: exact exam + year + chapter filter
    const strictPool = state.allQuestions.filter((q) => q.subject === s && matchesFilter(q, true, true));
    totalAvailableInPool += strictPool.length;
    const strictUnseen = strictPool.filter((q) => !excludeSet.has(q.id));
    totalUnseenInPool += strictUnseen.length;

    let remaining = need - pickFromCandidates(strictUnseen, need, false);

    // Step 2: if exact exam+year is short, draw unseen from same subject across ALL exams/years in Vault
    // (preserving chapter filter if user explicitly chose chapters!)
    if (remaining > 0 && params.mode !== 'chapter') {
      const broaderUnseen = state.allQuestions.filter(
        (q) =>
          q.subject === s &&
          matchesFilter(q, false, false) &&
          !excludeSet.has(q.id) &&
          !usedIds.has(q.id)
      );
      remaining -= pickFromCandidates(broaderUnseen, remaining, false);
    }

    // Step 3: only if allowRepeatFallback is true and unseen pool is exhausted
    if (remaining > 0 && allowRepeatFallback) {
      const strictSeen = strictPool.filter((q) => excludeSet.has(q.id) && !usedIds.has(q.id));
      remaining -= pickFromCandidates(strictSeen, remaining, true);
    }
    if (remaining > 0 && allowRepeatFallback && params.mode !== 'chapter') {
      const broaderSeen = state.allQuestions.filter(
        (q) =>
          q.subject === s &&
          matchesFilter(q, false, false) &&
          excludeSet.has(q.id) &&
          !usedIds.has(q.id)
      );
      remaining -= pickFromCandidates(broaderSeen, remaining, true);
    }
  }

  // Group strictly in official section order
  const orderedQuestions = selectedSubjects.flatMap((s) =>
    selected.filter((q) => q.subject === s)
  );

  const shortfall = Math.max(0, targetCount - orderedQuestions.length);
  let notice: string | undefined;
  if (shortfall > 0) {
    notice = `Vault currently has ${orderedQuestions.length}/${targetCount} unique questions matching this exact pattern. Upload your SSC PDF in the Question Vault tab or expand with AI to reach the full ${targetCount}Q paper!`;
  } else if (repeatedCount > 0) {
    notice = `Unseen pool was low — included ${repeatedCount} previously attempted question(s) to keep exact ${targetCount}Q pattern.`;
  }

  return {
    questions: orderedQuestions,
    targetCount,
    availableInPool: totalAvailableInPool,
    unseenRemaining: Math.max(0, totalUnseenInPool - (orderedQuestions.length - repeatedCount)),
    shortfall,
    sectionTargets,
    sectionDurationsSeconds,
    repeatedCount,
    pattern,
    notice,
  };
}

export function importVaultQuestions(
  rawQuestions: unknown[],
  rawShifts?: unknown[]
): { added: number; skippedDuplicates: number; skippedInvalid: number; stats: VaultStats } {
  ensureVaultLoaded();
  let added = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  for (const item of rawQuestions) {
    if (!isValidQuestion(item)) {
      skippedInvalid++;
      continue;
    }
    const q = sanitizeQuestion(item, 'uploaded-pdf-vault');
    const dk = makeDedupKey(q);
    if (state.idSet.has(q.id) || state.dedupKeys.has(dk)) {
      skippedDuplicates++;
      continue;
    }
    state.uploadedQuestions.push(q);
    state.idSet.add(q.id);
    state.dedupKeys.add(dk);
    added++;
  }

  if (Array.isArray(rawShifts) && rawShifts.length > 0) {
    const existingShiftIds = new Set(state.shifts.map((s) => s.shiftId));
    for (const s of rawShifts) {
      if (!s || typeof s !== 'object') continue;
      const sh = s as Partial<VaultShiftSummary>;
      if (!sh.shiftId || existingShiftIds.has(sh.shiftId)) continue;
      state.shifts.push({
        shiftId: String(sh.shiftId),
        shiftIndex: Number(sh.shiftIndex) || state.shifts.length + 1,
        shiftDate: String(sh.shiftDate || ''),
        shiftNum: Number(sh.shiftNum) || 1,
        label: String(sh.label || sh.shiftId),
        exam: sh.exam && VALID_EXAMS.has(sh.exam) ? sh.exam : 'CGL',
        year: sh.year && VALID_YEARS.has(Number(sh.year)) ? (Number(sh.year) as MockYear) : 2026,
        totalQuestions: Number(sh.totalQuestions) || 0,
        textOnlyCount: Number(sh.textOnlyCount) || 0,
        subjectCounts: sh.subjectCounts || { reasoning: 0, gk: 0, maths: 0, english: 0 },
        source: sh.source || 'uploaded-pdf-vault',
      });
      existingShiftIds.add(String(sh.shiftId));
    }
    safeWriteJson(SHIFTS_FILE, state.shifts);
  }

  if (added > 0) {
    safeWriteJson(UPLOADED_FILE, state.uploadedQuestions);
  }
  rebuildIndexes();
  return {
    added,
    skippedDuplicates,
    skippedInvalid,
    stats: getVaultStats(),
  };
}

export function appendAiExpandedQuestions(rawQuestions: MockQuestion[]): {
  added: number;
  skippedDuplicates: number;
  newQuestions: MockQuestion[];
  stats: VaultStats;
} {
  ensureVaultLoaded();
  let added = 0;
  let skippedDuplicates = 0;
  const newQuestions: MockQuestion[] = [];

  for (const item of rawQuestions) {
    if (!isValidQuestion(item)) continue;
    const q = sanitizeQuestion({ ...item, isAiGenerated: true }, 'ai-expanded-vault');
    const dk = makeDedupKey(q);
    if (state.idSet.has(q.id) || state.dedupKeys.has(dk)) {
      skippedDuplicates++;
      continue;
    }
    state.aiQuestions.push(q);
    state.idSet.add(q.id);
    state.dedupKeys.add(dk);
    newQuestions.push(q);
    added++;
  }

  if (added > 0) {
    safeWriteJson(AI_EXPANDED_FILE, state.aiQuestions);
  }
  rebuildIndexes();
  return { added, skippedDuplicates, newQuestions, stats: getVaultStats() };
}

export function clearUploadedVault(): VaultStats {
  ensureVaultLoaded();
  state.uploadedQuestions = [];
  state.shifts = [];
  safeWriteJson(UPLOADED_FILE, []);
  safeWriteJson(SHIFTS_FILE, []);
  rebuildIndexes();
  return getVaultStats();
}
