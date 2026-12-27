export type MockExamId = 'CGL' | 'CHSL' | 'MTS' | 'CPO';
export type MockYear = 2023 | 2024 | 2025 | 2026;
export type MockSubjectId = 'maths' | 'english' | 'gk' | 'reasoning';
export type MockDifficulty = 'easy' | 'moderate' | 'hard';

export interface MockQuestion {
  id: string;
  exam: MockExamId;
  year: MockYear;
  shiftId?: string;
  shiftLabel: string;
  qNumber?: number;
  subject: MockSubjectId;
  chapter: string;
  topic: string;
  difficulty: MockDifficulty;
  question: string;
  questionHi: string;
  options: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number; // 0..3
  explanation: string;
  explanationHi: string;
  isAiGenerated?: boolean;
  hasFigure?: boolean;
  pdfPage?: number;
  source?: string;
}

export interface OfficialExamPattern {
  exam: MockExamId;
  label: string;
  tierLabelEn: string;
  tierLabelHi: string;
  fullTotalQuestions: number;
  fullTotalMinutes: number;
  sectionOrder: MockSubjectId[];
  sectionQuestionCount: Record<MockSubjectId, number>;
  sectionDurationMinutes: Record<MockSubjectId, number>;
  defaultSectionLockMinutes: number;
  positiveMark: number;
  negativeMark: number;
  descEn: string;
  descHi: string;
}

export const OFFICIAL_EXAM_PATTERNS: Record<MockExamId, OfficialExamPattern> = {
  CGL: {
    exam: 'CGL',
    label: 'SSC CGL',
    tierLabelEn: 'Tier I',
    tierLabelHi: 'टियर I',
    fullTotalQuestions: 100,
    fullTotalMinutes: 60,
    sectionOrder: ['reasoning', 'gk', 'maths', 'english'],
    sectionQuestionCount: { reasoning: 25, gk: 25, maths: 25, english: 25 },
    sectionDurationMinutes: { reasoning: 15, gk: 15, maths: 15, english: 15 },
    defaultSectionLockMinutes: 15,
    positiveMark: 2,
    negativeMark: 0.5,
    descEn: '100 Qs (25×4) · 15m locked per section · +2 / -0.50',
    descHi: '100 प्रश्न (25×4) · प्रति सेक्शन 15 मिनट लॉक · +2 / -0.50',
  },
  CHSL: {
    exam: 'CHSL',
    label: 'SSC CHSL',
    tierLabelEn: 'Tier I',
    tierLabelHi: 'टियर I',
    fullTotalQuestions: 100,
    fullTotalMinutes: 60,
    sectionOrder: ['reasoning', 'gk', 'maths', 'english'],
    sectionQuestionCount: { reasoning: 25, gk: 25, maths: 25, english: 25 },
    sectionDurationMinutes: { reasoning: 15, gk: 15, maths: 15, english: 15 },
    defaultSectionLockMinutes: 15,
    positiveMark: 2,
    negativeMark: 0.5,
    descEn: '100 Qs (25×4) · 15m locked per section · +2 / -0.50',
    descHi: '100 प्रश्न (25×4) · प्रति सेक्शन 15 मिनट लॉक · +2 / -0.50',
  },
  MTS: {
    exam: 'MTS',
    label: 'SSC MTS',
    tierLabelEn: 'Session I + II',
    tierLabelHi: 'सेशन I + II',
    fullTotalQuestions: 90,
    fullTotalMinutes: 90,
    sectionOrder: ['maths', 'reasoning', 'gk', 'english'],
    sectionQuestionCount: { maths: 20, reasoning: 20, gk: 25, english: 25 },
    sectionDurationMinutes: { maths: 22, reasoning: 23, gk: 22, english: 23 },
    defaultSectionLockMinutes: 22,
    positiveMark: 3,
    negativeMark: 1,
    descEn: '90 Qs (20+20+25+25) · 90m total · +3 / -1.00',
    descHi: '90 प्रश्न (20+20+25+25) · 90 मिनट कुल · +3 / -1.00',
  },
  CPO: {
    exam: 'CPO',
    label: 'SSC CPO',
    tierLabelEn: 'Paper I',
    tierLabelHi: 'पेपर I',
    fullTotalQuestions: 200,
    fullTotalMinutes: 120,
    sectionOrder: ['reasoning', 'gk', 'maths', 'english'],
    sectionQuestionCount: { reasoning: 50, gk: 50, maths: 50, english: 50 },
    sectionDurationMinutes: { reasoning: 30, gk: 30, maths: 30, english: 30 },
    defaultSectionLockMinutes: 30,
    positiveMark: 1,
    negativeMark: 0.25,
    descEn: '200 Qs (50×4) · 30m locked per section · +1 / -0.25',
    descHi: '200 प्रश्न (50×4) · प्रति सेक्शन 30 मिनट लॉक · +1 / -0.25',
  },
};

