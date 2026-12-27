import { MATHS_AND_ENGLISH_BANK } from './sscMockBankMathsEng';
import { GK_AND_REASONING_BANK } from './sscMockBankGkReas';
import type {
  MockExamId,
  MockQuestion,
  MockSubjectId,
  MockYear,
} from './sscMockTypes';

export * from './sscMockTypes';

export const SSC_MOCK_QUESTION_BANK: MockQuestion[] = [
  ...MATHS_AND_ENGLISH_BANK,
  ...GK_AND_REASONING_BANK,
];

export function getChaptersBySubject(): Record<MockSubjectId, Array<{ chapter: string; count: number }>> {
  const map: Record<MockSubjectId, Map<string, number>> = {
    maths: new Map(),
    reasoning: new Map(),
    english: new Map(),
    gk: new Map(),
  };

  for (const q of SSC_MOCK_QUESTION_BANK) {
    const m = map[q.subject];
    m.set(q.chapter, (m.get(q.chapter) || 0) + 1);
  }

  return {
    maths: Array.from(map.maths.entries())
      .map(([chapter, count]) => ({ chapter, count }))
      .sort((a, b) => a.chapter.localeCompare(b.chapter)),
    reasoning: Array.from(map.reasoning.entries())
      .map(([chapter, count]) => ({ chapter, count }))
      .sort((a, b) => a.chapter.localeCompare(b.chapter)),
    english: Array.from(map.english.entries())
      .map(([chapter, count]) => ({ chapter, count }))
      .sort((a, b) => a.chapter.localeCompare(b.chapter)),
    gk: Array.from(map.gk.entries())
      .map(([chapter, count]) => ({ chapter, count }))
      .sort((a, b) => a.chapter.localeCompare(b.chapter)),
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

export interface BuildMockFilter {
  exams: MockExamId[];
  years: MockYear[];
  subjects: MockSubjectId[];
  chapters: string[]; // empty = all chapters in selected subjects
  maxCount: number;
  balancedBySubject?: boolean;
}

export function buildMockQuestionsFromBank(filter: BuildMockFilter): MockQuestion[] {
  const examSet = new Set(filter.exams);
  const yearSet = new Set(filter.years);
  const subjectSet = new Set(filter.subjects);
  const chapterSet = new Set(filter.chapters);

  let pool = SSC_MOCK_QUESTION_BANK.filter((q) => {
    if (examSet.size > 0 && !examSet.has(q.exam)) return false;
    if (yearSet.size > 0 && !yearSet.has(q.year)) return false;
    if (subjectSet.size > 0 && !subjectSet.has(q.subject)) return false;
    if (chapterSet.size > 0 && !chapterSet.has(q.chapter)) return false;
    return true;
  });

  // Fallback gracefully if strict exam filter produces fewer items than requested
  if (pool.length === 0) {
    return [];
  }

  if (!filter.balancedBySubject || subjectSet.size <= 1) {
    return shuffle(pool).slice(0, filter.maxCount);
  }

  // Group by subject and pick evenly for a realistic full-length CBT feel
  const order: MockSubjectId[] = ['reasoning', 'gk', 'maths', 'english'].filter((s) =>
    subjectSet.has(s as MockSubjectId)
  ) as MockSubjectId[];

  const buckets = new Map<MockSubjectId, MockQuestion[]>();
  for (const s of order) {
    buckets.set(s, shuffle(pool.filter((q) => q.subject === s)));
  }

  const perSubjectTarget = Math.max(1, Math.floor(filter.maxCount / order.length));
  const selected: MockQuestion[] = [];
  const usedIds = new Set<string>();

  for (const s of order) {
    const items = buckets.get(s) || [];
    for (const item of items.slice(0, perSubjectTarget)) {
      selected.push(item);
      usedIds.add(item.id);
    }
  }

  if (selected.length < filter.maxCount) {
    const leftovers = shuffle(pool.filter((q) => !usedIds.has(q.id)));
    for (const item of leftovers) {
      if (selected.length >= filter.maxCount) break;
      selected.push(item);
    }
  }

  // Group final test cleanly by subject section order (like TCS-iON CBT)
  return order.flatMap((s) => selected.filter((q) => q.subject === s));
}
