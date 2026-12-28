import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types';
import {
  MOCK_SUBJECT_META,
  MOCK_YEARS,
  OFFICIAL_EXAM_PATTERNS,
  type MockDifficulty,
  type MockExamId,
  type MockQuestion,
  type MockSubjectId,
  type MockYear,
  type VaultShiftSummary,
  type VaultStats,
} from '../data/sscMockTypes';
import { parseSscPdfIntoVault, type PdfParseProgress } from '../lib/pdfVaultParser';

interface QuestionVaultPanelProps {
  lang: Language;
  stats: VaultStats | null;
  onStatsUpdated: (stats: VaultStats) => void;
  onStartShiftPaper: (shift: VaultShiftSummary) => void;
  includeFigures: boolean;
}

const EXAMS: MockExamId[] = ['CGL', 'CHSL', 'MTS', 'CPO'];
const SUBJECTS: MockSubjectId[] = ['reasoning', 'gk', 'maths', 'english'];

export const QuestionVaultPanel: React.FC<QuestionVaultPanelProps> = ({
  lang,
  stats,
  onStatsUpdated,
  onStartShiftPaper,
  includeFigures,
}) => {
  // PDF Import state
  const [importExam, setImportExam] = useState<MockExamId>('CGL');
  const [importYear, setImportYear] = useState<MockYear>(2026);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<PdfParseProgress | null>(null);
  const [importResult, setImportResult] = useState<{
    added: number;
    skippedDuplicates: number;
    skippedInvalid: number;
    shiftsFound: number;
    figuresFlagged: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);

  // AI Vault Expander state
  const [aiExam, setAiExam] = useState<MockExamId>('CHSL');
  const [aiYear, setAiYear] = useState<MockYear>(2025);
  const [aiSubject, setAiSubject] = useState<MockSubjectId | 'all'>('all');
  const [aiCount, setAiCount] = useState<number>(12);
  const [aiDifficulty, setAiDifficulty] = useState<MockDifficulty | 'mixed'>('mixed');
  const [aiChapter, setAiChapter] = useState<string>('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Vault Browser state
  const [browseExam, setBrowseExam] = useState<string>('ALL');
  const [browseYear, setBrowseYear] = useState<string>('ALL');
  const [browseSubject, setBrowseSubject] = useState<string>('ALL');
  const [browseFigureMode, setBrowseFigureMode] = useState<'all' | 'text-only' | 'figure-only'>('all');
  const [browseSearch, setBrowseSearch] = useState<string>('');
  const [browsePage, setBrowsePage] = useState<number>(1);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseData, setBrowseData] = useState<{
    items: MockQuestion[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });

  const [shiftQuery, setShiftQuery] = useState('');

  const fetchBrowse = useCallback(
    async (targetPage = browsePage) => {
      setBrowseLoading(true);
      try {
        const qs = new URLSearchParams({
          exam: browseExam,
          year: browseYear,
          subject: browseSubject,
          figureMode: browseFigureMode,
          search: browseSearch.trim(),
          page: String(targetPage),
          limit: '15',
        });
        const res = await fetch(`/api/mock/vault/browse?${qs.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as {
          items: MockQuestion[];
          total: number;
          totalPages: number;
        };
        setBrowseData(json);
      } catch {
        // ignore transient network errors
      } finally {
        setBrowseLoading(false);
      }
    },
    [browseExam, browseFigureMode, browsePage, browseSearch, browseSubject, browseYear]
  );

  useEffect(() => {
    void fetchBrowse(1);
    setBrowsePage(1);
  }, [browseExam, browseYear, browseSubject, browseFigureMode, stats?.totalUnique]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setImportError(lang === 'hi' ? 'कृपया केवल PDF फ़ाइल चुनें।' : 'Please select a valid PDF file.');
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportResult(null);
    setProgress({
      currentPage: 0,
      totalPages: 1,
      shiftsFound: 0,
      extractedCount: 0,
      duplicatesSkipped: 0,
      figuresFlagged: 0,
      phase: 'parsing',
    });

    try {
      const parsed = await parseSscPdfIntoVault(file, {
        exam: importExam,
        year: importYear,
        onProgress: (p) => setProgress(p),
      });

      if (parsed.questions.length === 0) {
        setImportError(
          lang === 'hi'
            ? 'इस PDF में मानक (A)/(B)/(C)/(D) + Correct Ans वाले प्रश्न नहीं मिले।'
            : 'No selectable MCQs with (A)/(B)/(C)/(D) options and Correct Ans badges were found in this PDF.'
        );
        setImporting(false);
        return;
      }

      setProgress({
        currentPage: 1,
        totalPages: 1,
        shiftsFound: parsed.shifts.length,
        extractedCount: parsed.questions.length,
        duplicatesSkipped: parsed.duplicatesSkipped,
        figuresFlagged: parsed.figuresFlagged,
        phase: 'uploading',
      });

      const BATCH = 200;
      let totalAdded = 0;
      let totalDup = parsed.duplicatesSkipped;
      let totalInv = parsed.skippedInvalid;
      let latestStats: VaultStats | null = null;

      for (let i = 0; i < parsed.questions.length; i += BATCH) {
        const chunk = parsed.questions.slice(i, i + BATCH);
        const res = await fetch('/api/mock/vault/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questions: chunk,
            shifts: i === 0 ? parsed.shifts : undefined,
          }),
        });
        if (!res.ok) {
          throw new Error('Failed to save batch into question vault.');
        }
        const json = (await res.json()) as {
          added: number;
          skippedDuplicates: number;
          skippedInvalid: number;
          stats: VaultStats;
        };
        totalAdded += json.added;
        totalDup += json.skippedDuplicates;
        totalInv += json.skippedInvalid;
        latestStats = json.stats;
        setProgress({
          currentPage: Math.min(parsed.questions.length, i + BATCH),
          totalPages: parsed.questions.length,
          shiftsFound: parsed.shifts.length,
          extractedCount: totalAdded,
          duplicatesSkipped: totalDup,
          figuresFlagged: parsed.figuresFlagged,
          phase: 'uploading',
        });
      }

      if (latestStats) onStatsUpdated(latestStats);
      setImportResult({
        added: totalAdded,
        skippedDuplicates: totalDup,
        skippedInvalid: totalInv,
        shiftsFound: parsed.shifts.length,
        figuresFlagged: parsed.figuresFlagged,
      });
      setProgress(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'PDF import failed.');
      setProgress(null);
    } finally {
      setImporting(false);
    }
  };

  const handleClearUploaded = async () => {
    try {
      const res = await fetch('/api/mock/vault/clear-uploaded', { method: 'POST' });
      if (!res.ok) return;
      const updated = (await res.json()) as VaultStats;
      onStatsUpdated(updated);
      setClearConfirm(false);
      setImportResult(null);
    } catch {
      // ignore
    }
  };

  const handleAiExpandVault = async () => {
    setAiBusy(true);
    setAiError(null);
    setAiMessage(null);
    try {
      const res = await fetch('/api/mock/vault/ai-expand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam: aiExam,
          year: aiYear,
          subject: aiSubject,
          count: aiCount,
          difficulty: aiDifficulty,
          chapter: aiChapter.trim(),
        }),
      });
      const json = (await res.json()) as {
        added?: number;
        skippedDuplicates?: number;
        stats?: VaultStats;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'AI expansion failed.');
      }
      if (json.stats) onStatsUpdated(json.stats);
      setAiMessage(
        lang === 'hi'
          ? `${json.added ?? 0} नए यूनिक ${aiExam} ${aiYear} प्रश्न वॉल्ट में जोड़े गए (${json.skippedDuplicates ?? 0} डुप्लिकेट छोड़े गए)।`
          : `Added ${json.added ?? 0} new unique ${aiExam} ${aiYear} questions to the Vault (${json.skippedDuplicates ?? 0} duplicate(s) skipped).`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to expand vault with AI.');
    } finally {
      setAiBusy(false);
    }
  };

  const filteredShifts = (stats?.shifts || []).filter((s) =>
    !shiftQuery.trim()
      ? true
      : `${s.label} ${s.exam} ${s.year}`.toLowerCase().includes(shiftQuery.trim().toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Live Deduplicated Vault KPI Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-blue-600" />
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {lang === 'hi' ? 'यूनिक प्रश्न वॉल्ट (No Duplicates)' : 'Unique Question Vault (Deduplicated)'}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'hi'
                ? 'हर प्रश्न की जांच होती है — डुप्लिकेट अपने-आप छूट जाते हैं। केवल असली यूनिक संख्या दिखाई जाती है।'
                : 'Every question is deduplicated by normalized text & options — exact real counts shown below.'}
            </p>
          </div>
          {stats && stats.bySource.uploaded > 0 && (
            <div className="flex items-center gap-2">
              {clearConfirm ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleClearUploaded()}
                    className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {lang === 'hi' ? 'पक्का हटाएँ' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearConfirm(false)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    {lang === 'hi' ? 'रद्द' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setClearConfirm(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{lang === 'hi' ? 'अपलोड PDF साफ करें' : 'Clear Uploaded'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-blue-200/80 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
              {lang === 'hi' ? 'कुल यूनिक' : 'Total Unique'}
            </p>
            <p className="mt-1 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
              {stats?.totalUnique.toLocaleString() ?? '—'}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-600 dark:text-slate-400">
              {stats?.textOnly.toLocaleString() ?? 0} text · {stats?.withFigure.toLocaleString() ?? 0} fig
            </p>
          </div>
          {SUBJECTS.map((s) => (
            <div
              key={s}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3"
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {lang === 'hi' ? MOCK_SUBJECT_META[s].shortHi : MOCK_SUBJECT_META[s].shortEn}
              </p>
              <p className="mt-1 font-mono-num text-xl font-extrabold text-slate-900 dark:text-white">
                {stats?.bySubject[s]?.toLocaleString() ?? '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                {stats?.textOnlyBySubject[s]?.toLocaleString() ?? 0} {lang === 'hi' ? 'टेक्स्ट' : 'text-ready'}
              </p>
            </div>
          ))}
        </div>

        {stats && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            {EXAMS.map((ex) => (
              <span
                key={ex}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 font-semibold font-mono-num"
              >
                {ex}: {stats.byExam[ex] || 0}
              </span>
            ))}
            <span className="text-slate-300 dark:text-slate-700">|</span>
            {MOCK_YEARS.map((yr) => (
              <span
                key={yr}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 font-semibold font-mono-num"
              >
                {yr}: {stats.byYear[String(yr)] || 0}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Two-Column Action Cards: PDF Upload Importer & AI Vault Expander */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* PDF Importer */}
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <FileUp className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                {lang === 'hi' ? 'PDF अपलोड कर वॉल्ट भरें (All 53 Shifts)' : 'Import Official SSC PDF into Vault'}
              </h4>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {lang === 'hi'
                  ? 'अपनी SSC CGL/CHSL/MTS/CPO PDF चुनें — सभी शिफ्ट, द्विभाषी प्रश्न, उत्तर कुंजी व डुप्लिकेट ऑटो-फ़िल्टर होकर सेव हो जाएँगे।'
                  : 'Select any SSC Answer-Key PDF (even 800+ pages / 5,300 questions). Parses locally in your browser, flags diagram items, skips duplicates, and saves all shifts.'}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <select
              value={importExam}
              onChange={(e) => setImportExam(e.target.value as MockExamId)}
              disabled={importing}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
            >
              {EXAMS.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
            <select
              value={importYear}
              onChange={(e) => setImportYear(Number(e.target.value) as MockYear)}
              disabled={importing}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
            >
              {MOCK_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <label
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition ${
                importing
                  ? 'bg-indigo-400 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer'
              }`}
            >
              {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
              <span>
                {importing
                  ? lang === 'hi'
                    ? 'प्रोसेस हो रहा है...'
                    : 'Processing PDF...'
                  : lang === 'hi'
                  ? 'PDF चुनें & जोड़ें'
                  : 'Choose PDF & Import'}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={importing}
                onChange={(e) => void handlePdfUpload(e)}
                className="sr-only"
              />
            </label>
          </div>

          {progress && (
            <div className="mt-3 space-y-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-3 text-xs">
              <div className="flex items-center justify-between font-bold text-indigo-700 dark:text-indigo-300">
                <span>
                  {progress.phase === 'parsing'
                    ? `Scanning page ${progress.currentPage} / ${progress.totalPages}`
                    : `Saving to Vault (${progress.currentPage} / ${progress.totalPages})`}
                </span>
                <span className="font-mono-num">
                  {Math.round((progress.currentPage / Math.max(1, progress.totalPages)) * 100)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-indigo-600 transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.round((progress.currentPage / Math.max(1, progress.totalPages)) * 100))}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                Shifts: {progress.shiftsFound} · Unique: {progress.extractedCount} · Duplicates skipped:{' '}
                {progress.duplicatesSkipped} · Figures flagged: {progress.figuresFlagged}
              </p>
            </div>
          )}

          {importResult && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                {lang === 'hi'
                  ? `सफल! ${importResult.added} नए यूनिक प्रश्न व ${importResult.shiftsFound} शिफ्ट जोड़े गए। (${importResult.skippedDuplicates} डुप्लिकेट व ${importResult.skippedInvalid} अधूरे/गलत प्रश्न हटाए गए, ${importResult.figuresFlagged} चित्र वाले फ्लैग हुए।)`
                  : `Imported ${importResult.added} unique questions across ${importResult.shiftsFound} shifts! (${importResult.skippedDuplicates} duplicates & ${importResult.skippedInvalid} invalid skipped; ${importResult.figuresFlagged} figure items flagged.)`}
              </span>
            </div>
          )}

          {importError && (
            <p className="mt-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {importError}
            </p>
          )}
        </div>

        {/* AI Vault Expander */}
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                {lang === 'hi'
                  ? 'AI से अन्य परीक्षाओं (CHSL / CPO / MTS / CGL 23–25) का वॉल्ट बढ़ाएँ'
                  : 'Expand Vault with AI (CGL 23–25, CHSL, CPO, MTS)'}
              </h4>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {lang === 'hi'
                  ? 'हर बैच स्थायी रूप से वॉल्ट में सेव होता है — बिना दोहराव के द्विभाषी प्रश्न जुड़ते हैं।'
                  : 'Generates verified bilingual self-contained MCQs and permanently saves unique items into the Vault.'}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select
              value={aiExam}
              onChange={(e) => setAiExam(e.target.value as MockExamId)}
              disabled={aiBusy}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
            >
              {EXAMS.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
            <select
              value={aiYear}
              onChange={(e) => setAiYear(Number(e.target.value) as MockYear)}
              disabled={aiBusy}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
            >
              {MOCK_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={aiSubject}
              onChange={(e) => setAiSubject(e.target.value as MockSubjectId | 'all')}
              disabled={aiBusy}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
            >
              <option value="all">{lang === 'hi' ? 'सभी 4 विषय' : 'All 4 Subjects'}</option>
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {lang === 'hi' ? MOCK_SUBJECT_META[s].shortHi : MOCK_SUBJECT_META[s].shortEn}
                </option>
              ))}
            </select>
            <select
              value={aiCount}
              onChange={(e) => setAiCount(Number(e.target.value))}
              disabled={aiBusy}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
            >
              {[8, 12, 16, 20].map((c) => (
                <option key={c} value={c}>
                  +{c} Qs
                </option>
              ))}
            </select>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              value={aiDifficulty}
              onChange={(e) => setAiDifficulty(e.target.value as MockDifficulty | 'mixed')}
              disabled={aiBusy}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
            >
              <option value="mixed">{lang === 'hi' ? 'मिक्स लेवल' : 'Mixed Level'}</option>
              <option value="easy">{lang === 'hi' ? 'आसान' : 'Easy'}</option>
              <option value="moderate">{lang === 'hi' ? 'मध्यम' : 'Moderate'}</option>
              <option value="hard">{lang === 'hi' ? 'कठिन' : 'Hard'}</option>
            </select>
            <input
              type="text"
              value={aiChapter}
              onChange={(e) => setAiChapter(e.target.value)}
              disabled={aiBusy}
              placeholder={lang === 'hi' ? 'चैप्टर (वैकल्पिक, जैसे Trigonometry)' : 'Optional chapter focus'}
              className="min-w-[160px] flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleAiExpandVault()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
            >
              {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>{lang === 'hi' ? 'वॉल्ट में जोड़ें' : 'Add to Vault'}</span>
            </button>
          </div>

          {aiMessage && (
            <p className="mt-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              {aiMessage}
            </p>
          )}
          {aiError && (
            <p className="mt-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {aiError}
            </p>
          )}
        </div>
      </div>

      {/* Exact Official Shifts List (appears once user imports PDF with shifts) */}
      {stats && stats.shifts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                {lang === 'hi'
                  ? `आधिकारिक शिफ्ट पेपर्स (${stats.shifts.length} शिफ्ट उपलब्ध)`
                  : `Official Shift Papers (${stats.shifts.length} available)`}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'hi'
                  ? 'किसी भी शिफ्ट का असली परीक्षा पैटर्न पेपर फुल-स्क्रीन में शुरू करें।'
                  : 'Launch any shift paper in full-screen real-exam CBT mode with strict sectional locks.'}
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={shiftQuery}
                onChange={(e) => setShiftQuery(e.target.value)}
                placeholder={lang === 'hi' ? 'तारीख या शिफ्ट खोजें...' : 'Filter date / shift...'}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="mt-3 grid max-h-80 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {filteredShifts.map((sh) => {
              const pat = OFFICIAL_EXAM_PATTERNS[sh.exam];
              const playableCount = includeFigures ? sh.totalQuestions : sh.textOnlyCount;
              return (
                <button
                  key={sh.shiftId}
                  type="button"
                  onClick={() => onStartShiftPaper(sh)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {sh.exam} · {sh.label}
                    </p>
                    <p className="mt-0.5 text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                      {playableCount} Qs · {pat.defaultSectionLockMinutes}m/sec · +{pat.positiveMark}/−{pat.negativeMark}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-700 px-2 py-1 text-[10px] font-bold text-white">
                    <Play className="h-3 w-3" />
                    {lang === 'hi' ? 'शुरू' : 'Start'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Searchable Vault Question Browser */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
            {lang === 'hi' ? 'वॉल्ट प्रश्न एक्सप्लोरर' : 'Browse Vault Questions'} ({browseData.total.toLocaleString()})
          </h4>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={browseExam}
              onChange={(e) => setBrowseExam(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Exams</option>
              {EXAMS.map((ex) => (
                <option key={ex} value={ex}>{ex}</option>
              ))}
            </select>
            <select
              value={browseYear}
              onChange={(e) => setBrowseYear(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Years</option>
              {MOCK_YEARS.map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
            <select
              value={browseSubject}
              onChange={(e) => setBrowseSubject(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Subjects</option>
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>{MOCK_SUBJECT_META[s].shortEn}</option>
              ))}
            </select>
            <select
              value={browseFigureMode}
              onChange={(e) => setBrowseFigureMode(e.target.value as 'all' | 'text-only' | 'figure-only')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Types</option>
              <option value="text-only">Text Only</option>
              <option value="figure-only">With Figure</option>
            </select>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setBrowsePage(1);
            void fetchBrowse(1);
          }}
          className="mt-3 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={browseSearch}
              onChange={(e) => setBrowseSearch(e.target.value)}
              placeholder={lang === 'hi' ? 'प्रश्न, चैप्टर या शिफ्ट खोजें...' : 'Search question text, chapter, or shift...'}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-bold text-white dark:text-white hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer"
          >
            {lang === 'hi' ? 'खोजें' : 'Search'}
          </button>
        </form>

        <div className="mt-3 space-y-2.5">
          {browseLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading Vault...
            </div>
          ) : browseData.items.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              {lang === 'hi' ? 'कोई प्रश्न नहीं मिला।' : 'No matching questions found in Vault.'}
            </p>
          ) : (
            browseData.items.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span className="rounded bg-blue-100 dark:bg-blue-950 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                    {q.exam} {q.year}
                  </span>
                  <span className="rounded bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                    {MOCK_SUBJECT_META[q.subject].shortEn}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">{q.chapter}</span>
                  <span className="text-[10px] text-slate-400">· {q.shiftLabel}</span>
                  {q.hasFigure && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      <ImageIcon className="h-2.5 w-2.5" /> Figure
                    </span>
                  )}
                </div>
                <p className="font-medium text-slate-900 dark:text-slate-100 whitespace-pre-line">
                  {lang === 'hi' ? q.questionHi || q.question : q.question}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(lang === 'hi' ? q.optionsHi : q.options).map((opt, idx) => (
                    <span
                      key={idx}
                      className={`rounded-lg border px-2 py-1 text-[11px] truncate ${
                        idx === q.correctIndex
                          ? 'border-emerald-400 bg-emerald-50 font-bold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                      title={opt}
                    >
                      ({['A', 'B', 'C', 'D'][idx]}) {opt}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {browseData.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-mono-num">
              Page {browsePage} / {browseData.totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={browsePage <= 1}
                onClick={() => {
                  const p = Math.max(1, browsePage - 1);
                  setBrowsePage(p);
                  void fetchBrowse(p);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={browsePage >= browseData.totalPages}
                onClick={() => {
                  const p = Math.min(browseData.totalPages, browsePage + 1);
                  setBrowsePage(p);
                  void fetchBrowse(p);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