export interface MockExamPreset {
  id: string;
  exam: MockExamId;
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  positiveMark: number;
  negativeMark: number;
  durationMinutes: number;
  sectionLockMinutes?: number;
  officialQuestionCount: number;
  defaultQuestionCount: number;
  subjects: MockSubjectId[];
  idealSecPerQ: Record<MockSubjectId, number>;
}

export interface MockAiSolution {
  solution: string;
  shortcutTip: string;
  mistakeDiagnosis: string;
  conceptSummary: string;
  idealTimeSeconds: number;
  generatedAt: string;
}

export interface MockAttempt {
  id: string;
  title: string;
  exam: MockExamId;
  mode: 'full' | 'sectional' | 'chapter' | 'ai-fresh' | 'shift';
  positiveMark: number;
  negativeMark: number;
  allottedSeconds: number;
  totalTimeSeconds: number;
  completedAt: string;
  questions: MockQuestion[];
  answers: Record<string, number | null>; // questionId -> option index or null
  markedIds: string[];
  visitedIds: string[];
  timeSpentSeconds: Record<string, number>;
  aiSolutions: Record<string, MockAiSolution>;
}

export interface VaultShiftSummary {
  shiftId: string;
  shiftIndex: number;
  shiftDate: string;
  shiftNum: number;
  label: string;
  exam: MockExamId;
  year: MockYear;
  totalQuestions: number;
  textOnlyCount: number;
  subjectCounts: Record<MockSubjectId, number>;
  source?: string;
}

export interface VaultStats {
  totalUnique: number;
  textOnly: number;
  withFigure: number;
  bySubject: Record<MockSubjectId, number>;
  textOnlyBySubject: Record<MockSubjectId, number>;
  byExam: Record<MockExamId, number>;
  byYear: Record<string, number>;
  bySource: {
    curated: number;
    uploaded: number;
    aiExpanded: number;
  };
  chaptersBySubject: Record<MockSubjectId, Array<{ chapter: string; count: number }>>;
  shiftsCount: number;
  shifts: VaultShiftSummary[];
}

export interface VaultAssembleResponse {
  questions: MockQuestion[];
  targetCount: number;
  availableInPool: number;
  unseenRemaining: number;
  shortfall: number;
  sectionTargets: Record<MockSubjectId, number>;
  sectionDurationsSeconds: Record<MockSubjectId, number>;
  repeatedCount: number;
  pattern: OfficialExamPattern;
  notice?: string;
}

export const MOCK_SUBJECT_META: Record<
  MockSubjectId,
  {
    id: MockSubjectId;
    labelEn: string;
    labelHi: string;
    shortEn: string;
    shortHi: string;
    idealSeconds: number;
    accentBg: string;
    accentText: string;
    accentBorder: string;
    chartColor: string;
  }
> = {
  maths: {
    id: 'maths',
    labelEn: 'Quantitative Aptitude',
    labelHi: 'गणित (Maths)',
    shortEn: 'Maths',
    shortHi: 'गणित',
    idealSeconds: 36,
    accentBg: 'bg-blue-50 dark:bg-blue-950/50',
    accentText: 'text-blue-700 dark:text-blue-300',
    accentBorder: 'border-blue-200 dark:border-blue-800/70',
    chartColor: '#2563eb',
  },
  reasoning: {
    id: 'reasoning',
    labelEn: 'General Intelligence & Reasoning',
    labelHi: 'रीज़निंग (Reasoning)',
    shortEn: 'Reasoning',
    shortHi: 'रीज़निंग',
    idealSeconds: 36,
    accentBg: 'bg-violet-50 dark:bg-violet-950/50',
    accentText: 'text-violet-700 dark:text-violet-300',
    accentBorder: 'border-violet-200 dark:border-violet-800/70',
    chartColor: '#7c3aed',
  },
  english: {
    id: 'english',
    labelEn: 'English Comprehension',
    labelHi: 'अंग्रेज़ी (English)',
    shortEn: 'English',
    shortHi: 'अंग्रेज़ी',
    idealSeconds: 30,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    accentBorder: 'border-emerald-200 dark:border-emerald-800/70',
    chartColor: '#059669',
  },
  gk: {
    id: 'gk',
    labelEn: 'General Awareness (GK/GS)',
    labelHi: 'सामान्य ज्ञान (GK/GS)',
    shortEn: 'GK/GS',
    shortHi: 'सामान्य ज्ञान',
    idealSeconds: 20,
    accentBg: 'bg-amber-50 dark:bg-amber-950/50',
    accentText: 'text-amber-700 dark:text-amber-300',
    accentBorder: 'border-amber-200 dark:border-amber-800/70',
    chartColor: '#d97706',
  },
};

export const MOCK_EXAMS: Array<{
  id: MockExamId;
  label: string;
  descEn: string;
  descHi: string;
  positiveMark: number;
  negativeMark: number;
}> = [
  {
    id: 'CGL',
    label: 'SSC CGL',
    descEn: 'Tier I · 100 Qs (25×4) · 15m/sec · +2 / -0.50',
    descHi: 'टियर I · 100 प्रश्न (25×4) · 15m/सेक्शन · +2 / -0.50',
    positiveMark: 2,
    negativeMark: 0.5,
  },
  {
    id: 'CHSL',
    label: 'SSC CHSL',
    descEn: 'Tier I · 100 Qs (25×4) · 15m/sec · +2 / -0.50',
    descHi: 'टियर I · 100 प्रश्न (25×4) · 15m/सेक्शन · +2 / -0.50',
    positiveMark: 2,
    negativeMark: 0.5,
  },
  {
    id: 'MTS',
    label: 'SSC MTS',
    descEn: '90 Qs (20+20+25+25) · 90m · +3 / -1.00',
    descHi: '90 प्रश्न (20+20+25+25) · 90m · +3 / -1.00',
    positiveMark: 3,
    negativeMark: 1,
  },
  {
    id: 'CPO',
    label: 'SSC CPO',
    descEn: 'Paper I · 200 Qs (50×4) · 30m/sec · +1 / -0.25',
    descHi: 'पेपर I · 200 प्रश्न (50×4) · 30m/सेक्शन · +1 / -0.25',
    positiveMark: 1,
    negativeMark: 0.25,
  },
];

export const MOCK_EXAM_PRESETS: MockExamPreset[] = [
  {
    id: 'cgl-tier1',
    exam: 'CGL',
    titleEn: 'SSC CGL Tier I — Exact 100Q CBT Mock',
    titleHi: 'SSC CGL टियर I — असली 100Q CBT मॉक',
    subtitleEn: '25 Reasoning · 25 GK · 25 Maths · 25 English (15m locked each)',
    subtitleHi: '25 रीज़निंग · 25 GK · 25 गणित · 25 अंग्रेज़ी (15 मिनट लॉक प्रति सेक्शन)',
    positiveMark: 2,
    negativeMark: 0.5,
    durationMinutes: 60,
    sectionLockMinutes: 15,
    officialQuestionCount: 100,
    defaultQuestionCount: 100,
    subjects: ['reasoning', 'gk', 'maths', 'english'],
    idealSecPerQ: { maths: 36, reasoning: 36, english: 30, gk: 20 },
  },
  {
    id: 'chsl-tier1',
    exam: 'CHSL',
    titleEn: 'SSC CHSL Tier I — Exact 100Q CBT Mock',
    titleHi: 'SSC CHSL टियर I — असली 100Q CBT मॉक',
    subtitleEn: '25×4 pattern · 15m locked per section · +2 / -0.50',
    subtitleHi: '25×4 पैटर्न · प्रति सेक्शन 15 मिनट लॉक · +2 / -0.50',
    positiveMark: 2,
    negativeMark: 0.5,
    durationMinutes: 60,
    sectionLockMinutes: 15,
    officialQuestionCount: 100,
    defaultQuestionCount: 100,
    subjects: ['reasoning', 'gk', 'maths', 'english'],
    idealSecPerQ: { maths: 36, reasoning: 36, english: 30, gk: 20 },
  },
  {
    id: 'mts-full',
    exam: 'MTS',
    titleEn: 'SSC MTS — Exact 90Q Exam Mock',
    titleHi: 'SSC MTS — असली 90Q परीक्षा मॉक',
    subtitleEn: '20 Maths · 20 Reasoning · 25 GK · 25 English (+3 / -1.00)',
    subtitleHi: '20 गणित · 20 रीज़निंग · 25 GK · 25 अंग्रेज़ी (+3 / -1.00)',
    positiveMark: 3,
    negativeMark: 1,
    durationMinutes: 90,
    sectionLockMinutes: 22,
    officialQuestionCount: 90,
    defaultQuestionCount: 90,
    subjects: ['maths', 'reasoning', 'gk', 'english'],
    idealSecPerQ: { maths: 48, reasoning: 45, english: 35, gk: 24 },
  },
  {
    id: 'cpo-paper1',
    exam: 'CPO',
    titleEn: 'SSC CPO Paper I — Exact 200Q SI Mock',
    titleHi: 'SSC CPO पेपर I — असली 200Q SI मॉक',
    subtitleEn: '50×4 pattern · 30m locked per section · +1 / -0.25',
    subtitleHi: '50×4 पैटर्न · प्रति सेक्शन 30 मिनट लॉक · +1 / -0.25',
    positiveMark: 1,
    negativeMark: 0.25,
    durationMinutes: 120,
    sectionLockMinutes: 30,
    officialQuestionCount: 200,
    defaultQuestionCount: 200,
    subjects: ['reasoning', 'gk', 'maths', 'english'],
    idealSecPerQ: { maths: 42, reasoning: 36, english: 30, gk: 22 },
  },
];

export const MOCK_YEARS: MockYear[] = [2023, 2024, 2025, 2026];
